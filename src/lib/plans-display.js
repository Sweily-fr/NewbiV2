/**
 * SOURCE UNIQUE de vérité pour l'AFFICHAGE des plans d'abonnement.
 *
 * Avant ce module, les prix étaient dupliqués dans ~9 fichiers (landing,
 * pricing modal, settings, signup, create-workspace, FAQ, etc.), avec :
 *   - un bug math : annualTotal Freelance = 157,56 € alors que 16,19 × 12
 *     = 194,28 € (le 157,56 venait d'une copie d'une ancienne grille 14,59 HT).
 *   - une incohérence de label : le plan `pme` (clé) s'affichait tantôt
 *     "PME" (settings) tantôt "TPE" (landing/signup/workspace).
 *   - une incohérence HT/TTC : la FAQ disait "HT", la landing "TTC", les
 *     autres écrans rien.
 *
 * Règle d'or :
 *   - Les TOTAUX ANNUELS sont DÉRIVÉS par calcul (annualMonthlyPrice × 12).
 *     Jamais écrits en dur — sinon le bug Freelance peut réapparaître à la
 *     prochaine modification de prix.
 *   - Les clés techniques (freelance / pme / entreprise) NE CHANGENT PAS :
 *     elles sont en base, dans Stripe et dans les limites.
 *   - Les noms affichés viennent d'ici seulement (displayName, planLabel).
 *     Depuis le 22/11/2026 : Standard (clé freelance), Premium (clé pme),
 *     Entreprise (clé entreprise). Avant : Freelance, TPE, Entreprise.
 *   - Tous les prix sont en TTC.
 *
 * Pas d'imports server-only ici : ce module doit être consommable depuis
 * n'importe quel composant (server ou client) sans casser le bundle.
 */
import { WHATSAPP_CONTACT_URL } from "@/src/lib/whatsapp";
import { PLAN_LIMITS } from "@/src/lib/plan-limits";

export const PLANS_DISPLAY = [
  {
    key: "freelance",
    displayName: "Standard",
    description: "Pour les indépendants",
    monthlyPrice: 18,
    // Annuel Stripe : 194 € TTC par an tout rond (16,17 € par mois).
    annualMonthlyPrice: 194 / 12,
  },
  {
    key: "pme",
    displayName: "Premium",
    description: "Pour les équipes en croissance",
    monthlyPrice: 50,
    annualMonthlyPrice: 45,
  },
  {
    key: "entreprise",
    displayName: "Entreprise",
    description: "Pour les structures avancées",
    monthlyPrice: 200,
    annualMonthlyPrice: 180,
  },
];

/**
 * Date du dernier changement de prix en ligne (AAAA-MM-JJ).
 * Sert de `lastModified` dans le sitemap aux pages qui affichent les prix
 * (accueil, /tarifs, /faq, produits, métiers, statuts), pour que Google sache
 * qu'elles ont changé. À METTRE À JOUR à chaque changement de grille.
 */
export const PRICES_UPDATED_AT = "2026-11-25";

export const CURRENCY_SYMBOL = "€";
export const PRICE_QUALIFIER = "TTC";

/**
 * Matrice comparative des fonctionnalités par plan, groupée en sections.
 * Consommée par la landing (PricingSection) ET les paramètres entreprise
 * (subscription-section) — ne jamais redéfinir localement dans un composant,
 * sinon les deux écrans divergent (c'est déjà arrivé : relances/OCR/
 * utilisateurs supplémentaires affichaient des valeurs différentes).
 *
 * Valeurs : true → coche, false → croix, string → texte affiché tel quel.
 */
