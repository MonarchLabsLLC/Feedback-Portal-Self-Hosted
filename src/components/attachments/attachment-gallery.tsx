"use client";

import { useState } from "react";
import { ZoomableScreenshot } from "./screenshot-preview";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { copyImageToClipboard, canCopyImages } from "@/lib/clipboard";

export interface Attachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt?: string;
}

interface AttachmentGalleryProps {
  attachments: Attachment[];
  className?: string;
}

export function AttachmentGallery({
  attachments,
  className,
}: AttachmentGalleryProps) {
  const [selectedAttachment, setSelectedAttachment] = useState<Attachment | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copying, setCopying] = useState(false);

  if (attachments.length === 0) {
    return null;
  }

  const imageAttachments = attachments.filter((a) =>
    a.mimeType.startsWith("image/")
  );
  const otherAttachments = attachments.filter(
    (a) => !a.mimeType.startsWith("image/")
  );

  const handleViewAttachment = (attachment: Attachment) => {
    setSelectedAttachment(attachment);
    // Use the proxy URL directly — no need to fetch a signed URL
    setDownloadUrl(`/api/attachments/${attachment.id}/image`);
    setLoading(false);
  };

  const handleDownload = () => {
    if (downloadUrl && selectedAttachment) {
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = selectedAttachment.fileName;
      link.click();
    }
  };

  const handleCopyImage = async () => {
    if (!downloadUrl || !selectedAttachment?.mimeType.startsWith("image/")) {
      return;
    }

    setCopying(true);
    try {
      const success = await copyImageToClipboard(downloadUrl);
      if (success) {
        toast.success("Image copied to clipboard");
      } else {
        toast.error("Failed to copy image");
      }
    } catch (err) {
      toast.error("Failed to copy image");
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className={cn("space-y-3", className)}>
      <h4 className="text-sm font-medium">
        Attachments ({attachments.length})
      </h4>

      {/* Image Grid */}
      {imageAttachments.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {imageAttachments.map((attachment) => (
            <AttachmentThumbnail
              key={attachment.id}
              attachment={attachment}
              onClick={() => handleViewAttachment(attachment)}
            />
          ))}
        </div>
      )}

      {/* Other Files List */}
      {otherAttachments.length > 0 && (
        <div className="space-y-2">
          {otherAttachments.map((attachment) => (
            <div
              key={attachment.id}
              className="flex items-center gap-3 rounded-lg border bg-card p-2 cursor-pointer hover:bg-muted/50 transition-colors"
              onClick={() => handleViewAttachment(attachment)}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded bg-muted">
                <FileText className="h-5 w-5 text-red-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-medium">
                  {attachment.fileName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {(attachment.sizeBytes / 1024).toFixed(1)} KB
                </p>
              </div>
              <Download className="h-4 w-4 text-muted-foreground" />
            </div>
          ))}
        </div>
      )}

      {/* Lightbox Dialog */}
      <Dialog
        open={!!selectedAttachment}
        onOpenChange={() => setSelectedAttachment(null)}
      >
        <DialogContent className="max-h-[95dvh] overflow-y-auto sm:max-w-5xl">
          <DialogTitle className="sr-only">
            {selectedAttachment?.fileName || "Attachment"}
          </DialogTitle>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : downloadUrl && selectedAttachment ? (
            <div className="space-y-4">
              {/* Preview */}
              <div className="relative rounded-lg overflow-hidden bg-muted">
                {selectedAttachment.mimeType.startsWith("image/") ? (
                  <ZoomableScreenshot key={selectedAttachment.id} src={downloadUrl} name={selectedAttachment.fileName} />
                ) : (
                  <div className="flex flex-col items-center justify-center py-12">
                    <FileText className="h-16 w-16 text-red-500 mb-4" />
                    <p className="text-lg font-medium">
                      {selectedAttachment.fileName}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {(selectedAttachment.sizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap justify-end gap-2">
                {selectedAttachment.mimeType.startsWith("image/") && canCopyImages() && (
                  <Button
                    variant="outline"
                    onClick={handleCopyImage}
                    disabled={copying}
                  >
                    {copying ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Copy className="mr-2 h-4 w-4" />
                    )}
                    Copy Image
                  </Button>
                )}
                <Button variant="outline" onClick={handleDownload}>
                  <Download className="mr-2 h-4 w-4" />
                  Download
                </Button>
                <Button
                  variant="outline"
                  onClick={() => window.open(downloadUrl, "_blank")}
                >
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Open in New Tab
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              Failed to load attachment
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AttachmentThumbnail({
  attachment,
  onClick,
}: {
  attachment: Attachment;
  onClick: () => void;
}) {
  // Use the proxy URL directly — no async fetch needed
  const thumbnailUrl = `/api/attachments/${attachment.id}/image`;
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!thumbnailUrl) return;

    setCopying(true);
    try {
      const success = await copyImageToClipboard(thumbnailUrl);
      if (success) {
        setCopied(true);
        toast.success("Image copied");
        setTimeout(() => setCopied(false), 2000);
      } else {
        toast.error("Failed to copy");
      }
    } catch {
      toast.error("Failed to copy");
    } finally {
      setCopying(false);
    }
  };

  return (
    <div
      className="group relative aspect-square cursor-pointer overflow-hidden rounded-lg border bg-muted"
      onClick={onClick}
    >
      {!imgLoaded && !imgError && (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}
      {imgError ? (
        <div className="flex h-full items-center justify-center">
          <ImageIcon className="h-8 w-8 text-muted-foreground" />
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbnailUrl}
          alt={attachment.fileName}
          className={cn(
            "h-full w-full object-cover transition-transform group-hover:scale-105",
            !imgLoaded && "hidden"
          )}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgError(true)}
        />
      )}

      {/* Overlay */}
      <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/30">
        {/* Copy button on hover */}
        {thumbnailUrl && canCopyImages() && (
          <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              variant="secondary"
              size="icon"
              className="h-7 w-7"
              onClick={handleCopy}
              disabled={copying}
            >
              {copying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : copied ? (
                <Check className="h-3.5 w-3.5 text-green-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        )}

        {/* Filename on hover */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
          <p className="truncate text-xs text-white">{attachment.fileName}</p>
        </div>
      </div>
    </div>
  );
}
