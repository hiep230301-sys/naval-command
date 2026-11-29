import {
  DEFAULT_ROOM_CONFIG,
  MAP_PRESETS,
  RADIO_QUICK_MESSAGES,
  SHIP_DEFINITIONS,
  SPECIAL_LOOT_POOL,
  WEAPON_DEFINITIONS,
  coordKey,
  coordsEqual,
  formatCoordLabel,
  generateIslands,
  generateRandomFleetPlacement,
  getPlacedShipCells,
  getTorpedoRayCells,
  inBounds,
  validateFleetSubmission,
  type AiDifficulty,
  type BattleLogEntry,
  type BattleLogType,
  type ClientGameState,
  type ConfirmedSunkEnemyShip,
  type Coord,
  type DifficultyMode,
  type FireShotPayload,
  type FleetSubmissionPayload,
  type GamePhase,
  type MapPreset,
  type MapSizeId,
  type MatchScoreSummary,
  type OwnCellOverlayStatus,
  type OwnShipState,
  type PlayerSummary,
  type RadioQuickMessageId,
  type RoomConfig,
  type RoomRoundRecord,
  type ShipCellStatus,
  type ShotOutcomeSummary,
  type SonarScanMarker,
  type TargetCellStatus,
  type TurnTimerSeconds,
  type VisibleAirdropCrate,
  type WeaponId,
  type WeaponInventory,
} from '@naval-command/shared';
import { chooseAiShot } from '../ai/TacticalAiBot.js';

export interface HiddenSalvageCrate {
  id: string;
  coord: Coord;
  collected: boolean;
}

export interface ActiveAirdropCrate {
  id: string;
  coord: Coord;
  turnsRemaining: number;
  weaponReward: WeaponId;
}

export interface InternalPlayerState {
  slot: 0 | 1;
  name: string;
  userId?: string;
  elo?: number;
  sessionToken: string;
  socketId: string | null;
  connected: boolean;
  isAi: boolean;
  ready: boolean;
  rematchRequested: boolean;
  islands: Coord[];
  ships: OwnShipState[];
  mines: Array<{ coord: Coord; triggered: boolean }>;
  hiddenCrates: HiddenSalvageCrate[];
  activeAirdrops: ActiveAirdropCrate[];
  myBoardHits: OwnCellOverlayStatus[][];
  targetGrid: TargetCellStatus[][];
  weapons: WeaponInventory;
  sonarScans: SonarScanMarker[];
  enemySunkShips: ConfirmedSunkEnemyShip[];
}

export interface GameRoomCallbacks {
  onStateChanged?: (room: GameRoom) => void;
  onShotFired?: (room: GameRoom, outcome: ShotOutcomeSummary) => void;
  onRadioMessage?: (room: GameRoom, entry: BattleLogEntry) => void;
  onRoundFinished?: (room: GameRoom, record: RoomRoundRecord) => void;
}

const AI_DIFFICULTY_LABELS: Record<AiDifficulty, string> = {
  easy: 'Tân Binh',
  medium: 'Chiến Thuật',
  hard: 'Đô Đốc Hạm Đội',
};

const AI_SHOT_DELAY_MS = 800;
const MAX_BATTLE_LOG_ENTRIES = 120;

const VALID_MAP_SIZES: ReadonlySet<MapSizeId> = new Set(['12x12', '16x16', '20x20']);
const VALID_DIFFICULTIES: ReadonlySet<DifficultyMode> = new Set(['standard', 'encrypted', 'silent_sea']);
const VALID_TIMERS: ReadonlySet<TurnTimerSeconds> = new Set([0, 15, 30, 60]);
const VALID_AI_DIFFICULTIES: ReadonlySet<AiDifficulty> = new Set(['easy', 'medium', 'hard']);

export function sanitizeRoomConfig(raw?: Partial<RoomConfig>, base: RoomConfig = DEFAULT_ROOM_CONFIG): RoomConfig {
  return {
    mapSize: raw?.mapSize && VALID_MAP_SIZES.has(raw.mapSize) ? raw.mapSize : base.mapSize,
    difficulty: raw?.difficulty && VALID_DIFFICULTIES.has(raw.difficulty) ? raw.difficulty : base.difficulty,
    turnTimerSeconds:
      raw?.turnTimerSeconds !== undefined && VALID_TIMERS.has(raw.turnTimerSeconds)
        ? raw.turnTimerSeconds
        : base.turnTimerSeconds,
    vsAi: typeof raw?.vsAi === 'boolean' ? raw.vsAi : base.vsAi,
    aiDifficulty:
      raw?.aiDifficulty && VALID_AI_DIFFICULTIES.has(raw.aiDifficulty) ? raw.aiDifficulty : base.aiDifficulty,
  };
}

export class GameRoom {
  public readonly roomCode: string;
  public config: RoomConfig;
  public phase: GamePhase = 'lobby_waiting';
  public islands: Coord[] = [];
  public players: [InternalPlayerState, InternalPlayerState | null];
  public turnNumber = 0;
  public activeSlot: 0 | 1 = 0;
  public actionsRemaining = 2;
  public specialWeaponUsedThisTurn = false;
  public turnDeadlineMs: number | null = null;
  public matchDeadlineMs: number | null = null;
  public lastShot: ShotOutcomeSummary | null = null;
  public battleLog: BattleLogEntry[] = [];
  public winnerSlot: 0 | 1 | null = null;
  public winReason?: 'elimination' | 'forfeit' | 'time_up' | 'draw';
  public roundNumber = 1;
  public slot0Wins = 0;
  public slot1Wins = 0;
  public draws = 0;
  public roundHistory: RoomRoundRecord[] = [];
  public lastActivityAt: number = Date.now();

  private readonly rng: () => number;
  private readonly callbacks: GameRoomCallbacks;
  private readonly aiShotDelayMs: number;
  private seq = 0;
  private nextStartingSlot: 0 | 1 = 0;
  private currentRoundRecorded = false;
  private turnTimerHandle: ReturnType<typeof setTimeout> | null = null;
  private matchTimerHandle: ReturnType<typeof setTimeout> | null = null;
  private aiTimerHandle: ReturnType<typeof setTimeout> | null = null;
  private pendingSymmetricAirdropForSlot: (0 | 1) | null = null;
  private disposed = false;

  constructor(options: {
    roomCode: string;
    hostName: string;
    hostUserId?: string;
    hostElo?: number;
    hostSessionToken: string;
    hostSocketId: string | null;
    config: RoomConfig;
    callbacks?: GameRoomCallbacks;
    rng?: () => number;
    aiShotDelayMs?: number;
  }) {
    this.roomCode = options.roomCode;
    this.config = sanitizeRoomConfig(options.config);
    this.callbacks = options.callbacks ?? {};
    this.rng = options.rng ?? Math.random;
    this.aiShotDelayMs = options.aiShotDelayMs ?? AI_SHOT_DELAY_MS;

    const hostPlayer = this.createEmptyPlayer({
      slot: 0,
      name: options.hostName,
      userId: options.hostUserId,
      elo: options.hostElo,
      sessionToken: options.hostSessionToken,
      socketId: options.hostSocketId,
      connected: options.hostSocketId !== null,
      isAi: false,
    });

    if (this.config.vsAi) {
      const aiPlayer = this.createAiPlayer(1);
      this.players = [hostPlayer, aiPlayer];
      this.enterPlacementPhase();
    } else {
      this.players = [hostPlayer, null];
      this.phase = 'lobby_waiting';
      const preset = this.getPreset();
      this.islands = generateIslands(preset.boardSize, preset.islandCount, this.rng);
      hostPlayer.islands = this.islands.map((pt) => ({ ...pt }));
      this.resetPlayerBoardState(hostPlayer);
      this.appendLog('info', `Phòng ${this.roomCode} đã khởi tạo. Đang chờ người chơi thứ hai...`, 0);
    }
  }

  public getPreset(): MapPreset {
    return MAP_PRESETS[this.config.mapSize];
  }

