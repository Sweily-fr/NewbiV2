import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Jeton du lien d'une invitation à un espace.
 *
 * L'identifiant d'une invitation (ObjectId MongoDB : date + compteur) n'est
 * pas un secret, et un compte s'utilise sans avoir prouvé son adresse
 * e-mail. Qui connaissait l'identifiant pouvait donc créer un compte à
 * l'adresse invitée et rejoindre l'espace à la place de l'invité.
 *
 * Le lien envoyé par e-mail porte désormais ce jeton, calculé avec le secret
 * du serveur : le présenter prouve qu'on a reçu l'e-mail. Sans lui,
 * l'invitation ne s'accepte qu'avec une adresse e-mail vérifiée.
 *
 * Rien n'est stocké : le jeton se recalcule à partir de l'identifiant et de
 * l'adresse invitée.
 */
const EN_TETE = "x-invitation-token";
export const INVITATION_TOKEN_HEADER = EN_TETE;

function secret() {
  return process.env.BETTER_AUTH_SECRET || "";
}

function signature(invitationId, email) {
  return createHmac("sha256", secret())
    .update(
      `invitation:${String(invitationId)}:${String(email).trim().toLowerCase()}`,
    )
    .digest("base64url");
}

/** Jeton à placer dans le lien de l'e-mail, ou null sans secret serveur. */
export function invitationToken(invitationId, email) {
  if (!secret() || !invitationId || typeof email !== "string" || !email) {
    return null;
  }
  return signature(invitationId, email);
}

/** Le jeton présenté est-il celui de cette invitation pour cette adresse ? */
export function isInvitationTokenValid(token, invitationId, email) {
  if (
    !secret() ||
    typeof token !== "string" ||
    !token ||
    !invitationId ||
    typeof email !== "string" ||
    !email
  ) {
    return false;
  }
  const attendu = Buffer.from(signature(invitationId, email));
  const recu = Buffer.from(token);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}

export const INVITATION_PROOF_MESSAGE =
  "Pour accepter cette invitation, ouvrez le lien reçu par e-mail ou vérifiez d'abord votre adresse e-mail.";

/**
 * Le compte a-t-il prouvé qu'il tient l'adresse invitée ? Soit par le jeton
 * du lien reçu par e-mail, soit par une adresse vérifiée (relue en base : la
 * session peut dater d'avant la vérification). Base illisible : refus.
 *
 * @param {{ db: import("mongodb").Db, user: { id: string, email: string, emailVerified?: boolean }, invitationId: string, token?: string|null }} params
 */
export async function hasInvitationProof({ db, user, invitationId, token }) {
  if (!user?.id || !user.email) return false;
  if (isInvitationTokenValid(token, invitationId, user.email)) return true;
  if (user.emailVerified === true) return true;
  try {
    const { ObjectId } = await import("mongodb");
    if (!ObjectId.isValid(String(user.id))) return false;
    const doc = await db
      .collection("user")
      .findOne(
        { _id: new ObjectId(String(user.id)) },
        { projection: { emailVerified: 1 } },
      );
    return doc?.emailVerified === true;
  } catch (error) {
    console.error(
      "⚠️ [invitation] adresse vérifiée illisible, invitation refusée:",
      error?.message,
    );
    return false;
  }
}
