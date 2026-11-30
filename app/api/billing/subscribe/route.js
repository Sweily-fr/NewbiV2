import { NextResponse } from "next/server";
import { planLabel } from "@/src/lib/plans-display";
import { z } from "zod";
import Stripe from "stripe";
import { auth } from "@/src/lib/auth";
import { mongoDb } from "@/src/lib/mongodb";
import { apiError, withErrorHandler, toObjectId } from "@/src/lib/security";
import { isAppTrialEnabled } from "@/src/lib/feature-flags";
import { getAccountActions } from "@/src/lib/organization-roles";
import {
  expireOpenWorkspaceCheckouts,
  findLiveStripeSubscription,
  findLiveWorkspaceSubscription,
  liveSubscriptionMessage,
} from "@/src/lib/subscription-checkout-guard";

/**
 * POST /api/billing/subscribe
 *
 * Dedicated post-trial subscription endpoint (décision #10).
 *
 * For a user who ALREADY has an organization (typically because Lot 3 created
 * one at signup + granted a 30-day app trial) and wants to start a paid plan.
 * Unlike /api/create-org-subscription this endpoint:
 *
 *   - does NOT create a pending_org_data document (the org already exists)
 *   - does NOT set isNewOrganization=true in metadata (no org creation in the
 *     webhook)
 *   - always uses trial_period_days: 0 (no Stripe trial — the app trial is
 *     handled separately and ends as soon as a Stripe sub is active, via
 *     auth-plugins webhook logic)
 *   - success_url stays on /dashboard (no /onboarding/success detour)
 *
 * Body: { plan: "freelance" | "pme" | "entreprise", isAnnual: boolean }
 *
 * Returns: { url: stripeCheckoutUrl } on success
 *
 * Auth: requires Better Auth session with an active organization. The user
 * must be a member of the active org (validated by the Stripe metadata which
 * the webhook will use to attach the sub to the right organizationId).
 */
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const bodySchema = z
  .object({
    plan: z.enum(["freelance", "pme", "entreprise"]),
    isAnnual: z.boolean(),
  })
  .strict();

const PRICE_IDS = {
  freelance: {
    monthly: () => process.env.STRIPE_FREELANCE_MONTHLY_PRICE_ID,
    annual: () => process.env.STRIPE_FREELANCE_YEARLY_PRICE_ID,
  },
  pme: {
    monthly: () => process.env.STRIPE_PME_MONTHLY_PRICE_ID,
    annual: () => process.env.STRIPE_PME_YEARLY_PRICE_ID,
  },
  entreprise: {
    monthly: () => process.env.STRIPE_ENTREPRISE_MONTHLY_PRICE_ID,
    annual: () => process.env.STRIPE_ENTREPRISE_YEARLY_PRICE_ID,
  },
};

