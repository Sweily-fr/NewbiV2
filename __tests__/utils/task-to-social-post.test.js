import { describe, it, expect } from "vitest";
import {
  getPostableAttachments,
  isVideoAttachment,
  richTextToPlainText,
  taskDueDateToScheduleParts,
  taskToPostContent,
} from "@/src/utils/task-to-social-post";

describe("conversion d'une tâche en post", () => {
  it("texte : titre puis description sans balises", () => {
    expect(
      taskToPostContent({
        title: " Lancement ",
        description:
          "<p>Nouvelle <strong>collection</strong> &amp; promo</p><ul><li>Robe</li><li>Sac</li></ul>",
      }),
    ).toBe("Lancement\n\nNouvelle collection & promo\n• Robe\n• Sac");
    expect(
      taskToPostContent({ title: "Seul titre", description: "<p></p>" }),
    ).toBe("Seul titre");
    expect(richTextToPlainText("<p>a</p><p></p><p></p><p>b</p>")).toBe(
      "a\n\nb",
    );
  });

  it("date : l'échéance si elle laisse le délai minimum, sinon rien", () => {
    const now = new Date("2026-12-03T08:00:00.000Z");
    expect(taskDueDateToScheduleParts("2026-12-10T09:30:00.000Z", now)).toEqual(
      { date: "2026-12-10", time: "10:30" },
    );
    expect(
      taskDueDateToScheduleParts("2026-12-03T08:03:00.000Z", now),
    ).toBeNull();
    expect(taskDueDateToScheduleParts(null, now)).toBeNull();
  });

  it("pièces jointes : photos acceptées et vidéos seulement, avec un identifiant", () => {
    const images = [
      { id: "1", contentType: "image/jpeg", fileName: "a.jpg" },
      { id: "2", contentType: "application/pdf", fileName: "b.pdf" },
      { id: "3", contentType: "video/quicktime", fileName: "c.mov" },
      { id: "4", contentType: "image/gif", fileName: "d.gif" },
      { contentType: "image/png", fileName: "sans-id.png" },
    ];
    expect(getPostableAttachments({ images }).map((i) => i.fileName)).toEqual([
      "a.jpg",
      "c.mov",
    ]);
    expect(isVideoAttachment(images[2])).toBe(true);
    expect(isVideoAttachment(images[0])).toBe(false);
  });
});
