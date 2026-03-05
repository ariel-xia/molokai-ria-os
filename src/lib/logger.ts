// ─────────────────────────────────────────────────────────────
// src/lib/logger.ts
// Winston logger singleton — used across all modules
// ─────────────────────────────────────────────────────────────

import winston from 'winston';
import { getConfig } from '../config';

let _logger: winston.Logger | null = null;

function buildLogger(): winston.Logger {
  let level = 'info';
  try {
    level = getConfig().app.logLevel;
  } catch {
    level = process.env['LOG_LEVEL'] ?? 'info';
  }

  const fmt = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DDTHH:mm:ss.SSSZ' }),
    winston.format.errors({ stack: true }),
    winston.format.json(),
  );

  const consoleFmt = winston.format.combine(
    winston.format.colorize(),
    winston.format.timestamp({ format: 'HH:mm:ss' }),
    winston.format.printf(({ timestamp, level: lvl, message, ...meta }) => {
      const metaStr = Object.keys(meta).length ? ' ' + JSON.stringify(meta) : '';
      return `${timestamp} [${lvl}] ${message}${metaStr}`;
    }),
  );

  return winston.createLogger({
    level,
    transports: [
      new winston.transports.Console({ format: consoleFmt }),
      new winston.transports.File({
        filename: 'logs/error.log',
        level: 'error',
        format: fmt,
        maxsize: 10 * 1024 * 1024,
        maxFiles: 5,
      }),
      new winston.transports.File({
        filename: 'logs/combined.log',
        format: fmt,
        maxsize: 20 * 1024 * 1024,
        maxFiles: 10,
      }),
    ],
  });
}

function getLogger(): winston.Logger {
  if (!_logger) {
    _logger = buildLogger();
  }
  return _logger;
}

export default getLogger();
