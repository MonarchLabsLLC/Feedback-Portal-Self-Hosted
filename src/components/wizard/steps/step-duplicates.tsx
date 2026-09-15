"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Loader2,
  ArrowRight,
  ArrowLeft,
  Search,
  CheckCircle2,
  AlertTriangle,
  ChevronUp,
  Eye,
  ArrowUpRight,
  MessageSquare,
  Bug,
  Lightbulb,
  Clock,
} from "lucide-react";
import Markdown from "react-markdown";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { useWizard, type SimilarIssueMatch } from "../wizard-context";

interface StepDuplicatesProps {
  onContinue: () => void;
  onBack: () => void;
}

const typeConfig: Record<string, { icon: typeof Bug; label: string; color: string }> = {
  critical: {
    icon: AlertTriangle,
    label: "Critical",
    color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  },
  bug: {
    icon: Bug,
    label: "Bug",
    color: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  },
  feature: {
    icon: Lightbulb,
    label: "Feature",
    color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
};

const statusConfig: Record<string, { label: string; color: string }> = {
  open: { label: "Open", color: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300" },
  investigating: { label: "Investigating", color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400" },
  planned: { label: "Planned", color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400" },
  in_progress: { label: "In Progress", color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  shipped: { label: "Shipped", color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  wont_fix: { label: "Won't Fix", color: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400" },
};

interface IssuePreview {
  id: string;
  title: string;
  body: string;
  type: string;
  status: string;
  votesCount: number;
  commentsCount: number;
  createdAt: string;
  app: { slug: string; displayName: string };
  createdBy?: { name: string | null; email: string };
}

export function StepDuplicates({ onContinue, onBack }: StepDuplicatesProps) {
  const router = useRouter();
  const { state, dispatch } = useWizard();
  const [hasSearched, setHasSearched] = useState(false);
  const [previewIssue, setPreviewIssue] = useState<IssuePreview | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Auto-trigger search on mount
  useEffect(() => {
    if (!hasSearched && !state.duplicateSearchComplete && !state.isSearchingDuplicates) {
      searchForDuplicates();
      setHasSearched(true);
    }
  }, []);

  const searchForDuplicates = async () => {
    dispatch({ type: "START_DUPLICATE_SEARCH" });

    try {
      const searchTitle = state.rawDescription.slice(0, 100);
      const searchBody = state.rawDescription;

      const res = await fetch("/api/issues/similarity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: searchTitle,
          body: searchBody,
          appId: state.appId || undefined,
          includeRecentlyClosed: true,
          closedWithinHours: 48,
        }),
      });

      const data = await res.json();

      if (data.success) {
        const allMatches: SimilarIssueMatch[] = [
          ...(data.data.highlySimilar || []),
          ...(data.data.possiblyRelated || []).slice(0, 3),
        ];
        dispatch({ type: "DUPLICATE_SEARCH_COMPLETE", payload: allMatches });
      } else {
        dispatch({ type: "DUPLICATE_SEARCH_COMPLETE", payload: [] });
      }
    } catch (error) {
      console.error("Similarity search failed:", error);
      dispatch({ type: "DUPLICATE_SEARCH_COMPLETE", payload: [] });
    }
  };

  const handleViewTicket = async (issueId: string) => {
    setPreviewLoading(true);
    setPreviewOpen(true);

    try {
      const res = await fetch(`/api/issues/${issueId}`);
      const data = await res.json();
      if (data.success) {
        setPreviewIssue({
          id: data.data.id,
          title: data.data.title,
          body: data.data.body,
          type: data.data.type,
          status: data.data.status,
          votesCount: data.data.votesCount,
          commentsCount: data.data.commentsCount,
          createdAt: data.data.createdAt,
          app: data.data.app,
          createdBy: data.data.createdBy,
        });
      }
    } catch {
      // Close modal on error
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleContribute = (issueId: string) => {
    router.push(`/issues/${issueId}`);
  };

  const handleBypassAndContinue = () => {
    dispatch({ type: "BYPASS_DUPLICATE" });
    onContinue();
  };

  // Loading state
  if (state.isSearchingDuplicates) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-6">
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
            <Search className="h-10 w-10 text-primary" />
          </div>
        </div>
        <div className="text-center space-y-2">
          <h3 className="text-lg font-semibold">Searching for similar issues...</h3>
          <p className="text-sm text-muted-foreground">
            Checking active and recently resolved feedback
          </p>
        </div>
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // No duplicates found
  if (state.duplicateSearchComplete && state.similarIssues.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
            <CheckCircle2 className="h-8 w-8 text-green-600 dark:text-green-400" />
          </div>
          <div className="text-center space-y-2">
            <h3 className="text-lg font-semibold">No similar issues found</h3>
            <p className="text-sm text-muted-foreground">
              Your feedback appears to be unique. Let&apos;s continue!
            </p>
          </div>
        </div>

        <div className="flex justify-between pt-4">
          <Button variant="outline" onClick={onBack} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <Button onClick={onContinue} size="lg" className="gap-2">
            Continue
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  // Duplicates found
  const primaryMatch = state.similarIssues[0];
  const otherMatches = state.similarIssues.slice(1);

  return (
    <div className="space-y-6">
      {/* Warning header */}
      <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
        <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <h3 className="font-semibold text-amber-800 dark:text-amber-200">
            We found a similar ticket
          </h3>
          <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
            Someone has already reported something like this. Please review the existing ticket to see if it matches your issue.
          </p>
        </div>
      </div>

      {/* Primary match card */}
      {primaryMatch && (
        <Card className="border-2 border-primary/30">
          <CardHeader className="pb-3">
            <div className="flex items-start gap-3">
              <div className="flex flex-col items-center text-muted-foreground pt-0.5">
                <ChevronUp className="h-5 w-5" />
                <span className="text-sm font-bold">{primaryMatch.votesCount}</span>
              </div>
              <div className="flex-1 space-y-1.5">
                <CardTitle className="text-base leading-tight">
                  {primaryMatch.title}
                </CardTitle>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary" className="text-xs">
                    {primaryMatch.type}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {primaryMatch.app.displayName}
                  </span>
                  {primaryMatch.similarity >= 0.75 && (
                    <Badge variant="destructive" className="text-xs">
                      Very Similar
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() => handleViewTicket(primaryMatch.id)}
              className="w-full gap-2"
            >
              <Eye className="h-4 w-4" />
              View Ticket
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Other matches */}
      {otherMatches.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-muted-foreground">
            Other possibly related issues:
          </h4>
          <div className="space-y-2">
            {otherMatches.map((match) => (
              <button
                key={match.id}
                onClick={() => handleViewTicket(match.id)}
                className="w-full flex items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted"
              >
                <div className="flex flex-col items-center text-muted-foreground text-xs">
                  <ChevronUp className="h-4 w-4" />
                  <span>{match.votesCount}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{match.title}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant="secondary" className="text-[10px]">
                      {match.type}
                    </Badge>
                    <span className="text-[10px] text-muted-foreground">
                      {match.app.displayName}
                    </span>
                  </div>
                </div>
                <Eye className="h-4 w-4 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Action section */}
      <div className="space-y-3 pt-2">
        {primaryMatch && (
          <Button
            size="lg"
            onClick={() => handleContribute(primaryMatch.id)}
            className="w-full gap-2 text-base h-12"
          >
            <ArrowUpRight className="h-5 w-5" />
            Contribute to this ticket
          </Button>
        )}

        <div className="flex items-center justify-between">
          <Button variant="outline" onClick={onBack} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <button
            onClick={handleBypassAndContinue}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            This is different — create my own <span aria-hidden>→</span>
          </button>
        </div>
      </div>

      {/* Issue Preview Modal */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="w-[90vw] max-w-2xl max-h-[80vh] p-0 gap-0 overflow-hidden flex flex-col">
          <DialogTitle className="sr-only">Issue Preview</DialogTitle>

          {previewLoading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Loading ticket...</p>
            </div>
          ) : previewIssue ? (
            <>
              {/* Modal header */}
              <div className="border-b px-6 py-4 space-y-3">
                <h2 className="text-lg font-bold leading-tight pr-8">
                  {previewIssue.title}
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
                  {typeConfig[previewIssue.type] && (
                    <Badge className={cn("text-xs", typeConfig[previewIssue.type].color)}>
                      {typeConfig[previewIssue.type].label}
                    </Badge>
                  )}
                  {statusConfig[previewIssue.status] && (
                    <Badge className={cn("text-xs", statusConfig[previewIssue.status].color)}>
                      {statusConfig[previewIssue.status].label}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {previewIssue.app.displayName}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <ChevronUp className="h-3.5 w-3.5" />
                    {previewIssue.votesCount} {previewIssue.votesCount === 1 ? "vote" : "votes"}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageSquare className="h-3.5 w-3.5" />
                    {previewIssue.commentsCount} {previewIssue.commentsCount === 1 ? "comment" : "comments"}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDistanceToNow(new Date(previewIssue.createdAt), { addSuffix: true })}
                  </span>
                </div>
              </div>

              {/* Modal body - scrollable */}
              <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <Markdown>{previewIssue.body}</Markdown>
                </div>
              </div>

              {/* Modal footer */}
              <div className="border-t px-6 py-4 space-y-2">
                <Button
                  size="lg"
                  onClick={() => {
                    setPreviewOpen(false);
                    handleContribute(previewIssue.id);
                  }}
                  className="w-full gap-2 text-base h-12"
                >
                  <ArrowUpRight className="h-5 w-5" />
                  Contribute to this ticket
                </Button>
                <button
                  onClick={() => setPreviewOpen(false)}
                  className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors py-1"
                >
                  Close preview
                </button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
