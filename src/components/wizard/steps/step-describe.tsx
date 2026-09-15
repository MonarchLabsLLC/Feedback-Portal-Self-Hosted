"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { AlertTriangle, Bug, Lightbulb, ArrowRight, ChevronDown, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { VoiceTextarea } from "@/components/voice/voice-textarea";
import { InlineImageUpload } from "@/components/attachments/inline-image-upload";
import { useWizard, type PendingAttachment } from "../wizard-context";
import { AppPickerGrid } from "@/components/app-picker";
import { APP_ICON_MAP } from "@/components/app-picker";
import type { IssueType } from "@/types";

interface App {
  id: string;
  slug: string;
  displayName: string;
}

const typeOptions = [
  {
    value: "feature" as const,
    label: "Feature Request",
    icon: Lightbulb,
    color: "text-violet-500",
    selectedBg: "bg-gradient-to-br from-violet-500 to-purple-600",
    hoverBg: "hover:bg-violet-50 dark:hover:bg-violet-950/30",
    ringColor: "ring-violet-500/30",
    iconBg: "bg-violet-100 dark:bg-violet-900/50",
  },
  {
    value: "bug" as const,
    label: "Bug Report",
    icon: Bug,
    color: "text-amber-500",
    selectedBg: "bg-gradient-to-br from-amber-500 to-orange-500",
    hoverBg: "hover:bg-amber-50 dark:hover:bg-amber-950/30",
    ringColor: "ring-amber-500/30",
    iconBg: "bg-amber-100 dark:bg-amber-900/50",
  },
  {
    value: "critical" as const,
    label: "Mission Critical",
    icon: AlertTriangle,
    color: "text-red-500",
    selectedBg: "bg-gradient-to-br from-red-500 to-red-600",
    hoverBg: "hover:bg-red-50 dark:hover:bg-red-950/30",
    ringColor: "ring-red-500/30",
    iconBg: "bg-red-100 dark:bg-red-900/50",
  },
];

interface StepDescribeProps {
  apps: App[];
  onContinue: () => void;
}

