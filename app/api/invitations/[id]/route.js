import { auth } from "@/src/lib/auth";
import { predefinedRoleLabel } from "@/src/lib/role-labels";
import { headers } from "next/headers";
import { emailTemplates } from "@/src/lib/email-templates";
import { sendEmail } from "@/src/lib/auth-utils";
import { withErrorHandler } from "@/src/lib/security";
import { createIpRateLimiter } from "@/src/lib/security/ip-rate-limit";

// Lecture publique (page d'invitation avant connexion) : 60 lectures par
// quart d'heure et par adresse. AUTH_RATE_LIMIT_MAX ne sert qu'à la relever
// (tests de bout en bout, où toutes les pages viennent de la même adresse).
const isRateLimited = createIpRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Math.max(60, Number(process.env.AUTH_RATE_LIMIT_MAX) || 0),
});

export async function GET(request, { params }) {
  try {
    if (isRateLimited(request)) {
      return Response.json(
        { error: "Trop de requêtes, réessayez dans quelques minutes" },
        { status: 429 },
      );
    }
    const { id } = await params;

    // Accès direct à MongoDB pour récupérer l'invitation
    const { mongoDb } = await import("@/src/lib/mongodb");
    const { ObjectId } = await import("mongodb");

    // Lien tronqué ou mal formé : introuvable, pas une erreur serveur
    if (!ObjectId.isValid(id)) {
      return Response.json(
        { error: "Invitation non trouvée" },
        { status: 404 },
      );
    }

    // Récupérer l'invitation directement depuis MongoDB par _id
    const invitation = await mongoDb
      .collection("invitation")
      .findOne({ _id: new ObjectId(id) });

    if (!invitation) {
      return Response.json(
        { error: "Invitation non trouvée" },
        { status: 404 },
      );
    }

    // Enrichir avec les données d'organisation
    let organizationName = "Organisation inconnue";
    if (invitation.organizationId) {
      try {
        const organization = await mongoDb
          .collection("organization")
          .findOne({ _id: invitation.organizationId });

        organizationName = organization?.name || organizationName;
      } catch (orgError) {
        console.warn("⚠️ Erreur récupération organisation:", orgError);
      }
    }

    // Nom affiché du rôle : libellé prédéfini ou nom du rôle personnalisé
    let roleName = predefinedRoleLabel(invitation.role, null);
    if (!roleName && invitation.organizationId) {
      try {
        const customRole = await mongoDb
          .collection("organizationRole")
          .findOne({
            organizationId: invitation.organizationId,
            role: invitation.role,
          });
        roleName = customRole?.name || null;
      } catch (roleError) {
        console.warn("⚠️ Erreur récupération rôle:", roleError?.message);
      }
    }

    // Principle 15: minimum data returned for pre-login page.
    // email, organizationId, inviterId all removed — not needed for UI display.
    const enrichedInvitation = {
      id: invitation._id.toString(),
      status: invitation.status,
      organizationName,
      role: invitation.role,
      roleName: roleName || "Rôle personnalisé",
      expiresAt: invitation.expiresAt,
    };

    return Response.json(enrichedInvitation);
  } catch (error) {
    console.error("❌ Erreur lors de la récupération de l'invitation:", error);
    return Response.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

async function postHandler(request, { params }) {
  console.log("🔵 POST /api/invitations/[id] - Début");

  const { id } = await params;
  const { action, token } = await request.json();

  // Lien tronqué ou mal formé : introuvable, pas une erreur serveur
  if (!(await import("mongodb")).ObjectId.isValid(id)) {
    return Response.json({ error: "Invitation non trouvée" }, { status: 404 });
  }

  console.log(`📋 Invitation ID: ${id}, Action: ${action}`);

  // Récupérer la session utilisateur
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  console.log(
    `👤 Session utilisateur:`,
    session?.user?.email || "Non connecté",
  );

  if (!session?.user) {
    console.log("❌ Non authentifié");
    return Response.json({ error: "Non authentifié" }, { status: 401 });
  }

  if (action === "accept") {
    console.log("✅ Action: Accepter l'invitation");

    // Vérifier que l'utilisateur est bien le destinataire de l'invitation
    const { mongoDb } = await import("@/src/lib/mongodb");
    const { ObjectId } = await import("mongodb");

    const invitation = await mongoDb
      .collection("invitation")
      .findOne({ _id: new ObjectId(id) });

    if (!invitation) {
      console.log("❌ Invitation non trouvée");
      return Response.json(
        { error: "Invitation non trouvée" },
        { status: 404 },
      );
    }

    // Vérifier si l'invitation a expiré
    if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) {
      console.log(`❌ Invitation expirée: ${invitation.expiresAt}`);
      return Response.json(
        {
          error: "Invitation expirée",
          details: `Cette invitation a expiré le ${new Date(invitation.expiresAt).toLocaleDateString("fr-FR")}. Veuillez demander une nouvelle invitation.`,
        },
        { status: 410 },
      );
    }

    // Vérifier si l'invitation a déjà été traitée
    if (invitation.status !== "pending") {
      console.log(`❌ Invitation déjà traitée: ${invitation.status}`);
      return Response.json(
        {
          error: "Invitation déjà traitée",
          details: `Cette invitation a déjà été ${invitation.status === "accepted" ? "acceptée" : invitation.status === "rejected" ? "refusée" : "annulée"}.`,
        },
        { status: 400 },
      );
    }

    if (invitation.email.toLowerCase() !== session.user.email.toLowerCase()) {
      console.log(
        "❌ L'utilisateur n'est pas le destinataire de cette invitation",
      );
      // L'adresse invitée n'est pas donnée : connaître l'identifiant d'une
      // invitation ne doit pas révéler à qui elle est adressée
      return Response.json(
        {
          error: "Vous n'êtes pas le destinataire de cette invitation",
          details: `Cette invitation a été envoyée à une autre adresse que ${session.user.email}. Connectez-vous avec le compte invité.`,
        },
        { status: 403 },
      );
    }

    // Le compte doit avoir prouvé qu'il tient l'adresse invitée : jeton du
    // lien reçu par e-mail, ou adresse vérifiée. Un compte s'utilise sans
    // vérification d'adresse : sans ce contrôle, connaître l'identifiant
    // d'une invitation suffisait pour créer un compte à l'adresse invitée et
    // rejoindre l'espace. Le même contrôle est tenu par Better Auth
    // (auth-hooks.js) pour un appel direct.
    const {
      INVITATION_TOKEN_HEADER,
      INVITATION_PROOF_MESSAGE,
      hasInvitationProof,
    } = await import("@/src/lib/invitation-token");
    const invitationToken = typeof token === "string" ? token : null;
    if (
      !(await hasInvitationProof({
        db: mongoDb,
        user: session.user,
        invitationId: id,
        token: invitationToken,
      }))
    ) {
      return Response.json(
        {
          error: "Adresse e-mail à confirmer",
          details: INVITATION_PROOF_MESSAGE,
          code: "INVITATION_PROOF_REQUIRED",
        },
        { status: 403 },
      );
    }

    // NOTE: La vérification de limite se fait à l'ENVOI de l'invitation, pas à l'acceptation
    // Si une invitation existe et est valide, l'acceptation doit fonctionner

    // ÉTAPE 1: Accepter l'invitation (rejoint l'organisation de l'owner)
    console.log("🔄 ÉTAPE 1: Appel Better Auth acceptInvitation...");
    console.log(`📋 _id MongoDB: ${id}`);

    let result;
    try {
      const acceptHeaders = new Headers(await headers());
      acceptHeaders.delete(INVITATION_TOKEN_HEADER);
      if (invitationToken) {
        acceptHeaders.set(INVITATION_TOKEN_HEADER, invitationToken);
      }
      result = await auth.api.acceptInvitation({
        headers: acceptHeaders,
        body: { invitationId: id },
      });
    } catch (acceptError) {
      console.error("❌ Erreur acceptInvitation:", acceptError);
      throw acceptError;
    }

    console.log("📊 Résultat acceptInvitation:", result);

    // Better Auth retourne { invitation: {...}, member: {...} }
    const organizationId =
      result?.invitation?.organizationId || result?.organizationId;

    if (!result || !organizationId) {
      console.log("❌ Échec acceptInvitation: pas d'organizationId");
      return Response.json(
        { error: "Échec de l'acceptation de l'invitation" },
        { status: 500 },
      );
    }

    console.log(
      `✅ ÉTAPE 1 OK: Membre ajouté à l'organisation ${organizationId}`,
    );

    // ÉTAPE 2: Nettoyer les flags d'utilisateur invité
    // L'utilisateur est maintenant un membre à part entière
    try {
      console.log("🔄 ÉTAPE 2: Nettoyage des flags utilisateur invité...");
      await mongoDb.collection("user").updateOne(
        { _id: new ObjectId(session.user.id) },
        {
          $set: {
            isInvitedUser: false,
            pendingInvitationId: "",
            hasSeenOnboarding: true,
            onboardingStep: "completed",
          },
        },
      );
      console.log(
        "✅ ÉTAPE 2 OK: Flags utilisateur nettoyés + onboarding complété",
      );
    } catch (cleanupError) {
      console.warn("⚠️ Erreur nettoyage flags (non-bloquant):", cleanupError);
    }

    // ÉTAPE 3: Définir l'organisation comme active IMMÉDIATEMENT
    try {
      console.log("🔄 ÉTAPE 3: Appel Better Auth setActiveOrganization...");
      await auth.api.setActiveOrganization({
        headers: await headers(),
        body: { organizationId },
      });
      console.log(
        `✅ ÉTAPE 3 OK: Organisation ${organizationId} définie comme active (session courante)`,
      );

      // ✅ FIX CRITIQUE: Mettre à jour TOUTES les sessions de l'utilisateur
      // Pas seulement la session actuelle (pour les appareils multiples)
      const updateResult = await mongoDb
        .collection("session")
        .updateMany(
          { userId: new ObjectId(session.user.id) },
          { $set: { activeOrganizationId: organizationId } },
        );
      console.log(
        `✅ ÉTAPE 3 OK: ${updateResult.modifiedCount} session(s) mise(s) à jour avec organizationId`,
      );
    } catch (orgError) {
      console.error("⚠️ Erreur setActiveOrganization:", orgError);
      // Ne pas bloquer si ça échoue, mais logger l'erreur
    }

    // ÉTAPE 4 (facturation des sièges) : SUPPRIMÉE.
    // La synchro Stripe est déjà déclenchée par le hook Better Auth
    // `afterAcceptInvitation` (src/lib/auth-plugins.js) lors de l'ÉTAPE 1.
    // La refaire ici la lançait DEUX fois en concurrence → risque de double
    // création d'item de siège (le create utilisait une clé d'idempotence non
    // stable). On garde l'unique appel via le hook.

    // ÉTAPE 5: Envoyer les emails de notification (NON-BLOQUANT)
    try {
      console.log("🔄 ÉTAPE 5: Envoi des emails de notification...");

      console.log("📋 Récupération des informations...");
      console.log("Organization ID:", organizationId);
      console.log("Inviter ID:", result.invitation.inviterId);
      console.log("Member User ID:", result.member.userId);

      // Récupérer les informations complètes (convertir les IDs en ObjectId)
      const [organization, inviter, memberUser] = await Promise.all([
        mongoDb
          .collection("organization")
          .findOne({ _id: new ObjectId(organizationId) }),
        mongoDb
          .collection("user")
          .findOne({ _id: new ObjectId(result.invitation.inviterId) }),
        mongoDb
          .collection("user")
          .findOne({ _id: new ObjectId(result.member.userId) }),
      ]);

      console.log("📊 Données récupérées:");
      console.log("- Organization:", organization?.name);
      console.log("- Inviter:", inviter?.email);
      console.log("- Member:", memberUser?.email);

      // Trouver l'owner de l'organisation
      const ownerMember = await mongoDb.collection("member").findOne({
        organizationId: new ObjectId(organizationId),
        role: "owner",
      });

      const owner = ownerMember
        ? await mongoDb.collection("user").findOne({
            _id: new ObjectId(ownerMember.userId),
          })
        : null;

      console.log("- Owner:", owner?.email);

      const emailData = {
        organization: { name: organization?.name || "Organisation" },
        member: {
          user: {
            name: memberUser?.name,
            email: memberUser?.email,
          },
          role: result.member.role,
        },
      };

      // Envoyer l'email à l'owner (si différent de l'inviter)
      if (owner && owner.email !== inviter?.email) {
        console.log(`📧 Envoi email à l'owner: ${owner.email}`);
        await sendEmail({
          to: owner.email,
          subject: `${memberUser?.name || memberUser?.email} a rejoint ${organization?.name}`,
          html: emailTemplates.memberJoinedNotificationOwner(emailData),
        });
        console.log(`✅ Email envoyé à l'owner: ${owner.email}`);
      } else {
        console.log(
          `ℹ️ Pas d'email à l'owner (owner = inviter ou owner non trouvé)`,
        );
      }

      // Envoyer l'email à l'inviter
      if (inviter?.email) {
        console.log(`📧 Envoi email à l'inviter: ${inviter.email}`);
        await sendEmail({
          to: inviter.email,
          subject: `${memberUser?.name || memberUser?.email} a accepté votre invitation`,
          html: emailTemplates.memberJoinedNotificationInviter(emailData),
        });
        console.log(`✅ Email envoyé à l'inviter: ${inviter.email}`);
      }

      // Envoyer l'email de confirmation au nouveau membre
      if (memberUser?.email) {
        console.log(
          `📧 Envoi email de confirmation au membre: ${memberUser.email}`,
        );
        await sendEmail({
          to: memberUser.email,
          subject: `Bienvenue dans ${organization?.name}`,
          html: emailTemplates.memberJoinedConfirmation(emailData),
        });
        console.log(
          `✅ Email de confirmation envoyé au nouveau membre: ${memberUser.email}`,
        );
      }

      console.log("✅ ÉTAPE 5 OK: Emails de notification envoyés");
    } catch (emailError) {
      // NE PAS bloquer si l'envoi d'email échoue
      console.error("⚠️ Erreur envoi emails (non-bloquant):", emailError);
      console.error("Stack:", emailError.stack);
      // Continuer sans erreur
    }

    console.log("✅ TOUTES LES ÉTAPES TERMINÉES AVEC SUCCÈS");
    return Response.json({
      success: true,
      organizationId,
      member: result.member,
    });
  } else if (action === "reject") {
    // Vérifier l'invitation avant de la rejeter
    const { mongoDb } = await import("@/src/lib/mongodb");
    const { ObjectId } = await import("mongodb");

    const invitation = await mongoDb
      .collection("invitation")
      .findOne({ _id: new ObjectId(id) });

    if (!invitation) {
      return Response.json(
        { error: "Invitation non trouvée" },
        { status: 404 },
      );
    }

    // Seul le destinataire peut refuser une invitation : sans ce contrôle,
    // n'importe quel compte connecté pouvait passer en « refusée » une
    // invitation d'un autre (y compris déjà acceptée ou annulée).
    if (
      String(invitation.email || "").toLowerCase() !==
      String(session.user.email || "").toLowerCase()
    ) {
      return Response.json(
        { error: "Vous n'êtes pas le destinataire de cette invitation" },
        { status: 403 },
      );
    }

    // Déjà traitée (acceptée, refusée, annulée) : rien à changer, son
    // statut reste celui de l'historique.
    if (invitation.status !== "pending") {
      return Response.json({ success: true });
    }

    // En attente mais expirée : la marquer comme refusée directement
    if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) {
      await mongoDb
        .collection("invitation")
        .updateOne({ _id: new ObjectId(id) }, { $set: { status: "rejected" } });
      return Response.json({ success: true });
    }

    const result = await auth.api.rejectInvitation({
      headers: await headers(),
      body: { invitationId: id },
    });
    return Response.json(result);
  } else {
    return Response.json({ error: "Action non valide" }, { status: 400 });
  }
}

export const POST = withErrorHandler(postHandler);
