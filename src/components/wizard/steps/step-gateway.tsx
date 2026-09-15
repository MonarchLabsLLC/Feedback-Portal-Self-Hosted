"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Bug, Lightbulb, Headset, ArrowRight, ExternalLink, AlertTriangle } from "lucide-react";
import { useWizard } from "../wizard-context";
import type { IssueType } from "@/types";
import { portalSupportUrl } from "@/lib/branding";

export function StepGateway() {
  const { dispatch } = useWizard();

  const chooseProductRequest = (type: IssueType) => {
    dispatch({ type: "SET_TYPE", payload: type });
    dispatch({ type: "NEXT_STEP" });
  };

  return (
    <div className="space-y-6">
      <div className="text-center space-y-3">
        <h2 className="text-xl font-semibold">What would you like to send to the Product Desk?</h2>
        <p className="text-sm text-muted-foreground max-w-lg mx-auto">
          Bugs and feature ideas belong here so the product team can investigate,
          prioritize, and share progress with everyone following the request.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
        {/* Bug report */}
        <button
          type="button"
          onClick={() => chooseProductRequest("bug")}
          className="group text-left"
        >
          <Card className="h-full border-2 border-amber-200/70 transition-all group-hover:-translate-y-0.5 group-hover:border-amber-400 group-hover:shadow-md dark:border-amber-900/60">
            <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700 group-hover:bg-amber-200 transition-colors dark:bg-amber-950/50 dark:text-amber-300">
                <Bug className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold">Submit a Bug</h3>
                <p className="text-xs text-muted-foreground">
                  Something exists, but it is broken or not working as expected.
                </p>
              </div>
              <span className="mt-2 inline-flex items-center gap-2 rounded-md bg-amber-600 px-3 py-2 text-sm font-medium text-white transition-colors group-hover:bg-amber-700">
                Report the bug
                <ArrowRight className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        </button>

        {/* Feature idea */}
        <button
          type="button"
          onClick={() => chooseProductRequest("feature")}
          className="group text-left"
        >
          <Card className="h-full border-2 border-violet-200/70 transition-all group-hover:-translate-y-0.5 group-hover:border-violet-400 group-hover:shadow-md dark:border-violet-900/60">
            <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-violet-100 text-violet-700 group-hover:bg-violet-200 transition-colors dark:bg-violet-950/50 dark:text-violet-300">
                <Lightbulb className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold">Submit a Feature Idea</h3>
                <p className="text-xs text-muted-foreground">
                  Suggest a new capability or an improvement to how a product works.
                </p>
              </div>
              <span className="mt-2 inline-flex items-center gap-2 rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white transition-colors group-hover:bg-violet-700">
                Share the idea
                <ArrowRight className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        </button>
      </div>

      <div className="grid gap-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => chooseProductRequest("critical")}
          className="flex items-start gap-3 rounded-lg p-3 text-left transition-colors hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <span>
            <span className="block text-sm font-semibold">Mission-critical outage?</span>
            <span className="block text-xs text-muted-foreground">Use the emergency path for a widespread outage or service that will not load.</span>
          </span>
        </button>
        {portalSupportUrl && <a
          href={portalSupportUrl}
          className="flex items-start gap-3 rounded-lg p-3 transition-colors hover:bg-blue-50 dark:hover:bg-blue-950/30"
        >
          <Headset className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
          <span>
            <span className="block text-sm font-semibold">Need private account support?</span>
            <span className="block text-xs text-muted-foreground">Billing, login, access, cancellations, and account-specific questions go to Support.</span>
          </span>
          <ExternalLink className="ml-auto mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        </a>}
      </div>
    </div>
  );
}
