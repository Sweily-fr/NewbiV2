import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

/**
 * Inscription simplifiée : après la création du compte, un seul écran
 * demande le nom de l'entreprise (pas de SIRET, pas de choix d'offre) puis
 * envoie sur Stripe pour démarrer l'essai de 7 jours du plan Standard.
 */

const mockReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplace, back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

let session;
const baseUser = {
  id: "507f1f77bcf86cd799439011",
  email: "u@x.fr",
  onboardingStep: "workspace",
  createdAt: "2026-01-01T00:00:00.000Z",
};

vi.mock("@/src/lib/auth-client", () => ({
  signIn: { social: vi.fn() },
  performLogout: vi.fn(),
  useSession: () => ({ data: session, isPending: false, refetch: vi.fn() }),
  authClient: { getSession: vi.fn() },
}));

vi.mock("@/src/components/ui/sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));
vi.mock("@/src/components/seo/seo-head", () => ({ default: () => null }));
vi.mock("@/src/components/seo/seo-metadata", () => ({ JsonLd: () => null }));
vi.mock("@/src/hooks/use-seo", () => ({ useAuthSEO: () => ({}) }));
vi.mock("@/src/utils/trackEvent", () => ({ trackSignupConversion: vi.fn() }));
vi.mock("@/src/lib/attribution", () => ({ sendAttribution: vi.fn() }));
vi.mock("@/app/auth/signup/registerForm", () => ({ default: () => null }));

import SignUpPage from "@/app/auth/signup/page";

function mockFetch() {
  const fetchMock = vi.fn(async (url) => {
    const json = (body) => ({ ok: true, json: async () => body });
    if (url === "/api/onboarding/step") return json({ changed: true });
    if (url === "/api/create-org-subscription") {
      return json({ url: "https://checkout.stripe.com/c/pay/test" });
    }
    throw new Error(`fetch inattendu : ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const bodies = (fetchMock, url) =>
  fetchMock.mock.calls
    .filter(([u]) => u === url)
    .map(([, init]) => JSON.parse(init.body));

describe("Inscription avec essai gratuit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Inscription par e-mail : nom de la personne inconnu.
    session = { user: { ...baseUser, name: "" } };
    // jsdom ne navigue pas : on remplace location pour lire la redirection.
    delete window.location;
    window.location = { href: "" };
  });

  it("annonce l'essai de 7 jours, gratuit et résiliable, sans SIRET ni choix d'offre", async () => {
    mockFetch();
    render(<SignUpPage />);

    expect(
      await screen.findByRole("heading", {
        name: "Essayez Newbi gratuitement pendant 7 jours",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "7 jours gratuits · 0 € aujourd'hui · résiliable à tout moment",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/vous ne serez jamais prélevé/),
    ).toBeInTheDocument();
    expect(screen.getByText("Standard · facturation mensuelle")).toBeTruthy();
    expect(screen.getAllByText(/18\s€ TTC\/mois/).length).toBeGreaterThan(0);
    // Premier prélèvement : 18 €, sauf passage à une offre supérieure.
    expect(
      screen.getByText(
        /sauf si vous désirez passer à une offre supérieure d'ici là/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Le premier prélèvement sera de\s18\s€/),
    ).toBeInTheDocument();

    // Ni recherche au registre ni grille d'offres.
    expect(
      screen.queryByPlaceholderText("Nom de l'entreprise, SIRET ou SIREN..."),
    ).toBeNull();
    expect(screen.queryByText("Premium")).toBeNull();
    expect(
      screen.getByText(/Pas besoin de SIRET pour commencer/),
    ).toBeInTheDocument();
  });

  it("enregistre l'entreprise et le plan Standard, puis ouvre Stripe", async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    render(<SignUpPage />);

    const submit = await screen.findByRole("button", {
      name: "Démarrer mes 7 jours gratuits",
    });
    expect(submit).toBeDisabled();

    await user.type(
      screen.getByPlaceholderText("Ex. : Studio Dupont ou Jean Dupont"),
      "Studio Dupont",
    );
    // Cliquer sur le bouton, sous la phrase de déclaration, vaut acceptation.
    expect(
      screen.getByText(
        "En continuant, vous confirmez utiliser Newbi pour une activité professionnelle, existante ou en cours de création.",
      ),
    ).toBeInTheDocument();
    await user.click(submit);

    await waitFor(() =>
      expect(window.location.href).toBe(
        "https://checkout.stripe.com/c/pay/test",
      ),
    );

    const steps = bodies(fetchMock, "/api/onboarding/step");
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({
      step: "plan",
      honorDeclarationAccepted: true,
      data: { companyName: "Studio Dupont", siret: "", siren: "" },
    });
    expect(steps[1]).toMatchObject({
      step: "recap",
      data: { selectedPlan: "freelance", isAnnual: false },
    });

    const [sub] = bodies(fetchMock, "/api/create-org-subscription");
    expect(sub.organizationData).toMatchObject({
      name: "Studio Dupont",
      type: "onboarding",
      planName: "freelance",
      isAnnual: false,
      siret: "",
    });
  });

  it("part des prénom et nom connus (Google, Apple)", async () => {
    session = { user: { ...baseUser, name: "Jean Dupont" } };
    mockFetch();
    render(<SignUpPage />);

    expect(
      await screen.findByPlaceholderText("Ex. : Studio Dupont ou Jean Dupont"),
    ).toHaveValue("Jean Dupont");
  });

  it("reprend une inscription commencée à l'ancienne étape « choix de l'offre »", async () => {
    session = {
      user: {
        ...baseUser,
        name: "Jean Dupont",
        onboardingStep: "plan",
        onboardingData: JSON.stringify({
          companyName: "Studio Dupont",
          selectedPlan: "pme",
        }),
      },
    };
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    render(<SignUpPage />);

    expect(
      await screen.findByPlaceholderText("Ex. : Studio Dupont ou Jean Dupont"),
    ).toHaveValue("Studio Dupont");

    await user.click(
      screen.getByRole("button", { name: "Démarrer mes 7 jours gratuits" }),
    );
    await waitFor(() =>
      expect(bodies(fetchMock, "/api/create-org-subscription")).toHaveLength(1),
    );
    // Toujours le plan Standard, quel que soit l'ancien choix.
    expect(
      bodies(fetchMock, "/api/create-org-subscription")[0].organizationData
        .planName,
    ).toBe("freelance");
  });
});
