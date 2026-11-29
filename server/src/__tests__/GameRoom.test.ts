import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOM_CONFIG,
  MAP_PRESETS,
  coordKey,
  generateRandomFleetPlacement,
  type Coord,
  type RoomConfig,
} from '@naval-command/shared';
import { GameRoom } from '../engine/GameRoom.js';
import { TacticalAiBot } from '../ai/TacticalAiBot.js';

function createSeededRng(seed = 12345): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function setupTwoPlayerBattle(configOverrides: Partial<RoomConfig> = {}, seed = 42): GameRoom {
  const rng = createSeededRng(seed);
  const config: RoomConfig = {
    ...DEFAULT_ROOM_CONFIG,
    turnTimerSeconds: 0,
    vsAi: false,
    ...configOverrides,
  };
  const room = new GameRoom({
    roomCode: 'TEST01',
    hostName: 'Admiral Alpha',
    hostSessionToken: 'tok-0',
    hostSocketId: null,
    config,
    rng,
    aiShotDelayMs: 5,
  });

  const joinRes = room.joinSecondPlayer({
    name: 'Admiral Bravo',
    sessionToken: 'tok-1',
    socketId: null,
  });
  expect(joinRes.ok).toBe(true);
  expect(room.phase).toBe('placement');

  const preset = room.getPreset();
  const p0Fleet = generateRandomFleetPlacement(preset, room.players[0]!.islands, rng, true);
  const p1Fleet = generateRandomFleetPlacement(preset, room.players[1]!.islands, rng, true);

  expect(room.submitPlacement(0, p0Fleet).ok).toBe(true);
  expect(room.submitPlacement(1, p1Fleet).ok).toBe(true);
  expect(room.phase).toBe('battle');

  return room;
}

