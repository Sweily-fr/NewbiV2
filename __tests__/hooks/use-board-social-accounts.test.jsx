import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { MockedProvider } from "@apollo/client/testing";
import { GraphQLError } from "graphql";
import {
  CONNECT_SOCIAL_ACCOUNT,
  DETACH_SOCIAL_ACCOUNT_FROM_BOARD,
} from "@/src/graphql/socialPublishingQueries";

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock("@/src/components/ui/sonner", () => ({ toast }));

import {
  useBoardSocialAccountActions,
  useConnectSocialAccount,
} from "@/src/hooks/useSocialPublishing";

const DEFAULT_OPTIONS = { mutate: { errorPolicy: "all" } };

function wrapper(mocks) {
  return function ApolloWrapper({ children }) {
    return (
      <MockedProvider mocks={mocks} defaultOptions={DEFAULT_OPTIONS}>
        {children}
      </MockedProvider>
    );
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("comptes de réseaux sociaux d'un tableau", () => {
  it("connexion lancée depuis un tableau : boardId transmis à l'API", async () => {
    const mocks = [
      {
        request: {
          query: CONNECT_SOCIAL_ACCOUNT,
          variables: {
            platform: "twitter",
            returnTo: "/dashboard/outils/kanban/b1?socialAccounts=open",
            boardId: "b1",
            workspaceId: "w1",
          },
        },
        result: { errors: [new GraphQLError("Tableau introuvable.")] },
      },
    ];
    const { result } = renderHook(
      () => useConnectSocialAccount("w1", { boardId: "b1" }),
      { wrapper: wrapper(mocks) },
    );
    await act(() =>
      result.current.connect(
        "twitter",
        "/dashboard/outils/kanban/b1?socialAccounts=open",
      ),
    );
    // Le mock n'a répondu que parce que boardId faisait partie des variables
    expect(toast.error).toHaveBeenCalledWith("Tableau introuvable.");
  });

  it("retirer un compte du tableau : succès annoncé", async () => {
    const mocks = [
      {
        request: {
          query: DETACH_SOCIAL_ACCOUNT_FROM_BOARD,
          variables: { accountId: "a1", boardId: "b1", workspaceId: "w1" },
        },
        result: { data: { detachSocialAccountFromBoard: true } },
      },
    ];
    const { result } = renderHook(
      () => useBoardSocialAccountActions({ boardId: "b1", workspaceId: "w1" }),
      { wrapper: wrapper(mocks) },
    );
    let ok;
    await act(async () => {
      ok = await result.current.detach({ id: "a1", platform: "twitter" });
    });
    expect(ok).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("Compte X retiré du tableau");
    expect(result.current.pendingId).toBeNull();
  });
});
