const fs = require("fs");
const path = require("path");

const isDev = process.env.NODE_ENV === "development";

// Worktrees git (~/dev/Newbi2/.worktrees/*) : node_modules y est un lien
// symbolique vers le checkout principal. Turbopack refuse un lien qui sort de
// la racine du projet ("Symlink node_modules is invalid") et le dev retombait
// silencieusement sur webpack, 3 à 4 fois plus gourmand en mémoire. On
// remonte la racine d'un cran (dossier parent commun) uniquement dans ce cas.
const nodeModulesIsSymlink = (() => {
  try {
    return fs.lstatSync(path.join(__dirname, "node_modules")).isSymbolicLink();
  } catch {
    return false;
  }
})();
const commonAncestor = (a, b) => {
  const pa = a.split(path.sep);
  const pb = b.split(path.sep);
  const common = [];
  for (let i = 0; i < Math.min(pa.length, pb.length) && pa[i] === pb[i]; i++) {
    common.push(pa[i]);
  }
  return common.join(path.sep) || path.sep;
};
const turbopackRoot =
  isDev && nodeModulesIsSymlink
    ? commonAncestor(
        __dirname,
        fs.realpathSync(path.join(__dirname, "node_modules")),
      )
    : null;

// La barre de feedback Vercel (vercel.live) n'est injectée que sur les
// déploiements non-production : elle n'existait pas lors du balayage du
// 30/07/2026 fait sur la prod, d'où son blocage constaté sur staging.
const isVercelToolbar = process.env.VERCEL_ENV !== "production";

// Origine de l'API dérivée des variables d'environnement plutôt que codée en
// dur : staging pointe vers staging-api.newbi.fr et se faisait bloquer par une
// connect-src figée sur la prod (incident du 10/08/2026, toutes les requêtes
// GraphQL refusées). Les domaines de prod restent listés en dur comme filet de
// sécurité si la variable manque au moment du build.
const toOrigin = (value) => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};
const apiOrigin = toOrigin(process.env.NEXT_PUBLIC_API_URL);
const apiOrigins = [
  ...new Set(
    [
      apiOrigin,
      // NEXT_PUBLIC_WS_URL peut manquer sur un environnement : on dérive aussi
      // l'origine WebSocket de l'API pour que les subscriptions passent quand
      // même (https://x → wss://x).
      apiOrigin && apiOrigin.replace(/^http/, "ws"),
      toOrigin(process.env.NEXT_PUBLIC_WS_URL),
      "https://api.newbi.fr",
      "wss://api.newbi.fr",
    ].filter(Boolean),
  ),
];

