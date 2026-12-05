"use client";

import { useState } from "react";
import { Checkbox } from "@/src/components/ui/checkbox";
import {
  Paperclip,
  MoreHorizontal,
  Eye,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Archive,
  Tag,
  Landmark,
} from "lucide-react";
import {
  LinkedPiecesCell,
  PIECE_COLORS,
  pluralizePieces,
} from "@/src/components/reconciliation/LinkedPiecesCell";
import {
  DocumentSourceBadge,
  isExternalSource,
} from "@/src/components/document-source-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/src/components/ui/alert-dialog";
import { Button } from "@/src/components/ui/button";
import { useMyPermissions } from "@/src/hooks/useMyPermissions";
import { getCategoryConfig } from "@/lib/category-icons-config";
import { findMerchant } from "@/lib/merchants-config";
import { MerchantLogo } from "@/app/dashboard/outils/transactions/components/merchant-logo";
import {
  PurchaseEInvoiceStatusBadge,
  PurchaseEInvoicePaymentErrorBadge,
} from "./einvoice-status-badge";
import { formatCurrencyAmount } from "@/src/lib/format-currency";
import { needsReview, OCR_REVIEW_TITLE } from "./ocr-review";
import { VatRatesSummary } from "./vat-breakdown";
import { vatLinesOf } from "@/src/utils/purchase-invoice-vat";

