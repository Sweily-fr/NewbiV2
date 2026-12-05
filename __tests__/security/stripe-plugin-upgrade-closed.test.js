import { describe, it, expect, vi } from "vitest";

vi.mock("@/src/lib/auth-utils", () => ({ sendReactivationEmail: vi.fn() }));
import { DISABLED_AUTH_PATHS } from "@/src/lib/auth-hooks";
import {
  OFFRES_STRIPE,
  offreDepuisPrix,
  planDeLAbonnement,
  prixDeLAbonnement,
} from "@/src/lib/stripe-offres";
import { isSubscriptionUsable } from "@/src/lib/subscription-status";

// /subscription/upgrade du module Stripe de Better Auth acceptait un champ
// `metadata` libre, recopié dans la session de paiement puis lu par le
// webhook : un propriétaire payait l'offre d'entrée avec
// `planName: "entreprise"`, ou créait un document `subscription`
// « incomplete » sans payer (tableau de bord en lecture seule, invitations).
describe("Souscription par le module Stripe de Better Auth", () => {
  it.each(["/subscription/upgrade", "/subscription/success"])(
    "%s : fermée (404)",
    (chemin) => {
      expect(DISABLED_AUTH_PATHS).toContain(chemin);
    },
  );

  it.each(["/subscription/cancel", "/subscription/list"])(
    "%s : reste ouverte (écrans du site)",
    (chemin) => {
      expect(DISABLED_AUTH_PATHS).not.toContain(chemin);
    },
  );
});

const PLANS = [
  {
    name: "freelance",
    priceId: "price_f_m",
    annualDiscountPriceId: "price_f_y",
  },
  { name: "pme", priceId: "price_p_m", annualDiscountPriceId: "price_p_y" },
  {
    name: "entreprise",
    priceId: "price_e_m",
    annualDiscountPriceId: "price_e_y",
  },
  // Ancien prix mensuel de l'offre d'entrée
  {
    name: "freelance",
    priceId: "price_f_ancien",
    annualDiscountPriceId: undefined,
  },
];

function abonnement(prix, metadata = {}) {
  return {
    id: "sub_test",
    metadata,
    items: { data: prix.map((id) => ({ price: { id } })) },
  };
}

describe("Offre d'un abonnement Stripe", () => {
  it("les offres connues sont freelance, pme et entreprise", () => {
    expect(OFFRES_STRIPE.map((o) => o.name)).toEqual([
      "freelance",
      "pme",
      "entreprise",
    ]);
  });

  it("le prix payé l'emporte sur la métadonnée planName", async () => {
    const sub = abonnement(["price_f_m"], { planName: "entreprise" });
    expect(await planDeLAbonnement(sub, { plans: PLANS })).toBe("freelance");
  });

  it("offre + sièges + pack de stockage : l'offre est celle de la ligne d'offre", async () => {
    const sub = abonnement(["price_siege", "price_p_y", "price_pack"], {
      planName: "pme",
    });
    expect(await planDeLAbonnement(sub, { plans: PLANS })).toBe("pme");
  });

  it("ancien prix d'une offre : reconnu", async () => {
    const sub = abonnement(["price_f_ancien"], {});
    expect(await planDeLAbonnement(sub, { plans: PLANS })).toBe("freelance");
  });

  it("prix inconnu : la métadonnée sert de repli, puis la valeur par défaut", async () => {
    expect(
      await planDeLAbonnement(abonnement(["price_x"], { planName: "pme" }), {
        plans: PLANS,
      }),
    ).toBe("pme");
    expect(
      await planDeLAbonnement(abonnement(["price_x"]), {
        plans: PLANS,
        parDefaut: "freelance",
      }),
    ).toBe("freelance");
    expect(await planDeLAbonnement(null, { plans: PLANS })).toBeNull();
  });

  it("prix donné comme identifiant ou comme objet", () => {
    expect(
      prixDeLAbonnement({
        items: {
          data: [{ price: "price_a" }, { price: { id: "price_b" } }, {}],
        },
      }),
    ).toEqual(["price_a", "price_b"]);
    expect(offreDepuisPrix(PLANS, [])).toBeNull();
    expect(offreDepuisPrix(PLANS, [undefined, "price_e_y"])).toBe("entreprise");
  });
});

describe("Abonnement en cours", () => {
  const demain = new Date(Date.now() + 86_400_000);
  const hier = new Date(Date.now() - 86_400_000);

  it.each(["active", "trialing", "past_due"])("%s : en cours", (status) => {
    expect(isSubscriptionUsable({ status })).toBe(true);
  });

  it("résilié : en cours jusqu'à la fin de la période payée", () => {
    expect(
      isSubscriptionUsable({ status: "canceled", periodEnd: demain }),
    ).toBe(true);
    expect(isSubscriptionUsable({ status: "canceled", periodEnd: hier })).toBe(
      false,
    );
    expect(isSubscriptionUsable({ status: "canceled" })).toBe(false);
  });

  it.each(["incomplete", "incomplete_expired", "unpaid", undefined])(
    "%s : pas en cours",
    (status) => {
      expect(isSubscriptionUsable({ status })).toBe(false);
    },
  );

  it("aucun document : pas en cours", () => {
    expect(isSubscriptionUsable(null)).toBe(false);
  });
});
