/**
 * Offres Stripe et lecture de l'offre d'un abonnement.
 *
 * L'offre d'un abonnement se lit dans le PRIX payé, jamais d'abord dans la
 * métadonnée `planName` : une métadonnée se pose à la création de la session
 * de paiement, et une session créée hors des routes du site (route
 * /subscription/upgrade du module Stripe de Better Auth, aujourd'hui fermée)
 * portait la métadonnée choisie par le client. Payer l'offre d'entrée avec
 * `planName: "entreprise"` donnait l'offre Entreprise.
 */
import Stripe from "stripe";
import { planLabel } from "./plans-display";
import { listeOffresAvecAnciensPrix } from "./stripe-anciens-prix";

export const OFFRES_STRIPE = [
  {
    name: "freelance",
    priceId: process.env.STRIPE_FREELANCE_MONTHLY_PRICE_ID,
    annualDiscountPriceId: process.env.STRIPE_FREELANCE_YEARLY_PRICE_ID,
    limits: {
      users: 1, // 1 seul utilisateur (pas de collaborateurs)
      workspaces: 1, // 1 workspace inclus
      projects: 50,
      storage: 50,
      invoices: 500,
    },
    metadata: {
      displayName: planLabel("freelance"),
      monthlyPrice: 18,
      annualPrice: 194 / 12, // 194 € TTC par an
      workspaceAddonPrice: 11.99,
      description: "Pour les indépendants et freelances",
    },
  },
  {
    name: "pme",
    priceId: process.env.STRIPE_PME_MONTHLY_PRICE_ID,
    annualDiscountPriceId: process.env.STRIPE_PME_YEARLY_PRICE_ID,
    limits: {
      users: 10, // Jusqu'à 10 utilisateurs inclus
      workspaces: 1, // 1 workspace inclus
      projects: 200,
      storage: 200,
      invoices: 2000,
    },
    metadata: {
      displayName: planLabel("pme"),
      monthlyPrice: 50,
      annualPrice: 45, // -10% de réduction (50 * 12 * 0.90 / 12)
      workspaceAddonPrice: 11.99,
      description: "Pour les petites et moyennes entreprises",
    },
  },
  {
    name: "entreprise",
    priceId: process.env.STRIPE_ENTREPRISE_MONTHLY_PRICE_ID,
    annualDiscountPriceId: process.env.STRIPE_ENTREPRISE_YEARLY_PRICE_ID,
    limits: {
      users: 25, // Jusqu'à 25 utilisateurs inclus
      workspaces: 1, // 1 workspace inclus
      projects: 500,
      storage: 500,
      invoices: 5000,
    },
    metadata: {
      displayName: planLabel("entreprise"),
      monthlyPrice: 200,
      annualPrice: 180, // -10% de réduction (200 * 12 * 0.90 / 12)
      workspaceAddonPrice: 11.99,
      description: "Pour les grandes équipes",
    },
  },
];

// Prix qui ne sont jamais une offre (sièges, packs de stockage, crédits)
function prixHorsOffre() {
  return [
    process.env.STRIPE_SEAT_PRICE_ID,
    process.env.STRIPE_STORAGE_PACK_MONTHLY_PRICE_ID,
    process.env.STRIPE_STORAGE_PACK_YEARLY_PRICE_ID,
    process.env.STRIPE_PROSPECT_CREDIT_PRICE_ID,
  ];
}

// Prix actuels des offres, relus à chaque appel dans l'environnement
function offresActuelles() {
  const env = process.env;
  return [
    {
      name: "freelance",
      priceId: env.STRIPE_FREELANCE_MONTHLY_PRICE_ID,
      annualDiscountPriceId: env.STRIPE_FREELANCE_YEARLY_PRICE_ID,
    },
    {
      name: "pme",
      priceId: env.STRIPE_PME_MONTHLY_PRICE_ID,
      annualDiscountPriceId: env.STRIPE_PME_YEARLY_PRICE_ID,
    },
    {
      name: "entreprise",
      priceId: env.STRIPE_ENTREPRISE_MONTHLY_PRICE_ID,
      annualDiscountPriceId: env.STRIPE_ENTREPRISE_YEARLY_PRICE_ID,
    },
  ];
}

let lecteur = null;

/**
 * Offres actuelles + une copie par ancien prix Stripe, pour que les
 * webhooks des abonnés d'avant un changement de prix restent traités.
 * Passée telle quelle à Better Auth (`subscription.plans`).
 */
export async function offresStripe() {
  if (!lecteur) {
    lecteur = listeOffresAvecAnciensPrix({
      stripe: new Stripe(process.env.STRIPE_SECRET_KEY, {
        apiVersion: "2025-02-24.acacia",
      }),
      plans: OFFRES_STRIPE,
      exclus: prixHorsOffre(),
    });
  }
  return lecteur();
}

/** Identifiants de prix des lignes d'un abonnement Stripe. */
export function prixDeLAbonnement(stripeSubscription) {
  return (stripeSubscription?.items?.data || [])
    .map((item) =>
      typeof item?.price === "string" ? item.price : item?.price?.id,
    )
    .filter(Boolean);
}

/** Nom de l'offre dont un des prix figure dans `priceIds`, sinon null. */
export function offreDepuisPrix(plans, priceIds) {
  const ids = new Set((priceIds || []).filter(Boolean));
  if (ids.size === 0) return null;
  const plan = (plans || []).find(
    (p) =>
      (p.priceId && ids.has(p.priceId)) ||
      (p.annualDiscountPriceId && ids.has(p.annualDiscountPriceId)),
  );
  return plan?.name || null;
}

/**
 * Offre d'un abonnement Stripe : celle du prix payé. La métadonnée
 * `planName` ne sert que si aucun prix n'est reconnu (ancien prix d'un autre
 * produit Stripe, liste des prix illisible).
 *
 * @param {object} stripeSubscription abonnement Stripe (avec ses lignes)
 * @param {{ parDefaut?: string|null, plans?: Array }} [options] `plans` :
 *   liste d'offres à utiliser à la place de celle lue chez Stripe (tests)
 * @returns {Promise<string|null>}
 */
export async function planDeLAbonnement(
  stripeSubscription,
  { parDefaut = null, plans = null } = {},
) {
  const prix = prixDeLAbonnement(stripeSubscription);
  // Prix actuels d'abord (lus dans l'environnement, sans appel à Stripe) ;
  // la liste complète, avec les anciens prix, seulement s'il le faut
  let duPrix = plans ? null : offreDepuisPrix(offresActuelles(), prix);
  if (!duPrix && prix.length > 0) {
    let offres = plans;
    if (!offres) {
      try {
        offres = await offresStripe();
      } catch (error) {
        console.error(
          "⚠️ [STRIPE] Offres illisibles, prix actuels seulement :",
          error?.message,
        );
        offres = OFFRES_STRIPE;
      }
    }
    duPrix = offreDepuisPrix(offres, prix);
  }
  const declaree = stripeSubscription?.metadata?.planName || null;
  if (duPrix) {
    if (declaree && String(declaree).toLowerCase() !== duPrix) {
      console.warn(
        `⚠️ [STRIPE] Abonnement ${stripeSubscription?.id} : métadonnée planName « ${declaree} » ignorée, le prix payé est celui de l'offre « ${duPrix} »`,
      );
    }
    return duPrix;
  }
  return declaree || parDefaut;
}