const STATUS_CONFIG = {
  TO_PROCESS: {
    label: "À traiter",
    className: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  },
  TO_PAY: {
    label: "À payer",
    className:
      "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  },
  PENDING: {
    label: "En attente",
    className:
      "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
  PAID: {
    label: "Payée",
    className:
      "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  },
  OVERDUE: {
    label: "En retard",
    className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  },
  ARCHIVED: {
    label: "Archivée",
    className: "bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-500",
  },
};

function parseDate(value) {
  if (!value) return null;
  try {
    let d;
    if (typeof value === "string") {
      if (/^\d+$/.test(value)) {
        d = new Date(parseInt(value, 10));
      } else {
        d = new Date(value);
      }
    } else if (typeof value === "number") {
      d = new Date(value);
    } else if (value instanceof Date) {
      d = value;
    }
    if (!d || isNaN(d.getTime())) return null;
    return d;
  } catch {
    return null;
  }
}

// TanStack sortingFn that handles all the shapes parseDate accepts.
// Missing/invalid dates are treated as epoch (0) so they end up at the
// bottom in desc order (most-recent-first) without fighting TanStack's
// direction inversion.
const dateSortingFn = (rowA, rowB, columnId) => {
  const a = parseDate(rowA.getValue(columnId));
  const b = parseDate(rowB.getValue(columnId));
  return (a ? a.getTime() : 0) - (b ? b.getTime() : 0);
};

function SortableHeader({ column, children }) {
  const sorted = column.getIsSorted();
  return (
    <button
      className="flex items-center gap-1 hover:text-foreground transition-colors"
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      {children}
      {sorted === "asc" ? (
        <ArrowUp className="h-3 w-3" />
      ) : sorted === "desc" ? (
        <ArrowDown className="h-3 w-3" />
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-50" />
      )}
    </button>
  );
}

function RowActions({
  invoice,
  onViewInvoice,
  onDeleteInvoice,
  onMarkStatus,
  onCategorize,
  categoryLabels = {},
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { canDo, isReady } = useMyPermissions();
  // Droits du rôle, action par action (tout autorisé tant que la grille
  // n'est pas chargée)
  const canEditPurchaseInvoices = !isReady || canDo("purchaseInvoices", "edit");
  const canMarkPaid = !isReady || canDo("purchaseInvoices", "markPaid");
  const canDeletePurchaseInvoices =
    !isReady || canDo("purchaseInvoices", "delete");
  const showMarkPaid = canMarkPaid && invoice.status !== "PAID";
  return (
    <div data-no-row-click>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-7 w-7">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onViewInvoice?.(invoice)}>
            <Eye className="h-4 w-4" />
            Voir
          </DropdownMenuItem>
          {invoice.files?.[0]?.url && (
            <DropdownMenuItem
              onClick={() => window.open(invoice.files[0].url, "_blank")}
            >
              <Paperclip className="h-4 w-4" />
              Voir le justificatif
            </DropdownMenuItem>
          )}
          {(canEditPurchaseInvoices || showMarkPaid) && (
            <DropdownMenuSeparator />
          )}
          {showMarkPaid && (
            <DropdownMenuItem
              onClick={() => onMarkStatus?.(invoice.id, "PAID")}
            >
              <CheckCircle2 className="h-4 w-4" />
              Marquer payée
            </DropdownMenuItem>
          )}
          {canEditPurchaseInvoices && (
            <>
              <DropdownMenuItem
                onClick={() => onMarkStatus?.(invoice.id, "ARCHIVED")}
              >
                <Archive className="h-4 w-4" />
                Archiver
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2">
                  <Tag className="h-4 w-4" />
                  Catégoriser
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-52 max-h-[min(20.5rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto">
                  {Object.entries(categoryLabels).map(([key, label]) => (
                    <DropdownMenuItem
                      key={key}
                      onClick={() => onCategorize?.(invoice.id, key)}
                    >
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </>
          )}
          {canDeletePurchaseInvoices && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={(e) => {
                  e.preventDefault();
                  setConfirmOpen(true);
                }}
              >
                <Trash2 className="h-4 w-4" />
                Supprimer
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir supprimer cette facture d&apos;achat ?
              Cette action ne peut pas être annulée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => onDeleteInvoice?.(invoice.id)}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export const getColumns = ({
  onViewInvoice,
  onDeleteInvoice,
  onMarkStatus,
  onCategorize,
  categoryLabels = {},
} = {}) => [
  {
    id: "select",
    size: 50,
    header: ({ table }) => (
      <div data-no-row-click>
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && "indeterminate")
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Tout sélectionner"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div data-no-row-click>
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Sélectionner"
        />
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: "supplierName",
    size: 290,
    header: ({ column }) => (
      <SortableHeader column={column}>Fournisseur</SortableHeader>
    ),
    cell: ({ row }) => {
      const name = row.getValue("supplierName");
      const merchant = findMerchant(name || "");
      const source = row.original?.source;
      return (
        <div className="flex items-center gap-3 min-w-0">
          <MerchantLogo merchant={merchant} fallbackText={name} size="sm" />
          <div className="font-normal truncate min-w-0" title={name}>
            {merchant?.name || name || "Fournisseur"}
          </div>
          {/* Origine externe uniquement (Qonto, PDP) : rien pour un ajout Newbi */}
          {isExternalSource(source) && (
            <DocumentSourceBadge source={source} docLabel="Facture" />
          )}
          {needsReview(row.original) && (
            <span
              className="inline-flex shrink-0 items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
              title={OCR_REVIEW_TITLE}
            >
              À compléter
            </span>
          )}
        </div>
      );
    },
    enableHiding: false,
  },
  {
    accessorKey: "invoiceNumber",
    size: 130,
    header: ({ column }) => (
      <SortableHeader column={column}>Référence</SortableHeader>
    ),
    meta: { label: "Référence" },
    cell: ({ row }) => (
      <div className="font-normal text-muted-foreground">
        {row.getValue("invoiceNumber") || "—"}
      </div>
    ),
  },
  {
    accessorKey: "amountHT",
    size: 110,
    meta: { label: "Montant HT" },
    header: ({ column }) => (
      <SortableHeader column={column}>Montant HT</SortableHeader>
    ),
    cell: ({ row }) => {
      const amount = row.getValue("amountHT");
      if (amount === undefined || amount === null)
        return <div className="font-normal text-muted-foreground">—</div>;
      return (
        <div className="font-normal">
          {formatCurrencyAmount(amount, row.original.currency)}
        </div>
      );
    },
  },
  {
    accessorKey: "amountTVA",
    size: 120,
    meta: { label: "TVA" },
    header: ({ column }) => (
      <SortableHeader column={column}>TVA</SortableHeader>
    ),
    cell: ({ row }) => {
      const amount = row.getValue("amountTVA");
      if (amount === undefined || amount === null)
        return <div className="font-normal text-muted-foreground">—</div>;
      // Taux sous le montant (plusieurs taux : détail au survol)
      return (
        <div className="font-normal min-w-0">
          {formatCurrencyAmount(amount, row.original.currency)}
          <VatRatesSummary
            lines={vatLinesOf(row.original)}
            currency={row.original.currency}
          />
        </div>
      );
    },
  },
  {
    accessorKey: "amountTTC",
    size: 110,
    meta: { label: "Montant TTC" },
    header: ({ column }) => (
      <SortableHeader column={column}>Montant TTC</SortableHeader>
    ),
    cell: ({ row }) => {
      const amount = row.getValue("amountTTC");
      const { originalCurrency, originalAmountTTC } = row.original;
      // Facture reçue dans une autre devise : convertie en euros, montant
      // d'origine rappelé sous le montant
      return (
        <div className="font-normal min-w-0">
          {formatCurrencyAmount(amount, row.original.currency)}
          {originalCurrency && originalAmountTTC ? (
            <div className="text-xs text-muted-foreground truncate">
              {formatCurrencyAmount(originalAmountTTC, originalCurrency)}{" "}
              d&apos;origine
            </div>
          ) : null}
        </div>
      );
    },
  },
  {
    accessorKey: "issueDate",
    size: 100,
    meta: { label: "Date d'émission" },
    header: ({ column }) => (
      <SortableHeader column={column}>Date d&apos;émission</SortableHeader>
    ),
    cell: ({ row }) => {
      const date = row.getValue("issueDate");
      const parsed = parseDate(date);
      return (
        <div className="font-normal">
          {parsed ? parsed.toLocaleDateString("fr-FR") : "—"}
        </div>
      );
    },
    sortingFn: dateSortingFn,
  },
  {
    accessorKey: "dueDate",
    size: 100,
    meta: { label: "Date d'échéance" },
    header: ({ column }) => (
      <SortableHeader column={column}>Date d&apos;échéance</SortableHeader>
    ),
    cell: ({ row }) => {
      const date = row.original.dueDate;
      const parsed = parseDate(date);
      if (!parsed)
        return <div className="font-normal text-muted-foreground">—</div>;

      const isOverdue = parsed < new Date() && row.original.status !== "PAID";
      return (
        <div className={`font-normal ${isOverdue ? "text-red-600" : ""}`}>
          {parsed.toLocaleDateString("fr-FR")}
        </div>
      );
    },
    sortingFn: dateSortingFn,
  },
  {
    accessorKey: "paymentDate",
    size: 100,
    meta: { label: "Date de paiement" },
    header: ({ column }) => (
      <SortableHeader column={column}>Date de paiement</SortableHeader>
    ),
    cell: ({ row }) => {
      const parsed = parseDate(row.original.paymentDate);
      if (!parsed)
        return <div className="font-normal text-muted-foreground">—</div>;
      return (
        <div className="font-normal">{parsed.toLocaleDateString("fr-FR")}</div>
      );
    },
    sortingFn: dateSortingFn,
  },
  {
    accessorKey: "category",
    size: 130,
    meta: { label: "Catégorie" },
    header: "Catégorie",
    cell: ({ row }) => {
      // Sous-catégorie fine si renseignée (même libellé que la page
      // Transactions), sinon catégorie large
      const category = row.original.subcategory || row.getValue("category");
      const config = getCategoryConfig(category);
      const Icon = config.icon;
      return (
        <div className="flex items-center gap-2">
          <div
            className="h-7 w-7 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: config.bgColor }}
          >
            <Icon size={14} style={{ color: config.color }} />
          </div>
          <span className="font-normal truncate">{config.label}</span>
        </div>
      );
    },
  },
  {
    accessorKey: "status",
    size: 90,
    meta: { label: "Statut" },
    header: "Statut",
    cell: ({ row }) => {
      const status = row.getValue("status");
      const config = STATUS_CONFIG[status] || STATUS_CONFIG.TO_PROCESS;
      return (
        <div className="flex flex-col items-start gap-1">
          <span
            className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap ${config.className}`}
          >
            {config.label}
          </span>
          {/* Cycle de vie e-facture reçue (SuperPDP) — masqué si non électronique */}
          <PurchaseEInvoiceStatusBadge status={row.original.eInvoiceStatus} />
          <PurchaseEInvoicePaymentErrorBadge
            status={row.original.eInvoicePaymentReportStatus}
          />
        </div>
      );
    },
  },
  {
    id: "files",
    size: 90,
    meta: { label: "Justificatif" },
    header: "Justificatif",
    // Même cellule que le tableau Transactions : un compteur par nature de
    // pièce (trombone = justificatifs, banque = transactions rapprochées).
    cell: ({ row }) => {
      const files = row.original.files || [];
      const linkedTransactionIds = row.original.linkedTransactionIds || [];
      return (
        <LinkedPiecesCell
          counters={[
            {
              key: "files",
              Icon: Paperclip,
              count: files.length,
              className: PIECE_COLORS.receipt,
              title: pluralizePieces(
                files.length,
                "justificatif",
                "justificatifs",
              ),
              lines: files.map(
                (f, idx) =>
                  f.originalFilename || f.filename || `Justificatif ${idx + 1}`,
              ),
            },
            {
              key: "transactions",
              Icon: Landmark,
              count: linkedTransactionIds.length,
              className: PIECE_COLORS.transaction,
              title: pluralizePieces(
                linkedTransactionIds.length,
                "transaction rapprochée",
                "transactions rapprochées",
              ),
            },
          ]}
        />
      );
    },
    enableSorting: false,
  },
  {
    id: "actions",
    size: 50,
    cell: ({ row }) => (
      <RowActions
        invoice={row.original}
        onViewInvoice={onViewInvoice}
        onDeleteInvoice={onDeleteInvoice}
        onMarkStatus={onMarkStatus}
        onCategorize={onCategorize}
        categoryLabels={categoryLabels}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
];
