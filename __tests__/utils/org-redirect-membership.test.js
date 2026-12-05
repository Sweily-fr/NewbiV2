import { describe, it, expect, beforeEach, vi } from "vitest";

describe("isNotWorkspaceMemberError", () => {
  it("reconnaît le refus RBAC d'un espace dont on n'est pas membre", async () => {
    const { isNotWorkspaceMemberError } = await import(
      "@/src/utils/orgRedirect"
    );
    expect(
      isNotWorkspaceMemberError(
        "FORBIDDEN",
        "Vous n'êtes pas membre de l'organisation demandée.",
      ),
    ).toBe(true);
    expect(
      isNotWorkspaceMemberError("FORBIDDEN", "Permission insuffisante"),
    ).toBe(false);
    expect(
      isNotWorkspaceMemberError(
        "NOT_FOUND",
        "Vous n'êtes pas membre de l'organisation demandée.",
      ),
    ).toBe(false);
  });
});

describe("reloadAfterLostWorkspaceMembership", () => {
  beforeEach(() => {
    vi.resetModules();
    sessionStorage.clear();
  });

  it("recharge une fois, puis laisse l'erreur visible dans les 2 minutes", async () => {
    const replace = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({
      pathname: "/dashboard/clients/6b130c05418922d84c716484",
      replace,
    });
    const mod = await import("@/src/utils/orgRedirect");
    expect(mod.reloadAfterLostWorkspaceMembership()).toBe(true);
    expect(replace).toHaveBeenCalledWith("/dashboard/clients");

    vi.resetModules();
    const again = await import("@/src/utils/orgRedirect");
    expect(again.reloadAfterLostWorkspaceMembership()).toBe(false);
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
