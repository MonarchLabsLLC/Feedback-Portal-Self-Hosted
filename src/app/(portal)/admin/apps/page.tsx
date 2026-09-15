"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppWindow, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
type App = { id: string; slug: string; displayName: string; description: string | null; sortOrder: number; isActive: boolean; _count?: { issues: number } };
export default function AppsPage() {
 const { user } = useAuth();
 const [apps, setApps] = useState<App[]>([]);
 const [loading, setLoading] = useState(true);
 const [editing, setEditing] = useState<App | null>(null);
 const [open, setOpen] = useState(false);
 const [busy, setBusy] = useState(false);
 const allowed = Boolean(user && ["admin", "superadmin"].includes(user.role));
 async function refresh() {
  try { const r = await fetch("/api/admin/apps").then(r => r.json()); if (r.success) setApps(r.data); else toast.error("Unable to load applications."); }
  catch { toast.error("Application service unavailable."); } finally { setLoading(false); }
 }
 useEffect(() => { if (allowed) void refresh(); }, [allowed]);
 async function save(e: FormEvent<HTMLFormElement>) {
  e.preventDefault(); const data = new FormData(e.currentTarget); setBusy(true);
  const input = { displayName: String(data.get("displayName")), slug: String(data.get("slug")), description: String(data.get("description") || ""), sortOrder: Number(data.get("sortOrder") || 0), ...(editing ? { isActive: data.get("isActive") === "on" } : {}) };
  try { const r = await fetch(editing ? "/api/admin/apps/" + editing.id : "/api/admin/apps", { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }).then(r => r.json()); if (!r.success) { toast.error(r.error || "Unable to save."); return; } setOpen(false); await refresh(); toast.success("Application saved."); }
  catch { toast.error("Unable to save application."); } finally { setBusy(false); }
 }
 if (!allowed) return <p className="p-6">Administrator access required.</p>;
 return <div className="space-y-6 p-4 sm:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">Applications</h1><p className="text-sm text-muted-foreground">Organize feedback for your products. A fresh installation starts empty.</p></div><Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="mr-2 h-4 w-4" />Add application</Button></div>
  {loading ? <p>Loading…</p> : !apps.length ? <Card><CardContent className="py-12 text-center text-muted-foreground">No applications yet. Add your first product to enable feedback submission.</CardContent></Card> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{apps.map(app => <Card key={app.id}><CardHeader><CardTitle className="flex items-center gap-2 break-words text-base"><AppWindow className="h-5 w-5 shrink-0 text-primary" />{app.displayName}</CardTitle></CardHeader><CardContent className="space-y-3"><p className="break-words text-sm text-muted-foreground">{app.description || "No description"}</p><p className="text-xs text-muted-foreground">{app._count?.issues || 0} issues · {app.isActive ? "Active" : "Inactive"}</p><Button variant="outline" size="sm" onClick={() => { setEditing(app); setOpen(true); }}><Pencil className="mr-2 h-3 w-3" />Edit</Button></CardContent></Card>)}</div>}
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{editing ? "Edit application" : "Add application"}</DialogTitle></DialogHeader><form onSubmit={save} className="space-y-4">
    <div className="space-y-2"><Label htmlFor="app-name">Name</Label><Input id="app-name" name="displayName" defaultValue={editing?.displayName} required maxLength={200} /></div>
    <div className="space-y-2"><Label htmlFor="app-slug">Slug</Label><Input id="app-slug" name="slug" defaultValue={editing?.slug} required pattern="[a-z0-9-]+" maxLength={100} placeholder="my-product" /></div>
    <div className="space-y-2"><Label htmlFor="app-description">Description</Label><Input id="app-description" name="description" defaultValue={editing?.description || ""} /></div>
    <div className="space-y-2"><Label htmlFor="app-order">Sort order</Label><Input id="app-order" type="number" name="sortOrder" defaultValue={editing?.sortOrder || 0} step={1} /></div>
    {editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={editing.isActive} />Active (available for new feedback)</label>}
    <Button disabled={busy}>{busy ? "Saving…" : "Save application"}</Button>
  </form></DialogContent></Dialog>
 </div>;
}
