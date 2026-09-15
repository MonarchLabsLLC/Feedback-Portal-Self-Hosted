"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Mic, MicOff, Loader2, Square } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useOptionalFeatures } from "@/hooks/useOptionalFeatures";

type RecordingState = "idle" | "requesting" | "recording" | "transcribing";

interface VoiceRecorderProps {
  /** Callback when transcription is complete */
  onTranscription: (text: string) => void;
  /** Callback on error */
  onError?: (error: string) => void;
  /** Disable the recorder */
  disabled?: boolean;
  /** Additional class names */
  className?: string;
  /** Max recording duration in seconds (default: 60) */
  maxDuration?: number;
  /** Button variant: default (small), minimal (icon-only), prominent (large, voice-first) */
  variant?: "default" | "minimal" | "prominent";
}

export function VoiceRecorder({
  onTranscription,
  onError,
  disabled = false,
  className,
  maxDuration = 60,
  variant = "default",
}: VoiceRecorderProps) {
  const features = useOptionalFeatures();
  const [state, setState] = useState<RecordingState>("idle");
  const [elapsedTime, setElapsedTime] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Check browser support
  const isSupported =
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined";

  // Cleanup function
  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setElapsedTime(0);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const startRecording = useCallback(async () => {
    if (!isSupported) {
      const message = "Voice recording is not supported in this browser";
      toast.error(message);
      onError?.(message);
      return;
    }

    setState("requesting");

    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Detect supported mime type
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        await transcribeAudio(blob, mimeType);
      };

      mediaRecorder.onerror = () => {
        const message = "Recording failed";
        toast.error(message);
        onError?.(message);
        cleanup();
        setState("idle");
      };

      // Start recording
      mediaRecorder.start();
      setState("recording");

      // Start timer
      timerRef.current = setInterval(() => {
        setElapsedTime((prev) => {
          const next = prev + 1;
          if (next >= maxDuration) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch (error) {
      cleanup();
      setState("idle");

      if (error instanceof DOMException && error.name === "NotAllowedError") {
        const message = "Microphone access denied. Please enable it in your browser settings.";
        toast.error(message);
        onError?.(message);
      } else {
        const message = "Failed to start recording";
        toast.error(message);
        onError?.(message);
      }
    }
  }, [isSupported, maxDuration, onError, cleanup]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
      setState("transcribing");
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const transcribeAudio = async (blob: Blob, mimeType: string) => {
    try {
      const formData = new FormData();
      const extension = mimeType.includes("webm") ? "webm" : "mp4";
      formData.append("audio", blob, `recording.${extension}`);

      const response = await fetch("/api/ai/transcribe", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || "Transcription failed");
      }

      const transcribedText = data.data.text.trim();

      if (transcribedText) {
        onTranscription(transcribedText);
        toast.success("Transcription complete");
      } else {
        toast.info("No speech detected");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Transcription failed";
      toast.error(message);
      onError?.(message);
    } finally {
      cleanup();
      setState("idle");
    }
  };

  const handleClick = () => {
    if (state === "idle") {
      startRecording();
    } else if (state === "recording") {
      stopRecording();
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Don't render if not supported
  if (!features.transcription) {
    return <span className={cn("text-xs text-muted-foreground", className)}>Voice input unavailable · type your feedback instead.</span>;
  }
  if (!isSupported) {
    return null;
  }

  const isDisabled = disabled || state === "requesting" || state === "transcribing";

  if (variant === "minimal") {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn("h-8 w-8", className)}
        onClick={handleClick}
        disabled={isDisabled}
        title={state === "recording" ? "Stop recording" : "Voice input"}
      >
        {state === "transcribing" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : state === "recording" ? (
          <Square className="h-4 w-4 text-red-500 fill-red-500" />
        ) : state === "requesting" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
      </Button>
    );
  }

  // Prominent variant: Large voice-first button
  if (variant === "prominent") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isDisabled}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-2xl p-8 w-full transition-all duration-200",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
          state === "idle" &&
            "border-2 border-primary/40 bg-white text-primary shadow-sm hover:border-primary hover:shadow-md hover:scale-[1.02] active:scale-[0.98]",
          state === "recording" &&
            "border-2 border-red-500 bg-red-50 text-red-600 shadow-md",
          state === "transcribing" &&
            "bg-muted text-muted-foreground cursor-wait",
          state === "requesting" &&
            "bg-muted text-muted-foreground cursor-wait",
          isDisabled && "opacity-50 cursor-not-allowed",
          className
        )}
      >
        {state === "idle" && (
          <>
            <Mic className="h-12 w-12" />
            <span className="text-lg font-semibold">Start Recording</span>
          </>
        )}
        {state === "recording" && (
          <>
            <div className="relative">
              <Square className="h-12 w-12 fill-current" />
              <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-red-500 animate-ping" />
            </div>
            <span className="text-lg font-semibold">Stop Recording</span>
            <span className="text-xl font-mono tabular-nums">{formatTime(elapsedTime)}</span>
          </>
        )}
        {state === "transcribing" && (
          <>
            <Loader2 className="h-12 w-12 animate-spin" />
            <span className="text-lg font-semibold">Transcribing...</span>
            <span className="text-sm">Converting speech to text</span>
          </>
        )}
        {state === "requesting" && (
          <>
            <Loader2 className="h-12 w-12 animate-spin" />
            <span className="text-lg font-semibold">Requesting access...</span>
            <span className="text-sm">Please allow microphone</span>
          </>
        )}
      </button>
    );
  }

  // Default variant
  return (
    <Button
      type="button"
      variant={state === "recording" ? "destructive" : "ghost"}
      size="sm"
      className={cn("h-auto py-1 text-xs gap-1.5", className)}
      onClick={handleClick}
      disabled={isDisabled}
    >
      {state === "transcribing" ? (
        <>
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Transcribing...</span>
        </>
      ) : state === "recording" ? (
        <>
          <div className="h-2 w-2 rounded-full bg-white animate-pulse" />
          <span>{formatTime(elapsedTime)}</span>
          <MicOff className="h-3 w-3 ml-1" />
        </>
      ) : state === "requesting" ? (
        <>
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Requesting...</span>
        </>
      ) : (
        <>
          <Mic className="h-3 w-3" />
          <span>Voice Input</span>
        </>
      )}
    </Button>
  );
}
