"use client";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Bug, Lightbulb, AlertTriangle, ArrowRight, Sun, Moon, Headset, BookOpen } from "lucide-react";
import { FeedbackPortalIcon } from "@/components/icons/feedback-portal-icon";
import { portalBrand, portalSupportUrl } from "@/lib/branding";
import { Button } from "@/components/ui/button";
const actions = [
 { type: "feature", title: "Share an idea", description: "Suggest an improvement. Vote on existing ideas and follow their progress.", icon: Lightbulb },
 { type: "bug", title: "Report a bug", description: "Describe what happened, what you expected, and how to reproduce it.", icon: Bug },
 { type: "critical", title: "Report a critical issue", description: "Flag a problem that is blocking your work. This portal is not an emergency response service.", icon: AlertTriangle },
];
export function LandingContent() {
 const { resolvedTheme, setTheme } = useTheme();
 return <div className="min-h-screen bg-gradient-to-br from-background via-background to-accent/20">
  <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-6"><Link href="/landing" className="flex min-w-0 items-center gap-2 font-semibold"><FeedbackPortalIcon size={28} className="shrink-0 text-primary" /><span className="break-words">{portalBrand}</span></Link><Button size="icon" variant="outline" aria-label="Toggle theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>{resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button></header>
  <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
   <div className="mx-auto mb-10 max-w-2xl text-center"><h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Better products start with your feedback.</h1><p className="mt-5 text-base text-muted-foreground sm:text-lg">A place for your community to share ideas, report problems, and see what your team is working on.</p><Button asChild className="mt-6"><Link href="/issues">Open the portal<ArrowRight className="ml-2 h-4 w-4" /></Link></Button><p className="mt-3 text-xs text-muted-foreground">Sign in with this installation’s identity provider.</p></div>
   <div className="grid gap-4 md:grid-cols-3">{actions.map(({ type, title, description, icon: Icon }) => <Link href={"/issues/new?type=" + type} key={type} className="rounded-2xl border bg-card p-6 shadow-sm transition-colors hover:border-primary/40"><Icon className="mb-4 h-6 w-6 text-primary" /><h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 text-sm text-muted-foreground">{description}</p><p className="mt-4 flex items-center gap-2 text-sm font-medium text-primary">Get started<ArrowRight className="h-4 w-4" /></p></Link>)}</div>
   <div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border bg-card p-6"><Headset className="mb-3 h-5 w-5 text-primary" /><h2 className="font-semibold">Need private support?</h2><p className="mt-2 text-sm text-muted-foreground">Staff can classify and manage private helpdesk tickets. Use your installation’s support channel for sensitive account questions.</p></div><Link href="/user-guide" className="rounded-2xl border bg-card p-6"><BookOpen className="mb-3 h-5 w-5 text-primary" /><h2 className="font-semibold">User Guide</h2><p className="mt-2 text-sm text-muted-foreground">Learn about submission, voting, notifications, staff workflows, and optional AI assistance.</p></Link></div>
   {portalSupportUrl && <p className="mt-8 text-center text-sm"><a href={portalSupportUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">Contact this installation’s support team</a></p>}
  </main>
 </div>;
}
