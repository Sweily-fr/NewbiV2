import {
  admin,
  organization,
  phoneNumber,
  twoFactor,
  multiSession,
  emailOTP,
} from "better-auth/plugins";
import { stripe } from "@better-auth/stripe";
import Stripe from "stripe";
import {
  send2FAEmail,
  sendOrganizationInvitationEmail,
  sendSMSInDevelopment,
  sendVerificationOtpEmail,
} from "./auth-utils";
// Import dynamique pour éviter le bundling Edge Runtime (Node.js only)
const loadMetaCapi = () => import("../utils/metaCapiServer.js");
const loadTikTokEvents = () => import("../utils/tiktokEventsServer.js");
import {
  ac,
  owner,
  admin as adminRole,
  member,
  viewer,
  accountant,
} from "./permissions";
import { organizationAc, organizationRoles } from "./organization-roles";
import { planLabel } from "./plans-display";
import { offresStripe, planDeLAbonnement } from "./stripe-offres";

// ✅ Fonction de déduplication atomique avec MongoDB
async function isEventAlreadyProcessed(eventId, eventType) {
  const { mongoDb } = await import("./mongodb.js");

  try {
    // Insertion atomique avec upsert
    const result = await mongoDb.collection("stripeWebhookEvents").updateOne(
      { eventId },
      {
        $setOnInsert: {
          eventId,
          eventType,
          processedAt: new Date(),
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );

    // Si upsertedCount = 0, l'événement existait déjà
    if (result.upsertedCount === 0) {
      console.log(`⏭️ [STRIPE] Événement ${eventId} déjà traité, skip`);
      return true;
    }

    console.log(`✅ [STRIPE] Nouvel événement ${eventId} enregistré`);
    return false;
  } catch (error) {
    // En cas d'erreur duplicate key (race condition extrême)
    if (error.code === 11000) {
      console.log(`⏭️ [STRIPE] Événement ${eventId} déjà traité (race), skip`);
      return true;
    }
    throw error;
  }
}

// Configuration du plugin Admin avec permissions personnalisées
export const adminPlugin = admin({
  adminUserIds: ["685ff0250e083b9a2987a0b9"],
  defaultRole: "member", // Rôle par défaut pour les nouveaux utilisateurs
  ac, // Access controller
  roles: {
    owner, // ✅ Ajouter le rôle owner
    admin: adminRole,
    member,
    viewer,
    accountant,
  },
});

// Configuration du plugin Phone Number
export const phoneNumberPlugin = phoneNumber({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  sendOTP: async ({ phoneNumber, code }, request) => {
    // Pour le développement, on simule l'envoi
    // En production, vous devrez intégrer un service SMS comme Twilio, AWS SNS, etc.
    sendSMSInDevelopment(phoneNumber, code);

    return { success: true };
  },
});

// Configuration du plugin Two Factor
export const twoFactorPlugin = twoFactor({
  issuer: "Newbi",
  skipVerificationOnEnable: false,

  // Configuration TOTP (authenticator app)
  totpOptions: {
    period: 30,
    digits: 6,
  },

  // Configuration des codes de secours
  backupCodeOptions: {
    amount: 10,
    length: 10,
  },

  // Configuration OTP (email)
  otpOptions: {
    period: 300, // Validité du code en secondes (5 minutes)
    async sendOTP({ user, otp }) {
      console.log("[2FA OTP] Envoi code OTP à:", user.email);
      await send2FAEmail(user, otp);
      console.log("[2FA OTP] Email envoyé avec succès");
    },
  },
});

// Vérification d'email par CODE OTP (flux mobile app-newbi). Cohabite avec la
// vérification par lien (sendOnSignUp) utilisée côté desktop : le mobile appelle
// explicitement authClient.emailOtp.sendVerificationOtp + verifyEmail.
export const emailOTPPlugin = emailOTP({
  otpLength: 6,
  expiresIn: 300, // 5 minutes
  // Codes de vérification d'e-mail seulement : les autres types sont refusés
  // en amont (auth-hooks.js) et leurs routes fermées (disabledPaths).
  async sendVerificationOTP({ email, otp, type }) {
    if (type !== "email-verification") {
      throw new Error(`Code OTP « ${type} » non pris en charge`);
    }
    console.log("[EMAIL OTP] Envoi code de vérification à:", email);
    await sendVerificationOtpEmail(email, otp);
    console.log("[EMAIL OTP] Email envoyé avec succès");
  },
});

// Configuration du plugin Stripe
/**
 * Autorise une action d'abonnement Better Auth au niveau organisation.
 *
 * Pour upgrade/cancel/restore, seul un membre "owner" de l'organisation
 * référencée est autorisé. On interroge MongoDB directement : `auth.options.database`
 * est la *factory* d'adaptateur Better Auth (une fonction), pas l'adaptateur résolu —
 * et l'adaptateur Better Auth n'expose de toute façon pas de méthode `findFirst`
 * (c'est `findOne`). L'ancien code retombait donc systématiquement sur le fallback
 * "adapter not available" et renvoyait `false`, ce qui faisait échouer TOUTE
 * résiliation / changement de plan.
 *
 * Exporté pour être testable de façon isolée.
 */
export async function authorizeSubscriptionReference({
  user,
  referenceId,
  action,
}) {
  console.log(
    "🔐 [AUTHORIZE] Action:",
    action,
    "User:",
    user?.id,
    "ReferenceId:",
    referenceId,
  );

  // Refus par défaut : toute action exige d'être membre de l'espace visé.
  // Avant, « billing-portal » et « list-subscription » passaient sans aucun
  // contrôle : n'importe quel compte connecté ouvrait le portail Stripe
  // (factures, carte, résiliation) ou lisait l'abonnement d'un autre espace
  // en passant son id en referenceId.
  try {
    const { mongoDb } = await import("./mongodb.js");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ObjectId } = require("mongodb");

    const isObjectIdHex = (v) =>
      typeof v === "string" && /^[0-9a-f]{24}$/.test(v);
    // Un referenceId venu du corps ou de la query peut être un objet
    // (opérateur Mongo) : seules les chaînes sont acceptées.
    if (typeof referenceId !== "string" || typeof user?.id !== "string") {
      return false;
    }

    // La collection `member` stocke userId/organizationId en ObjectId.
    // On accepte aussi la forme string par robustesse (anciens enregistrements).
    const orgIdValues = isObjectIdHex(referenceId)
      ? [new ObjectId(referenceId), referenceId]
      : [referenceId];
    const userIdValues = isObjectIdHex(user.id)
      ? [new ObjectId(user.id), user.id]
      : [user.id];

    const member = await mongoDb.collection("member").findOne({
      organizationId: { $in: orgIdValues },
      userId: { $in: userIdValues },
    });
    if (!member) return false;

    const { getModuleActions, isOwnerRole } =
      await import("./organization-roles.js");

    // Abonnement payé par le cabinet du client : c'est le cabinet qui le
    // gère, depuis son espace gestionnaire
    if (action !== "list-subscription") {
      const { findManagerPaidSubscription } =
        await import("./manager-billing.js");
      if (await findManagerPaidSubscription(mongoDb, referenceId)) {
        return false;
      }
    }

    switch (action) {
      case "upgrade-subscription":
      case "cancel-subscription":
      case "restore-subscription":
        return isOwnerRole(member.role);
      case "list-subscription":
        return true;
      case "billing-portal": {
        // Même droit que la route maison /api/stripe/billing-portal
        const { actions } = await getModuleActions(mongoDb, {
          userId: user.id,
          organizationId: referenceId,
          moduleKey: "billing",
        });
        if (!actions.includes("manage")) return false;
        // Même règle aussi pour le client Stripe : portail d'un client qui
        // règle d'autres espaces réservé à son titulaire
        const { getOrgStripeCustomerIds } =
          await import("./security/org-stripe-customer.js");
        const { canOpenBillingPortal } =
          await import("./security/billing-portal-access.js");
        for (const customerId of await getOrgStripeCustomerIds(referenceId)) {
          if (
            !(await canOpenBillingPortal({
              user,
              orgId: referenceId,
              customerId,
            }))
          ) {
            return false;
          }
        }
        return true;
      }
      default:
        return false;
    }
  } catch (error) {
    console.error("🔐 [AUTHORIZE] Error:", error);
    return false;
  }
}

/**
 * Abonnement Stripe payé par un cabinet (webhook) : relu avec la version
 * d'API de manager-billing, puis enregistré ou, pour la reprise de
 * l'abonnement d'un client, terminé.
 */
async function handleCabinetWebhook(object) {
  const subscriptionId =
    object?.object === "checkout.session" ? object.subscription : object?.id;
  if (!subscriptionId) return;
  const { mongoDb } = await import("./mongodb.js");
  const { handleCabinetSubscriptionEvent } = await import("./payer-switch.js");
  const stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  const subscription = await stripeClient.subscriptions.retrieve(
    typeof subscriptionId === "string" ? subscriptionId : subscriptionId.id,
  );
  if (!subscription.metadata?.referenceId && object?.metadata) {
    subscription.metadata = { ...object.metadata, ...subscription.metadata };
  }
  await handleCabinetSubscriptionEvent({
    mongoDb,
    stripe: stripeClient,
    subscription,
  });
}

/**
 * Session de paiement créée par la route /subscription/upgrade du module
 * Stripe de Better Auth : son retour passe par /subscription/success, ce
 * qu'aucune route du site ne fait. Ses métadonnées sont celles du client.
 */
export function isPluginCheckoutSession(object) {
  return (
    object?.object === "checkout.session" &&
    typeof object.success_url === "string" &&
    object.success_url.includes("/subscription/success")
  );
}

const stripeClientPlugin = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: "2025-02-24.acacia",
});

