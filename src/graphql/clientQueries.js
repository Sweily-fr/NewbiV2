import { gql } from "@apollo/client";
import { useQuery, useMutation, useLazyQuery } from "@apollo/client";
import { useMemo, useCallback } from "react";
import { toast } from "@/src/components/ui/sonner";
import { useWorkspace } from "../hooks/useWorkspace";

// ==================== FRAGMENTS ====================

export const CLIENT_NOTE_FRAGMENT = gql`
  fragment ClientNoteFragment on ClientNote {
    id
    content
    userId
    userName
    userImage
    createdAt
    updatedAt
  }
`;

export const CLIENT_ACTIVITY_FRAGMENT = gql`
  fragment ClientActivityFragment on ClientActivity {
    id
    type
    description
    field
    oldValue
    newValue
    userId
    userName
    userImage
    metadata {
      documentType
      documentId
      documentNumber
      status
      originalInvoiceNumber
      eventId
      eventTitle
      eventDate
      assignedMembers {
        id
        name
        image
      }
    }
    createdAt
  }
`;

export const CLIENT_FRAGMENT = gql`
  fragment ClientFragment on Client {
    id
    name
    email
    type
    firstName
    lastName
    siret
    vatNumber
    isInternational
    address {
      street
      city
      postalCode
      country
    }
    hasDifferentShippingAddress
    shippingAddress {
      fullName
      street
      city
      postalCode
      country
    }
    # Contact bloqué : exclu de la création de documents (éditeurs)
    isBlocked
    notes {
      ...ClientNoteFragment
    }
    activity {
      ...ClientActivityFragment
    }
    createdBy
    createdAt
    updatedAt
  }
  ${CLIENT_NOTE_FRAGMENT}
  ${CLIENT_ACTIVITY_FRAGMENT}
`;

export const CLIENT_SUMMARY_FRAGMENT = gql`
  fragment ClientSummaryFragment on Client {
    id
    name
    email
    type
    firstName
    lastName
    address {
      city
      postalCode
    }
  }
`;

// ==================== QUERIES ====================

export const GET_CLIENTS = gql`
  query GetClients(
    $workspaceId: String!
    $page: Int
    $limit: Int
    $search: String
  ) {
    clients(
      workspaceId: $workspaceId
      page: $page
      limit: $limit
      search: $search
    ) {
      items {
        ...ClientFragment
      }
      totalItems
      currentPage
      totalPages
    }
  }
  ${CLIENT_FRAGMENT}
`;

// Ordre des clients pour précédent / suivant sur la fiche client : seulement
// les identifiants (même champ et mêmes arguments que la liste). GET_CLIENTS
// avec limit 1000 rapatriait les fiches complètes, notes et activité comprises.
export const GET_CLIENT_NAVIGATION_IDS = gql`
  query GetClientNavigationIds(
    $workspaceId: String!
    $page: Int
    $limit: Int
    $search: String
  ) {
    clients(
      workspaceId: $workspaceId
      page: $page
      limit: $limit
      search: $search
    ) {
      items {
        id
      }
    }
  }
`;

export const GET_CLIENT = gql`
  query GetClient($workspaceId: String!, $id: ID!) {
    client(workspaceId: $workspaceId, id: $id) {
      ...ClientFragment
      # Prospect généré : origine et date de création de l'entreprise
      prospect {
        provider
        companyCreatedAt
      }
    }
  }
  ${CLIENT_FRAGMENT}
`;

// ==================== MUTATIONS ====================

export const CREATE_CLIENT = gql`
  mutation CreateClient($workspaceId: String!, $input: ClientInput!) {
    createClient(workspaceId: $workspaceId, input: $input) {
      ...ClientFragment
    }
  }
  ${CLIENT_FRAGMENT}
`;

export const UPDATE_CLIENT = gql`
  mutation UpdateClient($workspaceId: String!, $id: ID!, $input: ClientInput!) {
    updateClient(workspaceId: $workspaceId, id: $id, input: $input) {
      ...ClientFragment
    }
  }
  ${CLIENT_FRAGMENT}
`;

