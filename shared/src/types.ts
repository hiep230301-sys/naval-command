export type MapSizeId = '12x12' | '16x16' | '20x20';
export type DifficultyMode = 'standard' | 'encrypted' | 'silent_sea';
export type AiDifficulty = 'easy' | 'medium' | 'hard';
export type TurnTimerSeconds = 0 | 15 | 30 | 60;
export type Rotation = 0 | 90 | 180 | 270;

export interface Coord {
  r: number;
  c: number;
}

export type ShipClassId =
  | 'dreadnought_2x3'
  | 'carrier_t'
  | 'catamaran_u'
  | 'cruiser_l'
  | 'destroyer_z'
  | 'radar_2x2'
  | 'submarine_1x3'
  | 'patrol_1x2';

export type ShipPerkId = 'armored_citadel' | 'radar_uplink' | 'stealth_sonar' | 'none';

export interface ShipDefinition {
  classId: ShipClassId;
  name: string;
  code: string;
  baseOffsets: Coord[];
  /** Index inside baseOffsets that starts with 2 HP (Armored Citadel) */
  armoredBaseIndex?: number;
  perk: ShipPerkId;
  perkName?: string;
  perkDescription?: string;
  color: string;
}

export interface PlacedShipInput {
  instanceId: string;
  classId: ShipClassId;
  anchor: Coord;
  rotation: Rotation;
  flipped: boolean;
}

export interface ShipCellStatus {
  coord: Coord;
  hp: number;
  maxHp: number;
  /** True if hit by Napalm and scheduled to spread 1 fire damage to an adjacent cell of this ship */
  napalmBurning?: boolean;
}

export interface OwnShipState {
  instanceId: string;
  classId: ShipClassId;
  anchor: Coord;
  rotation: Rotation;
  flipped: boolean;
  cells: ShipCellStatus[];
  sunk: boolean;
}

export type WeaponId = 'standard' | 'cross' | 'torpedo' | 'carpet' | 'napalm' | 'sonar';

export type TorpedoDirection = 'from_left' | 'from_right' | 'from_top' | 'from_bottom';

export type WeaponTargetingMode = 'single' | 'cross' | 'area_3x3' | 'line_torpedo';

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  shortName: string;
  description: string;
  isSpecial: boolean;
  targetingMode: WeaponTargetingMode;
}

/** standard is -1 (infinite), special weapons are >= 0 */
export type WeaponInventory = Record<WeaponId, number>;

export interface FireShotPayload {
  weaponId: WeaponId;
  target: Coord;
  torpedoDirection?: TorpedoDirection;
}

export type TargetCellStatus =
  | 'unknown'
  | 'island'
  | 'miss'
  | 'hit'
  | 'armor_cracked'
  | 'sunk'
  | 'mine_triggered'
  | 'crate_collected';

export type OwnCellOverlayStatus =
  | 'none'
  | 'enemy_miss'
  | 'enemy_hit'
  | 'enemy_armor_cracked'
  | 'mine_exploded'
  | 'revealed_by_mine';

export interface VisibleAirdropCrate {
  id: string;
  coord: Coord;
  turnsRemaining: number;
  /** Only populated if the viewing player's Radar 2x2 ship is still afloat */
  weaponHint?: WeaponId;
}

export interface SonarScanMarker {
  id: string;
  center: Coord;
  detectedCount: number;
  turnNumber: number;
}

export interface ConfirmedSunkEnemyShip {
  instanceId: string;
  /** 'unknown' when difficulty === 'encrypted' */
  classId: ShipClassId | 'unknown';
  /** Populated only in 'standard' difficulty */
  cells: Coord[];
}

export type GamePhase = 'lobby_waiting' | 'placement' | 'battle' | 'game_over';

export interface RoomConfig {
  mapSize: MapSizeId;
  difficulty: DifficultyMode;
  turnTimerSeconds: TurnTimerSeconds;
  vsAi: boolean;
  aiDifficulty: AiDifficulty;
}

export interface PlayerSummary {
  slot: 0 | 1;
  name: string;
  connected: boolean;
  ready: boolean;
  isAi: boolean;
  rematchRequested: boolean;
  userId?: string;
  elo?: number;
}

export interface ShotOutcomeSummary {
  id: string;
  shooterSlot: 0 | 1;
  weaponId: WeaponId;
  target: Coord;
  torpedoDirection?: TorpedoDirection;
  impactedCells: Array<{ coord: Coord; result: TargetCellStatus }>;
  hitAnyShip: boolean;
  triggeredMine: boolean;
  /** Populated if hitting an enemy mine revealed a random unshot cell on shooter's own board */
  mineRevealedOwnCoord?: Coord;
  collectedWeapons: WeaponId[];
  sonarCount?: number;
  sunkShipAnnouncement?: {
    className?: string;
    encrypted: boolean;
  };
  actionRefunded: boolean;
}

export type BattleLogType =
  | 'info'
  | 'hit'
  | 'miss'
  | 'sunk'
  | 'mine'
  | 'crate'
  | 'napalm'
  | 'sonar'
  | 'radio';

export interface BattleLogEntry {
  id: string;
  turn: number;
  timestamp: number;
  type: BattleLogType;
  message: string;
  actorSlot?: 0 | 1;
}

export type RadioQuickMessageId =
  | 'radar_locked'
  | 'nice_shot'
  | 'close_call'
  | 'trap_waiting'
  | 'full_salvo'
  | 'gg_wp';

export interface MatchScoreSummary {
  slot0Damage: number;
  slot1Damage: number;
  slot0Sunk: number;
  slot1Sunk: number;
}

