import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generatePasswordResetCode,
  hashPasswordResetCode,
  isPasswordResetCodeValid,
} from '../utils/passwordReset.js';

test('generates a six-digit reset code', () => {
  assert.match(generatePasswordResetCode(), /^\d{6}$/);
});

test('validates reset codes without storing them in plaintext', () => {
  const secret = 'test-secret';
  const email = 'citizen@example.com';
  const code = '123456';
  const storedHash = hashPasswordResetCode(email, code, secret).toString('hex');

  assert.notEqual(storedHash, code);
  assert.equal(isPasswordResetCodeValid(email, code, storedHash, secret), true);
  assert.equal(isPasswordResetCodeValid(email, '654321', storedHash, secret), false);
  assert.equal(isPasswordResetCodeValid('other@example.com', code, storedHash, secret), false);
});
