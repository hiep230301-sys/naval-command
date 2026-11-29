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
  const serverBundle = createNavalCommandServer();
  let baseUrl = '';

  beforeAll(async () => {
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
});
