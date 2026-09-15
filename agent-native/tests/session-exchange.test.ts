import { getResponseHeader, getResponseStatus, mockEvent } from "h3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const exchangeTicket = vi.hoisted(() => vi.fn());
const validateSession = vi.hoisted(() => vi.fn());
const revokeSession = vi.hoisted(() => vi.fn());

vi.mock("../server/lib/feedback-portal-bridge.js", () => ({
  exchangeFeedbackPortalTicket: exchangeTicket,
  validateFeedbackPortalSession: validateSession,
  revokeFeedbackPortalSession: revokeSession,
}));

import logout from "../server/routes/logout.post.js";
import sessionExchangeGet from "../server/routes/session-exchange.get.js";
import sessionExchange from "../server/routes/session-exchange.post.js";
import { feedbackAuthPublicPaths } from "../server/lib/auth-public-paths.js";
import { getFeedbackPortalAgentSession } from "../server/lib/session-cookie.js";
import { feedbackFrameworkSession } from "../server/lib/framework-identity.js";

function exchangeEvent(ticket: string, cookie?: string) {
  return mockEvent(
    new Request("http://localhost/agent-native/session-exchange", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({ ticket }),
    }),
  );
}

describe("Feedback Portal sidecar sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FEEDBACK_AGENT_HOST_ORIGIN", "http://localhost");
    vi.stubEnv("FEEDBACK_AGENT_BRIDGE_SECRET", "b".repeat(64));
    vi.stubEnv("FEEDBACK_AGENT_SESSION_SECRET", "s".repeat(64));
    vi.stubEnv("BETTER_AUTH_SECRET", "f".repeat(64));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the production base-path session routes public", () => {
    expect(feedbackAuthPublicPaths).toEqual(
      expect.arrayContaining([
        "/agent-native/session",
        "/agent-native/session-exchange",
        "/agent-native/logout",
      ]),
    );
  });
  it("fails closed when framework auth and bridge signing reuse a secret", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "b".repeat(64));
    exchangeTicket.mockResolvedValueOnce({
      sessionId: "bad-secret-session",
      session: {
        userId: "actor-1",
        email: "owner@example.test",
        name: "Owner",
        orgId: "tenant-1",
        orgRole: "admin",
      },
    });
    const event = mockEvent(
      new Request(
        `http://localhost/agent-native/session-exchange?ticket=${"a".repeat(43)}`,
      ),
    );
    await expect(sessionExchangeGet(event)).rejects.toMatchObject({
      statusCode: 401,
    });
    expect(getResponseHeader(event, "set-cookie")).toBeUndefined();
  });

  it("exchanges the launch ticket on the server before redirecting to chat", async () => {
    exchangeTicket.mockResolvedValueOnce({
      sessionId: "sidecar-session-1",
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      session: {
        userId: "user-1",
        email: "owner@example.com",
        name: "Owner",
        orgId: "tenant-1",
        orgRole: "admin",
      },
    });
    const event = mockEvent(
      new Request(
        `http://localhost/agent-native/session-exchange?ticket=${"a".repeat(43)}`,
      ),
    );

    const result = await sessionExchangeGet(event);

    expect(exchangeTicket).toHaveBeenCalledWith("a".repeat(43));
    expect(result).toBeUndefined();
    expect(getResponseStatus(event)).toBe(302);
    expect(getResponseHeader(event, "location")).toBe("/agent-native/home");
    expect(String(getResponseHeader(event, "set-cookie"))).toContain(
      "Path=/agent-native",
    );
  });

  it("always consumes a supplied ticket and replaces an existing tenant cookie", async () => {
    exchangeTicket
      .mockResolvedValueOnce({
        sessionId: "sidecar-session-1",
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        session: {
          userId: "user-1",
          email: "owner@example.com",
          name: "Owner",
          orgId: "tenant-1",
          orgRole: "admin",
        },
      })
      .mockResolvedValueOnce({
        sessionId: "sidecar-session-2",
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        session: {
          userId: "user-1",
          email: "owner@example.com",
          name: "Owner",
          orgId: "tenant-2",
          orgRole: "admin",
        },
      });

    const first = exchangeEvent("a".repeat(43));
    await sessionExchange(first);
    const firstSetCookie = String(getResponseHeader(first, "set-cookie"));
    const cookie = firstSetCookie.split(";")[0];

    const second = exchangeEvent("b".repeat(43), cookie);
    await sessionExchange(second);
    const secondSetCookie = String(getResponseHeader(second, "set-cookie"));

    expect(exchangeTicket).toHaveBeenCalledTimes(2);
    expect(exchangeTicket).toHaveBeenNthCalledWith(2, "b".repeat(43));
    expect(secondSetCookie).not.toBe(firstSetCookie);
    expect(secondSetCookie).toContain("Path=/agent-native");
    expect(secondSetCookie).toContain("HttpOnly");
    expect(secondSetCookie).toContain("Secure");
    expect(secondSetCookie).toContain("SameSite=Strict");
  });

  it("clears the isolated sidecar cookie on logout", async () => {
    const event = mockEvent(
      new Request("http://localhost/agent-native/logout", {
        method: "POST",
        headers: { origin: "http://localhost" },
      }),
    );
    await logout(event);
    const setCookie = String(getResponseHeader(event, "set-cookie"));
    expect(setCookie).toContain("feedback_agent_session=");
    expect(setCookie).toContain("Path=/agent-native");
    expect(setCookie).toContain("Max-Age=0");
  });

  it("rejects a surviving direct-sidecar cookie when product validation is unavailable or revoked", async () => {
    const session = {
      userId: "user-1",
      email: "owner@example.com",
      name: "Owner",
      orgId: "tenant-1",
      orgRole: "admin",
    };
    exchangeTicket.mockResolvedValueOnce({
      sessionId: "sidecar-session-1",
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      session,
    });
    const exchanged = exchangeEvent("c".repeat(43));
    await sessionExchange(exchanged);
    const cookie = String(getResponseHeader(exchanged, "set-cookie")).split(
      ";",
    )[0];

    validateSession.mockResolvedValueOnce({ session });
    await expect(
      getFeedbackPortalAgentSession(
        mockEvent(
          new Request("http://localhost/agent-native/", {
            headers: { cookie },
          }),
        ),
      ),
    ).resolves.toEqual(feedbackFrameworkSession(session));
    expect(validateSession).toHaveBeenCalledWith("sidecar-session-1", {
      email: "owner@example.com",
      tenantId: "tenant-1",
    });

    validateSession.mockRejectedValueOnce(new Error("product unavailable"));
    await expect(
      getFeedbackPortalAgentSession(
        mockEvent(
          new Request("http://localhost/agent-native/", {
            headers: { cookie },
          }),
        ),
      ),
    ).resolves.toBeNull();
  });

  it("revokes product access before clearing an authenticated logout cookie", async () => {
    exchangeTicket.mockResolvedValueOnce({
      sessionId: "session-logout",
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      session: {
        userId: "user-1",
        email: "owner@example.com",
        name: "Owner",
        orgId: "tenant-1",
        orgRole: "admin",
      },
    });
    const exchanged = exchangeEvent("d".repeat(43));
    await sessionExchange(exchanged);
    const cookie = String(getResponseHeader(exchanged, "set-cookie")).split(
      ";",
    )[0];
    const event = mockEvent(
      new Request("http://localhost/agent-native/logout", {
        method: "POST",
        headers: { origin: "http://localhost", cookie },
      }),
    );
    await logout(event);
    expect(revokeSession).toHaveBeenCalledWith("session-logout", {
      email: "owner@example.com",
      tenantId: "tenant-1",
    });
    expect(String(getResponseHeader(event, "set-cookie"))).toContain(
      "Max-Age=0",
    );
  });

  it("rejects cross-origin exchange and logout before contacting the bridge", async () => {
    for (const handler of [logout, sessionExchange]) {
      await expect(
        handler(
          mockEvent(
            new Request("http://localhost/agent-native/logout", {
              method: "POST",
              headers: {
                origin: "https://evil.example",
                "content-type": "application/json",
              },
              body: JSON.stringify({ ticket: "e".repeat(43) }),
            }),
          ),
        ),
      ).rejects.toThrow();
    }
    expect(exchangeTicket).not.toHaveBeenCalled();
    expect(revokeSession).not.toHaveBeenCalled();
  });

  it("rejects tampered and expired cookies without product validation", async () => {
    exchangeTicket.mockResolvedValueOnce({
      sessionId: "session-expiry",
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      session: {
        userId: "user-1",
        email: "owner@example.com",
        name: "Owner",
        orgId: "tenant-1",
        orgRole: "admin",
      },
    });
    const exchanged = exchangeEvent("f".repeat(43));
    await sessionExchange(exchanged);
    const cookie = String(getResponseHeader(exchanged, "set-cookie")).split(
      ";",
    )[0];
    const event = (value: string) =>
      mockEvent(
        new Request("http://localhost/agent-native/home", {
          headers: { cookie: value },
        }),
      );
    await expect(
      getFeedbackPortalAgentSession(event(`${cookie}tampered`)),
    ).resolves.toBeNull();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 901_000);
    try {
      await expect(
        getFeedbackPortalAgentSession(event(cookie)),
      ).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }
    expect(validateSession).not.toHaveBeenCalled();
  });
});
