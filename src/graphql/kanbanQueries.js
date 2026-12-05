import { gql } from "@apollo/client";

// GraphQL Queries
export const GET_TASK_TIMER = gql`
  query GetTaskTimer($id: ID!, $workspaceId: ID) {
    task(id: $id, workspaceId: $workspaceId) {
      id
      timeTracking {
        totalSeconds
        isRunning
        currentStartTime
        hourlyRate
        roundingOption
        entries {
          id
          startTime
          endTime
          duration
          isManual
        }
      }
    }
  }
`;

export const GET_BOARDS = gql`
  query GetBoards($workspaceId: ID) {
    boards(workspaceId: $workspaceId) {
      id
      title
      description
      clientId
      userId
      boardMembers
      client {
        id
        name
        firstName
        lastName
        type
      }
      columns {
        id
        title
        color
        order
      }
      totalBillableAmount
      members {
        id
        userId
        name
        email
        image
      }
      taskCount
      totalTimeSpent
      templateName
      category
      emoji
      color
      status
      isFavorite
      createdAt
      updatedAt
    }
  }
`;

// Liste des tableaux pour la sidebar : seulement ce qu'elle affiche. GET_BOARDS
// déclenche par tableau les résolveurs de colonnes, client, membres et
// compteurs (4 à 5 requêtes Mongo chacun) à chaque chargement complet. Même
// champ racine boards(workspaceId) que GET_BOARDS : Apollo partage la liste en
// cache, les écritures de la page Kanban (création, suppression, temps réel)
// mettent donc aussi la sidebar à jour.
export const GET_BOARDS_NAV = gql`
  query GetBoardsNav($workspaceId: ID) {
    boards(workspaceId: $workspaceId) {
      id
      title
      isFavorite
      createdAt
    }
  }
`;

export const TOGGLE_BOARD_FAVORITE = gql`
  mutation ToggleBoardFavorite($boardId: ID!, $workspaceId: ID) {
    toggleBoardFavorite(boardId: $boardId, workspaceId: $workspaceId) {
      id
      isFavorite
    }
  }
`;

export const GET_BOARD = gql`
  query GetBoard($id: ID!, $workspaceId: ID) {
    board(id: $id, workspaceId: $workspaceId) {
      id
      title
      description
      clientId
      userId
      client {
        id
        name
        firstName
        lastName
        type
      }
      priority
      dueDate
      boardMembers
      emoji
      color
      isFavorite
      members {
        id
        userId
        name
        email
        image
      }
      columns {
        id
        title
        color
        order
      }
      tasks {
        id
        title
        description
        status
        priority
        startDate
        dueDate
        boardId
        columnId
        position
        userId
        claudeWorkingSince
        claudeCodingSince
        createdAt
        updatedAt
        tags {
          name
          className
          bg
          text
          border
        }
        checklist {
          id
          text
          completed
        }
        assignedMembers
        linkedTasks {
          id
          title
          boardId
          boardTitle
          columnId
          columnTitle
          columnColor
          status
          priority
          dueDate
        }
        timeTracking {
          totalSeconds
          isRunning
          currentStartTime
          startedBy {
            userId
            userName
            userImage
          }
          hourlyRate
          roundingOption
        }
        images {
          id
          key
          url
          fileName
          fileSize
          contentType
          uploadedBy
          uploadedAt
        }
      }
    }
  }
`;

// Query complète pour charger les détails d'une tâche (comments, activity, timeTracking.entries)
// Utilisée quand on ouvre le modal de détail d'une tâche
export const GET_TASK_DETAILS = gql`
  query GetTaskDetails($id: ID!, $workspaceId: ID) {
    task(id: $id, workspaceId: $workspaceId) {
      id
      updatedAt
      claudeWorkingSince
      claudeCodingSince
      comments {
        id
        userId
        userName
        userImage
        content
        images {
          id
          key
          url
          fileName
          fileSize
          contentType
          uploadedBy
          uploadedAt
        }
        createdAt
        updatedAt
      }
      activity {
        id
        userId
        userName
        userImage
        type
        field
        oldValue
        newValue
        description
        createdAt
      }
      timeTracking {
        totalSeconds
        isRunning
        currentStartTime
        startedBy {
          userId
          userName
          userImage
        }
        entries {
          id
          startTime
          endTime
          duration
          isManual
        }
        hourlyRate
        roundingOption
      }
    }
  }
`;

export const GET_ORGANIZATION_MEMBERS = gql`
  query GetOrganizationMembers($workspaceId: ID!) {
    organizationMembers(workspaceId: $workspaceId) {
      id
      name
      email
      image
      role
    }
  }
`;

export const GET_ORGANIZATION_MEMBERS_PRESENCE = gql`
  query GetOrganizationMembersPresence($workspaceId: ID!) {
    organizationMembersPresence(workspaceId: $workspaceId) {
      userId
      isOnline
      lastSeenAt
    }
  }
`;

export const GET_TASKS = gql`
  query GetTasks($boardId: ID!, $columnId: ID, $workspaceId: ID) {
    tasks(boardId: $boardId, columnId: $columnId, workspaceId: $workspaceId) {
      id
      title
      description
      status
      priority
      startDate
      dueDate
      position
      tags {
        name
        className
        bg
        text
        border
      }
    }
  }
`;

