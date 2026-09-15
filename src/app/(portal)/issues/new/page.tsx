"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import { IssueWizard } from "@/components/wizard/issue-wizard";
import type { IssueType } from "@/types";

interface App {
  id: string;
  slug: string;
  displayName: string;
}

function NewIssueContent() {
  const searchParams = useSearchParams();
  const [apps, setApps] = useState<App[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const defaultAppSlug = searchParams.get("app") || undefined;

  const requestedType = searchParams.get("type");
  const defaultType: IssueType | undefined =
    requestedType === "bug" || requestedType === "feature" || requestedType === "critical"
      ? requestedType
      : undefined;

  // Fetch apps on mount
  useEffect(() => {
    fetch("/api/apps")
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setApps(data.data);
        } else {
          setError("Failed to load apps");
        }
      })
      .catch(() => {
        setError("Failed to load apps");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-4">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    );
  }

  return <IssueWizard apps={apps} defaultAppSlug={defaultAppSlug} defaultType={defaultType} />;
}

export default function NewIssuePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 sm:gap-4">
        <Button variant="ghost" size="icon" asChild className="shrink-0">
          <Link href="/issues">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Product Desk</h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Submit a bug or feature idea directly to the product team.
          </p>
        </div>
      </div>

      {/* Wizard */}
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        }
      >
        <NewIssueContent />
      </Suspense>
    </div>
  );
}
