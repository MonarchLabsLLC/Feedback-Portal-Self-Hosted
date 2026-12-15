"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { portalBrand } from "@/lib/branding";
const topics = [
  [
    "getting-started",
    "Getting Started",
    "Use your installation’s identity provider to sign in. There is no shipped default administrator or password. The operator configures login; your account menu links to this guide, notification settings, themes and logout.",
    "Select an application or All Apps. Administrators add applications to an empty installation. Assignment team members and authenticated user roles are separate."
  ],
  [
    "browsing",
    "Browsing Feedback",
    "Search titles and descriptions; filter by application, type, status and assignment. Hot, Top and New sorts offer different views. Open a card for its votes, discussion, attachments, history and duplicate relationship.",
    "Feature requests suggest improvements; bugs report unexpected behavior; critical reports flag blockers. Helpdesk tickets are private to their creator and staff. Internal notes are staff-only.",
    "Workflow: Open, Investigating, Planned, In Progress, Shipped, Back Burner and Won’t Fix. A status is not a guaranteed delivery date."
  ],
  [
    "creating",
    "Creating Issues",
    "1. Describe: select the application and type; explain the problem, reproduction steps and expected behavior.",
    "2. Enhance (optional): review AI wording when OpenRouter is configured. Skip this step and keep your own text when AI is unavailable.",
    "3. Check duplicates: contribute to a matching existing ticket where possible. The wizard’s text-based suggestions are not exhaustive semantic discovery.",
    "4. Review: verify the description and optional attachments, then submit. New issues do not automatically add your vote. Storage is optional; manual submission works without it."
  ],
  [
    "engagement",
    "Voting & Discussion",
    "Use the up arrow to add or remove your own vote. Votes show interest, not a delivery promise. Comments help the team reproduce and understand issues; staff replies are labeled.",
    "Locked tickets cannot receive member comments. Staff moderation can hide or lock content. Admins and superadmins may edit ticket titles and bodies; other edit controls depend on ownership and existing participation.",
    "Use a private helpdesk ticket for sensitive support. Staff replies go to the creator; staff internal notes are separate. Never include credentials in any ticket or screenshot."
  ],
  [
    "notifications",
    "Watching & Notifications",
    "Follow a ticket for updates; per-ticket delivery preferences override global preferences. The notification bell shows unread in-app updates. Unfollow when updates are no longer useful.",
    "Email is optional and requires Resend with a verified sender. Without email, in-app feedback still works. Helpdesk reply controls disclose email availability.",
    "Mention preferences are reserved for future detection; typing @name is not a guaranteed notification. SMS is not included."
  ],
  [
    "attachments",
    "Attachments & Voice",
    "Google Cloud Storage supports JPEG, PNG, GIF, WebP and PDF files up to 10 MB. Uploads use signed URLs to a private bucket. File access checks ticket permissions and issues short-lived download links; treat those links as temporary bearer credentials.",
    "Voice transcription requires optional OpenAI configuration, browser microphone permission and a compatible hosting request limit. You can always type instead.",
    "Missing AI, storage or email providers show unavailable controls or setup messages. Manual browsing, submission, comments and votes do not need provider keys."
  ],
  [
    "staff",
    "Staff Workflows",
    "Members participate in feedback. Support, admin and superadmin can triage, assign, change workflow, review, hide, lock, reply, add internal notes and merge under staff rules.",
    "Only admin and superadmin edit ticket titles and bodies or change applications, team and AI configuration. Login privileges remain database-controlled; the operator grants staff roles, never browser input.",
    "Use the staff table or Kanban view to organize work. Merge an eligible duplicate into a canonical ticket; votes and watchers transfer without duplication.",
    "Shipped tickets can produce changelog entries. Optional OpenRouter drafts reader-friendly text; without AI a plain fallback is used. Review public text before publishing."
  ],
  [
    "ai-settings",
    "AI Setup",
    "Admin → AI Settings accepts an OpenRouter key and separate text/agent models. The default model is deepseek/deepseek-v4.1-flash-1214. If its providers are unavailable, the portal tries the previous V4.1 Flash model. Your custom selections stay in effect. Optional OpenAI configuration enables voice transcription and semantic discovery of already indexed feedback.",
    "Saved keys use AES-256-GCM with an independent deployment-owned encryption key. Without that key, credential persistence is disabled and the operator uses environment configuration. Keys are always masked.",
    "Saved overrides take priority. Clearing an override returns to environment configuration; it does not erase an environment key. Save before testing; fixed official provider tests may consume small amounts of credits.",
    "AI providers receive the necessary text or audio. The operator should review provider terms and inform users about data processing. AI settings do not enable Agent Native’s deployment flags."
  ],
  [
    "agent-native",
    "Agent Native",
    "The Agent button is available only to support, admin and superadmin when the operator enables a reachable sidecar. Desktop opens a dock beside the portal; mobile uses a full-height panel. Chat stores history and New thread starts another conversation.",
    "Try: ‘Do we have feature requests for dark mode across applications?’ Ask for exact counts, an application breakdown, methodology and clickable source tickets.",
    "Keyword queries cover titles, descriptions, comments and internal notes. Full exact counts are distinct from bounded displayed rows. Semantic candidates are related suggestions, not exhaustive counts; existing embeddings are required and coverage is disclosed.",
    "‘Reply to all of those and mark them planned’ prepares an immutable preview of exact tickets, proposed text, changes and side effects. Preparing a proposal changes no feedback.",
    "Inspect the preview in Approvals, then explicitly approve the durable execution prompt in Chat. Typing ‘yes’ is not approval. Writes and consequential execution also require the operator’s separate flags.",
    "Bulk operations require a saved exact cohort of at most 200 tickets, bound to your account, portal and thread for one hour. Proposals expire after 30 minutes. Narrow larger cohorts. Changed tickets are skipped as stale and need a new preview.",
    "Results show successes, stale skips, failures and notification warnings per target. Replay returns the original result without duplicate comments, events or emails. Interrupted or uncertain work needs operator reconciliation, not another automatic write.",
    "The agent exposes five business actions: query, inspect one issue, list resources, prepare and execute approved feedback operations. It cannot delete tickets, manipulate member votes, manage configuration, reveal secrets, run code or deploy software. Logout revokes sidecar access."
  ]
];
const faqs = [
  [
    "Is this a centrally hosted SaaS?",
    "No. Each self-hosted installation belongs to one business and supports its users and products. The internal organization identifier is a security namespace, not customer provisioning."
  ],
  [
    "Can I use it without AI?",
    "Yes. Ordinary feedback works manually; your operator can configure optional integrations later."
  ],
  [
    "Why don’t I see Agent?",
    "You need a staff role, enabled deployment flags and a reachable private sidecar. Members never receive agent sessions."
  ],
  [
    "Who maintains this installation?",
    "Your installation owner controls authentication, hosting, support, integrations and backups. This open-source release is a practical 90% starter; your Codex or Claude Code agent can finish business-specific integration."
  ]
];
export default function UserGuidePage() {
 const [active, setActive] = useState("getting-started");
 function navigate(id: string) { setActive(id); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }
 return <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900">
  <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6"><Link href="/issues" className="flex min-w-0 items-center gap-2 font-semibold"><BookOpen className="h-5 w-5 shrink-0 text-primary" /><span className="break-words">{portalBrand}</span></Link><Button variant="outline" size="sm" asChild><Link href="/issues"><ArrowLeft className="mr-2 h-4 w-4" />Back to portal</Link></Button></div></header>
  <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6"><div className="mb-8 rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-500/5 to-purple-500/5 p-6 sm:p-8"><p className="text-sm font-medium text-primary">YOUR COMPLETE GUIDE</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">User Guide</h1><p className="mt-3 max-w-2xl text-muted-foreground">Share useful feedback, follow progress, and collaborate with your team. Optional integrations never replace the manual workflow.</p></div>
  <div className="grid min-w-0 gap-8 lg:grid-cols-[230px_minmax(0,1fr)]"><aside className="lg:sticky lg:top-24 lg:self-start"><nav aria-label="Guide sections" className="grid gap-1 rounded-xl border bg-card p-2 sm:grid-cols-2 lg:grid-cols-1">{topics.map(([id,title]) => <button key={id} onClick={() => navigate(id)} className={"rounded-lg px-3 py-2.5 text-left text-sm " + (active === id ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted")}>{title}</button>)}<button onClick={() => navigate("faq")} className="rounded-lg px-3 py-2.5 text-left text-sm hover:bg-muted">FAQ</button></nav></aside>
  <main className="min-w-0 space-y-8">{topics.map(([id,title,...paragraphs]) => <section id={id} key={id} className="scroll-mt-28"><Card><CardHeader><CardTitle className="flex items-center gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><BookOpen className="h-5 w-5" /></span>{title}</CardTitle><CardDescription>Your installation, your community.</CardDescription></CardHeader><CardContent className="space-y-4">{paragraphs.map((p,i) => <div key={i} className="flex gap-3 rounded-xl border bg-background/60 p-4"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><p className="min-w-0 break-words text-sm leading-relaxed text-muted-foreground">{p}</p></div>)}</CardContent></Card></section>)}
  <section id="faq" className="scroll-mt-28"><Card><CardHeader><CardTitle>Frequently Asked Questions</CardTitle></CardHeader><CardContent><Accordion type="single" collapsible>{faqs.map(([q,a],i) => <AccordionItem value={String(i)} key={q}><AccordionTrigger className="text-left">{q}</AccordionTrigger><AccordionContent className="text-muted-foreground">{a}</AccordionContent></AccordionItem>)}</Accordion></CardContent></Card></section>
  </main></div></div></div>;
}
