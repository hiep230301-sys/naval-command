import type {
  ClientGameState,
  DifficultyMode,
  MapSizeId,
} from '@naval-command/shared';

export interface PersonalMatchEntry {
  id: string;
  finishedAt: number;
  roomCode: string;
  roundNumber: number;
  myName: string;
  opponentName: string;
  vsAi: boolean;
  mapSize: MapSizeId;
  difficulty: DifficultyMode;
  result: 'win' | 'loss' | 'draw';
  winReason: 'elimination' | 'forfeit' | 'time_up' | 'draw';
  myDamage: number;
  enemyDamage: number;
  mySunk: number;
  enemySunk: number;
  turnsPlayed: number;
}

export interface PersonalHistoryStats {
  total: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
}

const HISTORY_STORAGE_KEY = 'naval_command_match_history_v1';
const MAX_STORED_MATCHES = 50;

export function loadMatchHistory(): PersonalMatchEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as PersonalMatchEntry[];
  } catch {
    return [];
  }
}

export function saveMatchHistory(entries: PersonalMatchEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_STORED_MATCHES))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function clearMatchHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function recordCompletedMatchFromState(
  state: ClientGameState
): PersonalMatchEntry[] {
  const existing = loadMatchHistory();
  if (state.phase !== 'game_over') return existing;

  const rounds = state.seriesScore?.rounds ?? [];
  const latestRound = rounds[rounds.length - 1];
  const roundNum = latestRound?.roundNumber ?? state.seriesScore?.roundNumber ?? 1;
  const finishedStamp = latestRound?.finishedAt ?? Date.now();
  const entryId = `${state.roomCode}-R${roundNum}-${latestRound ? latestRound.turnsPlayed : state.turnNumber}`;

  if (existing.some((e) => e.id === entryId)) {
    return existing;
  }

  const mySlot = state.mySlot;
  const enemySlot: 0 | 1 = mySlot === 0 ? 1 : 0;
  const myPlayer = state.players[mySlot];
  const enemyPlayer = state.players[enemySlot];

  const myDamage =
    mySlot === 0
      ? state.scoreSummary?.slot0Damage ?? 0
      : state.scoreSummary?.slot1Damage ?? 0;
  const enemyDamage =
    mySlot === 0
      ? state.scoreSummary?.slot1Damage ?? 0
      : state.scoreSummary?.slot0Damage ?? 0;
  const mySunk =
    mySlot === 0
      ? state.scoreSummary?.slot0Sunk ?? 0
      : state.scoreSummary?.slot1Sunk ?? 0;
  const enemySunk =
    mySlot === 0
      ? state.scoreSummary?.slot1Sunk ?? 0
      : state.scoreSummary?.slot0Sunk ?? 0;

  let result: 'win' | 'loss' | 'draw' = 'draw';
  if (state.winnerSlot !== null && state.winReason !== 'draw') {
    result = state.winnerSlot === mySlot ? 'win' : 'loss';
  }

  const entry: PersonalMatchEntry = {
    id: entryId,
    finishedAt: finishedStamp,
    roomCode: state.roomCode,
    roundNumber: roundNum,
    myName: myPlayer?.name ?? 'Bạn',
    opponentName: enemyPlayer?.name ?? 'Đối phương',
    vsAi: state.config.vsAi,
    mapSize: state.config.mapSize,
    difficulty: state.config.difficulty,
    result,
    winReason: state.winReason ?? 'elimination',
    myDamage,
    enemyDamage,
    mySunk,
    enemySunk,
    turnsPlayed: latestRound?.turnsPlayed ?? state.turnNumber,
  };

  const updated = [entry, ...existing].slice(0, MAX_STORED_MATCHES);
  saveMatchHistory(updated);
  return updated;
}

export function computePersonalStats(
  entries: PersonalMatchEntry[]
): PersonalHistoryStats {
  const total = entries.length;
  let wins = 0;
  let losses = 0;
  let draws = 0;

  for (const e of entries) {
    if (e.result === 'win') wins += 1;
    else if (e.result === 'loss') losses += 1;
    else draws += 1;
  }

  // Entries are newest-first
  let currentStreak = 0;
  for (const e of entries) {
    if (e.result === 'win') currentStreak += 1;
    else break;
  }

  let bestStreak = 0;
  let run = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].result === 'win') {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 0;
    }
  }

  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  return { total, wins, losses, draws, winRate, currentStreak, bestStreak };
}
