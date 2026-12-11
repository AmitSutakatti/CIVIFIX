export function hasAcceptedRecipient(info) {
  return Array.isArray(info?.accepted) && info.accepted.length > 0;
}
