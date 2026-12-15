import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { signToken } from '../middleware/auth.js';
import { credentials, parse } from '../validation.js';

// Pre-computed hash used when the email doesn't exist, so response time doesn't reveal valid accounts.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10);

export function authRouter({ repo, config, metrics }) {
  const router = Router();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });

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
    return res.status(201).json({ token: signToken(account, config), account: { id: account.id, email } });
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
    return res.json({ token: signToken(account, config), account: { id: account.id, email: account.email } });
  });

  return router;
}
