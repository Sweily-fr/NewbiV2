import { gql } from "@apollo/client";

// Nouvelles mutations pour le workflow en chunks
// Étape 1 : Upload des chunks
export const UPLOAD_FILE_CHUNK = gql`
  mutation UploadFileChunk(
    $chunk: Upload!
    $fileId: String!
    $chunkIndex: Int!
    $totalChunks: Int!
    $fileName: String!
    $fileSize: Float!
  ) {
    uploadFileChunk(
      chunk: $chunk
      fileId: $fileId
      chunkIndex: $chunkIndex
      totalChunks: $totalChunks
      fileName: $fileName
      fileSize: $fileSize
    ) {
      chunkReceived
      fileCompleted
      fileId
      fileName
      filePath
      fileTransferId
    }
  }
`;

// Mutation pour démarrer un multipart upload natif
export const START_MULTIPART_UPLOAD = gql`
  mutation StartMultipartUpload(
    $transferId: String!
    $fileId: String!
    $fileName: String!
    $fileSize: Float!
    $mimeType: String
    $totalParts: Int!
  ) {
    startMultipartUpload(
      transferId: $transferId
      fileId: $fileId
      fileName: $fileName
      fileSize: $fileSize
      mimeType: $mimeType
      totalParts: $totalParts
    ) {
      uploadId
      key
      presignedUrls {
        partNumber
        uploadUrl
      }
    }
  }
`;

// Mutation pour compléter un multipart upload
// Annuler un multipart upload en cours (échec ou annulation de l'envoi) :
// libère les parts déjà envoyées sur R2
export const ABORT_MULTIPART_UPLOAD = gql`
  mutation AbortMultipartUpload($uploadId: String!, $key: String!) {
    abortMultipartUpload(uploadId: $uploadId, key: $key)
  }
`;

export const COMPLETE_MULTIPART_UPLOAD = gql`
  mutation CompleteMultipartUpload(
    $uploadId: String!
    $key: String!
    $parts: [PartInput!]!
    $transferId: String
    $fileId: String!
  ) {
    completeMultipartUpload(
      uploadId: $uploadId
      key: $key
      parts: $parts
      transferId: $transferId
      fileId: $fileId
    ) {
      success
      key
      url
      size
      etag
      fileId
    }
  }
`;

// Nouvelle mutation pour générer des URLs signées (upload direct)
export const GENERATE_PRESIGNED_UPLOAD_URLS = gql`
  mutation GeneratePresignedUploadUrls(
    $fileId: String!
    $totalChunks: Int!
    $fileName: String!
  ) {
    generatePresignedUploadUrls(
      fileId: $fileId
      totalChunks: $totalChunks
      fileName: $fileName
    ) {
      fileId
      transferId
      uploadUrls {
        chunkIndex
        uploadUrl
        key
      }
      expiresIn
    }
  }
`;

// Nouvelle mutation pour confirmer l'upload d'un chunk
export const CONFIRM_CHUNK_UPLOADED = gql`
  mutation ConfirmChunkUploadedToR2(
    $fileId: String!
    $chunkIndex: Int!
    $totalChunks: Int!
    $fileName: String!
    $fileSize: Float!
  ) {
    confirmChunkUploadedToR2(
      fileId: $fileId
      chunkIndex: $chunkIndex
      totalChunks: $totalChunks
      fileName: $fileName
      fileSize: $fileSize
    ) {
      chunkReceived
      fileCompleted
      fileId
      fileName
      filePath
      storageType
    }
  }
`;

export const UPLOAD_FILE_CHUNK_TO_R2 = gql`
  mutation UploadFileChunkToR2(
    $chunk: Upload!
    $fileId: String!
    $chunkIndex: Int!
    $totalChunks: Int!
    $fileName: String!
    $fileSize: Float!
  ) {
    uploadFileChunkToR2(
      chunk: $chunk
      fileId: $fileId
      chunkIndex: $chunkIndex
      totalChunks: $totalChunks
      fileName: $fileName
      fileSize: $fileSize
    ) {
      chunkReceived
      fileCompleted
      fileId
      fileName
      filePath
      fileTransferId
      storageType
    }
  }
`;

// Étape 2 : Créer le transfert avec les IDs de fichiers
export const CREATE_FILE_TRANSFER_WITH_IDS = gql`
  mutation CreateFileTransferWithIds(
    $fileIds: [String!]!
    $input: FileTransferInput
  ) {
    createFileTransferWithIds(fileIds: $fileIds, input: $input) {
      fileTransfer {
        id
        files {
          originalName
          fileName
          filePath
          mimeType
          size
        }
        totalSize
        shareLink
        accessKey
        expiryDate
        isPaymentRequired
        paymentAmount
        paymentCurrency
        status
        createdAt
      }
      shareLink
      accessKey
    }
  }
`;

export const CREATE_FILE_TRANSFER_WITH_IDS_R2 = gql`
  mutation CreateFileTransferWithIdsR2(
    $fileIds: [String!]!
    $input: FileTransferInput
  ) {
    createFileTransferWithIdsR2(fileIds: $fileIds, input: $input) {
      fileTransfer {
        id
        files {
          originalName
          displayName
          fileName
          filePath
          r2Key
          mimeType
          size
          storageType
          fileId
        }
        totalSize
        shareLink
        accessKey
        expiryDate
        isPaymentRequired
        paymentAmount
        paymentCurrency
        status
        createdAt
      }
      shareLink
      accessKey
    }
  }
`;