export const stripePlugin = stripe({
  stripeClient: stripeClientPlugin,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  createCustomerOnSignUp: false, // Désactivé car on gère les abonnements au niveau organisation
  subscription: {
    enabled: true,
    /* eslint-disable @typescript-eslint/no-unused-vars */
    authorizeReference: async (
      { user, session, referenceId, action },
      request,
    ) => {
      /* eslint-enable @typescript-eslint/no-unused-vars */
      return authorizeSubscriptionReference({ user, referenceId, action });
    },
    // Offres actuelles + une copie par ancien prix Stripe, pour que les
    // webhooks des abonnés d'avant un changement de prix restent traités.
    plans: offresStripe,
    // [Lot 6 cleanup] `getCheckoutSessionParams` removed — was the Better
    // Auth plugin callback for `auth.subscription.upgrade()`. We never call
    // that API: every checkout goes through our custom routes
    // `/api/create-org-subscription` (legacy / multi-org) and
    // `/api/billing/subscribe` (post-trial Lot 5). The dead callback also
    // referenced `STRIPE_FIRST_YEAR_DISCOUNT_COUPON_ID` which is therefore
    // no longer used anywhere — the env var can be retired from .env.
  },
  // Webhooks Stripe pour mettre à jour automatiquement le statut
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onEvent: async (event, adapter) => {
    console.log(`🔔 [STRIPE WEBHOOK] ==================`);
    console.log(`🔔 [STRIPE WEBHOOK] Event ID: ${event.id}`);
    console.log(`🔔 [STRIPE WEBHOOK] Type: ${event.type}`);
    console.log(
      `🔔 [STRIPE WEBHOOK] Created: ${new Date(event.created * 1000).toISOString()}`,
    );
    console.log(`🔔 [STRIPE WEBHOOK] Livemode: ${event.livemode}`);

    try {
      switch (event.type) {
        case "customer.subscription.created":
        case "checkout.session.completed":
          // ✅ Déduplication atomique avec MongoDB
          if (await isEventAlreadyProcessed(event.id, event.type)) {
            break;
          }

          // Session créée par /subscription/upgrade du module Stripe de
          // Better Auth (route fermée, cf. DISABLED_AUTH_PATHS) : ses
          // métadonnées viennent du client, elle n'est jamais traitée ici
          if (isPluginCheckoutSession(event.data.object)) {
            console.warn(
              `⚠️ [STRIPE WEBHOOK] Session ${event.data.object.id} créée hors des routes du site : ignorée`,
            );
            break;
          }

          // Abonnement payé par un cabinet (compte gestionnaire) : enregistré
          // comme au retour de Checkout, et la reprise de l'abonnement d'un
          // client se termine quand le paiement du cabinet est passé
          if (event.data.object?.metadata?.paidByAccountManagerId) {
            try {
              await handleCabinetWebhook(event.data.object);
            } catch (cabinetError) {
              console.error(
                `❌ [STRIPE WEBHOOK] Abonnement de cabinet non traité:`,
                cabinetError,
              );
            }
            break;
          }

          // Crédits de prospection achetés à l'unité (paiement unique) :
          // ajoutés une seule fois, ici ou au retour de Checkout
          if (
            event.type === "checkout.session.completed" &&
            event.data.object?.metadata?.purpose === "prospect_credits"
          ) {
            try {
              const { mongoDb } = await import("./mongodb.js");
              const { recordProspectCreditPurchase } =
                await import("./prospect-credits.js");
              const recorded = await recordProspectCreditPurchase(
                mongoDb,
                event.data.object,
              );
              console.log(
                `✅ [STRIPE WEBHOOK] Crédits de prospection : ${recorded?.credits ?? 0} (${recorded?.created ? "ajoutés" : "déjà enregistrés ou non payés"})`,
              );
            } catch (creditsError) {
              console.error(
                `❌ [STRIPE WEBHOOK] Crédits de prospection non enregistrés:`,
                creditsError,
              );
            }
            break;
          }

          let subscription;
          let referenceId;
          let userId;

          if (event.type === "customer.subscription.created") {
            // Événement direct de création d'abonnement
            subscription = event.data.object;
            referenceId = subscription.metadata?.referenceId;
            userId = subscription.metadata?.userId;
          } else {
            // Événement de checkout complété
            const session = event.data.object;

            if (!session.subscription) {
              console.log(
                `⚠️ [STRIPE WEBHOOK] Pas d'abonnement dans la session`,
              );
              break;
            }

            // Récupérer les détails de l'abonnement depuis Stripe
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
            subscription = await stripe.subscriptions.retrieve(
              session.subscription,
            );

            // Copier les métadonnées de la session vers l'abonnement
            if (session.metadata && Object.keys(session.metadata).length > 0) {
              console.log(
                "📋 [STRIPE WEBHOOK] Copie des métadonnées de la session vers l'abonnement",
              );
              await stripe.subscriptions.update(session.subscription, {
                metadata: session.metadata,
              });
              // Mettre à jour l'objet subscription local
              subscription.metadata = session.metadata;
            }

            userId = session.metadata?.userId || subscription.metadata?.userId;

            // Le webhook natif de Better Auth (customer.subscription.created,
            // souvent reçu avant) enregistre l'abonnement d'un client Stripe
            // rattaché à un utilisateur au nom de cet utilisateur
            // (referenceId = son id). Newbi n'a que des abonnements d'espace :
            // ce document empêchait d'enregistrer l'abonnement sur l'espace
            // (identifiant Stripe unique) ou captait ses mises à jour.
            if (userId) {
              const { mongoDb: mongoDbUser } = await import("./mongodb.js");
              const removed = await mongoDbUser
                .collection("subscription")
                .deleteMany({
                  stripeSubscriptionId: subscription.id,
                  referenceId: String(userId),
                });
              if (removed.deletedCount > 0) {
                console.log(
                  `🧹 [STRIPE WEBHOOK] Abonnement ${subscription.id} enregistré au nom de l'utilisateur ${userId} : remplacé par celui de l'espace`,
                );
              }
            }

            // Vérifier si c'est une nouvelle organisation
            const isNewOrg = session.metadata?.isNewOrganization === "true";

            console.log(
              `🔍 [STRIPE WEBHOOK] isNewOrg: ${isNewOrg}, userId: ${userId}`,
            );

            if (isNewOrg) {
              console.log(
                "🆕 [STRIPE WEBHOOK] Nouvelle organisation détectée, création via shared utility...",
              );

              if (!userId) {
                console.error(
                  "❌ [STRIPE WEBHOOK] userId manquant dans les metadata",
                );
                break;
              }

              const { mongoDb } = await import("./mongodb.js");
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              const { ObjectId } = require("mongodb");

              // Récupérer les données volumineuses depuis MongoDB
              let pendingOrgData = null;
              const pendingOrgDataId = session.metadata?.pendingOrgDataId;
              if (pendingOrgDataId) {
                try {
                  pendingOrgData = await mongoDb
                    .collection("pending_org_data")
                    .findOne({ _id: new ObjectId(pendingOrgDataId) });
                  console.log(
                    `✅ [STRIPE WEBHOOK] Données pendantes récupérées: ${pendingOrgDataId}`,
                  );
                } catch (e) {
                  console.warn(
                    `⚠️ [STRIPE WEBHOOK] Données pendantes non trouvées: ${pendingOrgDataId}`,
                    e.message,
                  );
                }
              }

              // ✅ Utiliser la shared utility pour la création idempotente
              const { createOrganizationWithSubscription } =
                await import("./org-creation.js");

              const creationResult = await createOrganizationWithSubscription({
                mongoDb,
                userId,
                orgData: {
                  companyName:
                    session.metadata?.companyName ||
                    session.metadata?.orgName ||
                    "Mon entreprise",
                  orgName: session.metadata?.orgName || "Mon entreprise",
                  siret: session.metadata?.siret || "",
                  siren: session.metadata?.siren || "",
                  employeeCount: session.metadata?.employeeCount || "",
                  orgType: session.metadata?.orgType || "business",
                  legalForm: session.metadata?.legalForm || "",
                  addressStreet: session.metadata?.addressStreet || "",
                  addressCity: session.metadata?.addressCity || "",
                  addressZipCode: session.metadata?.addressZipCode || "",
                  addressCountry: session.metadata?.addressCountry || "France",
                  activitySector: session.metadata?.activitySector || "",
                  activityCategory: session.metadata?.activityCategory || "",
                },
                subscriptionInfo: subscription,
                sessionMetadata: session.metadata || {},
                pendingOrgData,
                pendingOrgDataId,
              });

              referenceId = creationResult.organizationId;
              console.log(
                `✅ [STRIPE WEBHOOK] Organisation traitée via shared utility: ${referenceId}`,
              );

              // Les métadonnées du checkout portent l'ancien espace actif :
              // on y inscrit le nouvel espace pour les synchros suivantes.
              const { stampSubscriptionOrganization } =
                await import("./org-creation.js");
              await stampSubscriptionOrganization(
                stripe,
                subscription,
                referenceId,
              );

              // Ne pas continuer vers la création d'abonnement normale
              break;
            } else {
              referenceId =
                session.metadata?.referenceId ||
                subscription.metadata?.referenceId ||
                session.metadata?.organizationId;
            }
          }

          if (!referenceId) {
            console.error(`❌ [STRIPE WEBHOOK] referenceId manquant`);
            break;
          }

          try {
            // Utiliser MongoDB directement au lieu de l'adapter
            const { mongoDb } = await import("./mongodb.js");

            // Vérifier aussi si le stripeSubscriptionId existe (pour une autre org)
            const existingSubByStripeId = await mongoDb
              .collection("subscription")
              .findOne({
                stripeSubscriptionId: subscription.id,
              });

            // Abonnement remplacé lors d'un changement de payeur (cabinet ou
            // client) : un événement en retard ne doit pas reprendre la place
            // de celui qui l'a remplacé
            if (existingSubByStripeId?.replacedOrganizationId) {
              console.log(
                `ℹ️ [STRIPE WEBHOOK] Abonnement ${subscription.id} remplacé (changement de payeur) : événement ignoré`,
              );
              break;
            }

            // Document de l'espace : celui de cet abonnement s'il existe (un
            // espace peut avoir gardé un ancien document), sinon le plus récent
            const existingSubForOrg =
              existingSubByStripeId?.referenceId === referenceId
                ? existingSubByStripeId
                : await mongoDb
                    .collection("subscription")
                    .findOne(
                      { referenceId: referenceId },
                      { sort: { updatedAt: -1 } },
                    );

            console.log(`🔍 [STRIPE WEBHOOK] Recherche abonnement:`);
            console.log(`   - referenceId: ${referenceId}`);
            console.log(`   - stripeSubscriptionId: ${subscription.id}`);
            console.log(
              `   - Abonnement existant pour cette org: ${existingSubForOrg ? "OUI" : "NON"}`,
            );
            console.log(
              `   - Abonnement existant avec ce stripeId: ${existingSubByStripeId ? "OUI (org: " + existingSubByStripeId.referenceId + ")" : "NON"}`,
            );

            // Période en cours : sur l'abonnement (API Stripe < 2025-03) ou
            // sur sa première ligne (abonnement relu avec une version récente)
            const periodItem = subscription.items?.data?.[0];
            const periodStartUnix =
              subscription.current_period_start ??
              periodItem?.current_period_start;
            const periodEndUnix =
              subscription.current_period_end ?? periodItem?.current_period_end;
            const subscriptionPeriod = {
              start: periodStartUnix
                ? new Date(periodStartUnix * 1000)
                : new Date(),
              end: periodEndUnix ? new Date(periodEndUnix * 1000) : null,
            };

            if (
              existingSubForOrg &&
              existingSubForOrg.stripeSubscriptionId === subscription.id
            ) {
              // Même abonnement, même org -> mise à jour
              console.log(
                `✅ [STRIPE WEBHOOK] Abonnement existe déjà pour cette org, mise à jour`,
              );
              await mongoDb.collection("subscription").updateOne(
                { _id: existingSubForOrg._id },
                {
                  $set: {
                    status: subscription.status,
                    plan: await planDeLAbonnement(subscription, {
                      parDefaut: existingSubForOrg.plan,
                    }),
                    currentPeriodStart: subscriptionPeriod.start,
                    currentPeriodEnd: subscriptionPeriod.end,
                    periodStart: subscriptionPeriod.start,
                    periodEnd: subscriptionPeriod.end,
                    updatedAt: new Date(),
                  },
                },
              );

              // ✅ Désactiver le trial si passage de trialing à active
              if (
                subscription.status === "active" &&
                existingSubForOrg.status === "trialing"
              ) {
                try {
                  // eslint-disable-next-line @typescript-eslint/no-require-imports
                  const { ObjectId } = require("mongodb");
                  await mongoDb.collection("organization").updateOne(
                    { _id: new ObjectId(referenceId) },
                    {
                      $set: {
                        isTrialActive: false,
                        hasUsedTrial: true,
                        updatedAt: new Date(),
                      },
                    },
                  );
                  console.log(
                    `✅ [STRIPE WEBHOOK] Trial désactivé après upgrade pour l'organisation ${referenceId}`,
                  );
                } catch (trialError) {
                  console.warn(
                    `⚠️ [STRIPE WEBHOOK] Erreur désactivation trial:`,
                    trialError.message,
                  );
                }
              }
            } else if (existingSubForOrg) {
              // L'org a déjà un abonnement avec un autre stripeSubscriptionId -> remplacer
              console.log(
                `🔄 [STRIPE WEBHOOK] L'org a un ancien abonnement, remplacement par le nouveau`,
              );
              // Abonnement pris par le client pendant la dernière période
              // payée par son cabinet : premier prélèvement à sa fin
              const deferredByCabinet =
                subscription.metadata?.payerHandover === "from_manager" &&
                subscription.status === "trialing" &&
                subscription.trial_end;
              await mongoDb.collection("subscription").updateOne(
                { _id: existingSubForOrg._id },
                {
                  $set: {
                    stripeSubscriptionId: subscription.id,
                    stripeCustomerId: subscription.customer,
                    status: subscription.status,
                    cancelAtPeriodEnd:
                      subscription.cancel_at_period_end || false,
                    paidByAccountManagerId: null,
                    billingStartsAt: deferredByCabinet
                      ? new Date(subscription.trial_end * 1000)
                      : null,
                    plan: await planDeLAbonnement(subscription, {
                      parDefaut: existingSubForOrg.plan,
                    }),
                    currentPeriodStart: subscriptionPeriod.start,
                    currentPeriodEnd: subscriptionPeriod.end,
                    periodStart: subscriptionPeriod.start,
                    periodEnd: subscriptionPeriod.end,
                    updatedAt: new Date(),
                  },
                },
              );

              // L'abonnement remplacé court encore (dernière période payée
              // par le cabinet) : ses événements doivent retrouver un document
              if (
                existingSubForOrg.stripeSubscriptionId &&
                ["active", "trialing", "past_due", "unpaid"].includes(
                  existingSubForOrg.status,
                )
              ) {
                const { archiveReplacedSubscription } =
                  await import("./manager-billing.js");
                await archiveReplacedSubscription(
                  mongoDb,
                  existingSubForOrg,
                  subscription.id,
                );
              }
            } else {
              console.log(`✅ [STRIPE WEBHOOK] Création nouvel abonnement`);

              // Récupérer le priceId depuis l'abonnement Stripe
              const priceId = subscription.items?.data?.[0]?.price?.id;
              console.log(`📋 [STRIPE WEBHOOK] PriceId: ${priceId}`);
              console.log(`📋 [STRIPE WEBHOOK] Subscription data:`, {
                current_period_start: subscription.current_period_start,
                current_period_end: subscription.current_period_end,
                status: subscription.status,
              });

              // Récupérer les infos du price
              // eslint-disable-next-line @typescript-eslint/no-unused-vars
              const priceData = subscription.items?.data?.[0]?.price;

              // Offre lue dans le prix payé (la métadonnée planName ne sert
              // que pour un prix inconnu)
              const planName = await planDeLAbonnement(subscription, {
                parDefaut: "freelance",
              });
              console.log(`📋 [STRIPE WEBHOOK] Plan détecté: ${planName}`);

              const subscriptionData = {
                plan: planName, // ✅ Nom correct du champ Better Auth (pas "planName")
                referenceId: referenceId,
                stripeCustomerId: subscription.customer,
                status: subscription.status,
                seats: 1, // ✅ Champ obligatoire Better Auth
                cancelAtPeriodEnd: subscription.cancel_at_period_end || false,
                periodEnd: subscription.current_period_end
                  ? new Date(subscription.current_period_end * 1000)
                  : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                periodStart: subscription.current_period_start
                  ? new Date(subscription.current_period_start * 1000)
                  : new Date(),
                stripeSubscriptionId: subscription.id,
                currentPeriodEnd: subscription.current_period_end
                  ? new Date(subscription.current_period_end * 1000)
                  : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                currentPeriodStart: subscription.current_period_start
                  ? new Date(subscription.current_period_start * 1000)
                  : new Date(),
              };

              console.log(
                `📋 [STRIPE WEBHOOK] Données abonnement:`,
                JSON.stringify(subscriptionData, null, 2),
              );

              // ✅ Utiliser MongoDB directement pour créer l'abonnement
              // Générer un ID unique pour Better Auth
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              const { ObjectId } = require("mongodb");
              const newId = new ObjectId();

              await mongoDb.collection("subscription").insertOne({
                _id: newId,
                id: newId.toString(), // Better Auth utilise ce champ comme identifiant
                ...subscriptionData,
                createdAt: new Date(),
                updatedAt: new Date(),
              });

              console.log(
                `✅ [STRIPE WEBHOOK] Abonnement créé avec id: ${newId.toString()}`,
              );

              // ✅ Gérer le statut trial de l'organisation et marquer onboarding comme complété
              if (referenceId) {
                try {
                  // Vérifier si c'est un flux onboarding
                  const isOnboarding =
                    subscription.metadata?.isOnboarding === "true" ||
                    (event.type === "checkout.session.completed" &&
                      event.data.object?.metadata?.isOnboarding === "true");

                  if (subscription.status === "trialing") {
                    // PATTERN A : si cette sub est une conversion du trial
                    // maison, on désactive le trial maison immédiatement
                    // pour débloquer les features payantes. La sub reste en
                    // `trialing` côté Stripe jusqu'à `trial_end` (date de
                    // fin du trial maison) — aucune facturation avant.
                    const isConvertedFromAppTrial =
                      subscription.metadata?.convertedFromAppTrial === "true";

                    if (isConvertedFromAppTrial) {
                      const billingStartsAt = subscription.trial_end
                        ? new Date(subscription.trial_end * 1000)
                        : null;

                      const updateData = {
                        isTrialActive: false,
                        hasUsedTrial: true,
                        stripeTrialActive: false,
                        // Marqueur pour le safety net dans subscription.deleted :
                        // si l'utilisateur annule avant cette date, on restaure
                        // le trial maison.
                        convertedTrialBillingStartsAt: billingStartsAt
                          ? billingStartsAt.toISOString()
                          : null,
                        updatedAt: new Date(),
                      };

                      if (isOnboarding) {
                        updateData.onboardingCompleted = true;
                      }

                      const orgUpdateResult = await mongoDb
                        .collection("organization")
                        .updateOne(
                          { _id: new ObjectId(referenceId) },
                          { $set: updateData },
                        );
                      if (orgUpdateResult.modifiedCount > 0) {
                        console.log(
                          `✅ [STRIPE WEBHOOK] Pattern A — Trial maison converti pour ${referenceId}. Features payantes débloquées. Première facturation: ${billingStartsAt ? billingStartsAt.toLocaleDateString("fr-FR") : "inconnue"}`,
                        );
                      }
                    } else {
                      // Comportement legacy : trial Stripe natif → activer
                      // le trial maison pour cohérence d'UI/gating.
                      const trialEnd = subscription.trial_end
                        ? new Date(subscription.trial_end * 1000)
                        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 jours par défaut

                      const updateData = {
                        isTrialActive: true,
                        trialStartDate: new Date().toISOString(),
                        trialEndDate: trialEnd.toISOString(),
                        stripeTrialActive: true, // Marquer que c'est un trial Stripe
                        updatedAt: new Date(),
                      };

                      // ✅ CORRECTION: Marquer onboardingCompleted si c'est un flux onboarding
                      if (isOnboarding) {
                        updateData.onboardingCompleted = true;
                      }

                      const orgUpdateResult = await mongoDb
                        .collection("organization")
                        .updateOne(
                          { _id: new ObjectId(referenceId) },
                          { $set: updateData },
                        );
                      if (orgUpdateResult.modifiedCount > 0) {
                        console.log(
                          `✅ [STRIPE WEBHOOK] Trial Stripe activé pour l'organisation ${referenceId} jusqu'au ${trialEnd.toLocaleDateString("fr-FR")}`,
                        );
                        if (isOnboarding) {
                          console.log(
                            `✅ [STRIPE WEBHOOK] onboardingCompleted défini à true pour org: ${referenceId}`,
                          );
                        }
                      }
                    }
                  } else if (subscription.status === "active") {
                    // Abonnement actif - Désactiver le trial
                    const updateData = {
                      isTrialActive: false,
                      hasUsedTrial: true,
                      stripeTrialActive: false,
                      updatedAt: new Date(),
                    };

                    // ✅ CORRECTION: Marquer onboardingCompleted si c'est un flux onboarding
                    if (isOnboarding) {
                      updateData.onboardingCompleted = true;
                    }

                    const orgUpdateResult = await mongoDb
                      .collection("organization")
                      .updateOne(
                        { _id: new ObjectId(referenceId) },
                        { $set: updateData },
                      );
                    if (orgUpdateResult.modifiedCount > 0) {
                      console.log(
                        `✅ [STRIPE WEBHOOK] Trial désactivé pour l'organisation ${referenceId}`,
                      );
                      if (isOnboarding) {
                        console.log(
                          `✅ [STRIPE WEBHOOK] onboardingCompleted défini à true pour org: ${referenceId}`,
                        );
                      }
                    }
                  }
                } catch (trialError) {
                  console.warn(
                    `⚠️ [STRIPE WEBHOOK] Erreur gestion trial:`,
                    trialError.message,
                  );
                }
              }

              // ✅ Meta CAPI + TikTok Events API : envoyer Lead si trial démarré
              if (subscription.status === "trialing") {
                let leadEmail = null;
                try {
                  const stripeForLead = new Stripe(
                    process.env.STRIPE_SECRET_KEY,
                    { apiVersion: "2024-04-10" },
                  );
                  const leadCustomer = await stripeForLead.customers.retrieve(
                    subscription.customer,
                  );
                  leadEmail = leadCustomer.email;
                } catch (customerError) {
                  console.warn(
                    `⚠️ [STRIPE WEBHOOK] Client introuvable pour Lead:`,
                    customerError.message,
                  );
                }
                try {
                  const { sendMetaConversion } = await loadMetaCapi();
                  await sendMetaConversion({
                    eventName: "Lead",
                    email: leadEmail,
                    value: 18,
                    currency: "EUR",
                  });
                } catch (metaError) {
                  console.warn(
                    `⚠️ [META CAPI] Erreur Lead:`,
                    metaError.message,
                  );
                }
                try {
                  const { sendTikTokEvent } = await loadTikTokEvents();
                  await sendTikTokEvent({
                    eventName: "Lead",
                    email: leadEmail,
                    externalId: referenceId,
                    value: 18,
                    currency: "EUR",
                  });
                } catch (tiktokError) {
                  console.warn(
                    `⚠️ [TIKTOK EVENTS] Erreur Lead:`,
                    tiktokError.message,
                  );
                }
              }

              // L'email de paiement avec facture PDF sera envoyé via le webhook invoice.payment_succeeded
              // Ne pas envoyer d'email ici pour éviter les doublons
              console.log(
                `ℹ️ [STRIPE WEBHOOK] Abonnement créé, email de paiement sera envoyé via invoice.payment_succeeded`,
              );
            }

            console.log(
              `✅ [STRIPE WEBHOOK] Abonnement traité avec succès pour org: ${referenceId}`,
            );
          } catch (error) {
            console.error(
              `❌ [STRIPE WEBHOOK] Erreur création/mise à jour abonnement:`,
              error,
            );
            console.error(`❌ [STRIPE WEBHOOK] Stack:`, error.stack);
          }
          break;

        case "customer.subscription.updated":
          // Décision audit/Lot 5 — déduplication explicite, alignée avec les
          // autres handlers. Sans cela, un replay du même event pouvait
          // ré-écrire la sub sans garde-fou.
          if (await isEventAlreadyProcessed(event.id, event.type)) {
            break;
          }

          const updatedSub = event.data.object;

          // Packs de stockage : nombre recopié pour le quota de l'API
          // (achat ou retrait depuis le site ou le portail Stripe)
          try {
            const { mongoDb: storageDb } = await import("./mongodb.js");
            const { syncStoragePacksFromStripe } =
              await import("./storage-packs.js");
            await syncStoragePacksFromStripe(storageDb, updatedSub, {
              deleted: false,
            });
          } catch (storageError) {
            console.error(
              "⚠️ [STRIPE WEBHOOK] Packs de stockage non recopiés:",
              storageError.message,
            );
          }

          try {
            // Import MongoDB directement
            const { mongoDb } = await import("./mongodb.js");
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { ObjectId } = require("mongodb");

            // Offre lue dans le prix payé (la métadonnée planName ne sert
            // que pour un prix inconnu)
            const newPlan = await planDeLAbonnement(updatedSub);

            const updateData = {
              status: updatedSub.status,
              currentPeriodStart: new Date(
                updatedSub.current_period_start * 1000,
              ),
              currentPeriodEnd: new Date(updatedSub.current_period_end * 1000),
              cancelAtPeriodEnd: updatedSub.cancel_at_period_end || false,
              updatedAt: new Date(),
            };

            if (newPlan) {
              updateData.plan = newPlan;
              console.log(
                `📋 [STRIPE WEBHOOK] Changement de plan détecté: ${newPlan}`,
              );
            }

            // Log si résiliation programmée
            if (updatedSub.cancel_at_period_end) {
              console.log(
                `🔔 [STRIPE WEBHOOK] Résiliation programmée pour la fin de période`,
              );
            }

            await mongoDb
              .collection("subscription")
              .updateOne(
                { stripeSubscriptionId: updatedSub.id },
                { $set: updateData },
              );

            // Baisse d'offre programmée appliquée par Stripe (phase suivante
            // du calendrier) : le changement n'est plus à venir
            if (newPlan) {
              await mongoDb.collection("subscription").updateOne(
                { stripeSubscriptionId: updatedSub.id, scheduledPlan: newPlan },
                {
                  $unset: {
                    scheduledPlan: 1,
                    scheduledIsAnnual: 1,
                    scheduledPlanAt: 1,
                    stripeScheduleId: 1,
                  },
                },
              );
            }

            // Reprise d'un client par son cabinet en attente du paiement
            if (
              updatedSub.metadata?.payerHandover === "from_client" &&
              ["active", "trialing"].includes(updatedSub.status)
            ) {
              await handleCabinetWebhook(updatedSub).catch((cabinetError) =>
                console.error(
                  `❌ [STRIPE WEBHOOK] Reprise par le cabinet non terminée:`,
                  cabinetError,
                ),
              );
            }

            // ✅ Gérer la fin du trial Stripe - Quand le statut passe de "trialing" à "active"
            // Récupérer l'abonnement existant pour voir l'ancien statut
            const existingSub = await mongoDb
              .collection("subscription")
              .findOne({ stripeSubscriptionId: updatedSub.id });

            if (
              existingSub?.referenceId &&
              !existingSub.replacedOrganizationId &&
              updatedSub.status === "active"
            ) {
              try {
                // Vérifier si l'organisation était en trial Stripe
                const org = await mongoDb
                  .collection("organization")
                  .findOne({ _id: new ObjectId(existingSub.referenceId) });

                if (org?.stripeTrialActive || org?.isTrialActive) {
                  // Le trial est terminé, désactiver
                  await mongoDb.collection("organization").updateOne(
                    { _id: new ObjectId(existingSub.referenceId) },
                    {
                      $set: {
                        isTrialActive: false,
                        hasUsedTrial: true,
                        stripeTrialActive: false,
                        updatedAt: new Date(),
                      },
                    },
                  );
                  console.log(
                    `✅ [STRIPE WEBHOOK] Trial terminé - Abonnement actif pour l'organisation ${existingSub.referenceId}`,
                  );
                }
              } catch (trialEndError) {
                console.warn(
                  `⚠️ [STRIPE WEBHOOK] Erreur fin de trial:`,
                  trialEndError.message,
                );
              }
            }

            console.log(
              `✅ [STRIPE WEBHOOK] Abonnement mis à jour avec succès${newPlan ? ` (plan: ${newPlan})` : ""}${updatedSub.cancel_at_period_end ? " (résiliation programmée)" : ""}`,
            );
          } catch (error) {
            console.error(
              `❌ [STRIPE WEBHOOK] Erreur mise à jour abonnement:`,
              error,
            );
            console.error(`❌ [STRIPE WEBHOOK] Stack:`, error.stack);
          }
          break;

        // Calendrier d'une baisse d'offre programmée retiré ou annulé hors
        // du site (tableau de bord Stripe) : plus de changement à venir
        case "subscription_schedule.released":
        case "subscription_schedule.canceled": {
          const scheduleId = event.data.object?.id;
          if (!scheduleId) break;
          try {
            const { mongoDb } = await import("./mongodb.js");
            await mongoDb.collection("subscription").updateMany(
              { stripeScheduleId: scheduleId },
              {
                $unset: {
                  scheduledPlan: 1,
                  scheduledIsAnnual: 1,
                  scheduledPlanAt: 1,
                  stripeScheduleId: 1,
                },
              },
            );
          } catch (scheduleError) {
            console.error(
              `❌ [STRIPE WEBHOOK] Changement d'offre programmé non effacé:`,
              scheduleError,
            );
          }
          break;
        }

        // Achat de crédits de prospection remboursé ou contesté : ses
        // crédits sortent du solde (sans effet sur les autres paiements).
        // Paiement d'abonnement remboursé ou contesté : commission
        // partenaire annulée. Opérations idempotentes : pas de
        // déduplication par événement.
        case "charge.refunded":
        case "charge.dispute.created": {
          try {
            const { mongoDb } = await import("./mongodb.js");
            const { handleProspectCreditsRefund } =
              await import("./prospect-credits.js");
            const refund = await handleProspectCreditsRefund(mongoDb, event);
            if (refund?.partial) {
              console.warn(
                `⚠️ [STRIPE WEBHOOK] Remboursement partiel d'un achat de ${refund.credits} crédits de prospection : crédits laissés, à traiter à la main`,
              );
            } else if (refund?.refunded) {
              console.log(
                `✅ [STRIPE WEBHOOK] Achat de ${refund.credits} crédits de prospection remboursé : crédits retirés du solde`,
              );
            }
          } catch (refundError) {
            console.error(
              `❌ [STRIPE WEBHOOK] Remboursement de crédits de prospection non traité:`,
              refundError,
            );
          }
          // Paiement d'abonnement remboursé ou contesté : la commission du
          // partenaire qui avait apporté ce client est annulée
          try {
            const { mongoDb } = await import("./mongodb.js");
            const { handlePartnerCommissionRefund } =
              await import("./partner-referral.js");
            const commission = await handlePartnerCommissionRefund(
              mongoDb,
              event,
            );
            if (commission?.wasPaid) {
              console.warn(
                `⚠️ [STRIPE WEBHOOK] Commission partenaire ${commission.commissionId} annulée alors qu'elle était déjà versée (paiement remboursé ou contesté) : solde du partenaire à vérifier`,
              );
            } else if (commission?.partial) {
              console.warn(
                `⚠️ [STRIPE WEBHOOK] Remboursement partiel : commission partenaire ${commission.commissionId} laissée, à traiter à la main`,
              );
            } else if (commission?.cancelled) {
              console.log(
                `✅ [STRIPE WEBHOOK] Commission partenaire ${commission.commissionId} annulée (paiement remboursé ou contesté)`,
              );
            }
          } catch (commissionError) {
            console.error(
              `❌ [STRIPE WEBHOOK] Commission partenaire non annulée:`,
              commissionError,
            );
          }
          break;
        }

        case "invoice.payment_failed":
          const failedInvoice = event.data.object;

          // ✅ Déduplication atomique avec MongoDB
          if (await isEventAlreadyProcessed(event.id, event.type)) {
            break;
          }

          try {
            // Import MongoDB directement
            const { mongoDb } = await import("./mongodb.js");

            // Mettre à jour le statut de l'abonnement
            const updateResult = await mongoDb
              .collection("subscription")
              .updateOne(
                { stripeSubscriptionId: failedInvoice.subscription },
                {
                  $set: {
                    status: "past_due",
                    paymentFailedAt: new Date(),
                    updatedAt: new Date(),
                  },
                },
              );

            if (updateResult.modifiedCount > 0) {
              console.log(
                `⚠️ [STRIPE WEBHOOK] Paiement échoué pour l'abonnement: ${failedInvoice.subscription}`,
              );

              // Récupérer les infos du client pour l'email
              try {
                const customer = await stripe.customers.retrieve(
                  failedInvoice.customer,
                );

                const amount = `${(failedInvoice.amount_due / 100).toFixed(2)}€`;
                const invoiceUrl = failedInvoice.hosted_invoice_url;

                // Envoyer l'email de relance
                const { sendPaymentFailedEmail } =
                  await import("./auth-utils.js");

                await sendPaymentFailedEmail({
                  to: customer.email,
                  customerName: customer.name || customer.email,
                  amount,
                  invoiceUrl,
                });

                console.log(
                  `✅ [STRIPE WEBHOOK] Email de paiement échoué envoyé à ${customer.email}`,
                );
              } catch (emailError) {
                console.error(
                  `❌ [STRIPE WEBHOOK] Erreur envoi email paiement échoué:`,
                  emailError,
                );
                // Ne pas bloquer le webhook si l'email échoue
              }
            }
          } catch (error) {
            console.error(`❌ [STRIPE WEBHOOK] Erreur paiement échoué:`, error);
          }
          break;

        case "customer.subscription.deleted":
          const deletedSub = event.data.object;

          // Packs de stockage : nombre recopié pour le quota de l'API
          // (achat ou retrait depuis le site ou le portail Stripe)
          try {
            const { mongoDb: storageDb } = await import("./mongodb.js");
            const { syncStoragePacksFromStripe } =
              await import("./storage-packs.js");
            await syncStoragePacksFromStripe(storageDb, deletedSub, {
              deleted: true,
            });
          } catch (storageError) {
            console.error(
              "⚠️ [STRIPE WEBHOOK] Packs de stockage non recopiés:",
              storageError.message,
            );
          }

          // ✅ Déduplication atomique avec MongoDB
          if (await isEventAlreadyProcessed(event.id, event.type)) {
            break;
          }

          try {
            // ✅ Utiliser MongoDB directement au lieu de l'adapter
            const { mongoDb: mongoDbDelete } = await import("./mongodb.js");

            await mongoDbDelete.collection("subscription").updateOne(
              { stripeSubscriptionId: deletedSub.id },
              {
                $set: {
                  status: "canceled",
                  updatedAt: new Date(),
                },
              },
            );
            console.log(`✅ [STRIPE WEBHOOK] Abonnement annulé avec succès`);

            // Abonnement arrêté parce que le payeur a changé (cabinet ou
            // client) : l'autre payeur a pris le relais, le client a reçu
            // l'e-mail du changement. Ni essai rouvert, ni e-mail de
            // résiliation.
            if (
              ["to_manager", "to_client"].includes(
                deletedSub.metadata?.payerHandover,
              )
            ) {
              console.log(
                `ℹ️ [STRIPE WEBHOOK] Abonnement remplacé (changement de payeur), pas d'e-mail de résiliation`,
              );
              break;
            }

            // PATTERN A — Safety net : si l'utilisateur annule une sub qui
            // était une conversion du trial maison ET avant la fin du trial
            // d'origine, on restaure le trial maison pour qu'il puisse
            // continuer à utiliser le produit jusqu'à `trial_end`.
            try {
              const wasConverted =
                deletedSub.metadata?.convertedFromAppTrial === "true";
              const trialEndMs = deletedSub.trial_end
                ? deletedSub.trial_end * 1000
                : null;
              if (wasConverted && trialEndMs && trialEndMs > Date.now()) {
                const orgId =
                  deletedSub.metadata?.organizationId ||
                  (
                    await mongoDbDelete
                      .collection("subscription")
                      .findOne({ stripeSubscriptionId: deletedSub.id })
                  )?.referenceId;
                if (orgId) {
                  // eslint-disable-next-line @typescript-eslint/no-require-imports
                  const { ObjectId } = require("mongodb");
                  await mongoDbDelete.collection("organization").updateOne(
                    { _id: new ObjectId(orgId) },
                    {
                      $set: {
                        isTrialActive: true,
                        trialEndDate: new Date(trialEndMs).toISOString(),
                        stripeTrialActive: false,
                        updatedAt: new Date(),
                      },
                      $unset: { convertedTrialBillingStartsAt: "" },
                    },
                  );
                  console.log(
                    `✅ [STRIPE WEBHOOK] Pattern A — Trial maison restauré pour ${orgId} (annulation avant facturation). Trial actif jusqu'au ${new Date(trialEndMs).toLocaleDateString("fr-FR")}`,
                  );
                }
              }
            } catch (restoreError) {
              console.warn(
                `⚠️ [STRIPE WEBHOOK] Pattern A — Échec restauration trial maison:`,
                restoreError.message,
              );
            }

            // Envoyer l'email de confirmation d'annulation
            try {
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
              const customer = await stripe.customers.retrieve(
                deletedSub.customer,
              );

              const { sendSubscriptionCancelledEmail } =
                await import("./auth-utils.js");

              const planName = deletedSub.metadata?.planName || "FREELANCE";
              const endDate = new Date(
                deletedSub.current_period_end * 1000,
              ).toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              });

              await sendSubscriptionCancelledEmail({
                to: customer.email,
                customerName: customer.name || customer.email,
                plan: planLabel(planName),
                endDate: endDate,
              });

              console.log(
                `✅ [STRIPE WEBHOOK] Email d'annulation envoyé à ${customer.email}`,
              );
            } catch (emailError) {
              console.error(
                `⚠️ [STRIPE WEBHOOK] Erreur envoi email annulation:`,
                emailError,
              );
              // Ne pas bloquer l'annulation si l'email échoue
            }
          } catch (error) {
            console.error(
              `❌ [STRIPE WEBHOOK] Erreur annulation abonnement:`,
              error,
            );
            console.error(`❌ [STRIPE WEBHOOK] Stack:`, error.stack);
          }
          break;

        case "customer.subscription.trial_will_end":
          // ⏰ Fin d'essai imminente (3 jours avant)
          const trialEndingSub = event.data.object;

          // ✅ Déduplication atomique avec MongoDB
          if (await isEventAlreadyProcessed(event.id, event.type)) {
            break;
          }

          console.log(
            `⏰ [STRIPE WEBHOOK] Fin d'essai imminente pour abonnement: ${trialEndingSub.id}`,
          );

          // Premier prélèvement reporté par un changement de payeur : ce
          // n'est pas un essai, l'e-mail de fin d'essai serait trompeur
          if (trialEndingSub.metadata?.payerHandover) {
            break;
          }

          try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

            // Récupérer les infos du client
            const trialCustomer = await stripe.customers.retrieve(
              trialEndingSub.customer,
            );

            // Récupérer le plan et le prix
            const trialPlanName = planLabel(
              trialEndingSub.metadata?.planName || "freelance",
            );

            // Formater la date de fin d'essai
            let trialEndDateFormatted = "Date non disponible";
            if (trialEndingSub.trial_end) {
              const trialEndTimestamp = trialEndingSub.trial_end * 1000;
              if (!isNaN(trialEndTimestamp) && trialEndTimestamp > 0) {
                trialEndDateFormatted = new Date(
                  trialEndTimestamp,
                ).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                });
              }
            }

            // Montant qui sera prélevé (« 17,99 € par mois »)
            const { formatTrialChargeAmount } =
              await import("./trial-email-amount.js");
            const trialAmount =
              formatTrialChargeAmount(trialEndingSub) ||
              "Montant non disponible";

            // Envoyer l'email de fin d'essai imminente
            const { sendTrialEndingEmail } = await import("./auth-utils.js");

            await sendTrialEndingEmail({
              to: trialCustomer.email,
              customerName: trialCustomer.name || trialCustomer.email,
              plan: trialPlanName,
              trialEndDate: trialEndDateFormatted,
              amount: trialAmount,
            });

            console.log(
              `✅ [STRIPE WEBHOOK] Email de fin d'essai imminente envoyé à ${trialCustomer.email} (plan: ${trialPlanName}, fin: ${trialEndDateFormatted}, montant: ${trialAmount})`,
            );
          } catch (trialEmailError) {
            console.error(
              `⚠️ [STRIPE WEBHOOK] Erreur envoi email fin d'essai:`,
              trialEmailError,
            );
            // Ne pas bloquer le webhook si l'email échoue
          }
          break;

        case "invoice.upcoming":
          // Facture à venir (7 jours avant le renouvellement)
          // ℹ️ Email de rappel de renouvellement DÉSACTIVÉ
          // On ne garde que l'email de confirmation de paiement (invoice.paid)
          console.log(
            `📅 [STRIPE WEBHOOK] Facture à venir - pas d'email de rappel envoyé (désactivé)`,
          );
          break;

        case "invoice.paid":
          // ⚠️ On utilise UNIQUEMENT invoice.paid (pas invoice.payment_succeeded)
          // car Stripe envoie les deux événements pour le même paiement, ce qui causait des emails en double
          const paidInvoice = event.data.object;

          // ✅ Déduplication atomique avec MongoDB
          if (await isEventAlreadyProcessed(event.id, event.type)) {
            break;
          }

          console.log(
            `💰 [STRIPE WEBHOOK] Paiement facture réussi: ${paidInvoice.id}, billing_reason: ${paidInvoice.billing_reason}`,
          );

          // Commission du partenaire qui a apporté ce client (programme
          // partenaire), indépendante des e-mails ci-dessous
          try {
            const { recordPartnerCommission } =
              await import("./partner-referral.js");
            const { mongoDb } = await import("./mongodb.js");
            let subscriptionForCommission = null;
            if (paidInvoice.subscription && paidInvoice.amount_paid > 0) {
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              const stripeClient = require("stripe")(
                process.env.STRIPE_SECRET_KEY,
              );
              subscriptionForCommission = await stripeClient.subscriptions
                .retrieve(paidInvoice.subscription)
                .catch(() => null);
            }
            await recordPartnerCommission({
              mongoDb,
              invoice: paidInvoice,
              subscription: subscriptionForCommission,
            });
          } catch (commissionError) {
            console.error(
              "❌ [STRIPE WEBHOOK] Commission partenaire:",
              commissionError?.message,
            );
          }

          try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

            // Récupérer les infos du client
            const customer = await stripe.customers.retrieve(
              paidInvoice.customer,
            );

            // Récupérer l'abonnement pour avoir le nom du plan
            let planName = planLabel("freelance");
            let nextRenewalDate = "Date non disponible";
            let subscription = null;

            if (paidInvoice.subscription) {
              subscription = await stripe.subscriptions.retrieve(
                paidInvoice.subscription,
              );
              planName = planLabel(
                subscription.metadata?.planName || "freelance",
              );

              // Formater la date de prochain renouvellement avec vérification
              if (subscription.current_period_end) {
                const renewalTimestamp = subscription.current_period_end * 1000;
                if (!isNaN(renewalTimestamp) && renewalTimestamp > 0) {
                  nextRenewalDate = new Date(
                    renewalTimestamp,
                  ).toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  });
                }
              }
            }

            // ✅ DÉTECTION DÉBUT D'ESSAI
            // Si c'est une création d'abonnement ET que l'abonnement est en période d'essai,
            // on envoie l'email de bienvenue essai au lieu de la confirmation de paiement
            const isTrialStart =
              paidInvoice.billing_reason === "subscription_create" &&
              subscription?.status === "trialing";

            // Premier prélèvement reporté par un changement de payeur : pas
            // d'e-mail « essai commencé » (le client a reçu celui du
            // changement, le cabinet l'a vu dans son espace)
            if (isTrialStart && subscription?.metadata?.payerHandover) {
              break;
            }

            if (isTrialStart) {
              // Formater la date de fin d'essai
              let trialEndDate = "Date non disponible";
              if (subscription.trial_end) {
                const trialEndTimestamp = subscription.trial_end * 1000;
                if (!isNaN(trialEndTimestamp) && trialEndTimestamp > 0) {
                  trialEndDate = new Date(trialEndTimestamp).toLocaleDateString(
                    "fr-FR",
                    {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    },
                  );
                }
              }

              // Durée de l'essai (sauf essai sans carte repris par un
              // abonnement : « Pattern A », la durée n'aurait pas de sens) et
              // montant prélevé ensuite
              const { formatTrialChargeAmount } =
                await import("./trial-email-amount.js");
              const startedTrialDays =
                subscription.metadata?.convertedFromAppTrial !== "true" &&
                subscription.trial_start &&
                subscription.trial_end
                  ? Math.round(
                      (subscription.trial_end - subscription.trial_start) /
                        (24 * 60 * 60),
                    )
                  : null;

              // Envoyer l'email de début d'essai
              const { sendTrialStartedEmail } = await import("./auth-utils.js");

              await sendTrialStartedEmail({
                to: customer.email,
                customerName: customer.name || customer.email,
                plan: planName,
                trialEndDate,
                trialDays: startedTrialDays || null,
                amount: formatTrialChargeAmount(subscription),
              });

              console.log(
                `🎉 [STRIPE WEBHOOK] Email de début d'essai envoyé à ${customer.email} (plan: ${planName}, fin: ${trialEndDate})`,
              );
              break; // Sortir, ne pas envoyer l'email de paiement
            }

            // Formater les données
            const amount = `${(paidInvoice.amount_paid / 100).toFixed(2)}€`;
            const invoiceNumber = paidInvoice.number || paidInvoice.id;

            // Formater la date de paiement avec vérification
            let paymentDate = new Date().toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "long",
              year: "numeric",
            });

            if (paidInvoice.status_transitions?.paid_at) {
              const paidTimestamp =
                paidInvoice.status_transitions.paid_at * 1000;
              if (!isNaN(paidTimestamp) && paidTimestamp > 0) {
                paymentDate = new Date(paidTimestamp).toLocaleDateString(
                  "fr-FR",
                  {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  },
                );
              }
            }

            // URL du PDF de la facture (généré automatiquement par Stripe)
            const invoicePdfUrl = paidInvoice.invoice_pdf;

            // Récupérer l'URL du reçu Stripe via le charge
            let receiptUrl = null;
            try {
              if (paidInvoice.charge) {
                const charge = await stripe.charges.retrieve(
                  paidInvoice.charge,
                );
                receiptUrl = charge.receipt_url;
                console.log(
                  `🧾 [STRIPE WEBHOOK] Reçu Stripe trouvé: ${receiptUrl}`,
                );
              } else if (paidInvoice.payment_intent) {
                const paymentIntent = await stripe.paymentIntents.retrieve(
                  paidInvoice.payment_intent,
                );
                if (paymentIntent.latest_charge) {
                  const charge = await stripe.charges.retrieve(
                    paymentIntent.latest_charge,
                  );
                  receiptUrl = charge.receipt_url;
                  console.log(
                    `🧾 [STRIPE WEBHOOK] Reçu Stripe trouvé via payment_intent: ${receiptUrl}`,
                  );
                }
              }
            } catch (receiptError) {
              console.warn(
                `⚠️ [STRIPE WEBHOOK] Impossible de récupérer le reçu:`,
                receiptError.message,
              );
            }

            // Envoyer l'email avec la facture et le reçu en pièce jointe
            const { sendPaymentSucceededEmail } =
              await import("./auth-utils.js");

            await sendPaymentSucceededEmail({
              to: customer.email,
              customerName: customer.name || customer.email,
              plan: planName,
              amount,
              invoiceNumber,
              paymentDate,
              nextRenewalDate,
              invoicePdfUrl,
              receiptUrl,
            });

            console.log(
              `✅ [STRIPE WEBHOOK] Email de paiement réussi envoyé à ${customer.email} avec facture PDF${receiptUrl ? " et reçu" : ""}`,
            );

            // ✅ Meta CAPI : envoyer Purchase pour le premier paiement (pas les renouvellements)
            if (paidInvoice.billing_reason !== "subscription_cycle") {
              try {
                const { sendMetaConversion } = await loadMetaCapi();
                await sendMetaConversion({
                  eventName: "Purchase",
                  email: customer.email,
                  value: paidInvoice.amount_paid / 100,
                  currency: (paidInvoice.currency || "eur").toUpperCase(),
                });
              } catch (metaError) {
                console.warn(
                  `⚠️ [META CAPI] Erreur Purchase:`,
                  metaError.message,
                );
              }
              // ✅ TikTok Events API : CompletePayment (équivalent Purchase)
              try {
                const { sendTikTokEvent } = await loadTikTokEvents();
                await sendTikTokEvent({
                  eventName: "Purchase",
                  email: customer.email,
                  value: paidInvoice.amount_paid / 100,
                  currency: (paidInvoice.currency || "eur").toUpperCase(),
                });
              } catch (tiktokError) {
                console.warn(
                  `⚠️ [TIKTOK EVENTS] Erreur CompletePayment:`,
                  tiktokError.message,
                );
              }
            }
          } catch (emailError) {
            console.error(
              `⚠️ [STRIPE WEBHOOK] Erreur envoi email paiement réussi:`,
              emailError,
            );
            // Ne pas bloquer le webhook si l'email échoue
          }
          break;

        case "invoice.created":
        case "invoice.finalized":
          console.log(`📄 [STRIPE WEBHOOK] Facture créée/finalisée`);
          // Ces événements sont informatifs
          break;

        case "customer.discount.created":
          console.log(`🎁 [STRIPE WEBHOOK] Réduction appliquée`);
          break;

        case "payment_intent.succeeded":
          console.log(`✅ [STRIPE WEBHOOK] Paiement réussi`);
          break;

        default:
          console.log(`⚠️ [STRIPE WEBHOOK] Événement non géré: ${event.type}`);
      }
    } catch (error) {
      console.error(`❌ [STRIPE WEBHOOK] Erreur globale:`, error);
      console.error(`❌ [STRIPE WEBHOOK] Stack:`, error.stack);
    }
  },
});

