import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  AVATAR_BADGE_COLORS,
  getRankTitleForElo,
  type AccountMatchRecord,
  type AccountMatchSeed,
  type LeaderboardEntry,
  type UserAccountPublic,
} from '@naval-command/shared';
import { CloudVaultStorage, type StoredUserRecord, type VaultData } from './CloudVaultStorage.js';

const INITIAL_ELO = 1000;
const MIN_ELO = 100;
const MAX_MATCHES_PER_USER = 200;
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const USERNAME_REGEX = /^[a-z0-9_.-]{3,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function hashSecret(secret: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? randomBytes(16).toString('hex');
  const derived = scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifySecret(secret: string, saltHex: string, expectedHashHex: string): boolean {
  try {
    const actual = scryptSync(secret, saltHex, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function generateRecoveryKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(12);
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `NC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function normalizeRecoveryKey(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

function sanitizeDisplayName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 20);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function base64UrlEncode(str: string): string {
  return Buffer.from(str, 'utf8').toString('base64url');
}

function base64UrlDecode(b64: string): string {
  return Buffer.from(b64, 'base64url').toString('utf8');
}

export interface RegisterInput {
  username: string;
  password: string;
  displayName?: string;
  email?: string;
  avatarColor?: string;
  guestMatches?: AccountMatchSeed[];
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export interface UpdateProfileInput {
  displayName?: string;
  avatarColor?: string;
  email?: string;
  currentPassword?: string;
  regenerateRecoveryKey?: boolean;
}

export interface NavalMatchOutcomeInput {
  roomCode: string;
  mode: 'online' | 'ai';
  mapSize: string;
  roundNumber: number;
  turnsPlayed: number;
  winnerSlot: 0 | 1 | null;
  winReason: 'elimination' | 'forfeit' | 'time_up' | 'draw';
  slot0: { userId?: string; name: string; damage: number };
  slot1: { userId?: string; name: string; damage: number };
}

export interface NavalMatchEloSummary {
  slot0EloDelta?: number;
  slot1EloDelta?: number;
  slot0EloAfter?: number;
  slot1EloAfter?: number;
}

export class AccountStore {
  private readonly vault: CloudVaultStorage;
  private readonly jwtSecret: string;
  private readonly usersById = new Map<string, StoredUserRecord>();
  private readonly userIdByUsername = new Map<string, string>();
  private readonly userIdByEmail = new Map<string, string>();

  constructor(options: { vault?: CloudVaultStorage; jwtSecret?: string } = {}) {
    this.vault = options.vault ?? new CloudVaultStorage();
    this.jwtSecret =
      (options.jwtSecret ?? process.env.AUTH_JWT_SECRET ?? '').trim() ||
      'naval-command-dev-jwt-secret-change-in-prod';
  }

  public async init(): Promise<void> {
    const data = await this.vault.loadInitial();
    this.usersById.clear();
    this.userIdByUsername.clear();
    this.userIdByEmail.clear();

    for (const u of data.users) {
      this.usersById.set(u.id, u);
      this.userIdByUsername.set(u.username.toLowerCase(), u.id);
      if (u.email) {
        this.userIdByEmail.set(u.email.toLowerCase(), u.id);
      }
    }
  }

  public isCloudPersistenceActive(): boolean {
    return this.vault.isCloudEnabled();
  }

  public getAccountCount(): number {
    return this.usersById.size;
  }

  private persist(): void {
    const snapshot: VaultData = {
      version: 1,
      updatedAt: Date.now(),
      users: Array.from(this.usersById.values()),
    };
    this.vault.saveSnapshot(snapshot);
  }

  public toPublicUser(u: StoredUserRecord, includeEmail = true): UserAccountPublic {
    return {
      id: u.id,
      username: u.username,
      email: includeEmail ? u.email : null,
      hasEmailLinked: Boolean(u.email),
      displayName: u.displayName,
      avatarColor: u.avatarColor,
      elo: u.elo,
      rankTitle: getRankTitleForElo(u.elo),
      pvpWins: u.pvpWins,
      pvpLosses: u.pvpLosses,
      pvpDraws: u.pvpDraws,
      totalMatches: u.totalMatches,
      createdAt: u.createdAt,
    };
  }

  public issueToken(userId: string): string {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
      JSON.stringify({
        sub: userId,
        iat: Date.now(),
        exp: Date.now() + TOKEN_TTL_MS,
      })
    );
    const sig = createHmac('sha256', this.jwtSecret)
      .update(`${header}.${payload}`)
      .digest('base64url');
    return `${header}.${payload}.${sig}`;
  }

  public verifyToken(token?: string | null): StoredUserRecord | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.trim().split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expectedSig = createHmac('sha256', this.jwtSecret)
      .update(`${header}.${payload}`)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    try {
      const decoded = JSON.parse(base64UrlDecode(payload)) as { sub?: string; exp?: number };
      if (!decoded.sub || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
        return null;
      }
      return this.usersById.get(decoded.sub) ?? null;
    } catch {
      return null;
    }
  }

  public register(
    input: RegisterInput
  ):
    | { ok: true; token: string; user: UserAccountPublic; recoveryKey?: string }
    | { ok: false; error: string } {
    const username = (input.username ?? '').trim().toLowerCase();
    if (!USERNAME_REGEX.test(username)) {
      return {
        ok: false,
        error: 'Tên đăng nhập gồm 3–20 ký tự chữ thường, số hoặc dấu chấm/gạch dưới (không dấu, không khoảng trắng).',
      };
    }

    const password = input.password ?? '';
    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      return { ok: false, error: 'Mật khẩu phải từ 6 đến 72 ký tự.' };
    }

    if (this.userIdByUsername.has(username)) {
      return { ok: false, error: `Tên đăng nhập "${username}" đã có người sử dụng.` };
    }

    let normalizedEmail: string | null = null;
    if (input.email && input.email.trim()) {
      normalizedEmail = input.email.trim().toLowerCase();
      if (!EMAIL_REGEX.test(normalizedEmail)) {
        return { ok: false, error: 'Địa chỉ Email bảo mật không hợp lệ.' };
      }
      if (this.userIdByEmail.has(normalizedEmail)) {
        return { ok: false, error: 'Email này đã được liên kết với một tài khoản khác.' };
      }
    }

    const displayName = sanitizeDisplayName(input.displayName, input.username.trim().slice(0, 20));
    const avatarColor =
      input.avatarColor && AVATAR_BADGE_COLORS.includes(input.avatarColor)
        ? input.avatarColor
        : AVATAR_BADGE_COLORS[this.usersById.size % AVATAR_BADGE_COLORS.length];

    const pw = hashSecret(password);
    let recoveryKey: string | undefined;
    let recoverySalt: string | null = null;
    let recoveryHash: string | null = null;

    if (normalizedEmail) {
      recoveryKey = generateRecoveryKey();
      const rk = hashSecret(normalizeRecoveryKey(recoveryKey));
      recoverySalt = rk.salt;
      recoveryHash = rk.hash;
    }

    const importedMatches: AccountMatchRecord[] = [];
    if (Array.isArray(input.guestMatches)) {
      for (const seed of input.guestMatches.slice(0, 50)) {
        if (!seed || typeof seed.playedAt !== 'number') continue;
        importedMatches.push({
          id: seed.id || randomUUID(),
          gameId: seed.gameId || 'naval-command',
          gameName: seed.gameName || 'Naval Command',
          playedAt: seed.playedAt,
          roomCode: String(seed.roomCode || 'LOCAL').slice(0, 12),
          mode: seed.mode === 'online' ? 'online' : 'ai',
          mapSize: String(seed.mapSize || '16x16').slice(0, 10),
          opponentName: sanitizeDisplayName(seed.opponentName, 'Đối thủ'),
          result: seed.result === 'win' || seed.result === 'loss' ? seed.result : 'draw',
          reason:
            seed.reason === 'elimination' ||
            seed.reason === 'forfeit' ||
            seed.reason === 'time_up'
              ? seed.reason
              : 'draw',
          myScore: Number(seed.myScore) || 0,
          enemyScore: Number(seed.enemyScore) || 0,
          turns: Number(seed.turns) || 0,
          roundNumber: Number(seed.roundNumber) || 1,
          eloBefore: INITIAL_ELO,
          eloAfter: INITIAL_ELO,
          eloDelta: 0,
        });
      }
    }

    const now = Date.now();
    const record: StoredUserRecord = {
      id: randomUUID(),
      username,
      email: normalizedEmail,
      displayName,
      avatarColor,
      passwordSalt: pw.salt,
      passwordHash: pw.hash,
      recoverySalt,
      recoveryHash,
      elo: INITIAL_ELO,
      pvpWins: 0,
      pvpLosses: 0,
      pvpDraws: 0,
      totalMatches: importedMatches.length,
      createdAt: now,
      updatedAt: now,
      matches: importedMatches,
    };

    this.usersById.set(record.id, record);
    this.userIdByUsername.set(username, record.id);
    if (normalizedEmail) {
      this.userIdByEmail.set(normalizedEmail, record.id);
    }
    this.persist();

    return {
      ok: true,
      token: this.issueToken(record.id),
      user: this.toPublicUser(record, true),
      recoveryKey,
    };
  }

  public login(
    input: LoginInput
  ): { ok: true; token: string; user: UserAccountPublic } | { ok: false; error: string } {
    const identifier = (input.identifier ?? '').trim().toLowerCase();
    const password = input.password ?? '';
    if (!identifier || !password) {
      return { ok: false, error: 'Vui lòng nhập Tên đăng nhập (hoặc Email) và Mật khẩu.' };
    }

    const userId =
      this.userIdByUsername.get(identifier) ?? this.userIdByEmail.get(identifier);
    if (!userId) {
      return { ok: false, error: 'Tài khoản hoặc mật khẩu không chính xác.' };
    }

    const user = this.usersById.get(userId);
    if (!user || !verifySecret(password, user.passwordSalt, user.passwordHash)) {
      return { ok: false, error: 'Tài khoản hoặc mật khẩu không chính xác.' };
    }

    return {
      ok: true,
      token: this.issueToken(user.id),
      user: this.toPublicUser(user, true),
    };
  }

  public getMe(
    userId: string,
    gameIdFilter?: string
  ): { ok: true; user: UserAccountPublic; matches: AccountMatchRecord[] } | { ok: false; error: string } {
    const user = this.usersById.get(userId);
    if (!user) {
      return { ok: false, error: 'Không tìm thấy tài khoản.' };
    }

    const matches =
      gameIdFilter && gameIdFilter !== 'all'
        ? user.matches.filter((m) => m.gameId === gameIdFilter)
        : user.matches;

    return {
      ok: true,
      user: this.toPublicUser(user, true),
      matches,
    };
  }

  public updateProfile(
    userId: string,
    input: UpdateProfileInput
  ):
    | { ok: true; user: UserAccountPublic; recoveryKey?: string }
    | { ok: false; error: string } {
    const user = this.usersById.get(userId);
    if (!user) {
      return { ok: false, error: 'Không tìm thấy tài khoản.' };
    }

    if (input.displayName !== undefined) {
      const cleaned = sanitizeDisplayName(input.displayName, '');
      if (cleaned.length < 2) {
        return { ok: false, error: 'Tên hiển thị phải từ 2 đến 20 ký tự.' };
      }
      user.displayName = cleaned;
    }

    if (input.avatarColor && AVATAR_BADGE_COLORS.includes(input.avatarColor)) {
      user.avatarColor = input.avatarColor;
    }

    let recoveryKey: string | undefined;
    const wantsEmailChange =
      input.email !== undefined &&
      (input.email.trim().toLowerCase() || null) !== user.email;

    if (wantsEmailChange || input.regenerateRecoveryKey) {
      if (
        !input.currentPassword ||
        !verifySecret(input.currentPassword, user.passwordSalt, user.passwordHash)
      ) {
        return {
          ok: false,
          error: 'Vui lòng nhập đúng mật khẩu hiện tại để thay đổi Email bảo mật hoặc tạo lại Mã khôi phục.',
        };
      }

      if (wantsEmailChange) {
        const nextEmail = (input.email ?? '').trim().toLowerCase();
        if (!nextEmail) {
          if (user.email) this.userIdByEmail.delete(user.email);
          user.email = null;
          user.recoverySalt = null;
          user.recoveryHash = null;
        } else {
          if (!EMAIL_REGEX.test(nextEmail)) {
            return { ok: false, error: 'Địa chỉ Email bảo mật không hợp lệ.' };
          }
          const existingOwner = this.userIdByEmail.get(nextEmail);
          if (existingOwner && existingOwner !== user.id) {
            return { ok: false, error: 'Email này đã được sử dụng bởi tài khoản khác.' };
          }
          if (user.email) {
            this.userIdByEmail.delete(user.email);
          }
          user.email = nextEmail;
          this.userIdByEmail.set(nextEmail, user.id);
        }
      }

      if (user.email) {
        recoveryKey = generateRecoveryKey();
        const rk = hashSecret(normalizeRecoveryKey(recoveryKey));
        user.recoverySalt = rk.salt;
        user.recoveryHash = rk.hash;
      }
    }

    user.updatedAt = Date.now();
    this.persist();

    return {
      ok: true,
      user: this.toPublicUser(user, true),
      recoveryKey,
    };
  }

  public changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): { ok: true } | { ok: false; error: string } {
    const user = this.usersById.get(userId);
    if (!user) return { ok: false, error: 'Không tìm thấy tài khoản.' };

    if (!verifySecret(currentPassword ?? '', user.passwordSalt, user.passwordHash)) {
      return { ok: false, error: 'Mật khẩu hiện tại không đúng.' };
    }
    if (!newPassword || newPassword.length < 6 || newPassword.length > 72) {
      return { ok: false, error: 'Mật khẩu mới phải từ 6 đến 72 ký tự.' };
    }

    const pw = hashSecret(newPassword);
    user.passwordSalt = pw.salt;
    user.passwordHash = pw.hash;
    user.updatedAt = Date.now();
    this.persist();

    return { ok: true };
  }

  public recoverPasswordByEmail(
    emailRaw: string,
    recoveryKeyRaw: string,
    newPassword: string
  ):
    | { ok: true; token: string; user: UserAccountPublic; recoveryKey: string }
    | { ok: false; error: string } {
    const email = (emailRaw ?? '').trim().toLowerCase();
    const recoveryKey = normalizeRecoveryKey(recoveryKeyRaw ?? '');
    if (!email || !recoveryKey) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ Email đã liên kết và Mã khôi phục bảo mật.' };
    }
    if (!newPassword || newPassword.length < 6 || newPassword.length > 72) {
      return { ok: false, error: 'Mật khẩu mới phải từ 6 đến 72 ký tự.' };
    }

    const userId = this.userIdByEmail.get(email);
    const user = userId ? this.usersById.get(userId) : undefined;
    if (
      !user ||
      !user.recoverySalt ||
      !user.recoveryHash ||
      !verifySecret(recoveryKey, user.recoverySalt, user.recoveryHash)
    ) {
      return { ok: false, error: 'Email hoặc Mã khôi phục bảo mật không chính xác.' };
    }

    const pw = hashSecret(newPassword);
    user.passwordSalt = pw.salt;
    user.passwordHash = pw.hash;

    const freshRecoveryKey = generateRecoveryKey();
    const rk = hashSecret(normalizeRecoveryKey(freshRecoveryKey));
    user.recoverySalt = rk.salt;
    user.recoveryHash = rk.hash;
    user.updatedAt = Date.now();
    this.persist();

    return {
      ok: true,
      token: this.issueToken(user.id),
      user: this.toPublicUser(user, true),
      recoveryKey: freshRecoveryKey,
    };
  }

  public recordNavalMatchOutcome(input: NavalMatchOutcomeInput): NavalMatchEloSummary {
    const u0 = input.slot0.userId ? this.usersById.get(input.slot0.userId) : undefined;
    const u1 = input.slot1.userId ? this.usersById.get(input.slot1.userId) : undefined;
    if (!u0 && !u1) return {};

    const isRankedPvp =
      input.mode === 'online' && !(u0 && u1 && u0.id === u1.id);

    const elo0Before = u0 ? u0.elo : INITIAL_ELO;
    const elo1Before = u1 ? u1.elo : INITIAL_ELO;

    let delta0 = 0;
    let delta1 = 0;

    if (isRankedPvp) {
      const kFactor = u0 && u1 ? 32 : 24;
      const expected0 = 1 / (1 + Math.pow(10, (elo1Before - elo0Before) / 400));
      const expected1 = 1 - expected0;
      const actual0 =
        input.winnerSlot === 0 ? 1 : input.winnerSlot === 1 ? 0 : 0.5;
      const actual1 = 1 - actual0;

      if (u0) delta0 = Math.round(kFactor * (actual0 - expected0));
      if (u1) delta1 = Math.round(kFactor * (actual1 - expected1));
    }

    const now = Date.now();
    const resultSummary: NavalMatchEloSummary = {};

    if (u0) {
      const res0: 'win' | 'loss' | 'draw' =
        input.winnerSlot === 0 ? 'win' : input.winnerSlot === 1 ? 'loss' : 'draw';
      const nextElo0 = Math.max(MIN_ELO, elo0Before + delta0);
      u0.elo = nextElo0;
      if (isRankedPvp) {
        if (res0 === 'win') u0.pvpWins += 1;
        else if (res0 === 'loss') u0.pvpLosses += 1;
        else u0.pvpDraws += 1;
      }
      u0.totalMatches += 1;
      u0.updatedAt = now;
      u0.matches.unshift({
        id: randomUUID(),
        gameId: 'naval-command',
        gameName: 'Naval Command',
        playedAt: now,
        roomCode: input.roomCode,
        mode: input.mode,
        mapSize: input.mapSize,
        opponentName: input.slot1.name,
        opponentUserId: u1?.id,
        result: res0,
        reason: input.winReason,
        myScore: input.slot0.damage,
        enemyScore: input.slot1.damage,
        turns: input.turnsPlayed,
        roundNumber: input.roundNumber,
        eloBefore: elo0Before,
        eloAfter: nextElo0,
        eloDelta: delta0,
      });
      if (u0.matches.length > MAX_MATCHES_PER_USER) {
        u0.matches.length = MAX_MATCHES_PER_USER;
      }
      resultSummary.slot0EloDelta = delta0;
      resultSummary.slot0EloAfter = nextElo0;
    }

    if (u1 && (!u0 || u1.id !== u0.id)) {
      const res1: 'win' | 'loss' | 'draw' =
        input.winnerSlot === 1 ? 'win' : input.winnerSlot === 0 ? 'loss' : 'draw';
      const nextElo1 = Math.max(MIN_ELO, elo1Before + delta1);
      u1.elo = nextElo1;
      if (isRankedPvp) {
        if (res1 === 'win') u1.pvpWins += 1;
        else if (res1 === 'loss') u1.pvpLosses += 1;
        else u1.pvpDraws += 1;
      }
      u1.totalMatches += 1;
      u1.updatedAt = now;
      u1.matches.unshift({
        id: randomUUID(),
        gameId: 'naval-command',
        gameName: 'Naval Command',
        playedAt: now,
        roomCode: input.roomCode,
        mode: input.mode,
        mapSize: input.mapSize,
        opponentName: input.slot0.name,
        opponentUserId: u0?.id,
        result: res1,
        reason: input.winReason,
        myScore: input.slot1.damage,
        enemyScore: input.slot0.damage,
        turns: input.turnsPlayed,
        roundNumber: input.roundNumber,
        eloBefore: elo1Before,
        eloAfter: nextElo1,
        eloDelta: delta1,
      });
      if (u1.matches.length > MAX_MATCHES_PER_USER) {
        u1.matches.length = MAX_MATCHES_PER_USER;
      }
      resultSummary.slot1EloDelta = delta1;
      resultSummary.slot1EloAfter = nextElo1;
    }

    this.persist();
    return resultSummary;
  }

  /** Shared SSO endpoint helper for future games (Game_02, Game_03, ...) */
  public recordExternalGameMatch(
    userId: string,
    seed: AccountMatchSeed
  ): { ok: true; record: AccountMatchRecord } | { ok: false; error: string } {
    const user = this.usersById.get(userId);
    if (!user) return { ok: false, error: 'Không tìm thấy tài khoản.' };

    const record: AccountMatchRecord = {
      id: randomUUID(),
      gameId: String(seed.gameId || 'external-game').slice(0, 32),
      gameName: String(seed.gameName || 'Game Chiến Thuật').slice(0, 40),
      playedAt: Date.now(),
      roomCode: String(seed.roomCode || 'MATCH').slice(0, 12),
      mode: seed.mode === 'online' ? 'online' : 'ai',
      mapSize: String(seed.mapSize || 'Chuẩn').slice(0, 16),
      opponentName: sanitizeDisplayName(seed.opponentName, 'Đối thủ'),
      result: seed.result === 'win' || seed.result === 'loss' ? seed.result : 'draw',
      reason:
        seed.reason === 'elimination' ||
        seed.reason === 'forfeit' ||
        seed.reason === 'time_up'
          ? seed.reason
          : 'draw',
      myScore: Number(seed.myScore) || 0,
      enemyScore: Number(seed.enemyScore) || 0,
      turns: Number(seed.turns) || 0,
      roundNumber: Number(seed.roundNumber) || 1,
      eloBefore: user.elo,
      eloAfter: user.elo,
      eloDelta: 0,
    };

    user.totalMatches += 1;
    user.updatedAt = Date.now();
    user.matches.unshift(record);
    if (user.matches.length > MAX_MATCHES_PER_USER) {
      user.matches.length = MAX_MATCHES_PER_USER;
    }
    this.persist();
    return { ok: true, record };
  }

  public getLeaderboard(limit = 50): LeaderboardEntry[] {
    const sorted = Array.from(this.usersById.values()).sort((a, b) => {
      if (b.elo !== a.elo) return b.elo - a.elo;
      if (b.pvpWins !== a.pvpWins) return b.pvpWins - a.pvpWins;
      return b.totalMatches - a.totalMatches;
    });

    return sorted.slice(0, Math.max(1, Math.min(100, limit))).map((u, idx) => ({
      rank: idx + 1,
      userId: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarColor: u.avatarColor,
      elo: u.elo,
      rankTitle: getRankTitleForElo(u.elo),
      pvpWins: u.pvpWins,
      pvpLosses: u.pvpLosses,
      pvpDraws: u.pvpDraws,
      totalMatches: u.totalMatches,
    }));
  }
}
