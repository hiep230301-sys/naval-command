import { randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  DEFAULT_ROOM_CONFIG,
  type BattleLogEntry,
  type ClientToServerEvents,
  type MapSizeId,
  type RoomConfig,
  type RoomRoundRecord,
  type ServerToClientEvents,
  type SessionEstablishedPayload,
  type ShotOutcomeSummary,
} from '@naval-command/shared';
import type { AccountStore } from '../auth/AccountStore.js';
import { GameRoom, sanitizeRoomConfig } from '../engine/GameRoom.js';

export type TypedServer = Server<ClientToServerEvents, ServerToClientEvents>;
export type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

interface RoomMembership {
  roomCode: string;
  slot: 0 | 1;
}

interface QuickMatchEntry {
  socket: TypedSocket;
  playerName: string;
  userId?: string;
  elo?: number;
  preferredMapSize?: MapSizeId;
  queuedAt: number;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DISCONNECT_GRACE_MS = 60_000;
const STALE_ROOM_MAX_IDLE_MS = 2 * 60 * 60 * 1000; // 2 hours
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 24);
  return cleaned.length > 0 ? cleaned : fallback;
}

export class RoomManager {
  private readonly io: TypedServer;
  private readonly accountStore?: AccountStore;
  private readonly rooms = new Map<string, GameRoom>();
  private readonly socketToMember = new Map<string, RoomMembership>();
  private readonly disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly quickMatchQueue: QuickMatchEntry[] = [];
  private readonly radioTimestamps = new Map<string, number[]>();
  private readonly cleanupHandle: ReturnType<typeof setInterval>;

  constructor(io: TypedServer, accountStore?: AccountStore) {
    this.io = io;
    this.accountStore = accountStore;
    this.cleanupHandle = setInterval(() => {
      this.sweepStaleRooms();
    }, CLEANUP_INTERVAL_MS);
    this.cleanupHandle.unref?.();
  }

