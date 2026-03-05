// ─────────────────────────────────────────────────────────────
// src/lib/auth.ts
// Authentication utilities — B2C token verification,
// internal JWT generation, RBAC helpers
// ─────────────────────────────────────────────────────────────

import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { Request, Response, NextFunction } from 'express';
import jwksRsa, { JwksClient } from 'jwks-rsa';
import { getConfig } from '../config';
import { AuthUser, TokenPayload, UserRole, Permission, ROLE_PERMISSIONS, B2CTokenClaims } from '../types/auth';
import logger from './logger';

// ── JWKS client for B2C token verification ────────────────────

let _jwksClient: JwksClient | null = null;

function getJwksClient(): JwksClient {
  if (_jwksClient) return _jwksClient;
  const cfg = getConfig().auth;
  _jwksClient = jwksRsa({
    jwksUri: `https://${cfg.b2cTenant}.b2clogin.com/${cfg.b2cTenant}.onmicrosoft.com/${cfg.b2cPolicy}/discovery/v2.0/keys`,
    cache: true,
    rateLimit: true,
    jwksRequestsPerMinute: 10,
    cacheMaxEntries: 10,
    cacheMaxAge: 600_000, // 10 min
  });
  return _jwksClient;
}

// ── B2C Token Verification ────────────────────────────────────

export async function verifyB2CToken(token: string): Promise<B2CTokenClaims> {
  return new Promise((resolve, reject) => {
    const cfg = getConfig().auth;
    const client = getJwksClient();

    jwt.verify(
      token,
      (header, callback) => {
        client.getSigningKey(header.kid, (err, key) => {
          if (err) return callback(err);
          const signingKey = key?.getPublicKey();
          callback(null, signingKey);
        });
      },
      {
        audience: cfg.b2cClientId,
        issuer: `https://${cfg.b2cTenant}.b2clogin.com/${cfg.b2cTenant}.onmicrosoft.com/${cfg.b2cPolicy}/v2.0/`,
        algorithms: ['RS256'],
      },
      (err, decoded) => {
        if (err) {
          logger.warn('[Auth] B2C token verification failed', { error: err.message });
          return reject(new Error(`Token verification failed: ${err.message}`));
        }
        resolve(decoded as B2CTokenClaims);
      },
    );
  });
}

// ── Internal JWT ──────────────────────────────────────────────

export function generateInternalJWT(user: AuthUser): string {
  const cfg = getConfig().auth;
  const payload: Omit<TokenPayload, 'exp' | 'iat'> = {
    sub: user.id,
    iss: 'molokai-ria-os',
    aud: 'molokai-ria-os-api',
    jti: uuidv4(),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    repId: user.repId,
    firmId: user.firmId,
    permissions: user.permissions,
  };

  return jwt.sign(payload, cfg.jwtSecret, {
    expiresIn: cfg.tokenExpiry,
    algorithm: 'HS256',
  });
}

export function generateRefreshToken(userId: string): string {
  const cfg = getConfig().auth;
  return jwt.sign(
    { sub: userId, type: 'refresh', jti: uuidv4() },
    cfg.jwtSecret,
    { expiresIn: cfg.refreshTokenExpiry, algorithm: 'HS256' },
  );
}

export function verifyInternalJWT(token: string): TokenPayload {
  const cfg = getConfig().auth;
  try {
    return jwt.verify(token, cfg.jwtSecret, { algorithms: ['HS256'] }) as TokenPayload;
  } catch (err) {
    throw new Error(`Invalid or expired token: ${(err as Error).message}`);
  }
}

// ── Claims extraction from B2C token ─────────────────────────

export function buildAuthUserFromClaims(claims: B2CTokenClaims): AuthUser {
  const rawRole = (claims['extension_role'] ?? 'CLIENT').toUpperCase();
  const role = (Object.values(UserRole).includes(rawRole as UserRole)
    ? rawRole
    : UserRole.CLIENT) as UserRole;

  const userId = claims.oid ?? claims.sub;
  const email = claims.email ?? claims.preferred_username ?? '';
  const displayName = claims.name ?? [claims.given_name, claims.family_name].filter(Boolean).join(' ') || email;

  return {
    id: userId,
    email,
    displayName,
    role,
    repId: claims['extension_repId'],
    firmId: claims['extension_firmId'] ?? '',
    permissions: ROLE_PERMISSIONS[role] ?? [],
  };
}

// ── Express Request Extension ─────────────────────────────────

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      token?: TokenPayload;
    }
  }
}

// ── Permission Checking ───────────────────────────────────────

export function hasPermission(user: AuthUser, permission: Permission): boolean {
  return user.permissions.includes(permission);
}

export function requirePermissions(...permissions: Permission[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const missing = permissions.filter((p) => !hasPermission(req.user!, p));
    if (missing.length > 0) {
      logger.warn('[Auth] Permission denied', {
        userId: req.user.id,
        required: permissions,
        missing,
      });
      res.status(403).json({ error: 'Insufficient permissions', required: permissions });
      return;
    }

    next();
  };
}

export function requireRoles(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied for this role', allowedRoles: roles });
      return;
    }

    next();
  };
}

/**
 * Ensure a rep can only access their own clients' data.
 * Admins and compliance officers bypass this check.
 */
export function requireRepOwnership(clientRepId: string, requestingUser: AuthUser): boolean {
  if (
    requestingUser.role === UserRole.ADMIN ||
    requestingUser.role === UserRole.COMPLIANCE_OFFICER
  ) {
    return true;
  }

  if (requestingUser.role === UserRole.ADVISOR) {
    return requestingUser.repId === clientRepId;
  }

  return false;
}