async function handler(request) {
  if (!isAppTrialEnabled()) {
    // The endpoint is only meaningful when the app-managed trial flow is
    // active. When OFF the legacy /api/create-org-subscription handles
    // subscriptions including the 30-day Stripe trial — refuse this entry
    // point to avoid duplicate code paths.
    return apiError(
      404,
      "Route disponible uniquement avec le flow app-trial activé",
    );
  }

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return apiError(401, "Non authentifié");
  }

  const organizationId = session.session?.activeOrganizationId;
  if (!organizationId) {
    return apiError(400, "Aucune organisation active");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "Body JSON invalide");
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Données invalides", parsed.error.flatten());
  }
  const { plan, isAnnual } = parsed.data;

  // Resolve price id
  const priceFactory = PRICE_IDS[plan];
  const priceId = isAnnual ? priceFactory.annual() : priceFactory.monthly();
  if (!priceId) {
    return apiError(500, `Price ID non configuré pour le plan ${plan}`);
  }

  // Souscrire : droit « Gérer l'abonnement » de l'espace actif (super admin
  // par défaut ; l'administrateur n'a que « Voir » sur l'abonnement)
  const { role, actions } = await getAccountActions(mongoDb, {
    userId: session.user.id,
    organizationId,
    moduleKey: "billing",
  });
  if (!role) {
    return apiError(403, "Non membre de cette organisation");
  }
  if (!actions.includes("manage")) {
    return apiError(403, "Votre rôle ne permet pas de gérer l'abonnement");
  }
  // Espace dont le cabinet paie (ou paiera) l'abonnement : pas de second
  // abonnement au nom du client
  const { isOrgPaidByManager } = await import("@/src/lib/manager-billing");
  let deferredBillingStart = null;
  let handoverMetadata = {};
  if (await isOrgPaidByManager(mongoDb, organizationId)) {
    // Le cabinet a arrêté sa prise en charge et sa dernière période court
    // encore : le client souscrit, premier prélèvement à sa fin
    const { getCabinetHandBack, deferredClientBilling } =
      await import("@/src/lib/payer-switch");
    const handBack = await getCabinetHandBack(mongoDb, organizationId);
    if (!handBack) {
      return apiError(
        409,
        "L'abonnement de cet espace est pris en charge par votre cabinet.",
      );
    }
    deferredBillingStart = deferredClientBilling(handBack);
    handoverMetadata = {
      payerHandover: "from_manager",
      replacesCabinetSubscription: handBack.subscriptionId || "",
    };
  }
  const isHandover = Boolean(handoverMetadata.payerHandover);

  // Un seul abonnement en cours par espace : un second Checkout créerait
  // un second abonnement Stripe, prélevé en plus du premier
  if (!isHandover) {
    const live = await findLiveWorkspaceSubscription(mongoDb, organizationId);
    if (live) return apiError(409, liveSubscriptionMessage(live.status));
  }

  // Resolve or create the Stripe customer.
  let customerId = session.user.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: session.user.email,
      name: session.user.name,
      metadata: { userId: session.user.id },
    });
    customerId = customer.id;
    await mongoDb
      .collection("user")
      .updateOne(
        { _id: toObjectId(session.user.id) },
        { $set: { stripeCustomerId: customerId } },
      );
  }

  // Paiement déjà fait dont le webhook n'est pas encore arrivé, puis un seul
  // Checkout ouvert à la fois pour cet espace
  if (!isHandover) {
    const live = await findLiveStripeSubscription(
      stripe,
      customerId,
      organizationId,
    );
    if (live) return apiError(409, liveSubscriptionMessage(live.status));
    await expireOpenWorkspaceCheckouts(stripe, customerId, organizationId);
  }

  const requestOrigin = request.headers.get("origin");
  const baseUrl =
    requestOrigin ||
    process.env.NEXT_PUBLIC_BETTER_AUTH_URL ||
    "http://localhost:3000";

  const checkoutSession = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    locale: "fr",
    payment_method_types: ["card"],
    payment_method_collection: "always",
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${baseUrl}/dashboard?subscription_success=true`,
    cancel_url: `${baseUrl}/dashboard?subscription_canceled=true`,
    billing_address_collection: "required",
    allow_promotion_codes: true,
    metadata: {
      userId: session.user.id,
      // Organization already exists — webhook must NOT create one.
      isNewOrganization: "false",
      isOnboarding: "false",
      organizationId,
      planName: plan,
      isAnnual: isAnnual ? "true" : "false",
      ...handoverMetadata,
    },
    subscription_data: {
      ...(deferredBillingStart
        ? { trial_end: Math.floor(deferredBillingStart.getTime() / 1000) }
        : {}),
      // No Stripe trial — app trial handled separately.
      // Stripe rejects `trial_period_days: 0` (minimum is 1) so we omit the
      // field entirely to mean "no trial, charge immediately".
      metadata: {
        userId: session.user.id,
        isNewOrganization: "false",
        organizationId,
        referenceId: organizationId,
        planName: plan,
        isAnnual: isAnnual ? "true" : "false",
        hasTrial: "false",
        trialDays: "0",
        ...handoverMetadata,
      },
    },
    custom_text: {
      submit: {
        message: deferredBillingStart
          ? `Aucun prélèvement avant le ${deferredBillingStart.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} : votre cabinet paie votre abonnement jusqu'à cette date.`
          : `Souscription au plan ${planLabel(plan)} : paiement immédiat, sans essai supplémentaire`,
      },
    },
  });

  return NextResponse.json({ url: checkoutSession.url });
}

export const POST = withErrorHandler(handler);
