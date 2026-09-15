"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWizard, type WizardStep } from "./wizard-context";

const steps: { step: WizardStep; label: string }[] = [
  { step: 1, label: "Describe" },
  { step: 2, label: "Duplicates" },
  { step: 3, label: "Enhance" },
  { step: 4, label: "Submit" },
];

export function WizardProgress() {
  const { state } = useWizard();
  const currentStep = state.currentStep;

  // Hide progress bar on the gateway step (step 0)
  if (currentStep === 0) return null;

  return (
    <nav aria-label="Progress" className="mb-8">
      {/* Desktop: Horizontal steps */}
      <ol className="hidden sm:flex items-center justify-center gap-2">
        {steps.map(({ step, label }, index) => {
          const isComplete = currentStep > step;
          const isCurrent = currentStep === step;
          const isUpcoming = currentStep < step;

          return (
            <li key={step} className="flex items-center">
              {/* Step indicator */}
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all duration-200",
                    isComplete &&
                      "border-primary bg-primary text-primary-foreground",
                    isCurrent &&
                      "border-primary bg-primary/10 text-primary ring-4 ring-primary/20",
                    isUpcoming &&
                      "border-muted-foreground/30 bg-background text-muted-foreground"
                  )}
                >
                  {isComplete ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <span className="text-sm font-semibold">{step}</span>
                  )}
                </div>
                <span
                  className={cn(
                    "text-sm font-medium transition-colors duration-200",
                    isComplete && "text-primary",
                    isCurrent && "text-foreground",
                    isUpcoming && "text-muted-foreground"
                  )}
                >
                  {label}
                </span>
              </div>

              {/* Connector line */}
              {index < steps.length - 1 && (
                <div
                  className={cn(
                    "mx-4 h-0.5 w-12 transition-colors duration-200",
                    currentStep > step + 1
                      ? "bg-primary"
                      : currentStep === step + 1
                      ? "bg-gradient-to-r from-primary to-muted-foreground/30"
                      : "bg-muted-foreground/30"
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>

      {/* Mobile: Compact progress */}
      <div className="sm:hidden">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-foreground">
            Step {currentStep} of {steps.length}
          </span>
          <span className="text-sm text-muted-foreground">
            {steps.find((s) => s.step === currentStep)?.label}
          </span>
        </div>
        <div className="flex gap-1">
          {steps.map(({ step }) => (
            <div
              key={step}
              className={cn(
                "h-2 flex-1 rounded-full transition-colors duration-200",
                currentStep > step && "bg-primary",
                currentStep === step && "bg-primary/60",
                currentStep < step && "bg-muted"
              )}
            />
          ))}
        </div>
      </div>
    </nav>
  );
}
