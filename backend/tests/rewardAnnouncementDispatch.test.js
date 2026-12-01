import assert from 'node:assert/strict';
import test from 'node:test';
import { isRewardRecipientDispatchable } from '../utils/rewardAnnouncementDispatch.js';

test('normal delivery excludes sent and already-delivered recipients', () => {
  assert.equal(isRewardRecipientDispatchable({ status: 'pending' }), true);
  assert.equal(isRewardRecipientDispatchable({ status: 'failed' }), true);
  assert.equal(
    isRewardRecipientDispatchable({ status: 'failed', deliveredAt: new Date() }),
    false
  );
  assert.equal(isRewardRecipientDispatchable({ status: 'sent' }), false);
  assert.equal(isRewardRecipientDispatchable({ status: 'sending' }), false);
});

test('explicit resend includes sent recipients but skips active deliveries', () => {
  assert.equal(isRewardRecipientDispatchable({ status: 'pending' }, true), true);
  assert.equal(isRewardRecipientDispatchable({ status: 'failed' }, true), true);
  assert.equal(
    isRewardRecipientDispatchable({ status: 'sent', deliveredAt: new Date() }, true),
    true
  );
  assert.equal(isRewardRecipientDispatchable({ status: 'sending' }, true), false);
});
