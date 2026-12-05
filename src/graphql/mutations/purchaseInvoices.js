import { gql } from "@apollo/client";

export const CREATE_PURCHASE_INVOICE = gql`
  mutation CreatePurchaseInvoice($input: CreatePurchaseInvoiceInput!) {
    createPurchaseInvoice(input: $input) {
      id
      supplierName
      supplierId
      invoiceNumber
      issueDate
      dueDate
      amountHT
      amountTVA
      vatRate
      vatBreakdown {
        rate
        baseHT
        amountTVA
      }
      amountTTC
      currency
      originalCurrency
      originalAmountHT
      originalAmountTVA
      originalAmountTTC
      exchangeRate
      exchangeRateDate
      exchangeRateSource
      status
      category
      subcategory
      source
      createdAt
    }
  }
`;

export const UPDATE_PURCHASE_INVOICE = gql`
  mutation UpdatePurchaseInvoice(
    $id: ID!
    $input: UpdatePurchaseInvoiceInput!
  ) {
    updatePurchaseInvoice(id: $id, input: $input) {
      id
      supplierName
      supplierId
      invoiceNumber
      issueDate
      dueDate
      amountHT
      amountTVA
      vatRate
      vatBreakdown {
        rate
        baseHT
        amountTVA
      }
      amountTTC
      currency
      originalCurrency
      originalAmountHT
      originalAmountTVA
      originalAmountTTC
      exchangeRate
      exchangeRateDate
      exchangeRateSource
      status
      category
      subcategory
      tags
      notes
      internalReference
      paymentDate
      paymentMethod
      updatedAt
    }
  }
`;

export const DELETE_PURCHASE_INVOICE = gql`
  mutation DeletePurchaseInvoice($id: ID!) {
    deletePurchaseInvoice(id: $id) {
      success
      message
    }
  }
`;

export const ADD_PURCHASE_INVOICE_FILE = gql`
  mutation AddPurchaseInvoiceFile(
    $purchaseInvoiceId: ID!
    $input: PurchaseInvoiceFileInput!
  ) {
    addPurchaseInvoiceFile(
      purchaseInvoiceId: $purchaseInvoiceId
      input: $input
    ) {
      id
      files {
        id
        filename
        originalFilename
        mimetype
        size
        url
        ocrProcessed
      }
      ocrMetadata {
        supplierName
        invoiceNumber
        invoiceDate
        dueDate
        amountHT
        amountTVA
        vatRate
        amountTTC
        iban
        confidenceScore
        provider
        extractionQuality
      }
    }
  }
`;

export const REMOVE_PURCHASE_INVOICE_FILE = gql`
  mutation RemovePurchaseInvoiceFile($purchaseInvoiceId: ID!, $fileId: ID!) {
    removePurchaseInvoiceFile(
      purchaseInvoiceId: $purchaseInvoiceId
      fileId: $fileId
    ) {
      id
      files {
        id
        filename
        originalFilename
        url
      }
    }
  }
`;

export const MARK_PURCHASE_INVOICE_AS_PAID = gql`
  mutation MarkPurchaseInvoiceAsPaid(
    $id: ID!
    $paymentDate: String
    $paymentMethod: PurchaseInvoicePaymentMethod
  ) {
    markPurchaseInvoiceAsPaid(
      id: $id
      paymentDate: $paymentDate
      paymentMethod: $paymentMethod
    ) {
      id
      status
      paymentDate
      paymentMethod
    }
  }
`;

export const BULK_UPDATE_PURCHASE_INVOICE_STATUS = gql`
  mutation BulkUpdatePurchaseInvoiceStatus(
    $ids: [ID!]!
    $status: PurchaseInvoiceStatus!
  ) {
    bulkUpdatePurchaseInvoiceStatus(ids: $ids, status: $status) {
      success
      updatedCount
      message
    }
  }
`;

export const BULK_DELETE_PURCHASE_INVOICES = gql`
  mutation BulkDeletePurchaseInvoices($ids: [ID!]!) {
    bulkDeletePurchaseInvoices(ids: $ids) {
      success
      updatedCount
      message
    }
  }
`;

export const BULK_CATEGORIZE_PURCHASE_INVOICES = gql`
  mutation BulkCategorizePurchaseInvoices(
    $ids: [ID!]!
    $category: PurchaseInvoiceCategory
    $subcategory: String
  ) {
    bulkCategorizePurchaseInvoices(
      ids: $ids
      category: $category
      subcategory: $subcategory
    ) {
      success
      updatedCount
      message
    }
  }
`;

export const RECONCILE_PURCHASE_INVOICE = gql`
  mutation ReconcilePurchaseInvoice(
    $purchaseInvoiceId: ID!
    $transactionIds: [ID!]!
    $origin: ReconciliationLinkOrigin
  ) {
    reconcilePurchaseInvoice(
      purchaseInvoiceId: $purchaseInvoiceId
      transactionIds: $transactionIds
      origin: $origin
    ) {
      id
      status
      linkedTransactionIds
      isReconciled
      paymentDate
      # Facture convertie depuis une autre devise : montants alignés sur le
      # débit bancaire au rapprochement
      amountHT
      amountTVA
      amountTTC
      exchangeRate
      exchangeRateDate
      exchangeRateSource
    }
  }
`;

// Retire UN lien (facture d'achat, transaction) — contrepartie du
// rapprochement additif. UNRECONCILE_PURCHASE_INVOICE retire tous les liens.
export const UNLINK_PURCHASE_INVOICE_FROM_TRANSACTION = gql`
  mutation UnlinkPurchaseInvoiceFromTransaction(
    $purchaseInvoiceId: ID!
    $transactionId: ID!
  ) {
    unlinkPurchaseInvoiceFromTransaction(
      purchaseInvoiceId: $purchaseInvoiceId
      transactionId: $transactionId
    ) {
      id
      status
      linkedTransactionIds
      isReconciled
      paymentDate
    }
  }
`;