  private resolvePlayerIdentity(
    rawName: unknown,
    authToken: string | undefined,
    fallback: string
  ): { playerName: string; userId?: string; elo?: number } {
    const authUser = this.accountStore?.verifyToken(authToken);
    if (authUser) {
      return {
        playerName: authUser.displayName,
        userId: authUser.id,
        elo: authUser.elo,
      };
    }
    return {
      playerName: sanitizePlayerName(rawName, fallback),
    };
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getQueueCount(): number {
    return this.quickMatchQueue.length;
  }

  public dispose(): void {
    clearInterval(this.cleanupHandle);
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectTimers.clear();
    for (const room of this.rooms.values()) {
      room.dispose();
    }
    this.rooms.clear();
    this.socketToMember.clear();
    this.quickMatchQueue.length = 0;
  }

  public registerSocket(socket: TypedSocket): void {
    socket.on('create_room', (payload, ack) => {
      try {
        this.removeFromQueue(socket.id);
        this.leaveCurrentRoomIfAny(socket.id);

        const identity = this.resolvePlayerIdentity(
          payload?.playerName,
          payload?.authToken,
          'Đô Đốc 1'
        );
        const config = sanitizeRoomConfig(payload?.config, DEFAULT_ROOM_CONFIG);
        const roomCode = this.generateUniqueRoomCode();
        const sessionToken = randomUUID();

        const room = this.instantiateRoom({
          roomCode,
          hostName: identity.playerName,
          hostUserId: identity.userId,
          hostElo: identity.elo,
          hostSessionToken: sessionToken,
          hostSocketId: socket.id,
          config,
        });

        this.rooms.set(roomCode, room);
        this.socketToMember.set(socket.id, { roomCode, slot: 0 });

        const session: SessionEstablishedPayload = {
          roomCode,
          sessionToken,
          slot: 0,
        };
        ack?.({ ok: true, session });
        this.broadcastRoomState(room);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể tạo phòng lúc này.';
        ack?.({ ok: false, error: msg });
      }
    });

    socket.on('join_room', (payload, ack) => {
      try {
        const roomCode = (payload?.roomCode ?? '').trim().toUpperCase();
        if (!roomCode) {
          ack?.({ ok: false, error: 'Vui lòng nhập mã phòng 6 ký tự.' });
          return;
        }

        const room = this.rooms.get(roomCode);
        if (!room) {
          ack?.({ ok: false, error: `Không tìm thấy phòng chiến thuật "${roomCode}".` });
          return;
        }

        const currentMember = this.socketToMember.get(socket.id);
        if (currentMember && currentMember.roomCode === roomCode) {
          const p = room.players[currentMember.slot];
          if (p) {
            ack?.({
              ok: true,
              session: { roomCode, sessionToken: p.sessionToken, slot: currentMember.slot },
            });
            this.broadcastRoomState(room);
            return;
          }
        }

        this.removeFromQueue(socket.id);
        this.leaveCurrentRoomIfAny(socket.id);

        const identity = this.resolvePlayerIdentity(
          payload?.playerName,
          payload?.authToken,
          'Đô Đốc 2'
        );
        const sessionToken = randomUUID();
        const joinRes = room.joinSecondPlayer({
          name: identity.playerName,
          userId: identity.userId,
          elo: identity.elo,
          sessionToken,
          socketId: socket.id,
        });

        if (!joinRes.ok) {
          ack?.(joinRes);
          return;
        }

        this.socketToMember.set(socket.id, { roomCode, slot: 1 });
        const session: SessionEstablishedPayload = {
          roomCode,
          sessionToken,
          slot: 1,
        };

        ack?.({ ok: true, session });
        this.broadcastRoomState(room);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi khi tham gia phòng.';
        ack?.({ ok: false, error: msg });
      }
    });

    socket.on('quick_match', (payload, ack) => {
      try {
        this.removeFromQueue(socket.id);
        this.leaveCurrentRoomIfAny(socket.id);
        this.pruneDisconnectedFromQueue();

        const identity = this.resolvePlayerIdentity(
          payload?.playerName,
          payload?.authToken,
          'Đô Đốc'
        );
        const preferredMapSize = payload?.preferredMapSize;

        let peerIdx = this.quickMatchQueue.findIndex(
          (q) =>
            q.socket.id !== socket.id &&
            (!preferredMapSize || !q.preferredMapSize || q.preferredMapSize === preferredMapSize)
        );
        if (peerIdx < 0 && this.quickMatchQueue.length > 0) {
          peerIdx = this.quickMatchQueue.findIndex((q) => q.socket.id !== socket.id);
        }

        if (peerIdx >= 0) {
          const [peer] = this.quickMatchQueue.splice(peerIdx, 1);
          const chosenMapSize: MapSizeId =
            peer.preferredMapSize ?? preferredMapSize ?? DEFAULT_ROOM_CONFIG.mapSize;
          const config: RoomConfig = sanitizeRoomConfig({
            ...DEFAULT_ROOM_CONFIG,
            mapSize: chosenMapSize,
            vsAi: false,
            difficulty: 'standard',
            turnTimerSeconds: 60,
          });

          const roomCode = this.generateUniqueRoomCode();
          const peerToken = randomUUID();
          const myToken = randomUUID();

          const room = this.instantiateRoom({
            roomCode,
            hostName: peer.playerName,
            hostUserId: peer.userId,
            hostElo: peer.elo,
            hostSessionToken: peerToken,
            hostSocketId: peer.socket.id,
            config,
          });

          const joinRes = room.joinSecondPlayer({
            name: identity.playerName,
            userId: identity.userId,
            elo: identity.elo,
            sessionToken: myToken,
            socketId: socket.id,
          });

          if (!joinRes.ok) {
            room.dispose();
            ack?.({ ok: false, error: joinRes.error });
            return;
          }

          this.rooms.set(roomCode, room);
          this.socketToMember.set(peer.socket.id, { roomCode, slot: 0 });
          this.socketToMember.set(socket.id, { roomCode, slot: 1 });

          const peerSession: SessionEstablishedPayload = {
            roomCode,
            sessionToken: peerToken,
            slot: 0,
          };
          const mySession: SessionEstablishedPayload = {
            roomCode,
            sessionToken: myToken,
            slot: 1,
          };

          ack?.({ ok: true, status: 'matched', session: mySession });
          peer.socket.emit('quick_matched', peerSession);
          socket.emit('quick_matched', mySession);
          this.broadcastRoomState(room);
          return;
        }

        this.quickMatchQueue.push({
          socket,
          playerName: identity.playerName,
          userId: identity.userId,
          elo: identity.elo,
          preferredMapSize,
          queuedAt: Date.now(),
        });
        ack?.({ ok: true, status: 'queued' });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi ghép trận nhanh.';
        ack?.({ ok: false, error: msg });
      }
    });

    socket.on('cancel_quick_match', () => {
      this.removeFromQueue(socket.id);
    });

    socket.on('reconnect_session', (payload, ack) => {
      const roomCode = (payload?.roomCode ?? '').trim().toUpperCase();
      const sessionToken = payload?.sessionToken ?? '';
      if (!roomCode || !sessionToken) {
        ack?.({ ok: false, error: 'Thông tin phiên kết nối không hợp lệ.' });
        return;
      }

      const room = this.rooms.get(roomCode);
      if (!room) {
        ack?.({ ok: false, error: 'Phòng tác chiến đã đóng hoặc không tồn tại.' });
        return;
      }

      const matchedSlot = ([0, 1] as const).find((s) => {
        const p = room.players[s];
        return p && !p.isAi && p.sessionToken === sessionToken;
      });

      if (matchedSlot === undefined) {
        ack?.({ ok: false, error: 'Phiên kết nối đã hết hiệu lực.' });
        return;
      }

      this.removeFromQueue(socket.id);
      const prevMember = this.socketToMember.get(socket.id);
      if (prevMember && (prevMember.roomCode !== roomCode || prevMember.slot !== matchedSlot)) {
        this.leaveCurrentRoomIfAny(socket.id);
      }

      this.clearDisconnectTimer(roomCode, matchedSlot);

      const player = room.players[matchedSlot]!;
      if (player.socketId && player.socketId !== socket.id) {
        this.socketToMember.delete(player.socketId);
      }

      player.socketId = socket.id;
      player.connected = true;
      this.socketToMember.set(socket.id, { roomCode, slot: matchedSlot });

      room.addSystemLog(`✅ ${player.name} đã khôi phục liên lạc vệ tinh.`, matchedSlot);

      const session: SessionEstablishedPayload = {
        roomCode,
        sessionToken: player.sessionToken,
        slot: matchedSlot,
      };
      ack?.({ ok: true, session });
      this.broadcastRoomState(room);
    });

    socket.on('update_room_config', (payload) => {
      const ctx = this.getMemberContext(socket.id);
      if (!ctx) {
        socket.emit('error_notice', 'Bạn hiện không ở trong phòng nào.');
        return;
      }
      const res = ctx.room.updateConfig(ctx.slot, payload ?? {});
      if (!res.ok) {
        socket.emit('error_notice', res.error);
        return;
      }
      this.broadcastRoomState(ctx.room);
    });

    socket.on('submit_placement', (payload, ack) => {
      const ctx = this.getMemberContext(socket.id);
      if (!ctx) {
        ack?.({ ok: false, error: 'Bạn hiện không ở trong phòng nào.' });
        return;
      }
      const res = ctx.room.submitPlacement(ctx.slot, payload);
      ack?.(res);
      if (res.ok) {
        this.broadcastRoomState(ctx.room);
      }
    });

    socket.on('unready_placement', () => {
      const ctx = this.getMemberContext(socket.id);
      if (!ctx) return;
      ctx.room.unreadyPlacement(ctx.slot);
      this.broadcastRoomState(ctx.room);
    });

    socket.on('fire_shot', (payload, ack) => {
      const ctx = this.getMemberContext(socket.id);
      if (!ctx) {
        ack?.({ ok: false, error: 'Bạn hiện không ở trong phòng nào.' });
        return;
      }
      const res = ctx.room.fireShot(ctx.slot, payload);
      ack?.(res);
    });

    socket.on('send_radio', (payload) => {
      const ctx = this.getMemberContext(socket.id);
      if (!ctx) return;
      if (!this.allowRadioRateLimit(socket.id)) {
        socket.emit('error_notice', 'Tần số bộ đàm đang quá tải, vui lòng chờ giây lát.');
        return;
      }
      ctx.room.addRadioMessage(ctx.slot, payload ?? {});
    });

    socket.on('request_rematch', () => {
      const ctx = this.getMemberContext(socket.id);
      if (!ctx) return;
      ctx.room.requestRematch(ctx.slot);
      this.broadcastRoomState(ctx.room);
    });

    socket.on('reset_series_score', () => {
      const ctx = this.getMemberContext(socket.id);
      if (!ctx) return;
      const res = ctx.room.resetSeriesScore(ctx.slot);
      if (!res.ok) {
        socket.emit('error_notice', res.error);
        return;
      }
      this.broadcastRoomState(ctx.room);
    });

    socket.on('leave_room', () => {
      this.removeFromQueue(socket.id);
      this.leaveCurrentRoomIfAny(socket.id);
      this.radioTimestamps.delete(socket.id);
    });

    socket.on('disconnect', () => {
      this.removeFromQueue(socket.id);
      this.handleSocketDisconnect(socket.id);
      this.radioTimestamps.delete(socket.id);
    });
  }

  private instantiateRoom(params: {
    roomCode: string;
    hostName: string;
    hostUserId?: string;
    hostElo?: number;
    hostSessionToken: string;
    hostSocketId: string | null;
    config: RoomConfig;
  }): GameRoom {
    return new GameRoom({
      ...params,
      callbacks: {
        onStateChanged: (r) => this.broadcastRoomState(r),
        onShotFired: (r, outcome) => this.broadcastShotFired(r, outcome),
        onRadioMessage: (r, entry) => this.broadcastRadioMessage(r, entry),
        onRoundFinished: (r, record) => this.handleRoundFinished(r, record),
      },
    });
  }

  private handleRoundFinished(room: GameRoom, record: RoomRoundRecord): void {
    if (!this.accountStore) return;
    const p0 = room.players[0];
    const p1 = room.players[1];
    const eloSummary = this.accountStore.recordNavalMatchOutcome({
      roomCode: room.roomCode,
      mode: room.config.vsAi ? 'ai' : 'online',
      mapSize: room.config.mapSize,
      roundNumber: record.roundNumber,
      turnsPlayed: record.turnsPlayed,
      winnerSlot: record.winnerSlot,
      winReason: record.winReason,
      slot0: {
        userId: p0.userId,
        name: p0.name,
        damage: record.slot0Damage,
      },
      slot1: {
        userId: p1?.userId,
        name: p1?.name ?? 'Đối phương',
        damage: record.slot1Damage,
      },
    });

    if (eloSummary.slot0EloDelta !== undefined) {
      record.slot0EloDelta = eloSummary.slot0EloDelta;
      record.slot0EloAfter = eloSummary.slot0EloAfter;
      p0.elo = eloSummary.slot0EloAfter;
    }
    if (eloSummary.slot1EloDelta !== undefined && p1) {
      record.slot1EloDelta = eloSummary.slot1EloDelta;
      record.slot1EloAfter = eloSummary.slot1EloAfter;
      p1.elo = eloSummary.slot1EloAfter;
    }
  }

  private getMemberContext(socketId: string): { room: GameRoom; slot: 0 | 1 } | null {
    const member = this.socketToMember.get(socketId);
    if (!member) return null;
    const room = this.rooms.get(member.roomCode);
    if (!room) {
      this.socketToMember.delete(socketId);
      return null;
    }
    return { room, slot: member.slot };
  }

  private broadcastRoomState(room: GameRoom): void {
    for (const slot of [0, 1] as const) {
      const p = room.players[slot];
      if (!p || p.isAi || !p.connected || !p.socketId) continue;
      const sock = this.io.sockets.sockets.get(p.socketId);
      if (sock) {
        sock.emit('game_state', room.getClientStateForSlot(slot));
      }
    }
  }

  private broadcastShotFired(room: GameRoom, outcome: ShotOutcomeSummary): void {
    for (const slot of [0, 1] as const) {
      const p = room.players[slot];
      if (!p || p.isAi || !p.connected || !p.socketId) continue;
      const sock = this.io.sockets.sockets.get(p.socketId);
      if (sock) {
        sock.emit('shot_fired', outcome);
      }
    }
  }

  private broadcastRadioMessage(room: GameRoom, entry: BattleLogEntry): void {
    for (const slot of [0, 1] as const) {
      const p = room.players[slot];
      if (!p || p.isAi || !p.connected || !p.socketId) continue;
      const sock = this.io.sockets.sockets.get(p.socketId);
      if (sock) {
        sock.emit('radio_message', entry);
      }
    }
  }

  private allowRadioRateLimit(socketId: string): boolean {
    const now = Date.now();
    const recent = (this.radioTimestamps.get(socketId) ?? []).filter((t) => now - t < 4000);
    if (recent.length >= 6) {
      this.radioTimestamps.set(socketId, recent);
      return false;
    }
    recent.push(now);
    this.radioTimestamps.set(socketId, recent);
    return true;
  }

  private removeFromQueue(socketId: string): void {
    const idx = this.quickMatchQueue.findIndex((q) => q.socket.id === socketId);
    if (idx >= 0) {
      this.quickMatchQueue.splice(idx, 1);
    }
  }

  private pruneDisconnectedFromQueue(): void {
    for (let i = this.quickMatchQueue.length - 1; i >= 0; i--) {
      if (!this.quickMatchQueue[i].socket.connected) {
        this.quickMatchQueue.splice(i, 1);
      }
    }
  }

  private timerKey(roomCode: string, slot: 0 | 1): string {
    return `${roomCode}:${slot}`;
  }

  private clearDisconnectTimer(roomCode: string, slot: 0 | 1): void {
    const key = this.timerKey(roomCode, slot);
    const timer = this.disconnectTimers.get(key);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.disconnectTimers.delete(key);
    }
  }

