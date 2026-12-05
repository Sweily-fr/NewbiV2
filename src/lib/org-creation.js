import { ObjectId } from "mongodb";
import { toObjectId } from "@/src/lib/security/to-object-id";
import { isAppTrialEnabled } from "@/src/lib/feature-flags";
import { planDeLAbonnement } from "@/src/lib/stripe-offres";

const DEFAULT_APP_TRIAL_DAYS = 30;

/**
 * Accorde l'essai app-managed sur une organisation, si l'utilisateur y a
 * droit.
 *
 * Extrait de `createOrganizationWithSubscription` pour être appelable depuis
 * la fin d'onboarding : l'essai ne démarre plus à la création du compte mais
 * une fois le SIRET vérifié et la déclaration d'usage professionnel signée.
 * Sans cela, n'importe quel compte obtenait 30 jours d'accès avant toute
 * qualification.
 *
 * Decision #16 : seule la PREMIÈRE organisation de l'utilisateur reçoit un
 * essai. Les organisations créées ensuite n'en re-accordent pas : l'essai
 * est refusé si l'une QUELCONQUE des autres organisations de l'utilisateur
 * l'a déjà consommé (le contrôle ne regardait que la première adhésion
 * trouvée, une deuxième ou troisième organisation passait au travers).
 *
 * L'essai géré par l'application n'existe que sous ENABLE_APP_TRIAL : sans
 * le flag, l'essai reste celui de Stripe et rien n'est accordé ici.
 *
 * @returns {Promise<boolean>} true si l'essai a été accordé
 */
export async function grantAppTrialIfEligible({
  mongoDb,
  userId,
  organizationId,
  appTrialDays = DEFAULT_APP_TRIAL_DAYS,
}) {
  if (!isAppTrialEnabled()) {
    console.log(
      `⏭️ [ORG-CREATION] ENABLE_APP_TRIAL désactivé, aucun essai app accordé`,
    );
    return false;
  }

  const orgObjectId =
    organizationId instanceof ObjectId
      ? organizationId
      : new ObjectId(organizationId.toString());

  // Idempotence : ne pas ré-accorder ni prolonger un essai déjà posé sur
  // cette org (l'endpoint d'onboarding peut être rejoué).
  const currentOrg = await mongoDb
    .collection("organization")
    .findOne({ _id: orgObjectId }, { projection: { hasUsedTrial: 1 } });

  if (currentOrg?.hasUsedTrial) {
    console.log(
      `♻️ [ORG-CREATION] Essai déjà consommé sur l'org ${orgObjectId}, aucun nouvel essai`,
    );
    return false;
  }

  let anotherTrialUsedOrg = null;
  try {
    // Toutes les autres adhésions (userId enregistré en ObjectId, ou en
    // chaîne sur d'anciens documents)
    const otherMemberships = await mongoDb
      .collection("member")
      .find(
        {
          userId: { $in: [new ObjectId(userId), String(userId)] },
          organizationId: { $ne: orgObjectId },
        },
        { projection: { organizationId: 1 } },
      )
      .toArray();
    const otherOrgIds = [];
    for (const membership of otherMemberships) {
      const raw = membership.organizationId;
      if (raw instanceof ObjectId) {
        otherOrgIds.push(raw);
      } else if (raw && ObjectId.isValid(String(raw))) {
        otherOrgIds.push(new ObjectId(String(raw)));
      }
    }
    if (otherOrgIds.length > 0) {
      anotherTrialUsedOrg = await mongoDb
        .collection("organization")
        .findOne(
          { _id: { $in: otherOrgIds }, hasUsedTrial: true },
          { projection: { _id: 1 } },
        );
    }
  } catch (err) {
    console.warn(`⚠️ [ORG-CREATION] Decision-16 check failed:`, err.message);
  }

  if (anotherTrialUsedOrg) {
    console.log(
      `🚫 [ORG-CREATION] Decision #16 — user already used a trial on another org, no app-trial granted`,
    );
    return false;
  }

  const now = new Date();
  const end = new Date(now.getTime() + appTrialDays * 24 * 60 * 60 * 1000);

  await mongoDb.collection("organization").updateOne(
    { _id: orgObjectId },
    {
      $set: {
        isTrialActive: true,
        trialStartDate: now.toISOString(),
        trialEndDate: end.toISOString(),
        hasUsedTrial: true,
        stripeTrialActive: false,
        updatedAt: now,
      },
    },
  );

  console.log(
    `✅ [ORG-CREATION] App-managed trial granted (${appTrialDays} days) on org ${orgObjectId}`,
  );
  return true;
}

