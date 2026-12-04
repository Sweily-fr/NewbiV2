import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

// Objets hissés et STABLES d'un rendu à l'autre (comme le cache Apollo)
const social = vi.hoisted(() => ({ value: null }));
const mutations = vi.hoisted(() => ({
  upload: vi.fn(),
  uploadVideo: vi.fn(),
  importTaskAttachment: vi.fn(),
  schedule: vi.fn(),
  update: vi.fn(),
}));

vi.mock(
  "@/app/dashboard/outils/kanban/[id]/components/social/SocialPostsProvider",
  () => ({ useSocialPublishing: () => social.value }),
);
vi.mock("@/src/hooks/useSocialPublishing", async (importOriginal) => ({
  ...(await importOriginal()),
  useConnectSocialAccount: () => ({ connect: vi.fn(), connecting: null }),
  useBoardSocialAccountActions: () => ({
    attach: vi.fn(async () => true),
    detach: vi.fn(async () => true),
    pendingId: null,
  }),
}));
vi.mock("@/src/components/ui/sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import { SocialPostModal } from "@/app/dashboard/outils/kanban/[id]/components/social/SocialPostModal";

const caps = (overrides = {}) => ({
  stories: false,
  sounds: false,
  drafts: false,
  draftsNeedReconnect: false,
  ...overrides,
});
const INSTAGRAM = {
  id: "a-ig",
  platform: "instagram",
  username: "boulangerie.martin",
  status: "active",
  connector: null,
  capabilities: caps({ stories: true }),
};
const FACEBOOK = {
  id: "a-fb",
  platform: "facebook",
  displayName: "Boulangerie Martin",
  status: "active",
  connector: null,
  capabilities: caps({ stories: true }),
};

function setAccounts(accounts) {
  social.value = {
    boardId: "b1",
    workspaceId: "w1",
    columns: [{ id: "c1", title: "Idées" }],
    mutations,
    status: {
      enabled: true,
      canManageAccounts: true,
      canSchedule: true,
      platforms: [...new Set(accounts.map((a) => a.platform))],
      xPostQuota: null,
      accounts,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mutations.schedule.mockResolvedValue({
    post: { id: "p1", status: "scheduled", scheduledFor: null },
  });
  if (!URL.createObjectURL) URL.createObjectURL = () => "blob:local";
  setAccounts([INSTAGRAM]);
});

const TASK = {
  id: "t1",
  title: "Teaser collection",
  description: "<p>Nouvelle <strong>robe</strong> en boutique</p>",
  // Dans dix jours, à 9 h UTC
  dueDate: (() => {
    const d = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    d.setUTCHours(9, 0, 0, 0);
    return d.toISOString();
  })(),
  images: [
    {
      id: "i1",
      url: "https://cdn.newbi.fr/kanban/photo.jpg",
      fileName: "photo.jpg",
      contentType: "image/jpeg",
    },
    {
      id: "i2",
      url: "https://cdn.newbi.fr/kanban/brief.pdf",
      fileName: "brief.pdf",
      contentType: "application/pdf",
    },
  ],
};

describe("fenêtre de programmation : tâche convertie en post", () => {
  it("reprend texte, échéance et photos, et programme sur la tâche", async () => {
    mutations.importTaskAttachment.mockResolvedValue({
      id: "m1",
      kind: "image",
      status: "ready",
      url: "https://api.newbi.fr/social-media/m1.jpg",
      width: 1080,
      height: 1080,
    });

    await act(async () => {
      render(
        <SocialPostModal
          open
          onClose={vi.fn()}
          post={null}
          sourceTask={TASK}
        />,
      );
    });

    expect(screen.getByText("Convertir la tâche en post")).toBeTruthy();
    expect(screen.getByLabelText("Texte").value).toBe(
      "Teaser collection\n\nNouvelle robe en boutique",
    );
    // La tâche garde sa colonne : pas de choix de colonne
    expect(screen.queryByText("Placer la carte dans")).toBeNull();
    // Seule la photo est reprise (pas le PDF)
    // Reprise par l'API (pas de téléchargement dans le navigateur)
    expect(mutations.importTaskAttachment).toHaveBeenCalledTimes(1);
    expect(mutations.importTaskAttachment.mock.calls[0].slice(0, 2)).toEqual([
      "t1",
      "i1",
    ]);
    expect(mutations.upload).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Programmer le post/ }),
      );
    });
    const input = mutations.schedule.mock.calls[0][0];
    expect(input.taskId).toBe("t1");
    expect(input.columnId).toBeUndefined();
    expect(input.mediaIds).toEqual(["m1"]);
    expect(input.scheduledFor).toBe(TASK.dueDate);
  });

  it("pièce jointe refusée par l'API : retirée, message de l'API affiché", async () => {
    const { toast } = await import("@/src/components/ui/sonner");
    mutations.importTaskAttachment.mockRejectedValue(
      Object.assign(new Error("Image trop lourde (20 Mo maximum)."), {
        graphQLErrors: [{ message: "Image trop lourde (20 Mo maximum)." }],
      }),
    );
    await act(async () => {
      render(
        <SocialPostModal
          open
          onClose={vi.fn()}
          post={null}
          sourceTask={TASK}
        />,
      );
    });
    expect(mutations.importTaskAttachment).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("1 / 10")).toBeNull();
  });
});