  public getBoardSize(): number {
    return this.getPreset().boardSize;
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  private touch(): void {
    this.lastActivityAt = Date.now();
  }

  private createEmptyBoardHits(size: number): OwnCellOverlayStatus[][] {
    return Array.from({ length: size }, () => Array<OwnCellOverlayStatus>(size).fill('none'));
  }

  private createInitialTargetGrid(size: number): TargetCellStatus[][] {
    // Enemy reefs are submerged/hidden ('unknown') until hit by a shot or torpedo!
    return Array.from({ length: size }, () => Array<TargetCellStatus>(size).fill('unknown'));
  }

  private createEmptyPlayer(params: {
    slot: 0 | 1;
    name: string;
    userId?: string;
    elo?: number;
    sessionToken: string;
    socketId: string | null;
    connected: boolean;
    isAi: boolean;
  }): InternalPlayerState {
    const preset = this.getPreset();
    return {
      slot: params.slot,
      name: params.name,
      userId: params.userId,
      elo: params.elo,
      sessionToken: params.sessionToken,
      socketId: params.socketId,
      connected: params.connected,
      isAi: params.isAi,
      ready: false,
      rematchRequested: false,
      islands: generateIslands(preset.boardSize, preset.islandCount, this.rng),
      ships: [],
      mines: [],
      hiddenCrates: [],
      activeAirdrops: [],
      myBoardHits: this.createEmptyBoardHits(preset.boardSize),
      targetGrid: this.createInitialTargetGrid(preset.boardSize),
      weapons: { ...preset.startingWeapons },
      sonarScans: [],
      enemySunkShips: [],
    };
  }

  private createAiPlayer(slot: 0 | 1): InternalPlayerState {
    const label = AI_DIFFICULTY_LABELS[this.config.aiDifficulty];
    return this.createEmptyPlayer({
      slot,
      name: `AI Hải Quân (${label})`,
      sessionToken: `ai-token-${this.roomCode}-${slot}`,
      socketId: null,
      connected: true,
      isAi: true,
    });
  }

  private resetPlayerBoardState(player: InternalPlayerState): void {
    const preset = this.getPreset();
    player.ready = false;
    player.rematchRequested = false;
    player.ships = [];
    player.mines = [];
    player.hiddenCrates = [];
    player.activeAirdrops = [];
    player.myBoardHits = this.createEmptyBoardHits(preset.boardSize);
    player.targetGrid = this.createInitialTargetGrid(preset.boardSize);
    player.weapons = { ...preset.startingWeapons };
    player.sonarScans = [];
    player.enemySunkShips = [];
  }

  private appendLog(type: BattleLogType, message: string, actorSlot?: 0 | 1): BattleLogEntry {
    const entry: BattleLogEntry = {
      id: this.nextId('log'),
      turn: this.turnNumber,
      timestamp: Date.now(),
      type,
      message,
      actorSlot,
    };
    this.battleLog.push(entry);
    if (this.battleLog.length > MAX_BATTLE_LOG_ENTRIES) {
      this.battleLog.splice(0, this.battleLog.length - MAX_BATTLE_LOG_ENTRIES);
    }
    return entry;
  }

  public clearTurnTimers(): void {
    if (this.turnTimerHandle !== null) {
      clearTimeout(this.turnTimerHandle);
      this.turnTimerHandle = null;
    }
    if (this.aiTimerHandle !== null) {
      clearTimeout(this.aiTimerHandle);
      this.aiTimerHandle = null;
    }
    this.turnDeadlineMs = null;
  }

  public clearTimers(): void {
    this.clearTurnTimers();
    if (this.matchTimerHandle !== null) {
      clearTimeout(this.matchTimerHandle);
      this.matchTimerHandle = null;
    }
    this.matchDeadlineMs = null;
  }

  public dispose(): void {
    this.disposed = true;
    this.clearTimers();
  }

  public joinSecondPlayer(params: {
    name: string;
    userId?: string;
    elo?: number;
    sessionToken: string;
    socketId: string | null;
  }): { ok: true } | { ok: false; error: string } {
    this.touch();
    if (this.config.vsAi) {
      return { ok: false, error: 'Phòng này đang ở chế độ đấu với AI.' };
    }
    if (this.phase !== 'lobby_waiting' || this.players[1] !== null) {
      return { ok: false, error: 'Phòng tác chiến đã đủ quân số hoặc trận đấu đã bắt đầu.' };
    }

    const p2 = this.createEmptyPlayer({
      slot: 1,
      name: params.name,
      userId: params.userId,
      elo: params.elo,
      sessionToken: params.sessionToken,
      socketId: params.socketId,
      connected: params.socketId !== null,
      isAi: false,
    });
    this.players[1] = p2;
    this.roundNumber = 1;
    this.slot0Wins = 0;
    this.slot1Wins = 0;
    this.draws = 0;
    this.roundHistory = [];
    this.nextStartingSlot = 0;
    this.enterPlacementPhase();
    this.appendLog('info', `${p2.name} đã vào phòng! Bắt đầu giai đoạn bố trí hạm đội.`, 1);
    return { ok: true };
  }

  public updateConfig(slot: 0 | 1, patch: Partial<RoomConfig>): { ok: true } | { ok: false; error: string } {
    this.touch();
    if (slot !== 0) {
      return { ok: false, error: 'Chỉ Chủ phòng mới có quyền thay đổi cấu hình trận đấu.' };
    }
    if (this.phase === 'battle' || this.phase === 'game_over') {
      return { ok: false, error: 'Không thể thay đổi cấu hình khi trận đánh đã diễn ra.' };
    }

    const prevConfig = { ...this.config };
    const nextConfig = sanitizeRoomConfig(patch, prevConfig);

    // Disallow switching to vsAi if a human P2 is already in the room
    if (nextConfig.vsAi && this.players[1] && !this.players[1].isAi) {
      return { ok: false, error: 'Đã có người chơi thứ 2 trong phòng, không thể chuyển sang đấu AI.' };
    }

    this.config = nextConfig;

    if (!prevConfig.vsAi && nextConfig.vsAi) {
      this.players[1] = this.createAiPlayer(1);
      this.enterPlacementPhase();
      return { ok: true };
    }

    if (prevConfig.vsAi && !nextConfig.vsAi) {
      this.players[1] = null;
      this.phase = 'lobby_waiting';
      const preset = this.getPreset();
      this.islands = generateIslands(preset.boardSize, preset.islandCount, this.rng);
      this.players[0].islands = this.islands.map((pt) => ({ ...pt }));
      this.resetPlayerBoardState(this.players[0]);
      this.appendLog('info', 'Đã chuyển sang chế độ 2 người chơi trực tuyến. Đang chờ đối thủ...', 0);
      return { ok: true };
    }

    if (this.players[1]?.isAi && prevConfig.aiDifficulty !== nextConfig.aiDifficulty) {
      this.players[1].name = `AI Hải Quân (${AI_DIFFICULTY_LABELS[nextConfig.aiDifficulty]})`;
    }

    if (prevConfig.mapSize !== nextConfig.mapSize) {
      if (this.phase === 'placement') {
        this.enterPlacementPhase();
      } else {
        const preset = this.getPreset();
        this.islands = generateIslands(preset.boardSize, preset.islandCount, this.rng);
        this.players[0].islands = this.islands.map((pt) => ({ ...pt }));
        this.resetPlayerBoardState(this.players[0]);
      }
      return { ok: true };
    }

    // Re-deploy AI fleet if AI difficulty changed to/from hard spacing preference
    if (
      this.phase === 'placement' &&
      this.players[1]?.isAi &&
      prevConfig.aiDifficulty !== nextConfig.aiDifficulty
    ) {
      this.deployAiFleet(this.players[1]);
    }

    return { ok: true };
  }

  public enterPlacementPhase(): void {
    this.clearTimers();
    const preset = this.getPreset();
    this.phase = 'placement';
    this.turnNumber = 0;
    this.activeSlot = this.nextStartingSlot;
    this.actionsRemaining = 2;
    this.specialWeaponUsedThisTurn = false;
    this.lastShot = null;
    this.winnerSlot = null;
    this.winReason = undefined;
    this.currentRoundRecorded = false;
    this.pendingSymmetricAirdropForSlot = null;
    this.battleLog = [];

    this.players[0].islands = generateIslands(preset.boardSize, preset.islandCount, this.rng);
    this.islands = this.players[0].islands;
    this.resetPlayerBoardState(this.players[0]);

    if (this.players[1]) {
      this.players[1].islands = generateIslands(preset.boardSize, preset.islandCount, this.rng);
      this.resetPlayerBoardState(this.players[1]);
    }

    this.appendLog(
      'info',
      `Bản đồ ${preset.label} sẵn sàng (${preset.islandCount} đá ngầm ẩn dưới biển đối phương). Hãy bố trí hạm đội & thuỷ lôi!`
    );

    if (this.players[1]?.isAi) {
      this.deployAiFleet(this.players[1]);
    }
  }

  private deployAiFleet(aiPlayer: InternalPlayerState): void {
    const preset = this.getPreset();
    const preferSpaced = this.config.aiDifficulty === 'hard' || this.config.aiDifficulty === 'medium';
    const placement = generateRandomFleetPlacement(preset, aiPlayer.islands, this.rng, preferSpaced);
    this.applyValidPlacement(aiPlayer, placement);
  }

  private applyValidPlacement(player: InternalPlayerState, submission: FleetSubmissionPayload): void {
    player.ships = submission.ships.map((s) => {
      const placedCells = getPlacedShipCells(s);
      const cells: ShipCellStatus[] = placedCells.map((pc) => ({
        coord: { r: pc.coord.r, c: pc.coord.c },
        hp: pc.maxHp,
        maxHp: pc.maxHp,
      }));
      return {
        instanceId: s.instanceId,
        classId: s.classId,
        anchor: { r: s.anchor.r, c: s.anchor.c },
        rotation: s.rotation,
        flipped: s.flipped,
        cells,
        sunk: false,
      };
    });

    player.mines = submission.mines.map((m) => ({
      coord: { r: m.r, c: m.c },
      triggered: false,
    }));

    player.ready = true;
  }

  public submitPlacement(
    slot: 0 | 1,
    payload: FleetSubmissionPayload
  ): { ok: true } | { ok: false; error: string } {
    this.touch();
    if (this.phase !== 'placement') {
      return { ok: false, error: 'Hiện không ở trong giai đoạn dàn trận.' };
    }
    const player = this.players[slot];
    if (!player) {
      return { ok: false, error: 'Người chơi không hợp lệ.' };
    }
    if (!payload || !Array.isArray(payload.ships) || !Array.isArray(payload.mines)) {
      return { ok: false, error: 'Dữ liệu đội hình không hợp lệ.' };
    }

    const validation = validateFleetSubmission(this.config.mapSize, player.islands, payload);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    this.applyValidPlacement(player, payload);
    this.appendLog('info', `${player.name} đã khoá đội hình chiến đấu.`, slot);

    if (this.players[0].ready && this.players[1]?.ready) {
      this.startBattlePhase();
    }

    return { ok: true };
  }

  public unreadyPlacement(slot: 0 | 1): void {
    this.touch();
    if (this.phase !== 'placement') return;
    const player = this.players[slot];
    if (!player || player.isAi) return;
    if (player.ready) {
      player.ready = false;
      this.appendLog('info', `${player.name} đang điều chỉnh lại đội hình.`, slot);
    }
  }

  private startBattlePhase(): void {
    const p0 = this.players[0];
    const p1 = this.players[1];
    if (!p1) return;

    const preset = this.getPreset();
    this.phase = 'battle';
    this.turnNumber = 1;
    this.activeSlot = this.nextStartingSlot;
    this.actionsRemaining = 2;
    this.specialWeaponUsedThisTurn = false;
    this.lastShot = null;
    this.winnerSlot = null;
    this.winReason = undefined;
    this.pendingSymmetricAirdropForSlot = null;

    const starterOffensivePool: WeaponId[] = ['cross', 'torpedo', 'napalm', 'carpet'];
    for (const p of [p0, p1]) {
      p.weapons = { ...preset.startingWeapons };
      const randomStarter =
        starterOffensivePool[Math.floor(this.rng() * starterOffensivePool.length)];
      p.weapons[randomStarter] = (p.weapons[randomStarter] ?? 0) + 1;
      p.myBoardHits = this.createEmptyBoardHits(preset.boardSize);
      p.targetGrid = this.createInitialTargetGrid(preset.boardSize);
      p.sonarScans = [];
      p.enemySunkShips = [];
      p.activeAirdrops = [];
      p.hiddenCrates = this.scatterHiddenCrates(p, preset);
    }

    this.appendLog(
      'info',
      `Trận đấu bắt đầu (Tối đa ${this.config.turnTimerSeconds || 60}s/lượt)! ${this.players[this.activeSlot]!.name} khai hoả trước.`,
      this.activeSlot
    );

    if (this.matchTimerHandle !== null) {
      clearTimeout(this.matchTimerHandle);
      this.matchTimerHandle = null;
    }
    if (preset.matchDurationSeconds > 0) {
      const matchMs = preset.matchDurationSeconds * 1000;
      this.matchDeadlineMs = Date.now() + matchMs;
      this.matchTimerHandle = setTimeout(() => {
        this.matchTimerHandle = null;
        this.handleMatchTimeUp();
      }, matchMs);
      this.matchTimerHandle.unref?.();
    } else {
      this.matchDeadlineMs = null;
    }

    this.armTurnClockOrAi();
  }

  private scatterHiddenCrates(player: InternalPlayerState, preset: MapPreset): HiddenSalvageCrate[] {
    const size = preset.boardSize;
    const blocked = new Set<string>(player.islands.map(coordKey));
    for (const ship of player.ships) {
      for (const cell of ship.cells) {
        blocked.add(coordKey(cell.coord));
      }
    }
    for (const mine of player.mines) {
      blocked.add(coordKey(mine.coord));
    }

    const candidates: Coord[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const key = coordKey({ r, c });
        if (!blocked.has(key)) {
          candidates.push({ r, c });
        }
      }
    }

    const crates: HiddenSalvageCrate[] = [];
    const count = Math.min(preset.hiddenCrateCount, candidates.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(this.rng() * candidates.length);
      const coord = candidates[idx];
      candidates.splice(idx, 1);
      crates.push({
        id: this.nextId('hcrate'),
        coord,
        collected: false,
      });
    }
    return crates;
  }

