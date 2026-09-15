"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { copyTextToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";

interface CopyButtonProps {
  /** Text to copy to clipboard */
  text: string;
  /** Label for accessibility and tooltip */
  label?: string;
  /** Toast message on success */
  successMessage?: string;
  /** Button variant */
  variant?: "icon" | "button" | "ghost";
  /** Button size */
  size?: "sm" | "default" | "lg" | "icon";
  /** Additional class names */
  className?: string;
  /** Callback after successful copy */
  onCopied?: () => void;
}

export function CopyButton({
  text,
  label = "Copy",
  successMessage = "Copied to clipboard",
  variant = "icon",
  size = "sm",
  className,
  onCopied,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();

    const success = await copyTextToClipboard(text);

    if (success) {
      setCopied(true);
      toast.success(successMessage);
      onCopied?.();

      // Reset icon after 2 seconds
      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } else {
      toast.error("Failed to copy");
    }
  };

  if (variant === "icon") {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn("h-8 w-8", className)}
        onClick={handleCopy}
        title={label}
        aria-label={label}
      >
        {copied ? (
          <Check className="h-4 w-4 text-green-500" />
        ) : (
          <Copy className="h-4 w-4" />
        )}
      </Button>
    );
  }

  if (variant === "ghost") {
    return (
      <Button
        type="button"
        variant="ghost"
        size={size}
        className={cn("gap-2", className)}
        onClick={handleCopy}
        title={label}
      >
        {copied ? (
          <Check className="h-4 w-4 text-green-500" />
        ) : (
          <Copy className="h-4 w-4" />
        )}
        {label}
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      className={cn("gap-2", className)}
      onClick={handleCopy}
    >
      {copied ? (
        <Check className="h-4 w-4 text-green-500" />
      ) : (
        <Copy className="h-4 w-4" />
      )}
      {label}
    </Button>
  );
}

/**
 * Smaller copy icon button for inline use
 */
export function CopyIconButton({
  text,
  label = "Copy",
  successMessage = "Copied",
  className,
  onCopied,
}: Omit<CopyButtonProps, "variant" | "size">) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();

    const success = await copyTextToClipboard(text);

    if (success) {
      setCopied(true);
      toast.success(successMessage);
      onCopied?.();

      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } else {
      toast.error("Failed to copy");
    }
  };

  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors",
        className
      )}
      onClick={handleCopy}
      title={label}
      aria-label={label}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-500" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </button>
  );
}
