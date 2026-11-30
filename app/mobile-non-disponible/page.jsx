import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { auth } from "@/src/lib/auth";
import { mongoDb } from "@/src/lib/mongodb";
import { hasUnfinishedSignup } from "@/src/lib/onboarding";
import { MobileAppLanding } from "./mobile-app-landing";

export const metadata = {
  title: "Disponible sur ordinateur — Newbi",
  robots: { index: false, follow: false },
};

/**
 * Inscription pas terminée (nom de l'entreprise ou essai pas encore payé) :
 * on ne propose pas l'app, on ramène sur l'écran d'essai. Un compte qui est
 * déjà membre d'un espace (paiement validé, webhook passé, invitation) garde
 * la page de l'app, même si son étape n'est pas encore à jour.
 */
async function shouldFinishSignup() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const user = session?.user;
    if (!user || !hasUnfinishedSignup(user)) return false;
    if (!ObjectId.isValid(user.id)) return false;
    const membership = await mongoDb
      .collection("member")
      .findOne(
        { userId: { $in: [new ObjectId(user.id), String(user.id)] } },
        { projection: { _id: 1 } },
      );
    return !membership;
  } catch (error) {
    // En cas d'erreur, on garde la page de l'app plutôt que de bloquer.
    console.error("[mobile-non-disponible] Vérification inscription:", error);
    return false;
  }
}

export default async function MobileNonDisponible() {
  if (await shouldFinishSignup()) redirect("/auth/signup");
  return <MobileAppLanding />;
}
