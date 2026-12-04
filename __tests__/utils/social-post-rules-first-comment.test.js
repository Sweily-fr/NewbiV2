import { describe, it, expect } from "vitest";
import {
  getFirstCommentLimit,
  getFirstCommentPlatforms,
  validateSocialPost,
} from "@/src/utils/social-post-rules";

describe("premier commentaire", () => {
  it("proposé pour le fil Instagram, Facebook et LinkedIn, pas en story ni sur X et TikTok", () => {
    expect(
      getFirstCommentPlatforms(["instagram", "twitter", "tiktok"], {}),
    ).toEqual(["instagram"]);
    expect(
      getFirstCommentPlatforms(["instagram", "facebook", "linkedin"], {
        instagram: "story",
      }),
    ).toEqual(["facebook", "linkedin"]);
    expect(getFirstCommentPlatforms(["twitter"], {})).toEqual([]);
  });

  it("limite la plus basse parmi les réseaux visés", () => {
    expect(
      getFirstCommentLimit("#newbi", ["instagram", "linkedin"], {}),
    ).toMatchObject({ max: 1250, label: "LinkedIn", count: 6, over: false });
    expect(getFirstCommentLimit("x", ["tiktok"], {})).toBeNull();
  });

  it("bloque un commentaire trop long", () => {
    const errors = validateSocialPost({
      platforms: ["linkedin"],
      accountCount: 1,
      content: "Bonjour",
      firstComment: "a".repeat(1251),
      scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    expect(errors.map((e) => e.code)).toContain("comment_too_long");
  });
});
