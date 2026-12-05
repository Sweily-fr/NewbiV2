"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Droplet } from "lucide-react";
import { Label } from "@/src/components/ui/label";
import { Switch } from "@/src/components/ui/switch";
import { cn } from "@/src/lib/utils";
import {
  PREVIEW_WATERMARK_TEXT,
  previewDimensions,
  previewWatermarkLayout,
} from "../utils/preview-watermark";

// Images que le navigateur sait afficher (HEIC, PSD… restent sans aperçu ici)
const BROWSER_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
];

export function isBrowserPreviewableImage(file) {
  return BROWSER_IMAGE_TYPES.includes(String(file?.type || "").toLowerCase());
}

/** Filigrane en surimpression, identique à celui posé par l'API. */
function WatermarkOverlay({ width, height }) {
  const { fontSize, positions, rotation } = previewWatermarkLayout(
    width,
    height,
  );
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
      data-testid="preview-watermark-overlay"
    >
      <g
        transform={`rotate(${rotation} ${width / 2} ${height / 2})`}
        fill="#ffffff"
        fillOpacity="0.45"
        stroke="#000000"
        strokeOpacity="0.35"
        strokeWidth="1"
        fontFamily="DejaVu Sans, Arial, sans-serif"
        fontWeight="bold"
        fontSize={fontSize}
      >
        {positions.map(({ x, y }) => (
          <text key={`${x}-${y}`} x={x} y={y}>
            {PREVIEW_WATERMARK_TEXT}
          </text>
        ))}
      </g>
    </svg>
  );
}

/** Image choisie, avec ou sans le filigrane que verra le client. */
function WatermarkPreviewImage({ file, withWatermark }) {
  const [url, setUrl] = useState(null);
  const [size, setSize] = useState(null);

  useEffect(() => {
    setSize(null);
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const dims = size ? previewDimensions(size.width, size.height) : null;

  return (
    <div className="flex h-44 items-center justify-center overflow-hidden rounded-md bg-muted">
      {url && (
        <div className="relative inline-block max-h-full max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={file.name}
            className="block max-h-44 max-w-full object-contain"
            onLoad={(e) =>
              setSize({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              })
            }
          />
          {withWatermark && dims && dims.width > 0 && (
            <WatermarkOverlay width={dims.width} height={dims.height} />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Option « Filigrane sur les aperçus » d'un transfert payant : activée par
 * défaut, le client voit des aperçus filigranés jusqu'au paiement puis
 * télécharge les originaux. L'expéditeur peut la couper (client de
 * confiance) et voir l'image avec ou sans filigrane.
 */
export function TransferPreviewWatermark({ enabled, onChange, files = [] }) {
  const images = useMemo(
    () =>
      files
        .map((entry) => entry?.file || entry)
        .filter(isBrowserPreviewableImage),
    [files],
  );
  const [index, setIndex] = useState(0);
  // Aperçu affiché : suit le réglage, l'expéditeur peut basculer
  const [showWatermark, setShowWatermark] = useState(enabled);

  useEffect(() => {
    setShowWatermark(enabled);
  }, [enabled]);

  useEffect(() => {
    if (index >= images.length) setIndex(0);
  }, [images.length, index]);

  const current = images[index] || null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <Label className="text-sm font-normal flex items-center gap-1.5">
            <Droplet className="size-3.5 text-muted-foreground" />
            Filigrane sur les aperçus
          </Label>
          <p className="text-xs text-muted-foreground">
            {enabled
              ? "Votre client voit les images avec un filigrane jusqu'au paiement, puis télécharge les originaux."
              : "Votre client voit les images sans filigrane avant de payer. À réserver à un client de confiance."}
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={onChange}
          aria-label="Filigrane sur les aperçus"
          className="data-[state=checked]:bg-[#5a50ff] scale-75 cursor-pointer"
        />
      </div>

      {current && (
        <div className="space-y-2 rounded-lg border p-2">
          <div className="flex items-center justify-between gap-2">
            <div
              role="radiogroup"
              aria-label="Aperçu de l'image"
              className="inline-flex rounded-md bg-muted p-0.5 text-xs"
            >
              {[
                { value: true, label: "Avec filigrane" },
                { value: false, label: "Sans filigrane" },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={showWatermark === option.value}
                  onClick={() => setShowWatermark(option.value)}
                  className={cn(
                    "rounded px-2 py-1 cursor-pointer transition-colors",
                    showWatermark === option.value
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {images.length > 1 && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <button
                  type="button"
                  aria-label="Image précédente"
                  onClick={() =>
                    setIndex((i) => (i - 1 + images.length) % images.length)
                  }
                  className="rounded p-0.5 hover:bg-muted cursor-pointer"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                <span className="tabular-nums">
                  {index + 1}/{images.length}
                </span>
                <button
                  type="button"
                  aria-label="Image suivante"
                  onClick={() => setIndex((i) => (i + 1) % images.length)}
                  className="rounded p-0.5 hover:bg-muted cursor-pointer"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            )}
          </div>
          <WatermarkPreviewImage file={current} withWatermark={showWatermark} />
          <p className="truncate text-[11px] text-muted-foreground">
            {current.name}
            {showWatermark !== enabled &&
              (enabled
                ? " · aperçu seulement, votre client verra le filigrane"
                : " · aperçu seulement, votre client ne verra pas de filigrane")}
          </p>
        </div>
      )}
    </div>
  );
}

export default TransferPreviewWatermark;