export const DELETE_CLIENT = gql`
  mutation DeleteClient($workspaceId: String!, $id: ID!) {
    deleteClient(workspaceId: $workspaceId, id: $id)
  }
`;

export const ADD_CLIENT_NOTE = gql`
  mutation AddClientNote(
    $workspaceId: String!
    $clientId: ID!
    $input: ClientNoteInput!
  ) {
    addClientNote(
      workspaceId: $workspaceId
      clientId: $clientId
      input: $input
    ) {
      ...ClientFragment
    }
  }
  ${CLIENT_FRAGMENT}
`;

export const UPDATE_CLIENT_NOTE = gql`
  mutation UpdateClientNote(
    $workspaceId: String!
    $clientId: ID!
    $noteId: ID!
    $content: String!
  ) {
    updateClientNote(
      workspaceId: $workspaceId
      clientId: $clientId
      noteId: $noteId
      content: $content
    ) {
      ...ClientFragment
    }
  }
  ${CLIENT_FRAGMENT}
`;

export const DELETE_CLIENT_NOTE = gql`
  mutation DeleteClientNote(
    $workspaceId: String!
    $clientId: ID!
    $noteId: ID!
  ) {
    deleteClientNote(
      workspaceId: $workspaceId
      clientId: $clientId
      noteId: $noteId
    ) {
      ...ClientFragment
    }
  }
  ${CLIENT_FRAGMENT}
`;

export const ADD_CLIENT_ACTIVITY = gql`
  mutation AddClientActivity(
    $workspaceId: String!
    $clientId: ID!
    $input: ClientActivityInput!
  ) {
    addClientActivity(
      workspaceId: $workspaceId
      clientId: $clientId
      input: $input
    ) {
      ...ClientFragment
    }
  }
  ${CLIENT_FRAGMENT}
`;

// ==================== SEARCH QUERIES ====================

export const SEARCH_COMPANIES_BY_NAME = gql`
  query SearchCompaniesByName($name: String!) {
    searchCompaniesByName(name: $name) {
      siret
      name
      address {
        street
        city
        postalCode
        country
      }
      vatNumber
    }
  }
`;

export const SEARCH_COMPANY_BY_SIRET = gql`
  query SearchCompanyBySiret($siret: String!) {
    searchCompanyBySiret(siret: $siret) {
      siret
      name
      address {
        street
        city
        postalCode
        country
      }
      vatNumber
    }
  }
`;

// ==================== HOOKS PERSONNALISÉS ====================

// Hook pour récupérer la liste des clients
export const useClients = (options = {}) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const {
    workspaceId = contextWorkspaceId,
    page = 1,
    limit = 50,
    search = "",
    // Rôle sans accès aux clients : pas de requête
    skip = false,
  } = options;

  const { data, loading, error, refetch, fetchMore } = useQuery(GET_CLIENTS, {
    variables: { workspaceId, page, limit, search },
    skip: !workspaceId || skip,
    fetchPolicy: "cache-and-network",
    nextFetchPolicy: "cache-and-network",
    errorPolicy: "all",
    notifyOnNetworkStatusChange: true,
  });

  const clients = useMemo(() => data?.clients?.items || [], [data]);
  const totalItems = data?.clients?.totalItems || 0;
  const totalPages = data?.clients?.totalPages || 0;
  const currentPage = data?.clients?.currentPage || 1;

  const loadMore = useCallback(async () => {
    if (currentPage < totalPages) {
      try {
        await fetchMore({
          variables: {
            workspaceId,
            page: currentPage + 1,
            limit,
            search,
          },
          updateQuery: (prev, { fetchMoreResult }) => {
            if (!fetchMoreResult) return prev;
            return {
              clients: {
                ...fetchMoreResult.clients,
                items: [
                  ...prev.clients.items,
                  ...fetchMoreResult.clients.items,
                ],
              },
            };
          },
        });
      } catch (err) {
        console.error("Erreur lors du chargement de plus de clients:", err);
      }
    }
  }, [fetchMore, currentPage, totalPages, workspaceId, limit, search]);

  return {
    clients,
    loading,
    error,
    totalItems,
    totalPages,
    currentPage,
    hasNextPage: currentPage < totalPages,
    refetch,
    loadMore,
  };
};

