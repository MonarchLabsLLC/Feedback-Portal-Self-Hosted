"use client";

import { useState, useEffect, useRef, useCallback } from "react";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface UseAutoSaveOptions<T> {
  /** The data to save */
  data: T;
  /** Callback to perform the save */
  onSave: (data: T) => Promise<void>;
  /** Debounce delay in milliseconds (default: 1500) */
  debounceMs?: number;
  /** Whether auto-save is enabled (default: true) */
  enabled?: boolean;
  /** How long to show "saved" status before returning to idle (default: 2000) */
  savedDurationMs?: number;
  /** Callback when save succeeds */
  onSuccess?: () => void;
  /** Callback when save fails */
  onError?: (error: Error) => void;
}

export interface UseAutoSaveReturn {
  /** Current save status */
  status: SaveStatus;
  /** Error message if status is 'error' */
  error: string | null;
  /** Manually trigger a save */
  save: () => Promise<void>;
  /** Reset status to idle */
  reset: () => void;
  /** Whether there are unsaved changes */
  isDirty: boolean;
}

/**
 * Hook for auto-saving data with debouncing
 * - Automatically saves after data changes (with debounce)
 * - Tracks save status (idle, saving, saved, error)
 * - Does NOT close modals or navigate away on save
 */
export function useAutoSave<T>({
  data,
  onSave,
  debounceMs = 1500,
  enabled = true,
  savedDurationMs = 2000,
  onSuccess,
  onError,
}: UseAutoSaveOptions<T>): UseAutoSaveReturn {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  // Refs to track latest values without triggering effects
  const dataRef = useRef(data);
  const initialDataRef = useRef(data);
  const onSaveRef = useRef(onSave);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const savedTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  // Update refs
  useEffect(() => {
    dataRef.current = data;
    onSaveRef.current = onSave;
  }, [data, onSave]);

  // Track if data has changed from initial
  useEffect(() => {
    const hasChanges = JSON.stringify(data) !== JSON.stringify(initialDataRef.current);
    setIsDirty(hasChanges);
  }, [data]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  // Perform the actual save
  const performSave = useCallback(async () => {
    if (!isMountedRef.current) return;

    setStatus("saving");
    setError(null);

    try {
      await onSaveRef.current(dataRef.current);

      if (!isMountedRef.current) return;

      setStatus("saved");
      setIsDirty(false);
      initialDataRef.current = dataRef.current;
      onSuccess?.();

      // Reset to idle after showing "saved" message
      savedTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setStatus("idle");
        }
      }, savedDurationMs);
    } catch (err) {
      if (!isMountedRef.current) return;

      const errorMessage = err instanceof Error ? err.message : "Save failed";
      setStatus("error");
      setError(errorMessage);
      onError?.(err instanceof Error ? err : new Error(errorMessage));
    }
  }, [savedDurationMs, onSuccess, onError]);

  // Manual save function
  const save = useCallback(async () => {
    // Clear any pending debounced save
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    await performSave();
  }, [performSave]);

  // Reset status to idle
  const reset = useCallback(() => {
    setStatus("idle");
    setError(null);
  }, []);

  // Auto-save effect with debouncing
  useEffect(() => {
    if (!enabled || !isDirty) {
      return;
    }

    // Clear existing timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Set new debounce timer
    debounceTimerRef.current = setTimeout(() => {
      performSave();
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [data, enabled, isDirty, debounceMs, performSave]);

  return {
    status,
    error,
    save,
    reset,
    isDirty,
  };
}

/**
 * Simplified hook for tracking manual save status only (no auto-save)
 */
export function useSaveStatus() {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const setSaving = useCallback(() => {
    setStatus("saving");
    setError(null);
  }, []);

  const setSaved = useCallback((durationMs: number = 2000) => {
    setStatus("saved");
    timerRef.current = setTimeout(() => {
      setStatus("idle");
    }, durationMs);
  }, []);

  const setFailed = useCallback((errorMessage: string) => {
    setStatus("error");
    setError(errorMessage);
  }, []);

  const reset = useCallback(() => {
    setStatus("idle");
    setError(null);
  }, []);

  return {
    status,
    error,
    setSaving,
    setSaved,
    setFailed,
    reset,
  };
}
