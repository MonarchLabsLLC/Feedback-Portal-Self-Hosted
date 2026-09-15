"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { WizardProvider, useWizard, type SimilarIssueMatch, type WizardStep } from "./wizard-context";
import { WizardProgress } from "./wizard-progress";
import { StepGateway } from "./steps/step-gateway";
import { StepDescribe } from "./steps/step-describe";
import { StepEnhance } from "./steps/step-enhance";
import { StepDuplicates } from "./steps/step-duplicates";
import { StepReview, useCreateIssue } from "./steps/step-review";
import { DuplicateConfirmModal } from "@/components/issues/duplicate-confirm-modal";
import type { IssueType } from "@/types";

interface App {
  id: string;
  slug: string;
  displayName: string;
}

interface IssueWizardProps {
  apps: App[];
  defaultAppSlug?: string;
  defaultType?: IssueType;

}

function WizardContent({ apps, defaultAppSlug }: IssueWizardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state, dispatch } = useWizard();
  const createIssue = useCreateIssue();
  const [showSecondPassModal, setShowSecondPassModal] = useState(false);
  const [secondPassMatches, setSecondPassMatches] = useState<SimilarIssueMatch[]>([]);

  // Sync step with URL query param
  useEffect(() => {
    const stepParam = searchParams.get("step");
    if (stepParam) {
      const step = parseInt(stepParam, 10) as WizardStep;
      if ([0, 1, 2, 3, 4].includes(step) && step !== state.currentStep) {
        dispatch({ type: "SET_STEP", payload: step });
      }
    }
  }, [searchParams]);

  // Update URL when step changes
  const updateUrl = (step: WizardStep) => {
    const url = new URL(window.location.href);
    url.searchParams.set("step", step.toString());
    router.replace(url.pathname + url.search, { scroll: false });
  };

  // Set default app if provided
  useEffect(() => {
    if (defaultAppSlug && !state.appId) {
      const app = apps.find((a) => a.slug === defaultAppSlug);
      if (app) {
        dispatch({ type: "SET_APP", payload: app.id });
      }
    }
  }, [defaultAppSlug, apps]);

  const goToStep = (step: WizardStep) => {
    dispatch({ type: "SET_STEP", payload: step });
    updateUrl(step);
  };

  const handleStep1Continue = () => goToStep(2);
  const handleStep2Continue = () => goToStep(3);
  const handleStep3Continue = () => goToStep(4);

  const handleBack = (toStep: WizardStep) => () => goToStep(toStep);

  const handleShowSecondPassModal = (matches: SimilarIssueMatch[]) => {
    setSecondPassMatches(matches);
    setShowSecondPassModal(true);
  };

  const handleCreateAnyway = async () => {
    setShowSecondPassModal(false);
    await createIssue();
  };

  // Get the app slug for the selected app (for AI enhancement)
  const selectedApp = apps.find((a) => a.id === state.appId);

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Progress Indicator */}
      <WizardProgress />

      {/* Step Content */}
      <Card className="mt-6">
        <CardContent className="pt-6">
          {state.currentStep === 0 && <StepGateway />}
          {state.currentStep === 1 && (
            <StepDescribe apps={apps} onContinue={handleStep1Continue} />
          )}
          {state.currentStep === 2 && (
            <StepDuplicates
              onContinue={handleStep2Continue}
              onBack={handleBack(1)}
            />
          )}
          {state.currentStep === 3 && (
            <StepEnhance
              appSlug={selectedApp?.slug}
              onContinue={handleStep3Continue}
              onBack={handleBack(2)}
            />
          )}
          {state.currentStep === 4 && (
            <StepReview
              apps={apps}

              onBack={handleBack(3)}
              onShowSecondPassModal={handleShowSecondPassModal}
            />
          )}
        </CardContent>
      </Card>

      {/* Second Pass Duplicate Modal */}
      <DuplicateConfirmModal
        open={showSecondPassModal}
        onOpenChange={setShowSecondPassModal}
        matches={secondPassMatches}
        onCreateAnyway={handleCreateAnyway}
        isSubmitting={state.isSubmitting}
      />
    </div>
  );
}

export function IssueWizard({ apps, defaultAppSlug, defaultType }: IssueWizardProps) {
  return (
    <WizardProvider initialType={defaultType}>
      <WizardContent apps={apps} defaultAppSlug={defaultAppSlug} defaultType={defaultType} />
    </WizardProvider>
  );
}