describe('GameRoom & TacticalAiBot Authoritative Engine', () => {
  it('scatters hidden crates without overlapping islands, ships, or mines and enforces anti-cheat state', () => {
    const room = setupTwoPlayerBattle({ mapSize: '16x16' });
    const preset = MAP_PRESETS['16x16'];

    for (const slot of [0, 1] as const) {
      const p = room.players[slot]!;
      expect(p.hiddenCrates.length).toBe(preset.hiddenCrateCount);

      const forbidden = new Set<string>(p.islands.map(coordKey));
      for (const s of p.ships) {
        for (const c of s.cells) forbidden.add(coordKey(c.coord));
      }
      for (const m of p.mines) {
        forbidden.add(coordKey(m.coord));
      }

      for (const hc of p.hiddenCrates) {
        expect(forbidden.has(coordKey(hc.coord))).toBe(false);
      }
    }

    const clientState0 = room.getClientStateForSlot(0);
    expect(clientState0.revealedEnemyShipsAtEnd).toBeUndefined();
    expect(clientState0.myShips.length).toBe(preset.fleet.length);
    // Sparse starting special ammo: 1 Sonar + 1 random offensive weapon = 2 total special shells!
    const totalStarterSpecials = Object.entries(clientState0.myWeapons)
      .filter(([k]) => k !== 'standard')
      .reduce((sum, [, v]) => sum + Math.max(0, v), 0);
    expect(totalStarterSpecials).toBe(2);
    expect(clientState0.myWeapons.sonar).toBeGreaterThanOrEqual(1);
  });

  it('handles Dreadnought 2-HP Armored Citadel, hit action refund, and special weapon limit', () => {
    const room = setupTwoPlayerBattle({ mapSize: '16x16', difficulty: 'standard' });
    const p1 = room.players[1]!;
    const dreadnought = p1.ships.find((s) => s.classId === 'dreadnought_2x3')!;
    expect(dreadnought).toBeDefined();

    const armoredCell = dreadnought.cells.find((c) => c.maxHp === 2)!;
    expect(armoredCell.hp).toBe(2);

    // Hit 1 on 2-HP cell -> armor_cracked, action refunded!
    const res1 = room.fireShot(0, { weaponId: 'standard', target: armoredCell.coord });
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(res1.outcome.hitAnyShip).toBe(true);
      expect(res1.outcome.actionRefunded).toBe(true);
      expect(res1.outcome.impactedCells[0].result).toBe('armor_cracked');
    }
    expect(room.actionsRemaining).toBe(2);
    expect(room.activeSlot).toBe(0);

    // Hit 2 on same cell -> destroyed ('hit'), action refunded again!
    const res2 = room.fireShot(0, { weaponId: 'standard', target: armoredCell.coord });
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.outcome.impactedCells[0].result).toBe('hit');
      expect(res2.outcome.actionRefunded).toBe(true);
    }
    expect(armoredCell.hp).toBe(0);

    // Use 1 special weapon (Sonar) -> allowed, then 2nd special weapon in same turn -> rejected!
    const sonarRes = room.fireShot(0, { weaponId: 'sonar', target: { r: 2, c: 2 } });
    expect(sonarRes.ok).toBe(true);
    expect(room.actionsRemaining).toBe(1);

    const secondSpecial = room.fireShot(0, { weaponId: 'cross', target: { r: 4, c: 4 } });
    expect(secondSpecial.ok).toBe(false);
  });

  it('keeps Submarine 1x3 invisible to Sonar scans while counting non-submarine ship cells', () => {
    const room = setupTwoPlayerBattle({ mapSize: '12x12' });
    const p1 = room.players[1]!;
    const sub = p1.ships.find((s) => s.classId === 'submarine_1x3')!;

    // Clear other ships away in test memory to isolate submarine cell check
    for (const other of p1.ships) {
      if (other.instanceId !== sub.instanceId) {
        for (const c of other.cells) c.hp = 0;
        other.sunk = true;
      }
    }

    const res = room.fireShot(0, { weaponId: 'sonar', target: sub.cells[1].coord });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.outcome.sonarCount).toBe(0);
    }
  });

  it('triggers Napalm burn spread onto an adjacent intact cell of the same ship on turn transition', () => {
    const room = setupTwoPlayerBattle({ mapSize: '12x12' });
    const p1 = room.players[1]!;
    const patrol = p1.ships.find((s) => s.classId === 'patrol_1x2')!;
    const firstCell = patrol.cells[0].coord;
    const secondCell = patrol.cells[1].coord;

    room.players[0]!.weapons.napalm = 1;
    const napalmHit = room.fireShot(0, { weaponId: 'napalm', target: firstCell });
    expect(napalmHit.ok).toBe(true);
    expect(patrol.cells[0].hp).toBe(0);
    expect(patrol.cells[1].hp).toBe(1);

    // Find 2 empty water cells (not ship, not mine, not defender's hidden island) to miss and end P0's turn
    const occupied = new Set<string>(p1.islands.map(coordKey));
    for (const s of p1.ships) for (const c of s.cells) occupied.add(coordKey(c.coord));
    for (const m of p1.mines) occupied.add(coordKey(m.coord));

    const emptyCells: Coord[] = [];
    for (let r = 0; r < room.getBoardSize(); r++) {
      for (let c = 0; c < room.getBoardSize(); c++) {
        if (!occupied.has(coordKey({ r, c }))) emptyCells.push({ r, c });
      }
    }

    room.fireShot(0, { weaponId: 'standard', target: emptyCells[0] });
    room.fireShot(0, { weaponId: 'standard', target: emptyCells[1] });

    expect(room.activeSlot).toBe(1);
    // Napalm should have burned the 2nd cell of patrol_1x2 and sunk it!
    expect(patrol.cells[1].hp).toBe(0);
    expect(patrol.sunk).toBe(true);
    expect(room.players[0]!.targetGrid[secondCell.r][secondCell.c]).toBe('sunk');
  });

  it('triggers Sea Mine Electronic Backfire: ends turn immediately and reveals 1 cell on shooter board', () => {
    const room = setupTwoPlayerBattle({ mapSize: '12x12' });
    const mineCoord = room.players[1]!.mines[0].coord;

    const res = room.fireShot(0, { weaponId: 'standard', target: mineCoord });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.outcome.triggeredMine).toBe(true);
      expect(res.outcome.actionRefunded).toBe(false);
      expect(res.outcome.mineRevealedOwnCoord).toBeDefined();
      const rev = res.outcome.mineRevealedOwnCoord!;
      expect(room.players[0]!.myBoardHits[rev.r][rev.c]).toBe('revealed_by_mine');
    }
    // Turn immediately passed to Slot 1!
    expect(room.activeSlot).toBe(1);
    expect(room.actionsRemaining).toBe(2);
  });

  it('respects encrypted and silent_sea difficulty modes when sinking ships', () => {
    const encryptedRoom = setupTwoPlayerBattle({ mapSize: '12x12', difficulty: 'encrypted' }, 99);
    const patrolEnc = encryptedRoom.players[1]!.ships.find((s) => s.classId === 'patrol_1x2')!;
    encryptedRoom.fireShot(0, { weaponId: 'standard', target: patrolEnc.cells[0].coord });
    const sinkEnc = encryptedRoom.fireShot(0, { weaponId: 'standard', target: patrolEnc.cells[1].coord });
    expect(sinkEnc.ok).toBe(true);
    if (sinkEnc.ok) {
      expect(sinkEnc.outcome.sunkShipAnnouncement).toEqual({ encrypted: true });
    }
    const encState = encryptedRoom.getClientStateForSlot(0);
    expect(encState.enemySunkShips[0]).toEqual({
      instanceId: patrolEnc.instanceId,
      classId: 'unknown',
      cells: [],
    });
    expect(encState.targetGrid[patrolEnc.cells[0].coord.r][patrolEnc.cells[0].coord.c]).toBe('hit');

    const silentRoom = setupTwoPlayerBattle({ mapSize: '12x12', difficulty: 'silent_sea' }, 99);
    const patrolSilent = silentRoom.players[1]!.ships.find((s) => s.classId === 'patrol_1x2')!;
    silentRoom.fireShot(0, { weaponId: 'standard', target: patrolSilent.cells[0].coord });
    const sinkSilent = silentRoom.fireShot(0, { weaponId: 'standard', target: patrolSilent.cells[1].coord });
    expect(sinkSilent.ok).toBe(true);
    if (sinkSilent.ok) {
      expect(sinkSilent.outcome.sunkShipAnnouncement).toBeUndefined();
    }
    expect(silentRoom.getClientStateForSlot(0).enemySunkShips.length).toBe(0);
  });

  it('runs a full simulated match between Hard AI and Medium AI to completion without errors', () => {
    const room = setupTwoPlayerBattle({ mapSize: '12x12', aiDifficulty: 'hard' }, 777);
    const rng = createSeededRng(777);

    let safetyCounter = 0;
    while (room.phase === 'battle' && safetyCounter < 600) {
      safetyCounter++;
      const slot = room.activeSlot;
      const view = room.getClientStateForSlot(slot);
      view.config.aiDifficulty = slot === 0 ? 'hard' : 'medium';
      const decision = TacticalAiBot.chooseNextShot(view, rng);
      const res = room.fireShot(slot, decision);
      expect(res.ok).toBe(true);
    }

    expect(room.phase).toBe('game_over');
    expect(room.winnerSlot === 0 || room.winnerSlot === 1).toBe(true);
    expect(room.winReason).toBe('elimination');
    expect(room.getClientStateForSlot(0).revealedEnemyShipsAtEnd?.length).toBe(MAP_PRESETS['12x12'].fleet.length);
  });

  it('keeps enemy reefs hidden underwater initially and reveals them when shot or hit by a torpedo', () => {
    const room = setupTwoPlayerBattle({ mapSize: '12x12' }, 314);
    const clientView0 = room.getClientStateForSlot(0);

    // Zero enemy reefs should be visible on targetGrid at battle start!
    const visibleIslandsInitially = clientView0.targetGrid.flat().filter((st) => st === 'island').length;
    expect(visibleIslandsInitially).toBe(0);

    // Shooting an enemy hidden reef reveals 'island'
    const enemyReef = room.players[1]!.islands[0];
    const shotRes = room.fireShot(0, { weaponId: 'standard', target: enemyReef });
    expect(shotRes.ok).toBe(true);
    if (shotRes.ok) {
      expect(shotRes.outcome.impactedCells[0]).toEqual({ coord: enemyReef, result: 'island' });
      expect(shotRes.outcome.actionRefunded).toBe(false);
    }
    expect(room.getClientStateForSlot(0).targetGrid[enemyReef.r][enemyReef.c]).toBe('island');
  });

  it('disables whole-match time limit while keeping 60s per-turn idle timer active', () => {
    expect(MAP_PRESETS['12x12'].matchDurationSeconds).toBe(0);
    expect(MAP_PRESETS['16x16'].matchDurationSeconds).toBe(0);
    expect(MAP_PRESETS['20x20'].matchDurationSeconds).toBe(0);

    const room = setupTwoPlayerBattle({ mapSize: '12x12', turnTimerSeconds: 60 }, 512);
    expect(room.matchDeadlineMs).toBeNull();
    expect(room.turnDeadlineMs).not.toBeNull();

    // Player 0 hits 1 enemy ship cell; manual tie-break helper still tracks damage accurately
    const enemyShipCell = room.players[1]!.ships[0].cells[0].coord;
    const hitRes = room.fireShot(0, { weaponId: 'standard', target: enemyShipCell });
    expect(hitRes.ok).toBe(true);

    room.handleMatchTimeUp();
    expect(room.phase).toBe('game_over');
    expect(room.winnerSlot).toBe(0);
    expect(room.winReason).toBe('time_up');
    const state = room.getClientStateForSlot(0);
    expect(state.scoreSummary?.slot0Damage).toBe(1);
    expect(state.scoreSummary?.slot1Damage).toBe(0);
    room.dispose();
  });

  it('tracks multi-round series scoreboard, grants loser first turn on rematch, and supports host score reset', () => {
    const rng = createSeededRng(2026);
    const room = setupTwoPlayerBattle({ mapSize: '12x12', turnTimerSeconds: 0 }, 2026);
    expect(room.activeSlot).toBe(0);

    // Slot 0 deals 1 hit and wins Round 1 on time_up
    const targetCell = room.players[1]!.ships[0].cells[0].coord;
    expect(room.fireShot(0, { weaponId: 'standard', target: targetCell }).ok).toBe(true);
    room.handleMatchTimeUp();

    const postR1 = room.getClientStateForSlot(0);
    expect(postR1.seriesScore.slot0Wins).toBe(1);
    expect(postR1.seriesScore.slot1Wins).toBe(0);
    expect(postR1.seriesScore.rounds.length).toBe(1);
    expect(postR1.seriesScore.rounds[0].winnerSlot).toBe(0);

    // Both players request rematch -> Round 2 starts, and LOSER (Slot 1) goes first!
    room.requestRematch(0);
    expect(room.requestRematch(1)).toBe(true);
    expect(room.phase).toBe('placement');
    expect(room.getClientStateForSlot(0).seriesScore.roundNumber).toBe(2);

    const preset = room.getPreset();
    const f0 = generateRandomFleetPlacement(preset, room.players[0]!.islands, rng, true);
    const f1 = generateRandomFleetPlacement(preset, room.players[1]!.islands, rng, true);
    expect(room.submitPlacement(0, f0).ok).toBe(true);
    expect(room.submitPlacement(1, f1).ok).toBe(true);

    expect(room.phase).toBe('battle');
    expect(room.activeSlot).toBe(1); // Loser of Round 1 fires first in Round 2!

    // Non-host cannot reset score, Host (slot 0) can reset score to 0-0
    expect(room.resetSeriesScore(1).ok).toBe(false);
    expect(room.resetSeriesScore(0).ok).toBe(true);
    expect(room.getClientStateForSlot(0).seriesScore.slot0Wins).toBe(0);
    expect(room.getClientStateForSlot(0).seriesScore.rounds.length).toBe(0);
    room.dispose();
  });
});
