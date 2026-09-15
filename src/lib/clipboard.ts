/**
 * Clipboard utilities for copying text and images
 */

/**
 * Copy text to clipboard
 * @returns true if successful, false otherwise
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    console.error("Failed to copy text to clipboard:", error);

    // Fallback for older browsers
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-9999px";
      textArea.style.top = "-9999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const success = document.execCommand("copy");
      document.body.removeChild(textArea);
      return success;
    } catch (fallbackError) {
      console.error("Fallback copy failed:", fallbackError);
      return false;
    }
  }
}

/**
 * Copy an image to clipboard from a URL
 * Uses the ClipboardItem API for binary image data
 * @returns true if successful, false otherwise
 */
export async function copyImageToClipboard(imageUrl: string): Promise<boolean> {
  try {
    // Check if ClipboardItem API is supported
    if (!canCopyImages()) {
      console.warn("ClipboardItem API not supported");
      return false;
    }

    // Fetch the image as a blob
    const response = await fetch(imageUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status}`);
    }

    const blob = await response.blob();

    // Ensure we have a supported image type
    let imageBlob = blob;
    if (!blob.type.startsWith("image/")) {
      throw new Error("URL does not point to an image");
    }

    // Convert to PNG if needed (Safari requires PNG for clipboard)
    if (blob.type !== "image/png") {
      imageBlob = await convertToPng(blob);
    }

    // Write to clipboard
    await navigator.clipboard.write([
      new ClipboardItem({
        [imageBlob.type]: imageBlob,
      }),
    ]);

    return true;
  } catch (error) {
    console.error("Failed to copy image to clipboard:", error);
    return false;
  }
}

/**
 * Check if the browser supports copying images to clipboard
 */
export function canCopyImages(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard !== "undefined" &&
    typeof ClipboardItem !== "undefined"
  );
}

/**
 * Convert a blob to PNG format using Canvas
 * Required for Safari clipboard compatibility
 */
async function convertToPng(blob: Blob): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);

    img.onload = () => {
      URL.revokeObjectURL(url);

      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Failed to get canvas context"));
        return;
      }

      ctx.drawImage(img, 0, 0);

      canvas.toBlob(
        (pngBlob) => {
          if (pngBlob) {
            resolve(pngBlob);
          } else {
            reject(new Error("Failed to convert to PNG"));
          }
        },
        "image/png"
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };

    img.src = url;
  });
}

/**
 * Copy multiple items (for future use)
 */
export async function copyToClipboard(
  items: { text?: string; imageUrl?: string }
): Promise<boolean> {
  try {
    if (items.text && items.imageUrl) {
      // Copy both text and image (browser support varies)
      const imageResponse = await fetch(items.imageUrl);
      const imageBlob = await imageResponse.blob();

      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([items.text], { type: "text/plain" }),
          [imageBlob.type]: imageBlob,
        }),
      ]);
      return true;
    } else if (items.text) {
      return copyTextToClipboard(items.text);
    } else if (items.imageUrl) {
      return copyImageToClipboard(items.imageUrl);
    }
    return false;
  } catch (error) {
    console.error("Failed to copy to clipboard:", error);
    return false;
  }
}
