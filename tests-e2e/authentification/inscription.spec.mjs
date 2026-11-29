/**
 * Inscription : le formulaire e-mail (tous les champs) puis l'écran d'essai
 * (nom de l'entreprise, sans SIRET ni choix d'offre, plan Standard avec
 * 7 jours gratuits). Stripe n'est pas joignable dans les tests : l'appel de
 * paiement est simulé et chaque parcours s'arrête avant Stripe, données
 * vérifiées en base (user.onboardingStep, user.onboardingData).
 *
 * Comptes : un nouvel e-mail par cas pour le formulaire ; pour l'écran
 * d'essai, des comptes déjà inscrits (étape « workspace »), remis à cette
 * étape avant chaque test.
 */
import { test, expect, etape } from "../outils.mjs";
import { base } from "../base.mjs";
import { COMPTES_AUTH } from "../donnees/lot-parametres-auth.mjs";
import {
  attendreQuota,
  connecteAvecConsentement,
  ouvrirInscription,
  SANS_SESSION,
} from "./outils-auth.mjs";

const utilisateur = async (filtre) =>
  (await base()).collection("user").findOne(filtre);
const donneesInscription = (u) => {
  try {
    return JSON.parse(u?.onboardingData || "null");
  } catch {
    return null;
  }
};

// --- Formulaire e-mail ----------------------------------------------------------

/**
 * La page précharge le lien cassé « /politique-confidentialite » (404 dans la
 * console à chaque visite) : défaut dédié dans parcours.spec.mjs, toléré ici.
 */
const LIEN_CASSE = /politique-confidentialite|status of 4\d\d.*\/api\/auth\//;
const MESSAGE_EMAIL =
  "Veuillez saisir une adresse email valide pour continuer.";
const MESSAGE_MDP = /mot de passe/i;
const NOM_ENTREPRISE = "Ex. : Studio Dupont ou Jean Dupont";
const DEMARRER = "Démarrer mes 7 jours gratuits";

async function formulaireInscription(page) {
  await ouvrirInscription(
    page,
    page.getByRole("button", { name: "Continuer avec l'email" }),
  );
  await page.getByRole("button", { name: "Continuer avec l'email" }).click();
  await expect(page.getByPlaceholder("Saisissez votre email")).toBeVisible();
}

async function inscrire(page, email, mdp) {
  await formulaireInscription(page);
  await page.getByPlaceholder("Saisissez votre email").fill(email);
  await page.getByPlaceholder("Saisissez votre mot de passe").fill(mdp);
  await attendreQuota("/sign-up/email");
  await page.getByRole("button", { name: "S'inscrire" }).click();
}