// GraphQL Mutations
export const CREATE_BOARD = gql`
  mutation CreateBoard($input: CreateBoardInput!, $workspaceId: ID) {
    createBoard(input: $input, workspaceId: $workspaceId) {
      id
      title
      description
      clientId
      userId
      boardMembers
      client {
        id
        name
        firstName
        lastName
        type
      }
      columns {
        id
        title
        color
        order
      }
      members {
        id
        userId
        name
        email
        image
      }
      taskCount
      totalTimeSpent
      templateName
      totalBillableAmount
      category
      emoji
      color
      status
      isFavorite
      createdAt
      updatedAt
    }
  }
`;

export const UPDATE_BOARD = gql`
  mutation UpdateBoard($input: UpdateBoardInput!, $workspaceId: ID) {
    updateBoard(input: $input, workspaceId: $workspaceId) {
      id
      title
      description
      clientId
      client {
        id
        name
        firstName
        lastName
        type
      }
      columns {
        id
        title
        color
        order
      }
      priority
      dueDate
      boardMembers
      members {
        id
        userId
        name
        email
        image
      }
      totalBillableAmount
      category
      color
      emoji
      status
      createdAt
      updatedAt
    }
  }
`;

export const DELETE_BOARD = gql`
  mutation DeleteBoard($id: ID!, $workspaceId: ID) {
    deleteBoard(id: $id, workspaceId: $workspaceId)
  }
`;

export const CREATE_COLUMN = gql`
  mutation CreateColumn($input: CreateColumnInput!, $workspaceId: ID) {
    createColumn(input: $input, workspaceId: $workspaceId) {
      id
      title
      color
      order
      boardId
    }
  }
`;

export const UPDATE_COLUMN = gql`
  mutation UpdateColumn($input: UpdateColumnInput!, $workspaceId: ID) {
    updateColumn(input: $input, workspaceId: $workspaceId) {
      id
      title
      color
      order
    }
  }
`;

export const DELETE_COLUMN = gql`
  mutation DeleteColumn($id: ID!, $workspaceId: ID) {
    deleteColumn(id: $id, workspaceId: $workspaceId)
  }
`;

export const REORDER_COLUMNS = gql`
  mutation ReorderColumns($columns: [ID!]!, $workspaceId: ID) {
    reorderColumns(columns: $columns, workspaceId: $workspaceId)
  }
`;

// Champs renvoyés par une création de tâche : ceux de GET_BOARD (la tâche
// est ajoutée au cache du tableau) plus les détails de la modale. Partagés
// avec scheduleSocialPost, qui crée aussi une carte : une sélection
// différente ferait perdre des champs à l'écriture dans le cache.
export const CREATED_TASK_FRAGMENT = gql`
  fragment CreatedTaskFields on Task {
    id
    title
    description
    status
    priority
    startDate
    dueDate
    boardId
    columnId
    position
    userId
    # Demandés par GET_BOARD : la tâche créée y est ajoutée dans le cache
    claudeWorkingSince
    claudeCodingSince
    createdAt
    updatedAt
    tags {
      name
      className
      bg
      text
      border
    }
    checklist {
      id
      text
      completed
    }
    assignedMembers
    linkedTasks {
      id
      title
      boardId
      boardTitle
      columnId
      columnTitle
      columnColor
      status
      priority
      dueDate
    }
    timeTracking {
      totalSeconds
      isRunning
      currentStartTime
      startedBy {
        userId
        userName
        userImage
      }
      entries {
        id
        startTime
        endTime
        duration
        isManual
      }
      hourlyRate
      roundingOption
    }
    images {
      id
      key
      url
      fileName
      fileSize
      contentType
      uploadedBy
      uploadedAt
    }
    comments {
      id
      userId
      userName
      userImage
      content
      images {
        id
        key
        url
        fileName
        fileSize
        contentType
        uploadedBy
        uploadedAt
      }
      createdAt
      updatedAt
    }
    activity {
      id
      userId
      userName
      userImage
      type
      field
      oldValue
      newValue
      description
      createdAt
    }
  }
`;

export const CREATE_TASK = gql`
  mutation CreateTask($input: CreateTaskInput!, $workspaceId: ID) {
    createTask(input: $input, workspaceId: $workspaceId) {
      ...CreatedTaskFields
    }
  }
  ${CREATED_TASK_FRAGMENT}
`;

export const UPDATE_TASK = gql`
  mutation UpdateTask($input: UpdateTaskInput!, $workspaceId: ID) {
    updateTask(input: $input, workspaceId: $workspaceId) {
      id
      title
      description
      status
      priority
      startDate
      dueDate
      boardId
      columnId
      position
      userId
      createdAt
      updatedAt
      tags {
        name
        className
        bg
        text
        border
      }
      checklist {
        id
        text
        completed
      }
      assignedMembers
      linkedTasks {
        id
        title
        boardId
        boardTitle
        columnId
        columnTitle
        columnColor
        status
        priority
        dueDate
      }
      timeTracking {
        totalSeconds
        isRunning
        currentStartTime
        startedBy {
          userId
          userName
          userImage
        }
        entries {
          id
          startTime
          endTime
          duration
          isManual
        }
        hourlyRate
        roundingOption
      }
      images {
        id
        key
        url
        fileName
        fileSize
        contentType
        uploadedBy
        uploadedAt
      }
      comments {
        id
        userId
        userName
        userImage
        content
        images {
          id
          key
          url
          fileName
          fileSize
          contentType
          uploadedBy
          uploadedAt
        }
        createdAt
        updatedAt
      }
      activity {
        id
        userId
        userName
        userImage
        type
        field
        oldValue
        newValue
        description
        createdAt
      }
    }
  }
`;

