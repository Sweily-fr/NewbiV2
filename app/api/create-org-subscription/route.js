import { NextResponse } from "next/server";
import { planLabel } from "@/src/lib/plans-display";
import { auth } from "@/src/lib/auth";
import Stripe from "stripe";
import { createOrgSubscriptionSchema } from "@/src/lib/schemas/create-org-subscription";
import {
  apiError,
  assertModified,
  toObjectId,
  withErrorHandler,
} from "@/src/lib/security";
import { isAppTrialEnabled } from "@/src/lib/feature-flags";
import { SIGNUP_TRIAL_DAYS } from "@/src/lib/signup-trial";
import {
  expireOpenSignupCheckouts,
  expireOpenWorkspaceCheckouts,
  findLiveSignupSubscription,
  findLiveStripeSubscription,
  findLiveWorkspaceSubscription,
  liveSubscriptionMessage,
} from "@/src/lib/subscription-checkout-guard";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Client Stripe pas encore enregistré (le champ vaut "" par défaut)
const NO_STRIPE_CUSTOMER = { $in: [null, ""] };

/**
 * Client Stripe de l'utilisateur : celui de la session, sinon celui
 * enregistré en base, sinon un nouveau, enregistré sur le document `user`.
 *
 * Le document Better Auth se trouve par `_id` (ObjectId) : l'ancien filtre
 * `{ id }` ne trouvait jamais l'utilisateur, le client n'était jamais
 * enregistré et chaque passage au paiement en créait un nouveau. La base
 * est relue avant toute création : la session (cache d'une minute) ne
 * porte pas encore le client enregistré à l'appel précédent. En cas de
 * course entre deux appels, le premier client enregistré l'emporte.
 *
 * @param {{ id: string, email: string, name?: string, stripeCustomerId?: string }} user
 * @returns {Promise<string>}
 */
async function getOrCreateStripeCustomer(user) {
  if (user.stripeCustomerId) {
    console.log(
      `✅ [CREATE-SUB] Customer Stripe existant: ${user.stripeCustomerId}`,
    );
    return user.stripeCustomerId;
  }

  const { mongoDb } = await import("@/src/lib/mongodb");
  const users = mongoDb.collection("user");
  const userObjectId = toObjectId(user.id);

  const stored = await users.findOne(
    { _id: userObjectId },
    { projection: { stripeCustomerId: 1 } },
  );
  if (stored?.stripeCustomerId) {
    console.log(
      `✅ [CREATE-SUB] Customer Stripe enregistré: ${stored.stripeCustomerId}`,
    );
    return stored.stripeCustomerId;
  }

  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name,
    metadata: {
      userId: user.id,
    },
  });
  console.log(`✅ [CREATE-SUB] Customer Stripe créé: ${customer.id}`);

  const result = await users.updateOne(
    { _id: userObjectId, stripeCustomerId: NO_STRIPE_CUSTOMER },
    { $set: { stripeCustomerId: customer.id } },
  );
  if (result.matchedCount === 0) {
    // Un appel concurrent a enregistré son client entre-temps : on le garde
    const winner = await users.findOne(
      { _id: userObjectId },
      { projection: { stripeCustomerId: 1 } },
    );
    if (winner?.stripeCustomerId) {
      console.warn(
        `⚠️ [CREATE-SUB] Client ${customer.id} inutilisé, ${winner.stripeCustomerId} déjà enregistré pour ${user.id}`,
      );
      return winner.stripeCustomerId;
    }
    assertModified(result, `Enregistrement du client Stripe de ${user.id}`);
  }
  return customer.id;
}

