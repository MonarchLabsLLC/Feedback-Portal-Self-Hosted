import { requireStaff } from "@/lib/auth";
import { getCurrentTenantId } from "@/lib/tenant";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  Bug,
  Lightbulb,
  MessageSquare,
  Users,
  TrendingUp,
  Clock,
  CheckCircle2,
  ArrowRight,
  Rocket,
  KeyRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

export const dynamic = "force-dynamic";

async function getAdminStats() {
  await requireStaff();
  const tenantId = await getCurrentTenantId();
  const [
    totalIssues,
    openIssues,
    criticalIssues,
    bugIssues,
    featureIssues,
    shippedIssues,
    totalComments,
    totalUsers,

    recentIssues,
  ] = await Promise.all([
    db.issue.count({ where: { tenantId } }),
    db.issue.count({ where: { tenantId, status: "open" } }),
    db.issue.count({ where: { tenantId, type: "critical", status: { not: "shipped" } } }),
    db.issue.count({ where: { tenantId, type: "bug", status: { not: "shipped" } } }),
    db.issue.count({ where: { tenantId, type: "feature", status: { not: "shipped" } } }),
    db.issue.count({ where: { tenantId, status: "shipped" } }),
    db.comment.count({ where: { tenantId } }),
    db.user.count({ where: { tenantId } }),

    db.issue.findMany({
      where: { tenantId },
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        app: { select: { displayName: true } },
        createdBy: { select: { name: true, email: true } },
        _count: { select: { votes: true, comments: true } },
      },
    }),
  ]);

  return {
    totalIssues,
    openIssues,
    criticalIssues,
    bugIssues,
    featureIssues,
    shippedIssues,
    totalComments,
    totalUsers,

    recentIssues,
  };
}

async function getIssuesByStatus() {
  await requireStaff();
  const tenantId = await getCurrentTenantId();
  const statuses = ["open", "investigating", "planned", "in_progress", "back_burner", "shipped", "wont_fix"] as const;
  const counts = await Promise.all(
    statuses.map(async (status) => ({
      status,
      count: await db.issue.count({ where: { tenantId, status } }),
    }))
  );
  return counts;
}

export default async function AdminDashboardPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Admin Console</h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Manage issues, triage feedback, and monitor system health.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild className="flex-1 sm:flex-initial">
            <Link href="/admin/issues">
              <span className="hidden sm:inline">View All </span>Issues
              <ArrowRight className="ml-1 h-4 w-4 sm:ml-2" />
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild className="flex-1 sm:flex-initial">
            <Link href="/admin/team">
              <Users className="mr-1 h-4 w-4 sm:mr-2" />
              Team
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild className="flex-1 sm:flex-initial">
            <Link href="/admin/ai-settings">
              <KeyRound className="mr-1 h-4 w-4 sm:mr-2" />
              AI Settings
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild className="flex-1 sm:flex-initial">
            <Link href="/admin/apps">
              <span className="hidden sm:inline">Manage </span>Apps
              <ArrowRight className="ml-1 h-4 w-4 sm:ml-2" />
            </Link>
          </Button>
        </div>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