export const UNRECONCILE_PURCHASE_INVOICE = gql`
  mutation UnreconcilePurchaseInvoice($purchaseInvoiceId: ID!) {
    unreconcilePurchaseInvoice(purchaseInvoiceId: $purchaseInvoiceId) {
      id
      status
      linkedTransactionIds
      isReconciled
    }
  }
`;

export const CREATE_SUPPLIER = gql`
  mutation CreateSupplier($input: CreateSupplierInput!) {
    createSupplier(input: $input) {
      id
      name
      email
      phone
      siret
      vatNumber
      iban
      bic
      defaultCategory
      createdAt
    }
  }
`;

export const UPDATE_SUPPLIER = gql`
  mutation UpdateSupplier($id: ID!, $input: UpdateSupplierInput!) {
    updateSupplier(id: $id, input: $input) {
      id
      name
      email
      phone
      siret
      vatNumber
      iban
      bic
      defaultCategory
      notes
      updatedAt
    }
  }
`;

export const DELETE_SUPPLIER = gql`
  mutation DeleteSupplier($id: ID!) {
    deleteSupplier(id: $id) {
      success
      message
    }
  }
`;

export const MERGE_SUPPLIERS = gql`
  mutation MergeSuppliers($targetId: ID!, $sourceIds: [ID!]!) {
    mergeSuppliers(targetId: $targetId, sourceIds: $sourceIds) {
      id
      name
    }
  }
`;

// ============================================================
// Synchronisation e-invoicing (SuperPDP)
// ============================================================

export const SYNC_PURCHASE_INVOICES_FROM_SUPERPDP = gql`
  mutation SyncPurchaseInvoicesFromSuperPdp($workspaceId: ID!, $since: String) {
    syncPurchaseInvoicesFromSuperPdp(workspaceId: $workspaceId, since: $since) {
      success
      imported
      skipped
      errors
      message
    }
  }
`;

export const ACKNOWLEDGE_PURCHASE_INVOICE_EINVOICE = gql`
  mutation AcknowledgePurchaseInvoiceEInvoice($id: ID!) {
    acknowledgePurchaseInvoiceEInvoice(id: $id) {
      id
      eInvoiceStatus
      status
    }
  }
`;

export const REFUSE_PURCHASE_INVOICE_EINVOICE = gql`
  mutation RefusePurchaseInvoiceEInvoice($id: ID!, $reason: String) {
    refusePurchaseInvoiceEInvoice(id: $id, reason: $reason) {
      id
      eInvoiceStatus
      status
    }
  }
`;

export const SUBMIT_PURCHASE_INVOICE_EINVOICE_EVENT = gql`
  mutation SubmitPurchaseInvoiceEInvoiceEvent(
    $id: ID!
    $statusCode: String!
    $reason: String
  ) {
    submitPurchaseInvoiceEInvoiceEvent(
      id: $id
      statusCode: $statusCode
      reason: $reason
    ) {
      id
      eInvoiceStatus
      status
    }
  }
`;

// Relance l'analyse OCR sur un justificatif de la facture d'achat : renvoie
// les valeurs lues sans les enregistrer (comparaison dans le tiroir, puis
// application via updatePurchaseInvoice). Consomme un import du quota OCR.
export const REANALYZE_PURCHASE_INVOICE = gql`
  mutation ReanalyzePurchaseInvoice($id: ID!, $fileId: ID) {
    reanalyzePurchaseInvoice(id: $id, fileId: $fileId) {
      supplierName
      invoiceNumber
      invoiceDate
      dueDate
      amountHT
      amountTVA
      vatRate
      vatBreakdown {
        rate
        baseHT
        amountTVA
      }
      amountTTC
      currency
      category
      paymentMethod
      confidence
      provider
      extractionQuality
      # Document en devise étrangère : montants convertis ci-dessus,
      # valeurs lues d'origine + méthode de conversion ici
      originalAmountHT
      originalAmountTVA
      originalAmountTTC
      originalCurrency
      rate
      rateDate
      conversionMethod
      conversionNote
    }
  }
`;

// Relance OCR sur tous les justificatifs : détail par fichier + proposition
// combinée (documents distincts additionnés, devise de la facture).
export const REANALYZE_PURCHASE_INVOICE_FILES = gql`
  mutation ReanalyzePurchaseInvoiceFiles($id: ID!) {
    reanalyzePurchaseInvoiceFiles(id: $id) {
      files {
        fileId
        filename
        ok
        error
        proposal {
          supplierName
          invoiceNumber
          invoiceDate
          dueDate
          amountHT
          amountTVA
          vatRate
          vatBreakdown {
            rate
            baseHT
            amountTVA
          }
          amountTTC
          currency
          category
          paymentMethod
          confidence
          provider
          extractionQuality
        }
        convertedAmountHT
        convertedAmountTVA
        convertedAmountTTC
        rate
        rateDate
        duplicateOf
      }
      combined {
        supplierName
        invoiceNumber
        invoiceDate
        dueDate
        amountHT
        amountTVA
        vatRate
        vatBreakdown {
          rate
          baseHT
          amountTVA
        }
        amountTTC
        currency
        category
        paymentMethod
        confidence
        provider
        extractionQuality
      }
      distinctCount
      conversionMethod
      conversionNote
      bankAmount
    }
  }
`;
