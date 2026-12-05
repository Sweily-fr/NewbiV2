// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ObjectId } from "mongodb";

/**
 * Accepter une invitation à un espace : le compte doit avoir prouvé qu'il
 * tient l'adresse invitée (jeton du lien reçu par e-mail, ou adresse
 * vérifiée). Un compte s'utilise sans vérification d'adresse : connaître
 * l'identifiant d'une invitation suffisait pour créer un compte à l'adresse
 * invitée et rejoindre l'espace.
 */

const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  getSessionFromCtx: vi.fn(),
  acceptInvitation: vi.fn(),
  invitationFindOne: vi.fn(),
  userFindOne: vi.fn(),
}));

vi.mock("better-auth/api", async (importOriginal) => ({
  ...(await importOriginal()),
  getSessionFromCtx: (...args) => m.getSessionFromCtx(...args),
}));
vi.mock("@/src/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args) => m.getSession(...args),
      acceptInvitation: (...args) => m.acceptInvitation(...args),
    },
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/src/lib/auth-utils", () => ({
  sendEmail: vi.fn(),
  sendReactivationEmail: vi.fn(),
}));
vi.mock("@/src/lib/email-templates", () => ({ emailTemplates: {} }));
const db = {
  collection: (name) => {
    if (name === "invitation") return { findOne: m.invitationFindOne };
    if (name === "user") {
      return { findOne: m.userFindOne, updateOne: vi.fn() };
    }
    return {
      findOne: vi.fn(async () => null),
      updateOne: vi.fn(),
      find: () => ({ toArray: async () => [] }),
    };
  },
};
vi.mock("@/src/lib/mongodb", () => ({
  mongoDb: db,
  getMongoDb: async () => db,
}));

import {
  INVITATION_TOKEN_HEADER,
  hasInvitationProof,
  invitationToken,
  isInvitationTokenValid,
} from "@/src/lib/invitation-token";
import { beforeSignInHook } from "@/src/lib/auth-hooks";

const invitationId = new ObjectId().toString();
const userId = new ObjectId().toString();
const EMAIL = "invitee@exemple.fr";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.BETTER_AUTH_SECRET = "secret-de-test-0123456789";
  m.userFindOne.mockResolvedValue({ emailVerified: false });
});

describe("Jeton du lien d'invitation", () => {
  it("valable pour cette invitation et cette adresse seulement", () => {
    const token = invitationToken(invitationId, EMAIL);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(isInvitationTokenValid(token, invitationId, EMAIL)).toBe(true);
    // Casse et espaces de l'adresse sans effet
    expect(
      isInvitationTokenValid(token, invitationId, " Invitee@Exemple.fr "),
    ).toBe(true);
    expect(
      isInvitationTokenValid(token, new ObjectId().toString(), EMAIL),
    ).toBe(false);
    expect(
      isInvitationTokenValid(token, invitationId, "autre@exemple.fr"),
    ).toBe(false);
  });

  it("jeton absent, mal formé ou d'un autre secret : refusé", () => {
    const token = invitationToken(invitationId, EMAIL);
    for (const valeur of [null, undefined, "", "x", 12, {}, `${token}x`]) {
      expect(isInvitationTokenValid(valeur, invitationId, EMAIL)).toBe(false);
    }
    process.env.BETTER_AUTH_SECRET = "un-autre-secret";
    expect(isInvitationTokenValid(token, invitationId, EMAIL)).toBe(false);
  });

  it("sans secret serveur : aucun jeton, aucun jeton accepté", () => {
    const token = invitationToken(invitationId, EMAIL);
    delete process.env.BETTER_AUTH_SECRET;
    expect(invitationToken(invitationId, EMAIL)).toBeNull();
    expect(isInvitationTokenValid(token, invitationId, EMAIL)).toBe(false);
  });
});

describe("Preuve de l'adresse invitée", () => {
  const user = { id: userId, email: EMAIL, emailVerified: false };

  it("jeton du lien : prouvée, sans lecture de la base", async () => {
    const token = invitationToken(invitationId, EMAIL);
    expect(await hasInvitationProof({ db, user, invitationId, token })).toBe(
      true,
    );
    expect(m.userFindOne).not.toHaveBeenCalled();
  });

  it("adresse vérifiée (session ou base) : prouvée", async () => {
    expect(
      await hasInvitationProof({
        db,
        user: { ...user, emailVerified: true },
        invitationId,
      }),
    ).toBe(true);
    m.userFindOne.mockResolvedValue({ emailVerified: true });
    expect(await hasInvitationProof({ db, user, invitationId })).toBe(true);
  });

  it("ni jeton ni adresse vérifiée : non prouvée", async () => {
    expect(await hasInvitationProof({ db, user, invitationId })).toBe(false);
    expect(
      await hasInvitationProof({ db, user, invitationId, token: "faux" }),
    ).toBe(false);
  });

  it("base illisible : non prouvée", async () => {
    m.userFindOne.mockRejectedValue(new Error("panne"));
    expect(await hasInvitationProof({ db, user, invitationId })).toBe(false);
  });
});

