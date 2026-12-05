/**
 * Un document `subscription` donne-t-il encore accès à l'offre ?
 *
 * Même règle que le tableau de bord (app/dashboard/layout.jsx) et
 * requireActiveSubscription : actif, en essai Stripe, en relance de paiement
 * (past_due), ou résilié mais encore dans la période payée.
 *
 * Un document peut exister sans paiement (« incomplete » : session de
 * paiement ouverte puis abandonnée) ou après la fin de l'abonnement
 * (« canceled », « unpaid », « incomplete_expired ») : sa seule présence ne
 * prouve rien.
 */
export function isSubscriptionUsable(subscription, now = new Date()) {
  if (!subscription) return false;
  const { status, periodEnd } = subscription;
  if (status === "active" || status === "trialing" || status === "past_due") {
    return true;
  }
  return Boolean(
    status === "canceled" && periodEnd && new Date(periodEnd) > now,
  );
}