export function StepDescribe({ apps, onContinue }: StepDescribeProps) {
  const { state, dispatch, canProceedFromStep1 } = useWizard();
  const [charCount, setCharCount] = useState(state.rawDescription.length);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showCriticalConfirm, setShowCriticalConfirm] = useState(state.type === "critical");

  const selectedApp = apps.find((a) => a.id === state.appId);
  const SelectedIcon = selectedApp
    ? APP_ICON_MAP[selectedApp.slug] || Layers
    : null;

  const handleDescriptionChange = (value: string) => {
    dispatch({ type: "SET_DESCRIPTION", payload: value });
    setCharCount(value.length);
  };

  const handleVoiceTranscription = (text: string) => {
    const newDescription = state.rawDescription
      ? `${state.rawDescription}\n\n${text}`
      : text;
    handleDescriptionChange(newDescription);
  };

  const handleAddAttachment = (attachment: PendingAttachment) => {
    dispatch({ type: "ADD_ATTACHMENT", payload: attachment });
  };

  const handleRemoveAttachment = (id: string) => {
    dispatch({ type: "REMOVE_ATTACHMENT", payload: id });
  };

  return (
    <div className="space-y-6">
      {/* App Selection */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Which app is this about? <span className="text-red-500">*</span></label>
        <button
          onClick={() => setPickerOpen(true)}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-sm text-left transition-all sm:w-[360px]",
            "hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
            state.appId
              ? "border-primary/50 bg-primary/5 text-foreground shadow-sm"
              : "border-primary bg-primary/5 text-muted-foreground animate-pulse"
          )}
        >
          {SelectedIcon ? (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <SelectedIcon className="h-5 w-5" />
            </div>
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Layers className="h-5 w-5" />
            </div>
          )}
          <span className="flex-1 truncate font-medium">
            {selectedApp?.displayName || "Select an app..."}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-primary" />
        </button>

        <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
          <DialogContent
            showCloseButton={false}
            className="w-[80vw] max-w-6xl sm:max-w-6xl h-[85vh] p-0 gap-0 overflow-hidden flex flex-col"
          >
            <DialogTitle className="sr-only">Choose an App</DialogTitle>
            <AppPickerGrid
              apps={apps}
              selectedAppId={state.appId}
              onSelect={(id) => dispatch({ type: "SET_APP", payload: id })}
              onClose={() => setPickerOpen(false)}
            />
          </DialogContent>
        </Dialog>
      </div>

      {/* Gate remaining fields behind app selection */}
      {!state.appId ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-muted-foreground">Select an app to continue</p>
          <ChevronDown className="h-5 w-5 text-primary animate-bounce" />
        </div>
      ) : (
        <>
          {/* Type Selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium">What type of feedback is this?</label>
            <div className="grid grid-cols-3 gap-3">
              {typeOptions.map((option) => {
                const isSelected = state.type === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      if (option.value === "critical") {
                        setShowCriticalConfirm(true);
                      } else {
                        dispatch({ type: "SET_TYPE", payload: option.value as IssueType });
                      }
                    }}
                    className={cn(
                      "group relative flex flex-col items-center gap-2 rounded-xl border-2 p-4 transition-all duration-200",
                      "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                      isSelected
                        ? `${option.selectedBg} border-transparent text-white shadow-lg scale-[1.02] ring-4 ${option.ringColor}`
                        : `border-border/50 bg-card ${option.hoverBg} hover:border-border hover:shadow-md hover:scale-[1.01] active:scale-[0.98]`
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200",
                        isSelected ? "bg-white/20 shadow-inner" : option.iconBg
                      )}
                    >
                      <option.icon
                        className={cn(
                          "h-5 w-5 transition-transform duration-200",
                          isSelected
                            ? "text-white scale-110"
                            : `${option.color} group-hover:scale-110`
                        )}
                      />
                    </div>
                    <span
                      className={cn(
                        "text-xs font-semibold tracking-tight transition-colors duration-200",
                        isSelected ? "text-white" : "text-foreground"
                      )}
                    >
                      {option.label}
                    </span>
                    {isSelected && (
                      <div className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-md">
                        <svg
                          className={cn("h-3 w-3", option.color)}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={3}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description Textarea */}
          <div className="space-y-2">
            <VoiceTextarea
              placeholder="Describe your issue, bug, or feature request in detail. What happened? What did you expect? Include any steps to reproduce..."
              value={state.rawDescription}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              rows={10}
              className="resize-y min-h-[180px]"
              onVoiceTranscription={handleVoiceTranscription}
              maxVoiceDuration={120}
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                {charCount < 20 ? (
                  <span className="text-amber-500">
                    {20 - charCount} more characters needed
                  </span>
                ) : (
                  <span className="text-green-500">
                    Description looks good
                  </span>
                )}
              </span>
              <span>{charCount} / 10,000</span>
            </div>
          </div>

          {/* Optional fields for bug/critical */}
          {(state.type === "critical" || state.type === "bug") && (
            <div className="space-y-4 rounded-xl border border-border/50 bg-muted/30 p-4">
              <p className="text-sm text-muted-foreground">
                To help us create a better ticket, these are <span className="font-medium">optional</span>:
              </p>
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  What would you expect when working correctly?
                </label>
                <VoiceTextarea
                  placeholder="Describe what the correct behavior should look like..."
                  value={state.expectedBehavior}
                  onChange={(e) => dispatch({ type: "SET_EXPECTED_BEHAVIOR", payload: e.target.value })}
                  rows={3}
                  className="resize-y min-h-[80px]"
                  onVoiceTranscription={(text) => {
                    const newVal = state.expectedBehavior ? `${state.expectedBehavior}\n\n${text}` : text;
                    dispatch({ type: "SET_EXPECTED_BEHAVIOR", payload: newVal });
                  }}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  How should we verify the fix works?
                </label>
                <VoiceTextarea
                  placeholder="What would confirm this is resolved for you..."
                  value={state.verificationCriteria}
                  onChange={(e) => dispatch({ type: "SET_VERIFICATION_CRITERIA", payload: e.target.value })}
                  rows={3}
                  className="resize-y min-h-[80px]"
                  onVoiceTranscription={(text) => {
                    const newVal = state.verificationCriteria ? `${state.verificationCriteria}\n\n${text}` : text;
                    dispatch({ type: "SET_VERIFICATION_CRITERIA", payload: newVal });
                  }}
                />
              </div>
            </div>
          )}

          {/* Image Upload */}
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Add screenshots or images <span className="text-muted-foreground font-normal">(optional)</span>
            </label>
            <InlineImageUpload
              attachments={state.pendingAttachments}
              onAddAttachment={handleAddAttachment}
              onRemoveAttachment={handleRemoveAttachment}
              maxFiles={5}
            />
          </div>

          {/* Continue Button */}
          <div className="flex justify-end pt-4">
            <Button
              onClick={onContinue}
              disabled={!canProceedFromStep1}
              size="lg"
              className="gap-2"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}

      {/* Mission Critical Confirmation Dialog */}
      <AlertDialog open={showCriticalConfirm} onOpenChange={setShowCriticalConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure this is Mission Critical?</AlertDialogTitle>
            <AlertDialogDescription>
              Mission Critical is reserved for true emergency situations: server is
              down, site won&apos;t load, widespread outage affecting all users. This is
              the equivalent of pulling a fire alarm — it triggers immediate urgent
              alerts to the System Administrator and technical team.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                dispatch({ type: "SET_TYPE", payload: "bug" });
              }}
            >
              No, I want to report a bug
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                dispatch({ type: "SET_TYPE", payload: "critical" });
              }}
            >
              Sound the Fire Alarm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