export const DELETE_TASK = gql`
  mutation DeleteTask($id: ID!, $workspaceId: ID) {
    deleteTask(id: $id, workspaceId: $workspaceId)
  }
`;

export const MOVE_TASK = gql`
  mutation MoveTask(
    $id: ID!
    $columnId: String!
    $position: Int!
    $workspaceId: ID
  ) {
    moveTask(
      id: $id
      columnId: $columnId
      position: $position
      workspaceId: $workspaceId
    ) {
      id
      columnId
      position
      updatedAt
    }
  }
`;

// ── Membres, tags et checklist : un élément à la fois ──────────────────────
// Mutations atomiques côté API : deux personnes qui modifient la même tâche
// ne s'écrasent plus (updateTask remplace le tableau complet). Chacune ne
// relit que le champ modifié : l'entité Task du cache se met à jour (cartes,
// liste, Gantt), la subscription prévient les autres membres.
export const ASSIGN_TASK_MEMBER = gql`
  mutation AssignTaskMember(
    $taskId: ID!
    $memberId: String!
    $workspaceId: ID
  ) {
    assignTaskMember(
      taskId: $taskId
      memberId: $memberId
      workspaceId: $workspaceId
    ) {
      id
      assignedMembers
      updatedAt
    }
  }
`;

export const UNASSIGN_TASK_MEMBER = gql`
  mutation UnassignTaskMember(
    $taskId: ID!
    $memberId: String!
    $workspaceId: ID
  ) {
    unassignTaskMember(
      taskId: $taskId
      memberId: $memberId
      workspaceId: $workspaceId
    ) {
      id
      assignedMembers
      updatedAt
    }
  }
`;

export const ADD_TASK_TAG = gql`
  mutation AddTaskTag($taskId: ID!, $tag: TagInput!, $workspaceId: ID) {
    addTaskTag(taskId: $taskId, tag: $tag, workspaceId: $workspaceId) {
      id
      tags {
        name
        className
        bg
        text
        border
      }
      updatedAt
    }
  }
`;

export const REMOVE_TASK_TAG = gql`
  mutation RemoveTaskTag($taskId: ID!, $tagName: String!, $workspaceId: ID) {
    removeTaskTag(
      taskId: $taskId
      tagName: $tagName
      workspaceId: $workspaceId
    ) {
      id
      tags {
        name
        className
        bg
        text
        border
      }
      updatedAt
    }
  }
`;

export const ADD_CHECKLIST_ITEM = gql`
  mutation AddChecklistItem(
    $taskId: ID!
    $text: String!
    $completed: Boolean
    $itemId: ID
    $workspaceId: ID
  ) {
    addChecklistItem(
      taskId: $taskId
      text: $text
      completed: $completed
      itemId: $itemId
      workspaceId: $workspaceId
    ) {
      id
      checklist {
        id
        text
        completed
      }
      updatedAt
    }
  }
`;

export const UPDATE_CHECKLIST_ITEM = gql`
  mutation UpdateChecklistItem(
    $taskId: ID!
    $itemId: ID!
    $text: String
    $completed: Boolean
    $workspaceId: ID
  ) {
    updateChecklistItem(
      taskId: $taskId
      itemId: $itemId
      text: $text
      completed: $completed
      workspaceId: $workspaceId
    ) {
      id
      checklist {
        id
        text
        completed
      }
      updatedAt
    }
  }
`;

export const REMOVE_CHECKLIST_ITEM = gql`
  mutation RemoveChecklistItem($taskId: ID!, $itemId: ID!, $workspaceId: ID) {
    removeChecklistItem(
      taskId: $taskId
      itemId: $itemId
      workspaceId: $workspaceId
    ) {
      id
      checklist {
        id
        text
        completed
      }
      updatedAt
    }
  }
`;

// Fragment léger pour les cartes kanban et les subscriptions (sans comments/activity/entries)
// Tâches liées (informatif, lien symétrique posé côté serveur)
export const LINKED_TASK_INFO_FRAGMENT = gql`
  fragment LinkedTaskInfoFields on LinkedTaskInfo {
    id
    title
    boardId
    boardTitle
    columnId
    columnTitle
    columnColor
    status
    priority
    dueDate
  }
`;

export const SEARCH_TASKS = gql`
  query SearchTasks(
    $search: String
    $boardId: ID
    $columnId: ID
    $excludeTaskId: ID
    $limit: Int
    $workspaceId: ID
  ) {
    searchTasks(
      search: $search
      boardId: $boardId
      columnId: $columnId
      excludeTaskId: $excludeTaskId
      limit: $limit
      workspaceId: $workspaceId
    ) {
      ...LinkedTaskInfoFields
    }
  }
  ${LINKED_TASK_INFO_FRAGMENT}
`;

// Tableaux + colonnes du workspace, version légère pour le sélecteur de
// tâches liées par étape (tableau → colonne → tâche)
export const GET_BOARDS_FOR_LINKING = gql`
  query GetBoardsForLinking($workspaceId: ID) {
    boards(workspaceId: $workspaceId) {
      id
      title
      emoji
      columns {
        id
        title
        color
        order
        taskCount
      }
    }
  }
`;

