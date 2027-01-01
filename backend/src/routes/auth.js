import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { signToken } from '../middleware/auth.js';
import { createSessions } from '../session.js';
import { credentials, parse } from '../validation.js';

// Pre-computed hash used when the email doesn't exist, so response time doesn't reveal valid accounts.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10);

export function authRouter({ repo, config, metrics }) {
  const router = Router();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
  const sessions = createSessions({ repo, config, metrics });

  // The access token goes in the body (the app keeps it in memory); the refresh token goes in an httpOnly cookie.
  const startSession = async (res, account, status = 200) => {
    await sessions.issue(res, account.id);
    return res.status(status).json({ token: signToken(account, config), account: { id: account.id, email: account.email } });
  };

  router.post('/register', limiter, async (req, res) => {
    const { email, password } = parse(credentials, req.body);
    const account = await repo.createAccount(email, await bcrypt.hash(password, 12));
    if (!account) return res.status(409).json({ error: 'An account with this email already exists' });

    // Every account starts with one profile so the user lands straight in the app.
    await repo.createProfile(account.id, {
      name: email.split('@')[0].slice(0, 30),
      avatar: 'teal',
      isKids: false,
      language: 'en-US',
    });
    metrics.businessEvents.inc({ event: 'signup' });
    return startSession(res, { id: account.id, email }, 201);
  });

  router.post('/login', limiter, async (req, res) => {
    const { email, password } = parse(credentials, req.body);
    const account = await repo.findAccountByEmail(email);
    const ok = await bcrypt.compare(password, account?.password_hash ?? DUMMY_HASH);
    if (!account || !ok) {
      metrics.businessEvents.inc({ event: 'login_failed' });
      return res.status(401).json({ error: 'Incorrect email or password' });
    }
    metrics.businessEvents.inc({ event: 'login' });
    return startSession(res, account);
  });

  // New access token from the refresh cookie; the cookie itself is replaced on every call.
  router.post('/refresh', async (req, res) => {
    const account = await sessions.refresh(req, res);
    if (!account) {
      sessions.clear(res);
      return res.status(401).json({ error: 'Session expired, please sign in again' });
    }
    return res.json({ token: signToken(account, config), account });
  });

  // Ends this login everywhere its refresh token family reached. Works without an access token.
  router.post('/logout', async (req, res) => {
    await sessions.revoke(req);
    sessions.clear(res);
    return res.status(204).end();
  });

  return router;
}
