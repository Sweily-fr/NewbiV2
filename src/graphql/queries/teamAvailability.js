import { gql } from "@apollo/client";

// Indisponibilités des membres de l'espace (calendrier Newbi partagé et
// agendas connectés de chacun) : des créneaux, jamais le détail
export const GET_TEAM_AVAILABILITY = gql`
  query GetTeamAvailability(
    $startDate: DateTime!
    $endDate: DateTime!
    $userIds: [ID!]
    $workspaceId: ID
  ) {
    getTeamAvailability(
      startDate: $startDate
      endDate: $endDate
      userIds: $userIds
      workspaceId: $workspaceId
    ) {
      success
      message
      members {
        userId
        name
        connectedCalendars
        slots {
          start
          end
          allDay
          sources
        }
      }
    }
  }
`;