export const LINK_TASK = gql`
  mutation LinkTask($taskId: ID!, $linkedTaskId: ID!, $workspaceId: ID) {
    linkTask(
      taskId: $taskId
      linkedTaskId: $linkedTaskId
      workspaceId: $workspaceId
    ) {
      id
      updatedAt
      linkedTasks {
        ...LinkedTaskInfoFields
      }
    }
  }
  ${LINKED_TASK_INFO_FRAGMENT}
`;

export const UNLINK_TASK = gql`
  mutation UnlinkTask($taskId: ID!, $linkedTaskId: ID!, $workspaceId: ID) {
    unlinkTask(
      taskId: $taskId
      linkedTaskId: $linkedTaskId
      workspaceId: $workspaceId
    ) {
      id
      updatedAt
      linkedTasks {
        ...LinkedTaskInfoFields
      }
    }
  }
  ${LINKED_TASK_INFO_FRAGMENT}
`;

export const TASK_LIGHT_FRAGMENT = gql`
  fragment TaskLightFields on Task {
    id
    title
    description
    status
    priority
    startDate
    dueDate
    boardId
    columnId
    position
    userId
    claudeWorkingSince
    claudeCodingSince
    createdAt
    updatedAt
    tags {
      name
      className
      bg
      text
      border
    }
    checklist {
      id
      text
      completed
    }
    assignedMembers
    linkedTasks {
      id
      title
      boardId
      boardTitle
      columnId
      columnTitle
      columnColor
      status
      priority
      dueDate
    }
    timeTracking {
      totalSeconds
      isRunning
      currentStartTime
      startedBy {
        userId
        userName
        userImage
      }
      hourlyRate
      roundingOption
    }
    images {
      id
      key
      url
      fileName
      fileSize
      contentType
      uploadedBy
      uploadedAt
    }
  }
`;

// Fragment complet pour les mutations qui ont besoin de tout (comments, activity, entries)
export const TASK_FRAGMENT = gql`
  fragment TaskFields on Task {
    ...TaskLightFields
    timeTracking {
      totalSeconds
      isRunning
      currentStartTime
      startedBy {
        userId
        userName
        userImage
      }
      entries {
        id
        startTime
        endTime
        duration
        isManual
      }
      hourlyRate
      roundingOption
    }
    comments {
      id
      userId
      userName
      userImage
      content
      mentions
      images {
        id
        key
        url
        fileName
        fileSize
        contentType
        uploadedBy
        uploadedAt
      }
      createdAt
      updatedAt
    }
    activity {
      id
      userId
      userName
      userImage
      type
      field
      oldValue
      newValue
      description
      createdAt
    }
  }
  ${TASK_LIGHT_FRAGMENT}
`;

