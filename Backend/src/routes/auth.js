import { Router } from 'express';
import { authProvider, issueToken } from '../auth/index.js';
import { requireAuth } from '../middleware/auth.js';
import { ok } from '../lib/response.js';

export const authRouter = Router();

// Route ini tidak tahu apakah identitasnya HP+PIN atau wallet.
// Keduanya memenuhi interface yang sama: parseCredentials() lalu authenticate().
authRouter.post('/auth/login', async (req, res) => {
  const credentials = authProvider.parseCredentials(req.body);
  const user = await authProvider.authenticate(credentials);
  const token = issueToken(user);

  return ok(
    res,
    {
      token,
      user: { id: user.userId, name: user.name, role: user.role },
    },
    'Berhasil masuk'
  );
});

authRouter.get('/auth/me', requireAuth, (req, res) => {
  return ok(res, { user: req.user });
});
