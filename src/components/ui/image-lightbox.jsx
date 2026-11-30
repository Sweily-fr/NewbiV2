"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ExternalLink,
  LoaderCircle,
} from "lucide-react";
import { cn } from "@/src/lib/utils";

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const STEP = 0.5;

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

/**
 * Visionneuse d'image plein écran avec zoom.
 * - Image ajustée à l'écran (quasi plein viewport)
 * - Zoom : boutons +/-, molette, double-clic
 * - Déplacement par glisser quand l'image est zoomée
 */
export function ImageLightbox({ open, onOpenChange, src, alt, trigger }) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [loaded, setLoaded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef(null);
  const containerRef = useRef(null);

  const reset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  useEffect(() => {
    setLoaded(false);
  }, [src]);

  const zoomTo = useCallback((next) => {
    const s = clamp(next, MIN_SCALE, MAX_SCALE);
    setScale(s);
    if (s === 1) setOffset({ x: 0, y: 0 });
  }, []);

  // Molette : listener non passif pour pouvoir empêcher le scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!open || !el) return;
    const onWheel = (e) => {
      e.preventDefault();
      setScale((prev) => {
        const s = clamp(
          prev * (e.deltaY < 0 ? 1.15 : 1 / 1.15),
          MIN_SCALE,
          MAX_SCALE,
        );
        if (s === 1) setOffset({ x: 0, y: 0 });
        return s;
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [open, loaded]);

  const onPointerDown = (e) => {
    if (scale <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    setDragging(true);
  };

  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const d = dragRef.current;
    setOffset({
      x: d.origX + (e.clientX - d.startX) / scale,
      y: d.origY + (e.clientY - d.startY) / scale,
    });
  };

  const onPointerUp = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const onDoubleClick = () => {
    if (scale > 1) reset();
    else zoomTo(2.5);
  };

  const btn =
    "h-9 w-9 flex items-center justify-center rounded-md text-white/80 hover:text-white hover:bg-white/15 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger && (
        <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      )}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[200] bg-black/85 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-[200] flex items-center justify-center outline-none"
          onClick={(e) => e.stopPropagation()}
          aria-describedby={undefined}
        >
          <DialogPrimitive.Title className="sr-only">
            {alt || "Aperçu de l'image"}
          </DialogPrimitive.Title>

          {/* Zone image : clic sur le fond = fermer */}
          <div
            ref={containerRef}
            className="absolute inset-0 flex items-center justify-center overflow-hidden p-4 sm:p-12"
            onClick={(e) => {
              if (e.target === e.currentTarget) onOpenChange?.(false);
            }}
          >
            {!loaded && (
              <LoaderCircle className="absolute h-10 w-10 animate-spin text-white/70" />
            )}
            <img
              src={src}
              alt={alt || ""}
              draggable={false}
              onLoad={() => setLoaded(true)}
              onDoubleClick={onDoubleClick}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{
                transform: `scale(${scale}) translate(${offset.x}px, ${offset.y}px)`,
                transition: dragging ? "none" : "transform 150ms ease-out",
                touchAction: scale > 1 ? "none" : "auto",
              }}
              className={cn(
                "max-w-full max-h-full object-contain select-none rounded-md shadow-2xl",
                scale > 1
                  ? "cursor-grab active:cursor-grabbing"
                  : "cursor-zoom-in",
                loaded ? "opacity-100" : "opacity-0",
              )}
            />
          </div>

          {/* Barre d'outils */}
          <div className="absolute top-3 right-3 flex items-center gap-1 rounded-lg bg-black/60 backdrop-blur-sm p-1">
            <button
              type="button"
              className={btn}
              onClick={() => zoomTo(scale - STEP)}
              disabled={scale <= MIN_SCALE}
              title="Dézoomer"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-[3.25rem] text-center text-xs font-medium text-white/80 tabular-nums">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              className={btn}
              onClick={() => zoomTo(scale + STEP)}
              disabled={scale >= MAX_SCALE}
              title="Zoomer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={btn}
              onClick={reset}
              disabled={scale === 1}
              title="Réinitialiser"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            {src && (
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className={btn}
                title="Ouvrir dans un nouvel onglet"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
            <div className="mx-0.5 h-5 w-px bg-white/20" />
            <DialogPrimitive.Close className={btn} title="Fermer">
              <X className="h-4 w-4" />
              <span className="sr-only">Fermer</span>
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