export interface RoomRoundRecord {
  roundNumber: number;
  finishedAt: number;
  mapSize: MapSizeId;
  difficulty: DifficultyMode;
  winnerSlot: 0 | 1 | null;
  winReason: 'elimination' | 'forfeit' | 'time_up' | 'draw';
  turnsPlayed: number;
  slot0Name: string;
  slot1Name: string;
  slot0Damage: number;
  slot1Damage: number;
  slot0Sunk: number;
  slot1Sunk: number;
  slot0EloDelta?: number;
  slot1EloDelta?: number;
  slot0EloAfter?: number;
  slot1EloAfter?: number;
}

export interface RoomSeriesScore {
  roundNumber: number;
  slot0Wins: number;
  slot1Wins: number;
  draws: number;
  rounds: RoomRoundRecord[];
}

export interface ClientGameState {
  roomCode: string;
  phase: GamePhase;
  config: RoomConfig;
  boardSize: number;
  mySlot: 0 | 1;
  players: [PlayerSummary, PlayerSummary | null];
  islands: Coord[];
  turnNumber: number;
  activeSlot: 0 | 1;
  actionsRemaining: number;
  specialWeaponUsedThisTurn: boolean;
  turnDeadlineMs: number | null;
  matchDeadlineMs: number | null;
  matchDurationSeconds: number;
  myShips: OwnShipState[];
  myMines: Array<{ coord: Coord; triggered: boolean }>;
  myBoardHits: OwnCellOverlayStatus[][];
  myWeapons: WeaponInventory;
  myRadarAlive: boolean;
  targetGrid: TargetCellStatus[][] ;
  activeAirdropsOnTarget: VisibleAirdropCrate[];
  activeAirdropsOnMyBoard: VisibleAirdropCrate[];
  mySonarScans: SonarScanMarker[];
  enemySunkShips: ConfirmedSunkEnemyShip[];
  enemyTotalShips: number;
  lastShot: ShotOutcomeSummary | null;
  battleLog: BattleLogEntry[];
  winnerSlot: 0 | 1 | null;
  winReason?: 'elimination' | 'forfeit' | 'time_up' | 'draw';
  scoreSummary?: MatchScoreSummary;
  seriesScore: RoomSeriesScore;
  revealedEnemyShipsAtEnd?: OwnShipState[];
}

export interface FleetSubmissionPayload {
  ships: PlacedShipInput[];
  mines: Coord[];
}

export interface SessionEstablishedPayload {
  roomCode: string;
  sessionToken: string;
  slot: 0 | 1;
}

export interface UserAccountPublic {
  id: string;
  username: string;
  email: string | null;
  hasEmailLinked: boolean;
  displayName: string;
  avatarColor: string;
  elo: number;
  rankTitle: string;
  pvpWins: number;
  pvpLosses: number;
  pvpDraws: number;
  totalMatches: number;
  createdAt: number;
}

export interface AccountMatchRecord {
  id: string;
  gameId: string;
  gameName: string;
  playedAt: number;
  roomCode: string;
  mode: 'online' | 'ai';
  mapSize: string;
  opponentName: string;
  opponentUserId?: string;
  result: 'win' | 'loss' | 'draw';
  reason: 'elimination' | 'forfeit' | 'time_up' | 'draw';
  myScore: number;
  enemyScore: number;
  turns: number;
  roundNumber: number;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
}

export interface AccountMatchSeed {
  id?: string;
  gameId?: string;
  gameName?: string;
  playedAt: number;
  roomCode: string;
  mode: 'online' | 'ai';
  mapSize: string;
  opponentName: string;
  result: 'win' | 'loss' | 'draw';
  reason: 'elimination' | 'forfeit' | 'time_up' | 'draw';
  myScore: number;
  enemyScore: number;
  turns: number;
  roundNumber: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  elo: number;
  rankTitle: string;
  pvpWins: number;
  pvpLosses: number;
  pvpDraws: number;
  totalMatches: number;
}

export interface ClientToServerEvents {
  create_room: (
    payload: { playerName: string; config: RoomConfig; authToken?: string },
    ack: (res: { ok: true; session: SessionEstablishedPayload } | { ok: false; error: string }) => void
  ) => void;
  join_room: (
    payload: { roomCode: string; playerName: string; authToken?: string },
    ack: (res: { ok: true; session: SessionEstablishedPayload } | { ok: false; error: string }) => void
  ) => void;
  quick_match: (
    payload: { playerName: string; preferredMapSize?: MapSizeId; authToken?: string },
    ack: (res: { ok: true; status: 'queued' | 'matched'; session?: SessionEstablishedPayload } | { ok: false; error: string }) => void
  ) => void;
  cancel_quick_match: () => void;
  reconnect_session: (
    payload: { roomCode: string; sessionToken: string },
    ack: (res: { ok: true; session: SessionEstablishedPayload } | { ok: false; error: string }) => void
  ) => void;
  update_room_config: (payload: Partial<RoomConfig>) => void;
  submit_placement: (
    payload: FleetSubmissionPayload,
    ack: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  unready_placement: () => void;
  fire_shot: (
    payload: FireShotPayload,
    ack: (res: { ok: true; outcome: ShotOutcomeSummary } | { ok: false; error: string }) => void
  ) => void;
  send_radio: (payload: { messageId?: RadioQuickMessageId; customText?: string }) => void;
  request_rematch: () => void;
  reset_series_score: () => void;
  leave_room: () => void;
}

export interface ServerToClientEvents {
  game_state: (state: ClientGameState) => void;
  quick_matched: (session: SessionEstablishedPayload) => void;
  shot_fired: (outcome: ShotOutcomeSummary) => void;
  radio_message: (entry: BattleLogEntry) => void;
  error_notice: (message: string) => void;
}
