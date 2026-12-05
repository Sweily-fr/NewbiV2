import { describe, it, expect, vi } from "vitest";
import { ObjectId } from "mongodb";
import {
  calculateCommissionTier,
  handlePartnerCommissionRefund,
  normalizePartnerCode,
  recordPartnerCommission,
  resolvePartnerCode,
} from "@/src/lib/partner-referral";

const partnerId = new ObjectId();
const ownerId = new ObjectId();
const orgId = new ObjectId();
const subId = new ObjectId();

function fakeDb({
  referredBy = "CODEPARTENAIRE",
  existing = null,
  history = [],
  partnerIsMember = false,
} = {}) {
  const inserted = [];
  const users = [
    { _id: partnerId, referralCode: "CODEPARTENAIRE", isPartner: true },
    { _id: ownerId, referredBy },
  ];
  const db = {
    inserted,
    collection: (name) => {
      if (name === "user") {
        return {
          findOne: vi.fn(async (q) => {
            if (q._id)
              return users.find((u) => String(u._id) === String(q._id)) || null;
            return (
              users.find(
                (u) =>
                  u.referralCode === q.referralCode &&
                  u.isPartner === q.isPartner,
              ) || null
            );
          }),
        };
      }
      if (name === "partnercommissions") {
        return {
          findOne: vi.fn(async () => existing),
          find: vi.fn(() => ({ toArray: async () => history })),
          insertOne: vi.fn(async (d) => inserted.push(d)),
        };
      }
      if (name === "subscription") {
        return {
          findOne: vi.fn(async () => ({
            _id: subId,
            referenceId: orgId.toHexString(),
          })),
        };
      }
      if (name === "member") {
        return {
          findOne: vi.fn(async (q) => {
            // Adhésion du partenaire à l'espace qu'il a parrainé
            if (q.userId) {
              return partnerIsMember && String(q.userId) === String(partnerId)
                ? { userId: partnerId, organizationId: orgId, role: "member" }
                : null;
            }
            return { userId: ownerId, organizationId: orgId, role: "owner" };
          }),
        };
      }
      throw new Error(name);
    },
  };
  return db;
}

const facture = { id: "in_1", subscription: "sub_1", amount_paid: 2159 };

describe("Programme partenaire", () => {
  it("code : forme contrôlée", () => {
    expect(normalizePartnerCode(" ABCD1234 ")).toBe("ABCD1234");
    for (const v of [{ $ne: null }, "", "a b", "x", "<script>", null]) {
      expect(normalizePartnerCode(v)).toBeNull();
    }
  });

  it("code gardé seulement s'il est celui d'un partenaire", async () => {
    const db = fakeDb();
    expect(await resolvePartnerCode(db, "CODEPARTENAIRE")).toBe(
      "CODEPARTENAIRE",
    );
    expect(await resolvePartnerCode(db, "INCONNU1")).toBeNull();
  });

  it("paliers identiques à l'API", () => {
    expect(calculateCommissionTier(0).percentage).toBe(20);
    expect(calculateCommissionTier(2000).percentage).toBe(25);
    expect(calculateCommissionTier(6000).percentage).toBe(30);
    expect(calculateCommissionTier(20000).percentage).toBe(50);
  });

  it("paiement d'un filleul : commission confirmée pour son partenaire", async () => {
    const db = fakeDb();
    const r = await recordPartnerCommission({
      mongoDb: db,
      invoice: facture,
      subscription: {
        items: { data: [{ price: { recurring: { interval: "year" } } }] },
      },
    });
    expect(r.status).toBe("created");
    const [c] = db.inserted;
    expect(String(c.partnerId)).toBe(String(partnerId));
    expect(String(c.referralId)).toBe(String(ownerId));
    expect(String(c.subscriptionId)).toBe(String(subId));
    expect(c.paymentAmount).toBe(21.59);
    expect(c.commissionRate).toBe(20);
    expect(c.commissionAmount).toBeCloseTo(4.32, 2);
    expect(c.subscriptionType).toBe("annual");
    expect(c.status).toBe("confirmed");
  });

  it("le paiement de la facture est gardé pour retrouver la commission", async () => {
    const db = fakeDb();
    await recordPartnerCommission({
      mongoDb: db,
      invoice: { ...facture, payment_intent: "pi_1", charge: { id: "ch_1" } },
    });
    expect(db.inserted[0]).toMatchObject({
      stripeInvoiceId: "in_1",
      stripePaymentIntentId: "pi_1",
      stripeChargeId: "ch_1",
    });
  });

  it("partenaire membre de l'espace qu'il a parrainé : aucune commission", async () => {
    const db = fakeDb({ partnerIsMember: true });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = await recordPartnerCommission({ mongoDb: db, invoice: facture });
    expect(r).toMatchObject({ status: "ignored", reason: "self_referral" });
    expect(db.inserted).toHaveLength(0);
  });

  it("même facture deux fois, montant nul, client non parrainé : aucune commission", async () => {
    for (const [db, invoice] of [
      [fakeDb({ existing: { _id: 1 } }), facture],
      [fakeDb(), { ...facture, amount_paid: 0 }],
      [fakeDb({ referredBy: null }), facture],
      [fakeDb({ referredBy: "INCONNU1" }), facture],
    ]) {
      await recordPartnerCommission({ mongoDb: db, invoice });
      expect(db.inserted).toHaveLength(0);
    }
  });
});

