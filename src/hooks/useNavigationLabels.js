"use client";

import { useEffect, useMemo, useState } from "react";
import { authClient } from "@/src/lib/auth-client";
import {
  parseNavigationLabels,
  resolveNavigationLabel,
} from "@/src/lib/navigation-labels";

const CACHE_PREFIX = "newbi:navigation-labels:";

function readCache(organizationId) {
  if (!organizationId || typeof window === "undefined") return {};
  try {
    return parseNavigationLabels(
      localStorage.getItem(CACHE_PREFIX + organizationId),
    );
  } catch {
    return {};
  }
}

/**
 * Noms du menu choisis par l'espace de travail actif
 * (Paramètres > Espace de travail > Menu).
 *
 * Les noms sont gardés en cache local par espace : au rechargement, le menu
 * s'affiche directement avec les noms de l'espace, sans repasser par les
 * noms par défaut le temps de charger l'organisation.
 */
export function useNavigationLabels() {
  const { data: organization } = authClient.useActiveOrganization();
  const organizationId = organization?.id;
  const raw = organization?.navigationLabels;

  const [cached, setCached] = useState({});

  useEffect(() => {
    setCached(readCache(organizationId));
  }, [organizationId]);

  const fromOrganization = useMemo(
    () => (organization ? parseNavigationLabels(raw) : null),
    [organization, raw],
  );

  useEffect(() => {
    if (!organizationId || !fromOrganization) return;
    try {
      if (Object.keys(fromOrganization).length) {
        localStorage.setItem(
          CACHE_PREFIX + organizationId,
          JSON.stringify(fromOrganization),
        );
      } else {
        localStorage.removeItem(CACHE_PREFIX + organizationId);
      }
    } catch {
      // Cache local indisponible : sans incidence
    }
  }, [organizationId, fromOrganization]);

  const labels = fromOrganization || cached;

  return useMemo(
    () => ({
      labels,
      label: (key, fallback) => resolveNavigationLabel(labels, key, fallback),
    }),
    [labels],
  );
}