  private leaveCurrentRoomIfAny(socketId: string): void {
    const member = this.socketToMember.get(socketId);
    if (!member) return;
    this.socketToMember.delete(socketId);
    this.evictPlayerFromRoom(member.roomCode, member.slot);
  }

  private evictPlayerFromRoom(roomCode: string, slot: 0 | 1): void {
    this.clearDisconnectTimer(roomCode, slot);
    const room = this.rooms.get(roomCode);
    if (!room) return;

    const leaver = room.players[slot];
    if (!leaver) return;

    const leaverName = leaver.name;
    if (leaver.socketId) {
      this.socketToMember.delete(leaver.socketId);
      leaver.socketId = null;
    }
    leaver.connected = false;
    leaver.sessionToken = '';

    const otherSlot = (1 - slot) as 0 | 1;
    const other = room.players[otherSlot];

    // If no other human player remains in the room, destroy it immediately
    if (!other || other.isAi) {
      this.destroyRoom(roomCode);
      return;
    }

    // If the other human is also gone with no active reconnect grace timer, destroy room
    if (!other.connected && !this.disconnectTimers.has(this.timerKey(roomCode, otherSlot))) {
      this.destroyRoom(roomCode);
      return;
    }

    if (room.phase === 'battle') {
      room.forfeitPlayer(slot, `🏳️ ${leaverName} đã rời khỏi chiến trường. ${other.name} giành chiến thắng!`);
      this.broadcastRoomState(room);
      return;
    }

    // In lobby_waiting, placement, or game_over: keep the remaining human as host (slot 0) in lobby_waiting
    if (otherSlot === 1) {
      other.slot = 0;
      room.players[0] = other;
      room.players[1] = null;
      if (other.socketId) {
        this.socketToMember.set(other.socketId, { roomCode, slot: 0 });
      }
      const pendingOtherTimer = this.disconnectTimers.get(this.timerKey(roomCode, 1));
      if (pendingOtherTimer !== undefined) {
        this.disconnectTimers.delete(this.timerKey(roomCode, 1));
        this.disconnectTimers.set(this.timerKey(roomCode, 0), pendingOtherTimer);
      }
    } else {
      room.players[1] = null;
    }

    room.clearTimers();
    room.phase = 'lobby_waiting';
    room.winnerSlot = null;
    room.winReason = undefined;
    room.players[0].ready = false;
    room.players[0].rematchRequested = false;
    room.addSystemLog(`👋 ${leaverName} đã rời phòng. Đang chờ Đô đốc mới tham chiến...`, 0);
    this.broadcastRoomState(room);
  }

