/**
 * Conversion d'une tâche de gestion de projet en post réseaux sociaux :
 * texte, date et pièces jointes repris dans la fenêtre de programmation.
 */
import {
  ACCEPTED_IMAGE_TYPES,
  MIN_SCHEDULE_DELAY_MS,
  isoToParisParts,
  isVideoFile,
} from "@/src/utils/social-post-rules";

/** Texte visible d'une description riche (un paragraphe par ligne). */
export function richTextToPlainText(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h[1-6]|blockquote|div)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Texte du post : titre de la tâche, puis sa description. */
export function taskToPostContent(task) {
  const title = String(task?.title || "").trim();
  const description = richTextToPlainText(task?.description);
  if (!description || description === title) return title;
  if (!title) return description;
  return `${title}\n\n${description}`;
}

/**
 * Date de publication proposée : l'échéance de la tâche si elle laisse le
 * délai minimum (plus une minute de marge), sinon null (date par défaut).
 */
export function taskDueDateToScheduleParts(dueDate, now = new Date()) {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return null;
  if (due.getTime() - now.getTime() < MIN_SCHEDULE_DELAY_MS + 60 * 1000) {
    return null;
  }
  const parts = isoToParisParts(due.toISOString());
  return parts?.date && parts?.time ? parts : null;
}

/** Pièce jointe reprise dans le post : photo acceptée ou vidéo. */
export function isPostableAttachment(attachment) {
  if (!attachment?.url) return false;
  const type = String(attachment.contentType || "").toLowerCase();
  if (ACCEPTED_IMAGE_TYPES.includes(type)) return true;
  return isVideoFile({ type, name: attachment.fileName });
}

/** Pièces jointes de la tâche à reprendre (photos et vidéos). */
export function getPostableAttachments(task) {
  return (task?.images || []).filter(isPostableAttachment);
}

/**
 * Télécharge les pièces jointes pour les envoyer comme médias du post.
 * Renvoie les fichiers obtenus et le nombre d'échecs.
 */
export async function fetchAttachmentFiles(attachments, fetchImpl = fetch) {
  const results = await Promise.all(
    attachments.map(async (attachment, index) => {
      try {
        const response = await fetchImpl(attachment.url);
        if (!response.ok) return null;
        const blob = await response.blob();
        const type = attachment.contentType || blob.type || "";
        const name = attachment.fileName || `piece-jointe-${index + 1}`;
        return new File([blob], name, { type });
      } catch {
        return null;
      }
    }),
  );
  const files = results.filter(Boolean);
  return { files, failed: results.length - files.length };
}
