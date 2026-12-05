/**
 * Filigrane des aperçus d'un transfert payant, tel que l'API le pose
 * (newbi-api, src/utils/previewWatermark.js) : texte répété en diagonale
 * sur toute l'image réduite à 1920 px au plus. Reproduit ici pour montrer à
 * l'expéditeur ce que verra son client avant de payer.
 */

export const PREVIEW_WATERMARK_TEXT = "APERÇU - NEWBI";
const PREVIEW_MAX_SIZE = 1920;

/** Dimensions de l'aperçu servi par l'API (1920 px au plus, sans agrandir). */
export function previewDimensions(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (w <= 0 || h <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, PREVIEW_MAX_SIZE / w, PREVIEW_MAX_SIZE / h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/**
 * Taille de police et positions des textes du filigrane pour une image de
 * `width` × `height` (dimensions de l'aperçu), avant la rotation de -30°
 * autour du centre.
 */
export function previewWatermarkLayout(width, height) {
  const fontSize = Math.max(18, Math.round(Math.min(width, height) / 14));
  const stepX = fontSize * 10;
  const stepY = fontSize * 4;
  const positions = [];
  if (width > 0 && height > 0) {
    for (let y = -height; y < height * 2; y += stepY) {
      for (let x = -width; x < width * 2; x += stepX) {
        positions.push({ x, y });
      }
    }
  }
  return { fontSize, positions, rotation: -30 };
}