async function handler(request) {
  // 1. Auth check first (Principle 1)
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user) {
    throw apiError(401, "Non authentifié");
  }

  // 2. Parse and validate body (Principle 7)
  let body;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "Body JSON invalide");
  }

  const validation = createOrgSubscriptionSchema.safeParse(body);
  if (!validation.success) {
    const flat = validation.error.flatten();
    return apiError(400, "Données invalides", flat, flat);
  }

  const { organizationData } = validation.data;
  const planName = organizationData.planName;
  const isAnnual = organizationData.isAnnual;

  // Nouvel espace : un SIRET appartient à un seul espace (même règle que
  // l'inscription et les paramètres), vérifié avant tout paiement
  if (organizationData.type !== "existing" && organizationData.siret) {
    const { mongoDb } = await import("@/src/lib/mongodb");
    const { isSiretTakenByAnotherWorkspace, SIRET_TAKEN_MESSAGE } =
      await import("@/src/lib/organization-siret-guard");
    if (
      await isSiretTakenByAnotherWorkspace({
        mongoDb,
        siret: organizationData.siret,
        userId: session.user.id,
      })
    ) {
      return apiError(409, SIRET_TAKEN_MESSAGE);
    }

    // SIRET au registre des entreprises, comme à la fin de l'inscription :
    // un numéro introuvable ou d'un établissement fermé est refusé avant le
    // paiement. Registre injoignable : le paiement n'est pas bloqué.
    const { verifySiret, siretVerificationMessage, SIRET_VERIFICATION_ERRORS } =
      await import("@/src/lib/siret-verification");
    const verification = await verifySiret(organizationData.siret);
    if (
      !verification.ok &&
      verification.reason !== SIRET_VERIFICATION_ERRORS.SERVICE_UNAVAILABLE
    ) {
      return apiError(400, siretVerificationMessage(verification.reason));
    }
  }

  // Le cabinet du client a arrêté sa prise en charge et sa dernière période
  // court encore : le client souscrit, premier prélèvement à sa fin
  let cabinetHandBack = null;

  // Abonnement d'un espace existant (l'espace actif) : droit « Gérer
  // l'abonnement » ; un nouvel espace est créé au paiement par son créateur
  if (organizationData.type === "existing") {
    const orgId = session.session?.activeOrganizationId;
    if (!orgId) {
      return apiError(400, "Aucune organisation active");
    }
    const { mongoDb } = await import("@/src/lib/mongodb");
    const { getAccountActions } = await import("@/src/lib/organization-roles");
    const { role, actions } = await getAccountActions(mongoDb, {
      userId: session.user.id,
      organizationId: orgId,
      moduleKey: "billing",
    });
    if (!role || !actions.includes("manage")) {
      return apiError(403, "Votre rôle ne permet pas de gérer l'abonnement");
    }
    // Espace dont le cabinet paie (ou paiera, offre pas encore choisie)
    // l'abonnement : pas de second abonnement au nom du client
    const { isOrgPaidByManager } = await import("@/src/lib/manager-billing");
    if (await isOrgPaidByManager(mongoDb, orgId)) {
      const { getCabinetHandBack } = await import("@/src/lib/payer-switch");
      cabinetHandBack = await getCabinetHandBack(mongoDb, orgId);
      if (!cabinetHandBack) {
        return apiError(
          409,
          "L'abonnement de cet espace est pris en charge par votre cabinet.",
        );
      }
    }
    // Un seul abonnement en cours par espace : un second Checkout créerait
    // un second abonnement Stripe, prélevé en plus du premier
    if (!cabinetHandBack) {
      const live = await findLiveWorkspaceSubscription(mongoDb, orgId);
      if (live) return apiError(409, liveSubscriptionMessage(live.status));
    }
  }
  let deferredBillingUnix = null;
  if (cabinetHandBack) {
    const { deferredClientBilling } = await import("@/src/lib/payer-switch");
    const start = deferredClientBilling(cabinetHandBack);
    if (start) deferredBillingUnix = Math.floor(start.getTime() / 1000);
  }
  // Marqueur du changement de payeur (webhook : pas d'e-mail d'essai,
  // premier prélèvement affiché au client)
  const handoverMetadata = cabinetHandBack
    ? {
        payerHandover: "from_manager",
        replacesCabinetSubscription: cabinetHandBack.subscriptionId || "",
      }
    : {};

  // Essai Stripe (carte enregistrée, prélèvement automatique à la fin) :
  //   - inscription (`type: "onboarding"`) : SIGNUP_TRIAL_DAYS jours
  //     (décision du 18/11/2026, la carte est demandée à l'inscription) ;
  //   - espace supplémentaire (/create-workspace) ou abonnement d'un espace
  //     existant, sous ENABLE_APP_TRIAL : pas d'essai, paiement immédiat
  //     (decision #16 ; l'essai sans carte d'un espace existant est repris
  //     plus bas par le « Pattern A ») ;
  //   - flag désactivé : même durée que l'inscription.
  // L'anti re-essai ci-dessous peut encore ramener la durée à 0.
  let trialDays =
    organizationData.type === "onboarding" || !isAppTrialEnabled()
      ? SIGNUP_TRIAL_DAYS
      : 0;
  if (trialDays === 0) {
    console.log(
      `🚫 [CREATE-SUB] Pas d'essai Stripe pour un espace ${organizationData.type}`,
    );
  }

  // Anti re-essai : une org qui a DÉJÀ un abonnement (renouvellement après
  // expiration/résiliation) ou qui a déjà consommé son essai ne doit pas
  // ré-obtenir un essai gratuit → paiement immédiat. Sans ça, un client
  // expiré repassait par le "bon flux nouveau client" (essai) au lieu d'un
  // vrai renouvellement.
  if (trialDays > 0 && session.session?.activeOrganizationId) {
    try {
      const { mongoDb: db } = await import("@/src/lib/mongodb");
      const { ObjectId } = await import("mongodb");
      const orgId = session.session.activeOrganizationId;
      const orgObjectId = new ObjectId(orgId);
      const [existingSub, orgDoc] = await Promise.all([
        db
          .collection("subscription")
          .findOne(
            { $or: [{ organizationId: orgObjectId }, { referenceId: orgId }] },
            { projection: { _id: 1 } },
          ),
        db
          .collection("organization")
          .findOne({ _id: orgObjectId }, { projection: { hasUsedTrial: 1 } }),
      ]);
      if (existingSub || orgDoc?.hasUsedTrial === true) {
        trialDays = 0;
        console.log(
          `🚫 [CREATE-SUB] Pas d'essai — abonnement déjà existant: ${!!existingSub}, essai déjà utilisé: ${orgDoc?.hasUsedTrial === true}. Paiement immédiat.`,
        );
      }
    } catch (err) {
      console.warn(
        `⚠️ [CREATE-SUB] Échec vérif éligibilité essai (fallback: essai conservé):`,
        err.message,
      );
    }
  }

  // Pattern A : détecter "conversion du trial maison" pour cet upgrade
  let convertedTrialEndUnix = null;
  let originalAppTrialEndDate = null;
  if (
    isAppTrialEnabled() &&
    organizationData.type === "existing" &&
    session.session?.activeOrganizationId
  ) {
    try {
      const { mongoDb: db } = await import("@/src/lib/mongodb");
      const { ObjectId } = await import("mongodb");
      const org = await db.collection("organization").findOne({
        _id: new ObjectId(session.session.activeOrganizationId),
      });
      const trialEndDate = org?.trialEndDate
        ? new Date(org.trialEndDate)
        : null;
      const now = new Date();
      if (org?.isTrialActive === true && trialEndDate && trialEndDate > now) {
        convertedTrialEndUnix = Math.floor(trialEndDate.getTime() / 1000);
        originalAppTrialEndDate = trialEndDate.toISOString();
        console.log(
          `🎁 [CREATE-SUB] Trial maison actif (jusqu'au ${originalAppTrialEndDate}) → conversion en trial Stripe avec trial_end identique. Aucune facturation avant cette date.`,
        );
      }
    } catch (err) {
      console.warn(
        `⚠️ [CREATE-SUB] Échec lecture trial maison (fallback immédiat):`,
        err.message,
      );
    }
  }

  try {
    console.log(
      `✅ [CREATE-SUB] User: ${session.user.id} (${session.user.email})`,
    );

    // 2. Récupérer ou créer le customer Stripe
    const customerId = await getOrCreateStripeCustomer(session.user);

    // Espace existant : paiement déjà fait dont le webhook n'est pas encore
    // arrivé, puis un seul Checkout ouvert à la fois pour cet espace
    if (organizationData.type === "existing" && !cabinetHandBack) {
      const orgId = session.session.activeOrganizationId;
      const live = await findLiveStripeSubscription(stripe, customerId, orgId);
      if (live) return apiError(409, liveSubscriptionMessage(live.status));
      await expireOpenWorkspaceCheckouts(stripe, customerId, orgId);
    }

    // Inscription : un seul abonnement (et un seul essai) par inscrit
    if (organizationData.type === "onboarding") {
      const { mongoDb: db } = await import("@/src/lib/mongodb");
      const live =
        (await findLiveWorkspaceSubscription(
          db,
          session.session?.activeOrganizationId,
        )) || (await findLiveSignupSubscription(stripe, customerId));
      if (live) {
        return apiError(
          409,
          "Votre abonnement est déjà en place. Rechargez la page pour accéder à votre espace.",
        );
      }
      await expireOpenSignupCheckouts(stripe, customerId);
    }

    // 3. Déterminer le Price ID selon le plan et la période (mensuel/annuel)
    const priceIds = {
      freelance: {
        monthly: process.env.STRIPE_FREELANCE_MONTHLY_PRICE_ID,
        annual: process.env.STRIPE_FREELANCE_YEARLY_PRICE_ID,
      },
      pme: {
        monthly: process.env.STRIPE_PME_MONTHLY_PRICE_ID,
        annual: process.env.STRIPE_PME_YEARLY_PRICE_ID,
      },
      entreprise: {
        monthly: process.env.STRIPE_ENTREPRISE_MONTHLY_PRICE_ID,
        annual: process.env.STRIPE_ENTREPRISE_YEARLY_PRICE_ID,
      },
    };

    const priceId = isAnnual
      ? priceIds[planName]?.annual
      : priceIds[planName]?.monthly;

    console.log(
      `📋 [CREATE-SUB] Plan: ${planName}, Période: ${isAnnual ? "Annuel" : "Mensuel"}, Price ID: ${priceId}`,
    );

    if (!priceId) {
      console.error(
        `❌ [CREATE-SUB] Price ID manquant pour le plan: ${planName}`,
      );
      return NextResponse.json(
        {
          error: `Price ID non configuré pour le plan ${planName}. Vérifiez les variables d'environnement.`,
          details: {
            planName,
            availablePlans: Object.keys(priceIds).filter(
              (key) => priceIds[key],
            ),
          },
        },
        { status: 500 },
      );
    }

    // 4. Déterminer si c'est une nouvelle organisation ou un upgrade d'abonnement existant
    const isNewOrganization = organizationData.type !== "existing";
    const isOnboarding = organizationData.type === "onboarding";
    const isMobileSource = organizationData.source === "mobile";

    // Dériver le baseUrl depuis l'Origin de la requête pour que Stripe
    // redirige vers le bon host (localhost, IP locale, ou domaine prod).
    // Fallback sur NEXT_PUBLIC_BETTER_AUTH_URL pour les cas sans Origin.
    const requestOrigin = request.headers.get("origin");
    const baseUrl =
      requestOrigin ||
      process.env.NEXT_PUBLIC_BETTER_AUTH_URL ||
      "http://localhost:3000";

    // Bypass ngrok interstitiel si l'URL passe par ngrok (dev mobile uniquement)
    const isNgrok = baseUrl.includes("ngrok");
    const ngrok = isNgrok ? "&ngrok-skip-browser-warning=true" : "";

    // URL de succès différente selon le cas
    let successUrl;
    let cancelUrl;

    if (isOnboarding) {
      // Flux onboarding : redirection vers page de succès dédiée
      successUrl = `${baseUrl}/onboarding/success?session_id={CHECKOUT_SESSION_ID}${isMobileSource ? "&source=mobile" : ""}${ngrok}`;
      cancelUrl = isMobileSource
        ? `${baseUrl}/auth/signup?source=mobile${ngrok}`
        : `${baseUrl}/auth/signup${isNgrok ? "?ngrok-skip-browser-warning=true" : ""}`;
    } else if (isNewOrganization) {
      // Page de transition dédiée : vérifie le paiement (verify-checkout-session
      // crée l'org si le webhook tarde), active la nouvelle org et préchauffe le
      // cache d'abonnement AVANT d'arriver sur le dashboard — l'utilisateur ne
      // repasse jamais par son ancien workspace ni par un statut périmé.
      successUrl = `${baseUrl}/create-workspace/success?session_id={CHECKOUT_SESSION_ID}${ngrok}`;
      cancelUrl = `${baseUrl}/create-workspace/payment-error${isNgrok ? "?ngrok-skip-browser-warning=true" : ""}`;
    } else {
      successUrl = `${baseUrl}/dashboard?subscription_success=true${ngrok}`;
      cancelUrl = `${baseUrl}/dashboard${isNgrok ? "?ngrok-skip-browser-warning=true" : ""}`;
    }

    // 5. Stocker les données volumineuses dans MongoDB (évite la limite Stripe de 500 chars/clé)
    const { mongoDb } = await import("@/src/lib/mongodb");
    const pendingData = {
      userId: session.user.id,
      invitedMembers: organizationData.invitedMembers || [],
      logo: organizationData.logo || null,
      createdAt: new Date(),
      // TTL : le document sera nettoyé après 24h si jamais le webhook ne le supprime pas
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };
    const pendingResult = await mongoDb
      .collection("pending_org_data")
      .insertOne(pendingData);
    const pendingOrgDataId = pendingResult.insertedId.toString();
    console.log(
      `✅ [CREATE-SUB] Données pendantes stockées: ${pendingOrgDataId}`,
    );

    console.log(`🔄 [CREATE-SUB] Création session Stripe Checkout...`);
    console.log(
      `📋 [CREATE-SUB] Type: ${isNewOrganization ? "Nouvelle organisation" : "Upgrade abonnement existant"}`,
    );

    const checkoutSession = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      // Page de paiement toujours en français, quelle que soit la langue
      // du navigateur (sinon Stripe suit le navigateur : « 7 days free »…).
      locale: "fr",
      payment_method_types: ["card"],
      payment_method_collection: "always",
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: successUrl,
      cancel_url: cancelUrl,
      billing_address_collection: "required",
      // Activer les codes promo dans l'interface Stripe Checkout
      allow_promotion_codes: true,
      metadata: {
        userId: session.user.id,
        isNewOrganization: isNewOrganization ? "true" : "false",
        isOnboarding: isOnboarding ? "true" : "false",
        // Référence vers les données complètes en MongoDB
        pendingOrgDataId: pendingOrgDataId,
        // Données légères pour le webhook (pas de limite de taille ici)
        orgName: organizationData.name || "",
        orgType: organizationData.type || "",
        planName: planName,
        isAnnual: isAnnual ? "true" : "false",
        organizationId: session.session?.activeOrganizationId || "",
        ...handoverMetadata,
        // Données entreprise
        employeeCount: organizationData.employeeCount || "",
        companyName: organizationData.companyName || "",
        siret: organizationData.siret || "",
        siren: organizationData.siren || "",
        legalForm: organizationData.legalForm || "",
        addressStreet: (organizationData.addressStreet || "").substring(0, 100),
        addressCity: organizationData.addressCity || "",
        addressZipCode: organizationData.addressZipCode || "",
        addressCountry: organizationData.addressCountry || "France",
        activitySector: organizationData.activitySector || "",
        activityCategory: (organizationData.activityCategory || "").substring(
          0,
          100,
        ),
      },
      subscription_data: {
        // Stripe rejects `trial_period_days: 0` (minimum is 1) — to mean
        // "no trial" the field must be OMITTED entirely. We spread it
        // conditionally so flag OFF / decision #16 (additional org) keeps the
        // historical Stripe trial, and flag ON paths go straight to billing.
        //
        // PATTERN A : si l'org est en trial maison actif, on prend la priorité
        // sur `trial_period_days` et on passe `trial_end` (timestamp Unix) à
        // Stripe = date de fin du trial maison. Stripe place la sub en
        // `trialing` jusqu'à cette date, puis facture automatiquement.
        ...(convertedTrialEndUnix
          ? { trial_end: convertedTrialEndUnix }
          : deferredBillingUnix
            ? { trial_end: deferredBillingUnix }
            : trialDays > 0
              ? { trial_period_days: trialDays }
              : {}),
        metadata: {
          userId: session.user.id,
          isNewOrganization: isNewOrganization ? "true" : "false",
          isOnboarding: isOnboarding ? "true" : "false",
          orgName: organizationData.name || "",
          orgType: organizationData.type || "",
          planName: planName,
          isAnnual: isAnnual ? "true" : "false",
          organizationId: session.session?.activeOrganizationId || "",
          employeeCount: organizationData.employeeCount || "",
          hasTrial: convertedTrialEndUnix || trialDays > 0 ? "true" : "false",
          trialDays: String(trialDays),
          // Flag Pattern A : utilisé par le webhook pour désactiver le trial
          // maison dès la création de la sub (features payantes débloquées
          // immédiatement, facturation différée).
          convertedFromAppTrial: convertedTrialEndUnix ? "true" : "false",
          appTrialEndDate: originalAppTrialEndDate || "",
          ...handoverMetadata,
        },
      },
      // Message personnalisé — adapté au trial period choisi
      custom_text: {
        submit: {
          message: convertedTrialEndUnix
            ? `Aucun prélèvement avant la fin de votre essai (${new Date(convertedTrialEndUnix * 1000).toLocaleDateString("fr-FR")}). Toutes les fonctionnalités du plan ${planLabel(planName)} sont accessibles immédiatement.`
            : deferredBillingUnix
              ? `Aucun prélèvement avant le ${new Date(deferredBillingUnix * 1000).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} : votre cabinet paie votre abonnement jusqu'à cette date.`
              : trialDays > 0
                ? isOnboarding
                  ? `${trialDays} jours d'essai gratuit : aucun prélèvement avant le ${new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" })}. Résiliable à tout moment depuis votre espace, sans frais pendant l'essai.`
                  : `Souscription au plan ${planLabel(planName)} - ${trialDays} jours d'essai gratuit`
                : `Souscription au plan ${planLabel(planName)} - Paiement immédiat`,
        },
      },
    });

    console.log(`✅ [CREATE-SUB] Session Stripe créée: ${checkoutSession.id}`);
    console.log(`📋 [CREATE-SUB] Metadata session:`, checkoutSession.metadata);
    console.log(
      `📋 [CREATE-SUB] Metadata subscription:`,
      checkoutSession.subscription_data?.metadata,
    );

    return NextResponse.json({ url: checkoutSession.url });
  } catch (error) {
    // Re-throw for withErrorHandler (removes error.message leak — Principle 8)
    throw error;
  }
}

export const POST = withErrorHandler(handler);