// ANCIENNE MÉTHODE - À SUPPRIMER QUAND LE NOUVEAU WORKFLOW FONCTIONNE
// Pour l'upload de fichiers standards
export const CREATE_FILE_TRANSFER = gql`
  mutation CreateFileTransfer($files: [Upload!]!, $input: FileTransferInput) {
    createFileTransfer(files: $files, input: $input) {
      fileTransfer {
        id
        shareLink
        accessKey
        expiryDate
        status
        isPaymentRequired
        paymentAmount
        paymentCurrency
        isPaid
        totalSize
        files {
          id
          fileName
          originalName
          mimeType
          size
        }
      }
      shareLink
      accessKey
    }
  }
`;

// Pour récupérer les transferts de l'utilisateur
export const GET_MY_TRANSFERS = gql`
  query GetMyTransfers($workspaceId: ID, $page: Int, $limit: Int) {
    myFileTransfers(workspaceId: $workspaceId, page: $page, limit: $limit) {
      items {
        id
        workspaceId
        title
        files {
          id
          fileId
          fileName
          originalName
          size
          mimeType
          r2Key
          storageType
        }
        totalSize
        shareLink
        accessKey
        ownerDownloadToken
        expiryDate
        downloadCount
        passwordProtected
        allowPreview
        status
        isPaymentRequired
        paymentAmount
        paymentCurrency
        isPaid
        paymentDate
        paymentMethods
        paymentProvider
        paidAmount
        payerEmail
        paymentReference
        paymentPending
        # Virement annoncé par le client (« J'ai fait le virement ») et
        # adresse qu'il a laissée pour être prévenu du déblocage
        bankTransferDeclaredAt
        bankTransferDeclaredEmail
        recipientEmail
        createdAt
      }
      totalItems
      currentPage
      totalPages
      hasNextPage
    }
  }
`;

// Pour accéder à un transfert via un lien de partage
export const GET_TRANSFER_BY_LINK = gql`
  query GetFileTransferByLink($shareLink: String!, $accessKey: String!) {
    getFileTransferByLink(shareLink: $shareLink, accessKey: $accessKey) {
      success
      message
      fileTransfer {
        id
        files {
          id
          originalName
          fileName
          filePath
          downloadUrl
          mimeType
          size
          storageType
          r2Key
          fileId
        }
        totalSize
        expiryDate
        isPaymentRequired
        paymentAmount
        paymentCurrency
        isPaid
        # Paiement : moyens proposés, paiement en cours de confirmation,
        # coordonnées du virement et nom du vendeur (transfert non payé)
        paymentMethods
        paymentPending
        sellerName
        bankTransferDetails {
          holder
          iban
          bic
          bankName
          reference
        }
        # Virement annoncé par le destinataire, et adresse (masquée) qui
        # recevra le lien au déblocage
        bankTransferDeclaredAt
        notifyEmailHint
        status
        downloadCount
        recipientEmail
        message
        # Nouvelles options
        passwordProtected
        allowPreview
        hasWatermark
        # Transfert payant : aperçus filigranés jusqu'au paiement
        previewWatermark
      }
    }
  }
`;

// Créer un transfert à partir de documents partagés
export const CREATE_FILE_TRANSFER_FROM_SHARED_DOCS = gql`
  mutation CreateFileTransferFromSharedDocuments(
    $documentIds: [ID!]
    $folderIds: [ID!]
    $workspaceId: ID!
    $input: FileTransferInput
  ) {
    createFileTransferFromSharedDocuments(
      documentIds: $documentIds
      folderIds: $folderIds
      workspaceId: $workspaceId
      input: $input
    ) {
      fileTransfer {
        id
        files {
          originalName
          displayName
          fileName
          filePath
          r2Key
          mimeType
          size
          storageType
          fileId
        }
        totalSize
        shareLink
        accessKey
        expiryDate
        isPaymentRequired
        paymentAmount
        paymentCurrency
        status
        createdAt
      }
      shareLink
      accessKey
    }
  }
`;

// Pour supprimer un transfert
export const DELETE_FILE_TRANSFER = gql`
  mutation DeleteFileTransfer($id: ID!) {
    deleteFileTransfer(id: $id)
  }
`;

// Pour renommer un transfert (titre personnalisé)
export const RENAME_FILE_TRANSFER = gql`
  mutation RenameFileTransfer($id: ID!, $title: String!) {
    renameFileTransfer(id: $id, title: $title) {
      id
      title
    }
  }
`;

// Débloquer à la main un transfert payant (virement reçu, paiement en
// espèces…) : le destinataire peut télécharger les fichiers aussitôt
export const MARK_FILE_TRANSFER_AS_PAID = gql`
  mutation MarkFileTransferAsPaid($id: ID!) {
    markFileTransferAsPaid(id: $id) {
      id
      isPaymentRequired
      paymentAmount
      paymentCurrency
      isPaid
      paymentDate
      paymentMethods
      paymentProvider
      paidAmount
      payerEmail
      paymentReference
      paymentPending
      bankTransferDeclaredAt
      bankTransferDeclaredEmail
    }
  }
`;