/**
 * Inscrit l'espace d'un abonnement dans ses métadonnées Stripe
 * (`referenceId` et `organizationId`).
 *
 * Au checkout d'un NOUVEL espace, l'espace n'existe pas encore : les
 * métadonnées portent l'ancien espace actif dans `organizationId`. Une fois
 * l'espace créé (webhook ou verify-checkout-session), on y inscrit le bon
 * espace pour que les synchronisations suivantes (cf.
 * /api/organizations/[id]/sync-subscription) et le webhook de résiliation
 * reconnaissent l'abonnement. Non bloquant.
 *
 * @param {import("stripe").Stripe} stripe
 * @param {{ id: string, metadata?: Object }} subscription
 * @param {string|ObjectId} organizationId
 * @returns {Promise<boolean>} true si les métadonnées ont été mises à jour
 */
export async function stampSubscriptionOrganization(
  stripe,
  subscription,
  organizationId,
) {
  const orgId = String(organizationId || "");
  const meta = subscription?.metadata || {};
  if (!subscription?.id || !orgId) return false;
  if (meta.referenceId === orgId && meta.organizationId === orgId) {
    return false;
  }
  try {
    await stripe.subscriptions.update(subscription.id, {
      metadata: { referenceId: orgId, organizationId: orgId },
    });
    return true;
  } catch (error) {
    console.warn(
      `⚠️ [ORG-CREATION] Métadonnées Stripe non mises à jour pour ${subscription.id}:`,
      error.message,
    );
    return false;
  }
}

/**
 * Rattache un abonnement Stripe payé à un espace : document `subscription`
 * (s'il n'existe pas encore) et statut d'essai de l'espace.
 *
 * N'ajoute aucun membre et ne touche pas à l'identité de l'espace :
 * l'appelant a déjà vérifié que l'utilisateur pouvait abonner cet espace.
 *
 * @returns {Promise<boolean>} true si le document `subscription` a été créé
 */
