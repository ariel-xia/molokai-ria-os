// ─────────────────────────────────────────────────────────────
// src/api/middleware/compliance.ts
// Compliance middleware — DLP, PII scanning, audit logging of HTTP requests
// ─────────────────────────────────────────────────────────────

import { Request, Response, NextFunction } from 'express';
import { containsPII, sanitizeObject } from '../../lib/pii-sanitizer';
import { logAgentAction } from '../../lib/compliance-logger';
import logger from '../../lib/logger';
import { v4 as uuidv4 } from 'uuid';

// Fields to exclude from DLP logging (always safe)
const SAFE_FIELDS = new Set(['password', 'token', 'apiKey', 'secret', 'authorization']);

/**
 * DLP (Data Loss Prevention) middleware.
 * Scans request body for PII and blocks or flags if found in unexpected places.
 */
export function dlpMiddleware(req: Request, res: Response, next: NextFunction): void {
  const sensitiveRoutes = [
    /^\/api\/chat/,
    /^\/api\/advisor/,
    /^\/api\/onboarding/,
    /^\/api\/documents/,
  ];

  const isSensitiveRoute = sensitiveRoutes.some((r) => r.test(req.path));

  if (isSensitiveRoute && req.body && typeof req.body === 'object') {
    const bodyStr = JSON.stringify(req.body);
    if (containsPII(bodyStr)) {
      logger.warn('[DLP] PII detected in request body', {
        path: req.path,
        method: req.method,
        userId: req.user?.id,
        ip: req.ip,
      });
      // Log the event but don't block — the LLM pipeline will sanitize
      res.setHeader('X-Compliance-PII-Detected', 'true');
    }
  }

  next();
}

/**
 * Request audit logger.
 * Logs all API requests (method, path, user, status) to the audit trail.
 * Body content is NOT logged — only metadata.
 */
export function auditLogger(req: Request, res: Response, next: NextFunction): void {
  const requestId = uuidv4();
  const startTime = Date.now();

  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Date.now() - startTime;

    // Skip health check and static asset logging
    if (req.path === '/health' || req.path === '/favicon.ico') return;

    logger.info('[Audit] API Request', {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      userId: req.user?.id,
      role: req.user?.role,
      repId: req.user?.repId,
      ip: req.ip,
      durationMs,
      userAgent: req.get('user-agent'),
    });

    // For high-sensitivity endpoints, create compliance audit entry
    const highSensitivityPaths = [
      '/api/compliance',
      '/api/advisor/approvals',
      '/api/chat',
    ];

    if (highSensitivityPaths.some((p) => req.path.startsWith(p)) && req.user) {
      void logAgentAction({
        actor: req.user.id,
        actorRole: req.user.role,
        agentType: 'HTTP_REQUEST',
        action: `${req.method} ${req.path}`,
        resource: 'api',
        resourceId: req.params['id'],
        sanitizedInput: JSON.stringify({
          method: req.method,
          path: req.path,
          query: req.query,
          // Never log body — only metadata
        }),
        rawOutput: String(res.statusCode),
        modelUsed: 'none',
        inputTokens: 0,
        outputTokens: 0,
        estimatedCost: 0,
        sessionId: requestId,
        repId: req.user.repId ?? req.user.id,
        ipAddress: req.ip,
      });
    }
  });

  next();
}

/**
 * Compliance response headers.
 * Adds headers that signal compliance status to the client.
 */
export function complianceHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-RIA-Compliance', 'molokai-v1');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
}

/**
 * Body sanitizer for responses.
 * Strips any PII that might have leaked into JSON responses.
 * Applied selectively to client-facing response bodies.
 */
export function sanitizeResponseBody(req: Request, res: Response, next: NextFunction): void {
  const originalJson = res.json.bind(res);

  res.json = function (body: unknown): Response {
    // Only sanitize on client-facing paths
    const clientFacingPaths = ['/api/chat', '/api/portfolio', '/api/goals'];
    if (clientFacingPaths.some((p) => req.path.startsWith(p)) && body && typeof body === 'object') {
      try {
        const sanitized = sanitizeObject(body as Record<string, unknown>);
        return originalJson(sanitized);
      } catch {
        return originalJson(body);
      }
    }
    return originalJson(body);
  };

  next();
}
