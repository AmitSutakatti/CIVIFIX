export function isRewardRecipientDispatchable(recipient, allowResend = false) {
  if (allowResend) {
    return ['pending', 'failed', 'sent'].includes(recipient?.status);
  }

  return (
    ['pending', 'failed'].includes(recipient?.status) &&
    !recipient?.deliveredAt
  );
}
