import type {
  AccountMatchRecord,
  AccountMatchSeed,
  LeaderboardEntry,
  UserAccountPublic,
} from '@naval-command/shared';
import type { PersonalMatchEntry } from '../storage/matchHistoryStore';

export const SHARED_AUTH_TOKEN_KEY = 'shared_game_hub_auth_token';
export const SHARED_AUTH_USER_KEY = 'shared_game_hub_user';

const API_BASE = ((import.meta as unknown as { env?: Record<string, string> }).env
  ?.VITE_SSO_API_BASE ?? '').replace(/\/+$/, '');

export function loadStoredAuthToken(): string | null {
  try {
    return window.localStorage.getItem(SHARED_AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function loadCachedAuthUser(): UserAccountPublic | null {
  try {
    const raw = window.localStorage.getItem(SHARED_AUTH_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserAccountPublic;
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: UserAccountPublic): void {
  try {
    window.localStorage.setItem(SHARED_AUTH_TOKEN_KEY, token);
    window.localStorage.setItem(SHARED_AUTH_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function updateCachedAuthUser(user: UserAccountPublic): void {
  try {
    window.localStorage.setItem(SHARED_AUTH_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function clearAuthSession(): void {
  try {
    window.localStorage.removeItem(SHARED_AUTH_TOKEN_KEY);
    window.localStorage.removeItem(SHARED_AUTH_USER_KEY);
  } catch {
    // ignore
  }
}

export function convertLocalHistoryToSeeds(entries: PersonalMatchEntry[]): AccountMatchSeed[] {
  return entries.slice(0, 50).map((e) => ({
    id: e.id,
    gameId: 'naval-command',
    gameName: 'Naval Command',
    playedAt: e.finishedAt,
    roomCode: e.roomCode,
    mode: e.vsAi ? 'ai' : 'online',
    mapSize: e.mapSize,
    opponentName: e.opponentName,
    result: e.result,
    reason: e.winReason,
    myScore: e.myDamage,
    enemyScore: e.enemyDamage,
    turns: e.turnsPlayed,
    roundNumber: e.roundNumber,
  }));
}

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });
  return (await res.json()) as T;
}

export async function apiRegisterAccount(params: {
  username: string;
  password: string;
  displayName?: string;
  email?: string;
  avatarColor?: string;
  guestMatches?: AccountMatchSeed[];
}): Promise<
  | { ok: true; token: string; user: UserAccountPublic; recoveryKey?: string }
  | { ok: false; error: string }
> {
  try {
    return await requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    return { ok: false, error: 'Không thể kết nối máy chủ xác thực.' };
  }
}

export async function apiLoginAccount(params: {
  identifier: string;
  password: string;
}): Promise<{ ok: true; token: string; user: UserAccountPublic } | { ok: false; error: string }> {
  try {
    return await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    return { ok: false, error: 'Không thể kết nối máy chủ xác thực.' };
  }
}

export async function apiFetchMe(
  token: string,
  gameId = 'all'
): Promise<
  | { ok: true; user: UserAccountPublic; matches: AccountMatchRecord[] }
  | { ok: false; error: string }
> {
  try {
    return await requestJson(
      `/api/auth/me?gameId=${encodeURIComponent(gameId)}`,
      { method: 'GET' },
      token
    );
  } catch {
    return { ok: false, error: 'Không thể đồng bộ hồ sơ tài khoản.' };
  }
}

export async function apiUpdateProfile(
  token: string,
  params: {
    displayName?: string;
    avatarColor?: string;
    email?: string;
    currentPassword?: string;
    regenerateRecoveryKey?: boolean;
  }
): Promise<
  | { ok: true; user: UserAccountPublic; recoveryKey?: string }
  | { ok: false; error: string }
> {
  try {
    return await requestJson(
      '/api/auth/profile',
      {
        method: 'PATCH',
        body: JSON.stringify(params),
      },
      token
    );
  } catch {
    return { ok: false, error: 'Lỗi kết nối khi cập nhật hồ sơ.' };
  }
}

export async function apiChangePassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    return await requestJson(
      '/api/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      },
      token
    );
  } catch {
    return { ok: false, error: 'Lỗi kết nối khi đổi mật khẩu.' };
  }
}

export async function apiRecoverPassword(params: {
  email: string;
  recoveryKey: string;
  newPassword: string;
}): Promise<
  | { ok: true; token: string; user: UserAccountPublic; recoveryKey: string }
  | { ok: false; error: string }
> {
  try {
    return await requestJson('/api/auth/recover-password', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    return { ok: false, error: 'Lỗi kết nối khi khôi phục mật khẩu.' };
  }
}

export async function apiFetchLeaderboard(
  limit = 50
): Promise<{ ok: true; leaderboard: LeaderboardEntry[] } | { ok: false; error: string }> {
  try {
    return await requestJson(`/api/leaderboard?limit=${limit}`, { method: 'GET' });
  } catch {
    return { ok: false, error: 'Không thể tải bảng xếp hạng.' };
  }
}