// Lecture des vidéos servies par l'API (aperçus des transferts, vidéos des
// posts réseaux sociaux /social-media/<id>.mp4) : origines http(s) de l'API
// seulement (prod en dur, staging-api.newbi.fr via NEXT_PUBLIC_API_URL sur
// staging) et l'API locale en dev (http://localhost:4000).
const mediaApiOrigins = [
  ...new Set([
    ...apiOrigins.filter((origin) => /^https?:\/\//.test(origin)),
    ...(isDev ? ["http://localhost:4000"] : []),
  ]),
];

// CSP stricte en prod, Report-Only en dev (les violations restent visibles en
// console sans gêner le développement). Policy validée le 30/07/2026 par
// balayage Playwright : 16 pages publiques + 19 pages dashboard authentifiées,
// zéro violation résiduelle. Domaines tiers couverts : GTM + Meta Pixel
// (MarketingPixels.jsx), API GraphQL + WebSocket, buckets R2 (transferts de
// fichiers), Cloudinary, Turnstile. Les polices passent par next/font
// (auto-hébergées). frame-ancestors est omis : X-Frame-Options DENY couvre
// déjà le clickjacking. Si un flux casse en prod : repasser cspHeaderKey en
// Report-Only, redéployer, corriger la policy, rebasculer.
const cspHeaderKey = isDev
  ? "Content-Security-Policy-Report-Only"
  : "Content-Security-Policy";
const cspValue = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${isVercelToolbar ? " https://vercel.live" : ""} https://www.googletagmanager.com https://*.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://connect.facebook.net https://analytics.tiktok.com https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  // analytics.tiktok.com : polices de l'overlay « Test Events » du pixel TikTok
  // (violations font-src constatées en prod le 01/09/2026).
  `font-src 'self' data: https://analytics.tiktok.com${isVercelToolbar ? " https://vercel.live https://assets.vercel.com" : ""}`,
  // GA4 (G-R3FDVJ3M0D, injecté par le conteneur GTM) : *.google-analytics.com
  // ne suffit plus, les hits partent vers region1.analytics.google.com et
  // stats.g.doubleclick.net (Google Signals). Sans *.analytics.google.com et
  // *.g.doubleclick.net, la CSP bloquait toutes les mesures GA4 (constaté le
  // 14/10/2026). ad.doubleclick.net : ping ccm de Google Ads relayé par GTM.
  // Google Ads (tag AW-18448267727 dans app/layout.jsx) : www.google.com,
  // googleadservices.com, googleads.g.doubleclick.net, *.googlesyndication.com
  // (pings de conversion / remarketing), td.doubleclick.net en frame-src
  // (liste des domaines recommandée par Google pour les tags Ads).
  // *.r2.cloudflarestorage.com : URLs présignées d'upload des transferts de fichiers.
  // *.pusher.com : temps réel de la barre de feedback Vercel (non-production).
  // TikTok : *.tiktok.com + wss (mode « Test Events » d'Events Manager, overlay +
  // websocket de debug), *.tiktokw.us / *.tiktokv.us (endpoints régionaux US,
  // enrich_ipv6…). En CSP, https:// ne couvre pas wss://, d'où l'entrée dédiée.
  `connect-src 'self'${isDev ? " http://localhost:* ws://localhost:*" : ""} ${apiOrigins.join(" ")}${isVercelToolbar ? " https://vercel.live https://*.pusher.com wss://*.pusher.com" : ""} https://*.r2.dev https://*.r2.cloudflarestorage.com https://api.cloudinary.com https://*.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net https://ad.doubleclick.net https://*.googletagmanager.com https://www.google.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://*.googlesyndication.com https://www.facebook.com https://*.tiktok.com wss://analytics.tiktok.com https://*.tiktokw.us https://*.tiktokv.us https://www.googleapis.com https://challenges.cloudflare.com`,
  // Vidéos : couvertures et pièces jointes des tâches kanban servies par le
  // bucket R2 public (KANBAN_URL, *.r2.dev), aperçus vidéo des transferts de
  // fichiers via l'API (/api/files/preview), vidéos des posts réseaux sociaux
  // (/social-media/<id>.mp4 sur l'API) et blob: pour les entrées de ZIP
  // décompressées et les vidéos choisies avant leur envoi. Sans media-src,
  // <video> retombe sur default-src 'self' et la vidéo est bloquée en prod
  // (ticket du 17/09/2026). Extraits des sons tendance écoutés avant de
  // choisir (fenêtre « Programmer un post ») : servis par Meta (*.fbcdn.net,
  // *.cdninstagram.com) et TikTok (*.tiktokcdn*.com, *.ibyteimg.com).
  `media-src 'self' blob: https://*.r2.dev ${mediaApiOrigins.join(" ")} https://*.fbcdn.net https://*.cdninstagram.com https://*.tiktokcdn.com https://*.tiktokcdn-us.com https://*.tiktokcdn-eu.com https://*.ibyteimg.com`,
  // Les aperçus PDF des documents archivés (factures, avoirs, BC) et des
  // documents importés passent par le proxy same-origin /api/document-preview
  // ('self') : le cookie de session host-only ne part jamais vers api.newbi.fr
  // depuis une iframe (incident ERR_BLOCKED_BY_CSP puis ERR_BLOCKED_BY_RESPONSE
  // du 30/07/2026). blob: couvre les aperçus locaux de fichiers en cours
  // d'upload (factures d'achat) ; un blob URL est lié à notre origine.
  `frame-src 'self' blob:${isVercelToolbar ? " https://vercel.live" : ""} https://www.googletagmanager.com https://googleads.g.doubleclick.net https://td.doubleclick.net https://www.facebook.com https://challenges.cloudflare.com`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// Pages publiques de prise de rendez-vous (/rdv/…) : intégrables en iframe
// sur le site des clients (?embed=1). Seules ces pages autorisent tout
// parent (frame-ancestors *) et n'envoient pas X-Frame-Options ; le reste du
// site garde DENY. Jamais indexées.
const bookingCspValue = `${cspValue}; frame-ancestors *`;

// Le reste du site n'est intégrable nulle part : frame-ancestors 'none' double
// X-Frame-Options: DENY, que les navigateurs récents délaissent pour la CSP.
const siteCspValue = `${cspValue}; frame-ancestors 'none'`;

// Versions WebP allégées des images des pages publiques (10/11/2026), créées à
// côté des PNG/JPG d'origine, qui restent en place : les e-mails et l'app
// mobile pointent sur certains d'entre eux par URL absolue. Seuls ces fichiers
// reçoivent un cache immutable (voir headers()).
const IMMUTABLE_WEBP = [
  "/newbiLetter.webp",
  "/sectionNewGov1.webp",
  "/logo-facturation-electronique.webp",
  "/logo-france-num-activateur.webp",
  "/logo_Compatible_Facturation_electronique-footer.webp",
  "/images/lp-home/tools/projets.webp",
  "/images/lp-home/tools/tresorerie.webp",
  "/images/lp-home/tools/pre-comptabilite.webp",
  "/lp/home/ipad-panneau-vide.webp",
  "/lp/home/trio/nouvelle-facture.webp",
  "/lp/home/logos/sweily.webp",
  "/lp/home/integrations/pennylane.webp",
  "/lp/metiers/btp-hero.webp",
  "/lp/factures/carte-bureau.webp",
  "/lp/factures/iphone-main.webp",
  "/lp/factures/ipad-mockup.webp",
  "/lp/company/1.webp",
  "/lp/company/4.webp",
  "/lp/company/5.webp",
  "/lp/avis/maeva.webp",
  "/lp/avis/pedro.webp",
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Dossier de build isolable via NEXT_DIST_DIR. Deux processus Next qui
  // partagent le meme .next (dev + build, ou dev + serveur e2e) se marchent
  // dessus et provoquent des ENOENT sur .next/static/development/*.tmp.*
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  // Masque l'indicateur de mode dev de Next.js (le logo "N" en bas à gauche),
  // visible dans les aperçus PDF chargés en WebView. Cosmétique, dev uniquement.
  devIndicators: false,
  transpilePackages: ["@marsidev/react-turnstile", "apollo-upload-client"],
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? {
            exclude: ["error", "warn"],
          }
        : false,
  },
  images: {
    unoptimized: process.env.NODE_ENV === "development",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  onDemandEntries: {
    maxInactiveAge: 60 * 1000, // 1 minute
    pagesBufferLength: 5,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  ...(turbopackRoot && { turbopack: { root: turbopackRoot } }),

  // Chromium de @sparticuz/chromium (bin/*.br, ~70 Mo) pour les seules routes
  // qui génèrent un PDF avec Puppeteer. Depuis la v153, le paquet est en ESM
  // seul : il localise bin/ via import.meta.url, que le traçage des fichiers
  // de Next ne suit pas (la v143 le trouvait via son build CommonJS). Sans
  // cette inclusion, la fonction Vercel part sans le navigateur et
  // chromium.executablePath() échoue.
  outputFileTracingIncludes: {
    "/api/*/generate-pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/api/invoices/preview-pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
  },

  experimental: {
    // Transforme les imports "barrel" en imports directs pour les libs
    // ci-dessous (lucide-react, date-fns et recharts sont déjà couverts par
    // la liste par défaut de Next).
    optimizePackageImports: [
      "radix-ui",
      "react-aria-components",
      "@tanstack/react-table",
      "framer-motion",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@dnd-kit/modifiers",
      "@dnd-kit/utilities",
      "@ark-ui/react",
      "@internationalized/date",
    ],
    // Conserve 5 min en cache client (Router Cache) le payload RSC des routes
    // dynamiques : un retour arrière ou une re-navigation vers une page déjà
    // visitée ne refait plus l'aller-retour serveur. Sans risque de données
    // périmées : les pages du dashboard sont des composants client (leur
    // payload RSC ne contient aucune donnée, Apollo gère la fraîcheur) et le
    // layout serveur n'est pas ré-exécuté en navigation client de toute façon.
    staleTimes: {
      dynamic: 300,
      static: 300,
    },
  },

  async headers() {
    const securityHeaders = [
      {
        key: "X-Content-Type-Options",
        value: "nosniff",
      },
      {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin",
      },
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
    ];
    return [
      {
        // Autoriser l'iframe same-origin pour la prévisualisation de fichiers
        source: "/api/shared-documents/preview-file/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            // Document servi sous session : jamais de cache partagé
            key: "Cache-Control",
            value: "private, max-age=3600",
          },
        ],
      },
      {
        // Autoriser l'iframe same-origin pour l'aperçu des PDF archivés
        // (factures, devis, avoirs, BC) servis par le proxy document-preview
        source: "/api/document-preview/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
      {
        // Tout le site sauf les deux proxys ci-dessus et /rdv (ci-dessous) :
        // une règle plus loin ne peut pas retirer X-Frame-Options, seulement
        // le remplacer, d'où l'exclusion plutôt qu'une surcharge
        source:
          "/((?!api/shared-documents/preview-file|api/document-preview|rdv(?:/|$)).*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          ...securityHeaders,
          {
            key: cspHeaderKey,
            value: siteCspValue,
          },
        ],
      },
      {
        // Prise de rendez-vous : mêmes en-têtes sans X-Frame-Options, CSP
        // avec frame-ancestors * (intégration en iframe), pas d'indexation
        source: "/rdv/:path*",
        headers: [
          ...securityHeaders,
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
          {
            key: cspHeaderKey,
            value: bookingCspValue,
          },
        ],
      },
      {
        // Contrôle des billets (prise de rendez-vous) : le scanner lit les QR
        // codes avec la caméra du téléphone. Seule exception à camera=() :
        // ces pages, et pour ce site seulement (self). Placée après la règle
        // générale, elle la remplace pour cet en-tête.
        source: "/dashboard/outils/rendez-vous/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: "/dashboard/outils/rendez-vous",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
        ],
      },
      {
        // Images de public/ : servies jusque-là en max-age=0 (chaque visite
        // revalidait chaque image, constat P5 de l'audit du 10/11/2026). Un
        // jour de cache navigateur, puis une semaine de revalidation en
        // arrière-plan : ces fichiers peuvent changer sans changer de nom,
        // donc pas d'immutable ici. Le motif ne vise que les fichiers à
        // extension d'image hors /_next/, /api/ et /ingest/ : ni les pages
        // HTML ni les routes d'API ne sont concernées.
        source:
          "/:path((?!_next/|api/|ingest/).*\\.(?:png|jpg|jpeg|svg|webp|avif|ico))",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      // WebP créés le 10/11/2026 (allègement des images, constats P1 à P4) :
      // cache d'un an, immutable. Placées après la règle ci-dessus, elles la
      // remplacent pour ces seuls fichiers. Si l'un d'eux doit changer, le
      // renommer (suffixe -v2…) plutôt que l'écraser.
      ...IMMUTABLE_WEBP.map((source) => ({
        source,
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      })),
    ];
  },

  // Redirections permanentes (301) pour les pages supprimées
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: "https://eu-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/array/:path*",
        destination: "https://eu-assets.i.posthog.com/array/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://eu.i.posthog.com/:path*",
      },
    ];
  },

  skipTrailingSlashRedirect: true,

  async redirects() {
    return [
      // Canonique : apex → www. Le cookie de session est host-only sur
      // www.newbi.fr ; sans cette redirection, un accès via newbi.fr
      // (lien, favori, email) paraît déconnecté.
      {
        source: "/:path*",
        has: [{ type: "host", value: "newbi.fr" }],
        destination: "https://www.newbi.fr/:path*",
        permanent: true,
      },
      // Depuis le 10/11/2026, tous les articles sont signés Holany : les
      // anciennes pages auteur renvoient vers la sienne.
      {
        source: "/blog/auteur/:author(trevis|joaquim|dylan)",
        destination: "/blog/auteur/holany",
        permanent: true,
      },
      // QuickBooks a fermé en France le 31/12/2023 : le comparatif
      // « QuickBooks vs Newbi » décrivait un produit qui n'existe plus
      // (audit SEO du 10/11/2026). Fusionné dans l'article sur la fermeture.
      {
        source: "/blog/quickbooks-vs-newbi-comparatif",
        destination: "/blog/alternatives-quickbooks-france-arret",
        permanent: true,
      },
      // L'article « Modèle de devis » (en ligne depuis le 01/09/2026, dans le
      // sitemap, lié depuis le pied de page de tout le site) n'a jamais été
      // exploré par Google malgré six demandes d'indexation et un test en
      // direct réussi. Nouvelle adresse le 15/11/2026, pour repartir d'une
      // URL neuve ; l'ancienne n'avait aucune impression à perdre.
      {
        source: "/blog/modele-devis-gratuit-word-excel-pdf",
        destination: "/blog/modele-devis-gratuit",
        permanent: true,
      },
      // URLs d'une version antérieure du site, absentes du dépôt actuel mais
      // toujours connues de Google 16 mois après. Relevé le 26/09/2026 dans le
      // rapport de performances : /blog/guide-facturation-freelance tient
      // encore la position 10 avec 60 impressions, et
      // /conditions-generales-de-vente la position 5.
      {
        source: "/blog/guide-facturation-freelance",
        destination: "/blog/erreurs-facturation-independants",
        permanent: true,
      },
      {
        source: "/blog/guide-freelance-2025",
        destination: "/blog/comment-fixer-tarif-journalier-tjm",
        permanent: true,
      },
      {
        source: "/conditions-generales-de-vente",
        destination: "/cgv",
        permanent: true,
      },
      {
        source: "/newbi",
        destination: "/",
        permanent: true,
      },
      // Pas de redirection pour /blog/optimiser-seo-blog-techniques : aucun
      // article du corpus ne traite du référencement, et rediriger vers un
      // contenu sans rapport serait lu comme un soft-404.

      // Anciens articles de blog : redirigés vers l'article équivalent (une
      // redirection vers l'accueil est traitée comme un soft-404 par Google)
      {
        source: "/blog/envoyer-fichiers-contre-paiement",
        destination: "/blog/transfert-fichiers-securise-professionnel",
        permanent: true,
      },
      {
        source: "/blog/meilleurs-outils-gratuits-gestion-entreprise",
        destination: "/blog/top-7-outils-gratuits-auto-entrepreneur",
        permanent: true,
      },
      {
        source: "/blog/compte-bancaire-particulier-ou-professionnel-freelance",
        destination: "/blog/connexion-bancaire-rapprochement-automatique",
        permanent: true,
      },
      {
        source: "/blog/transferer-fichiers-graphistes-2025",
        destination: "/blog/transfert-fichiers-securise-professionnel",
        permanent: true,
      },
      {
        source:
          "/blog/comparatif-outils-gestion-projet-clickup-monday-trello-newbi",
        destination: "/blog/top-outils-gestion-projet-freelance",
        permanent: true,
      },
      {
        source: "/blog/optimiser-referencement-google-article-seo",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/blog/alternative-gratuite-wetransfer-newbi",
        destination: "/blog/transfert-fichiers-securise-professionnel",
        permanent: true,
      },
      {
        source: "/blog/apparaitre-premier-google-articles-optimises",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/blog/odoo-vs-newbi-comparatif",
        destination: "/blog/dolibarr-vs-newbi-comparatif",
        permanent: true,
      },
      {
        source: "/blog/gestion-agence-architecture-interieur",
        destination: "/blog/gestion-projet-kanban-independant",
        permanent: true,
      },
      {
        source: "/blog/calendrier-impots-2025-independants",
        destination: "/blog/calendrier-fiscal-independant-2026",
        permanent: true,
      },
      {
        source: "/blog/creer-factures-professionnelles-en-ligne",
        destination: "/blog/facture-en-ligne-vs-excel",
        permanent: true,
      },
      {
        source: "/blog/importance-signature-mail-professionnelle",
        destination: "/blog/signature-mail-professionnelle-guide",
        permanent: true,
      },
      {
        source: "/blog/facture-numerique-facturation-electronique-obligatoire",
        destination: "/blog/facturation-electronique-obligatoire-2026",
        permanent: true,
      },
      {
        source: "/blog/creer-devis-professionnel-conversion",
        destination: "/blog/conseils-convertir-devis-facture",
        permanent: true,
      },
      {
        source: "/blog/modeles-factures-professionnelles-auto-entrepreneurs",
        destination: "/blog/comment-creer-facture-auto-entrepreneur",
        permanent: true,
      },
      {
        source: "/blog/signature-mail-professionnelle-conversion",
        destination: "/blog/conseils-ameliorer-signature-email",
        permanent: true,
      },
      {
        source: "/blog/generateur-mentions-legales-site-web",
        destination: "/blog/quest-ce-que-conditions-generales-vente",
        permanent: true,
      },
      {
        source: "/blog/outils-essentiels-gestion-entreprise",
        destination: "/blog/logiciel-gestion-tout-en-un-tpe",
        permanent: true,
      },
      {
        source: "/blog/devis-excel-limites-alternatives",
        destination: "/blog/alternatives-excel-gestion-entreprise",
        permanent: true,
      },
      {
        source: "/blog/gestion-tresorerie-independant",
        destination: "/blog/comment-gerer-tresorerie-entreprise",
        permanent: true,
      },
      {
        source: "/blog/gestion-tresorerie-freelance",
        destination: "/blog/comment-gerer-tresorerie-entreprise",
        permanent: true,
      },
      {
        source: "/blog/modifier-code-ape-independant",
        destination: "/blog/quest-ce-que-numero-siret-siren",
        permanent: true,
      },
      {
        source: "/blog/difference-devis-bon-commande",
        destination: "/blog/quest-ce-que-bon-commande",
        permanent: true,
      },
      {
        source: "/blog/temps-pour-faire-un-devis",
        destination: "/blog/comment-faire-devis-professionnel",
        permanent: true,
      },
      {
        source: "/blog/gestion-activite-independant",
        destination: "/blog/logiciel-gestion-tout-en-un-tpe",
        permanent: true,
      },
      {
        source: "/blog/clickup-vs-monday-comparatif",
        destination: "/blog/top-outils-gestion-projet-freelance",
        permanent: true,
      },
      {
        source: "/blog/cest-quoi-un-erp",
        destination: "/blog/logiciel-gestion-tout-en-un-tpe",
        permanent: true,
      },

      // Redirections des anciennes pages produits vers les nouvelles
      {
        source: "/factures",
        destination: "/produits/factures",
        permanent: true,
      },
      {
        source: "/devis",
        destination: "/produits/factures",
        permanent: true,
      },
      {
        source: "/signatures-email",
        destination: "/produits/signatures",
        permanent: true,
      },

      // Pages produits supprimées
      {
        source: "/produits/devis",
        destination: "/produits/factures",
        permanent: true,
      },
      {
        source: "/produits/transfer",
        destination: "/produits/transfers",
        permanent: true,
      },

      // Redirections des anciens outils/générateurs
      {
        source: "/generator-politique-confidentialite",
        destination: "/",
        permanent: true,
      },
      {
        source: "/generator-mentions-legales",
        destination: "/",
        permanent: true,
      },

      // Redirection de la page mot de passe oublié (si elle n'existe plus)
      {
        source: "/forgot-password",
        destination: "/",
        permanent: true,
      },
    ];
  },
};

module.exports = nextConfig;
