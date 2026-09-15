"use client";

import { createContext, useContext, useReducer, ReactNode } from "react";
import type { IssueType } from "@/types";

// Types
export type WizardStep = 0 | 1 | 2 | 3 | 4;

export interface SimilarIssueMatch {
  id: string;
  title: string;
  type: IssueType;
  status: string;
  votesCount: number;
  similarity: number;
  app: { slug: string; displayName: string };
}

export interface PendingAttachment {
  id: string;           // Temporary client ID
  file: File;           // Original file
  compressed?: Blob;    // Compressed version (for images)
  preview: string;      // Object URL for display
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploading?: boolean;  // True while uploading after issue creation
  error?: string;       // Error message if upload failed
}

export interface WizardState {
  // Navigation
  currentStep: WizardStep;

  // Step 1: Describe
  appId: string;
  type: IssueType | "";
  rawDescription: string;
  expectedBehavior: string;       // Optional - bug/critical only
  verificationCriteria: string;   // Optional - bug/critical only
  pendingAttachments: PendingAttachment[];

  // Step 2: AI Enhancement
  aiTitle: string;
  aiBody: string;
  aiSuggestions: string[];
  useEnhanced: boolean | null; // null = not chosen yet
  isEnhancing: boolean;
  enhanceError: string | null;

  // Step 3: Duplicate Detection
  similarIssues: SimilarIssueMatch[];
  isSearchingDuplicates: boolean;
  bypassedDuplicateCheck: boolean;
  duplicateSearchComplete: boolean;

  // Step 4: Final Review
  finalTitle: string;
  finalBody: string;
  isSubmitting: boolean;
  submitError: string | null;

  // Second pass check
  showSecondPassModal: boolean;
  secondPassMatches: SimilarIssueMatch[];
}

// Actions
export type WizardAction =
  | { type: "SET_STEP"; payload: WizardStep }
  | { type: "NEXT_STEP" }
  | { type: "PREV_STEP" }
  // Step 1 actions
  | { type: "SET_APP"; payload: string }
  | { type: "SET_TYPE"; payload: IssueType | "" }
  | { type: "SET_DESCRIPTION"; payload: string }
  | { type: "SET_EXPECTED_BEHAVIOR"; payload: string }
  | { type: "SET_VERIFICATION_CRITERIA"; payload: string }
  | { type: "ADD_ATTACHMENT"; payload: PendingAttachment }
  | { type: "REMOVE_ATTACHMENT"; payload: string }
  | { type: "SET_ATTACHMENT_UPLOADING"; payload: { id: string; uploading: boolean } }
  | { type: "SET_ATTACHMENT_ERROR"; payload: { id: string; error: string } }
  // Step 2 actions
  | { type: "START_ENHANCE" }
  | { type: "ENHANCE_SUCCESS"; payload: { title: string; body: string; suggestions: string[] } }
  | { type: "ENHANCE_ERROR"; payload: string }
  | { type: "CHOOSE_VERSION"; payload: "enhanced" | "original" }
  | { type: "SET_AI_TITLE"; payload: string }
  | { type: "SET_AI_BODY"; payload: string }
  // Step 3 actions
  | { type: "START_DUPLICATE_SEARCH" }
  | { type: "DUPLICATE_SEARCH_COMPLETE"; payload: SimilarIssueMatch[] }
  | { type: "BYPASS_DUPLICATE" }
  // Step 4 actions
  | { type: "SET_FINAL_TITLE"; payload: string }
  | { type: "START_SUBMIT" }
  | { type: "SUBMIT_SUCCESS" }
  | { type: "SUBMIT_ERROR"; payload: string }
  // Second pass
  | { type: "SHOW_SECOND_PASS_MODAL"; payload: SimilarIssueMatch[] }
  | { type: "HIDE_SECOND_PASS_MODAL" }
  // Reset
  | { type: "RESET" };

// Initial state
export const initialState: WizardState = {
  currentStep: 0,
  appId: "",
  type: "",
  rawDescription: "",
  expectedBehavior: "",
  verificationCriteria: "",
  pendingAttachments: [],
  aiTitle: "",
  aiBody: "",
  aiSuggestions: [],
  useEnhanced: null,
  isEnhancing: false,
  enhanceError: null,
  similarIssues: [],
  isSearchingDuplicates: false,
  bypassedDuplicateCheck: false,
  duplicateSearchComplete: false,
  finalTitle: "",
  finalBody: "",
  isSubmitting: false,
  submitError: null,
  showSecondPassModal: false,
  secondPassMatches: [],
};

