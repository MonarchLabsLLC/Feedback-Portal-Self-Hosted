import type { AuthSession } from "@agent-native/core/client/hooks";
export function feedbackChatStorageKey(session: AuthSession) {
  return `feedback:${session.orgId}:${session.email}`;
}
