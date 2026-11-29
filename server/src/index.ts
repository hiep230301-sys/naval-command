import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@naval-command/shared';
import { AccountStore } from './auth/AccountStore.js';
import { CloudVaultStorage } from './auth/CloudVaultStorage.js';
import { createAuthRouter } from './auth/authRoutes.js';
import { RoomManager } from './rooms/RoomManager.js';

export { GameRoom, sanitizeRoomConfig } from './engine/GameRoom.js';
export { TacticalAiBot, chooseAiShot } from './ai/TacticalAiBot.js';
export { RoomManager } from './rooms/RoomManager.js';
export { AccountStore } from './auth/AccountStore.js';
export { CloudVaultStorage } from './auth/CloudVaultStorage.js';

export interface CreateServerOptions {
  vaultFilePath?: string | null;
  jwtSecret?: string;
}

export function createNavalCommandServer(options: CreateServerOptions = {}) {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  const defaultVaultPath = path.resolve(__dirname, '../data/accounts-vault.json');
  const vault = new CloudVaultStorage({
    localFilePath:
      options.vaultFilePath === undefined ? defaultVaultPath : options.vaultFilePath,
  });
  const accountStore = new AccountStore({
    vault,
    jwtSecret: options.jwtSecret,
  });

  const app = express();
  app.use(cors({ origin: '*' }));
  app.use(express.json({ limit: '512kb' }));

  app.use('/api', createAuthRouter(accountStore));

  const httpServer = http.createServer(app);

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 10_000,
    pingTimeout: 10_000,
  });

  const roomManager = new RoomManager(io, accountStore);

  io.on('connection', (socket) => {
    roomManager.registerSocket(socket);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'ok',
      service: 'naval-command-tactical-server',
      activeRooms: roomManager.getRoomCount(),
      queuedPlayers: roomManager.getQueueCount(),
      registeredAccounts: accountStore.getAccountCount(),
      cloudVaultActive: accountStore.isCloudPersistenceActive(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: Date.now(),
    });
  });

  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  const clientIndexHtml = path.join(clientDistPath, 'index.html');

  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      if (fs.existsSync(clientIndexHtml)) {
        res.sendFile(clientIndexHtml);
        return;
      }
      next();
    });
  }

  return { app, httpServer, io, roomManager, accountStore };
}

const isDirectExecution = (() => {
  if (!process.argv[1]) return false;
  const normArg = process.argv[1].replace(/\\/g, '/').toLowerCase();
  if (normArg.endsWith('/server/src/index.ts') || normArg.endsWith('src/index.ts')) {
    return true;
  }
  try {
    return (
      fs.realpathSync(fileURLToPath(import.meta.url)).toLowerCase() ===
      fs.realpathSync(process.argv[1]).toLowerCase()
    );
  } catch {
    return false;
  }
})();

if (isDirectExecution) {
  const port = Number(process.env.PORT) || 3001;
  const { httpServer, roomManager, accountStore } = createNavalCommandServer();

  void accountStore.init().then(() => {
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`⚓ Naval Command Tactical Server online at http://localhost:${port}`);
    });
  });

  const shutdown = () => {
    roomManager.dispose();
    httpServer.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