describe("/organization/accept-invitation (appel direct à Better Auth)", () => {
  const appel = (headers = new Headers()) =>
    beforeSignInHook({
      path: "/organization/accept-invitation",
      body: { invitationId },
      headers,
    });
  const session = (emailVerified) => ({
    user: { id: userId, email: EMAIL, emailVerified },
    session: { userId },
  });

  it("compte non vérifié, sans jeton : refusé", async () => {
    m.getSessionFromCtx.mockResolvedValue(session(false));
    await expect(appel()).rejects.toMatchObject({
      body: { code: "INVITATION_PROOF_REQUIRED" },
    });
  });

  it("compte non vérifié, jeton d'une autre invitation : refusé", async () => {
    m.getSessionFromCtx.mockResolvedValue(session(false));
    const headers = new Headers({
      [INVITATION_TOKEN_HEADER]: invitationToken(
        new ObjectId().toString(),
        EMAIL,
      ),
    });
    await expect(appel(headers)).rejects.toMatchObject({
      body: { code: "INVITATION_PROOF_REQUIRED" },
    });
  });

  it("compte non vérifié, jeton du lien : accepté", async () => {
    m.getSessionFromCtx.mockResolvedValue(session(false));
    const headers = new Headers({
      [INVITATION_TOKEN_HEADER]: invitationToken(invitationId, EMAIL),
    });
    await expect(appel(headers)).resolves.toBeUndefined();
  });

  it("compte vérifié, sans jeton : accepté", async () => {
    m.getSessionFromCtx.mockResolvedValue(session(true));
    await expect(appel()).resolves.toBeUndefined();
  });

  it("sans session : laissé à Better Auth", async () => {
    m.getSessionFromCtx.mockResolvedValue(null);
    await expect(appel()).resolves.toBeUndefined();
  });
});

describe("POST /api/invitations/[id] action accept", () => {
  const requete = (body) =>
    new Request(`http://localhost/api/invitations/${invitationId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const accepter = async (body) => {
    const { POST } = await import("@/app/api/invitations/[id]/route");
    return POST(requete(body), {
      params: Promise.resolve({ id: invitationId }),
    });
  };

  beforeEach(() => {
    m.invitationFindOne.mockResolvedValue({
      _id: new ObjectId(invitationId),
      email: EMAIL,
      status: "pending",
      organizationId: new ObjectId(),
    });
    m.acceptInvitation.mockResolvedValue({
      invitation: { organizationId: new ObjectId().toString() },
      member: { id: "m1" },
    });
  });

  it("compte non vérifié à l'adresse invitée, sans jeton : 403, rien n'est accepté", async () => {
    m.getSession.mockResolvedValue({
      user: { id: userId, email: EMAIL, emailVerified: false },
    });
    const res = await accepter({ action: "accept" });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("INVITATION_PROOF_REQUIRED");
    expect(m.acceptInvitation).not.toHaveBeenCalled();
  });

  it("jeton du lien : accepté, et transmis à Better Auth", async () => {
    m.getSession.mockResolvedValue({
      user: { id: userId, email: EMAIL, emailVerified: false },
    });
    const token = invitationToken(invitationId, EMAIL);
    const res = await accepter({ action: "accept", token });
    expect(res.status).toBe(200);
    const [{ headers, body }] = m.acceptInvitation.mock.calls[0];
    expect(body).toEqual({ invitationId });
    expect(headers.get(INVITATION_TOKEN_HEADER)).toBe(token);
  });

  it("autre compte : 403 sans révéler l'adresse invitée", async () => {
    m.getSession.mockResolvedValue({
      user: { id: userId, email: "curieux@exemple.fr", emailVerified: true },
    });
    const res = await accepter({ action: "accept" });
    expect(res.status).toBe(403);
    expect(JSON.stringify(await res.json())).not.toContain(EMAIL);
    expect(m.acceptInvitation).not.toHaveBeenCalled();
  });
});
