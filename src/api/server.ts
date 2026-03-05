// ─────────────────────────────────────────────────────────────
// src/api/server.ts
// Express server — middleware stack, route mounting, lifecycle
// ─────────────────────────────────────────────────────────────

import express, { Request, Response, NextFunction, Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { getConfig } from '../config';
import { getCosmosService } from '../lib/cosmos';
import { injectCosmosClient } from '../lib/compliance-logger';
import logger from '../lib/logger';

// ── Route imports ─────────────────────────────────────────────
import chatRoutes from './routes/chat';
import portfolioRoutes from './routes/portfolio';
import documentRoutes from './routes/documents';
import goalRoutes from './routes/goals';
import advisorRoutes from './routes/advisor';
import complianceRoutes from './routes/compliance';
import onboardingRoutes from './routes/onboarding';

// ── Middleware imports ────────────────────────────────────────
import { apiRateLimit, authenticate } from './middleware/auth';
import { auditLogger, complianceHeaders, dlpMiddleware } from './middleware/compliance';

async function createApp(): Promise<Application> {
  const cfg = getConfig();
  const app = express();

  // ── Security middleware ─────────────────────────────────────
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31_536_000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || cfg.app.corsOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin ${origin} not allowed`));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    credentials: true,
    maxAge: 86400,
  }));

  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // ── Compliance middleware ───────────────────────────────────
  app.use(complianceHeaders);
  app.use(auditLogger);

  // ── Health check (no auth) ──────────────────────────────────
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      version: process.env['npm_package_version'] ?? '1.0.0',
      environment: cfg.app.environment,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/health/deep', async (_req, res) => {
    const checks: Record<string, 'ok' | 'error'> = {};
    try {
      const cosmos = getCosmosService();
      await cosmos.getRepMonthlyCost('health-check', '2000-01');
      checks['cosmos'] = 'ok';
    } catch {
      checks['cosmos'] = 'error';
    }

    const allOk = Object.values(checks).every((v) => v === 'ok');
    res.status(allOk ? 200 : 503).json({ status: allOk ? 'ok' : 'degraded', checks });
  });

  // ── Authenticated routes ────────────────────────────────────
  app.use('/api', authenticate);
  app.use('/api', apiRateLimit);
  app.use('/api', dlpMiddleware);

  app.use('/api/chat', chatRoutes);
  app.use('/api/portfolio', portfolioRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/goals', goalRoutes);
  app.use('/api/advisor', advisorRoutes);
  app.use('/api/compliance', complianceRoutes);
  app.use('/api/onboarding', onboardingRoutes);

  // ── 404 handler ─────────────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  // ── Global error handler ────────────────────────────────────
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    logger.error('[Server] Unhandled error', {
      message: err.message,
      stack: cfg.app.environment !== 'production' ? err.stack : undefined,
      path: req.path,
      method: req.method,
      userId: req.user?.id,
    });

    // Don't expose internal error details in production
    const message = cfg.app.environment === 'production'
      ? 'An internal error occurred'
      : err.message;

    res.status(500).json({ error: message });
  });

  return app;
}

async function startServer(): Promise<void> {
  const cfg = getConfig();

  // Initialize Cosmos DB connection
  logger.info('[Server] Initializing Cosmos DB...');
  const cosmos = getCosmosService();
  await cosmos.initialize();

  // Wire Cosmos into compliance logger
  injectCosmosClient(cosmos);

  // Create and start Express app
  const app = await createApp();

  const server = app.listen(cfg.app.port, () => {
    logger.info(`[Server] Molokai RIA OS running`, {
      port: cfg.app.port,
      environment: cfg.app.environment,
      pid: process.pid,
    });
  });

  // ── Graceful shutdown ───────────────────────────────────────
  const shutdown = (signal: string) => {
    logger.info(`[Server] Received ${signal} — shutting down gracefully...`);

    server.close(() => {
      logger.info('[Server] HTTP server closed. Goodbye.');
      process.exit(0);
    });

    // Force exit after 15s if graceful fails
    setTimeout(() => {
      logger.error('[Server] Forced shutdown after timeout');
      process.exit(1);
    }, 15_000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('uncaughtException', (err) => {
    logger.error('[Server] Uncaught exception', { error: err.message, stack: err.stack });
    shutdown('uncaughtException');
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('[Server] Unhandled promise rejection', { reason: String(reason) });
  });
}

// Run if this is the entry point
if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Server] Fatal startup error:', err);
    process.exit(1);
  });
}

export { createApp, startServer };
