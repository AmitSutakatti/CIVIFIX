import assert from 'node:assert/strict';
import test from 'node:test';
import { hasAcceptedRecipient } from '../utils/emailDelivery.js';

test('reports SMTP delivery accepted only when at least one recipient was accepted', () => {
  assert.equal(hasAcceptedRecipient({ accepted: ['citizen@example.com'], rejected: [] }), true);
  assert.equal(hasAcceptedRecipient({ accepted: [], rejected: ['citizen@example.com'] }), false);
  assert.equal(hasAcceptedRecipient(null), false);
});
