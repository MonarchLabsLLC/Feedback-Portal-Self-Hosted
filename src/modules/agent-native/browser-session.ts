"use client";

export async function revokeFeedbackAgentBrowserSession() {
  try {
    await fetch("/agent-native/logout", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
    });
  } catch {
    // The product-side generation bump remains the authoritative revocation.
  }
}
