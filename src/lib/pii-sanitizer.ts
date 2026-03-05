// ─────────────────────────────────────────────────────────────
// src/lib/pii-sanitizer.ts
// PII detection and sanitization before LLM calls / storage
// ─────────────────────────────────────────────────────────────

import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import logger from './logger';

export type PIIType =
  | 'SSN'
  | 'EIN'
  | 'ACCOUNT'
  | 'CREDIT_CARD'
  | 'PHONE'
  | 'EMAIL'
  | 'DOB'
  | 'PASSPORT'
  | 'ADDRESS'
  | 'NAME_PATTERN';

export interface PIIMatch {
  type: PIIType;
  value: string;
  placeholder: string;
  startIndex: number;
  endIndex: number;
}

export interface SanitizeResult {
  sanitized: string;
  original: string;
  matches: PIIMatch[];
  piiDetected: boolean;
  mappingId: string; // reference key for encrypted mapping in Key Vault
}

// PII pattern definitions — order matters: most specific first
const PII_PATTERNS: Array<{ type: PIIType; pattern: RegExp }> = [
  // SSN: 123-45-6789 or 123456789
  { type: 'SSN', pattern: /\b\d{3}-\d{2}-\d{4}\b/g },
  { type: 'SSN', pattern: /\b(?<!\d)\d{9}(?!\d)\b/g },
  // EIN: 12-3456789
  { type: 'EIN', pattern: /\b\d{2}-\d{7}\b/g },
  // Credit card (common formats, with or without spaces/dashes)
  { type: 'CREDIT_CARD', pattern: /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|3(?:0[0-5]|[68][0-9])[0-9]{11}|6(?:011|5[0-9]{2})[0-9]{12})\b/g },
  { type: 'CREDIT_CARD', pattern: /\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/g },
  // Account numbers: 8-17 digits (not already captured as SSN/EIN)
  { type: 'ACCOUNT', pattern: /\baccount\s*(?:#|number|num|no)?\s*:?\s*(\d{8,17})\b/gi },
  // Phone numbers
  { type: 'PHONE', pattern: /\b(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g },
  // Email addresses
  { type: 'EMAIL', pattern: /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g },
  // Date of birth patterns: MM/DD/YYYY, MM-DD-YYYY, YYYY-MM-DD
  { type: 'DOB', pattern: /\b(?:dob|date of birth|born)\s*:?\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/gi },
  // Passport-like: letter + digits
  { type: 'PASSPORT', pattern: /\b[A-Z]{1,2}\d{6,9}\b/g },
];

const PLACEHOLDER_MAP: Record<PIIType, string> = {
  SSN: '[REDACTED_SSN]',
  EIN: '[REDACTED_EIN]',
  ACCOUNT: '[REDACTED_ACCOUNT]',
  CREDIT_CARD: '[REDACTED_CC]',
  PHONE: '[REDACTED_PHONE]',
  EMAIL: '[REDACTED_EMAIL]',
  DOB: '[REDACTED_DOB]',
  PASSPORT: '[REDACTED_PASSPORT]',
  ADDRESS: '[REDACTED_ADDRESS]',
  NAME_PATTERN: '[REDACTED_NAME]',
};

/**
 * In-memory mapping cache for this process.
 * In production, mappings are stored encrypted in Azure Key Vault
 * referenced by mappingId.
 */
const _mappingCache = new Map<string, Map<string, string>>();

/**
 * Detect all PII in a text without replacing it.
 */
export function detectPII(text: string): PIIMatch[] {
  const matches: PIIMatch[] = [];

  for (const { type, pattern } of PII_PATTERNS) {
    // Reset lastIndex for global patterns
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const value = match[0];
      // Avoid duplicate detection at same position
      const alreadyFound = matches.some(
        (m) => m.startIndex === match!.index && m.endIndex === match!.index + value.length,
      );
      if (!alreadyFound) {
        matches.push({
          type,
          value,
          placeholder: PLACEHOLDER_MAP[type],
          startIndex: match.index,
          endIndex: match.index + value.length,
        });
      }
    }
    pattern.lastIndex = 0;
  }

  // Sort by start index descending for safe replacement
  matches.sort((a, b) => b.startIndex - a.startIndex);
  return matches;
}

/**
 * Sanitize text by replacing PII with typed placeholders.
 * Returns a SanitizeResult containing the sanitized text and
 * a mappingId that references the encrypted original→placeholder map.
 */
export function sanitize(text: string): SanitizeResult {
  const matches = detectPII(text);
  const piiDetected = matches.length > 0;

  if (!piiDetected) {
    return {
      sanitized: text,
      original: text,
      matches: [],
      piiDetected: false,
      mappingId: '',
    };
  }

  const mappingId = uuidv4();
  const mapping = new Map<string, string>();
  let sanitized = text;

  // Replace from end to start to preserve indices
  for (const match of matches) {
    const key = `${match.type}:${crypto
      .createHash('sha256')
      .update(match.value)
      .digest('hex')
      .substring(0, 8)}`;
    mapping.set(key, match.value);
    sanitized =
      sanitized.substring(0, match.startIndex) +
      match.placeholder +
      sanitized.substring(match.endIndex);
  }

  // Store mapping (encrypted in production — here we cache in memory)
  _mappingCache.set(mappingId, mapping);

  if (piiDetected) {
    logger.warn('[PII Sanitizer] PII detected and redacted', {
      mappingId,
      piiTypes: [...new Set(matches.map((m) => m.type))],
      matchCount: matches.length,
    });
  }

  return {
    sanitized,
    original: text,
    matches,
    piiDetected,
    mappingId,
  };
}

/**
 * Reconstruct original text from a sanitized version using mappingId.
 * Only callable by authorized reconstruction flows (compliance, legal hold).
 * In production, requires Key Vault access + audit log entry.
 */
export function reconstructFromMapping(sanitizedText: string, mappingId: string): string | null {
  const mapping = _mappingCache.get(mappingId);
  if (!mapping) return null;

  let result = sanitizedText;
  for (const [key, value] of mapping.entries()) {
    // Replace the placeholder associated with this key's value
    const piiType = key.split(':')[0] as PIIType;
    const placeholder = PLACEHOLDER_MAP[piiType];
    result = result.replace(placeholder, value);
  }

  logger.warn('[PII Sanitizer] PII reconstruction performed', { mappingId });
  return result;
}

/**
 * Hash a string (for audit log — logs hash, not content).
 */
export function hashContent(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Quick boolean check: does this text contain any PII?
 */
export function containsPII(text: string): boolean {
  return detectPII(text).length > 0;
}

/**
 * Sanitize an object's string values (shallow, for request logging).
 */
export function sanitizeObject(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      result[key] = sanitize(value).sanitized;
    } else {
      result[key] = value;
    }
  }
  return result;
}
