// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ObjectId } from "mongodb";

/**
 * Conversion Google Ads « Essai démarré » de secours : le tableau de bord
 * demande s'il reste une conversion à envoyer (essai Stripe en cours, jamais
 * marqué), puis la marque envoyée. Uniquement pour les espaces dont
 * l'utilisateur est propriétaire.
 */

const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  memberships: vi.fn(async () => []),
  subFindOne: vi.fn(),
  subUpdateOne: vi.fn(),
}));

vi.mock("@/src/lib/auth", () => ({
  auth: { api: { getSession: (...args) => m.getSession(...args) } },
}));

vi.mock("@/src/lib/mongodb", () => ({
  mongoDb: {
    collection: (name) => {
      if (name === "member")
        return { find: () => ({ toArray: m.memberships }) };
      if (name === "subscription") {
        return { findOne: m.subFindOne, updateOne: m.subUpdateOne };
      }
      throw new Error(`Collection inattendue : ${name}`);
    },
  },
}));

const userId = "507f1f77bcf86cd799439011";
const ownOrgId = "507f1f77bcf86cd799439022";
const invitingOrgId = "507f1f77bcf86cd799439033";

const route = () => import("@/app/api/google-ads/trial-conversion/route");
const url = "http://localhost/api/google-ads/trial-conversion";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.getSession.mockResolvedValue({
    user: { id: userId, email: "u@x.fr" },
    session: { activeOrganizationId: ownOrgId },
  });
  m.memberships.mockResolvedValue([
    { organizationId: new ObjectId(ownOrgId), role: "owner" },
    { organizationId: new ObjectId(invitingOrgId), role: "member" },
  ]);
});

describe("GET /api/google-ads/trial-conversion", () => {
  it("renvoie l'essai en cours non encore converti, avec la valeur du plan", async () => {
    m.subFindOne.mockResolvedValue({
      stripeSubscriptionId: "sub_123",
      plan: "freelance",
    });
    const { GET } = await route();
    const res = await GET(new Request(url));
    expect(await res.json()).toEqual({
      pending: { subscriptionId: "sub_123", value: 18, currency: "EUR" },
    });

    const [filter] = m.subFindOne.mock.calls[0];
    // Seulement les espaces possédés, pas celui qui a invité.
    expect(filter.referenceId).toEqual({ $in: [ownOrgId] });
    expect(filter.status).toBe("trialing");
    expect(filter.googleAdsTrialConversionAt).toEqual({ $exists: false });
  });

  it("ne renvoie rien sans espace possédé", async () => {
    m.memberships.mockResolvedValue([
      { organizationId: new ObjectId(invitingOrgId), role: "member" },
    ]);
    const { GET } = await route();
    const res = await GET(new Request(url));
    expect(await res.json()).toEqual({ pending: null });
    expect(m.subFindOne).not.toHaveBeenCalled();
  });
});

describe("POST /api/google-ads/trial-conversion", () => {
  it("marque la conversion envoyée sur un abonnement d'un espace possédé", async () => {
    m.subUpdateOne.mockResolvedValue({ modifiedCount: 1 });
    const { POST } = await route();
    const res = await POST(
      new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscriptionId: "sub_123" }),
      }),
    );
    expect(await res.json()).toEqual({ marked: true });
    const [filter, update] = m.subUpdateOne.mock.calls[0];
    expect(filter).toMatchObject({
      stripeSubscriptionId: "sub_123",
      referenceId: { $in: [ownOrgId] },
    });
    expect(update.$set.googleAdsTrialConversionAt).toBeInstanceOf(Date);
  });

  it("refuse un corps invalide", async () => {
    const { POST } = await route();
    const res = await POST(
      new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(400);
  });
});
