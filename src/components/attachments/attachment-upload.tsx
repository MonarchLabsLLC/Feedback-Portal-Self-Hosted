"use client";

import { useState, useRef } from "react";
import { useOptionalFeatures } from "@/hooks/useOptionalFeatures";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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

interface CompressionStats {
  originalSize: number;
  compressedSize: number;
  savedPercent: number;
}

interface UploadedFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  preview?: string;
  uploading?: boolean;
  error?: string;
  compressionStats?: CompressionStats;
}

interface AttachmentUploadProps {
  issueId?: string; // If provided, uploads immediately; if not, stores for later
  onFilesChange?: (files: UploadedFile[]) => void;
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

export function AttachmentUpload({
  issueId,
  onFilesChange,
  maxFiles = 5,
  disabled = false,
  className,
}: AttachmentUploadProps) {
  const features = useOptionalFeatures();
  disabled = disabled || !features.storage;
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateFiles = (newFiles: UploadedFile[]) => {
    setFiles(newFiles);
    onFilesChange?.(newFiles);
  };

  const uploadFile = async (
    file: File,
    compressionStats?: CompressionStats
  ): Promise<UploadedFile | null> => {
    if (!issueId) {
      // No issueId, just store the file info for later
      return {
        id: `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        preview: file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : undefined,
        compressionStats,
      };
    }

    // Get presigned URL
    const presignedRes = await fetch("/api/attachments/presigned-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        issueId,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      }),
    });

    const presignedData = await presignedRes.json();
    if (!presignedData.success) {
      throw new Error(presignedData.error || "Failed to get upload URL");
    }

    // Upload to GCS
    const uploadRes = await fetch(presignedData.data.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });

    if (!uploadRes.ok) {
      throw new Error("Failed to upload file");
    }

    return {
      id: presignedData.data.attachmentId,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      preview: file.type.startsWith("image/")
        ? URL.createObjectURL(file)
        : undefined,
      compressionStats,
    };
  };

  const handleFiles = async (fileList: FileList) => {
    if (disabled) return;
    const newFiles = Array.from(fileList).filter((file) => {
      // Validate type
      if (!ALLOWED_TYPES.includes(file.type)) {
        console.warn(`File type ${file.type} not allowed`);
        return false;
      }
      // Validate size
      if (file.size > MAX_FILE_SIZE) {
        console.warn(`File ${file.name} too large`);
        return false;
      }
      return true;
    });

    // Limit total files
    const availableSlots = maxFiles - files.length;
    const filesToAdd = newFiles.slice(0, availableSlots);

    // Add placeholder entries for files being uploaded
    const placeholders: UploadedFile[] = filesToAdd.map((file) => ({
      id: `uploading-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      uploading: true,
    }));

    const currentFiles = [...files];
    updateFiles([...currentFiles, ...placeholders]);

    // Process and upload files (with compression)
    const results = await Promise.all(
      filesToAdd.map(async (file, idx) => {
        try {
          let fileToUpload = file;
          let compressionStats: CompressionStats | undefined;

          // Compress images before upload
          if (isCompressibleImage(file.type)) {
            const result = await compressImage(file, {
              maxWidth: 1920,
              targetSizeKB: 1500,
            });

            fileToUpload = result.file;

            if (result.wasCompressed) {
              compressionStats = {
                originalSize: result.originalSize,
                compressedSize: result.compressedSize,
                savedPercent: getCompressionPercent(
                  result.originalSize,
                  result.compressedSize
                ),
              };
            }
          }

          const uploaded = await uploadFile(fileToUpload, compressionStats);
          return { idx, uploaded, error: null };
        } catch (err) {
          return {
            idx,
            uploaded: null,
            error: err instanceof Error ? err.message : "Upload failed",
          };
        }
      })
    );

    // Update with results
    const updatedFiles = [...currentFiles];
    results.forEach(({ idx, uploaded, error }) => {
      if (uploaded) {
        updatedFiles.push(uploaded);
      } else {
        updatedFiles.push({
          ...placeholders[idx],
          uploading: false,
          error: error || "Upload failed",
        });
      }
    });

    updateFiles(updatedFiles.filter((f) => !f.error));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    handleFiles(e.dataTransfer.files);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleRemove = (id: string) => {
    updateFiles(files.filter((f) => f.id !== id));
  };

  const canAddMore = features.storage && files.length < maxFiles;

  return (
    <div className={cn("space-y-3", className)}>
      {!features.storage && <p className="text-sm text-muted-foreground">Attachments are unavailable until Google Cloud Storage is configured.</p>}
      {/* Drop Zone */}
      {canAddMore && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !disabled && fileInputRef.current?.click()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 transition-colors",
            isDragging
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-primary/50",
            disabled && "cursor-not-allowed opacity-50"
          )}
        >
          <Upload className="mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Drop files here or click to upload
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Images (JPG, PNG, GIF, WebP) and PDF. Max 10MB each.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_TYPES.join(",")}
            multiple
            onChange={(e) => e.target.files && handleFiles(e.target.files)}
            className="hidden"
            disabled={disabled}
          />
        </div>
      )}

      {/* File List */}
      {files.length > 0 && (
        <div className="grid gap-2">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-3 rounded-lg border bg-card p-2"
            >
              {/* Preview/Icon */}
              <div className="flex h-10 w-10 items-center justify-center rounded bg-muted relative overflow-hidden">
                {file.uploading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                ) : file.preview ? (
                  <Image
                    src={file.preview}
                    alt={file.fileName}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : file.mimeType === "application/pdf" ? (
                  <FileText className="h-5 w-5 text-red-500" />
                ) : (
                  <ImageIcon className="h-5 w-5 text-muted-foreground" />
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-medium">{file.fileName}</p>
                <p className="text-xs text-muted-foreground">
                  {file.compressionStats ? (
                    <span className="text-green-600 dark:text-green-500">
                      {formatBytes(file.compressionStats.originalSize)} →{" "}
                      {formatBytes(file.compressionStats.compressedSize)} (
                      {file.compressionStats.savedPercent}% smaller)
                    </span>
                  ) : (
                    formatBytes(file.sizeBytes)
                  )}
                  {file.error && (
                    <span className="ml-2 text-destructive">{file.error}</span>
                  )}
                </p>
              </div>

              {/* Remove */}
              {!file.uploading && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => handleRemove(file.id)}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