  private pickWeightedLootWeapon(): WeaponId {
    const totalWeight = SPECIAL_LOOT_POOL.reduce((sum, item) => sum + item.weight, 0);
    let roll = this.rng() * totalWeight;
    for (const entry of SPECIAL_LOOT_POOL) {
      roll -= entry.weight;
      if (roll <= 0) {
        return entry.weaponId;
      }
    }
    return SPECIAL_LOOT_POOL[0].weaponId;
  }

  public isPlayerRadarAlive(slot: 0 | 1): boolean {
    const p = this.players[slot];
    if (!p) return false;
    if (this.phase === 'lobby_waiting' || (this.phase === 'placement' && p.ships.length === 0)) {
      return true;
    }
    return p.ships.some((s) => s.classId === 'radar_2x2' && !s.sunk);
  }

  private findIntactShipAt(
    player: InternalPlayerState,
    coord: Coord
  ): { ship: OwnShipState; cell: ShipCellStatus } | null {
    for (const ship of player.ships) {
      if (ship.sunk) continue;
      for (const cell of ship.cells) {
        if (cell.hp > 0 && coordsEqual(cell.coord, coord)) {
          return { ship, cell };
        }
      }
    }
    return null;
  }

  public fireShot(
    slot: 0 | 1,
    payload: FireShotPayload
  ): { ok: true; outcome: ShotOutcomeSummary } | { ok: false; error: string } {
    this.touch();
    if (this.phase !== 'battle') {
      return { ok: false, error: 'Trận chiến chưa bắt đầu hoặc đã kết thúc.' };
    }
    if (this.activeSlot !== slot) {
      return { ok: false, error: 'Chưa đến lượt tác chiến của bạn.' };
    }
    if (this.actionsRemaining <= 0) {
      return { ok: false, error: 'Bạn đã sử dụng hết hành động trong lượt này.' };
    }

    const shooter = this.players[slot];
    const defenderSlot = (1 - slot) as 0 | 1;
    const defender = this.players[defenderSlot];
    if (!shooter || !defender) {
      return { ok: false, error: 'Trạng thái phòng không hợp lệ.' };
    }

    if (!payload || !payload.target || typeof payload.target.r !== 'number' || typeof payload.target.c !== 'number') {
      return { ok: false, error: 'Toạ độ ngắm bắn không hợp lệ.' };
    }

    const target: Coord = {
      r: Math.trunc(payload.target.r),
      c: Math.trunc(payload.target.c),
    };
    const boardSize = this.getBoardSize();
    if (!inBounds(target, boardSize)) {
      return { ok: false, error: 'Toạ độ mục tiêu nằm ngoài phạm vi bản đồ.' };
    }

    const weaponDef = WEAPON_DEFINITIONS[payload.weaponId];
    if (!weaponDef) {
      return { ok: false, error: 'Loại vũ khí không tồn tại.' };
    }

    if (weaponDef.isSpecial) {
      if (this.specialWeaponUsedThisTurn) {
        return { ok: false, error: 'Mỗi lượt chỉ được khai hoả tối đa 1 Vũ Khí Đặc Biệt.' };
      }
      const currentAmmo = shooter.weapons[payload.weaponId] ?? 0;
      if (currentAmmo <= 0) {
        return { ok: false, error: `Đã hết đạn ${weaponDef.shortName}.` };
      }
      shooter.weapons[payload.weaponId] = currentAmmo - 1;
      this.specialWeaponUsedThisTurn = true;
    }

    // Sonar Scan special handling (non-damaging recon)
    if (payload.weaponId === 'sonar') {
      let detectedCount = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const pt = { r: target.r + dr, c: target.c + dc };
          if (!inBounds(pt, boardSize)) continue;
          const found = this.findIntactShipAt(defender, pt);
          if (found && found.ship.classId !== 'submarine_1x3') {
            detectedCount += 1;
          }
        }
      }