describe("Commission d'un paiement remboursé ou contesté", () => {
  function baseCommissions(commission) {
    const updates = [];
    return {
      updates,
      queries: [],
      collection(name) {
        if (name !== "partnercommissions") throw new Error(name);
        return {
          findOne: async (q) => {
            this.queries.push(q);
            if (!commission) return null;
            return q.$or.some((c) =>
              Object.entries(c).every(([k, v]) => commission[k] === v),
            )
              ? commission
              : null;
          },
          updateOne: async (q, u) => updates.push({ q, u }),
        };
      },
    };
  }
  const commission = (extra = {}) => ({
    _id: "c1",
    status: "confirmed",
    stripeInvoiceId: "in_1",
    stripePaymentIntentId: "pi_1",
    stripeChargeId: "ch_1",
    notes: "Paiement Stripe: in_1",
    ...extra,
  });
  const rembourse = (extra = {}) => ({
    type: "charge.refunded",
    data: {
      object: {
        id: "ch_1",
        payment_intent: "pi_1",
        amount: 2159,
        amount_refunded: 2159,
        ...extra,
      },
    },
  });

  it("remboursement entier : commission annulée", async () => {
    const db = baseCommissions(commission());
    const r = await handlePartnerCommissionRefund(db, rembourse());
    expect(r).toMatchObject({ cancelled: true, wasPaid: false });
    expect(db.updates).toHaveLength(1);
    expect(db.updates[0].u.$set).toMatchObject({
      status: "cancelled",
      previousStatus: "confirmed",
      refundReason: "refund",
    });
  });

  it("paiement contesté : commission annulée, retrouvée par le paiement", async () => {
    const db = baseCommissions(commission({ stripeChargeId: null }));
    const r = await handlePartnerCommissionRefund(db, {
      type: "charge.dispute.created",
      data: { object: { id: "dp_1", charge: "ch_1", payment_intent: "pi_1" } },
    });
    expect(r).toMatchObject({ cancelled: true });
    expect(db.updates[0].u.$set).toMatchObject({
      status: "cancelled",
      refundReason: "dispute",
    });
  });

  it("commission d'avant (sans paiement gardé) : retrouvée par la facture", async () => {
    const db = baseCommissions(
      commission({
        stripePaymentIntentId: undefined,
        stripeChargeId: undefined,
      }),
    );
    const r = await handlePartnerCommissionRefund(
      db,
      rembourse({ id: "ch_9", payment_intent: "pi_9", invoice: "in_1" }),
    );
    expect(r).toMatchObject({ cancelled: true });
  });

  it("commission déjà versée : annulée aussi, signalée", async () => {
    const db = baseCommissions(commission({ status: "paid" }));
    const r = await handlePartnerCommissionRefund(db, rembourse());
    expect(r).toMatchObject({ cancelled: true, wasPaid: true });
    expect(db.updates[0].u.$set.previousStatus).toBe("paid");
  });

  it("remboursement partiel, déjà annulée, autre paiement : rien ne change", async () => {
    const partiel = baseCommissions(commission());
    expect(
      await handlePartnerCommissionRefund(
        partiel,
        rembourse({ amount_refunded: 500 }),
      ),
    ).toMatchObject({ partial: true });
    expect(partiel.updates).toHaveLength(0);

    const deja = baseCommissions(commission({ status: "cancelled" }));
    await handlePartnerCommissionRefund(deja, rembourse());
    expect(deja.updates).toHaveLength(0);

    const autre = baseCommissions(commission());
    expect(
      await handlePartnerCommissionRefund(
        autre,
        rembourse({ id: "ch_2", payment_intent: "pi_2" }),
      ),
    ).toBeNull();
    expect(await handlePartnerCommissionRefund(autre, { data: {} })).toBeNull();
    expect(autre.updates).toHaveLength(0);
  });
});
