import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const connect = vi.hoisted(() => vi.fn());
const attach = vi.hoisted(() => vi.fn(async () => true));
const detach = vi.hoisted(() => vi.fn(async () => true));
const social = vi.hoisted(() => ({ current: null }));

vi.mock("@/src/hooks/useSocialPublishing", async (importOriginal) => ({
  ...(await importOriginal()),
  useConnectSocialAccount: (workspaceId, options) => {
    connect.options = options;
    return { connect, connecting: null };
  },
  useBoardSocialAccountActions: () => ({ attach, detach, pendingId: null }),
}));
vi.mock(
  "@/app/dashboard/outils/kanban/[id]/components/social/SocialPostsProvider",
  () => ({ useSocialPublishing: () => social.current }),
);

import { BoardSocialAccountsDialog } from "@/app/dashboard/outils/kanban/[id]/components/social/BoardSocialAccountsDialog";

const account = (fields) => ({
  displayName: null,
  avatarUrl: null,
  status: "active",
  connector: null,
  capabilities: {},
  ...fields,
});

beforeEach(() => {
  vi.clearAllMocks();
  social.current = {
    boardId: "b1",
    workspaceId: "w1",
    isReadOnly: false,
    status: {
      canManageAccounts: true,
      accounts: [
        account({ id: "a1", platform: "twitter", username: "client_a" }),
      ],
      attachableAccounts: [
        account({ id: "a2", platform: "instagram", username: "client_b" }),
      ],
      connectors: [
        { key: "linkedin", platform: "linkedin", label: "LinkedIn" },
      ],
    },
  };
});

describe("réseaux sociaux du tableau", () => {
  it("liste les comptes du tableau, ajoute un compte de l'espace, connecte un nouveau compte rattaché au tableau", () => {
    render(<BoardSocialAccountsDialog open onOpenChange={() => {}} />);
    expect(screen.getByText("@client_a")).toBeInTheDocument();
    expect(screen.getByText("@client_b")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Ajouter/ }));
    expect(attach).toHaveBeenCalledWith(expect.objectContaining({ id: "a2" }));

    fireEvent.click(screen.getByRole("button", { name: /LinkedIn/ }));
    expect(connect.options).toEqual({ boardId: "b1" });
    expect(connect).toHaveBeenCalledWith(
      "linkedin",
      expect.stringMatching(/\?socialAccounts=open$/),
      { connector: "linkedin" },
    );
  });

  it("déconnecter du tableau après confirmation", async () => {
    render(<BoardSocialAccountsDialog open onOpenChange={() => {}} />);
    fireEvent.click(
      screen.getByRole("button", { name: /Déconnecter .* de ce tableau/ }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Déconnecter" }));
    expect(detach).toHaveBeenCalledWith(expect.objectContaining({ id: "a1" }));
  });

  it("sans le droit de gérer les comptes : lecture seule", () => {
    social.current.status.canManageAccounts = false;
    render(<BoardSocialAccountsDialog open onOpenChange={() => {}} />);
    expect(screen.queryByRole("button", { name: /Ajouter/ })).toBeNull();
    expect(
      screen.getByText(/Votre rôle ne permet pas de gérer/),
    ).toBeInTheDocument();
  });
});