export const PLAN_FEATURES_SECTIONS = [
  {
    title: "Général",
    features: [
      {
        name: "Utilisateurs inclus",
        tooltip: "Nombre d'utilisateurs inclus dans votre plan",
        freelance: "1 utilisateur",
        pme: "Jusqu'à 10",
        entreprise: "Jusqu'à 25",
      },
      {
        name: "Accès comptables gratuits",
        tooltip: "Invitez un accès comptable sans frais supplémentaires",
        freelance: "1",
        pme: "3",
        entreprise: "5",
      },
      {
        name: "Utilisateurs supplémentaires",
        tooltip: "Ajoutez des collaborateurs au-delà de votre limite",
        freelance: "7,49€/mois",
        pme: "7,49€/mois",
        entreprise: "5,99€/mois",
      },
      {
        name: "Stockage documents",
        tooltip:
          "Espace de stockage de l'organisation pour tous ses documents et fichiers",
        freelance: "100 Go",
        pme: "500 Go",
        entreprise: "5 To",
      },
      {
        name: "Stockage supplémentaire",
        tooltip:
          "Offre Entreprise : packs de 50 Go cumulables, ajoutés à votre abonnement, 2,99 € TTC/mois ou 29,90 € TTC/an. En Standard et Premium, passez à l'offre supérieure pour avoir plus d'espace.",
        freelance: false,
        pme: false,
        entreprise: "+50 Go : 2,99 €/mois",
      },
      {
        name: "Création d'organisation",
        tooltip: "Créez et gérez votre organisation",
        freelance: true,
        pme: true,
        entreprise: true,
      },
    ],
  },
  {
    title: "Facturation",
    features: [
      {
        name: "Factures & Devis",
        tooltip: "Créez et gérez vos factures et devis professionnels",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Relance automatique impayés",
        tooltip: "Automatisez vos relances de factures impayées",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Exports comptables",
        tooltip: "Exportez vos données au format comptable",
        freelance: "CSV / Excel",
        pme: "CSV / Excel / FEC",
        entreprise: "Tous formats",
      },
      {
        name: "E-signature devis",
        tooltip: "Faites signer vos devis électroniquement",
        freelance: "10/mois",
        pme: "100/mois",
        entreprise: "200/mois",
      },
      {
        name: "Facturation électronique",
        tooltip: "Factur-X et conformité réglementaire 2026",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Archivage légal",
        tooltip:
          "Archivage légal conforme via SuperPDP pour vos factures électroniques",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Modèles de documents",
        tooltip: "Sauvegardez des modèles de factures et devis réutilisables",
        freelance: "10",
        pme: "Illimité",
        entreprise: "Illimité",
      },
    ],
  },
  {
    title: "Gestion",
    features: [
      {
        name: "CRM client",
        tooltip: "Gérez vos relations clients efficacement",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Catalogue produits",
        tooltip: "Créez votre catalogue de produits et services",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Scan de document OCR",
        tooltip: "Numérisez automatiquement vos documents par photo",
        freelance: "50/mois",
        pme: true,
        entreprise: true,
      },
      {
        name: "Connexion bancaire",
        tooltip: "Synchronisez vos comptes bancaires automatiquement",
        freelance: "1 compte",
        pme: "3 comptes",
        entreprise: "5 comptes",
      },
      {
        name: "Gestion de trésorerie",
        tooltip: "Suivez votre trésorerie en temps réel",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Gestion des projets",
        tooltip: "Organisez vos projets avec des tableaux Kanban",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Transfert de fichier",
        tooltip: "Partagez vos fichiers volumineux en toute sécurité",
        freelance: "5 Go/transfert",
        pme: "15 Go/transfert",
        entreprise: "50 Go/transfert",
      },
      {
        name: "Signature de mail",
        tooltip: "Créez des signatures de mail professionnelles",
        freelance: "1",
        pme: "10",
        entreprise: "25",
      },
      {
        name: "Champs personnalisés",
        tooltip: "Ajoutez des champs sur mesure à vos clients et produits",
        freelance: "5",
        pme: "Illimité",
        entreprise: "Illimité",
      },
      {
        name: "Calendrier connecté",
        tooltip: "Synchronisez Google, Outlook ou Apple Calendar",
        freelance: "1",
        pme: "3",
        entreprise: "Illimité",
      },
    ],
  },
  {
    title: "Prospection et marketing",
    features: [
      {
        name: "Prospection",
        tooltip:
          "Trouvez de nouveaux clients par métier et par zone. Un crédit correspond à un prospect ajouté à vos clients ou à une page de 25 entreprises consultée. Crédits supplémentaires en vente avec l'offre Entreprise.",
        freelance: false,
        pme: "30 crédits/mois",
        entreprise: "100 crédits/mois",
      },
      {
        name: "Campagnes e-mail",
        tooltip:
          "Envoyez des campagnes e-mail à vos clients et à vos prospects.",
        freelance: "500 e-mails/mois",
        pme: "2 500 e-mails/mois",
        entreprise: "10 000 e-mails/mois",
      },
    ],
  },
  {
    title: "Automatisations",
    features: [
      {
        name: "Automatisations documents",
        tooltip: "Automatisez le classement de vos documents",
        freelance: "5 règles",
        pme: "Illimité",
        entreprise: "Illimité",
      },
      {
        name: "Automatisations CRM",
        tooltip: "Automatisez la gestion de vos listes clients",
        freelance: "Listes auto",
        pme: "Listes auto + Emails",
        entreprise: "Listes auto + Emails",
      },
      {
        name: "Segments clients",
        tooltip: "Créez des segments dynamiques avec des filtres avancés",
        freelance: false,
        pme: true,
        entreprise: true,
      },
    ],
  },
  {
    title: "Analytics & Prévisions",
    features: [
      {
        name: "Analytics & rapports",
        tooltip: "Analysez la performance de votre activité",
        freelance: true,
        pme: true,
        entreprise: true,
      },
      {
        name: "Prévisions de trésorerie",
        tooltip: "Anticipez votre trésorerie avec des prévisions IA",
        freelance: true,
        pme: true,
        entreprise: true,
      },
    ],
  },
  {
    title: "Support",
    features: [
      {
        name: "Accompagnement par un expert",
        tooltip: "Un conseiller newbi vous accompagne directement sur WhatsApp",
        href: WHATSAPP_CONTACT_URL,
        freelance: false,
        pme: true,
        entreprise: true,
      },
      {
        name: "Support prioritaire",
        tooltip: "Assistance prioritaire par email et chat",
        freelance: false,
        pme: true,
        entreprise: true,
      },
    ],
  },
];

