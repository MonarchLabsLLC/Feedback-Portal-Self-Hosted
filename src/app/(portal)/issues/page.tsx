import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";
import { IssueFilters } from "@/components/issues/issue-filters";
import { IssuesList } from "@/components/issues/issues-list";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

async function getApps() {
  const apps = await db.app.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      slug: true,
      displayName: true,
    },
  });
  return apps;
}

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const apps = await getApps();
  const params = await searchParams;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-foreground/70 sm:text-base">
          Report bugs, request features, and vote on what matters most.
        </p>
        <Button asChild className="shrink-0">
          <Link href="/issues/new">
            <Plus className="mr-2 h-4 w-4" />
            Submit Feedback
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <IssueFilters apps={apps} />

      {/* Issues list */}
      <Suspense fallback={<IssuesListSkeleton />}>
        <IssuesList searchParams={params} />
      </Suspense>
    </div>
  );
}

function IssuesListSkeleton() {
  return (
    <div className="space-y-4">
      {[...Array(5)].map((_, i) => (
        <div key={i} className="rounded-lg border p-4">
          <div className="flex gap-4">
            <Skeleton className="h-12 w-12" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
