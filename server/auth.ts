import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { UserAccount, UserRole } from '../shared/types';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  exp: number;
}

export interface StoredCredential {
  userId: string;
  salt: string;
  passwordHash: string;
}

export function hashPassword(password: string): { salt: string; passwordHash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, passwordHash };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function signSessionToken(payload: AuthTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!parsed.userId || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserAccount;
}

export function createAuthMiddleware(getUserById: (id: string) => UserAccount | undefined) {
  return {
    attachUser(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice('Bearer '.length).trim();
        const payload = verifySessionToken(token);
        if (payload) {
          const user = getUserById(payload.userId);
          if (user) {
            req.authUser = user;
          }
        }
      }
      next();
    },

    requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
      if (!req.authUser) {
        res.status(401).json({ error: 'Authentication required. Sign in to access this resource.' });
        return;
      }
      next();
    },

    requireRole(...allowed: UserRole[]) {
      return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
        if (!req.authUser) {
          res.status(401).json({ error: 'Authentication required.' });
          return;
        }
        if (!allowed.includes(req.authUser.role)) {
          res.status(403).json({
            error: `Access denied. Role "${req.authUser.role}" cannot perform this action (requires ${allowed.join(' or ')}).`,
          });
          return;
        }
        next();
      };
    },
  };
}
