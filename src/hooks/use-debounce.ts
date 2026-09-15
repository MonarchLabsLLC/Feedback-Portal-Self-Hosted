"use client";

import { useState, useEffect, useRef, useCallback } from "react";

/**
 * Debounce a value - returns the value after it hasn't changed for `delay` ms
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}

/**
 * Debounce a callback function - the callback will only be called after
 * `delay` ms have passed since the last invocation
 */
export function useDebouncedCallback<T extends (...args: unknown[]) => unknown>(
  callback: T,
  delay: number
): T {
  const callbackRef = useRef(callback);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Update callback ref on each render
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const debouncedCallback = useCallback(
    (...args: Parameters<T>) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(() => {
        callbackRef.current(...args);
      }, delay);
    },
    [delay]
  ) as T;

  return debouncedCallback;
}

/**
 * Debounce a callback with immediate option - can fire immediately on first call
 * then debounce subsequent calls
 */
export function useDebouncedCallbackWithImmediate<
  T extends (...args: unknown[]) => unknown
>(
  callback: T,
  delay: number,
  immediate: boolean = false
): T {
  const callbackRef = useRef(callback);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasCalledRef = useRef(false);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const debouncedCallback = useCallback(
    (...args: Parameters<T>) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      if (immediate && !hasCalledRef.current) {
        hasCalledRef.current = true;
        callbackRef.current(...args);

        timeoutRef.current = setTimeout(() => {
          hasCalledRef.current = false;
        }, delay);
      } else {
        timeoutRef.current = setTimeout(() => {
          hasCalledRef.current = false;
          callbackRef.current(...args);
        }, delay);
      }
    },
    [delay, immediate]
  ) as T;

  return debouncedCallback;
}
