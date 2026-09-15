"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function ZoomableScreenshot({ src, name }: { src: string; name: string }) {
  const [zoom, setZoom] = useState(1);
  return <div className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled={zoom <= 1} onClick={() => setZoom((value) => Math.max(1, value - 0.5))}>Zoom out</Button>
      <Button type="button" variant="outline" size="sm" disabled={zoom >= 4} onClick={() => setZoom((value) => Math.min(4, value + 0.5))}>Zoom in</Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setZoom(1)}>Fit image</Button>
      <span className="text-xs text-muted-foreground" aria-live="polite">{Math.round(zoom * 100)}%</span>
    </div>
    <div className="max-h-[65dvh] overflow-auto rounded-md bg-muted" tabIndex={0} aria-label="Screenshot preview; scroll to inspect when zoomed">
      <div style={{ width: `${zoom * 100}%` }}>
        {/* Use the existing local preview or authenticated proxy; no public URL. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={name} className={zoom === 1 ? "mx-auto max-h-[65dvh] w-full object-contain" : "h-auto w-full max-w-none"} />
      </div>
    </div>
  </div>;
}

export function ScreenshotPreview({ src, name }: { src: string; name: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-label={`Preview ${name}`} title="Click to enlarge screenshot" onClick={() => setOpen(true)} className="absolute inset-0 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={name} className="h-full w-full object-contain" />
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[95dvh] overflow-y-auto p-4 sm:max-w-5xl">
        <DialogTitle className="break-all pr-8 text-sm">{name}</DialogTitle>
        <DialogDescription>Zoom in to read details. Scroll the image when enlarged.</DialogDescription>
        {open && <ZoomableScreenshot key={src} src={src} name={name} />}
      </DialogContent>
    </Dialog>
  </>;
}
