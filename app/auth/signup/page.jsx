"use client";

import * as React from "react";
import { useState, useRef, useEffect, Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { signIn } from "../../../src/lib/auth-client";
import RegisterForm from "./registerForm";
import Link from "next/link";
import { toast } from "@/src/components/ui/sonner";
import SEOHead from "@/src/components/seo/seo-head";
import { JsonLd } from "@/src/components/seo/seo-metadata";
import { useAuthSEO } from "@/src/hooks/use-seo";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  Loader2,
  Gift,
  Bell,
  CreditCard,
  Check,
  Lock,
} from "lucide-react";
import { useSession, performLogout } from "@/src/lib/auth-client";
import { getOnboardingStep, parseOnboardingData } from "@/src/lib/onboarding";
import { PLANS_DISPLAY, formatAmount } from "@/src/lib/plans-display";
import { trackSignupConversion } from "@/src/utils/trackEvent";
import { sendAttribution } from "@/src/lib/attribution";
import { PROFESSIONAL_USE_STATEMENT } from "@/src/lib/professional-use-declaration";
import { SIGNUP_TRIAL_DAYS, firstChargeDate } from "@/src/lib/signup-trial";

// Offre de l'essai à l'inscription : Standard (clé technique « freelance »),
// mensuel. Le choix de l'offre n'est plus demandé à l'inscription ; le client
// peut changer d'offre ensuite depuis les paramètres.
const SIGNUP_PLAN = PLANS_DISPLAY.find((p) => p.key === "freelance");

// Compte créé il y a moins de 15 min : suffisant pour distinguer un retour
// OAuth d'inscription d'un ancien utilisateur qui reprend son onboarding.
const FRESH_ACCOUNT_MS = 15 * 60 * 1000;
function isFreshlyCreated(user) {
  const createdAt = user?.createdAt ? new Date(user.createdAt).getTime() : NaN;
  return (
    Number.isFinite(createdAt) && Date.now() - createdAt < FRESH_ACCOUNT_MS
  );
}

const GoogleIcon = (props) => (
  <svg viewBox="0 0 24 24" {...props}>
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
      fill="currentColor"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      fill="currentColor"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      fill="currentColor"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      fill="currentColor"
    />
  </svg>
);

// Le provider Apple exige un Services ID (`fr.newbi.web`) et un client secret
// signé — le flux web n'est PAS celui du mobile, qui valide un idToken natif.
// Ces valeurs vivent dans APPLE_CLIENT_ID / APPLE_CLIENT_SECRET côté serveur.
//
// ⚠️ Le client secret est un JWT qui EXPIRE (6 mois max, échéance actuelle :
// février 2027). Passé ce délai, Better Auth cesse d'initialiser le provider et
// ce bouton renvoie 500 — sur le web comme dans l'app mobile. Régénérer avec
// `node scripts/generate-apple-client-secret.js`.

// Logo Apple officiel (pomme pleine), tracé monochrome piloté par currentColor
// pour suivre la couleur du bouton.
const AppleIcon = (props) => (
  <svg viewBox="0 0 24 24" {...props}>
    <path
      d="M16.365 1.43c0 1.14-.42 2.2-1.12 3.01-.85.98-2.24 1.74-3.4 1.65a3.4 3.4 0 0 1-.03-.41c0-1.1.5-2.26 1.24-3.02.75-.79 2.02-1.38 3.09-1.42.01.06.02.13.02.19zM20.9 17.2c-.55 1.27-.82 1.84-1.53 2.96-.99 1.57-2.39 3.53-4.12 3.54-1.54.02-1.94-1-4.03-.99-2.09.01-2.52 1.01-4.06.99-1.73-.02-3.06-1.78-4.05-3.35C.34 15.97-.06 10.83 1.87 8.1c1.12-1.6 2.9-2.53 4.57-2.53 1.7 0 2.77 1 4.18 1 1.36 0 2.19-1 4.16-1 1.49 0 3.07.81 4.19 2.21-3.68 2.02-3.08 7.27.93 8.42z"
      fill="currentColor"
    />
  </svg>
);

// Codes renvoyés par Better Auth dans `?error=` au retour OAuth.
const OAUTH_ERROR_MESSAGES = {
  account_not_linked:
    "Un compte Newbi existe déjà avec cette adresse, mais son e-mail n'est pas vérifié. Connectez-vous par e-mail et vérifiez votre adresse, puis réessayez.",
  access_denied: "Inscription refusée par le fournisseur.",
  state_mismatch: "La session d'inscription a expiré. Réessayez.",
  state_security_mismatch: "La session d'inscription a expiré. Réessayez.",
  unable_to_create_user:
    "Impossible de créer le compte. Réessayez ou utilisez l'inscription par e-mail.",
};

