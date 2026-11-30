import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Sur téléphone, un compte dont l'inscription n'est pas terminée (nom de
 * l'entreprise ou paiement de l'essai manquant) est ramené sur /auth/signup
 * au lieu de se voir proposer l'app Newbi.
 */

const { getSession, findOne, redirect } = vi.hoisted(() => ({
  getSession: vi.fn(),
  findOne: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/src/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/src/lib/mongodb", () => ({
  mongoDb: { collection: () => ({ findOne }) },
}));
vi.mock("@/app/mobile-non-disponible/mobile-app-landing", () => ({
  MobileAppLanding: () => null,
}));

import MobileNonDisponible from "@/app/mobile-non-disponible/page";
import { hasUnfinishedSignup } from "@/src/lib/onboarding";

const ID = "507f1f77bcf86cd799439011";

describe("hasUnfinishedSignup", () => {
  it.each(["workspace", "plan", "recap"])("vrai à l'étape %s", (step) => {
    expect(hasUnfinishedSignup({ onboardingStep: step })).toBe(true);
  });

  it("faux une fois l'inscription terminée ou sans étape (compte historique)", () => {
    expect(hasUnfinishedSignup({ onboardingStep: "completed" })).toBe(false);
    expect(hasUnfinishedSignup({ hasSeenOnboarding: false })).toBe(false);
    expect(hasUnfinishedSignup(null)).toBe(false);
  });
});

describe("Page « disponible sur l'app » sur téléphone", () => {
  beforeEach(() => vi.clearAllMocks());

  it("inscription non terminée, aucun espace : retour à l'inscription", async () => {
    getSession.mockResolvedValue({
      user: { id: ID, onboardingStep: "workspace" },
    });
    findOne.mockResolvedValue(null);
    await expect(MobileNonDisponible()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/auth/signup");
  });

  it("paiement validé (déjà membre d'un espace) : page de l'app", async () => {
    getSession.mockResolvedValue({ user: { id: ID, onboardingStep: "recap" } });
    findOne.mockResolvedValue({ _id: "m1" });
    await MobileNonDisponible();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("inscription terminée ou visiteur non connecté : page de l'app", async () => {
    getSession.mockResolvedValue({
      user: { id: ID, onboardingStep: "completed" },
    });
    await MobileNonDisponible();
    getSession.mockResolvedValue(null);
    await MobileNonDisponible();
    expect(redirect).not.toHaveBeenCalled();
    expect(findOne).not.toHaveBeenCalled();
  });
});
