/**
 * Page d'une invitation, où l'invité l'accepte ou la refuse lui-même.
 * L'adresse (?email=) vient du lien reçu par e-mail ; elle n'est reprise que
 * pour préremplir la page. Le jeton (?token=) vient du même lien : il
 * prouve, à l'acceptation, que l'invité a bien reçu l'e-mail (vérifié par le
 * serveur, cf. invitation-token.js).
 */
export function invitationPagePath(invitationId, email, token) {
  const id = String(invitationId || "");
  if (!/^[0-9a-f]{24}$/i.test(id)) return null;
  const params = [];
  if (typeof email === "string" && email) {
    params.push(`email=${encodeURIComponent(email)}`);
  }
  if (typeof token === "string" && INVITATION_TOKEN_SHAPE.test(token)) {
    params.push(`token=${encodeURIComponent(token)}`);
  }
  return `/accept-invitation/${id}${params.length ? `?${params.join("&")}` : ""}`;
}

// Forme d'un jeton d'invitation (HMAC-SHA256 en base64url)
const INVITATION_TOKEN_SHAPE = /^[A-Za-z0-9_-]{20,128}$/;

/** Jeton d'invitation lu dans une adresse, ou null s'il n'en a pas la forme. */
export function readInvitationToken(value) {
  return typeof value === "string" && INVITATION_TOKEN_SHAPE.test(value)
    ? value
    : null;
}