// Hook pour récupérer un client spécifique
// (skip : rôle sans accès aux clients, pas de requête)
export const useClient = (id, providedWorkspaceId, { skip = false } = {}) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;

  const { data, loading, error } = useQuery(GET_CLIENT, {
    variables: { workspaceId, id },
    skip: skip || !id || !workspaceId,
    errorPolicy: "all",
  });

  return {
    client: data?.client,
    loading,
    error,
  };
};

// Hook pour créer un client
export const useCreateClient = (providedWorkspaceId) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;

  const [createClientMutation, { loading, error }] = useMutation(
    CREATE_CLIENT,
    {
      update: (cache, { data }) => {
        // En cas d'erreur GraphQL, data peut être null → ne pas planter ici
        // (sinon l'erreur réelle du backend est masquée par un TypeError)
        const newClient = data?.createClient;
        if (!newClient) return;
        // Même invalidation que useDeleteClient (src/hooks/useClients.js) :
        // insérer le client à la main en tête du cache page 1 le faisait
        // apparaître hors ordre alphabétique sur la page Clients, puis
        // « disparaître » (vers sa vraie page) au premier rechargement.
        // Évincer le champ force toutes les variantes de GetClients (page,
        // taille, recherche, sélecteurs des éditeurs) à être refaites côté
        // serveur : les requêtes actives repartent aussitôt, les autres au
        // prochain montage.
        cache.evict({ id: "ROOT_QUERY", fieldName: "clients" });
        cache.gc();
      },
      errorPolicy: "all",
    },
  );

  const createClient = useCallback(
    async (input) => {
      try {
        const { data, errors } = await createClientMutation({
          variables: { workspaceId, input },
        });

        // Avec errorPolicy "all", les erreurs GraphQL ne lèvent pas
        // d'exception : sans ce garde-fou, on affichait « Client créé avec
        // succès » et on renvoyait undefined alors que la création avait
        // échoué (ex: email déjà utilisé côté serveur).
        const createdClient = data?.createClient;
        if (!createdClient) {
          const gqlError = errors?.[0];
          const err = new Error(
            gqlError?.message || "Erreur lors de la création du client",
          );
          if (gqlError?.extensions) {
            err.extensions = gqlError.extensions;
          }
          throw err;
        }

        toast.success("Client créé avec succès");
        return createdClient;
      } catch (err) {
        console.error("Erreur lors de la création du client:", err);
        // L'affichage de l'erreur est géré par l'appelant (formulaire)
        throw err;
      }
    },
    [createClientMutation, workspaceId],
  );

  return {
    createClient,
    loading,
    error,
  };
};

// Hook pour rechercher des entreprises par nom via GraphQL
export const useSearchCompaniesByName = () => {
  const [searchCompanies, { loading, error }] = useLazyQuery(
    SEARCH_COMPANIES_BY_NAME,
    {
      errorPolicy: "all",
      onError: (error) => {
        console.error("Erreur lors de la recherche d'entreprises:", error);
        toast.error("Erreur lors de la recherche d'entreprises");
      },
    },
  );

  const search = useCallback(
    async (name) => {
      // Le serveur exige au moins 3 caractères : inutile d'appeler en dessous
      if (!name || name.trim().length < 3) return [];

      try {
        const result = await searchCompanies({ variables: { name } });
        return result.data?.searchCompaniesByName || [];
      } catch (error) {
        console.error("Erreur lors de la recherche:", error);
        return [];
      }
    },
    [searchCompanies],
  );

  return { search, loading, error };
};

// Normalise un SIRET/SIREN saisi (« 123 456 789 00012 » → « 12345678900012 »)
export const normalizeCompanyIdentifier = (value) =>
  typeof value === "string" ? value.replace(/[\s.\-_\u00a0\u202f]/g, "") : "";

// SIRET (14 chiffres) ou SIREN (9 chiffres) après normalisation
export const isValidCompanyIdentifier = (value) =>
  /^(\d{9}|\d{14})$/.test(normalizeCompanyIdentifier(value));

