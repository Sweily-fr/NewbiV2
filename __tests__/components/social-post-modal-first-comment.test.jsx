import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

// Objets hissés et STABLES d'un rendu à l'autre (comme le cache Apollo)
const social = vi.hoisted(() => ({ value: null }));
const mutations = vi.hoisted(() => ({
  upload: vi.fn(),
  uploadVideo: vi.fn(),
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

const formatGroup = (label) =>
  screen.getByRole("radiogroup", { name: `Format ${label}` });
const chooseStory = (label) =>
  fireEvent.click(
    within(formatGroup(label)).getByRole("radio", { name: "Story" }),
  );

async function addPhotos(sizes) {
  sizes.forEach(([width, height], index) => {
    mutations.upload.mockResolvedValueOnce({
      id: `m${index + 1}`,
      url: `https://api.newbi.fr/social-media/m${index + 1}.jpg`,
      width,
      height,
    });
  });
  const files = sizes.map(
    (_, index) =>
      new File([new Uint8Array(8)], `photo-${index + 1}.jpg`, {
        type: "image/jpeg",
      }),
  );
  await act(async () => {
    fireEvent.change(screen.getByTestId("social-post-photo-input"), {
      target: { files },
    });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mutations.schedule.mockResolvedValue({
    post: { id: "p1", status: "scheduled", scheduledFor: null },
  });
  if (!URL.createObjectURL) URL.createObjectURL = () => "blob:local";
  setAccounts([INSTAGRAM, FACEBOOK]);
});

describe("fenêtre de programmation : premier commentaire", () => {
  it("proposé pour le fil, retiré en story, envoyé avec le post", async () => {
    setAccounts([FACEBOOK]);
    // Seul compte connecté : choisi d'office
    render(<SocialPostModal open onClose={vi.fn()} post={null} />);
    fireEvent.change(screen.getByLabelText("Texte"), {
      target: { value: "Bonjour" },
    });
    fireEvent.change(screen.getByLabelText(/Premier commentaire/), {
      target: { value: "#boulangerie #pain" },
    });
    expect(screen.getByText("18 / 8000 (Facebook)")).toBeTruthy();

    // Story : pas de commentaire possible
    chooseStory("Facebook");
    expect(screen.queryByLabelText(/Premier commentaire/)).toBeNull();
    fireEvent.click(
      within(formatGroup("Facebook")).getByRole("radio", {
        name: "Publication",
      }),
    );

    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: /Programmer le post/ }),
      ),
    );
    expect(mutations.schedule).toHaveBeenCalledWith(
      expect.objectContaining({ firstComment: "#boulangerie #pain" }),
    );
  });

  it("absent pour X seul", () => {
    setAccounts([
      { ...FACEBOOK, id: "a-x", platform: "twitter", username: "martin" },
    ]);
    render(<SocialPostModal open onClose={vi.fn()} post={null} />);
    expect(screen.queryByLabelText(/Premier commentaire/)).toBeNull();
  });

  it("sans commentaire : rien d'envoyé", async () => {
    setAccounts([FACEBOOK]);
    render(<SocialPostModal open onClose={vi.fn()} post={null} />);
    fireEvent.change(screen.getByLabelText("Texte"), {
      target: { value: "Bonjour" },
    });
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: /Programmer le post/ }),
      ),
    );
    expect(mutations.schedule.mock.calls[0][0].firstComment).toBeUndefined();
  });
});
