"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Sparkles, Loader2 } from "lucide-react";
type KeyInfo = { configured: boolean; masked: string | null; source: string; available: boolean };
type Configuration = { persistenceEnabled: boolean; openrouter: KeyInfo; openai: KeyInfo; textModel: { value: string; source: string }; agentModel: { value: string; source: string } };
export default function AiSettingsPage() {
  const { user, isLoading } = useAuth();
  const [config, setConfig] = useState<Configuration | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const allowed = Boolean(user && ["admin", "superadmin"].includes(user.role));
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    fetch("/api/admin/ai-settings", { cache: "no-store" }).then(r => r.json()).then(r => {
      if (active) { if (r.success) setConfig(r.data); else setMessage(r.error || "Settings unavailable."); }
    }).catch(() => { if (active) setMessage("Settings could not be loaded."); });
    return () => { active = false; };
  }, [allowed]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    const input: Record<string, string> = {};
    for (const field of ["textModel", "agentModel", "openrouterKey", "openaiKey"]) {
      const value = String(data.get(field) || "").trim();
      if (value) input[field] = value;
    }
    // Password inputs are deliberately uncontrolled. Never retain keys in React
    // state, query caches, local storage, chat context or error messages.
    for (const field of ["openrouterKey", "openaiKey"]) {
      const element = form.elements.namedItem(field);
      if (element instanceof HTMLInputElement) element.value = "";
    }
    setBusy(true); setMessage("");
    try {
      const result = await fetch("/api/admin/ai-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }).then(r => r.json());
      if (result.success) { setConfig(result.data); setMessage("Settings saved. Existing conversations use this configuration on their next run."); }
      else setMessage(result.error || "Settings rejected.");
    } catch { setMessage("Settings could not be saved."); }
    finally { for (const field of ["openrouterKey", "openaiKey"]) delete input[field]; setBusy(false); }
  }
  async function clear(field: string) {
    setBusy(true); setMessage("");
    try {
      const result = await fetch("/api/admin/ai-settings", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: [field] }) }).then(r => r.json());
      if (result.success) { setConfig(result.data); setMessage("Saved override cleared. Environment configuration is now used."); }
      else setMessage("Unable to clear the override.");
    } catch { setMessage("Settings service unavailable."); } finally { setBusy(false); }
  }
  async function test(provider: string, purpose = "text") {
    setBusy(true); setMessage("");
    try {
      const result = await fetch("/api/admin/ai-settings/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider, purpose }) }).then(r => r.json());
      setMessage(result.success ? result.data.message : "Configuration test unavailable.");
    } catch { setMessage("Provider test unavailable."); } finally { setBusy(false); }
  }
  if (isLoading) return <p className="p-6">Loading settings…</p>;
  if (!allowed) return <p className="p-6">Administrator access required.</p>;
  return <div className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
    <div><h1 className="flex items-center gap-2 text-2xl font-bold"><Sparkles className="h-6 w-6 text-primary" />AI Settings</h1><p className="mt-2 text-sm text-muted-foreground">Optional assistance for your portal. Manual feedback does not require AI.</p></div>
    <Card><CardContent className="flex gap-3 pt-6 text-sm"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" /><div>Keys are encrypted on the server and never shown again. {config?.persistenceEnabled ? "Saved settings override deployment environment variables." : "Credential persistence is disabled. Ask your operator to configure environment variables or an independent encryption key."} Clearing an override restores environment configuration.</div></CardContent></Card>
    {message && <p role="status" className="break-words rounded-lg border bg-muted/40 p-3 text-sm">{message}</p>}
    {!config ? <p className="text-sm text-muted-foreground">Loading configuration…</p> : <form onSubmit={save} className="space-y-6">
      <Card><CardHeader><CardTitle>OpenRouter</CardTitle><CardDescription>Recommended default: DeepSeek V4.1 Flash 1214. Provider tests send a tiny request and may use credits.</CardDescription></CardHeader><CardContent className="space-y-5">
        <div className="space-y-2"><Label htmlFor="openrouter-key">API key</Label><Input id="openrouter-key" name="openrouterKey" type="password" autoComplete="off" disabled={!config.persistenceEnabled || busy} placeholder={config.openrouter.masked || "Not configured"} /><p className="text-xs text-muted-foreground">Source: {config.openrouter.source}{!config.openrouter.available && " · Saved key unavailable; check encryption key."}</p><Button type="button" variant="outline" size="sm" disabled={busy || config.openrouter.source !== "saved"} onClick={() => clear("openrouterKey")}>Clear saved key</Button></div>
        {(["textModel", "agentModel"] as const).map(field => <div key={field} className="space-y-2"><Label htmlFor={field}>{field === "textModel" ? "Text model" : "Agent model"}</Label><Input key={config[field].value} id={field} name={field} defaultValue={config[field].value} required maxLength={150} disabled={busy} className="font-mono text-xs sm:text-sm" /><div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={busy || config[field].source !== "saved"} onClick={() => clear(field)}>Use environment default</Button><Button type="button" size="sm" variant="outline" disabled={busy || !config.openrouter.configured || !config.openrouter.available} onClick={() => test("openrouter", field === "agentModel" ? "agent" : "text")}>Test saved {field === "textModel" ? "text" : "agent"} configuration</Button></div></div>)}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>OpenAI (optional)</CardTitle><CardDescription>Used only for voice transcription and semantic discovery of previously indexed feedback. Text and agent chat use OpenRouter.</CardDescription></CardHeader><CardContent className="space-y-3"><Label htmlFor="openai-key">API key</Label><Input id="openai-key" name="openaiKey" type="password" autoComplete="off" disabled={!config.persistenceEnabled || busy} placeholder={config.openai.masked || "Not configured"} /><p className="text-xs text-muted-foreground">Source: {config.openai.source}</p><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={busy || config.openai.source !== "saved"} onClick={() => clear("openaiKey")}>Clear saved key</Button><Button type="button" size="sm" variant="outline" disabled={busy || !config.openai.configured || !config.openai.available} onClick={() => test("openai")}>Test saved configuration</Button></div></CardContent></Card>
      <Button disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save settings</Button>
      <p className="text-xs text-muted-foreground">Save before testing. Agent access and write permissions are separate deployment flags; this screen does not enable them.</p>
    </form>}
  </div>;
}