// Hook pour rechercher une entreprise par SIRET (ou SIREN)
export const useSearchCompanyBySiret = () => {
  const [searchCompany, { loading, error }] = useLazyQuery(
    SEARCH_COMPANY_BY_SIRET,
    {
      errorPolicy: "all",
    },
  );

  const search = useCallback(
    async (rawSiret) => {
      // Validation côté client : une saisie partielle ou invalide ne doit pas
      // déclencher d'appel serveur (et donc pas d'erreur plateforme).
      const siret = normalizeCompanyIdentifier(rawSiret);
      if (!isValidCompanyIdentifier(siret)) return null;

      try {
        const result = await searchCompany({ variables: { siret } });
        return result.data?.searchCompanyBySiret || null;
      } catch (error) {
        console.error("Erreur lors de la recherche:", error);
        throw new Error(
          "Impossible de récupérer les détails de l'entreprise. Veuillez réessayer.",
        );
      }
    },
    [searchCompany],
  );

  return { search, loading, error };
};

// Hook pour mettre à jour un client
export const useUpdateClient = (providedWorkspaceId, options = {}) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;
  const { showToast = true } = options;

  const [updateClientMutation, { loading }] = useMutation(UPDATE_CLIENT, {
    update: (cache, { data }) => {
      // En cas d'erreur GraphQL, data peut être null → ne pas planter ici
      const updatedClient = data?.updateClient;
      if (!updatedClient) return;
      // Mettre à jour le client dans le cache GET_CLIENT
      cache.writeQuery({
        query: GET_CLIENT,
        variables: { workspaceId, id: updatedClient.id },
        data: { client: updatedClient },
      });

      // Mettre à jour le client dans la liste GET_CLIENTS
      try {
        const existingClients = cache.readQuery({
          query: GET_CLIENTS,
          variables: { workspaceId, page: 1, limit: 10, search: "" },
        });

        if (existingClients) {
          const updatedItems = existingClients.clients.items.map((client) =>
            client.id === updatedClient.id ? updatedClient : client,
          );

          cache.writeQuery({
            query: GET_CLIENTS,
            variables: { workspaceId, page: 1, limit: 10, search: "" },
            data: {
              clients: {
                ...existingClients.clients,
                items: updatedItems,
              },
            },
          });
        }
      } catch {
        // GET_CLIENTS not in cache, skipping update
      }
    },
    onCompleted: () => {
      if (showToast) {
        toast.success("Client mis à jour avec succès");
      }
    },
    onError: (error) => {
      console.error("Erreur lors de la mise à jour du client:", error);
      if (showToast) {
        toast.error(error.message || "Erreur lors de la mise à jour du client");
      }
    },
  });

  const updateClient = async (id, input) => {
    try {
      const result = await updateClientMutation({
        variables: { workspaceId, id, input },
      });
      return result.data.updateClient;
    } catch (error) {
      throw error;
    }
  };

  return { updateClient, loading };
};

// Hook pour supprimer un client
export const useDeleteClient = (providedWorkspaceId) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;

  const [deleteClientMutation, { loading }] = useMutation(DELETE_CLIENT, {
    update: (cache, _result, { variables: { id } }) => {
      // Supprimer le client du cache GET_CLIENT
      cache.evict({
        id: cache.identify({ __typename: "Client", id }),
      });

      // Supprimer le client de la liste GET_CLIENTS
      try {
        const existingClients = cache.readQuery({
          query: GET_CLIENTS,
          variables: { workspaceId, page: 1, limit: 10, search: "" },
        });

        if (existingClients) {
          const filteredItems = existingClients.clients.items.filter(
            (client) => client.id !== id,
          );

          cache.writeQuery({
            query: GET_CLIENTS,
            variables: { workspaceId, page: 1, limit: 10, search: "" },
            data: {
              clients: {
                ...existingClients.clients,
                items: filteredItems,
                totalItems: existingClients.clients.totalItems - 1,
              },
            },
          });
        }
      } catch {
        // GET_CLIENTS not in cache, skipping update
      }

      // Nettoyer le cache
      cache.gc();
    },
    onCompleted: () => {
      toast.success("Client supprimé avec succès");
    },
    onError: (error) => {
      console.error("Erreur lors de la suppression du client:", error);
      const code = error?.graphQLErrors?.[0]?.extensions?.code;
      const details = error?.graphQLErrors?.[0]?.extensions?.details;
      if (code === "RESOURCE_IN_USE") {
        toast.error("Impossible de supprimer le client", {
          description: details?.usedIn
            ? `Il est utilisé dans des ${details.usedIn} existants. Supprimez-les d'abord ou modifiez le client qui leur est associé.`
            : error.message,
        });
        return;
      }
      toast.error(error.message || "Erreur lors de la suppression du client");
    },
  });

  const deleteClient = async (id) => {
    try {
      await deleteClientMutation({
        variables: { workspaceId, id },
      });
      return true;
    } catch (error) {
      throw error;
    }
  };

  return { deleteClient, loading };
};

