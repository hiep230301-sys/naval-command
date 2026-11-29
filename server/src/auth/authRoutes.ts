import { Router, type Request } from 'express';
import type { AccountStore } from './AccountStore.js';

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export function createAuthRouter(accountStore: AccountStore): Router {
  const router = Router();

  router.post('/auth/register', (req, res) => {
    const result = accountStore.register({
      username: req.body?.username,
      password: req.body?.password,
      displayName: req.body?.displayName,
      email: req.body?.email,
      avatarColor: req.body?.avatarColor,
      guestMatches: req.body?.guestMatches,
    });
    res.status(result.ok ? 201 : 400).json(result);
  });

  router.post('/auth/login', (req, res) => {
    const result = accountStore.login({
      identifier: req.body?.identifier,
      password: req.body?.password,
    });
    res.status(result.ok ? 200 : 401).json(result);
  });

  router.get('/auth/me', (req, res) => {
    const user = accountStore.verifyToken(extractBearerToken(req));
    if (!user) {
      res.status(401).json({ ok: false, error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
      return;
    }
    const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : undefined;
    res.json(accountStore.getMe(user.id, gameId));
  });

  router.patch('/auth/profile', (req, res) => {
    const user = accountStore.verifyToken(extractBearerToken(req));
    if (!user) {
      res.status(401).json({ ok: false, error: 'Vui lòng đăng nhập để cập nhật hồ sơ.' });
      return;
    }
    const result = accountStore.updateProfile(user.id, {
      displayName: req.body?.displayName,
      avatarColor: req.body?.avatarColor,
      email: req.body?.email,
      currentPassword: req.body?.currentPassword,
      regenerateRecoveryKey: Boolean(req.body?.regenerateRecoveryKey),
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  router.post('/auth/change-password', (req, res) => {
    const user = accountStore.verifyToken(extractBearerToken(req));
    if (!user) {
      res.status(401).json({ ok: false, error: 'Vui lòng đăng nhập để đổi mật khẩu.' });
      return;
    }
    const result = accountStore.changePassword(
      user.id,
      req.body?.currentPassword ?? '',
      req.body?.newPassword ?? ''
    );
    res.status(result.ok ? 200 : 400).json(result);
  });

  router.post('/auth/recover-password', (req, res) => {
    const result = accountStore.recoverPasswordByEmail(
      req.body?.email ?? '',
      req.body?.recoveryKey ?? '',
      req.body?.newPassword ?? ''
    );
    res.status(result.ok ? 200 : 400).json(result);
  });

  router.post('/auth/matches', (req, res) => {
    const user = accountStore.verifyToken(extractBearerToken(req));
    if (!user) {
      res.status(401).json({ ok: false, error: 'Yêu cầu xác thực tài khoản.' });
      return;
    }
    const result = accountStore.recordExternalGameMatch(user.id, req.body ?? {});
    res.status(result.ok ? 201 : 400).json(result);
  });

  router.get('/leaderboard', (req, res) => {
    const limit = Number(req.query.limit) || 50;
    res.json({
      ok: true,
      leaderboard: accountStore.getLeaderboard(limit),
    });
  });

  return router;
}