// Configuration du plugin Organization
/**
 * Synchronise les sièges Stripe d'une organisation côté SERVEUR.
 *
 * Déclenché par les organizationHooks de Better Auth → couvre TOUS les clients
 * (web, mobile, API) de façon uniforme, contrairement aux appels existants qui
 * étaient codés uniquement dans le JS du web.
 *
 * Idempotent : `syncSeatsAfterInvitationAccepted` recompte le nombre ABSOLU de
 * sièges facturables et ne touche Stripe que si la quantité a changé. Les appels
 * web existants (/api/billing/sync-seats, route d'acceptation) restent donc
 * valides — au pire ils tombent sur un no-op. Ne throw jamais pour ne pas
 * bloquer l'opération membre en cours si Stripe est indisponible.
 *
 * L'adapter est récupéré comme dans les routes existantes (auth.options.database).
 * L'import est dynamique pour éviter une dépendance circulaire avec auth.js.
 */
async function syncOrgSeatsSafe(organizationId, context) {
  if (!organizationId) return;
  try {
    const { seatSyncService } = await import("../services/seatSyncService.js");
    const { auth } = await import("./auth.js");
    const adapter = auth.options.database;
    await seatSyncService.syncSeatsAfterInvitationAccepted(
      organizationId,
      adapter,
    );
    console.log(
      `✅ [ORG HOOK] Sièges synchronisés (${context}) pour org ${organizationId}`,
    );
  } catch (error) {
    console.error(
      `⚠️ [ORG HOOK] Échec synchro sièges (${context}) pour org ${organizationId}:`,
      error?.message || error,
    );
  }
}