// Hook pour ajouter une note à un client
export const useAddClientNote = (providedWorkspaceId) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;

  const [addNoteMutation, { loading }] = useMutation(ADD_CLIENT_NOTE, {
    onCompleted: () => {
      toast.success("Note ajoutée avec succès");
    },
    onError: (error) => {
      console.error("Erreur lors de l'ajout de la note:", error);
      toast.error(error.message || "Erreur lors de l'ajout de la note");
    },
  });

  const addNote = async (clientId, content) => {
    try {
      const result = await addNoteMutation({
        variables: { workspaceId, clientId, input: { content } },
      });
      return result.data.addClientNote;
    } catch (error) {
      throw error;
    }
  };

  return { addNote, loading };
};

// Hook pour mettre à jour une note client
export const useUpdateClientNote = (providedWorkspaceId) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;

  const [updateNoteMutation, { loading }] = useMutation(UPDATE_CLIENT_NOTE, {
    onCompleted: () => {
      toast.success("Note modifiée avec succès");
    },
    onError: (error) => {
      console.error("Erreur lors de la modification de la note:", error);
      toast.error(error.message || "Erreur lors de la modification de la note");
    },
  });

  const updateNote = async (clientId, noteId, content) => {
    try {
      const result = await updateNoteMutation({
        variables: { workspaceId, clientId, noteId, content },
      });
      return result.data.updateClientNote;
    } catch (error) {
      throw error;
    }
  };

  return { updateNote, loading };
};

// Hook pour supprimer une note client
export const useDeleteClientNote = (providedWorkspaceId) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;

  const [deleteNoteMutation, { loading }] = useMutation(DELETE_CLIENT_NOTE, {
    onCompleted: () => {
      toast.success("Note supprimée avec succès");
    },
    onError: (error) => {
      console.error("Erreur lors de la suppression de la note:", error);
      toast.error(error.message || "Erreur lors de la suppression de la note");
    },
  });

  const deleteNote = async (clientId, noteId) => {
    try {
      const result = await deleteNoteMutation({
        variables: { workspaceId, clientId, noteId },
      });
      return result.data.deleteClientNote;
    } catch (error) {
      throw error;
    }
  };

  return { deleteNote, loading };
};

// Hook pour ajouter une activité à un client
export const useAddClientActivity = (providedWorkspaceId) => {
  const { workspaceId: contextWorkspaceId } = useWorkspace();
  const workspaceId = providedWorkspaceId || contextWorkspaceId;

  const [addActivityMutation, { loading }] = useMutation(ADD_CLIENT_ACTIVITY, {
    onError: (error) => {
      console.error("Erreur lors de l'ajout de l'activité:", error);
    },
  });

  const addActivity = async (clientId, input) => {
    try {
      const result = await addActivityMutation({
        variables: { workspaceId, clientId, input },
      });
      return result.data.addClientActivity;
    } catch (error) {
      throw error;
    }
  };

  return { addActivity, loading };
};

// ==================== CONSTANTES ====================

export const CLIENT_TYPE_LABELS = {
  INDIVIDUAL: "Particulier",
  COMPANY: "Entreprise",
};

export const CLIENT_TYPES = [
  { value: "INDIVIDUAL", label: "Particulier" },
  { value: "COMPANY", label: "Entreprise" },
];
