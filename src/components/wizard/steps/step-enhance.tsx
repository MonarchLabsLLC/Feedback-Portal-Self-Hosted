"use client";

import { useCallback, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Loader2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  FileText,
  Lightbulb,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useWizard } from "../wizard-context";
import { useOptionalFeatures } from "@/hooks/useOptionalFeatures";

interface StepEnhanceProps {
  appSlug?: string;
  onContinue: () => void;
  onBack: () => void;
}

export function StepEnhance({ appSlug, onContinue, onBack }: StepEnhanceProps) {
  const features = useOptionalFeatures();
  const { state, dispatch, canProceedFromStep3 } = useWizard();
  const hasTriedEnhance = useRef(false);

  const enhanceWithAI = useCallback(async () => {
    if (!features.text) { dispatch({ type: "ENHANCE_ERROR", payload: "Optional OpenRouter is not configured. Continue manually." }); return; }
    dispatch({ type: "START_ENHANCE" });

    try {
      // Append optional fields for bug/critical to give AI better context
      let bodyToSend = state.rawDescription;
      if (state.expectedBehavior.trim()) {
        bodyToSend += `\n\nExpected Behavior:\n${state.expectedBehavior}`;
      }
      if (state.verificationCriteria.trim()) {
        bodyToSend += `\n\nVerification Criteria:\n${state.verificationCriteria}`;
      }

      const res = await fetch("/api/ai/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: state.rawDescription.slice(0, 100), // Use first 100 chars as pseudo-title
          body: bodyToSend,
          type: state.type || undefined,
          appSlug: appSlug,
        }),
      });

      const data = await res.json();

      if (data.success) {
        dispatch({
          type: "ENHANCE_SUCCESS",
          payload: {
            title: data.data.title,
            body: data.data.body,
            suggestions: data.data.suggestions || [],
          },
        });
      } else {
        dispatch({
          type: "ENHANCE_ERROR",
          payload: data.error || "Failed to enhance with AI",
        });
      }
    } catch {
      dispatch({
        type: "ENHANCE_ERROR",
        payload: "Failed to connect to AI service",
      });
    }
  }, [features.text, dispatch, state.rawDescription, state.expectedBehavior, state.verificationCriteria, state.type, appSlug]);

  // The explicit retry button remains available after an unavailable provider.
  useEffect(() => {
    if (features.text && !hasTriedEnhance.current && !state.aiBody && !state.isEnhancing) {
      hasTriedEnhance.current = true;
      void enhanceWithAI();
    }
  }, [features.text, state.aiBody, state.isEnhancing, enhanceWithAI]);

  // Loading state
  if (state.isEnhancing) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-6">
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
            <Sparkles className="h-10 w-10 text-primary animate-pulse" />
          </div>
        </div>
        <div className="text-center space-y-2">
          <h3 className="text-lg font-semibold">Enhancing your feedback...</h3>
          <p className="text-sm text-muted-foreground">
            AI is improving clarity and structure
          </p>
        </div>
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // Error state with fallback
  if (state.enhanceError && !state.aiBody) {
    return (
      <div className="space-y-6">
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <p className="text-sm text-amber-700 dark:text-amber-300">
            AI enhancement unavailable: {state.enhanceError}
          </p>
          <p className="text-sm text-amber-600 dark:text-amber-400 mt-1">
            You can continue with your original description.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Your Description
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{state.rawDescription}</p>
          </CardContent>
        </Card>

        <div className="flex justify-between pt-4">
          <Button variant="outline" onClick={onBack} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <Button
            onClick={() => {
              dispatch({ type: "CHOOSE_VERSION", payload: "original" });
              onContinue();
            }}
            className="gap-2"
          >
            Continue with Original
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  // Comparison state
  return (
    <div className="space-y-6">
      {/* AI Generated Title */}
      <div className="space-y-2">
        <label className="text-sm font-medium flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          Generated Title
          <span className="text-xs text-muted-foreground font-normal">
            (you can edit this)
          </span>
        </label>
        <Input
          value={state.aiTitle}
          onChange={(e) =>
            dispatch({ type: "SET_AI_TITLE", payload: e.target.value })
          }
          placeholder="Issue title..."
          className="text-lg font-medium"
        />
      </div>

      {/* Side by side comparison */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Original Version */}
        <Card
          className={cn(
            "cursor-pointer transition-all duration-200",
            state.useEnhanced === false
              ? "ring-2 ring-primary shadow-lg"
              : "hover:shadow-md"
          )}
          onClick={() => dispatch({ type: "CHOOSE_VERSION", payload: "original" })}
        >
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Your Version
              </span>
              {state.useEnhanced === false && (
                <span className="flex items-center gap-1 text-xs text-primary">
                  <Check className="h-3 w-3" />
                  Selected
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap line-clamp-[12]">
              {state.rawDescription}
            </p>
          </CardContent>
        </Card>

        {/* Enhanced Version */}
        <Card
          className={cn(
            "cursor-pointer transition-all duration-200 border-primary/30",
            state.useEnhanced === true
              ? "ring-2 ring-primary shadow-lg"
              : "hover:shadow-md"
          )}
          onClick={() => dispatch({ type: "CHOOSE_VERSION", payload: "enhanced" })}
        >
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Enhanced Version
              </span>
              {state.useEnhanced === true && (
                <span className="flex items-center gap-1 text-xs text-primary">
                  <Check className="h-3 w-3" />
                  Selected
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <label htmlFor="enhanced-feedback" className="text-xs text-muted-foreground">
              Edit this wording before continuing. Your original stays unchanged.
            </label>
            <Textarea
              id="enhanced-feedback"
              value={state.aiBody}
              onChange={(event) => dispatch({ type: "SET_AI_BODY", payload: event.target.value })}
              className="min-h-64 text-sm"
            />
            <Button type="button" variant="outline" size="sm" onClick={(event) => {
              event.stopPropagation();
              if (window.confirm("Generate a new version from your original description? This will replace the enhanced title and text, including your edits. Cancel keeps your current wording.")) {
                void enhanceWithAI();
              }
            }}>Regenerate enhanced version</Button>
            {state.enhanceError && <p role="alert" className="text-sm text-destructive">Could not regenerate. Your current wording is preserved. Try again or continue with it.</p>}
          </CardContent>
        </Card>
      </div>

      {/* Selection prompt */}
      {state.useEnhanced === null && (
        <p className="text-center text-sm text-muted-foreground">
          Click on a version to select it
        </p>
      )}

      {/* AI Suggestions */}
      {state.aiSuggestions.length > 0 && (
        <Card className="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-blue-700 dark:text-blue-300">
              <Lightbulb className="h-4 w-4" />
              Suggestions to improve your feedback
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm text-blue-600 dark:text-blue-400 space-y-1">
              {state.aiSuggestions.map((suggestion, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-blue-400">•</span>
                  {suggestion}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Navigation */}
      <div className="flex justify-between pt-4">
        <Button variant="outline" onClick={onBack} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button
          onClick={onContinue}
          disabled={!canProceedFromStep3}
          size="lg"
          className="gap-2"
        >
          Continue
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
