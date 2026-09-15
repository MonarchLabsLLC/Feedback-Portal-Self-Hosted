export type AgentPanelRuntime = {
  tenantId?: string | null;
  available: boolean;
  accessGeneration: number | null;
  open: boolean;
  launchUrl: string | null;
  error: string | null;
  attempt: number;
};

export function initialAgentPanelRuntime(
  tenantId?: string | null,
): AgentPanelRuntime {
  return {
    tenantId,
    available: false,
    accessGeneration: null,
    open: false,
    launchUrl: null,
    error: null,
    attempt: 0,
  };
}

export function reconcileAgentPanelTenant(
  runtime: AgentPanelRuntime,
  tenantId?: string | null,
) {
  return runtime.tenantId === tenantId
    ? runtime
    : initialAgentPanelRuntime(tenantId);
}

export function closeAgentPanelRuntime(
  runtime: AgentPanelRuntime,
): AgentPanelRuntime {
  return {
    ...runtime,
    open: false,
    launchUrl: null,
    error: null,
  };
}

export function isAgentBootstrapPath(pathname: string) {
  return /\/agent-native\/(?:session|session-exchange)\/?$/.test(pathname);
}

export function settledAgentLaunchUrl(launchUrl: string, hostOrigin: string) {
  const url = new URL(launchUrl, hostOrigin);
  return isAgentBootstrapPath(url.pathname)
    ? new URL("/agent-native/home", url).href
    : launchUrl;
}