  private handleSocketDisconnect(socketId: string): void {
    const member = this.socketToMember.get(socketId);
    if (!member) return;
    this.socketToMember.delete(socketId);

    const room = this.rooms.get(member.roomCode);
    const player = room?.players[member.slot];
    if (!room || !player || player.isAi) return;

    player.connected = false;
    player.socketId = null;

    room.addSystemLog(
      `⚠️ Mất tín hiệu từ ${player.name}. Chờ kết nối lại (${DISCONNECT_GRACE_MS / 1000}s)...`,
      member.slot
    );
    this.broadcastRoomState(room);

    this.clearDisconnectTimer(member.roomCode, member.slot);
    const key = this.timerKey(member.roomCode, member.slot);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(key);
      this.handleDisconnectGraceExpired(member.roomCode, member.slot);
    }, DISCONNECT_GRACE_MS);

    this.disconnectTimers.set(key, timer);
  }

  private handleDisconnectGraceExpired(roomCode: string, slot: 0 | 1): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const player = room.players[slot];
    if (!player || player.connected) return;

    const otherSlot = (1 - slot) as 0 | 1;
    const other = room.players[otherSlot];
    const anyOtherConnectedHuman = Boolean(other && !other.isAi && other.connected);

    if (!anyOtherConnectedHuman) {
      this.destroyRoom(roomCode);
      return;
    }

    if (room.phase === 'battle') {
      room.forfeitPlayer(
        slot,
        `⏱️ ${player.name} mất kết nối quá 60 giây. ${other!.name} thắng kỹ thuật!`
      );
      this.broadcastRoomState(room);
    } else {
      this.evictPlayerFromRoom(roomCode, slot);
    }
  }

  private destroyRoom(roomCode: string): void {
    this.clearDisconnectTimer(roomCode, 0);
    this.clearDisconnectTimer(roomCode, 1);

    const room = this.rooms.get(roomCode);
    if (!room) return;

    for (const s of [0, 1] as const) {
      const p = room.players[s];
      if (p?.socketId) {
        this.socketToMember.delete(p.socketId);
      }
    }

    room.dispose();
    this.rooms.delete(roomCode);
  }

  private sweepStaleRooms(): void {
    const now = Date.now();
    for (const [roomCode, room] of this.rooms.entries()) {
      const hasConnectedHuman = ([0, 1] as const).some((s) => {
        const p = room.players[s];
        return Boolean(p && !p.isAi && p.connected);
      });
      if (!hasConnectedHuman && now - room.lastActivityAt > DISCONNECT_GRACE_MS * 2) {
        this.destroyRoom(roomCode);
      } else if (now - room.lastActivityAt > STALE_ROOM_MAX_IDLE_MS) {
        this.destroyRoom(roomCode);
      }
    }
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    return randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
  }
}
