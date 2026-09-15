"use client";

import { type ComponentProps } from "react";
import { Textarea } from "@/components/ui/textarea";
import { VoiceRecorder } from "@/components/voice/voice-recorder";
import { cn } from "@/lib/utils";

interface VoiceTextareaProps extends ComponentProps<typeof Textarea> {
  onVoiceTranscription: (text: string) => void;
  voiceDisabled?: boolean;
  maxVoiceDuration?: number;
}

export function VoiceTextarea({
  onVoiceTranscription,
  voiceDisabled,
  maxVoiceDuration = 60,
  className,
  ...textareaProps
}: VoiceTextareaProps) {
  return (
    <div className="relative">
      <Textarea
        {...textareaProps}
        className={cn("pr-10 pb-10", className)}
      />
      <div className="absolute bottom-2 right-2">
        <VoiceRecorder
          variant="minimal"
          onTranscription={onVoiceTranscription}
          disabled={voiceDisabled}
          maxDuration={maxVoiceDuration}
        />
      </div>
    </div>
  );
}
