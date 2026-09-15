"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
export function DevLogin() {
  const [error, setError] = useState("");
  return <div><p className="text-sm text-muted-foreground mb-2">Explicit local development identity only. No automatic administrator login.</p><Button variant="outline" onClick={async () => {
    setError(""); const response = await fetch("/api/auth/dev-login", { method: "POST" });
    if (response.ok) window.location.assign("/issues"); else setError("Development identity unavailable. Check local configuration.");
  }}>Sign in as configured development user</Button>{error && <p role="alert">{error}</p>}</div>;
}
