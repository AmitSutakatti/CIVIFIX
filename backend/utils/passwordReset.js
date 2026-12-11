import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export function generatePasswordResetCode() {
  return String(randomInt(100000, 1000000));
}

export function hashPasswordResetCode(email, code, secret) {
  return createHmac('sha256', secret).update(`${email}:${code}`).digest();
}

export function isPasswordResetCodeValid(email, code, storedHash, secret) {
  const expectedHash = Buffer.from(storedHash, 'hex');
  const submittedHash = hashPasswordResetCode(email, code, secret);
  return expectedHash.length === submittedHash.length &&
    timingSafeEqual(expectedHash, submittedHash);
}
