import { describe, it, expect } from "vitest";
import {
  invitationPagePath,
  readInvitationToken,
} from "@/src/lib/invitation-link";

describe("invitationPagePath", () => {
  it("page de l'invitation, adresse encodée", () => {
    expect(invitationPagePath("0123456789abcdef01234567", "a+b@x.fr")).toBe(
      "/accept-invitation/0123456789abcdef01234567?email=a%2Bb%40x.fr",
    );
    expect(invitationPagePath("0123456789abcdef01234567")).toBe(
      "/accept-invitation/0123456789abcdef01234567",
    );
  });
  it("jeton du lien repris s'il en a la forme", () => {
    const token = "A".repeat(43);
    expect(
      invitationPagePath("0123456789abcdef01234567", "a@x.fr", token),
    ).toBe(
      `/accept-invitation/0123456789abcdef01234567?email=a%40x.fr&token=${token}`,
    );
    expect(invitationPagePath("0123456789abcdef01234567", null, token)).toBe(
      `/accept-invitation/0123456789abcdef01234567?token=${token}`,
    );
    for (const faux of ["court", "a b&c=d".repeat(5), 12, null, undefined]) {
      expect(
        invitationPagePath("0123456789abcdef01234567", "a@x.fr", faux),
      ).toBe("/accept-invitation/0123456789abcdef01234567?email=a%40x.fr");
      expect(readInvitationToken(faux)).toBeNull();
    }
    expect(readInvitationToken(token)).toBe(token);
  });
  it("identifiant mal formé : aucune page", () => {
    for (const id of ["../x", "https://x", "", null, "0123"]) {
      expect(invitationPagePath(id, "a@x.fr")).toBeNull();
    }
  });
});
