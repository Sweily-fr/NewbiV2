import { describe, it, expect, vi } from "vitest";
import {
  fetchAttachmentFiles,
  getPostableAttachments,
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

  it("pièces jointes : photos acceptées et vidéos seulement", () => {
    const images = [
      { url: "https://x/a.jpg", contentType: "image/jpeg", fileName: "a.jpg" },
      {
        url: "https://x/b.pdf",
        contentType: "application/pdf",
        fileName: "b.pdf",
      },
      {
        url: "https://x/c.mov",
        contentType: "video/quicktime",
        fileName: "c.mov",
      },
      { url: "https://x/d.gif", contentType: "image/gif", fileName: "d.gif" },
    ];
    expect(getPostableAttachments({ images }).map((i) => i.fileName)).toEqual([
      "a.jpg",
      "c.mov",
    ]);
  });

  it("téléchargement : fichiers obtenus et échecs comptés", async () => {
    const fetchImpl = vi.fn(async (url) =>
      url.includes("ko")
        ? { ok: false }
        : {
            ok: true,
            blob: async () => new Blob(["x"], { type: "image/png" }),
          },
    );
    const { files, failed } = await fetchAttachmentFiles(
      [
        {
          url: "https://x/ok.png",
          contentType: "image/png",
          fileName: "ok.png",
        },
        {
          url: "https://x/ko.png",
          contentType: "image/png",
          fileName: "ko.png",
        },
      ],
      fetchImpl,
    );
    expect(failed).toBe(1);
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe("ok.png");
    expect(files[0].type).toBe("image/png");
  });
});