export const ADD_COMMENT = gql`
  mutation AddComment($taskId: ID!, $input: CommentInput!, $workspaceId: ID) {
    addComment(taskId: $taskId, input: $input, workspaceId: $workspaceId) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

export const UPDATE_COMMENT = gql`
  mutation UpdateComment(
    $taskId: ID!
    $commentId: ID!
    $content: String!
    $mentionedUserIds: [ID!]
    $workspaceId: ID
  ) {
    updateComment(
      taskId: $taskId
      commentId: $commentId
      content: $content
      mentionedUserIds: $mentionedUserIds
      workspaceId: $workspaceId
    ) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

export const DELETE_COMMENT = gql`
  mutation DeleteComment($taskId: ID!, $commentId: ID!, $workspaceId: ID) {
    deleteComment(
      taskId: $taskId
      commentId: $commentId
      workspaceId: $workspaceId
    ) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

export const COLUMN_FRAGMENT = gql`
  fragment ColumnFields on Column {
    id
    title
    color
    order
    boardId
  }
`;

export const BOARD_FRAGMENT = gql`
  fragment BoardFields on Board {
    id
    title
    description
    clientId
    userId
    boardMembers
    client {
      id
      name
      firstName
      lastName
      type
    }
    totalBillableAmount
    members {
      id
      userId
      name
      email
      image
    }
    taskCount
    totalTimeSpent
    templateName
    category
    emoji
    color
    status
    isFavorite
    createdAt
    updatedAt
  }
`;

// Subscriptions GraphQL pour le temps réel
export const BOARD_UPDATED_SUBSCRIPTION = gql`
  subscription BoardUpdated($workspaceId: ID!) {
    boardUpdated(workspaceId: $workspaceId) {
      type
      board {
        ...BoardFields
      }
      boardId
      workspaceId
    }
  }
  ${BOARD_FRAGMENT}
`;

export const TASK_UPDATED_SUBSCRIPTION = gql`
  subscription TaskUpdated($boardId: ID!, $workspaceId: ID!) {
    taskUpdated(boardId: $boardId, workspaceId: $workspaceId) {
      type
      task {
        ...TaskLightFields
      }
      taskId
      boardId
      workspaceId
      visitor {
        id
        email
        firstName
        lastName
        name
        image
      }
    }
  }
  ${TASK_LIGHT_FRAGMENT}
`;

export const COLUMN_UPDATED_SUBSCRIPTION = gql`
  subscription ColumnUpdated($boardId: ID!, $workspaceId: ID!) {
    columnUpdated(boardId: $boardId, workspaceId: $workspaceId) {
      type
      column {
        ...ColumnFields
      }
      columns
      columnId
      boardId
      workspaceId
    }
  }
  ${COLUMN_FRAGMENT}
`;

// ── Présence sur les tâches (qui a une tâche ouverte) ─────────────────────
export const TASK_PRESENCE_FIELDS = gql`
  fragment TaskPresenceViewerFields on TaskPresenceViewer {
    userId
    taskId
    name
    image
    since
  }
`;

export const GET_TASK_PRESENCE = gql`
  query GetTaskPresence($boardId: ID!, $workspaceId: ID) {
    taskPresence(boardId: $boardId, workspaceId: $workspaceId) {
      ...TaskPresenceViewerFields
    }
  }
  ${TASK_PRESENCE_FIELDS}
`;

export const SET_TASK_PRESENCE = gql`
  mutation SetTaskPresence(
    $boardId: ID!
    $taskId: ID
    $clientId: String
    $workspaceId: ID
  ) {
    setTaskPresence(
      boardId: $boardId
      taskId: $taskId
      clientId: $clientId
      workspaceId: $workspaceId
    )
  }
`;

export const TASK_PRESENCE_SUBSCRIPTION = gql`
  subscription TaskPresence(
    $boardId: ID!
    $workspaceId: ID!
    $clientId: String
  ) {
    taskPresence(
      boardId: $boardId
      workspaceId: $workspaceId
      clientId: $clientId
    ) {
      boardId
      workspaceId
      viewers {
        ...TaskPresenceViewerFields
      }
    }
  }
  ${TASK_PRESENCE_FIELDS}
`;

// Mutations pour le timer
export const START_TIMER = gql`
  mutation StartTimer($taskId: ID!, $workspaceId: ID) {
    startTimer(taskId: $taskId, workspaceId: $workspaceId) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

export const STOP_TIMER = gql`
  mutation StopTimer($taskId: ID!, $workspaceId: ID) {
    stopTimer(taskId: $taskId, workspaceId: $workspaceId) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

export const RESET_TIMER = gql`
  mutation ResetTimer($taskId: ID!, $workspaceId: ID) {
    resetTimer(taskId: $taskId, workspaceId: $workspaceId) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

export const UPDATE_TIMER_SETTINGS = gql`
  mutation UpdateTimerSettings(
    $taskId: ID!
    $hourlyRate: Float
    $roundingOption: String
    $workspaceId: ID
  ) {
    updateTimerSettings(
      taskId: $taskId
      hourlyRate: $hourlyRate
      roundingOption: $roundingOption
      workspaceId: $workspaceId
    ) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

export const ADD_MANUAL_TIME = gql`
  mutation AddManualTime(
    $taskId: ID!
    $seconds: Int!
    $description: String
    $workspaceId: ID
  ) {
    addManualTime(
      taskId: $taskId
      seconds: $seconds
      description: $description
      workspaceId: $workspaceId
    ) {
      ...TaskFields
    }
  }
  ${TASK_FRAGMENT}
`;

// Query pour récupérer les tâches avec timer actif
export const GET_ACTIVE_TIMERS = gql`
  query GetActiveTimers($workspaceId: ID) {
    activeTimers(workspaceId: $workspaceId) {
      id
      title
      boardId
      columnId
      assignedMembers
      assignedMembersInfo {
        id
        userId
        name
        email
        image
      }
      timeTracking {
        totalSeconds
        isRunning
        currentStartTime
        startedBy {
          userId
          userName
          userImage
        }
        hourlyRate
        roundingOption
      }
    }
  }
`;

// ============================================
// PARTAGE PUBLIC DU KANBAN
// ============================================

// Query pour récupérer les liens de partage d'un tableau
export const GET_PUBLIC_SHARES = gql`
  query GetPublicShares($boardId: ID!, $workspaceId: ID) {
    getPublicShares(boardId: $boardId, workspaceId: $workspaceId) {
      id
      token
      boardId
      name
      permissions {
        canViewTasks
        canComment
        canViewComments
        canViewAssignees
        canViewDueDates
        canViewAttachments
      }
      isActive
      expiresAt
      hasPassword
      visitors {
        id
        email
        firstName
        lastName
        name
        image
        firstVisitAt
        lastVisitAt
        visitCount
      }
      bannedEmails {
        email
        bannedAt
        reason
      }
      accessRequests {
        id
        email
        name
        message
        requestedAt
        status
      }
      stats {
        totalViews
        uniqueVisitors
        totalComments
      }
      shareUrl
      createdAt
      updatedAt
    }
  }
`;

// Query pour accéder au tableau public (visiteurs externes). Identité :
// session visiteur (sessionToken, remise par authenticateInvitedUser une
// fois l'adresse prouvée par code) ou membre connecté de l'espace
export const GET_PUBLIC_BOARD = gql`
  query GetPublicBoard(
    $token: String!
    $sessionToken: String
    $password: String
    $accessToken: String
  ) {
    getPublicBoard(
      token: $token
      sessionToken: $sessionToken
      password: $password
      accessToken: $accessToken
    ) {
      success
      message
      requiresPassword
      requiresVisitorSession
      accessToken
      board {
        id
        title
        description
        columns {
          id
          title
          color
          order
        }
        tasks {
          id
          title
          description
          status
          priority
          tags {
            name
            className
            bg
            text
            border
          }
          startDate
          dueDate
          columnId
          position
          claudeWorkingSince
          claudeCodingSince
          socialPost {
            status
            scheduledFor
            hasVideo
            targets {
              platform
              status
              deliveredAs
              format
              storyCount
            }
          }
          checklist {
            id
            text
            completed
          }
          assignedMembers {
            id
            name
            image
          }
          images {
            id
            key
            url
            fileName
            contentType
          }
          comments {
            id
            userName
            userEmail
            userImage
            content
            isExternal
            images {
              id
              key
              url
              fileName
              contentType
            }
            createdAt
          }
          timeTracking {
            totalSeconds
            isRunning
            currentStartTime
            hourlyRate
            startedBy {
              userId
              userName
              userImage
            }
          }
          userId
          createdByName
          createdAt
          updatedAt
        }
        members {
          id
          name
          image
        }
      }
      share {
        id
        permissions {
          canViewTasks
          canComment
          canViewComments
          canViewAssignees
          canViewDueDates
          canViewAttachments
        }
        # Fiche du visiteur courant uniquement
        visitors {
          id
          email
          firstName
          lastName
          name
          image
        }
      }
      visitorEmail
      isBanned
    }
  }
`;

// Mutation pour demander l'accès (visiteurs bannis)
export const REQUEST_ACCESS = gql`
  mutation RequestAccess(
    $token: String!
    $sessionToken: String
    $name: String
    $message: String
    $password: String
    $accessToken: String
  ) {
    requestAccess(
      token: $token
      sessionToken: $sessionToken
      name: $name
      message: $message
      password: $password
      accessToken: $accessToken
    ) {
      success
      message
      alreadyRequested
      requiresPassword
      requiresVisitorSession
    }
  }
`;

// Subscription pour être notifié quand un accès est approuvé (temps réel)
export const ACCESS_APPROVED_SUBSCRIPTION = gql`
  subscription AccessApproved($token: String!, $email: String!) {
    accessApproved(token: $token, email: $email) {
      email
      token
      approved
    }
  }
`;

// Subscription pour être notifié quand un accès est révoqué (déconnexion temps réel)
export const ACCESS_REVOKED_SUBSCRIPTION = gql`
  subscription AccessRevoked($token: String!, $email: String!) {
    accessRevoked(token: $token, email: $email) {
      email
      token
      reason
    }
  }
`;

// Subscription pour être notifié d'une nouvelle demande d'accès (propriétaire)
export const ACCESS_REQUESTED_SUBSCRIPTION = gql`
  subscription AccessRequested($boardId: ID!) {
    accessRequested(boardId: $boardId) {
      id
      email
      name
      message
      requestedAt
      boardId
    }
  }
`;

// Subscription pour voir les visiteurs connectés en temps réel
export const VISITOR_PRESENCE_SUBSCRIPTION = gql`
  subscription VisitorPresence($boardId: ID!) {
    visitorPresence(boardId: $boardId) {
      email
      name
      image
      boardId
      isConnected
    }
  }
`;

// Query pour valider un token public
export const VALIDATE_PUBLIC_TOKEN = gql`
  query ValidatePublicToken($token: String!) {
    validatePublicToken(token: $token)
  }
`;

// Mutation pour créer un lien de partage
export const CREATE_PUBLIC_SHARE = gql`
  mutation CreatePublicShare(
    $input: CreatePublicShareInput!
    $workspaceId: ID
  ) {
    createPublicShare(input: $input, workspaceId: $workspaceId) {
      id
      token
      boardId
      name
      permissions {
        canViewTasks
        canComment
        canViewComments
        canViewAssignees
        canViewDueDates
        canViewAttachments
      }
      isActive
      expiresAt
      hasPassword
      shareUrl
      createdAt
    }
  }
`;

// Mutation pour mettre à jour un lien de partage
export const UPDATE_PUBLIC_SHARE = gql`
  mutation UpdatePublicShare(
    $input: UpdatePublicShareInput!
    $workspaceId: ID
  ) {
    updatePublicShare(input: $input, workspaceId: $workspaceId) {
      id
      token
      name
      permissions {
        canViewTasks
        canComment
        canViewComments
        canViewAssignees
        canViewDueDates
        canViewAttachments
      }
      isActive
      expiresAt
      hasPassword
      shareUrl
      updatedAt
    }
  }
`;

// Mutation pour supprimer un lien de partage
export const DELETE_PUBLIC_SHARE = gql`
  mutation DeletePublicShare($id: ID!, $workspaceId: ID) {
    deletePublicShare(id: $id, workspaceId: $workspaceId)
  }
`;

// Mutation pour révoquer un lien de partage
export const REVOKE_PUBLIC_SHARE = gql`
  mutation RevokePublicShare($id: ID!, $workspaceId: ID) {
    revokePublicShare(id: $id, workspaceId: $workspaceId)
  }
`;

// Mutation pour réactiver un lien de partage désactivé
export const REACTIVATE_PUBLIC_SHARE = gql`
  mutation ReactivatePublicShare($id: ID!, $workspaceId: ID) {
    reactivatePublicShare(id: $id, workspaceId: $workspaceId)
  }
`;

// Mutation pour révoquer l'accès d'un visiteur spécifique (le bannit)
export const REVOKE_VISITOR_ACCESS = gql`
  mutation RevokeVisitorAccess(
    $shareId: ID!
    $visitorEmail: String!
    $reason: String
    $workspaceId: ID
  ) {
    revokeVisitorAccess(
      shareId: $shareId
      visitorEmail: $visitorEmail
      reason: $reason
      workspaceId: $workspaceId
    ) {
      id
      visitors {
        id
        email
        firstName
        lastName
        name
        image
        firstVisitAt
        lastVisitAt
        visitCount
      }
      bannedEmails {
        email
        bannedAt
        reason
      }
      accessRequests {
        id
        email
        name
        message
        requestedAt
        status
      }
    }
  }
`;

// Mutation pour débannir un visiteur
export const UNBAN_VISITOR = gql`
  mutation UnbanVisitor(
    $shareId: ID!
    $visitorEmail: String!
    $workspaceId: ID
  ) {
    unbanVisitor(
      shareId: $shareId
      visitorEmail: $visitorEmail
      workspaceId: $workspaceId
    ) {
      id
      bannedEmails {
        email
        bannedAt
        reason
      }
    }
  }
`;

// Mutation pour approuver une demande d'accès
export const APPROVE_ACCESS_REQUEST = gql`
  mutation ApproveAccessRequest(
    $shareId: ID!
    $requestId: ID!
    $workspaceId: ID
  ) {
    approveAccessRequest(
      shareId: $shareId
      requestId: $requestId
      workspaceId: $workspaceId
    ) {
      id
      bannedEmails {
        email
        bannedAt
        reason
      }
      accessRequests {
        id
        email
        name
        message
        requestedAt
        status
      }
    }
  }
`;

// Mutation pour rejeter une demande d'accès
export const REJECT_ACCESS_REQUEST = gql`
  mutation RejectAccessRequest(
    $shareId: ID!
    $requestId: ID!
    $workspaceId: ID
  ) {
    rejectAccessRequest(
      shareId: $shareId
      requestId: $requestId
      workspaceId: $workspaceId
    ) {
      id
      accessRequests {
        id
        email
        name
        message
        requestedAt
        status
      }
    }
  }
`;

// Mutation pour ajouter un commentaire externe
export const ADD_EXTERNAL_COMMENT = gql`
  mutation AddExternalComment(
    $token: String!
    $taskId: ID!
    $content: String
    $sessionToken: String
    $images: [CommentImageInput!]
    $accessToken: String
  ) {
    addExternalComment(
      token: $token
      taskId: $taskId
      content: $content
      sessionToken: $sessionToken
      images: $images
      accessToken: $accessToken
    ) {
      success
      message
      requiresVisitorSession
      task {
        id
        title
        description
        status
        priority
        tags {
          name
          className
          bg
          text
          border
        }
        startDate
        dueDate
        columnId
        position
        claudeWorkingSince
        claudeCodingSince
        checklist {
          id
          text
          completed
        }
        images {
          id
          key
          url
          fileName
          contentType
        }
        assignedMembers {
          id
          name
          image
        }
        timeTracking {
          totalSeconds
          isRunning
          currentStartTime
          hourlyRate
          startedBy {
            userId
            userName
            userImage
          }
        }
        comments {
          id
          userName
          userEmail
          userImage
          content
          isExternal
          images {
            id
            key
            url
            fileName
            contentType
          }
          createdAt
        }
        userId
        createdByName
        createdAt
        updatedAt
      }
    }
  }
`;

// Mutation pour mettre à jour le profil d'un visiteur externe
export const UPDATE_VISITOR_PROFILE = gql`
  mutation UpdateVisitorProfile(
    $token: String!
    $sessionToken: String
    $input: UpdateVisitorProfileInput!
    $accessToken: String
  ) {
    updateVisitorProfile(
      token: $token
      sessionToken: $sessionToken
      input: $input
      accessToken: $accessToken
    ) {
      success
      message
      requiresVisitorSession
      visitor {
        id
        email
        firstName
        lastName
        name
        image
      }
    }
  }
`;

// Mutation pour uploader l'image de profil d'un visiteur sur Cloudflare
export const UPLOAD_VISITOR_IMAGE = gql`
  mutation UploadVisitorImage(
    $token: String!
    $sessionToken: String
    $file: Upload!
    $accessToken: String
  ) {
    uploadVisitorImage(
      token: $token
      sessionToken: $sessionToken
      file: $file
      accessToken: $accessToken
    ) {
      success
      message
      imageUrl
      requiresVisitorSession
    }
  }
`;

// Mutation pour uploader une image dans un commentaire externe (visiteur)
export const UPLOAD_EXTERNAL_COMMENT_IMAGE = gql`
  mutation UploadExternalCommentImage(
    $token: String!
    $taskId: ID!
    $file: Upload!
    $sessionToken: String
    $accessToken: String
  ) {
    uploadExternalCommentImage(
      token: $token
      taskId: $taskId
      file: $file
      sessionToken: $sessionToken
      accessToken: $accessToken
    ) {
      success
      message
      requiresVisitorSession
      image {
        id
        key
        url
        fileName
        contentType
      }
    }
  }
`;

// Subscription pour les mises à jour en temps réel sur la page publique
export const PUBLIC_TASK_UPDATED_SUBSCRIPTION = gql`
  subscription PublicTaskUpdated(
    $token: String!
    $boardId: ID!
    $accessToken: String
    $sessionToken: String
  ) {
    publicTaskUpdated(
      token: $token
      boardId: $boardId
      accessToken: $accessToken
      sessionToken: $sessionToken
    ) {
      type
      task {
        id
        title
        description
        status
        priority
        startDate
        dueDate
        columnId
        position
        claudeWorkingSince
        claudeCodingSince
        tags {
          name
        }
        checklist {
          id
          text
          completed
        }
        assignedMembers {
          id
          name
          image
        }
        images {
          id
          key
          url
          fileName
          contentType
        }
        comments {
          id
          userName
          userEmail
          userImage
          content
          isExternal
          images {
            id
            key
            url
            fileName
            contentType
          }
          createdAt
        }
        timeTracking {
          totalSeconds
          isRunning
          currentStartTime
          hourlyRate
          startedBy {
            userId
            userName
            userImage
          }
        }
        userId
        createdByName
        createdAt
        updatedAt
      }
      taskId
      boardId
      visitor {
        id
        email
        firstName
        lastName
        name
        image
      }
    }
  }
`;

// ==================== USER INVITED (Visiteurs persistants) ====================

// Query pour vérifier si un email existe et ses caractéristiques
export const CHECK_INVITED_EMAIL = gql`
  query CheckInvitedEmail($email: String!, $token: String!) {
    checkInvitedEmail(email: $email, token: $token) {
      exists
      requiresPassword
      hasLinkedNewbiAccount
      linkedUser {
        id
        email
        name
        firstName
        lastName
        image
      }
      userInvited {
        id
        email
        firstName
        lastName
        name
        image
        requiresPassword
      }
    }
  }
`;

// Mutation pour envoyer un code de vérification à l'adresse du visiteur
export const REQUEST_INVITED_EMAIL_CODE = gql`
  mutation RequestInvitedEmailCode($token: String!, $email: String!) {
    requestInvitedEmailCode(token: $token, email: $email) {
      success
      message
    }
  }
`;

// Mutation pour authentifier ou créer un utilisateur invité : adresse
// prouvée par emailCode, ou mot de passe d'un compte déjà vérifié
export const AUTHENTICATE_INVITED_USER = gql`
  mutation AuthenticateInvitedUser($input: AuthInvitedInput!) {
    authenticateInvitedUser(input: $input) {
      success
      message
      userInvited {
        id
        email
        firstName
        lastName
        name
        image
        requiresPassword
        linkedUserId
        stats {
          totalVisits
          totalComments
          totalBoardsAccessed
        }
      }
      sessionToken
      isNewUser
      requiresPassword
      linkedUser {
        id
        email
        name
        firstName
        lastName
        image
      }
      isBanned
      banReason
      requiresEmailCode
    }
  }
`;

// Mutation pour définir un mot de passe
export const SET_INVITED_USER_PASSWORD = gql`
  mutation SetInvitedUserPassword($input: SetPasswordInput!) {
    setInvitedUserPassword(input: $input) {
      success
      message
      userInvited {
        id
        email
        requiresPassword
      }
      requiresPassword
    }
  }
`;

// Mutation pour mettre à jour le profil d'un utilisateur invité
export const UPDATE_INVITED_USER_PROFILE = gql`
  mutation UpdateInvitedUserProfile(
    $email: String!
    $input: UpdateInvitedProfileInput!
  ) {
    updateInvitedUserProfile(email: $email, input: $input) {
      id
      email
      firstName
      lastName
      name
      image
    }
  }
`;

// Query pour valider un token de session d'utilisateur invité
export const VALIDATE_INVITED_SESSION = gql`
  query ValidateInvitedSession($sessionToken: String!) {
    validateInvitedSession(sessionToken: $sessionToken) {
      id
      email
      firstName
      lastName
      name
      image
      requiresPassword
      linkedUserId
      stats {
        totalVisits
        totalComments
        totalBoardsAccessed
      }
    }
  }
`;

// Mutation pour déconnecter un utilisateur invité
export const LOGOUT_INVITED_USER = gql`
  mutation LogoutInvitedUser($sessionToken: String!) {
    logoutInvitedUser(sessionToken: $sessionToken)
  }
`;

// ============================================
// TEMPLATES KANBAN
// ============================================

export const GET_KANBAN_TEMPLATES = gql`
  query GetKanbanTemplates($workspaceId: ID) {
    kanbanTemplates(workspaceId: $workspaceId) {
      id
      name
      description
      clientId
      columns {
        title
        color
        order
      }
      tasks {
        title
        description
        priority
        tags {
          name
          className
          bg
          text
          border
        }
        checklist {
          text
          completed
        }
        position
        columnIndex
      }
      createdAt
    }
  }
`;

export const SAVE_BOARD_AS_TEMPLATE = gql`
  mutation SaveBoardAsTemplate(
    $input: SaveBoardAsTemplateInput!
    $workspaceId: ID
  ) {
    saveBoardAsTemplate(input: $input, workspaceId: $workspaceId) {
      id
      name
      description
      columns {
        title
        color
        order
      }
      tasks {
        title
        columnIndex
      }
      createdAt
    }
  }
`;

export const CREATE_BOARD_FROM_TEMPLATE = gql`
  mutation CreateBoardFromTemplate(
    $input: CreateBoardFromTemplateInput!
    $workspaceId: ID
  ) {
    createBoardFromTemplate(input: $input, workspaceId: $workspaceId) {
      id
      title
      description
      clientId
      client {
        id
        name
        firstName
        lastName
        type
      }
      totalBillableAmount
      createdAt
      updatedAt
    }
  }
`;

export const DELETE_KANBAN_TEMPLATE = gql`
  mutation DeleteKanbanTemplate($id: ID!, $workspaceId: ID) {
    deleteKanbanTemplate(id: $id, workspaceId: $workspaceId)
  }
`;
