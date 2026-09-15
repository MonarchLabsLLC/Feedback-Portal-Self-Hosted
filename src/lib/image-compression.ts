/**
 * Client-side image compression using Canvas API
 * Compresses images before upload to reduce storage and bandwidth
 */

export interface CompressionResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  wasCompressed: boolean;
}

export interface CompressionOptions {
  /** Maximum width in pixels (default: 1920) */
  maxWidth?: number;
  /** Maximum height in pixels (default: 1920) */
  maxHeight?: number;
  /** Target file size in KB (default: 1500 = 1.5MB) */
  targetSizeKB?: number;
  /** Minimum quality before giving up (default: 0.5) */
  minQuality?: number;
  /** Starting quality (default: 0.9) */
  initialQuality?: number;
}

const DEFAULT_OPTIONS: Required<CompressionOptions> = {
  maxWidth: 1920,
  maxHeight: 1920,
  targetSizeKB: 1500,
  minQuality: 0.5,
  initialQuality: 0.9,
};

/**
 * Check if a file is a compressible image type
 */
export function isCompressibleImage(mimeType: string): boolean {
  return ["image/jpeg", "image/png", "image/webp"].includes(mimeType);
}

/**
 * Compress an image file using Canvas API
 * - Resizes to max dimensions while maintaining aspect ratio
 * - Iteratively reduces quality until target size is reached
 * - Returns original file if compression would increase size
 */
export async function compressImage(
  file: File,
  options?: CompressionOptions
): Promise<CompressionResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const originalSize = file.size;

  // Skip non-compressible files (PDFs, GIFs)
  if (!isCompressibleImage(file.type)) {
    return {
      file,
      originalSize,
      compressedSize: originalSize,
      wasCompressed: false,
    };
  }

  // Skip if already under target size
  if (file.size <= opts.targetSizeKB * 1024) {
    return {
      file,
      originalSize,
      compressedSize: originalSize,
      wasCompressed: false,
    };
  }

  try {
    const compressedFile = await compressWithCanvas(file, opts);

    // Only use compressed version if it's actually smaller
    if (compressedFile.size < originalSize) {
      return {
        file: compressedFile,
        originalSize,
        compressedSize: compressedFile.size,
        wasCompressed: true,
      };
    }

    return {
      file,
      originalSize,
      compressedSize: originalSize,
      wasCompressed: false,
    };
  } catch (error) {
    console.error("Image compression failed:", error);
    // Return original on error
    return {
      file,
      originalSize,
      compressedSize: originalSize,
      wasCompressed: false,
    };
  }
}

/**
 * Internal function to perform canvas-based compression
 */
async function compressWithCanvas(
  file: File,
  opts: Required<CompressionOptions>
): Promise<File> {
  // Load image
  const img = await loadImage(file);

  // Calculate new dimensions
  let { width, height } = img;

  if (width > opts.maxWidth) {
    height = (opts.maxWidth / width) * height;
    width = opts.maxWidth;
  }

  if (height > opts.maxHeight) {
    width = (opts.maxHeight / height) * width;
    height = opts.maxHeight;
  }

  // Round dimensions
  width = Math.round(width);
  height = Math.round(height);

  // Create canvas and draw
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  // Use better quality scaling
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);

  // Iteratively reduce quality until target size is reached
  const targetBytes = opts.targetSizeKB * 1024;
  let quality = opts.initialQuality;
  let blob: Blob | null = null;

  // Always output as JPEG for better compression (except for PNGs with transparency)
  const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";

  while (quality >= opts.minQuality) {
    blob = await canvasToBlob(canvas, outputType, quality);

    if (blob.size <= targetBytes) {
      break;
    }

    quality -= 0.1;
  }

  if (!blob) {
    throw new Error("Failed to create blob");
  }

  // Create new File from blob
  const extension = outputType === "image/png" ? ".png" : ".jpg";
  const baseName = file.name.replace(/\.[^.]+$/, "");

  return new File([blob], `${baseName}${extension}`, {
    type: outputType,
    lastModified: Date.now(),
  });
}

/**
 * Load an image from a File object
 */
function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };

    img.src = url;
  });
}

/**
 * Convert canvas to blob with specified quality
 */
function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Failed to convert canvas to blob"));
        }
      },
      type,
      quality
    );
  });
}

/**
 * Format bytes to human-readable string
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Calculate compression percentage
 */
export function getCompressionPercent(
  originalSize: number,
  compressedSize: number
): number {
  if (originalSize === 0) return 0;
  return Math.round((1 - compressedSize / originalSize) * 100);
}
