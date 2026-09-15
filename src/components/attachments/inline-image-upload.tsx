"use client";

import { useState, useRef } from "react";
import { useOptionalFeatures } from "@/hooks/useOptionalFeatures";
import { ScreenshotPreview } from "./screenshot-preview";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Upload,
  X,
  Image as ImageIcon,
  FileText,
  Loader2,
} from "lucide-react";
import {
  compressImage,
  isCompressibleImage,
  formatBytes,
  getCompressionPercent,
} from "@/lib/image-compression";
import { type PendingAttachment } from "@/components/wizard/wizard-context";

interface InlineImageUploadProps {
  attachments: PendingAttachment[];
  onAddAttachment: (attachment: PendingAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  maxFiles?: number;
  disabled?: boolean;
  className?: string;
}

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export function InlineImageUpload({
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  maxFiles = 5,
  disabled = false,
  className,
}: InlineImageUploadProps) {
  const features = useOptionalFeatures();
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList) => {
    if (!features.storage || disabled) return;
    const newFiles = Array.from(fileList).filter((file) => {
      // Validate type
      if (!ALLOWED_TYPES.includes(file.type)) {
        toast.error(`File type ${file.type} not allowed`);
        return false;
      }
      // Validate size
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`File ${file.name} is too large (max 10MB)`);
        return false;
      }
      return true;
    });

    // Check total count
    const availableSlots = maxFiles - attachments.length;
    if (newFiles.length > availableSlots) {
      toast.error(`You can only add ${availableSlots} more file(s)`);
    }
    const filesToAdd = newFiles.slice(0, availableSlots);

    if (filesToAdd.length === 0) return;

    setIsProcessing(true);

    // Process each file
    for (const file of filesToAdd) {
      try {
        const fileToStore = file;
        let compressedBlob: Blob | undefined;
        let displaySize = file.size;

        // Compress images
        if (isCompressibleImage(file.type)) {
          const result = await compressImage(file, {
            maxWidth: 1920,
            targetSizeKB: 1500,
          });

          if (result.wasCompressed) {
            compressedBlob = result.file;
            displaySize = result.compressedSize;

            const savedPercent = getCompressionPercent(
              result.originalSize,
              result.compressedSize
            );
            toast.success(
              `${file.name} compressed: ${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (${savedPercent}% smaller)`
            );
          }
        }

        // Create preview URL
        const preview = file.type.startsWith("image/")
          ? URL.createObjectURL(compressedBlob || file)
          : "";

        // Create pending attachment
        const attachment: PendingAttachment = {
          id: `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file: fileToStore,
          compressed: compressedBlob,
          preview,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: displaySize,
        };

        onAddAttachment(attachment);
      } catch (err) {
        console.error("Failed to process file:", err);
        toast.error(`Failed to process ${file.name}`);
      }
    }

    setIsProcessing(false);

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || isProcessing) return;
    handleFiles(e.dataTransfer.files);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled && !isProcessing) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const canAddMore = features.storage && attachments.length < maxFiles && !isProcessing;

  return (
    <div className={cn("space-y-3", className)}>
      {!features.storage && <p className="text-sm text-muted-foreground">Attachments are unavailable until Google Cloud Storage is configured.</p>}
      {/* Drop Zone - only show if can add more */}
      {canAddMore && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !disabled && !isProcessing && fileInputRef.current?.click()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 transition-colors",
            isDragging
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-primary/50",
            (disabled || isProcessing) && "cursor-not-allowed opacity-50"
          )}
        >
          {isProcessing ? (
            <>
              <Loader2 className="mb-2 h-6 w-6 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Processing...</p>
            </>
          ) : (
            <>
              <Upload className="mb-2 h-6 w-6 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Drop images here or click to upload
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                JPG, PNG, GIF, WebP, PDF • Max 10MB • Up to {maxFiles} files
              </p>
            </>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_TYPES.join(",")}
            multiple
            onChange={(e) => e.target.files && handleFiles(e.target.files)}
            className="hidden"
            disabled={disabled || isProcessing}
          />
        </div>
      )}

      {/* Thumbnail Grid */}
      {attachments.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="relative group aspect-square rounded-lg overflow-hidden bg-muted border"
            >
              {attachment.preview ? (
                <ScreenshotPreview
                  src={attachment.preview}
                  name={attachment.fileName}
                />
              ) : attachment.mimeType === "application/pdf" ? (
                <div className="flex h-full w-full items-center justify-center">
                  <FileText className="h-8 w-8 text-red-500" />
                </div>
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <ImageIcon className="h-8 w-8 text-muted-foreground" />
                </div>
              )}

              {/* Overlay with filename and remove button */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/50 flex items-center justify-between gap-1 p-1">
                <Button
                  variant="destructive"
                  size="icon"
                  className="pointer-events-auto h-7 w-7 shrink-0"
                  aria-label={`Remove ${attachment.fileName}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveAttachment(attachment.id);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
                <p className="text-white text-[10px] truncate w-full text-center mt-1 px-1">
                  {attachment.fileName}
                </p>
              </div>

              {/* Uploading indicator */}
              {attachment.uploading && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                </div>
              )}

              {/* Error indicator */}
              {attachment.error && (
                <div className="absolute inset-0 bg-red-500/50 flex items-center justify-center p-1">
                  <p className="text-white text-xs text-center">{attachment.error}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* File count indicator */}
      {attachments.length > 0 && (
        <p className="text-xs text-muted-foreground text-center">
          {attachments.length} of {maxFiles} files added
        </p>
      )}
    </div>
  );
}
