"use client";

import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  ChevronUp,
  ExternalLink,
  Loader2,
} from "lucide-react";
import type { SimilarIssueMatch } from "@/components/wizard/wizard-context";

interface DuplicateConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  matches: SimilarIssueMatch[];
  onCreateAnyway: () => void;
  isSubmitting?: boolean;
}

export function DuplicateConfirmModal({
  open,
  onOpenChange,
  matches,
  onCreateAnyway,
  isSubmitting = false,
}: DuplicateConfirmModalProps) {
  const router = useRouter();
  const primaryMatch = matches[0];

  if (!primaryMatch) return null;

  const handleViewIssue = () => {
    router.push(`/issues/${primaryMatch.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <DialogTitle className="text-lg">
              Very Similar Issue Found
            </DialogTitle>
          </div>
          <DialogDescription className="text-left">
            We found an existing issue that&apos;s very similar to yours. Contributing
            to the existing issue helps prioritize it and keeps the feedback
            organized.
          </DialogDescription>
        </DialogHeader>

        {/* Similar Issue Preview */}
        <div className="rounded-lg border-2 border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex items-start gap-3">
            <div className="flex flex-col items-center text-muted-foreground">
              <ChevronUp className="h-5 w-5" />
              <span className="text-sm font-semibold">{primaryMatch.votesCount}</span>
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-medium text-sm line-clamp-2">
                {primaryMatch.title}
              </h4>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="secondary" className="text-xs">
                  {primaryMatch.type}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {primaryMatch.app.displayName}
                </span>
                {primaryMatch.similarity >= 0.85 && (
                  <Badge variant="destructive" className="text-xs">
                    {Math.round(primaryMatch.similarity * 100)}% match
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Encouragement message */}
        <p className="text-sm text-muted-foreground">
          By upvoting and commenting on the existing issue, you help the team
          understand how many users are affected and gather more details to
          resolve it faster.
        </p>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            variant="outline"
            onClick={onCreateAnyway}
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              "Create Anyway"
            )}
          </Button>
          <Button
            onClick={handleViewIssue}
            disabled={isSubmitting}
            className="w-full sm:w-auto gap-2"
          >
            <ExternalLink className="h-4 w-4" />
            View Similar Issue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
