import { appBasePath } from "@agent-native/core/client/api-path";
import { useEffect, useState } from "react";

export function meta() {
  return [{ title: "Opening Feedback Portal Agent" }];
}

export default function SessionRoute() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ticket = new URLSearchParams(window.location.search).get("ticket");
    if (!ticket) {
      queueMicrotask(() =>
        setError(
          "This Feedback Portal Agent link is incomplete. Close the panel and try again.",
        ),
      );
      return;
    }
    window.history.replaceState({}, "", `${appBasePath()}/session`);
    void fetch(`${appBasePath()}/session-exchange`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ticket }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("The secure session link expired");
        window.location.replace(`${appBasePath()}/`);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : "Unable to open the agent");
      });
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="max-w-sm text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Feedback Portal Agent
        </p>
        <h1 className="mt-3 text-xl font-semibold">
          {error ? "Secure session unavailable" : "Opening your workspace…"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {error || "Connecting this conversation to your active Feedback Portal workspace."}
        </p>
      </div>
    </main>
  );
}
