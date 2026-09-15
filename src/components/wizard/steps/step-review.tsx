"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  ArrowLeft,
  Send,
  AlertTriangle,
  Bug,
  Lightbulb,
  Pencil,
  Image as ImageIcon,
  FileText,
  Headset,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ScreenshotPreview } from "@/components/attachments/screenshot-preview";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useWizard, type SimilarIssueMatch } from "../wizard-context";
import { portalSupportUrl } from "@/lib/branding";
import { useOptionalFeatures } from "@/hooks/useOptionalFeatures";
import { formatBytes } from "@/lib/image-compression";

// Special ID for "Other" app option
const OTHER_APP_ID = "other";

const typeConfig = {
  critical: {
    icon: AlertTriangle,
    label: "Critical Issue",
    color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  },
  bug: {
    icon: Bug,
    label: "Bug Report",
    color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  },
  feature: {
    icon: Lightbulb,
    label: "Feature Request",
    color: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400",
  },
};

interface StepReviewProps {
  apps: { id: string; slug: string; displayName: string }[];

  onBack: () => void;
  onShowSecondPassModal: (matches: SimilarIssueMatch[]) => void;
}

export function StepReview({ apps, onBack, onShowSecondPassModal }: StepReviewProps) {
  const router = useRouter();
  const { state, dispatch, canSubmit } = useWizard();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [showSupportIntercept, setShowSupportIntercept] = useState(false);
  const [isClassifying, setIsClassifying] = useState(false);

  const selectedApp = state.appId === OTHER_APP_ID
    ? { id: OTHER_APP_ID, slug: "other", displayName: "Other / General" }
    : apps.find((app) => app.id === state.appId);
  const typeInfo = state.type ? typeConfig[state.type] : null;
  const hasAttachments = state.pendingAttachments.length > 0;

  // Initialize final title if not set
  if (!state.finalTitle && state.aiTitle) {
    dispatch({ type: "SET_FINAL_TITLE", payload: state.aiTitle });
  }

  const features = useOptionalFeatures();
  const handleSubmit = async () => {
    if (!features.text || !portalSupportUrl) { await proceedWithSubmission(); return; }
    // Step 1: AI support classification
    setIsClassifying(true);
    try {
      const classifyRes = await fetch("/api/ai/classify-support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: state.finalTitle,
          body: state.finalBody,
          type: state.type,
        }),
      });
      const classifyData = await classifyRes.json();
      if (classifyData.success && classifyData.data.isSupportIssue && classifyData.data.confidence > 0.7) {
        setIsClassifying(false);
        setShowSupportIntercept(true);
        return;
      }
    } catch {
      // On classification error, proceed with submission
    }
    setIsClassifying(false);

    await proceedWithSubmission();
  };

  const proceedWithSubmission = async () => {
    // If user bypassed duplicate check, do a second pass
    if (state.bypassedDuplicateCheck) {
      dispatch({ type: "START_SUBMIT" });

      try {
        const res = await fetch("/api/issues/similarity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: state.finalTitle,
            body: state.finalBody,
            appId: state.appId || undefined,
          }),
        });

        const data = await res.json();

        if (data.success) {
          const highlySimliar = data.data.highlySimilar || [];
          if (highlySimliar.length > 0 && highlySimliar[0].similarity >= 0.75) {
            // Show second pass modal
            dispatch({ type: "SUBMIT_ERROR", payload: "" }); // Clear submitting state
            onShowSecondPassModal(highlySimliar);
            return;
          }
        }
      } catch (error) {
        // On error, proceed with submission
        console.error("Second pass check failed:", error);
      }
    }

    // Proceed with actual submission
    await createIssue();
  };

  const uploadAttachments = async (issueId: string) => {
    const attachments = state.pendingAttachments;
    if (attachments.length === 0) return;

    let uploadedCount = 0;
    let failedCount = 0;

    for (const attachment of attachments) {
      try {
        dispatch({ type: "SET_ATTACHMENT_UPLOADING", payload: { id: attachment.id, uploading: true } });

        // Get presigned URL
        const presignedRes = await fetch("/api/attachments/presigned-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            issueId,
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            sizeBytes: attachment.sizeBytes,
          }),
        });

        const presignedData = await presignedRes.json();
        if (!presignedData.success) {
          throw new Error(presignedData.error || "Failed to get upload URL");
        }

        // Upload to GCS (use compressed version if available)
        const fileToUpload = attachment.compressed || attachment.file;
        const uploadRes = await fetch(presignedData.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": attachment.mimeType },
          body: fileToUpload,
        });

        if (!uploadRes.ok) {
          throw new Error("Failed to upload file");
        }

        dispatch({ type: "SET_ATTACHMENT_UPLOADING", payload: { id: attachment.id, uploading: false } });
        uploadedCount++;
      } catch (err) {
        console.error(`Failed to upload ${attachment.fileName}:`, err);
        dispatch({
          type: "SET_ATTACHMENT_ERROR",
          payload: { id: attachment.id, error: err instanceof Error ? err.message : "Upload failed" },
        });
        failedCount++;
      }
    }

    if (uploadedCount > 0) {
      toast.success(`${uploadedCount} attachment${uploadedCount > 1 ? "s" : ""} uploaded`);
    }
    if (failedCount > 0) {
      toast.error(`${failedCount} attachment${failedCount > 1 ? "s" : ""} failed to upload`);
    }
  };

  const createIssue = async () => {
    dispatch({ type: "START_SUBMIT" });

    try {
      // Handle "Other" app - send null or empty appId
      const appIdToSend = state.appId === OTHER_APP_ID ? null : state.appId;

      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: appIdToSend,

          type: state.type,
          title: state.finalTitle,
          body: state.finalBody,
        }),
      });

      const data = await res.json();

      if (data.success) {
        const issueId = data.data.id;

        // Upload attachments if any
        if (state.pendingAttachments.length > 0) {
          toast.info("Uploading attachments...");
          await uploadAttachments(issueId);
        }

        dispatch({ type: "SUBMIT_SUCCESS" });
        toast.success("Feedback submitted successfully!");
        router.push(`/issues/${issueId}`);
      } else {
        dispatch({ type: "SUBMIT_ERROR", payload: data.error || "Failed to submit" });
        toast.error(data.error || "Failed to submit feedback");
      }
    } catch (error) {
      dispatch({ type: "SUBMIT_ERROR", payload: "Failed to connect to server" });
      toast.error("Failed to connect to server");
    }
  };

  // Expose createIssue for the modal to call after user confirms
  // This is accessed through the parent component

  return (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <h3 className="text-lg font-semibold">Review your feedback</h3>
        <p className="text-sm text-muted-foreground">
          Make any final edits before submitting
        </p>
      </div>

      {/* Title */}
      <div className="space-y-2">
        <label className="text-sm font-medium flex items-center justify-between">
          <span>Title</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-auto py-1 px-2 text-xs"
            onClick={() => setIsEditingTitle(!isEditingTitle)}
          >
            <Pencil className="h-3 w-3 mr-1" />
            {isEditingTitle ? "Done" : "Edit"}
          </Button>
        </label>
        {isEditingTitle ? (
          <Input
            value={state.finalTitle}
            onChange={(e) =>
              dispatch({ type: "SET_FINAL_TITLE", payload: e.target.value })
            }
            placeholder="Issue title..."
            className="text-lg"
            autoFocus
          />
        ) : (
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-lg font-medium">
              {state.finalTitle || "No title set"}
            </p>
          </div>
        )}
        {state.finalTitle.length < 5 && (
          <p className="text-xs text-amber-500">
            Title must be at least 5 characters
          </p>
        )}
      </div>

      {/* Type and App */}
      <div className="flex items-center gap-3">
        {typeInfo && (
          <Badge className={cn("gap-1.5", typeInfo.color)}>
            <typeInfo.icon className="h-3 w-3" />
            {typeInfo.label}
          </Badge>
        )}
        {selectedApp && (
          <Badge variant="outline">{selectedApp.displayName}</Badge>
        )}
      </div>

      {/* Attachments Preview */}
      {hasAttachments && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <ImageIcon className="h-4 w-4" />
              Attachments ({state.pendingAttachments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {state.pendingAttachments.map((attachment) => (
                <div
                  key={attachment.id}
                  className="relative aspect-square rounded-lg overflow-hidden bg-muted border"
                >
                  {attachment.preview ? (
                    <ScreenshotPreview
                      src={attachment.preview}
                      name={attachment.fileName}
                    />
                  ) : attachment.mimeType === "application/pdf" ? (
                    <div className="flex h-full w-full items-center justify-center">
                      <FileText className="h-8 w-8 text-red-500" />
                    </div>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <ImageIcon className="h-8 w-8 text-muted-foreground" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute bottom-0 left-0 right-0 bg-black/60 px-1 py-0.5">
                    <p className="text-white text-[9px] truncate">
                      {attachment.fileName}
                    </p>
                    <p className="text-white/70 text-[8px]">
                      {formatBytes(attachment.sizeBytes)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Description Preview */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Description</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <p className="whitespace-pre-wrap text-sm">{state.finalBody}</p>
          </div>
        </CardContent>
      </Card>

      {/* Error message */}
      {state.submitError && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3">
          <p className="text-sm text-destructive">{state.submitError}</p>
        </div>
      )}

      {/* Navigation */}
      <div className="flex justify-between pt-4">
        <Button
          variant="outline"
          onClick={onBack}
          disabled={state.isSubmitting}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button
          onClick={handleSubmit}
          disabled={!canSubmit || isClassifying}
          size="lg"
          className="gap-2"
        >
          {isClassifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking...
            </>
          ) : state.isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Submit Feedback
            </>
          )}
        </Button>
      </div>

      {/* Support Issue Intercept Dialog */}
      <AlertDialog open={showSupportIntercept} onOpenChange={setShowSupportIntercept}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-500">
                <Headset className="h-5 w-5" />
              </div>
              <AlertDialogTitle>This looks like a support request</AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              This looks like an individual support request rather than a board item.
              It would be best handled by our Helpdesk team. Would you like a human
              to take a look at this for you instead?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={async () => {
                setShowSupportIntercept(false);
                await proceedWithSubmission();
              }}
            >
              No, I want this public so people can vote on it
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (portalSupportUrl) window.open(portalSupportUrl, "_blank", "noopener,noreferrer");
              }}
            >
              Yes, take me to Helpdesk
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// Export the createIssue function for use after second pass modal confirmation
export function useCreateIssue() {
  const router = useRouter();
  const { state, dispatch } = useWizard();

  const uploadAttachments = async (issueId: string) => {
    const attachments = state.pendingAttachments;
    if (attachments.length === 0) return;

    let uploadedCount = 0;
    let failedCount = 0;

    for (const attachment of attachments) {
      try {
        dispatch({ type: "SET_ATTACHMENT_UPLOADING", payload: { id: attachment.id, uploading: true } });

        // Get presigned URL
        const presignedRes = await fetch("/api/attachments/presigned-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            issueId,
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            sizeBytes: attachment.sizeBytes,
          }),
        });

        const presignedData = await presignedRes.json();
        if (!presignedData.success) {
          throw new Error(presignedData.error || "Failed to get upload URL");
        }

        // Upload to GCS (use compressed version if available)
        const fileToUpload = attachment.compressed || attachment.file;
        const uploadRes = await fetch(presignedData.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": attachment.mimeType },
          body: fileToUpload,
        });

        if (!uploadRes.ok) {
          throw new Error("Failed to upload file");
        }

        dispatch({ type: "SET_ATTACHMENT_UPLOADING", payload: { id: attachment.id, uploading: false } });
        uploadedCount++;
      } catch (err) {
        console.error(`Failed to upload ${attachment.fileName}:`, err);
        dispatch({
          type: "SET_ATTACHMENT_ERROR",
          payload: { id: attachment.id, error: err instanceof Error ? err.message : "Upload failed" },
        });
        failedCount++;
      }
    }

    if (uploadedCount > 0) {
      toast.success(`${uploadedCount} attachment${uploadedCount > 1 ? "s" : ""} uploaded`);
    }
    if (failedCount > 0) {
      toast.error(`${failedCount} attachment${failedCount > 1 ? "s" : ""} failed to upload`);
    }
  };

  return async () => {
    dispatch({ type: "START_SUBMIT" });

    try {
      // Handle "Other" app - send null or empty appId
      const appIdToSend = state.appId === OTHER_APP_ID ? null : state.appId;

      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: appIdToSend,

          type: state.type,
          title: state.finalTitle,
          body: state.finalBody,
        }),
      });

      const data = await res.json();

      if (data.success) {
        const issueId = data.data.id;

        // Upload attachments if any
        if (state.pendingAttachments.length > 0) {
          toast.info("Uploading attachments...");
          await uploadAttachments(issueId);
        }

        dispatch({ type: "SUBMIT_SUCCESS" });
        toast.success("Feedback submitted successfully!");
        router.push(`/issues/${issueId}`);
        return true;
      } else {
        dispatch({ type: "SUBMIT_ERROR", payload: data.error || "Failed to submit" });
        toast.error(data.error || "Failed to submit feedback");
        return false;
      }
    } catch (error) {
      dispatch({ type: "SUBMIT_ERROR", payload: "Failed to connect to server" });
      toast.error("Failed to connect to server");
      return false;
    }
  };
}
