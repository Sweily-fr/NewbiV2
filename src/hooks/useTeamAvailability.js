import { useMemo, useRef } from "react";
import { useQuery } from "@apollo/client";
import { GET_TEAM_AVAILABILITY } from "@/src/graphql/queries/teamAvailability";
import { useWorkspace } from "@/src/hooks/useWorkspace";
import { availabilityQueryRange } from "@/src/utils/team-availability";

const EMPTY = [];

/**
 * Indisponibilités des membres choisis sur les jours affichés
 * ({ from, to } en AAAA-MM-JJ). Rien n'est demandé sans membre choisi.
 * Pendant le chargement d'une autre période, la précédente reste affichée.
 */
export function useTeamAvailability({ from, to, userIds }) {
  const { workspaceId } = useWorkspace();
  const range = useMemo(() => availabilityQueryRange({ from, to }), [from, to]);
  const skip = !workspaceId || !range || !userIds?.length;

  const { data, loading, error } = useQuery(GET_TEAM_AVAILABILITY, {
    variables: { workspaceId, userIds, ...range },
    skip,
    fetchPolicy: "cache-and-network",
    nextFetchPolicy: "cache-first",
    errorPolicy: "all",
  });

  const lastRef = useRef(null);
  if (data?.getTeamAvailability?.success) {
    lastRef.current = {
      workspaceId,
      members: data.getTeamAvailability.members,
    };
  }
  const members = skip
    ? EMPTY
    : data?.getTeamAvailability?.members ||
      (lastRef.current?.workspaceId === workspaceId
        ? lastRef.current.members
        : EMPTY);

  return {
    members,
    loading: !skip && loading && !data?.getTeamAvailability,
    // API pas encore à jour ou en panne : rien n'est affiché
    unavailable:
      !skip &&
      !loading &&
      (!!error || data?.getTeamAvailability?.success === false),
  };
}