      const existingIdx = shooter.sonarScans.findIndex(
        (s) => s.id.startsWith('sonar-') && coordsEqual(s.center, target)
      );
      const marker: SonarScanMarker = {
        id: this.nextId('sonar'),
        center: target,
        detectedCount,
        turnNumber: this.turnNumber,
      };
      if (existingIdx >= 0) {
        shooter.sonarScans.splice(existingIdx, 1, marker);
      } else {
        shooter.sonarScans.push(marker);
      }

      this.appendLog(
        'sonar',
        `📡 ${shooter.name} quét Sonar vùng 3×3 tâm ${formatCoordLabel(target)}: phát hiện ${detectedCount} đốt mục tiêu.`,
        slot
      );

      this.actionsRemaining -= 1;
      const outcome: ShotOutcomeSummary = {
        id: this.nextId('shot'),
        shooterSlot: slot,
        weaponId: 'sonar',
        target,
        impactedCells: [],
        hitAnyShip: false,
        triggeredMine: false,
        collectedWeapons: [],
        sonarCount: detectedCount,
        actionRefunded: false,
      };

      this.lastShot = outcome;
      if (this.actionsRemaining <= 0) {
        this.advanceTurn();
      } else {
        this.armTurnClockOrAi();
      }

      this.callbacks.onShotFired?.(this, outcome);
      this.callbacks.onStateChanged?.(this);
      return { ok: true, outcome };
    }

    // Resolve impact coordinates for offensive weapons (against defender's hidden reefs!)
    const defenderIslandSet = new Set(defender.islands.map(coordKey));
    const coordsToResolve = this.resolveWeaponImpactCoords(
      payload.weaponId,
      target,
      boardSize,
      defenderIslandSet,
      shooter.targetGrid,
      defender,
      payload.torpedoDirection
    );

    const impactedCells: Array<{ coord: Coord; result: TargetCellStatus }> = [];
    const collectedWeapons: WeaponId[] = [];
    const newlySunkShips: OwnShipState[] = [];
    let hitAnyShip = false;
    let triggeredMine = false;
    let hitHiddenReef = false;

    for (const pt of coordsToResolve) {
      const key = coordKey(pt);

      // 1. Submerged Reef / Island
      if (defenderIslandSet.has(key)) {
        const wasUnknown = shooter.targetGrid[pt.r][pt.c] === 'unknown';
        shooter.targetGrid[pt.r][pt.c] = 'island';
        defender.myBoardHits[pt.r][pt.c] = 'enemy_miss';
        impactedCells.push({ coord: pt, result: 'island' });
        if (wasUnknown) {
          hitHiddenReef = true;
          this.appendLog(
            'miss',
            payload.weaponId === 'torpedo'
              ? `Ngư lôi của ${shooter.name} bất ngờ đâm trúng rạn đá ngầm ẩn tại ${formatCoordLabel(pt)}!`
              : `Đạn của ${shooter.name} dội trúng đá ngầm ẩn dưới biển tại ${formatCoordLabel(pt)}!`,
            slot
          );
        }
        continue;
      }

      // 2. Unexploded Sea Mine
      const unexplodedMine = defender.mines.find((m) => !m.triggered && coordsEqual(m.coord, pt));
      if (unexplodedMine) {
        unexplodedMine.triggered = true;
        triggeredMine = true;
        shooter.targetGrid[pt.r][pt.c] = 'mine_triggered';
        defender.myBoardHits[pt.r][pt.c] = 'mine_exploded';
        impactedCells.push({ coord: pt, result: 'mine_triggered' });
        continue;
      }

      // 3. Intact Ship Cell (hp > 0)
      const shipHit = this.findIntactShipAt(defender, pt);
      if (shipHit) {
        const { ship, cell } = shipHit;
        cell.hp -= 1;
        hitAnyShip = true;

        if (cell.hp > 0) {
          // Dreadnought Armored Citadel cracked (2 -> 1 HP)
          shooter.targetGrid[pt.r][pt.c] = 'armor_cracked';
          defender.myBoardHits[pt.r][pt.c] = 'enemy_armor_cracked';
          impactedCells.push({ coord: pt, result: 'armor_cracked' });
          this.appendLog(
            'hit',
            `🛡️ ${shooter.name} bắn nứt lớp Giáp Bọc Thép tại ${formatCoordLabel(pt)} (còn 1 HP)!`,
            slot
          );
        } else {
          shooter.targetGrid[pt.r][pt.c] = 'hit';
          defender.myBoardHits[pt.r][pt.c] = 'enemy_hit';
          impactedCells.push({ coord: pt, result: 'hit' });
          this.appendLog(
            'hit',
            `💥 ${shooter.name} bắn trúng mục tiêu tại ${formatCoordLabel(pt)} bằng ${weaponDef.shortName}!`,
            slot
          );
        }

        const allCellsDestroyed = ship.cells.every((c) => c.hp <= 0);
        if (allCellsDestroyed) {
          this.handleShipSunk(slot, defenderSlot, ship);
          newlySunkShips.push(ship);
        } else if (payload.weaponId === 'napalm') {
          cell.napalmBurning = true;
          this.appendLog(
            'napalm',
            `🔥 Lửa Napalm bùng cháy tại ${formatCoordLabel(pt)}, chuẩn bị cháy lan sang khoang kế tiếp!`,
            slot
          );
        }
        continue;
      }

      // 4. Empty Water (or already-destroyed cell): check crates first
      const airdropIdx = defender.activeAirdrops.findIndex((a) => coordsEqual(a.coord, pt));
      if (airdropIdx >= 0) {
        const [airdrop] = defender.activeAirdrops.splice(airdropIdx, 1);
        const bonusWeapon = this.pickWeightedLootWeapon();
        const rewards: WeaponId[] = [airdrop.weaponReward, bonusWeapon];
        for (const w of rewards) {
          shooter.weapons[w] = (shooter.weapons[w] ?? 0) + 1;
          collectedWeapons.push(w);
        }
        shooter.targetGrid[pt.r][pt.c] = 'crate_collected';
        impactedCells.push({ coord: pt, result: 'crate_collected' });
        const rewardNames = rewards.map((w) => WEAPON_DEFINITIONS[w].shortName).join(' + ');
        this.appendLog(
          'crate',
          `🪂 ${shooter.name} bắn trúng Hòm Tiếp Tế Thả Dù tại ${formatCoordLabel(pt)}, thu được: ${rewardNames}!`,
          slot
        );
        continue;
      }

      const hiddenCrate = defender.hiddenCrates.find((hc) => !hc.collected && coordsEqual(hc.coord, pt));
      if (hiddenCrate) {
        hiddenCrate.collected = true;
        const isLuckyDouble = this.rng() < 0.35;
        const rewards: WeaponId[] = isLuckyDouble
          ? [this.pickWeightedLootWeapon(), this.pickWeightedLootWeapon()]
          : [this.pickWeightedLootWeapon()];
        for (const rw of rewards) {
          shooter.weapons[rw] = (shooter.weapons[rw] ?? 0) + 1;
          collectedWeapons.push(rw);
        }
        shooter.targetGrid[pt.r][pt.c] = 'crate_collected';
        impactedCells.push({ coord: pt, result: 'crate_collected' });
        const rewardNames = rewards.map((w) => WEAPON_DEFINITIONS[w].shortName).join(' + ');
        this.appendLog(
          'crate',
          isLuckyDouble
            ? `🎁 Hòm Đôi May Mắn! ${shooter.name} mở trúng hòm kho báu tại ${formatCoordLabel(pt)}, nhận liền +2 đạn: ${rewardNames}!`
            : `📦 ${shooter.name} vớt trúng Hòm Bí Ẩn tại ${formatCoordLabel(pt)}: +1 ${rewardNames}!`,
          slot
        );
        continue;
      }

      if (shooter.targetGrid[pt.r][pt.c] === 'unknown') {
        shooter.targetGrid[pt.r][pt.c] = 'miss';
        defender.myBoardHits[pt.r][pt.c] = 'enemy_miss';
        impactedCells.push({ coord: pt, result: 'miss' });
      } else {
        impactedCells.push({ coord: pt, result: shooter.targetGrid[pt.r][pt.c] });
      }
    }

    // Keep impactedCells statuses synced if a multi-cell salvo sank a ship in 'standard' difficulty
    if (this.config.difficulty === 'standard' && newlySunkShips.length > 0) {
      for (const imp of impactedCells) {
        if (shooter.targetGrid[imp.coord.r][imp.coord.c] === 'sunk') {
          imp.result = 'sunk';
        }
      }
    }

    if (!hitAnyShip && !triggeredMine && collectedWeapons.length === 0 && !hitHiddenReef) {
      this.appendLog(
        'miss',
        `Loạt đạn ${weaponDef.shortName} của ${shooter.name} tại ${formatCoordLabel(target)} trượt mục tiêu.`,
        slot
      );
    }

    let sunkShipAnnouncement: ShotOutcomeSummary['sunkShipAnnouncement'];
    if (newlySunkShips.length > 0) {
      if (this.config.difficulty === 'standard') {
        sunkShipAnnouncement = {
          className: newlySunkShips.map((s) => SHIP_DEFINITIONS[s.classId].name).join(', '),
          encrypted: false,
        };
      } else if (this.config.difficulty === 'encrypted') {
        sunkShipAnnouncement = {
          encrypted: true,
        };
      }
    }

    let mineRevealedOwnCoord: Coord | undefined;
    let actionRefunded = false;

    // Check win condition first
    if (defender.ships.every((s) => s.sunk)) {
      this.finalizeRoundOutcome(slot, 'elimination');
      this.appendLog(
        'info',
        `CHIẾN THẮNG! ${shooter.name} đã tiêu diệt toàn bộ hạm đội đối phương ở Ván #${this.roundNumber}!`,
        slot
      );
    } else if (triggeredMine) {
      actionRefunded = false;
      this.actionsRemaining = 0;
      mineRevealedOwnCoord = this.applySeaMineBackfire(slot, defenderSlot);
    } else if (hitAnyShip) {
      actionRefunded = true;
      // Bonus streak shot! Do NOT decrement actionsRemaining
    } else {
      actionRefunded = false;
      this.actionsRemaining -= 1;
    }

    const outcome: ShotOutcomeSummary = {
      id: this.nextId('shot'),
      shooterSlot: slot,
      weaponId: payload.weaponId,
      target,
      torpedoDirection: payload.weaponId === 'torpedo' ? payload.torpedoDirection ?? 'from_left' : undefined,
      impactedCells,
      hitAnyShip,
      triggeredMine,
      mineRevealedOwnCoord,
      collectedWeapons,
      sunkShipAnnouncement,
      actionRefunded,
    };

    this.lastShot = outcome;

    if (this.phase === 'battle') {
      if (this.actionsRemaining <= 0) {
        this.advanceTurn();
      } else {
        this.armTurnClockOrAi();
      }
    }

    this.callbacks.onShotFired?.(this, outcome);
    this.callbacks.onStateChanged?.(this);

    return { ok: true, outcome };
  }

  private resolveWeaponImpactCoords(
    weaponId: WeaponId,
    target: Coord,
    boardSize: number,
    defenderIslandSet: Set<string>,
    shooterTargetGrid: TargetCellStatus[][],
    defender: InternalPlayerState,
    torpedoDirection: FireShotPayload['torpedoDirection']
  ): Coord[] {
    if (weaponId === 'standard' || weaponId === 'napalm') {
      return [target];
    }

    if (weaponId === 'cross') {
      const deltas: Coord[] = [
        { r: 0, c: 0 },
        { r: -1, c: 0 },
        { r: 1, c: 0 },
        { r: 0, c: -1 },
        { r: 0, c: 1 },
      ];
      return deltas
        .map((d) => ({ r: target.r + d.r, c: target.c + d.c }))
        .filter((pt) => inBounds(pt, boardSize));
    }

    if (weaponId === 'carpet') {
      const candidates: Coord[] = [];
      const knownReefCells: Coord[] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const pt = { r: target.r + dr, c: target.c + dc };
          if (!inBounds(pt, boardSize)) continue;
          // Hidden reefs ('unknown') CAN be hit by Carpet bombs as a surprise!
          if (shooterTargetGrid[pt.r][pt.c] === 'island') {
            knownReefCells.push(pt);
          } else {
            candidates.push(pt);
          }
        }
      }
      this.shuffleInPlace(candidates);
      this.shuffleInPlace(knownReefCells);
      const combined = [...candidates, ...knownReefCells];
      return combined.slice(0, Math.min(5, combined.length));
    }

    if (weaponId === 'torpedo') {
      const ray = getTorpedoRayCells(target, boardSize, torpedoDirection ?? 'from_left');
      for (const pt of ray) {
        if (defenderIslandSet.has(coordKey(pt))) {
          return [pt];
        }
        if (defender.mines.some((m) => !m.triggered && coordsEqual(m.coord, pt))) {
          return [pt];
        }
        if (this.findIntactShipAt(defender, pt) !== null) {
          return [pt];
        }
        if (defender.activeAirdrops.some((a) => coordsEqual(a.coord, pt))) {
          return [pt];
        }
      }
      return [target];
    }

    return [target];
  }

  private shuffleInPlace<T>(arr: T[]): void {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  }

  private handleShipSunk(attackerSlot: 0 | 1, victimSlot: 0 | 1, ship: OwnShipState): void {
    ship.sunk = true;
    for (const c of ship.cells) {
      c.napalmBurning = false;
    }

    const attacker = this.players[attackerSlot]!;
    const victim = this.players[victimSlot]!;

    if (this.config.difficulty === 'standard') {
      for (const c of ship.cells) {
        attacker.targetGrid[c.coord.r][c.coord.c] = 'sunk';
      }
      attacker.enemySunkShips.push({
        instanceId: ship.instanceId,
        classId: ship.classId,
        cells: ship.cells.map((c) => ({ ...c.coord })),
      });
      this.appendLog(
        'sunk',
        `💀 ĐÁNH CHÌM! ${attacker.name} đã tiêu diệt ${SHIP_DEFINITIONS[ship.classId].name} của ${victim.name}!`,
        attackerSlot
      );
    } else if (this.config.difficulty === 'encrypted') {
      attacker.enemySunkShips.push({
        instanceId: ship.instanceId,
        classId: 'unknown',
        cells: [],
      });
      this.appendLog(
        'sunk',
        `💀 Tín hiệu mã hoá xác nhận: 1 chiến hạm của ${victim.name} vừa bị đánh chìm!`,
        attackerSlot
      );
    }
    // In 'silent_sea', keep cells as 'hit', do NOT add to enemySunkShips, and emit no sunk log.
  }

  private applySeaMineBackfire(shooterSlot: 0 | 1, defenderSlot: 0 | 1): Coord | undefined {
    const shooter = this.players[shooterSlot]!;
    const defender = this.players[defenderSlot]!;
    const boardSize = this.getBoardSize();
    const shooterIslandSet = new Set(shooter.islands.map(coordKey));

    const freshCandidates: Coord[] = [];
    const fallbackCandidates: Coord[] = [];

    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const pt = { r, c };
        if (shooterIslandSet.has(coordKey(pt))) continue;
        if (defender.targetGrid[r][c] !== 'unknown') continue;
        if (shooter.myBoardHits[r][c] !== 'revealed_by_mine') {
          freshCandidates.push(pt);
        } else {
          fallbackCandidates.push(pt);
        }
      }
    }

    const pool = freshCandidates.length > 0 ? freshCandidates : fallbackCandidates;
    if (pool.length === 0) {
      this.appendLog(
        'mine',
        `💣 ${shooter.name} bắn trúng Thuỷ Lôi của ${defender.name}! Mất toàn bộ lượt hành động!`,
        shooterSlot
      );
      return undefined;
    }

    const revealedCoord = pool[Math.floor(this.rng() * pool.length)];
    shooter.myBoardHits[revealedCoord.r][revealedCoord.c] = 'revealed_by_mine';

    const intactOwnShip = this.findIntactShipAt(shooter, revealedCoord);
    if (intactOwnShip) {
      const existingPin = defender.sonarScans.findIndex(
        (s) => s.id.startsWith('mine-') && coordsEqual(s.center, revealedCoord)
      );
      const marker: SonarScanMarker = {
        id: this.nextId('mine'),
        center: revealedCoord,
        detectedCount: 1,
        turnNumber: this.turnNumber,
      };
      if (existingPin >= 0) {
        defender.sonarScans.splice(existingPin, 1, marker);
      } else {
        defender.sonarScans.push(marker);
      }
      this.appendLog(
        'mine',
        `💣 Trúng Thuỷ Lôi! Sóng xung kích điện tử làm lộ tín hiệu tàu của ${shooter.name} tại ${formatCoordLabel(revealedCoord)} và kết thúc lượt ngay lập tức!`,
        shooterSlot
      );
    } else {
      defender.targetGrid[revealedCoord.r][revealedCoord.c] = 'miss';
      this.appendLog(
        'mine',
        `💣 ${shooter.name} kích nổ Thuỷ Lôi! Nhiễu radar làm lộ vùng nước trống tại ${formatCoordLabel(revealedCoord)} và mất lượt ngay!`,
        shooterSlot
      );
    }

    return revealedCoord;
  }

  private advanceTurn(): void {
    if (this.phase !== 'battle') return;

    this.activeSlot = (1 - this.activeSlot) as 0 | 1;
    this.turnNumber += 1;
    this.actionsRemaining = 2;
    this.specialWeaponUsedThisTurn = false;

    // 1. Napalm Burn Tick on any burning ships
    this.processNapalmBurnTicks();
    if (this.phase !== 'battle') {
      return;
    }

    // 2. Airdrop Lifecycle for the new activeSlot's target board
    this.processAirdropLifecycle();

    // 3. Arm turn timer or AI execution
    this.armTurnClockOrAi();
  }

  private processNapalmBurnTicks(): void {
    for (const victimSlot of [0, 1] as const) {
      const victim = this.players[victimSlot];
      const attackerSlot = (1 - victimSlot) as 0 | 1;
      const attacker = this.players[attackerSlot];
      if (!victim || !attacker) continue;

      for (const ship of victim.ships) {
        const burningCells = ship.cells.filter((c) => c.napalmBurning);
        if (burningCells.length === 0) continue;

        for (const c of ship.cells) {
          c.napalmBurning = false;
        }
        if (ship.sunk) continue;

        const adjacentIntact = ship.cells.filter(
          (candidate) =>
            candidate.hp > 0 &&
            burningCells.some(
              (bc) => Math.abs(bc.coord.r - candidate.coord.r) + Math.abs(bc.coord.c - candidate.coord.c) === 1
            )
        );

        if (adjacentIntact.length === 0) continue;

        const burnedCell = adjacentIntact[Math.floor(this.rng() * adjacentIntact.length)];
        burnedCell.hp -= 1;

        if (burnedCell.hp > 0) {
          attacker.targetGrid[burnedCell.coord.r][burnedCell.coord.c] = 'armor_cracked';
          victim.myBoardHits[burnedCell.coord.r][burnedCell.coord.c] = 'enemy_armor_cracked';
          this.appendLog(
            'napalm',
            `🔥 Lửa Napalm cháy lan làm nứt Giáp Bọc Thép của ${victim.name} tại ${formatCoordLabel(burnedCell.coord)}!`,
            attackerSlot
          );
        } else {
          attacker.targetGrid[burnedCell.coord.r][burnedCell.coord.c] = 'hit';
          victim.myBoardHits[burnedCell.coord.r][burnedCell.coord.c] = 'enemy_hit';
          this.appendLog(
            'napalm',
            `🔥 Lửa Napalm cháy lan phá huỷ khoang tàu của ${victim.name} tại ${formatCoordLabel(burnedCell.coord)}!`,
            attackerSlot
          );
        }

        if (ship.cells.every((c) => c.hp <= 0)) {
          this.handleShipSunk(attackerSlot, victimSlot, ship);
          if (victim.ships.every((s) => s.sunk)) {
            this.finalizeRoundOutcome(attackerSlot, 'elimination');
            this.appendLog(
              'info',
              `CHIẾN THẮNG! Đám cháy Napalm đã nhấn chìm chiến hạm cuối cùng của ${victim.name}!`,
              attackerSlot
            );
            return;
          }
        }
      }
    }
  }

  private processAirdropLifecycle(): void {
    const shooterSlot = this.activeSlot;
    const defenderSlot = (1 - shooterSlot) as 0 | 1;
    const shooter = this.players[shooterSlot];
    const defender = this.players[defenderSlot];
    if (!shooter || !defender) return;

    // Decrement existing active airdrops on defender's board (shooter's target board)
    for (let i = defender.activeAirdrops.length - 1; i >= 0; i--) {
      defender.activeAirdrops[i].turnsRemaining -= 1;
      if (defender.activeAirdrops[i].turnsRemaining <= 0) {
        defender.activeAirdrops.splice(i, 1);
      }
    }

    const preset = this.getPreset();
    let shouldSpawn = false;

    if (preset.airdropIntervalTurns % 2 === 1) {
      shouldSpawn = this.turnNumber % preset.airdropIntervalTurns === 0;
    } else {
      // For even intervals (e.g. 2 on 20x20), pair spawns across consecutive turns (e.g. turn 2 & 3, 6 & 7...)
      // so both Slot 0 (odd turnNumbers) and Slot 1 (even turnNumbers) receive equal airdrops!
      const cycle = preset.airdropIntervalTurns * 2;
      if (this.turnNumber % cycle === preset.airdropIntervalTurns) {
        shouldSpawn = true;
        this.pendingSymmetricAirdropForSlot = (1 - shooterSlot) as 0 | 1;
      } else if (this.pendingSymmetricAirdropForSlot === shooterSlot) {
        shouldSpawn = true;
        this.pendingSymmetricAirdropForSlot = null;
      }
    }

    if (!shouldSpawn) return;

    const boardSize = preset.boardSize;
    const defenderIslandSet = new Set(defender.islands.map(coordKey));
    const occupied = new Set<string>();

    for (const ship of defender.ships) {
      for (const c of ship.cells) occupied.add(coordKey(c.coord));
    }
    for (const mine of defender.mines) {
      occupied.add(coordKey(mine.coord));
    }
    for (const hc of defender.hiddenCrates) {
      if (!hc.collected) occupied.add(coordKey(hc.coord));
    }
    for (const ad of defender.activeAirdrops) {
      occupied.add(coordKey(ad.coord));
    }

    const candidates: Coord[] = [];
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const pt = { r, c };
        const k = coordKey(pt);
        if (defenderIslandSet.has(k) || occupied.has(k)) continue;
        if (shooter.targetGrid[r][c] !== 'unknown') continue;
        candidates.push(pt);
      }
    }

    if (candidates.length === 0) return;

    const dropCoord = candidates[Math.floor(this.rng() * candidates.length)];
    const weaponReward = this.pickWeightedLootWeapon();
    const radarBonus = this.isPlayerRadarAlive(shooterSlot) ? 1 : 0;
    const turnsRemaining = preset.baseAirdropDurationTurns + radarBonus;

    defender.activeAirdrops.push({
      id: this.nextId('airdrop'),
      coord: dropCoord,
      turnsRemaining,
      weaponReward,
    });

    this.appendLog(
      'crate',
      `🪂 Máy bay tiếp tế vừa thả Hòm Vũ Khí tại toạ độ ${formatCoordLabel(dropCoord)} (tồn tại ${turnsRemaining} lượt)!`,
      shooterSlot
    );
  }

  private armTurnClockOrAi(): void {
    this.clearTurnTimers();
    if (this.disposed || this.phase !== 'battle') return;

    const activePlayer = this.players[this.activeSlot];
    if (!activePlayer) return;

    if (activePlayer.isAi) {
      this.aiTimerHandle = setTimeout(() => {
        this.aiTimerHandle = null;
        this.executeNextAiAction();
      }, this.aiShotDelayMs);
      this.aiTimerHandle.unref?.();
      return;
    }

    if (this.config.turnTimerSeconds > 0) {
      const durationMs = this.config.turnTimerSeconds * 1000;
      this.turnDeadlineMs = Date.now() + durationMs;
      this.turnTimerHandle = setTimeout(() => {
        this.turnTimerHandle = null;
        this.handleTurnTimeout();
      }, durationMs);
      this.turnTimerHandle.unref?.();
    }
  }

  public computeScoreSummary(): MatchScoreSummary {
    const p0 = this.players[0];
    const p1 = this.players[1];
    const calcLostHp = (ships: OwnShipState[]) =>
      ships.reduce(
        (sum, s) => sum + s.cells.reduce((cs, c) => cs + Math.max(0, c.maxHp - c.hp), 0),
        0
      );
    return {
      slot0Damage: p1 ? calcLostHp(p1.ships) : 0,
      slot1Damage: calcLostHp(p0.ships),
      slot0Sunk: p1 ? p1.ships.filter((s) => s.sunk).length : 0,
      slot1Sunk: p0.ships.filter((s) => s.sunk).length,
    };
  }

  private finalizeRoundOutcome(
    winnerSlot: 0 | 1 | null,
    winReason: 'elimination' | 'forfeit' | 'time_up' | 'draw'
  ): void {
    this.phase = 'game_over';
    this.winnerSlot = winnerSlot;
    this.winReason = winReason;
    this.clearTimers();

    if (this.currentRoundRecorded) return;
    this.currentRoundRecorded = true;

    if (winnerSlot === 0) {
      this.slot0Wins += 1;
      this.nextStartingSlot = 1; // Loser (Slot 1) shoots first next round!
    } else if (winnerSlot === 1) {
      this.slot1Wins += 1;
      this.nextStartingSlot = 0; // Loser (Slot 0) shoots first next round!
    } else {
      this.draws += 1;
      this.nextStartingSlot = (1 - this.nextStartingSlot) as 0 | 1;
    }

    const summary = this.computeScoreSummary();
    const record: RoomRoundRecord = {
      roundNumber: this.roundNumber,
      finishedAt: Date.now(),
      mapSize: this.config.mapSize,
      difficulty: this.config.difficulty,
      winnerSlot,
      winReason,
      turnsPlayed: this.turnNumber,
      slot0Name: this.players[0].name,
      slot1Name: this.players[1]?.name ?? 'Đối phương',
      slot0Damage: summary.slot0Damage,
      slot1Damage: summary.slot1Damage,
      slot0Sunk: summary.slot0Sunk,
      slot1Sunk: summary.slot1Sunk,
    };
    this.roundHistory.push(record);
    if (this.roundHistory.length > 50) {
      this.roundHistory.splice(0, this.roundHistory.length - 50);
    }
    this.callbacks.onRoundFinished?.(this, record);
  }

  public resetSeriesScore(slot: 0 | 1): { ok: true } | { ok: false; error: string } {
    this.touch();
    if (slot !== 0) {
      return { ok: false, error: 'Chỉ Chủ phòng mới có thể đặt lại tỉ số kèo đấu.' };
    }
    this.slot0Wins = 0;
    this.slot1Wins = 0;
    this.draws = 0;
    this.roundHistory = [];
    this.roundNumber = 1;
    this.nextStartingSlot = 0;
    this.appendLog('info', 'Chủ phòng đã đặt lại bảng tỉ số phòng về 0 - 0.', 0);
    return { ok: true };
  }

  public handleMatchTimeUp(): void {
    if (this.disposed || this.phase !== 'battle') return;

    const summary = this.computeScoreSummary();
    const p0Name = this.players[0].name;
    const p1Name = this.players[1]?.name ?? 'Đối phương';

    if (
      summary.slot0Damage > summary.slot1Damage ||
      (summary.slot0Damage === summary.slot1Damage && summary.slot0Sunk > summary.slot1Sunk)
    ) {
      this.finalizeRoundOutcome(0, 'time_up');
      this.appendLog(
        'info',
        `Hết thời gian hiệp đấu! ${p0Name} chiến thắng theo điểm sát thương (${summary.slot0Damage} vs ${summary.slot1Damage} đốt tàu)!`,
        0
      );
    } else if (
      summary.slot1Damage > summary.slot0Damage ||
      (summary.slot1Damage === summary.slot0Damage && summary.slot1Sunk > summary.slot0Sunk)
    ) {
      this.finalizeRoundOutcome(1, 'time_up');
      this.appendLog(
        'info',
        `Hết thời gian hiệp đấu! ${p1Name} chiến thắng theo điểm sát thương (${summary.slot1Damage} vs ${summary.slot0Damage} đốt tàu)!`,
        1
      );
    } else {
      this.finalizeRoundOutcome(null, 'draw');
      this.appendLog(
        'info',
        `Hết thời gian hiệp đấu! Hai bên bất phân thắng bại (${summary.slot0Damage} - ${summary.slot1Damage})!`
      );
    }

    this.callbacks.onStateChanged?.(this);
  }

  private executeNextAiAction(): void {
    if (this.disposed || this.phase !== 'battle') return;
    const activePlayer = this.players[this.activeSlot];
    if (!activePlayer || !activePlayer.isAi || this.actionsRemaining <= 0) return;

    const aiViewState = this.getClientStateForSlot(this.activeSlot);
    const shotPayload = chooseAiShot(aiViewState, this.rng);
    this.fireShot(this.activeSlot, shotPayload);
  }

  private handleTurnTimeout(): void {
    if (this.disposed || this.phase !== 'battle') return;
    const timedOutPlayer = this.players[this.activeSlot];
    this.appendLog(
      'info',
      `⏱️ ${timedOutPlayer?.name ?? 'Người chơi'} đã hết thời gian suy nghĩ! Chuyển lượt tác chiến.`,
      this.activeSlot
    );
    this.actionsRemaining = 0;
    this.advanceTurn();
    this.callbacks.onStateChanged?.(this);
  }

  public forfeitPlayer(forfeitingSlot: 0 | 1, reasonMessage?: string): void {
    this.touch();
    if (this.phase === 'game_over') return;
    const wasInBattle = this.phase === 'battle';
    const winner = (1 - forfeitingSlot) as 0 | 1;
    if (wasInBattle) {
      this.finalizeRoundOutcome(winner, 'forfeit');
    } else {
      this.phase = 'game_over';
      this.winnerSlot = winner;
      this.winReason = 'forfeit';
      this.clearTimers();
    }
    const loserName = this.players[forfeitingSlot]?.name ?? 'Đối phương';
    const winnerName = this.players[winner]?.name ?? 'Chỉ huy';
    this.appendLog(
      'info',
      reasonMessage ?? `${loserName} đã rút lui khỏi trận đấu. ${winnerName} giành chiến thắng!`,
      winner
    );
  }

  public addRadioMessage(
    slot: 0 | 1,
    payload: { messageId?: RadioQuickMessageId; customText?: string }
  ): BattleLogEntry | null {
    this.touch();
    const sender = this.players[slot];
    if (!sender) return null;

    let content = '';
    if (payload.messageId && RADIO_QUICK_MESSAGES[payload.messageId]) {
      content = RADIO_QUICK_MESSAGES[payload.messageId];
    } else if (typeof payload.customText === 'string') {
      content = payload.customText.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 80);
    }

    if (!content) return null;

    const entry = this.appendLog('radio', `[${sender.name}]: ${content}`, slot);
    this.callbacks.onRadioMessage?.(this, entry);
    return entry;
  }

  public requestRematch(slot: 0 | 1): boolean {
    this.touch();
    if (this.phase !== 'game_over') return false;
    const player = this.players[slot];
    if (!player) return false;

    player.rematchRequested = true;
    this.appendLog('info', `${player.name} đề nghị tái đấu ván mới!`, slot);

    if (this.players[1]?.isAi) {
      this.players[1].rematchRequested = true;
    }

    if (this.players[0].rematchRequested && this.players[1]?.rematchRequested) {
      this.roundNumber += 1;
      this.enterPlacementPhase();
      return true;
    }

    return false;
  }

  public addSystemLog(message: string, actorSlot?: 0 | 1): void {
    this.appendLog('info', message, actorSlot);
  }

  private toPlayerSummary(player: InternalPlayerState): PlayerSummary {
    return {
      slot: player.slot,
      name: player.name,
      connected: player.connected,
      ready: player.ready,
      isAi: player.isAi,
      rematchRequested: player.rematchRequested,
      ...(player.userId ? { userId: player.userId } : {}),
      ...(player.elo !== undefined ? { elo: player.elo } : {}),
    };
  }

  private serializeVisibleAirdrop(crate: ActiveAirdropCrate, includeHint: boolean): VisibleAirdropCrate {
    const view: VisibleAirdropCrate = {
      id: crate.id,
      coord: { ...crate.coord },
      turnsRemaining: crate.turnsRemaining,
    };
    if (includeHint) {
      view.weaponHint = crate.weaponReward;
    }
    return view;
  }

  public getClientStateForSlot(slot: 0 | 1): ClientGameState {
    const me = this.players[slot] ?? this.players[0];
    const opponentSlot = (1 - slot) as 0 | 1;
    const opponent = this.players[opponentSlot];
    const preset = this.getPreset();
    const myRadarAlive = this.isPlayerRadarAlive(slot);

    const serializedTargetGrid = me.targetGrid.map((row) => [...row]);
    if (this.phase === 'game_over' && opponent) {
      for (const reef of opponent.islands) {
        if (inBounds(reef, preset.boardSize) && serializedTargetGrid[reef.r][reef.c] === 'unknown') {
          serializedTargetGrid[reef.r][reef.c] = 'island';
        }
      }
    }

    return {
      roomCode: this.roomCode,
      phase: this.phase,
      config: { ...this.config },
      boardSize: preset.boardSize,
      mySlot: slot,
      players: [
        this.toPlayerSummary(this.players[0]),
        this.players[1] ? this.toPlayerSummary(this.players[1]) : null,
      ],
      islands: me.islands.map((pt) => ({ ...pt })),
      turnNumber: this.turnNumber,
      activeSlot: this.activeSlot,
      actionsRemaining: this.actionsRemaining,
      specialWeaponUsedThisTurn: this.specialWeaponUsedThisTurn,
      turnDeadlineMs: this.turnDeadlineMs,
      matchDeadlineMs: this.matchDeadlineMs,
      matchDurationSeconds: preset.matchDurationSeconds,
      myShips: me.ships.map((s) => ({
        ...s,
        anchor: { ...s.anchor },
        cells: s.cells.map((c) => ({
          coord: { ...c.coord },
          hp: c.hp,
          maxHp: c.maxHp,
          ...(c.napalmBurning ? { napalmBurning: true } : {}),
        })),
      })),
      myMines: me.mines.map((m) => ({
        coord: { ...m.coord },
        triggered: m.triggered,
      })),
      myBoardHits: me.myBoardHits.map((row) => [...row]),
      myWeapons: { ...me.weapons },
      myRadarAlive,
      targetGrid: serializedTargetGrid,
      activeAirdropsOnTarget: opponent
        ? opponent.activeAirdrops.map((ad) => this.serializeVisibleAirdrop(ad, myRadarAlive))
        : [],
      activeAirdropsOnMyBoard: me.activeAirdrops.map((ad) => this.serializeVisibleAirdrop(ad, myRadarAlive)),
      mySonarScans: me.sonarScans.map((sc) => ({
        ...sc,
        center: { ...sc.center },
      })),
      enemySunkShips: me.enemySunkShips.map((es) => ({
        instanceId: es.instanceId,
        classId: es.classId,
        cells: es.cells.map((c) => ({ ...c })),
      })),
      enemyTotalShips: preset.fleet.length,
      lastShot: this.lastShot
        ? {
            ...this.lastShot,
            target: { ...this.lastShot.target },
            impactedCells: this.lastShot.impactedCells.map((ic) => ({
              coord: { ...ic.coord },
              result: ic.result,
            })),
            mineRevealedOwnCoord: this.lastShot.mineRevealedOwnCoord
              ? { ...this.lastShot.mineRevealedOwnCoord }
              : undefined,
            collectedWeapons: [...this.lastShot.collectedWeapons],
            sunkShipAnnouncement: this.lastShot.sunkShipAnnouncement
              ? { ...this.lastShot.sunkShipAnnouncement }
              : undefined,
          }
        : null,
      battleLog: this.battleLog.map((entry) => ({ ...entry })),
      winnerSlot: this.winnerSlot,
      winReason: this.winReason,
      scoreSummary: this.computeScoreSummary(),
      seriesScore: {
        roundNumber: this.roundNumber,
        slot0Wins: this.slot0Wins,
        slot1Wins: this.slot1Wins,
        draws: this.draws,
        rounds: this.roundHistory.map((r) => ({ ...r })),
      },
      revealedEnemyShipsAtEnd:
        this.phase === 'game_over' && opponent
          ? opponent.ships.map((s) => ({
              ...s,
              anchor: { ...s.anchor },
              cells: s.cells.map((c) => ({
                coord: { ...c.coord },
                hp: c.hp,
                maxHp: c.maxHp,
              })),
            }))
          : undefined,
    };
  }
}
