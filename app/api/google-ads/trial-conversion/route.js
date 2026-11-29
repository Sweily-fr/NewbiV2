import { NextResponse } from "next/server";
import { z } from "zod";
import { mongoDb } from "@/src/lib/mongodb";
import {
  requireSession,
  apiError,
  withErrorHandler,
  toObjectId,
} from "@/src/lib/security";
import { isOwnerRole } from "@/src/lib/organization-roles";
import { PLANS_DISPLAY } from "@/src/lib/plans-display";

/**
 * Conversion Google Ads « Essai démarré » de secours.
 *
 * La conversion est envoyée par /onboarding/success au retour de Stripe. Une
 * personne qui ferme l'onglet juste après avoir entré sa carte n'y revient
 * jamais : son essai démarre (webhook Stripe) mais la conversion était
 * perdue. Le tableau de bord demande donc ici s'il reste une conversion à
 * envoyer, l'envoie (gtag, même navigateur que le clic publicitaire), puis
 * la marque comme envoyée.
 *
 * GET  → { pending: { subscriptionId, value, currency } | null }
 * POST { subscriptionId } → marque la conversion envoyée (idempotent).
 *
 * Google dédoublonne aussi sur transaction_id (= id de l'abonnement Stripe) :
 * un double envoi (page de succès + tableau de bord) n'est pas recompté.
 */

// Au-delà, le clic publicitaire est trop ancien pour être attribué
// (fenêtre de conversion Google Ads) : inutile d'envoyer.
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

async function ownedOrganizationIds(userId) {
  const memberships = await mongoDb
    .collection("member")
    .find(
      { userId: toObjectId(userId) },
      { projection: { organizationId: 1, role: 1 } },
    )
    .toArray();
  return memberships
    .filter((m) => isOwnerRole(m.role))
    .map((m) => String(m.organizationId));
}

async function getHandler(request) {
  const { user: sessionUser } = await requireSession(request);

  const orgIds = await ownedOrganizationIds(sessionUser.id);
  if (orgIds.length === 0) return NextResponse.json({ pending: null });

  const subscription = await mongoDb.collection("subscription").findOne(
    {
      referenceId: { $in: orgIds },
      status: "trialing",
      stripeSubscriptionId: { $exists: true, $ne: null },
      googleAdsTrialConversionAt: { $exists: false },
      createdAt: { $gte: new Date(Date.now() - MAX_AGE_MS) },
    },
    {
      sort: { createdAt: -1 },
      projection: { stripeSubscriptionId: 1, plan: 1 },
    },
  );
  if (!subscription) return NextResponse.json({ pending: null });

  const plan = PLANS_DISPLAY.find((p) => p.key === subscription.plan);
  return NextResponse.json({
    pending: {
      subscriptionId: subscription.stripeSubscriptionId,
      value: plan ? plan.monthlyPrice : null,
      currency: "EUR",
    },
  });
}

const markSchema = z
  .object({ subscriptionId: z.string().trim().min(1).max(100) })
  .strict();

async function postHandler(request) {
  const { user: sessionUser } = await requireSession(request);

  let body;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "Body JSON invalide");
  }
  const validation = markSchema.safeParse(body);
  if (!validation.success) {
    const flat = validation.error.flatten();
    return apiError(400, "Données invalides", flat, flat);
  }

  const orgIds = await ownedOrganizationIds(sessionUser.id);
  if (orgIds.length === 0) return NextResponse.json({ marked: false });

  const result = await mongoDb.collection("subscription").updateOne(
    {
      stripeSubscriptionId: validation.data.subscriptionId,
      referenceId: { $in: orgIds },
      googleAdsTrialConversionAt: { $exists: false },
    },
    { $set: { googleAdsTrialConversionAt: new Date() } },
  );

  return NextResponse.json({ marked: result.modifiedCount === 1 });
}

export const GET = withErrorHandler(getHandler);
export const POST = withErrorHandler(postHandler);