export async function attachSubscriptionToOrganization({
  mongoDb,
  organizationId,
  subscriptionInfo,
  sessionMetadata = {},
}) {
  const orgObjectId =
    organizationId instanceof ObjectId
      ? organizationId
      : new ObjectId(String(organizationId));
  let subscriptionCreated = false;

  try {
    const existingSub = await mongoDb
      .collection("subscription")
      .findOne({ referenceId: String(organizationId) });

    if (!existingSub) {
      // Offre lue dans le prix payé ; les métadonnées ne servent que pour
      // un prix inconnu
      const planName = await planDeLAbonnement(subscriptionInfo, {
        parDefaut: sessionMetadata.planName || "freelance",
      });

      const subscriptionData = {
        plan: planName,
        referenceId: String(organizationId),
        stripeCustomerId:
          typeof subscriptionInfo.customer === "string"
            ? subscriptionInfo.customer
            : subscriptionInfo.customer?.id,
        status: subscriptionInfo.status,
        seats: 1,
        cancelAtPeriodEnd: subscriptionInfo.cancel_at_period_end || false,
        periodEnd: subscriptionInfo.current_period_end
          ? new Date(subscriptionInfo.current_period_end * 1000)
          : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        periodStart: subscriptionInfo.current_period_start
          ? new Date(subscriptionInfo.current_period_start * 1000)
          : new Date(),
        stripeSubscriptionId: subscriptionInfo.id,
        currentPeriodEnd: subscriptionInfo.current_period_end
          ? new Date(subscriptionInfo.current_period_end * 1000)
          : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        currentPeriodStart: subscriptionInfo.current_period_start
          ? new Date(subscriptionInfo.current_period_start * 1000)
          : new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await mongoDb.collection("subscription").insertOne(subscriptionData);
      subscriptionCreated = true;
      console.log(
        `✅ [ORG-CREATION] Subscription created for org: ${organizationId} (plan: ${planName})`,
      );
    } else {
      console.log(
        `♻️ [ORG-CREATION] Subscription already exists for org: ${organizationId}`,
      );
    }
  } catch (error) {
    if (error.code === 11000) {
      console.log(`♻️ [ORG-CREATION] Subscription duplicate key, skipping`);
    } else {
      console.error(`❌ [ORG-CREATION] Subscription creation error:`, error);
    }
  }

  // ──────────────────────────────────────────────
  // 5b. Handle trial status on organization
  // ──────────────────────────────────────────────
  try {
    const orgUpdateData = {
      onboardingCompleted: true,
      updatedAt: new Date(),
    };

    if (subscriptionInfo.status === "trialing") {
      const trialEnd = subscriptionInfo.trial_end
        ? new Date(subscriptionInfo.trial_end * 1000)
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      orgUpdateData.isTrialActive = true;
      orgUpdateData.trialStartDate = new Date().toISOString();
      orgUpdateData.trialEndDate = trialEnd.toISOString();
      orgUpdateData.stripeTrialActive = true;
      // L'essai Stripe consomme l'essai de l'espace : pas de second essai
      // (anti re-essai de create-org-subscription, decision #16).
      orgUpdateData.hasUsedTrial = true;
    } else if (subscriptionInfo.status === "active") {
      orgUpdateData.isTrialActive = false;
      orgUpdateData.hasUsedTrial = true;
      orgUpdateData.stripeTrialActive = false;
    }

    await mongoDb
      .collection("organization")
      .updateOne({ _id: orgObjectId }, { $set: orgUpdateData });
  } catch (trialError) {
    console.warn(
      `⚠️ [ORG-CREATION] Trial status update error:`,
      trialError.message,
    );
  }

  return subscriptionCreated;
}

/**
 * Espaces dont l'utilisateur est propriétaire (rôle `owner`, éventuellement
 * combiné à d'autres rôles).
 *
 * @returns {Promise<ObjectId[]>}
 */
async function findOwnedOrganizationIds(mongoDb, userId) {
  const memberships = await mongoDb
    .collection("member")
    .find({ userId: new ObjectId(userId) })
    .toArray();
  return memberships
    .filter((m) =>
      String(m.role || "")
        .toLowerCase()
        .split(",")
        .map((r) => r.trim())
        .includes("owner"),
    )
    .map((m) =>
      m.organizationId instanceof ObjectId
        ? m.organizationId
        : new ObjectId(String(m.organizationId)),
    );
}

/**
 * Shared idempotent utility for organization + member + (optional) subscription
 * + invitations creation. Called from:
 *   - The Stripe webhook (auth-plugins.js) — passes `subscriptionInfo`
 *   - The verify-checkout-session fallback — passes `subscriptionInfo`
 *   - `databaseHooks.user.create.after` for the app-managed trial — passes
 *     `appTrialDays: 30` and NO `subscriptionInfo`
 *
 * @param {Object} input
 * @param {Object} input.mongoDb - MongoDB database instance
 * @param {string} input.userId - Better Auth user ID
 * @param {Object} input.orgData - Organization fields (companyName, siret, siren, etc.)
 * @param {Object|null} [input.subscriptionInfo] - Stripe subscription object (omit for trial-only)
 * @param {number|null} [input.appTrialDays] - When set, grants an app-managed
 *   trial of this length on the org (sets isTrialActive/trialStartDate/
 *   trialEndDate/hasUsedTrial). Mutually compatible with Stripe `trialing` but
 *   sets `stripeTrialActive: false` to mark the origin as app-managed.
 * @param {Object} [input.sessionMetadata] - Checkout session metadata
 * @param {Object|null} [input.pendingOrgData] - Data from pending_org_data collection
 * @param {string|null} [input.pendingOrgDataId] - ID of pending_org_data doc to clean up
 * @returns {Promise<Object>} Result with organizationId, flags for what was created
 */
export async function createOrganizationWithSubscription({
  mongoDb,
  userId,
  orgData,
  subscriptionInfo = null,
  appTrialDays = null,
  markOnboardingComplete = true,
  sessionMetadata = {},
  pendingOrgData = null,
  pendingOrgDataId = null,
}) {
  const result = {
    organizationId: null,
    orgCreated: false,
    orgUpdated: false,
    memberCreated: false,
    subscriptionCreated: false,
    invitationsSent: 0,
    invitationErrors: 0,
  };

  const {
    companyName = "Mon entreprise",
    orgName = companyName,
    siret = "",
    siren = "",
    employeeCount = "",
    orgType = "business",
    legalForm = "",
    addressStreet = "",
    addressCity = "",
    addressZipCode = "",
    addressCountry = "France",
    activitySector = "",
    activityCategory = "",
  } = orgData;

  const orgLogo = pendingOrgData?.logo || null;
  const orgInvitedMembers = pendingOrgData?.invitedMembers || [];

  // ──────────────────────────────────────────────
  // 1. Resolve organization (find existing or create new)
  // ──────────────────────────────────────────────
  let organizationObjectId = null;

  // Jamais « la première appartenance trouvée » ni « un espace qui porte ce
  // SIRET » : l'utilisateur pouvait être membre invité d'un autre espace
  // (son identité était alors écrasée par celle du checkout), ou devenir
  // propriétaire de l'espace d'un tiers en payant avec le même SIRET. Seul
  // un espace dont il est DÉJÀ propriétaire et qui correspond au checkout
  // est réutilisé ; sinon un nouvel espace est créé.
  const ownedOrganizationIds = await findOwnedOrganizationIds(mongoDb, userId);

  // a. Rejeu du même checkout (webhook rejoué, verify-checkout-session après
  //    le webhook) : l'abonnement Stripe est déjà rattaché à un espace.
  if (subscriptionInfo?.id && ownedOrganizationIds.length > 0) {
    const linkedSub = await mongoDb
      .collection("subscription")
      .findOne(
        { stripeSubscriptionId: subscriptionInfo.id },
        { projection: { referenceId: 1 } },
      );
    const linkedOrgId = linkedSub?.referenceId
      ? String(linkedSub.referenceId)
      : null;
    organizationObjectId =
      ownedOrganizationIds.find((id) => String(id) === linkedOrgId) || null;
  }

  // b. Paiement d'inscription : l'espace a été créé à l'inscription
  //    (databaseHooks.user.create.after) et l'étape entreprise y a déjà
  //    écrit l'identité vérifiée et la déclaration d'usage professionnel.
  //    On le reprend, qu'il ait un SIRET ou non : sans SIRET, l'étape c
  //    ne le retrouvait pas et un second espace était créé. Seul un espace
  //    dont l'inscrit est propriétaire est repris : celui du checkout, ou
  //    à défaut son unique espace.
  let identityAlreadySet = false;
  if (
    !organizationObjectId &&
    sessionMetadata?.isOnboarding === "true" &&
    ownedOrganizationIds.length > 0
  ) {
    const checkoutOrgId = String(sessionMetadata.organizationId || "");
    const signupOrg =
      ownedOrganizationIds.find((id) => String(id) === checkoutOrgId) ||
      (ownedOrganizationIds.length === 1 ? ownedOrganizationIds[0] : null);
    if (signupOrg) organizationObjectId = signupOrg;
  }

  // c. Même entreprise (SIRET du checkout) parmi les espaces dont il est
  //    propriétaire : réabonnement, ou second passage du même checkout.
  if (!organizationObjectId && siret && ownedOrganizationIds.length > 0) {
    const sameCompany = await mongoDb
      .collection("organization")
      .findOne(
        { _id: { $in: ownedOrganizationIds }, siret },
        { projection: { _id: 1 } },
      );
    organizationObjectId = sameCompany?._id || null;
  }

  // Inscription (premier passage ou rejeu) : l'étape entreprise a déjà
  // écrit l'identité si la déclaration d'usage professionnel est posée.
  if (organizationObjectId && sessionMetadata?.isOnboarding === "true") {
    const signupOrgDoc = await mongoDb
      .collection("organization")
      .findOne(
        { _id: organizationObjectId },
        { projection: { professionalUseDeclaration: 1 } },
      );
    identityAlreadySet = Boolean(
      signupOrgDoc?.professionalUseDeclaration?.acceptedAt,
    );
  }

  if (organizationObjectId && identityAlreadySet) {
    // Identité déjà écrite (et vérifiée au registre) par l'étape entreprise :
    // les métadonnées du checkout, saisies côté client, ne l'écrasent pas.
    result.orgUpdated = true;
    console.log(
      `♻️ [ORG-CREATION] Espace d'inscription repris pour userId ${userId}: ${organizationObjectId}`,
    );
    await mongoDb.collection("organization").updateOne(
      { _id: organizationObjectId },
      {
        $set: {
          ...(orgLogo && { logo: orgLogo }),
          onboardingCompleted: true,
          updatedAt: new Date(),
        },
      },
    );
  } else if (organizationObjectId) {
    // Update the existing org with new data
    result.orgUpdated = true;
    console.log(
      `♻️ [ORG-CREATION] Existing owned org reused for userId ${userId}: ${organizationObjectId}`,
    );

    await mongoDb.collection("organization").updateOne(
      { _id: organizationObjectId },
      {
        $set: {
          companyName,
          siret: siret || "",
          siren: siren || "",
          employeeCount: employeeCount || "",
          organizationType: orgType || "business",
          legalForm: legalForm || "",
          addressStreet: addressStreet || "",
          addressCity: addressCity || "",
          addressZipCode: addressZipCode || "",
          addressCountry: addressCountry || "France",
          activitySector: activitySector || "",
          activityCategory: activityCategory || "",
          ...(orgLogo && { logo: orgLogo }),
          onboardingCompleted: true,
          updatedAt: new Date(),
        },
      },
    );
  }

  // Create new org if none found
  if (!organizationObjectId) {
    const orgSlug = `org-${userId.slice(-8)}-${Date.now().toString(36)}`;

    const newOrg = {
      name: orgName,
      slug: orgSlug,
      createdAt: new Date(),
      companyName,
      siret: siret || "",
      siren: siren || "",
      employeeCount: employeeCount || "",
      organizationType: orgType || "business",
      legalForm: legalForm || "",
      addressStreet: addressStreet || "",
      addressCity: addressCity || "",
      addressZipCode: addressZipCode || "",
      addressCountry: addressCountry || "France",
      activitySector: activitySector || "",
      activityCategory: activityCategory || "",
      ...(orgLogo && { logo: orgLogo }),
      onboardingCompleted: true,
      metadata: JSON.stringify({
        type: orgType,
        createdAt: new Date().toISOString(),
        createdAfterPayment: true,
      }),
    };

    const orgResult = await mongoDb
      .collection("organization")
      .insertOne(newOrg);
    organizationObjectId = orgResult.insertedId;
    result.orgCreated = true;
    console.log(`✅ [ORG-CREATION] New org created: ${organizationObjectId}`);
  }

  result.organizationId = organizationObjectId.toString();

  // ──────────────────────────────────────────────
  // 2. Create member (upsert on userId + organizationId)
  // ──────────────────────────────────────────────
  try {
    await mongoDb.collection("member").updateOne(
      {
        userId: new ObjectId(userId),
        organizationId: organizationObjectId,
      },
      {
        $setOnInsert: {
          userId: new ObjectId(userId),
          organizationId: organizationObjectId,
          role: "owner",
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
    result.memberCreated = true;
    console.log(`✅ [ORG-CREATION] Member owner upserted for userId ${userId}`);
  } catch (error) {
    if (error.code === 11000) {
      // Already exists — idempotent
      result.memberCreated = false;
      console.log(
        `♻️ [ORG-CREATION] Member already exists (duplicate key), skipping`,
      );
    } else {
      throw error;
    }
  }

  // ──────────────────────────────────────────────
  // 3. Update sessions with activeOrganizationId
  // ──────────────────────────────────────────────
  // MOYEN-25 fix: userId is stored as ObjectId in session collection (ADR-004)
  const updateResult = await mongoDb
    .collection("session")
    .updateMany(
      { userId: toObjectId(userId) },
      { $set: { activeOrganizationId: result.organizationId } },
    );
  console.log(
    `✅ [ORG-CREATION] ${updateResult.modifiedCount} session(s) updated with activeOrganizationId`,
  );

  // ──────────────────────────────────────────────
  // 4. Update user — mark onboarding as completed
  // ──────────────────────────────────────────────
  // Skipped when markOnboardingComplete=false (e.g. when called from
  // databaseHooks.user.create.after, where the org is a placeholder and the
  // user still has to fill the workspace step before being marked completed).
  if (markOnboardingComplete) {
    await mongoDb.collection("user").updateOne(
      { _id: new ObjectId(userId) },
      {
        $set: {
          hasSeenOnboarding: true,
          onboardingStep: "completed",
          updatedAt: new Date(),
        },
        $unset: {
          onboardingData: "",
        },
      },
    );
    console.log(
      `✅ [ORG-CREATION] onboardingStep set to "completed" for userId: ${userId}`,
    );
  }

  // ──────────────────────────────────────────────
  // 4b. App-managed trial (no Stripe subscription)
  // ──────────────────────────────────────────────
  // Used by databaseHooks.user.create.after when ENABLE_APP_TRIAL is ON.
  // Sets trial fields directly on the organization without creating a Stripe
  // subscription. stripeTrialActive: false discriminates this from a Stripe
  // trial (set elsewhere when subscriptionInfo.status === "trialing").
  if (appTrialDays && !subscriptionInfo) {
    await grantAppTrialIfEligible({
      mongoDb,
      userId,
      organizationId: organizationObjectId,
      appTrialDays,
    });
  }

  // ──────────────────────────────────────────────
  // 5. Create subscription (with duplicate key catch)
  // ──────────────────────────────────────────────
  if (subscriptionInfo) {
    result.subscriptionCreated = await attachSubscriptionToOrganization({
      mongoDb,
      organizationId: organizationObjectId,
      subscriptionInfo,
      sessionMetadata,
    });
  }

  // ──────────────────────────────────────────────
  // 6. Send invitations (with deduplication)
  // ──────────────────────────────────────────────
  if (orgInvitedMembers.length > 0) {
    try {
      const inviterUser = await mongoDb
        .collection("user")
        .findOne({ _id: new ObjectId(userId) });

      const org = await mongoDb
        .collection("organization")
        .findOne({ _id: organizationObjectId });

      if (inviterUser && org) {
        // Résolu une seule fois avant les envois concurrents : un import()
        // dynamique par membre invité entraînerait une résolution concurrente
        // du même module, ce qui peut retourner des instances différentes.
        const { sendOrganizationInvitationEmail } =
          await import("./auth-utils.js");

        const invitationResults = await Promise.allSettled(
          orgInvitedMembers
            .filter((m) => m && (m.email || m).toString().trim())
            .map(async (memberItem) => {
              const memberEmail =
                typeof memberItem === "string" ? memberItem : memberItem.email;
              const memberRole =
                typeof memberItem === "string"
                  ? "member"
                  : memberItem.role || "member";

              // Deduplication: check for existing pending invitation
              const existingInvitation = await mongoDb
                .collection("invitation")
                .findOne({
                  organizationId: organizationObjectId,
                  email: memberEmail.trim().toLowerCase(),
                  status: "pending",
                });

              if (existingInvitation) {
                console.log(
                  `♻️ [ORG-CREATION] Invitation already exists for ${memberEmail}, skipping`,
                );
                return { skipped: true, email: memberEmail };
              }

              const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

              const insertResult = await mongoDb
                .collection("invitation")
                .insertOne({
                  organizationId: organizationObjectId,
                  email: memberEmail.trim(),
                  role: memberRole,
                  inviterId: new ObjectId(userId),
                  status: "pending",
                  expiresAt,
                  createdAt: new Date(),
                });

              const invitationId = insertResult.insertedId.toString();

              await sendOrganizationInvitationEmail({
                id: invitationId,
                email: memberEmail.trim(),
                role: memberRole,
                organization: {
                  id: result.organizationId,
                  name: org.name,
                },
                inviter: {
                  user: {
                    id: userId,
                    name: inviterUser.name,
                    email: inviterUser.email,
                  },
                },
              });

              console.log(
                `✅ [ORG-CREATION] Invitation sent to ${memberEmail}`,
              );
              return { sent: true, email: memberEmail };
            }),
        );

        result.invitationsSent = invitationResults.filter(
          (r) => r.status === "fulfilled" && r.value?.sent,
        ).length;
        result.invitationErrors = invitationResults.filter(
          (r) => r.status === "rejected",
        ).length;

        console.log(
          `✅ [ORG-CREATION] Invitations: ${result.invitationsSent} sent, ${result.invitationErrors} errors`,
        );
      }
    } catch (inviteError) {
      console.error(`❌ [ORG-CREATION] Invitation error:`, inviteError);
    }
  }

  // ──────────────────────────────────────────────
  // 7. Clean pending data
  // ──────────────────────────────────────────────
  if (pendingOrgDataId) {
    mongoDb
      .collection("pending_org_data")
      .deleteOne({ _id: new ObjectId(pendingOrgDataId) })
      .catch(() => {});
  }

  return result;
}
