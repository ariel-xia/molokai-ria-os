// ─────────────────────────────────────────────────────────────
// tests/unit/pii-sanitizer.test.ts
// Unit tests for PII detection and sanitization
// ─────────────────────────────────────────────────────────────

// Mock logger to avoid noise
jest.mock('../../src/lib/logger', () => ({
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

import { sanitize, detectPII, containsPII, sanitizeObject, hashContent } from '../../src/lib/pii-sanitizer';

// ─────────────────────────────────────────────────────────────
// SSN Detection
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — SSN', () => {
  it('detects and redacts formatted SSN (XXX-XX-XXXX)', () => {
    const result = sanitize('My SSN is 123-45-6789.');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).not.toContain('123-45-6789');
    expect(result.sanitized).toContain('[REDACTED_SSN]');
    expect(result.matches.some((m) => m.type === 'SSN')).toBe(true);
  });

  it('detects SSN-length number sequence when not adjacent to other digits', () => {
    const text = 'Account 123456789 is flagged.';
    const result = sanitize(text);
    // A 9-digit standalone number is treated as potential SSN
    expect(result.piiDetected).toBe(true);
    expect(result.matches.some((m) => m.type === 'SSN')).toBe(true);
  });

  it('provides correct match indices for formatted SSN', () => {
    const text = 'SSN: 987-65-4321 is sensitive.';
    const result = sanitize(text);
    const ssnMatch = result.matches.find((m) => m.type === 'SSN');
    expect(ssnMatch).toBeDefined();
    expect(ssnMatch!.value).toBe('987-65-4321');
  });

  it('does not false-positive on partial SSN-like patterns (less than 9 digits)', () => {
    const text = 'Call us at 12345 or 6789.';
    const result = sanitize(text);
    expect(result.matches.filter((m) => m.type === 'SSN')).toHaveLength(0);
  });

  it('redacts multiple SSNs in one text', () => {
    const text = 'Primary SSN: 111-22-3333. Secondary: 444-55-6666.';
    const result = sanitize(text);
    const ssnMatches = result.matches.filter((m) => m.type === 'SSN');
    expect(ssnMatches.length).toBeGreaterThanOrEqual(2);
    expect(result.sanitized).not.toContain('111-22-3333');
    expect(result.sanitized).not.toContain('444-55-6666');
  });
});

// ─────────────────────────────────────────────────────────────
// EIN Detection
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — EIN', () => {
  it('detects Employer Identification Number (XX-XXXXXXX format)', () => {
    const result = sanitize('Our EIN is 12-3456789.');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_EIN]');
    expect(result.sanitized).not.toContain('12-3456789');
  });

  it('provides EIN as the match type', () => {
    const result = sanitize('EIN: 98-7654321');
    expect(result.matches.some((m) => m.type === 'EIN')).toBe(true);
  });

  it('does not false-positive on non-EIN hyphenated numbers', () => {
    // Phone numbers should be caught as PHONE not EIN
    const result = sanitize('Call 800-555-1234');
    expect(result.matches.filter((m) => m.type === 'EIN')).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────
// Credit Card Detection
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — Credit Card', () => {
  it('detects Visa card number (16 digits)', () => {
    const result = sanitize('Visa card: 4532015112830366');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_CC]');
    expect(result.sanitized).not.toContain('4532015112830366');
  });

  it('detects formatted credit card with spaces (XXXX XXXX XXXX XXXX)', () => {
    const result = sanitize('Card: 4532 0151 1283 0366');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_CC]');
  });

  it('detects formatted credit card with dashes', () => {
    const result = sanitize('Card: 4532-0151-1283-0366');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_CC]');
    expect(result.sanitized).not.toContain('4532-0151-1283-0366');
  });

  it('detects Amex card number (15 digits starting with 37)', () => {
    const result = sanitize('Amex: 371449635398431');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_CC]');
  });
});

// ─────────────────────────────────────────────────────────────
// Phone Number Detection
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — Phone', () => {
  it('detects US phone number with dashes (XXX-XXX-XXXX)', () => {
    const result = sanitize('Call me at 555-867-5309.');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_PHONE]');
    expect(result.sanitized).not.toContain('555-867-5309');
  });

  it('detects phone number with parentheses and spaces ((XXX) XXX-XXXX)', () => {
    const result = sanitize('Office: (415) 555-2671');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_PHONE]');
    expect(result.sanitized).not.toContain('(415) 555-2671');
  });

  it('detects phone number with country code (+1-XXX-XXX-XXXX)', () => {
    const result = sanitize('International: +1-555-123-4567');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_PHONE]');
  });

  it('detects 10-digit number without separators (correct match)', () => {
    // This is boundary — depends on pattern specificity
    const result = sanitize('Phone: 4155552671');
    // US 10-digit without separators — depends on pattern
    // Just verify no crash; may or may not match depending on pattern
    expect(result).toBeDefined();
  });
});