export const organizationPlugin = organization({
  allowUserToCreateOrganization: true,
  organizationLimit: 5,
  // Limite fixe élevée - la vraie vérification se fait dans canInviteMember()
  // Better Auth a des problèmes avec les limites dynamiques async
  membershipLimit: 200,
  creatorRole: "owner",
  // Rôles prédéfinis (Super admin, Administrateur, Éditeur, Membre,
  // Comptable) + rôles personnalisés de chaque espace (collection
  // organizationRole, écrite par l'API). Sans `roles`, Better Auth refusait
  // « viewer » et « accountant » (ROLE_NOT_FOUND). Les routes de création de
  // rôle de Better Auth sont fermées dans auth-hooks.js.
  ac: organizationAc,
  roles: organizationRoles,
  dynamicAccessControl: {
    enabled: true,
  },
  schema: {
    organization: {
      additionalFields: {
        // Company basic information
        companyName: {
          type: "string",
          input: true,
          required: false,
        },
        // Nom commercial (affiché sur les documents si showCommercialName est activé)
        commercialName: {
          type: "string",
          input: true,
          required: false,
        },
        companyEmail: {
          type: "string",
          input: true,
          required: false,
        },
        companyPhone: {
          type: "string",
          input: true,
          required: false,
        },
        website: {
          type: "string",
          input: true,
          required: false,
        },
        logo: {
          type: "string",
          input: true,
          required: false,
        },
        // Customization
        customColor: {
          type: "string",
          input: true,
          required: false,
        },
        customIcon: {
          type: "string",
          input: true,
          required: false,
        },
        // Legal information
        siret: {
          type: "string",
          input: true,
          required: false,
        },
        vatNumber: {
          type: "string",
          input: true,
          required: false,
        },
        rcs: {
          type: "string",
          input: true,
          required: false,
        },
        legalForm: {
          type: "string",
          input: true,
          required: false,
        },
        capitalSocial: {
          type: "string",
          input: true,
          required: false,
        },
        fiscalRegime: {
          type: "string",
          input: true,
          required: false,
        },
        activityCategory: {
          type: "string",
          input: true,
          required: false,
        },
        isVatSubject: {
          type: "boolean",
          input: true,
          required: false,
        },
        vatFranchise: {
          type: "boolean",
          input: true,
          required: false,
        },
        hasCommercialActivity: {
          type: "boolean",
          input: true,
          required: false,
        },
        vatRegime: {
          type: "string",
          input: true,
          required: false,
        },
        vatFrequency: {
          type: "string",
          input: true,
          required: false,
        },
        vatMode: {
          type: "string",
          input: true,
          required: false,
        },
        fiscalYearStartDate: {
          type: "string",
          input: true,
          required: false,
        },
        fiscalYearEndDate: {
          type: "string",
          input: true,
          required: false,
        },
        // Micro-entrepreneur : périodicité des déclarations de chiffre
        // d'affaires à l'Urssaf (« mensuel » ou « trimestriel »), lue par le
        // calendrier des échéances fiscales
        microDeclarationFrequency: {
          type: "string",
          input: true,
          required: false,
        },
        // Micro-entrepreneur, lus par la page Déclaration Urssaf : nature de
        // l'activité (case du formulaire et taux), ACRE (« oui »/« non ») et
        // début d'activité, versement libératoire (« oui »/« non »)
        microActivity: {
          type: "string",
          input: true,
          required: false,
        },
        microAcre: {
          type: "string",
          input: true,
          required: false,
        },
        microActivityStartDate: {
          type: "string",
          input: true,
          required: false,
        },
        microIncomeTaxWithholding: {
          type: "string",
          input: true,
          required: false,
        },
        // Address information (flattened)
        addressStreet: {
          type: "string",
          input: true,
          required: false,
        },
        addressCity: {
          type: "string",
          input: true,
          required: false,
        },
        addressZipCode: {
          type: "string",
          input: true,
          required: false,
        },
        addressCountry: {
          type: "string",
          input: true,
          required: false,
        },
        // Bank details (flattened)
        bankName: {
          type: "string",
          input: true,
          required: false,
        },
        bankIban: {
          type: "string",
          input: true,
          required: false,
        },
        bankBic: {
          type: "string",
          input: true,
          required: false,
        },
        // Document appearance settings (global defaults)
        documentTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        documentHeaderTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        documentHeaderBgColor: {
          type: "string",
          input: true,
          required: false,
        },
        // Per-document-type appearance settings
        quoteTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        quoteHeaderTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        quoteHeaderBgColor: {
          type: "string",
          input: true,
          required: false,
        },
        invoiceTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        invoiceHeaderTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        invoiceHeaderBgColor: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderHeaderTextColor: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderHeaderBgColor: {
          type: "string",
          input: true,
          required: false,
        },
        // Document notes settings
        documentHeaderNotes: {
          type: "string",
          input: true,
          required: false,
        },
        documentFooterNotes: {
          type: "string",
          input: true,
          required: false,
        },
        documentTermsAndConditions: {
          type: "string",
          input: true,
          required: false,
        },
        // Notes séparées pour les devis
        quoteHeaderNotes: {
          type: "string",
          input: true,
          required: false,
        },
        quoteFooterNotes: {
          type: "string",
          input: true,
          required: false,
        },
        quoteTermsAndConditions: {
          type: "string",
          input: true,
          required: false,
        },
        // Notes séparées pour les factures
        invoiceHeaderNotes: {
          type: "string",
          input: true,
          required: false,
        },
        invoiceFooterNotes: {
          type: "string",
          input: true,
          required: false,
        },
        invoiceTermsAndConditions: {
          type: "string",
          input: true,
          required: false,
        },
        // Notes séparées pour les bons de commande
        purchaseOrderHeaderNotes: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderFooterNotes: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderTermsAndConditions: {
          type: "string",
          input: true,
          required: false,
        },
        // Annexes PDF par défaut (JSON { key, fileName, size, pageCount }),
        // ajoutées à la fin du PDF des nouveaux documents
        quoteAnnex: {
          type: "string",
          input: true,
          required: false,
        },
        invoiceAnnex: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderAnnex: {
          type: "string",
          input: true,
          required: false,
        },
        // Bank details display setting
        showBankDetails: {
          type: "boolean",
          input: true,
          required: false,
        },
        // Nom affiché dans les coordonnées bancaires des documents
        // ("companyName" ou "fullName", pour les EI / auto-entrepreneurs)
        beneficiaryNameType: {
          type: "string",
          input: true,
          required: false,
        },
        // Noms du menu choisis par l'espace (JSON { [adresse ou group:id]: nom },
        // voir src/lib/navigation-labels.js)
        navigationLabels: {
          type: "string",
          input: true,
          required: false,
        },
        // Commercial name display setting (devis, factures, bons de commande, avoirs)
        showCommercialName: {
          type: "boolean",
          input: true,
          required: false,
        },
        // Activité réglementée
        isRegulatedActivity: {
          type: "boolean",
          input: true,
          required: false,
        },
        professionalTitle: {
          type: "string",
          input: true,
          required: false,
        },
        regulatoryBody: {
          type: "string",
          input: true,
          required: false,
        },
        professionalNumber: {
          type: "string",
          input: true,
          required: false,
        },
        decennialInsurance: {
          type: "string",
          input: true,
          required: false,
        },
        professionalLiabilityInsurance: {
          type: "string",
          input: true,
          required: false,
        },
        // Client position in PDF
        invoiceClientPositionRight: {
          type: "boolean",
          input: true,
          required: false,
        },
        quoteClientPositionRight: {
          type: "boolean",
          input: true,
          required: false,
        },
        purchaseOrderClientPositionRight: {
          type: "boolean",
          input: true,
          required: false,
        },
        // Préfixes de numérotation
        invoicePrefix: {
          type: "string",
          input: true,
          required: false,
        },
        quotePrefix: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderPrefix: {
          type: "string",
          input: true,
          required: false,
        },
        // Numéros de départ personnalisés
        invoiceStartNumber: {
          type: "string",
          input: true,
          required: false,
        },
        quoteStartNumber: {
          type: "string",
          input: true,
          required: false,
        },
        purchaseOrderStartNumber: {
          type: "string",
          input: true,
          required: false,
        },
        // Numérotation séquentielle continue (indépendante du préfixe)
        invoiceAutoNumbering: {
          type: "boolean",
          input: true,
          required: false,
        },
        quoteAutoNumbering: {
          type: "boolean",
          input: true,
          required: false,
        },
        purchaseOrderAutoNumbering: {
          type: "boolean",
          input: true,
          required: false,
        },
        // Organization type (business or accounting_firm)
        organizationType: {
          type: "string",
          input: true,
          required: false,
        },
        // Onboarding completion status. Écrit par le serveur seulement (fin
        // d'onboarding après vérification de l'abonnement, webhook Stripe,
        // création d'organisation) : `input: false` empêche un client de le
        // poser lui-même via /api/auth/organization/update ou /create et de
        // sauter ainsi l'inscription (SIRET, carte).
        onboardingCompleted: {
          type: "boolean",
          input: false,
          required: false,
        },
        // SIREN number
        siren: {
          type: "string",
          input: true,
          required: false,
        },
        // Preuve de vérification du SIRET au registre. Écrite par le serveur
        // seulement (`input: false` : ignorée si un client l'envoie), à la fin
        // de l'onboarding ou par `beforeUpdateOrganization` ci-dessous. La
        // déclarer ici est nécessaire pour que Better Auth l'enregistre.
        siretVerifiedAt: {
          type: "date",
          input: false,
          required: false,
        },
        siretVerificationSource: {
          type: "string",
          input: false,
          required: false,
        },
        denominationUniteLegale: {
          type: "string",
          input: false,
          required: false,
        },
        activitePrincipale: {
          type: "string",
          input: false,
          required: false,
        },
        dateCreationUniteLegale: {
          type: "string",
          input: false,
          required: false,
        },
        // Activity sector
        activitySector: {
          type: "string",
          input: true,
          required: false,
        },
        // Trial system fields (ISO date strings)
        // input: false — posés côté serveur seulement (org-creation.js). En
        // écriture libre, /organization/create avec isTrialActive et une
        // trialEndDate lointaine donnait un essai sans fin.
        trialStartDate: {
          type: "string",
          input: false,
          required: false,
        },
        trialEndDate: {
          type: "string",
          input: false,
          required: false,
        },
        isTrialActive: {
          type: "boolean",
          input: false,
          required: false,
        },
        hasUsedTrial: {
          type: "boolean",
          input: false,
          required: false,
        },
        // Décision #11 (Lot 5) — formalised. Discriminates the source of a
        // trial: true means it came from Stripe (legacy 30-day Stripe trial),
        // false means it is app-managed (Lot 3 onwards). The cron and the
        // gating layer rely on this to leave Stripe-origin trials untouched.
        stripeTrialActive: {
          type: "boolean",
          input: false,
          required: false,
        },
        // Anti-doublon markers used by the trial cleanup cron (Lot 4) to
        // avoid sending the J-3 / J0 emails more than once per organisation.
        trialEndingEmailSentAt: {
          type: "string",
          input: false,
          required: false,
        },
        trialEndedEmailSentAt: {
          type: "string",
          input: false,
          required: false,
        },
      },
    },
  },
  async sendInvitationEmail(data) {
    await sendOrganizationInvitationEmail(data);
  },
  // ── Synchronisation des sièges Stripe côté SERVEUR ──
  // Garantit que l'ajout/suppression de membre met à jour la facturation
  // quel que soit le client (web ET mobile). Idempotent (cf. syncOrgSeatsSafe).
  organizationHooks: {
    // SIRET modifié dans les paramètres (web et mobile) : vérifié au registre
    // et refusé s'il appartient à un autre espace, cf. organization-siret-guard.
    beforeUpdateOrganization: async ({ organization: data, user, member }) => {
      const [
        { mongoDb },
        { checkOrganizationSiretUpdate },
        { checkOrganizationColorsUpdate },
      ] = await Promise.all([
        import("./mongodb.js"),
        import("./organization-siret-guard.js"),
        import("./organization-document-colors.js"),
      ]);
      // Couleurs par défaut des documents : valeurs de couleur seulement
      const colors = await checkOrganizationColorsUpdate({
        mongoDb,
        organizationId: member.organizationId,
        data,
      });
      if (!colors.ok) {
        const { APIError } = await import("better-auth/api");
        throw new APIError("BAD_REQUEST", {
          message: colors.message,
          code: "DOCUMENT_COLOR_REJECTED",
        });
      }
      const result = await checkOrganizationSiretUpdate({
        mongoDb,
        organizationId: member.organizationId,
        userId: user.id,
        siret: data?.siret,
      });
      if (!result.ok) {
        const { APIError } = await import("better-auth/api");
        throw new APIError("BAD_REQUEST", {
          message: result.message,
          code: "SIRET_REJECTED",
        });
      }
      if (result.data) return { data: result.data };
    },
    afterAddMember: async ({ organization }) => {
      await syncOrgSeatsSafe(organization?.id, "afterAddMember");
    },
    afterRemoveMember: async ({ member, organization }) => {
      await syncOrgSeatsSafe(organization?.id, "afterRemoveMember");
      // Cabinet (compte gestionnaire) retiré de l'espace d'un client : fin
      // du lien, et de l'abonnement qu'il payait à la fin de la période
      try {
        const { mongoDb } = await import("./mongodb.js");
        const { endManagedClientLink } = await import("./manager-billing.js");
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
        await endManagedClientLink({
          mongoDb,
          stripe,
          organizationId: organization?.id,
          userId: member?.userId,
        });
      } catch (error) {
        console.error(
          "[MANAGED-CLIENT] Fin du lien après retrait du membre:",
          error?.message,
        );
      }
    },
    afterAcceptInvitation: async ({ organization }) => {
      await syncOrgSeatsSafe(organization?.id, "afterAcceptInvitation");
    },
  },
});

// Configuration du plugin Multi Session
export const multiSessionPlugin = multiSession({
  maximumSessions: 1, // Maximum 1 session par appareil
});
