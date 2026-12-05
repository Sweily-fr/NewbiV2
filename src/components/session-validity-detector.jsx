"use client";

import { useEffect, useRef } from "react";
import { authClient, useSession } from "@/src/lib/auth-client";
import { reloadIntoWorkspace } from "@/src/utils/orgRedirect";

/**
 * Détecte la révocation distante de la session (limite maxSessions atteinte,
 * déconnexion depuis un autre appareil, etc.) et redirige l'utilisateur vers
 * la page session-expired sans attendre sa prochaine navigation.
 *
 * Polling toutes les 60 secondes + check au retour de focus sur l'onglet
 * (au plus une fois par 15 s).
 */
// 60 s (30 s avant) : chaque passage interroge la base (disableCookieCache) ;
// le retour de focus revérifie de toute façon, au plus une fois par 15 s.
const FOCUS_CHECK_MIN_GAP_MS = 15000;

export function SessionValidityDetector({ intervalMs = 60000 }) {
  const redirectingRef = useRef(false);
  // Compte avec lequel cet onglet a été chargé. Le cookie de session est
  // partagé entre les onglets : une connexion à un autre compte ailleurs change
  // l'utilisateur des requêtes alors que l'onglet garde l'espace de l'ancien
  // compte (l'API refuse : « Vous n'êtes pas membre de l'organisation
  // demandée »).
  const { data: session } = useSession();
  const tabUserIdRef = useRef(null);
  if (!tabUserIdRef.current && session?.user?.id) {
    tabUserIdRef.current = session.user.id;
  }

  useEffect(() => {
    let cancelled = false;
    let consecutiveNulls = 0;
    let recheckTimeoutId = null;

    const redirect = () => {
      if (redirectingRef.current) return;
      redirectingRef.current = true;
      window.location.href = "/auth/session-expired?reason=revoked";
    };

    const check = async () => {
      if (cancelled || redirectingRef.current) return;
      // Onglet en arrière-plan : inutile d'interroger la base toutes les
      // 30 s, le check au retour de focus couvre la reprise.
      if (document.hidden) return;
      try {
        // disableCookieCache : interroger la base directement, sinon le
        // cookieCache peut masquer une révocation pendant sa durée de vie.
        const { data, error } = await authClient.getSession({
          query: { disableCookieCache: true },
        });
        if (cancelled) return;
        // Ne rediriger que sur une réponse formelle "pas de session".
        // Une erreur (500, indispo, redirection) est transitoire : on
        // retentera à la prochaine itération plutôt que déconnecter à tort.
        if (!error && !data?.user) {
          // Exiger DEUX réponses vides consécutives avant de rediriger :
          // une seule réponse 200-sans-session peut être un blip transitoire
          // (cookie non joint, instant serverless) et déconnectait à tort.
          consecutiveNulls += 1;
          if (consecutiveNulls >= 2) {
            console.warn(
              "[SessionValidityDetector] Session absente confirmée par 2 vérifications, redirection.",
            );
            redirect();
          } else {
            recheckTimeoutId = setTimeout(check, 3000);
          }
        } else if (data?.user) {
          consecutiveNulls = 0;
          const tabUserId = tabUserIdRef.current;
          if (tabUserId && data.user.id !== tabUserId) {
            redirectingRef.current = true;
            reloadIntoWorkspace(window.location.pathname, {
              type: "info",
              message:
                "Vous vous êtes connecté avec un autre compte dans un autre onglet : la page a été rechargée.",
            });
            return;
          }
          if (!tabUserId) tabUserIdRef.current = data.user.id;
        }
      } catch {
        // Erreur réseau : ignorer, on retentera à la prochaine itération.
      }
    };

    const id = setInterval(check, intervalMs);
    let lastFocusCheck = 0;
    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusCheck < FOCUS_CHECK_MIN_GAP_MS) return;
      lastFocusCheck = now;
      check();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      clearInterval(id);
      if (recheckTimeoutId) clearTimeout(recheckTimeoutId);
      window.removeEventListener("focus", onFocus);
    };
  }, [intervalMs]);

  return null;
}
