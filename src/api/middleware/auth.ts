// ─────────────────────────────────────────────────────────────
// src/api/middleware/auth.ts
// Express auth middleware — validates Bearer token, attaches user
// ─────────────────────────────────────────────────────────────

import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { verifyB2CToken, verifyInternalJWT, buildAuthUserFromClaims } from '../../lib/auth';
import logger from '../../lib/logger';
import { AuthUser, UserRole } from '../../types/auth';

/**
 * Primary auth middleware.
 * Accepts both Azure B2C JWTs and internal JWTs (for service-to-service).
 * Attaches req.user on success.
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or malformed Authorization header' });
    return;
  }

  const token = authHeader.slice(7);

  // Try internal JWT first (faster, no JWKS lookup)
  try {
    const payload = verifyInternalJWT(token);
    const user: AuthUser = {
      id: payload.sub,
      email: payload.email,
      displayName: payload.displayName,
      role: payload.role,
      repId: payload.repId,
      firmId: payload.firmId,
      permissions: payload.permissions,
    };
    req.user = user;
    req.token = payload;
    return next();
  } catch {
    // Not an internal JWT — fall through to B2C verification
  }

  // Try Azure B2C token
  try {
    const claims = await verifyB2CToken(token);
    req.user = buildAuthUserFromClaims(claims);
    return next();
  } catch (err) {
    logger.warn('[AuthMiddleware] Token validation failed', {
      ip: req.ip,
      error: (err as Error).message,
    });
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }
}

/**
 * Optional auth — attaches user if token present, doesn't fail if absent.
 * Use for endpoints that have different behavior for authenticated users.
 */
export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return next();

  const token = authHeader.slice(7);

  try {
    const payload = verifyInternalJWT(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      displayName: payload.displayName,
      role: payload.role,
      repId: payload.repId,
      firmId: payload.firmId,
      permissions: payload.permissions,
    };
  } catch {
    try {
      const claims = await verifyB2CToken(token);
      req.user = buildAuthUserFromClaims(claims);
    } catch {
      // Ignore — optional auth
    }
  }

  next();
}

// ── Rate Limiting ─────────────────────────────────────────────

/**
 * Per-user rate limiter for chat endpoints.
 * 30 requests per minute per user.
 */
export const chatRateLimit = rateLimit({
  windowMs: 60_000,
  max: 30,
  keyGenerator: (req) => req.user?.id ?? req.ip ?? 'unknown',
  message: { error: 'Too many requests. Please wait before sending more messages.' },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * General API rate limiter.
 * 300 requests per minute per user.
 */
export const apiRateLimit = rateLimit({
  windowMs: 60_000,
  max: 300,
  keyGenerator: (req) => req.user?.id ?? req.ip ?? 'unknown',
  message: { error: 'Rate limit exceeded.' },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Strict rate limiter for sensitive endpoints (auth, approvals).
 * 10 requests per minute per IP.
 */
export const strictRateLimit = rateLimit({
  windowMs: 60_000,
  max: 10,
  message: { error: 'Too many requests to this endpoint.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Client ownership guard ────────────────────────────────────

/**
 * Ensures that ADVISOR role can only access their own clients.
 * Extracts clientId from req.params.clientId.
 * Requires the route to have already fetched the client's repId and
 * set it on res.locals.clientRepId.
 */
export function requireClientOwnership(req: Request, res: Response, next: NextFunction): void {
  const user = req.user;
  if (!user) { res.status(401).json({ error: 'Authentication required' }); return; }

  // Admins and compliance see all
  if (user.role === UserRole.ADMIN || user.role === UserRole.COMPLIANCE_OFFICER) {
    return next();
  }

  // Clients can only access their own data (clientId must match user.id)
  if (user.role === UserRole.CLIENT) {
    const clientId = req.params['clientId'];
    if (clientId !== user.id) {
      res.status(403).json({ error: 'Access denied to this client record' });
      return;
    }
    return next();
  }

  // For ADVISOR: clientRepId must be set by prior middleware/route handler
  const clientRepId = res.locals['clientRepId'] as string | undefined;
  if (clientRepId && user.repId !== clientRepId) {
    res.status(403).json({ error: 'This client is not assigned to your book of business' });
    return;
  }

  next();
}
