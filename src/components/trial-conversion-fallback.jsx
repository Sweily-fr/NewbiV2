"use client";

import { useEffect } from "react";
import { trackTrialStartConversion } from "@/src/utils/trackEvent";

const CHECKED_KEY = "gads_trial_conversion_checked";

/**
 * Conversion Google Ads « Essai démarré » de secours (cf.
 * app/api/google-ads/trial-conversion/route.js) : envoyée depuis le tableau
 * de bord quand la personne n'est pas repassée par /onboarding/success après
 * Stripe (onglet fermé, retour par un autre lien). Une seule vérification
 * par onglet.
 */
export function TrialConversionFallback() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CHECKED_KEY)) return;
      sessionStorage.setItem(CHECKED_KEY, "1");
    } catch {
      // sessionStorage indisponible : on vérifie quand même
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/google-ads/trial-conversion");
        if (!res.ok) return;
        const { pending } = await res.json();
        if (cancelled || !pending?.subscriptionId) return;

        // gtag absent (cookies marketing refusés, bloqueur) : rien n'est
        // envoyé, donc rien n'est marqué.
        const sent = trackTrialStartConversion(pending);
        // Déjà envoyée depuis ce navigateur (page de succès) : on la marque
        // aussi pour ne plus la redemander.
        let alreadySent = false;
        try {
          alreadySent = Boolean(
            localStorage.getItem(
              `gads_conversion_trialStart_${pending.subscriptionId}`,
            ),
          );
        } catch {}
        if (sent || alreadySent) {
          await fetch("/api/google-ads/trial-conversion", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ subscriptionId: pending.subscriptionId }),
          });
        }
      } catch {
        // Mesure uniquement : aucune erreur visible
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