// Pastille de l'essai gratuit (écran d'activation de l'essai).
function TrialBadge({ children }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5A50FF]/10 px-3 py-1 text-[12px] font-medium text-[#5A50FF] text-center">
      <Gift className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

// Une étape du déroulé de l'essai, sur le récapitulatif.
function TrialStep({
  icon: Icon,
  title,
  text,
  highlight = false,
  last = false,
}) {
  return (
    <li className="relative flex gap-3">
      {!last && (
        <span
          aria-hidden="true"
          className="absolute left-[13px] top-7 bottom-[-16px] w-px bg-border"
        />
      )}
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
          highlight
            ? "bg-[#5A50FF] text-white"
            : "bg-white border border-border text-muted-foreground"
        }`}
      >
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
      <div className="pt-0.5">
        <p
          className={`text-[14px] font-medium ${highlight ? "text-[#5A50FF]" : "text-foreground"}`}
        >
          {title}
        </p>
        <p className="text-[13px] text-muted-foreground leading-5">{text}</p>
      </div>
    </li>
  );
}

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpPageContent />
    </Suspense>
  );
}

function SignUpPageContent() {
  const seoData = {
    ...useAuthSEO("signup"),
    robots: "noindex,nofollow",
  };

  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, isPending: sessionPending } = useSession();
  const userEmail = session?.user?.email;

  // Détecte si le signup vient de l'app mobile (via ?source=mobile)
  const isMobileSource = searchParams.get("source") === "mobile";

  // Retour OAuth en erreur (cf. errorCallbackURL dans l'appel signIn.social).
  const oauthError = searchParams.get("error");
  useEffect(() => {
    if (!oauthError) return;
    toast.error(
      OAUTH_ERROR_MESSAGES[oauthError] || "Erreur lors de l'inscription",
    );
    const params = new URLSearchParams(searchParams.toString());
    params.delete("error");
    params.delete("error_description");
    const query = params.toString();
    router.replace(query ? `/auth/signup?${query}` : "/auth/signup");
  }, [oauthError, searchParams, router]);

  // Vues : "signup" → "email" → "trial" (puis Stripe Checkout).
  // "null" = pas encore déterminée (session en cours de chargement).
  const [view, setView] = useState(null);
  const [sessionHydrated, setSessionHydrated] = useState(false);

  // Determine the initial view once the session resolves
  useEffect(() => {
    if (sessionPending) return;

    // Already hydrated — don't override user navigation
    if (sessionHydrated) return;

    if (!session?.user) {
      // Not authenticated → show signup form
      setView("signup");
    } else {
      const step = getOnboardingStep(session.user);
      if (step === "completed") {
        // Onboarding done — shouldn't be on this page, redirect to dashboard
        router.replace("/dashboard");
        return;
      }
      // Inscription en cours : les anciennes étapes « workspace », « plan »
      // et « recap » mènent toutes au même écran d'activation de l'essai.
      setView("trial");
      // Inscription via Google (retour OAuth avec callbackURL /auth/signup) :
      // le formulaire email n'est pas passé, on envoie la conversion Google
      // Ads ici si le compte vient d'être créé. Dédoublonnée par id
      // utilisateur, donc sans effet pour une inscription email déjà comptée.
      if (isFreshlyCreated(session.user)) {
        trackSignupConversion(session.user.id);
        // Idem pour l'attribution (dédoublonnée par id utilisateur).
        sendAttribution(session.user.id);
      }
    }
    setSessionHydrated(true);
  }, [sessionPending, session, sessionHydrated, router]);

  const [isAnimating, setIsAnimating] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [companyName, setCompanyName] = useState("");
  // Données d'entreprise d'une inscription commencée avant la refonte (SIRET
  // déjà vérifié, adresse) : renvoyées telles quelles au paiement.
  const [savedCompanyData, setSavedCompanyData] = useState(null);
  const companyNameTouched = useRef(false);

  const isCompanyReady = Boolean(companyName.trim());

  // Pré-remplit le nom de l'entreprise : celui d'une inscription déjà
  // commencée, sinon les prénom et nom connus (Google, Apple au premier
  // consentement), qui sont la raison sociale d'une entreprise individuelle.
  useEffect(() => {
    if (!session?.user || companyNameTouched.current) return;
    const saved = parseOnboardingData(session.user.onboardingData);
    if (saved?.companyName) {
      setCompanyName(saved.companyName);
      setSavedCompanyData({
        siret: saved.siret || "",
        siren: saved.siren || "",
        legalForm: saved.legalForm || "",
        addressStreet: saved.addressStreet || "",
        addressCity: saved.addressCity || "",
        addressZipCode: saved.addressZipCode || "",
        addressCountry: saved.addressCountry || "France",
      });
      return;
    }
    if (session.user.name?.trim()) {
      setCompanyName(session.user.name.trim());
    }
  }, [session?.user]);

  const handleCompanyNameChange = (e) => {
    companyNameTouched.current = true;
    setCompanyName(e.target.value);
    // Nom modifié : l'entreprise vérifiée d'une ancienne inscription ne
    // correspond plus forcément, on repart d'un espace sans SIRET.
    setSavedCompanyData(null);
  };

  const switchView = (nextView) => {
    setIsAnimating(true);
    setTimeout(() => {
      setView(nextView);
      setTimeout(() => setIsAnimating(false), 20);
    }, 150);
  };

  // Called by RegisterForm after successful signup
  // No PATCH needed — user.create hook already set onboardingStep: "workspace"
  const handleSignupSuccess = () => {
    switchView("trial");
  };

  // Enregistre une étape d'inscription. Renvoie false (avec un toast) en
  // cas d'échec.
  const patchOnboardingStep = async (body) => {
    const res = await fetch("/api/onboarding/step", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.error("❌ [ONBOARDING] PATCH failed:", err);
      toast.error(
        err?.error || "Erreur lors de la sauvegarde, veuillez réessayer",
      );
      return false;
    }
    return true;
  };

  // Un seul écran après la création du compte : nom de l'entreprise, puis
  // carte sur Stripe Checkout pour démarrer l'essai de 7 jours sur le plan
  // Standard. Ni SIRET (demandé plus tard, avant le premier document, cf.
  // company-info-guard) ni choix d'offre (changement possible ensuite
  // depuis les paramètres).
  const handleStartTrial = async (e) => {
    e?.preventDefault();
    if (!isCompanyReady || isStarting) return;
    setIsStarting(true);

    const companyData = {
      siret: "",
      siren: "",
      addressCountry: "France",
      ...savedCompanyData,
      companyName: companyName.trim(),
    };

    try {
      // 1. Entreprise + déclaration d'usage professionnel sur l'espace créé
      //    à l'inscription. Cliquer sur le bouton, sous la phrase de
      //    déclaration, vaut acceptation (cf. professional-use-declaration.js).
      const companySaved = await patchOnboardingStep({
        step: "plan",
        data: { ...companyData, billingCountry: "FR" },
        honorDeclarationAccepted: true,
      });
      if (!companySaved) return setIsStarting(false);

      // 2. Offre retenue : Standard, mensuel.
      const planSaved = await patchOnboardingStep({
        step: "recap",
        data: { selectedPlan: SIGNUP_PLAN.key, isAnnual: false },
      });
      if (!planSaved) return setIsStarting(false);

      // 3. Stripe Checkout, essai de SIGNUP_TRIAL_DAYS jours. L'inscription
      //    n'est terminée qu'au retour du paiement (/onboarding/success).
      const response = await fetch("/api/create-org-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationData: {
            name: companyData.companyName,
            type: "onboarding",
            planName: SIGNUP_PLAN.key,
            isAnnual: false,
            ...companyData,
            ...(isMobileSource && { source: "mobile" }),
          },
        }),
      });
      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      toast.error(data.error || "Erreur lors de la création de l'abonnement");
      setIsStarting(false);
    } catch {
      toast.error("Erreur de connexion");
      setIsStarting(false);
    }
  };

  const signInWithProvider = async (provider) => {
    try {
      localStorage.removeItem("user-cache");
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith("subscription-")) localStorage.removeItem(key);
      });
    } catch {}

    // `requestSignUp: true` est indispensable ici : les providers sociaux sont
    // configurés en `disableImplicitSignUp` (cf. src/lib/auth.js), donc une
    // connexion sociale ne crée plus de compte à moins de le demander. C'est
    // cet écran — et lui seul — qui a le droit d'inscrire. La page de login et
    // l'app mobile ne passent pas ce drapeau, et ne peuvent donc que connecter
    // des comptes existants.
    //
    // Le retour se fait ICI, pas sur /dashboard. Un compte fraîchement créé
    // n'a ni abonnement ni essai — l'essai n'est accordé qu'à la fin de
    // l'onboarding — donc le garde de app/dashboard/layout.jsx, qui ne
    // connaît que l'abonnement et ignore l'onboarding, le renvoyait aussitôt
    // sur /auth/signup. Ce rebond faisait perdre l'étape de configuration :
    // l'utilisateur retombait sur le formulaire d'inscription au lieu de
    // continuer.
    //
    // En revenant directement ici, l'effet d'hydratation lit onboardingStep
    // et ouvre la bonne étape. Ne pas remettre /dashboard : le détour est le
    // bug, pas la destination.
    // errorCallbackURL : sans lui, un refus OAuth renvoie sur la page
    // d'erreur par défaut de Better Auth, qui redirige vers l'accueil sans
    // rien afficher. On revient ici avec `?error=<code>`, lu plus haut.
    await signIn.social(
      {
        provider,
        callbackURL: "/auth/signup",
        errorCallbackURL: "/auth/signup",
        requestSignUp: true,
      },
      {
        onSuccess: () => {},
        onError: () => {
          toast.error(`Erreur lors de la connexion avec ${provider}`);
        },
      },
    );
  };

  // ─── Title per view ───
  const titles = {
    signup: "Créez votre compte",
    email: "Quelle est votre adresse email ?",
    trial: `Essayez Newbi gratuitement pendant ${SIGNUP_TRIAL_DAYS} jours`,
  };

  // Show nothing while session is loading — prevents flash of signup view
  if (view === null) {
    return (
      <main
        className="flex min-h-[100dvh] items-center justify-center"
        style={{ backgroundColor: "rgb(251, 251, 252)" }}
      >
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </main>
    );
  }

  const chargeDateLabel = firstChargeDate().toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
  });
  const monthlyLabel = `${formatAmount(SIGNUP_PLAN.monthlyPrice)} € TTC/mois`;

  return (
    <>
      <SEOHead {...seoData} />
      <JsonLd jsonLd={seoData.jsonLd} />
      <main
        className={`relative flex min-h-[100dvh] flex-col items-center justify-center px-4 md:px-6 overflow-x-hidden ${view === "trial" ? "pt-16 pb-44 md:py-16" : "py-16 md:py-12"}`}
        style={{ backgroundColor: "rgb(251, 251, 252)" }}
      >
        {/* Header: logout + email (écran d'activation de l'essai) */}
        {view === "trial" && (
          <>
            <button
              type="button"
              onClick={performLogout}
              className="absolute top-4 left-4 md:top-6 md:left-6 text-[12px] md:text-[13px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              Se déconnecter
            </button>
            {userEmail && (
              <div className="absolute top-4 right-4 md:top-6 md:right-6 text-right hidden md:block">
                <p className="text-[11px] text-muted-foreground">
                  Connecté en tant que
                </p>
                <p className="text-[13px] text-foreground">{userEmail}</p>
              </div>
            )}
          </>
        )}

        {/* Animated content */}
        <div
          className="flex flex-col items-center w-full transition-all duration-200 ease-in-out"
          style={{
            opacity: isAnimating ? 0 : 1,
            // Pas de transform au repos : il ferait du conteneur le repère du
            // bouton fixé en bas de l'écran sur mobile.
            transform: isAnimating ? "scale(0.97)" : "none",
          }}
        >
          {/* Logo — hidden on the trial view */}
          {view !== "trial" && (
            <img
              src="/newbi-icon.png"
              alt="Newbi"
              className="h-10 w-10 rounded-xl mb-6"
            />
          )}

          {/* Title (l'écran d'essai a sa propre mise en page) */}
          {view !== "trial" && (
            <>
              <h1
                className="font-medium text-center text-lg md:text-xl mb-1"
                style={{ color: "#2f2f31" }}
              >
                {titles[view]}
              </h1>
              <div className="mb-6" />
            </>
          )}

          {/* ─── View: Signup (Google + Apple + Email buttons) ───
              Apple est proposé ici parce que l'app iOS offre « Se connecter
              avec Apple » : la règle Apple 4.8 exige que ce soit une option
              ÉQUIVALENTE aux autres connexions sociales. Sans inscription
              Apple quelque part, aucun compte ne serait jamais lié à Apple et
              le bouton mobile échouerait systématiquement. */}
          {view === "signup" && (
            <div className="w-full max-w-[320px] space-y-4">
              <Button
                className="w-full h-11 bg-[#5A50FF]/90 hover:bg-[#5A50FF] text-white cursor-pointer border-0 [box-shadow:none] rounded-lg"
                onClick={() => signInWithProvider("google")}
              >
                <GoogleIcon className="size-4 mr-2" aria-hidden />
                Continuer avec Google
              </Button>
              <Button
                variant="outline"
                className="w-full h-11 cursor-pointer bg-white rounded-lg"
                onClick={() => signInWithProvider("apple")}
              >
                <AppleIcon className="size-4 mr-2" aria-hidden />
                Continuer avec Apple
              </Button>
              <Button
                variant="outline"
                className="w-full h-11 cursor-pointer bg-white rounded-lg"
                onClick={() => switchView("email")}
              >
                Continuer avec l'email
              </Button>
            </div>
          )}

          {/* ─── View: Email form ─── */}
          {view === "email" && (
            <div className="w-full max-w-[320px]">
              <RegisterForm onSuccess={handleSignupSuccess} />
            </div>
          )}

          {/* ─── View: Activation de l'essai ───
              Nom de l'entreprise + récapitulatif de l'essai sur le plan
              Standard, puis carte sur Stripe. */}
          {view === "trial" && (
            <form
              onSubmit={handleStartTrial}
              className="grid w-full max-w-[440px] gap-8 md:max-w-[960px] md:grid-cols-[minmax(0,1fr)_400px] md:gap-x-16 md:gap-y-6 md:[grid-template-areas:'intro_card''cta_card''legal_card']"
            >
              {/* Accroche + nom de l'entreprise (seule information demandée) */}
              <div className="md:[grid-area:intro] md:self-end">
                <div className="mb-4 flex justify-center md:justify-start">
                  <TrialBadge>
                    {SIGNUP_TRIAL_DAYS} jours gratuits · 0 € aujourd'hui ·
                    résiliable à tout moment
                  </TrialBadge>
                </div>
                <h1
                  className="mb-3 text-center text-[28px] font-medium leading-tight tracking-tight md:text-left md:text-[38px] [text-wrap:balance]"
                  style={{ color: "#2f2f31" }}
                >
                  {titles.trial}
                </h1>
                <p className="mb-8 text-center text-[15px] leading-relaxed text-muted-foreground md:text-left">
                  Toutes les fonctionnalités du plan {SIGNUP_PLAN.displayName},
                  sans rien payer aujourd'hui.{" "}
                  <strong className="font-medium text-foreground">
                    Résiliez avant le{" "}
                    <span className="whitespace-nowrap">{chargeDateLabel}</span>{" "}
                    et vous ne serez jamais prélevé.
                  </strong>
                </p>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="signup-company-name"
                    className="text-[13px] text-muted-foreground"
                  >
                    Nom de votre entreprise ou vos prénom et nom
                  </Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="signup-company-name"
                      value={companyName}
                      onChange={handleCompanyNameChange}
                      placeholder="Ex. : Studio Dupont ou Jean Dupont"
                      maxLength={200}
                      className="h-12 rounded-xl bg-white pl-10 text-[15px]"
                      autoFocus
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Pas besoin de SIRET pour commencer : vous le renseignerez
                    plus tard dans les paramètres de l'entreprise.
                  </p>
                </div>
              </div>

              {/* Récapitulatif de l'essai */}
              <div className="md:[grid-area:card] md:self-center">
                <div className="rounded-2xl border border-border/60 bg-white p-5 shadow-[0_8px_30px_rgba(17,12,46,0.06)] md:p-6">
                  <div className="mb-5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
                        Votre essai
                      </p>
                      <p className="mt-1 text-[16px] font-medium text-foreground">
                        Plan {SIGNUP_PLAN.displayName}
                      </p>
                      <p className="text-[13px] text-muted-foreground">
                        Facturation mensuelle
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[16px] font-medium text-foreground whitespace-nowrap">
                        {monthlyLabel}
                      </p>
                      <p className="text-[12px] text-muted-foreground">
                        après l'essai
                      </p>
                    </div>
                  </div>

                  {/* Déroulé de l'essai. Le rappel est l'e-mail envoyé sur
                      `customer.subscription.trial_will_end`, que Stripe émet
                      3 jours avant la fin de l'essai. */}
                  <ol className="space-y-4 border-t border-border/50 pt-5">
                    <TrialStep
                      icon={Gift}
                      highlight
                      title="Aujourd'hui : 0 €"
                      text={`Accès complet pendant ${SIGNUP_TRIAL_DAYS} jours, sans prélèvement.`}
                    />
                    <TrialStep
                      icon={Bell}
                      title="3 jours avant la fin"
                      text="Un e-mail vous rappelle la date du premier prélèvement."
                    />
                    <TrialStep
                      icon={CreditCard}
                      title={`Le ${chargeDateLabel} : ${formatAmount(SIGNUP_PLAN.monthlyPrice)} €`}
                      text="Premier prélèvement, uniquement si vous n'avez pas résilié."
                      last
                    />
                  </ol>

                  <div className="mt-5 flex items-center justify-between rounded-xl bg-[#5A50FF]/[0.06] px-4 py-3">
                    <span className="text-[14px] font-medium text-foreground">
                      À payer aujourd'hui
                    </span>
                    <span className="text-[20px] font-semibold text-[#5A50FF]">
                      0 €
                    </span>
                  </div>

                  <p className="mt-4 text-[12px] leading-5 text-muted-foreground">
                    Le premier prélèvement sera de{" "}
                    {formatAmount(SIGNUP_PLAN.monthlyPrice)} €, sauf si vous
                    désirez passer entre-temps à une offre supérieure (Premium
                    ou Entreprise).
                  </p>
                </div>
              </div>

              {/* CTA : fixé en bas de l'écran sur mobile, pour rester
                  visible pendant la lecture du récapitulatif. */}
              <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border/60 bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none md:[grid-area:cta]">
                <Button
                  type="submit"
                  disabled={!isCompanyReady || isStarting}
                  className="h-12 w-full cursor-pointer rounded-xl border-0 bg-[#5A50FF]/90 text-[15px] text-white [box-shadow:none] hover:bg-[#5A50FF] disabled:opacity-40"
                >
                  {isStarting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    `Démarrer mes ${SIGNUP_TRIAL_DAYS} jours gratuits`
                  )}
                </Button>
                <ul className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground md:justify-start">
                  <li className="flex items-center gap-1">
                    <Check className="size-3.5 text-[#5A50FF]" aria-hidden />0 €
                    aujourd'hui
                  </li>
                  <li className="flex items-center gap-1">
                    <Check className="size-3.5 text-[#5A50FF]" aria-hidden />
                    Sans engagement
                  </li>
                  <li className="flex items-center gap-1">
                    <Lock className="size-3.5 text-[#5A50FF]" aria-hidden />
                    Paiement sécurisé Stripe
                  </li>
                </ul>
              </div>

              <p className="text-center text-[12px] leading-5 text-muted-foreground md:text-left md:[grid-area:legal]">
                Votre carte est demandée sur la page sécurisée de Stripe pour
                activer l'essai ; résiliation possible à tout moment depuis vos
                paramètres. <span>{PROFESSIONAL_USE_STATEMENT}</span>
              </p>
            </form>
          )}

          {/* ─── Footer ─── */}
          {view !== "trial" && (
            <div
              className={`text-center space-y-4 max-w-[320px] ${view === "email" ? "mt-4" : "mt-8"}`}
            >
              {view === "signup" && (
                <>
                  <p className="text-[13px] text-muted-foreground">
                    En vous inscrivant, vous acceptez nos{" "}
                    <Link
                      href="/cgv"
                      className="text-foreground hover:underline"
                    >
                      Conditions générales
                    </Link>{" "}
                    et notre{" "}
                    <Link
                      href="/politique-de-confidentialite"
                      className="text-foreground hover:underline"
                    >
                      Politique de confidentialité
                    </Link>{" "}
                    (voir aussi les{" "}
                    <Link
                      href="/mentions-legales"
                      className="text-foreground hover:underline"
                    >
                      mentions légales
                    </Link>
                    ).
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    Vous avez déjà un compte ?{" "}
                    <Link
                      href={
                        isMobileSource
                          ? "/auth/login?source=mobile"
                          : "/auth/login"
                      }
                      className="text-foreground font-medium hover:underline"
                    >
                      Se connecter
                    </Link>
                  </p>
                </>
              )}
              {view === "email" && (
                <button
                  type="button"
                  onClick={() => switchView("signup")}
                  className="text-[13px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Retour à l'inscription
                </button>
              )}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