async function DashboardContent() {
  const [stats, statusCounts] = await Promise.all([
    getAdminStats(),
    getIssuesByStatus(),
  ]);

  const typeConfig = {
    critical: {
      icon: AlertTriangle,
      label: "Critical",
      color: "text-red-500",
      bgColor: "bg-red-100 dark:bg-red-900/30",
    },
    bug: {
      icon: Bug,
      label: "Bug",
      color: "text-orange-500",
      bgColor: "bg-orange-100 dark:bg-orange-900/30",
    },
    feature: {
      icon: Lightbulb,
      label: "Feature",
      color: "text-blue-500",
      bgColor: "bg-blue-100 dark:bg-blue-900/30",
    },
  };

  const statusConfig: Record<string, { label: string; color: string }> = {
    open: { label: "Open", color: "bg-gray-500" },
    investigating: { label: "Investigating", color: "bg-yellow-500" },
    planned: { label: "Planned", color: "bg-purple-500" },
    in_progress: { label: "In Progress", color: "bg-blue-500" },
    back_burner: { label: "Back Burner", color: "bg-amber-500" },
    shipped: { label: "Shipped", color: "bg-green-500" },
    wont_fix: { label: "Won't Fix", color: "bg-gray-400" },
  };

  return (
    <>
      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Issues</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalIssues}</div>
            <p className="text-xs text-muted-foreground">
              {stats.openIssues} open
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Critical Issues</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats.criticalIssues}</div>
            <p className="text-xs text-muted-foreground">
              Require immediate attention
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Shipped</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.shippedIssues}</div>
            <p className="text-xs text-muted-foreground">
              Issues resolved
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Shipped</CardTitle>
            <Rocket className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">{stats.shippedIssues}</div>
            <p className="text-xs text-muted-foreground">
              Shipped
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Issue Breakdown */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* By Type */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Issues by Type</CardTitle>
            <CardDescription>Active issues breakdown</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={cn("rounded-full p-2", typeConfig.critical.bgColor)}>
                  <AlertTriangle className={cn("h-4 w-4", typeConfig.critical.color)} />
                </div>
                <span className="text-sm font-medium">Critical</span>
              </div>
              <span className="text-lg font-bold">{stats.criticalIssues}</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={cn("rounded-full p-2", typeConfig.bug.bgColor)}>
                  <Bug className={cn("h-4 w-4", typeConfig.bug.color)} />
                </div>
                <span className="text-sm font-medium">Bugs</span>
              </div>
              <span className="text-lg font-bold">{stats.bugIssues}</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={cn("rounded-full p-2", typeConfig.feature.bgColor)}>
                  <Lightbulb className={cn("h-4 w-4", typeConfig.feature.color)} />
                </div>
                <span className="text-sm font-medium">Features</span>
              </div>
              <span className="text-lg font-bold">{stats.featureIssues}</span>
            </div>
          </CardContent>
        </Card>

        {/* By Status */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Issues by Status</CardTitle>
            <CardDescription>Pipeline overview</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {statusCounts.map(({ status, count }) => (
              <div key={status} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={cn("h-2 w-2 rounded-full", statusConfig[status]?.color)} />
                  <span className="text-sm">{statusConfig[status]?.label}</span>
                </div>
                <span className="text-sm font-medium">{count}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Quick Stats */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Community Stats</CardTitle>
            <CardDescription>User engagement</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">Total Users</span>
              </div>
              <span className="text-lg font-bold">{stats.totalUsers}</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">Total Comments</span>
              </div>
              <span className="text-lg font-bold">{stats.totalComments}</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">Avg per Issue</span>
              </div>
              <span className="text-lg font-bold">
                {stats.totalIssues > 0
                  ? (stats.totalComments / stats.totalIssues).toFixed(1)
                  : 0}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Issues */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Recent Issues</CardTitle>
            <CardDescription>Latest feedback from users</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/issues">View All</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {stats.recentIssues.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              No issues yet. When users submit feedback, it will appear here.
            </p>
          ) : (
            <div className="space-y-4">
              {stats.recentIssues.map((issue) => {
                const type = typeConfig[issue.type as keyof typeof typeConfig];
                const TypeIcon = type?.icon || Bug;
                return (
                  <Link
                    key={issue.id}
                    href={`/issues/${issue.id}`}
                    className="flex items-start gap-4 rounded-lg border p-3 transition-colors hover:bg-muted/50"
                  >
                    <div className={cn("rounded-full p-2", type?.bgColor)}>
                      <TypeIcon className={cn("h-4 w-4", type?.color)} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium truncate">{issue.title}</p>
                        <Badge variant="secondary" className="text-xs shrink-0">
                          {issue.app.displayName}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                        <span>{issue.createdBy.name || issue.createdBy.email}</span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}
                        </span>
                        <span>{issue._count.votes} votes</span>
                        <span>{issue._count.comments} comments</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-24" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-20 mt-2" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[...Array(3)].map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent className="space-y-4">
              {[...Array(4)].map((_, j) => (
                <Skeleton key={j} className="h-6 w-full" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