/**
 * Offre à proposer quand une limite est atteinte : la moins chère dont la
 * limite dépasse la limite actuelle (-1 = illimité). Pour les 5 champs
 * personnalisés de Standard, c'est Premium (le message proposait Entreprise).
 * null si aucune offre ne la lève.
 */
export function upgradePlanNameFor(limitKey, currentLimit) {
  const plan = PLANS_DISPLAY.find(({ key }) => {
    const limit = PLAN_LIMITS[key]?.[limitKey];
    return limit === -1 || (typeof limit === "number" && limit > currentLimit);
  });
  return plan?.displayName ?? null;
}

/**
 * Récupère la définition d'affichage d'un plan par sa clé technique.
 * Retourne null si la clé est inconnue.
 */
export function getPlanDisplay(key) {
  return PLANS_DISPLAY.find((p) => p.key === key) ?? null;
}

// Anciennes clés encore présentes dans des métadonnées Stripe et des
// abonnements anciens (cf. storage-plans.js).
const ALIAS_CLES = { pro: "pme", enterprise: "entreprise" };

/**
 * Nom d'offre à montrer au client à partir d'une clé technique, quelle que
 * soit sa casse : "freelance" ou "FREELANCE" → "Standard", "pme" →
 * "Premium". À utiliser dans tout texte visible (e-mails, messages, page de
 * paiement) au lieu de la clé mise en majuscules. Clé inconnue : renvoyée
 * telle quelle, première lettre en capitale.
 */
export function planLabel(key) {
  if (typeof key !== "string" || !key) return "";
  const cle = key.toLowerCase();
  const plan = getPlanDisplay(ALIAS_CLES[cle] ?? cle);
  return plan ? plan.displayName : cle.charAt(0).toUpperCase() + cle.slice(1);
}

/**
 * Montant à la française, sans symbole : sans centimes quand le montant est
 * rond (18 → "18"), sinon avec deux décimales (16.1666 → "16,17").
 */
export function formatAmount(amount) {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "—";
  const rond = Math.round(amount * 100) % 100 === 0;
  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: rond ? 0 : 2,
    maximumFractionDigits: rond ? 0 : 2,
  }).format(amount);
}

/**
 * Formate un nombre en prix français : 17.99 → "17,99 €", 18 → "18 €"
 */
export function formatPrice(amount) {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "—";
  return `${formatAmount(amount)} ${CURRENCY_SYMBOL}`;
}

/**
 * Total annuel TTC — CALCULÉ à partir du tarif annualisé mensuel.
 * Jamais écrire en dur. Retourne un nombre (à formatter via formatPrice).
 */
export function getAnnualTotalAmount(plan) {
  if (!plan || typeof plan.annualMonthlyPrice !== "number") return 0;
  return Math.round(plan.annualMonthlyPrice * 12 * 100) / 100;
}

/**
 * Helper d'affichage prêt-à-consommer pour un plan.
 *
 * Renvoie un objet :
 *   {
 *     key,
 *     displayName,
 *     description,
 *     monthly:           "17,99 €/mois TTC",
 *     annualPerMonth:    "16,19 €/mois TTC",
 *     annualTotal:       "194,28 € TTC/an",
 *     monthlyAmount:     17.99,
 *     annualMonthlyAmount: 16.19,
 *     annualTotalAmount: 194.28,
 *   }
 *
 * Options : { includeTtc: boolean = true, suffix: "/mois" }
 */
export function getPlanPricingStrings(key, opts = {}) {
  const plan = getPlanDisplay(key);
  if (!plan) return null;
  const ttc = opts.includeTtc !== false ? ` ${PRICE_QUALIFIER}` : "";
  const annualTotalAmount = getAnnualTotalAmount(plan);
  const fmt = formatPrice;
  return {
    key: plan.key,
    displayName: plan.displayName,
    description: plan.description,
    monthlyAmount: plan.monthlyPrice,
    annualMonthlyAmount: plan.annualMonthlyPrice,
    annualTotalAmount,
    monthly: `${fmt(plan.monthlyPrice)}/mois${ttc}`,
    annualPerMonth: `${fmt(plan.annualMonthlyPrice)}/mois${ttc}`,
    annualTotal: `${fmt(annualTotalAmount)}${ttc}/an`,
  };
}
