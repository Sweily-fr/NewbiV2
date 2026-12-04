/**
 * Noms du menu personnalisables par espace de travail
 * (Paramètres > Espace de travail > Menu).
 *
 * Les noms choisis sont enregistrés sur l'organisation (champ
 * `navigationLabels`, JSON { [clé]: nom }) : tous les membres de l'espace
 * voient le même menu. Une clé absente ou vide reprend le nom par défaut.
 * Les clés des pages sont leur adresse, celles des groupes « group:<id> ».
 */

export const NAVIGATION_LABEL_MAX_LENGTH = 30;

export const NAVIGATION_LABEL_SECTIONS = [
  {
    title: "Principal",
    items: [
      { key: "/dashboard", defaultLabel: "Accueil" },
      { key: "/dashboard/outils/transactions", defaultLabel: "Transactions" },
    ],
  },
  {
    title: "Ventes",
    items: [
      { key: "group:ventes", defaultLabel: "Ventes", isGroup: true },
      { key: "/dashboard/outils/factures", defaultLabel: "Factures clients" },
      { key: "/dashboard/outils/devis", defaultLabel: "Devis" },
      {
        key: "/dashboard/outils/bons-commande",
        defaultLabel: "Bons de commande",
      },
      {
        key: "/dashboard/outils/bons-de-livraison",
        defaultLabel: "Bons de livraison",
      },
      { key: "/dashboard/catalogues", defaultLabel: "Catalogues" },
    ],
  },
  {
    title: "Pilotage",
    items: [
      { key: "group:pilotage", defaultLabel: "Pilotage", isGroup: true },
      {
        key: "/dashboard/outils/analytiques/vue-densemble",
        defaultLabel: "Vue d'ensemble",
      },
      { key: "/dashboard/outils/prevision", defaultLabel: "Prévision" },
      { key: "/dashboard/outils/analytiques", defaultLabel: "Analytiques" },
    ],
  },
  {
    title: "Clients",
    items: [
      { key: "group:clients", defaultLabel: "Clients", isGroup: true },
      { key: "/dashboard/clients", defaultLabel: "Mes clients" },
      { key: "/dashboard/clients/listes", defaultLabel: "Listes" },
      { key: "/dashboard/clients/segments", defaultLabel: "Segments" },
      { key: "/dashboard/clients/blocked", defaultLabel: "Bloqués" },
    ],
  },
  {
    title: "Achats et agenda",
    items: [
      {
        key: "/dashboard/outils/factures-achat",
        defaultLabel: "Factures d'achat",
      },
      { key: "/dashboard/calendar", defaultLabel: "Calendrier" },
    ],
  },
  {
    title: "Organisation",
    items: [
      { key: "group:taches", defaultLabel: "Tâches", isGroup: true },
      { key: "group:documents", defaultLabel: "Documents", isGroup: true },
      {
        key: "/dashboard/outils/transferts-fichiers",
        defaultLabel: "Transfert de fichiers",
      },
      {
        key: "/dashboard/outils/documents-partages",
        defaultLabel: "Documents partagés",
      },
    ],
  },
  {
    title: "Communication",
    items: [
      {
        key: "group:communication",
        defaultLabel: "Communication",
        isGroup: true,
      },
      {
        key: "/dashboard/outils/signatures-mail",
        defaultLabel: "Signature de mail",
      },
      {
        key: "/dashboard/outils/rendez-vous",
        defaultLabel: "Prise de rendez-vous",
      },
      {
        key: "/dashboard/outils/campagnes-email",
        defaultLabel: "Campagnes e-mail",
      },
      { key: "/dashboard/outils/prospection", defaultLabel: "Prospection" },
    ],
  },
];

const ALLOWED_KEYS = new Set(
  NAVIGATION_LABEL_SECTIONS.flatMap((section) =>
    section.items.map((item) => item.key),
  ),
);

export const DEFAULT_NAVIGATION_LABELS = Object.fromEntries(
  NAVIGATION_LABEL_SECTIONS.flatMap((section) =>
    section.items.map((item) => [item.key, item.defaultLabel]),
  ),
);

/** Nettoie un nom saisi : espaces superflus retirés, longueur limitée. */
export function sanitizeNavigationLabel(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAVIGATION_LABEL_MAX_LENGTH);
}

/**
 * Lit le champ de l'organisation (chaîne JSON ou objet) et ne garde que les
 * clés connues dont le nom diffère du nom par défaut.
 */
export function parseNavigationLabels(raw) {
  let value = raw;
  if (typeof value === "string") {
    if (!value.trim()) return {};
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  const labels = {};
  for (const [key, label] of Object.entries(value)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    const clean = sanitizeNavigationLabel(label);
    if (clean && clean !== DEFAULT_NAVIGATION_LABELS[key]) {
      labels[key] = clean;
    }
  }
  return labels;
}

/** Chaîne à enregistrer sur l'organisation ("" quand tout est par défaut). */
export function serializeNavigationLabels(labels) {
  const clean = parseNavigationLabels(labels);
  return Object.keys(clean).length ? JSON.stringify(clean) : "";
}

/** Nom affiché pour une clé, avec repli sur le nom fourni puis par défaut. */
export function resolveNavigationLabel(labels, key, fallback) {
  return (
    labels?.[key] || fallback || DEFAULT_NAVIGATION_LABELS[key] || key || ""
  );
}

/** Renomme une liste d'entrées du menu selon leur adresse. */
export function applyNavigationLabels(items, labels) {
  if (!labels || !Object.keys(labels).length) return items;
  return items.map((item) =>
    item.url && labels[item.url] ? { ...item, title: labels[item.url] } : item,
  );
}