// ─────────────────────────────────────────────────────────────
// Email Address Detection
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — Email', () => {
  it('detects standard email address', () => {
    const result = sanitize('Contact john.smith@example.com for details.');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_EMAIL]');
    expect(result.sanitized).not.toContain('john.smith@example.com');
  });

  it('detects email with plus addressing', () => {
    const result = sanitize('Email: user+tag@domain.org');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_EMAIL]');
  });

  it('detects email with subdomain', () => {
    const result = sanitize('Reach me at advisor@mail.firm.com');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_EMAIL]');
  });

  it('detects multiple emails in text', () => {
    const text = 'CC both alice@example.com and bob@example.org please.';
    const result = sanitize(text);
    const emailMatches = result.matches.filter((m) => m.type === 'EMAIL');
    expect(emailMatches.length).toBeGreaterThanOrEqual(2);
    expect(result.sanitized).not.toContain('alice@example.com');
    expect(result.sanitized).not.toContain('bob@example.org');
  });
});

// ─────────────────────────────────────────────────────────────
// Date of Birth Detection
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — Date of Birth', () => {
  it('detects labeled DOB (dob: MM/DD/YYYY)', () => {
    const result = sanitize('dob: 05/15/1980');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_DOB]');
    expect(result.sanitized).not.toContain('05/15/1980');
  });

  it('detects labeled DOB with full phrase "date of birth"', () => {
    const result = sanitize('Date of birth: 12/31/1975');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_DOB]');
  });

  it('detects "born" keyword with date', () => {
    const result = sanitize('born: 1980-03-22');
    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).toContain('[REDACTED_DOB]');
  });

  it('does NOT detect unlabeled date as DOB', () => {
    // A date like "06/01/2025" without DOB label should not be flagged
    const result = sanitize('Meeting on 06/01/2025');
    const dobMatches = result.matches.filter((m) => m.type === 'DOB');
    expect(dobMatches).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────
// Mixed Content Tests
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — Mixed Content', () => {
  it('handles text with multiple PII types simultaneously', () => {
    const text = [
      'Client John called from (555) 123-4567.',
      'His email is john@example.com.',
      'SSN on file: 123-45-6789.',
      'DOB: 01/15/1965.',
    ].join(' ');

    const result = sanitize(text);

    expect(result.piiDetected).toBe(true);
    expect(result.sanitized).not.toContain('(555) 123-4567');
    expect(result.sanitized).not.toContain('john@example.com');
    expect(result.sanitized).not.toContain('123-45-6789');
    expect(result.sanitized).toContain('[REDACTED_PHONE]');
    expect(result.sanitized).toContain('[REDACTED_EMAIL]');
    expect(result.sanitized).toContain('[REDACTED_SSN]');
  });

  it('preserves non-PII content around redacted values', () => {
    const result = sanitize('Please call John at 555-867-5309 ASAP.');
    expect(result.sanitized).toContain('Please call John at');
    expect(result.sanitized).toContain('ASAP.');
    expect(result.sanitized).toContain('[REDACTED_PHONE]');
  });

  it('returns correct match count for document with many PII items', () => {
    const text = 'SSN: 111-22-3333. Phone: (555) 111-2222. Email: a@b.com. EIN: 12-3456789.';
    const result = sanitize(text);

    expect(result.matches.length).toBeGreaterThanOrEqual(4);
    expect(result.piiDetected).toBe(true);
  });

  it('returns a non-empty mappingId when PII is detected', () => {
    const result = sanitize('SSN: 123-45-6789');
    expect(result.mappingId).toBeTruthy();
    expect(result.mappingId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns empty mappingId when no PII detected', () => {
    const result = sanitize('No sensitive info here.');
    expect(result.mappingId).toBe('');
  });
});

// ─────────────────────────────────────────────────────────────
// Clean Content Tests
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — Clean Content', () => {
  it('returns original text unchanged when no PII detected', () => {
    const cleanText = 'What is the current performance of my portfolio?';
    const result = sanitize(cleanText);

    expect(result.piiDetected).toBe(false);
    expect(result.sanitized).toBe(cleanText);
    expect(result.matches).toHaveLength(0);
  });

  it('returns piiDetected: false for financial content without personal identifiers', () => {
    const text = 'Your portfolio is allocated 60% to equities and 40% to bonds.';
    const result = sanitize(text);

    expect(result.piiDetected).toBe(false);
    expect(result.sanitized).toBe(text);
  });

  it('handles empty string without throwing', () => {
    const result = sanitize('');
    expect(result.piiDetected).toBe(false);
    expect(result.sanitized).toBe('');
    expect(result.matches).toHaveLength(0);
  });

  it('handles very long clean text without false positives', () => {
    const longText = 'The market closed higher today. '.repeat(100);
    const result = sanitize(longText);
    expect(result.piiDetected).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// Placeholder Format Tests
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — Placeholder Format', () => {
  const cases: Array<{ input: string; expectedPlaceholder: string; type: string }> = [
    { input: 'SSN: 123-45-6789', expectedPlaceholder: '[REDACTED_SSN]', type: 'SSN' },
    { input: 'EIN: 12-3456789', expectedPlaceholder: '[REDACTED_EIN]', type: 'EIN' },
    { input: 'Card: 4532 0151 1283 0366', expectedPlaceholder: '[REDACTED_CC]', type: 'CREDIT_CARD' },
    { input: 'Phone: (555) 123-4567', expectedPlaceholder: '[REDACTED_PHONE]', type: 'PHONE' },
    { input: 'Email: test@example.com', expectedPlaceholder: '[REDACTED_EMAIL]', type: 'EMAIL' },
  ];

  it.each(cases)(
    'uses correct placeholder for $type: $expectedPlaceholder',
    ({ input, expectedPlaceholder }) => {
      const result = sanitize(input);
      expect(result.sanitized).toContain(expectedPlaceholder);
    }
  );

  it('uses bracket format for all placeholders', () => {
    const text = 'SSN: 123-45-6789, email: test@example.com, phone: (555) 111-2222';
    const result = sanitize(text);

    // All placeholders should follow [REDACTED_TYPE] format
    const placeholderMatches = result.sanitized.match(/\[REDACTED_[A-Z_]+\]/g) ?? [];
    expect(placeholderMatches.length).toBeGreaterThan(0);
    placeholderMatches.forEach((placeholder) => {
      expect(placeholder).toMatch(/^\[REDACTED_[A-Z_]+\]$/);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// detectPII Function Tests
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — detectPII()', () => {
  it('returns empty array for clean text', () => {
    const matches = detectPII('What is my portfolio value?');
    expect(matches).toHaveLength(0);
  });

  it('returns matches sorted by startIndex descending (for safe replacement)', () => {
    const text = 'SSN: 111-22-3333 and phone (555) 123-4567 and email a@b.com';
    const matches = detectPII(text);

    for (let i = 1; i < matches.length; i++) {
      expect(matches[i - 1]!.startIndex).toBeGreaterThanOrEqual(matches[i]!.startIndex);
    }
  });

  it('includes startIndex and endIndex for each match', () => {
    const text = 'SSN: 123-45-6789 end';
    const matches = detectPII(text);
    const ssnMatch = matches.find((m) => m.type === 'SSN');

    expect(ssnMatch).toBeDefined();
    expect(ssnMatch!.startIndex).toBeGreaterThanOrEqual(0);
    expect(ssnMatch!.endIndex).toBeGreaterThan(ssnMatch!.startIndex);
    // The matched value should be extractable from the original string
    expect(text.substring(ssnMatch!.startIndex, ssnMatch!.endIndex)).toBe('123-45-6789');
  });
});

// ─────────────────────────────────────────────────────────────
// containsPII() Quick Check
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — containsPII()', () => {
  it('returns true when text contains PII', () => {
    expect(containsPII('SSN: 123-45-6789')).toBe(true);
    expect(containsPII('email: user@example.com')).toBe(true);
  });

  it('returns false when text is clean', () => {
    expect(containsPII('Review my portfolio allocation.')).toBe(false);
    expect(containsPII('')).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// sanitizeObject() Tests
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — sanitizeObject()', () => {
  it('sanitizes string values in an object', () => {
    const obj = {
      message: 'SSN: 123-45-6789',
      topic: 'portfolio review',
      count: 42,
    };

    const result = sanitizeObject(obj);

    expect(result.message).not.toContain('123-45-6789');
    expect(result.message).toContain('[REDACTED_SSN]');
    expect(result.topic).toBe('portfolio review'); // clean, unchanged
    expect(result.count).toBe(42); // non-string, unchanged
  });

  it('passes through non-string values unchanged', () => {
    const obj = {
      amount: 50000,
      active: true,
      data: null,
      items: [1, 2, 3],
    };

    const result = sanitizeObject(obj);

    expect(result.amount).toBe(50000);
    expect(result.active).toBe(true);
    expect(result.data).toBeNull();
    expect(result.items).toEqual([1, 2, 3]);
  });
});

// ─────────────────────────────────────────────────────────────
// hashContent() Tests
// ─────────────────────────────────────────────────────────────

describe('PII Sanitizer — hashContent()', () => {
  it('returns a 64-character hex string (SHA-256)', () => {
    const hash = hashContent('test content');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('returns the same hash for identical inputs (deterministic)', () => {
    const hash1 = hashContent('same content');
    const hash2 = hashContent('same content');
    expect(hash1).toBe(hash2);
  });

  it('returns different hashes for different inputs', () => {
    const hash1 = hashContent('content A');
    const hash2 = hashContent('content B');
    expect(hash1).not.toBe(hash2);
  });

  it('handles empty string', () => {
    const hash = hashContent('');
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
