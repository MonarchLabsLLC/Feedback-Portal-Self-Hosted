import {
  getRequestContext,
  getRequestRunContext,
} from "@agent-native/core/server";

type Binding = {
  sessionId: string;
  email: string;
  tenantId: string;
  frameworkEmail?: string;
};
// App-owned metadata keyed by the public request context. No process-global
// identity, cookie, or credential fallback is permitted for product actions.
const bindings = new WeakMap<object, Binding>();
export function bindFeedbackSession(binding: Binding) {
  const context = getRequestContext();
  if (context) bindings.set(context, binding);
  // Core creates a child RequestContext for each tool, but deliberately shares
  // its public per-run object. Bind that object too, not a process-global actor.
  const run = getRequestRunContext();
  if (run) bindings.set(run, binding);
}
export function requireFeedbackSessionBinding(identity: {
  email: string;
  tenantId: string;
}): Binding {
  const context = getRequestContext();
  const run = getRequestRunContext();
  const binding =
    (context && bindings.get(context)) || (run && bindings.get(run));
  if (
    !binding ||
    (binding.frameworkEmail ?? binding.email) !== identity.email ||
    binding.tenantId !== identity.tenantId
  ) {
    throw new Error(
      "Feedback actions require a validated, request-bound sidecar session",
    );
  }
  return binding;
}