test.describe("Inscription par e-mail : tous les champs", () => {
  test.use({
    storageState: SANS_SESSION,
    erreursConsoleAutorisees: LIEN_CASSE,
  });

  const REFUS = [
    ["Tout vide", "", "", /Veuillez saisir|nécessaire/],
    ["E-mail rempli d'espaces", "   ", "Inscription-2026!", MESSAGE_EMAIL],
    [
      "E-mail sans arobase",
      "inscription.e2e.test",
      "Inscription-2026!",
      MESSAGE_EMAIL,
    ],
    [
      "E-mail avec une espace",
      "ins cription@e2e.test",
      "Inscription-2026!",
      MESSAGE_EMAIL,
    ],
    ["E-mail sans domaine", "inscription@", "Inscription-2026!", MESSAGE_EMAIL],
    ["Mot de passe vide", "mdp-vide@e2e.test", "", MESSAGE_MDP],
    [
      "Mot de passe de 7 caractères",
      "mdp-court@e2e.test",
      "Abcde1!",
      MESSAGE_MDP,
    ],
    [
      "Mot de passe sans chiffre",
      "mdp-sans-chiffre@e2e.test",
      "Abcdefgh!",
      MESSAGE_MDP,
    ],
    [
      "Mot de passe sans majuscule",
      "mdp-sans-majuscule@e2e.test",
      "abcdefg1!",
      MESSAGE_MDP,
    ],
    [
      "Mot de passe sans minuscule",
      "mdp-sans-minuscule@e2e.test",
      "ABCDEFG1!",
      MESSAGE_MDP,
    ],
  ];
  for (const [cas, email, mdp, message] of REFUS) {
    test(`${cas} : refusé avec un message, aucun compte créé`, async ({
      page,
    }) => {
      await formulaireInscription(page);
      await page.getByPlaceholder("Saisissez votre email").fill(email);
      await page.getByPlaceholder("Saisissez votre mot de passe").fill(mdp);
      await page.getByRole("button", { name: "S'inscrire" }).click();
      await etape(
        page,
        "Un message explique le refus",
        async () => {
          // Adresse mal formée : le navigateur l'arrête lui-même (champ e-mail natif) et l'explique.
          const refusNatif = await page
            .getByPlaceholder("Saisissez votre email")
            .evaluate((e) => !e.validity.valid);
          if (!refusNatif)
            await expect(page.getByText(message).first()).toBeVisible();
        },
        { capture: "ecran" },
      );
      await expect(
        page.getByPlaceholder("Saisissez votre email"),
        "Le formulaire a disparu",
      ).toBeVisible();
      if (email.trim())
        expect(
          await utilisateur({ email: email.trim().toLowerCase() }),
          "Compte créé malgré le refus",
        ).toBeNull();
    });
  }

  const ACCEPTES = [
    [
      "E-mail avec un plus",
      "inscription+factures@e2e.test",
      "Inscription-2026!",
    ],
    [
      "E-mail en majuscules",
      "Inscription.Majuscules@E2E.test",
      "Inscription-2026!",
    ],
    [
      "Mot de passe avec des accents",
      "inscription.accents@e2e.test",
      "Été-Sécurisé-2026",
    ],
    [
      "Mot de passe de 64 caractères",
      "inscription.long@e2e.test",
      `Aa1${"x".repeat(61)}`,
    ],
  ];
  for (const [cas, email, mdp] of ACCEPTES) {
    test(`${cas} : accepté, compte créé`, async ({ page }) => {
      await inscrire(page, email, mdp);
      await expect(
        page.getByPlaceholder(NOM_ENTREPRISE),
        "L'inscription n'est pas passée à l'écran d'essai",
      ).toBeVisible({ timeout: 30_000 });
      const u = await utilisateur({ email: email.toLowerCase() });
      expect(u?.email, "Compte absent de la base").toBe(email.toLowerCase());
    });
  }

  test("Inscription réussie : compte créé, écran d'essai, e-mail à vérifier", async ({
    page,
  }) => {
    await inscrire(
      page,
      "nouvelle-inscription@e2e.test",
      "Nouvelle-Inscription-2026!",
    );
    await expect(page.getByPlaceholder(NOM_ENTREPRISE)).toBeVisible({
      timeout: 30_000,
    });
    const u = await utilisateur({ email: "nouvelle-inscription@e2e.test" });
    expect(u?.onboardingStep).toBe("workspace");
    expect(u?.emailVerified).toBe(false);
    const compte = await (
      await base()
    )
      .collection("account")
      .findOne({ userId: u._id, providerId: "credential" });
    expect(compte?.password, "Mot de passe non haché ou absent").toMatch(
      /^[0-9a-f]+:[0-9a-f]+$/,
    );
  });

  test("Adresse déjà inscrite : refusée avec un message, aucun second compte", async ({
    page,
  }) => {
    await inscrire(
      page,
      COMPTES_AUTH.connexion.utilisateur.email,
      "Doublon-Inscription-2026!",
    );
    await expect(
      page.locator("[data-sonner-toast]").first(),
      "Aucun message pour une adresse déjà inscrite",
    ).toBeVisible();
    expect(
      await (
        await base()
      )
        .collection("user")
        .countDocuments({ email: COMPTES_AUTH.connexion.utilisateur.email }),
    ).toBe(1);
  });
});

// --- Écran d'essai (nom de l'entreprise, plan Standard, 7 jours gratuits) -----

/** Remet un compte à l'étape « workspace », avec ou sans données d'inscription. */
async function aLEtapeEntreprise(
  compte,
  { etape: pas = "workspace", donnees } = {},
) {
  await (
    await base()
  )
    .collection("user")
    .updateOne(
      { _id: compte.utilisateur._id },
      donnees
        ? {
            $set: {
              onboardingStep: pas,
              onboardingData: JSON.stringify(donnees),
            },
          }
        : { $set: { onboardingStep: pas }, $unset: { onboardingData: "" } },
    );
}

async function ecranEssai(page) {
  await ouvrirInscription(page, page.getByPlaceholder(NOM_ENTREPRISE));
}

/**
 * Stripe n'est pas joignable dans les tests : l'appel de paiement est simulé
 * (refus), la page reste sur l'écran d'essai. Renvoie les corps envoyés.
 */
async function simulerPaiement(page) {
  const corps = [];
  await page.route("**/api/create-org-subscription", (route) => {
    corps.push(route.request().postDataJSON());
    return route.fulfill({
      status: 200,
      json: { error: "Paiement simulé (test)" },
    });
  });
  return corps;
}

