import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeEmail } from '../utils/email.js';

test('normalizes email casing and surrounding whitespace for authentication', () => {
  assert.equal(normalizeEmail('  Citizen@Example.COM  '), 'citizen@example.com');
});

test('rejects non-string email values as empty input', () => {
  assert.equal(normalizeEmail(null), '');
});
