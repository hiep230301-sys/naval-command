import type { AddressInfo } from 'node:net';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOM_CONFIG,
  MAP_PRESETS,
  generateRandomFleetPlacement,
  type ClientGameState,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SessionEstablishedPayload,
} from '@naval-command/shared';
import { createNavalCommandServer } from '../index.js';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function waitForState(
  socket: TestSocket,
  predicate: (state: ClientGameState) => boolean,
  timeoutMs = 4000
): Promise<ClientGameState> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('game_state', handler);
      reject(new Error('Timed out waiting for matching game_state'));
    }, timeoutMs);

    const handler = (state: ClientGameState) => {
      if (predicate(state)) {
        clearTimeout(timer);
        socket.off('game_state', handler);
        resolve(state);
      }
    };
    socket.on('game_state', handler);
  });
}

describe('Live 2-Player Socket.IO & HTTP Server E2E', () => {
  const serverBundle = createNavalCommandServer({
    vaultFilePath: null,
    jwtSecret: 'e2e-test-jwt-secret',
  });
  let baseUrl = '';

  beforeAll(async () => {
    await serverBundle.accountStore.init();
    await new Promise<void>((resolve) => {
      serverBundle.httpServer.listen(0, '127.0.0.1', () => {
        const addr = serverBundle.httpServer.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    serverBundle.roomManager.dispose();
    serverBundle.io.close();
    await new Promise<void>((resolve) => {
      serverBundle.httpServer.close(() => resolve());
    });
  });

  it('serves /api/health and production client HTML bundle', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean };
    expect(healthJson.ok).toBe(true);

    const htmlRes = await fetch(`${baseUrl}/`);
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html.toLowerCase()).toContain('naval command');
  });

  it('completes 2-player online room creation, join, fleet lock-in, combat & reconnect', async () => {
    const client1: TestSocket = createClient(baseUrl, { transports: ['websocket'] });
    const client2: TestSocket = createClient(baseUrl, { transports: ['websocket'] });

    try {
      const lobbyStatePromise = waitForState(client1, (s) => s.phase === 'lobby_waiting');

      const session1 = await new Promise<SessionEstablishedPayload>((resolve, reject) => {
        client1.emit(
          'create_room',
          {
            playerName: 'Đô Đốc Alpha',
            config: { ...DEFAULT_ROOM_CONFIG, mapSize: '16x16', vsAi: false, turnTimerSeconds: 0 },
          },
          (res) => {
            if (res.ok) resolve(res.session);
            else reject(new Error(res.error));
          }
        );
      });

      const lobbyState = await lobbyStatePromise;
      expect(lobbyState.roomCode).toBe(session1.roomCode);

      const p1PlacementPromise = waitForState(client1, (s) => s.phase === 'placement');
      const p2PlacementPromise = waitForState(client2, (s) => s.phase === 'placement');

      const session2 = await new Promise<SessionEstablishedPayload>((resolve, reject) => {
        client2.emit(
          'join_room',
          { roomCode: session1.roomCode, playerName: 'Đô Đốc Bravo' },
          (res) => {
            if (res.ok) resolve(res.session);
            else reject(new Error(res.error));
          }
        );
      });

      expect(session2.slot).toBe(1);
      const [p1PlaceState, p2PlaceState] = await Promise.all([
        p1PlacementPromise,
        p2PlacementPromise,
      ]);

      const preset = MAP_PRESETS['16x16'];
      const fleet1 = generateRandomFleetPlacement(preset, p1PlaceState.islands);
      const fleet2 = generateRandomFleetPlacement(preset, p2PlaceState.islands);

      const p1BattlePromise = waitForState(client1, (s) => s.phase === 'battle');
      const p2BattlePromise = waitForState(client2, (s) => s.phase === 'battle');

      await Promise.all([
        new Promise<void>((resolve, reject) => {
          client1.emit('submit_placement', fleet1, (res) =>
            res.ok ? resolve() : reject(new Error(res.error))
          );
        }),
        new Promise<void>((resolve, reject) => {
          client2.emit('submit_placement', fleet2, (res) =>
            res.ok ? resolve() : reject(new Error(res.error))
          );
        }),
      ]);

      const [p1Battle, p2Battle] = await Promise.all([p1BattlePromise, p2BattlePromise]);
      expect(p1Battle.revealedEnemyShipsAtEnd).toBeUndefined();
      expect(p2Battle.revealedEnemyShipsAtEnd).toBeUndefined();
      expect(p1Battle.actionsRemaining).toBe(2);

      // Active player fires a Sonar scan over live Socket.IO
      const activeClient = p1Battle.activeSlot === 0 ? client1 : client2;
      const shotRes = await new Promise<{ ok: boolean; sonarCount?: number }>((resolve) => {
        activeClient.emit(
          'fire_shot',
          { weaponId: 'sonar', target: { r: 5, c: 5 } },
          (res) => {
            if (res.ok) resolve({ ok: true, sonarCount: res.outcome.sonarCount });
            else resolve({ ok: false });
          }
        );
      });
      expect(shotRes.ok).toBe(true);
      expect(typeof shotRes.sonarCount).toBe('number');

      // Simulate Client 2 network drop & session token reconnect
      client2.disconnect();
      const client2Reconnected: TestSocket = createClient(baseUrl, { transports: ['websocket'] });
      try {
        const restoredBattlePromise = waitForState(client2Reconnected, (s) => s.phase === 'battle');
        const reconRes = await new Promise<boolean>((resolve) => {
          client2Reconnected.emit(
            'reconnect_session',
            { roomCode: session2.roomCode, sessionToken: session2.sessionToken },
            (res) => resolve(res.ok)
          );
        });
        expect(reconRes).toBe(true);
        const restoredState = await restoredBattlePromise;
        expect(restoredState.mySlot).toBe(1);
        expect(restoredState.myShips.length).toBe(preset.fleet.length);
      } finally {
        client2Reconnected.disconnect();
      }
    } finally {
      client1.disconnect();
      client2.disconnect();
    }
  });

  it('supports shared account register/login (username + email), password recovery, locked room identity, PvP ELO & leaderboard', async () => {
    // 1. Register Commander 1 (with Email security) & Commander 2
    const reg1Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admiral_one',
        displayName: 'Đô Đốc Nhất',
        email: 'admiral1@example.com',
        password: 'password123',
      }),
    });
    expect(reg1Res.status).toBe(201);
    const reg1 = (await reg1Res.json()) as {
      ok: true;
      token: string;
      user: { id: string; displayName: string; elo: number };
      recoveryKey: string;
    };
    expect(reg1.ok).toBe(true);
    expect(reg1.user.elo).toBe(1000);
    expect(reg1.recoveryKey).toMatch(/^NC-/);

    // Login using Email instead of Username
    const emailLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'ADMIRAL1@EXAMPLE.COM',
        password: 'password123',
      }),
    });
    expect(emailLoginRes.status).toBe(200);

    // Recover password via Email + Recovery Key
    const recRes = await fetch(`${baseUrl}/api/auth/recover-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admiral1@example.com',
        recoveryKey: reg1.recoveryKey,
        newPassword: 'newpassword456',
      }),
    });
    expect(recRes.status).toBe(200);
    const recJson = (await recRes.json()) as { ok: true; token: string };

    // Register Commander 2
    const reg2Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admiral_two',
        displayName: 'Đô Đốc Nhị',
        password: 'password789',
      }),
    });
    expect(reg2Res.status).toBe(201);
    const reg2 = (await reg2Res.json()) as { ok: true; token: string };

    // 2. Play an authenticated PvP match where Player 2 forfeits during battle -> Player 1 gains +16 ELO, Player 2 loses -16 ELO
    const c1: TestSocket = createClient(baseUrl, { transports: ['websocket'] });
    const c2: TestSocket = createClient(baseUrl, { transports: ['websocket'] });

    try {
      const s1 = await new Promise<SessionEstablishedPayload>((resolve, reject) => {
        c1.emit(
          'create_room',
          {
            playerName: 'FakeSpoofName',
            config: { ...DEFAULT_ROOM_CONFIG, mapSize: '12x12', vsAi: false, turnTimerSeconds: 60 },
            authToken: recJson.token,
          },
          (res) => (res.ok ? resolve(res.session) : reject(new Error(res.error)))
        );
      });

      const p1PlaceP = waitForState(c1, (s) => s.phase === 'placement');
      const p2PlaceP = waitForState(c2, (s) => s.phase === 'placement');

      await new Promise<SessionEstablishedPayload>((resolve, reject) => {
        c2.emit(
          'join_room',
          {
            roomCode: s1.roomCode,
            playerName: 'AnotherFake',
            authToken: reg2.token,
          },
          (res) => (res.ok ? resolve(res.session) : reject(new Error(res.error)))
        );
      });

      const [pl1, pl2] = await Promise.all([p1PlaceP, p2PlaceP]);
      // Authoritative account displayName & ELO locked in!
      expect(pl1.players[0].name).toBe('Đô Đốc Nhất');
      expect(pl1.players[0].elo).toBe(1000);
      expect(pl1.players[1]?.name).toBe('Đô Đốc Nhị');

      const preset = MAP_PRESETS['12x12'];
      const f1 = generateRandomFleetPlacement(preset, pl1.islands);
      const f2 = generateRandomFleetPlacement(preset, pl2.islands);

      const b1P = waitForState(c1, (s) => s.phase === 'battle');
      c1.emit('submit_placement', f1, () => {});
      c2.emit('submit_placement', f2, () => {});
      await b1P;

      const gameOverP = waitForState(c1, (s) => s.phase === 'game_over');
      c2.emit('leave_room');
      const overState = await gameOverP;

      expect(overState.winnerSlot).toBe(0);
      const r0 = overState.seriesScore.rounds[0];
      expect(r0.slot0EloDelta).toBe(16);
      expect(r0.slot1EloDelta).toBe(-16);
      expect(r0.slot0EloAfter).toBe(1016);

      // 3. Verify /api/auth/me match history & external game SSO match recording + /api/leaderboard
      const extMatchRes = await fetch(`${baseUrl}/api/auth/matches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${recJson.token}`,
        },
        body: JSON.stringify({
          gameId: 'game-02',
          gameName: 'Chiến Thuật 02',
          opponentName: 'Bạn Bè',
          result: 'win',
          reason: 'elimination',
          myScore: 10,
          enemyScore: 4,
          turns: 12,
          roundNumber: 1,
        }),
      });
      expect(extMatchRes.status).toBe(201);

      const meRes = await fetch(`${baseUrl}/api/auth/me?gameId=all`, {
        headers: { Authorization: `Bearer ${recJson.token}` },
      });
      const meJson = (await meRes.json()) as {
        ok: true;
        user: { elo: number; pvpWins: number; totalMatches: number };
        matches: Array<{ gameId: string }>;
      };
      expect(meJson.user.elo).toBe(1016);
      expect(meJson.user.pvpWins).toBe(1);
      expect(meJson.matches.length).toBe(2);

      const lbRes = await fetch(`${baseUrl}/api/leaderboard`);
      const lbJson = (await lbRes.json()) as {
        ok: true;
        leaderboard: Array<{ displayName: string; elo: number; rank: number }>;
      };
      expect(lbJson.leaderboard[0].displayName).toBe('Đô Đốc Nhất');
      expect(lbJson.leaderboard[0].elo).toBe(1016);
      expect(lbJson.leaderboard[1].elo).toBe(984);
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });
});