// Reducer
export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "SET_STEP":
      return { ...state, currentStep: action.payload };

    case "NEXT_STEP":
      return {
        ...state,
        currentStep: Math.min(state.currentStep + 1, 4) as WizardStep,
      };

    case "PREV_STEP":
      return {
        ...state,
        currentStep: Math.max(state.currentStep - 1, 0) as WizardStep,
      };

    // Step 1
    case "SET_APP":
      return { ...state, appId: action.payload };

    case "SET_TYPE":
      return {
        ...state,
        type: action.payload,
        ...(action.payload === "feature" && {
          expectedBehavior: "",
          verificationCriteria: "",
        }),
      };

    case "SET_DESCRIPTION":
      return { ...state, rawDescription: action.payload };

    case "SET_EXPECTED_BEHAVIOR":
      return { ...state, expectedBehavior: action.payload };

    case "SET_VERIFICATION_CRITERIA":
      return { ...state, verificationCriteria: action.payload };

    case "ADD_ATTACHMENT":
      return {
        ...state,
        pendingAttachments: [...state.pendingAttachments, action.payload],
      };

    case "REMOVE_ATTACHMENT":
      // Revoke the object URL to free memory
      const attachmentToRemove = state.pendingAttachments.find(a => a.id === action.payload);
      if (attachmentToRemove?.preview) {
        URL.revokeObjectURL(attachmentToRemove.preview);
      }
      return {
        ...state,
        pendingAttachments: state.pendingAttachments.filter(a => a.id !== action.payload),
      };

    case "SET_ATTACHMENT_UPLOADING":
      return {
        ...state,
        pendingAttachments: state.pendingAttachments.map(a =>
          a.id === action.payload.id ? { ...a, uploading: action.payload.uploading } : a
        ),
      };

    case "SET_ATTACHMENT_ERROR":
      return {
        ...state,
        pendingAttachments: state.pendingAttachments.map(a =>
          a.id === action.payload.id ? { ...a, error: action.payload.error, uploading: false } : a
        ),
      };

    // Step 2
    case "START_ENHANCE":
      return { ...state, isEnhancing: true, enhanceError: null };

    case "ENHANCE_SUCCESS":
      return {
        ...state,
        isEnhancing: false,
        aiTitle: action.payload.title,
        aiBody: action.payload.body,
        aiSuggestions: action.payload.suggestions,
        enhanceError: null,
        ...(state.useEnhanced && { finalTitle: action.payload.title, finalBody: action.payload.body }),
      };

    case "ENHANCE_ERROR":
      return { ...state, isEnhancing: false, enhanceError: action.payload };

    case "CHOOSE_VERSION":
      const useEnhanced = action.payload === "enhanced";
      return {
        ...state,
        useEnhanced,
        finalTitle: useEnhanced ? state.aiTitle : "",
        finalBody: useEnhanced ? state.aiBody : state.rawDescription,
      };

    case "SET_AI_TITLE":
      return { ...state, aiTitle: action.payload, ...(state.useEnhanced && { finalTitle: action.payload }) };

    case "SET_AI_BODY":
      return { ...state, aiBody: action.payload, useEnhanced: true, finalTitle: state.aiTitle, finalBody: action.payload };

    // Step 3
    case "START_DUPLICATE_SEARCH":
      return { ...state, isSearchingDuplicates: true, duplicateSearchComplete: false };

    case "DUPLICATE_SEARCH_COMPLETE":
      return {
        ...state,
        isSearchingDuplicates: false,
        similarIssues: action.payload,
        duplicateSearchComplete: true,
      };

    case "BYPASS_DUPLICATE":
      return { ...state, bypassedDuplicateCheck: true };

    // Step 4
    case "SET_FINAL_TITLE":
      return { ...state, finalTitle: action.payload };

    case "START_SUBMIT":
      return { ...state, isSubmitting: true, submitError: null };

    case "SUBMIT_SUCCESS":
      return { ...state, isSubmitting: false };

    case "SUBMIT_ERROR":
      return { ...state, isSubmitting: false, submitError: action.payload };

    // Second pass
    case "SHOW_SECOND_PASS_MODAL":
      return { ...state, showSecondPassModal: true, secondPassMatches: action.payload };

    case "HIDE_SECOND_PASS_MODAL":
      return { ...state, showSecondPassModal: false };

    // Reset
    case "RESET":
      return initialState;

    default:
      return state;
  }
}

// Context
interface WizardContextValue {
  state: WizardState;
  dispatch: React.Dispatch<WizardAction>;
  // Computed helpers
  canProceedFromStep1: boolean;
  canProceedFromStep2: boolean;
  canProceedFromStep3: boolean;
  canSubmit: boolean;
}

const WizardContext = createContext<WizardContextValue | null>(null);

// Provider
export function WizardProvider({
  children,
  initialType,
}: {
  children: ReactNode;
  initialType?: IssueType;
}) {
  const [state, dispatch] = useReducer(wizardReducer, {
    ...initialState,
    currentStep: initialType ? 1 : 0,
    type: initialType || "",
  });

  // Computed values
  const canProceedFromStep1 =
    state.appId !== "" &&
    state.type !== "" &&
    state.rawDescription.length >= 20;

  const canProceedFromStep2 = state.duplicateSearchComplete;

  const canProceedFromStep3 = state.useEnhanced !== null &&
    (state.useEnhanced ? state.aiBody : state.rawDescription).trim().length >= 20;

  const canSubmit =
    state.finalTitle.length >= 5 &&
    state.finalBody.length >= 20 &&
    !state.isSubmitting;

  return (
    <WizardContext.Provider
      value={{
        state,
        dispatch,
        canProceedFromStep1,
        canProceedFromStep2,
        canProceedFromStep3,
        canSubmit,
      }}
    >
      {children}
    </WizardContext.Provider>
  );
}

// Hook
export function useWizard() {
  const context = useContext(WizardContext);
  if (!context) {
    throw new Error("useWizard must be used within a WizardProvider");
  }
  return context;
}