test.describe("Inscription : écran d'essai sans SIRET ni choix d'offre", () => {
  test.use({
    storageState: connecteAvecConsentement(
      COMPTES_AUTH.inscriptionSansSiret.token,
    ),
    erreursConsoleAutorisees: LIEN_CASSE,
  });
  test.beforeEach(() => aLEtapeEntreprise(COMPTES_AUTH.inscriptionSansSiret));

  test("Nom libre : entreprise sans SIRET, plan Standard mensuel, paiement Stripe demandé", async ({
    page,
  }) => {
    const paiements = await simulerPaiement(page);
    await ecranEssai(page);
    await expect(page.getByPlaceholder(/SIRET ou SIREN/)).toHaveCount(0);
    await page
      .getByPlaceholder(NOM_ENTREPRISE)
      .fill("Atelier Lecœur en création");
    await page.getByRole("button", { name: DEMARRER }).click();
    await expect
      .poll(
        async () =>
          (
            await utilisateur({
              _id: COMPTES_AUTH.inscriptionSansSiret.utilisateur._id,
            })
          )?.onboardingStep,
      )
      .toBe("recap");
    const donnees = donneesInscription(
      await utilisateur({
        _id: COMPTES_AUTH.inscriptionSansSiret.utilisateur._id,
      }),
    );
    expect(donnees).toMatchObject({
      companyName: "Atelier Lecœur en création",
      selectedPlan: "freelance",
      isAnnual: false,
    });
    expect(donnees?.siret ?? "").toBe("");
    await expect.poll(() => paiements.length).toBe(1);
    expect(paiements[0]?.organizationData).toMatchObject({
      type: "onboarding",
      planName: "freelance",
      isAnnual: false,
      companyName: "Atelier Lecœur en création",
    });
  });

  test("Sans nom : le bouton reste impossible", async ({ page }) => {
    await ecranEssai(page);
    await page.getByPlaceholder(NOM_ENTREPRISE).fill("   ");
    await expect(page.getByRole("button", { name: DEMARRER })).toBeDisabled();
  });
});

test.describe("Inscription : mentions de l'essai gratuit", () => {
  test.use({
    storageState: connecteAvecConsentement(
      COMPTES_AUTH.inscriptionFormes.token,
    ),
    erreursConsoleAutorisees: LIEN_CASSE,
  });
  test.beforeEach(() => aLEtapeEntreprise(COMPTES_AUTH.inscriptionFormes));

  test("7 jours gratuits, 0 € aujourd'hui, 18 € ensuite sauf offre supérieure", async ({
    page,
  }) => {
    await ecranEssai(page);
    await etape(
      page,
      "Essai gratuit et premier prélèvement annoncés",
      async () => {
        await expect(
          page.getByRole("heading", {
            name: "Essayez Newbi gratuitement pendant 7 jours",
          }),
        ).toBeVisible();
        await expect(
          page.getByText(/vous ne serez jamais prélevé/),
        ).toBeVisible();
        await expect(page.getByText("À payer aujourd'hui")).toBeVisible();
        await expect(page.getByText(/18\s€ TTC\/mois/).first()).toBeVisible();
        await expect(
          page.getByText(
            /sauf si vous\s+désirez passer entre-temps à une offre supérieure/,
          ),
        ).toBeVisible();
      },
      { capture: "ecran" },
    );
  });
});

test.describe("Inscription commencée avant la refonte", () => {
  test.use({
    storageState: connecteAvecConsentement(
      COMPTES_AUTH.inscriptionAvecSiret.token,
    ),
    erreursConsoleAutorisees: LIEN_CASSE,
  });

  test("Ancienne étape « choix de l'offre » : écran d'essai, nom repris, toujours Standard", async ({
    page,
  }) => {
    await aLEtapeEntreprise(COMPTES_AUTH.inscriptionAvecSiret, {
      etape: "plan",
      donnees: {
        companyName: "Studio repris",
        selectedPlan: "pme",
        isAnnual: true,
      },
    });
    const paiements = await simulerPaiement(page);
    await ecranEssai(page);
    await expect(page.getByPlaceholder(NOM_ENTREPRISE)).toHaveValue(
      "Studio repris",
    );
    await page.getByRole("button", { name: DEMARRER }).click();
    await expect.poll(() => paiements.length).toBe(1);
    expect(paiements[0]?.organizationData).toMatchObject({
      planName: "freelance",
      isAnnual: false,
    });
  });
});
