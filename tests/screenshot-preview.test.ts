import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
test("pending and review screenshots use an accessible preview, separate from removal", () => {
  const upload = read("components/attachments/inline-image-upload.tsx");
  assert.match(upload, /<ScreenshotPreview/);
  assert.match(upload, /aria-label=\{`Remove/);
  assert.match(read("components/wizard/steps/step-review.tsx"), /<ScreenshotPreview/);
  const preview = read("components/attachments/screenshot-preview.tsx");
  assert.match(preview, /type="button" aria-label=\{`Preview/);
  assert.match(preview, /<Dialog open=\{open\} onOpenChange=\{setOpen\}/);
  assert.match(preview, /Math.min\(4, value \+ 0.5\)/);
  assert.match(preview, /Math.max\(1, value - 0.5\)/);
  assert.match(preview, /max-h-\[65dvh\] overflow-auto/);
  assert.doesNotMatch(preview, /fetch\(|onRemove|createObjectURL/);
});
test("submitted screenshots retain the authenticated proxy and share zoom controls", () => {
  const gallery = read("components/attachments/attachment-gallery.tsx");
  assert.match(gallery, /\/api\/attachments\/\$\{attachment.id\}\/image/);
  assert.match(gallery, /<ZoomableScreenshot key=\{selectedAttachment.id\}/);
  assert.match(gallery, /flex flex-wrap justify-end/);
});
