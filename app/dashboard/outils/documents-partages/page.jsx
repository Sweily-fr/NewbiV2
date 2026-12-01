"use client";

import React, {
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
  startTransition,
} from "react";
import { useSubscription } from "@apollo/client";
import { useDebouncedValue } from "@/src/hooks/useDebouncedValue";
import { useIsMobile } from "@/src/hooks/use-mobile";
import { useSubscriptionAccess } from "@/src/hooks/useSubscriptionAccess";
import { useMyPermissions } from "@/src/hooks/useMyPermissions";
import {
  useSharedDocuments,
  useSharedFolders,
  useSharedDocumentsStats,
  useUploadSharedDocument,
  useMoveSharedDocuments,
  useDeleteSharedDocuments,
  useCreateSharedFolder,
  useDeleteSharedFolder,
  useRenameSharedDocument,
  useRenameSharedFolder,
  useUpdateSharedDocument,
  useMoveSharedFolder,
  useCreateDefaultFolders,
  useDownloadFile,
  useDownloadFolder,
  useDownloadSelection,
  useSelectionInfo,
  useTrashItems,
  useRestoreFromTrash,
  useEmptyTrash,
  usePermanentlyDeleteDocuments,
  usePermanentlyDeleteFolders,
  useBulkUpdateTags,
  useDocumentTags,
  useUpdateFolderVisibility,
  SHARED_DOCUMENTS_CHANGED_SUBSCRIPTION,
} from "@/src/hooks/useSharedDocuments";
import { DraggableTree } from "./components/DraggableTree";
import { MemberSelector } from "../kanban/[id]/components/MemberSelector";
import DocumentAutomationsModal from "./components/document-automations-modal";
import TransferFromDocsModal from "./components/transfer-from-docs-modal";
import ClientAccessDialog from "./components/client-access-dialog";
import { useDocumentShares } from "@/src/hooks/useDocumentShares";
import { useWorkspaceFeatures } from "@/src/hooks/useWorkspaceFeatures";
import {
  TagSelector,
  resolveTagColor,
  TagPills,
} from "./components/tag-selector";
import { TagManager } from "./components/tag-manager";
import {
  FolderPickerTree,
  getFolderPath,
} from "./components/folder-picker-tree";
import { QrCode } from "@ark-ui/react/qr-code";
import { useDocumentAutomations } from "@/src/hooks/useDocumentAutomations";
import { Button } from "@/src/components/ui/button";
import {
  ButtonGroup,
  ButtonGroupSeparator,
} from "@/src/components/ui/button-group";
import { Input } from "@/src/components/ui/input";
import { DateRangePicker } from "@/src/components/ui/date-range-picker";
import { Badge } from "@/src/components/ui/badge";
import { Checkbox } from "@/src/components/ui/checkbox";
import { ScrollArea } from "@/src/components/ui/scroll-area";
import { Separator } from "@/src/components/ui/separator";
import {
  DocumentsTreeSkeleton,
  DocumentsListSkeleton,
} from "./components/documents-page-skeleton";
import { PreviewImage } from "@/src/components/ui/preview-image";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/src/components/ui/context-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/src/components/ui/tooltip";
import {
  FolderPlus,
  Upload,
  Search,
  MoreHorizontal,
  Trash2,
  Download,
  FolderInput,
  FileText,
  FileImage,
  FileSpreadsheet,
  File,
  Folder,
  FolderOpen,
  Inbox,
  Archive,
  CheckCircle2,
  Clock,
  Plus,
  X,
  LoaderCircle,
  ChevronRight,
  Grid3X3,
  List,
  Eye,
  FolderClosed,
  Pencil,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Home,
  ChevronDown,
  Tag,
  MessageSquare,
  User,
  Calendar,
  Info,
  ExternalLink,
  RotateCcw,
  AlertTriangle,
  Filter,
  FilterX,
  GripVertical,
  PanelLeft,
  Package,
  Check,
  Zap,
  Globe,
  Lock,
  Send,
  Link2,
  FileVideo,
  Copy,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/src/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/src/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/src/components/ui/select";
import { Label } from "@/src/components/ui/label";
import { toast } from "@/src/components/ui/sonner";
import { Progress } from "@/src/components/ui/progress";
import { cn } from "@/src/lib/utils";
import { SearchExactToggle } from "@/src/components/search-exact-toggle";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

// Icône selon le type de fichier
const getFileIcon = (
  mimeType,
  extension,
  className = "size-4 text-muted-foreground",
) => {
  if (mimeType?.startsWith("image/")) {
    return <FileImage className={className} />;
  }
  if (mimeType?.startsWith("video/")) {
    return <FileVideo className={className} />;
  }
  if (mimeType === "application/pdf") {
    return <FileText className={className} />;
  }
  if (
    mimeType?.includes("spreadsheet") ||
    mimeType?.includes("excel") ||
    extension === "csv"
  ) {
    return <FileSpreadsheet className={className} />;
  }
  if (mimeType?.includes("word") || mimeType?.includes("document")) {
    return <FileText className={className} />;
  }
  return <File className={className} />;
};

// Formater la taille du fichier
const formatFileSize = (bytes) => {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

// Formater la taille totale
const formatTotalSize = (bytes) => {
  if (!bytes) return "0 Mo";
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${(bytes / 1024).toFixed(1)} Ko`;
  if (mb >= 1000) return `${(mb / 1024).toFixed(2)} Go`;
  return `${mb.toFixed(1)} Mo`;
};

// Composant image avec loader pour les aperçus (utile pour les HEIC qui nécessitent une conversion côté serveur)
// PreviewImage importé depuis @/src/components/ui/preview-image

// Affiche récursivement un nœud de l'arborescence dans le dialog de ZIP :
// dossier → ses fichiers → ses sous-dossiers (eux-mêmes récursifs), comme la sidebar.
// Le dossier racine (isRoot) n'est pas désélectionnable ; les sous-dossiers ont une case.
function ZipTreeNode({
  node,
  isRoot = false,
  excludedSubfolders,
  onToggleExclusion,
}) {
  const excluded = !isRoot && excludedSubfolders.includes(node.id);
  const hasChildren = node.files.length > 0 || node.subfolders.length > 0;

  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-2 py-1">
        {!isRoot && (
          <button
            type="button"
            onClick={() => onToggleExclusion(node.id)}
            className={cn(
              "size-4 rounded border flex items-center justify-center shrink-0 transition-colors",
              !excluded
                ? "bg-primary border-primary text-primary-foreground"
                : "border-muted-foreground/40",
            )}
          >
            {!excluded && <Check className="size-3" strokeWidth={2.5} />}
          </button>
        )}
        <FolderClosed
          className={cn(
            "shrink-0",
            isRoot
              ? "size-4 text-primary/70"
              : "size-3.5 text-muted-foreground/70",
          )}
        />
        <span
          className={cn(
            isRoot ? "font-medium text-sm" : "text-sm flex-1",
            excluded && "text-muted-foreground line-through",
          )}
        >
          {node.name}
        </span>
        <span
          className={cn("text-xs text-muted-foreground", isRoot && "ml-auto")}
        >
          {node.filesCount} fichier{node.filesCount > 1 ? "s" : ""} —{" "}
          {formatFileSize(node.totalSize)}
        </span>
      </div>
      {!excluded && hasChildren && (
        <div className="ml-4 pl-2 border-l border-border/60 space-y-0.5">
          {node.files.map((file) => (
            <div key={file.id} className="flex items-center gap-2 py-1">
              <File className="size-3.5 text-muted-foreground/70 shrink-0" />
              <span className="text-sm truncate flex-1">{file.name}</span>
              <span className="text-xs text-muted-foreground">
                {formatFileSize(file.size)}
              </span>
            </div>
          ))}
          {node.subfolders.map((sub) => (
            <ZipTreeNode
              key={sub.id}
              node={sub}
              excludedSubfolders={excludedSubfolders}
              onToggleExclusion={onToggleExclusion}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Total (fichiers + taille) d'un nœud en ignorant les sous-dossiers exclus.
function computeZipNodeTotals(node, excludedSubfolders) {
  let files = node.files.length;
  let size = node.files.reduce((sum, f) => sum + f.size, 0);
  for (const sub of node.subfolders) {
    if (excludedSubfolders.includes(sub.id)) continue;
    const totals = computeZipNodeTotals(sub, excludedSubfolders);
    files += totals.files;
    size += totals.size;
  }
  return { files, size };
}

export default function DocumentsPartagesPage() {
  const isMobile = useIsMobile();
  const { isReadOnly, isOwner } = useSubscriptionAccess();
  const readOnlyTooltip = isReadOnly
    ? isOwner
      ? "Mode lecture seule · Renouvelez votre abonnement"
      : "Mode lecture seule · Contactez l'administrateur"
    : undefined;
  // Droits du rôle (tout autorisé tant que la grille n'est pas chargée)
  const { canDo, isReady } = useMyPermissions();
  // Importer des fichiers, créer des dossiers = « create »
  const canCreateSharedDocuments =
    !isReady || canDo("sharedDocuments", "create");
  // Renommer, déplacer, tags, visibilité, restaurer = « edit »
  const canEditSharedDocuments = !isReady || canDo("sharedDocuments", "edit");
  const canDeleteSharedDocuments =
    !isReady || canDo("sharedDocuments", "delete");
  // Corbeille : sélection et menu utiles pour restaurer ou supprimer
  const canManageTrash = canEditSharedDocuments || canDeleteSharedDocuments;
  // « Transférer » crée un transfert de fichiers (module fileTransfers)
  const canCreateFileTransfers = !isReady || canDo("fileTransfers", "create");
  // Accès clients : l'adresse ouvre des dossiers sans compte Newbi. En
  // accès anticipé : seulement pour les espaces qui y ont accès
  const { isEnabled: isFeatureEnabled } = useWorkspaceFeatures();
  const canShareFolders =
    isReady &&
    canDo("sharedDocuments", "share") &&
    isFeatureEnabled("documentShares");
  // null : fenêtre fermée ; { folderId } : ouverte (depuis un dossier ou non)
  const [clientAccess, setClientAccess] = useState(null);
  const { shares: documentShares } = useDocumentShares({
    enabled: canShareFolders,
  });
  const linkedFolderIds = useMemo(
    () =>
      new Set(
        documentShares
          .filter((share) => share.isActive)
          .flatMap((share) =>
            share.folders
              .filter((folder) => folder.available)
              .map((folder) => folder.id),
          ),
      ),
    [documentShares],
  );
  const pendingAccessRequests = documentShares.reduce(
    (total, share) => total + share.pendingRequestsCount,
    0,
  );
  // Les automatisations de classement relèvent de l'action « edit »
  const canEditAutomations = canEditSharedDocuments;
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // États
  const [selectedFolder, setSelectedFolder] = useState(null); // null = "Documents à classer"
  const [selectedDocuments, setSelectedDocuments] = useState([]);
  const [selectedFolders, setSelectedFolders] = useState([]);
  const [highlightedFolderId, setHighlightedFolderId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  // Bouton « Aa » : recherche exacte (majuscules et accents respectés)
  const [searchExact, setSearchExact] = useState(false);
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("documents-partages-viewMode") || "list";
    }
    return "list";
  }); // "list" ou "grid"
  const [isUploading, setIsUploading] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [showAutomationsModal, setShowAutomationsModal] = useState(false);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  // Sidebar resize
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("documents-partages-sidebarWidth");
      return saved ? parseInt(saved, 10) : 256;
    }
    return 256;
  });
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef(null);

  // Tri - avec persistance localStorage
  const [sortBy, setSortBy] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("documents-partages-sortBy") || "createdAt";
    }
    return "createdAt";
  });
  const [sortOrder, setSortOrder] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("documents-partages-sortOrder") || "desc";
    }
    return "desc";
  });

  // Persister les préférences de tri
  useEffect(() => {
    localStorage.setItem("documents-partages-sortBy", sortBy);
    localStorage.setItem("documents-partages-sortOrder", sortOrder);
  }, [sortBy, sortOrder]);

  // Persister le mode d'affichage
  useEffect(() => {
    localStorage.setItem("documents-partages-viewMode", viewMode);
  }, [viewMode]);

  // Persister la largeur de la sidebar
  useEffect(() => {
    localStorage.setItem(
      "documents-partages-sidebarWidth",
      sidebarWidth.toString(),
    );
  }, [sidebarWidth]);

  // Gestionnaire de redimensionnement de la sidebar
  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isResizing) return;

      const newWidth =
        e.clientX - (sidebarRef.current?.getBoundingClientRect().left || 0);
      // Contraintes min/max
      const constrainedWidth = Math.min(Math.max(newWidth, 200), 500);
      setSidebarWidth(constrainedWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    if (isResizing) {
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  // Filtres avancés
  const [filterFileType, setFilterFileType] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [filterMinSize, setFilterMinSize] = useState("");
  const [filterMaxSize, setFilterMaxSize] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterTags, setFilterTags] = useState([]);

  // Vérifier si des filtres sont actifs
  const hasActiveFilters =
    filterFileType ||
    filterDateFrom ||
    filterDateTo ||
    filterMinSize ||
    filterMaxSize ||
    filterStatus ||
    filterTags.length > 0;

  // Fonction pour réinitialiser les filtres
  const clearFilters = () => {
    setFilterFileType("");
    setFilterDateFrom("");
    setFilterDateTo("");
    setFilterMinSize("");
    setFilterMaxSize("");
    setFilterStatus("");
    setFilterTags([]);
  };

  // Upload progress
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingFiles, setUploadingFiles] = useState([]);
  const [totalFilesToUpload, setTotalFilesToUpload] = useState(0);

  // Modals
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  // Documents ciblés par le déplacement, capturés à l'ouverture de la modale.
  // Évite de dépendre de `selectedDocuments` au moment du clic sur le dossier :
  // certains déclencheurs (menu "..." sur une ligne) voient leur sélection
  // togglée juste après par le onClick de la ligne (batching React 18), ce qui
  // vidait `selectedDocuments` et faisait échouer le déplacement ("0 déplacé").
  const [moveDocIds, setMoveDocIds] = useState([]);
  // Dossier de destination choisi dans la fenêtre « Déplacer vers »
  // (undefined = aucun choix, null = « Documents à classer »)
  const [moveTarget, setMoveTarget] = useState(undefined);
  // Création d'un dossier depuis la fenêtre de déplacement
  const [moveNewFolderOpen, setMoveNewFolderOpen] = useState(false);
  const [moveNewFolderName, setMoveNewFolderName] = useState("");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showDeleteFolderModal, setShowDeleteFolderModal] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState(null);
  const [multiDeletePending, setMultiDeletePending] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderVisibility, setNewFolderVisibility] = useState("public");
  const [newFolderAllowedUserIds, setNewFolderAllowedUserIds] = useState([]);

  // Visibilité (édition)
  const [showVisibilityModal, setShowVisibilityModal] = useState(false);
  const [folderToEditVisibility, setFolderToEditVisibility] = useState(null);
  const [editVisibility, setEditVisibility] = useState("public");
  const [editAllowedUserIds, setEditAllowedUserIds] = useState([]);

  // Renommage
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [itemToRename, setItemToRename] = useState(null); // { id, name, type: 'folder' | 'document' }
  const [newName, setNewName] = useState("");

  // Document details panel
  const [showDetailsPanel, setShowDetailsPanel] = useState(false);
  const [selectedDocumentDetails, setSelectedDocumentDetails] = useState(null);
  const [newTag, setNewTag] = useState("");

  // Transfert depuis documents partagés
  const [showTransferModal, setShowTransferModal] = useState(false);
  // Quand un transfert est lancé depuis le menu "..." d'un document précis,
  // on stocke l'objet doc ici pour le passer directement à la modal sans
  // dépendre de l'état `selectedDocuments` ni de la liste `documents`.
  const [transferOverrideDocs, setTransferOverrideDocs] = useState(null);
  const [showTransferSuccessDialog, setShowTransferSuccessDialog] =
    useState(false);
  const [transferLink, setTransferLink] = useState("");
  const [showDuplicateBanner, setShowDuplicateBanner] = useState(true);
  const [showDuplicatesModal, setShowDuplicatesModal] = useState(false);

  // Debounced search
  const debouncedSearch = useDebouncedValue(searchQuery, 300);

  // Corbeille (Trash)
  const [showTrash, setShowTrash] = useState(false);
  const [selectedTrashDocuments, setSelectedTrashDocuments] = useState([]);
  const [selectedTrashFolders, setSelectedTrashFolders] = useState([]);
  const [showEmptyTrashModal, setShowEmptyTrashModal] = useState(false);
  const [showPermanentDeleteModal, setShowPermanentDeleteModal] =
    useState(false);
  const [expandedTrashFolders, setExpandedTrashFolders] = useState([]);

  // Hooks
  // Documents du dossier sélectionné (pour la zone de droite)
  const {
    documents,
    total: totalDocuments,
    hasMore,
    loading: docsLoading,
    isInitialLoading: docsInitialLoading,
    isRefetching: docsRefetching,
    refetch: refetchDocs,
    loadMore,
  } = useSharedDocuments({
    folderId: selectedFolder,
    search: debouncedSearch || undefined,
    searchExact,
    sortBy,
    sortOrder,
    // Filtres avancés
    fileType: filterFileType || undefined,
    dateFrom: filterDateFrom || undefined,
    dateTo: filterDateTo || undefined,
    minSize: filterMinSize ? parseInt(filterMinSize) * 1024 : undefined, // Convertir KB en bytes
    maxSize: filterMaxSize ? parseInt(filterMaxSize) * 1024 : undefined,
    status: filterStatus || undefined,
    tags: filterTags.length > 0 ? filterTags : undefined,
  });

  // Tous les documents (pour le tree). L'arbre n'a pas de bouton « charger
  // plus » : il doit donc récupérer tous les documents en une fois. La requête
  // par défaut était plafonnée à 50, ce qui masquait les documents les plus
  // anciens (au-delà de la 1re page) dans l'arbre. On demande une grande page,
  // puis on draine les éventuelles pages suivantes pour vraiment tout afficher.
  const {
    documents: allDocuments,
    loading: allDocsLoading,
    isInitialLoading: allDocsInitialLoading,
    hasMore: allDocsHasMore,
    loadMore: loadMoreAllDocs,
    refetch: refetchAllDocs,
  } = useSharedDocuments({ limit: 1000 });

  // Filet de sécurité au cas (rare) où il y aurait plus de 1000 documents :
  // on charge automatiquement les pages restantes, sans bouton.
  useEffect(() => {
    if (allDocsHasMore && !allDocsLoading) {
      loadMoreAllDocs();
    }
  }, [allDocsHasMore, allDocsLoading, loadMoreAllDocs]);

  // L'arbre de gauche (tous les fichiers) a des variables fixes : il ne se
  // relance jamais tout seul. Les automatisations s'exécutant côté serveur
  // (sans déclencheur frontend), un document fraîchement classé apparaît dans
  // la vue dossier (qui se refetch au changement de folderId) mais pas dans
  // l'arbre. On resynchronise l'arbre à chaque navigation de dossier.
  const isFirstFolderNav = useRef(true);
  useEffect(() => {
    if (isFirstFolderNav.current) {
      isFirstFolderNav.current = false;
      return; // la requête initiale se charge déjà toute seule
    }
    refetchAllDocs();
  }, [selectedFolder, refetchAllDocs]);

  const {
    folders,
    loading: foldersLoading,
    isInitialLoading: foldersInitialLoading,
    isRefetching: foldersRefetching,
    refetch: refetchFolders,
  } = useSharedFolders();

  // documentsCount des dossiers est calculé côté serveur (cache-and-network)
  // et ne se rafraîchit pas tout seul. Sans ça, déplacer/classer un fichier
  // laisse les cartes de sous-dossiers sur un compteur figé (ex. « 0 fichier »
  // alors que le dossier en contient). On resynchronise à chaque navigation.
  const isFirstFolderCountSync = useRef(true);
  useEffect(() => {
    if (isFirstFolderCountSync.current) {
      isFirstFolderCountSync.current = false;
      return; // la requête initiale se charge déjà toute seule
    }
    refetchFolders();
  }, [selectedFolder, refetchFolders]);

  // Navigation dossier <-> historique navigateur : permet de revenir au
  // dossier précédent avec le bouton « précédent » ou le swipe à deux doigts
  // (qui déclenchent un popstate). On stocke le dossier courant dans
  // history.state sans toucher à l'URL, en préservant l'état du router Next.
  const historyInitRef = useRef(false);
  const skipHistoryPushRef = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const baseState = window.history.state || {};
    if (!historyInitRef.current) {
      // Première fois : on ancre le dossier courant sur l'entrée existante
      historyInitRef.current = true;
      window.history.replaceState(
        { ...baseState, sharedFolderId: selectedFolder },
        "",
      );
      return;
    }
    if (skipHistoryPushRef.current) {
      // Changement déclenché par un retour/avance : ne pas ré-empiler
      skipHistoryPushRef.current = false;
      return;
    }
    window.history.pushState(
      { ...baseState, sharedFolderId: selectedFolder },
      "",
    );
  }, [selectedFolder]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = (event) => {
      const state = event.state;
      // N'agir que sur nos propres entrées d'historique
      if (!state || !("sharedFolderId" in state)) return;
      skipHistoryPushRef.current = true;
      setShowTrash(false);
      setSelectedFolder(state.sharedFolderId ?? null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const { stats, loading: statsLoading } = useSharedDocumentsStats();
  const { upload, loading: uploadLoading } = useUploadSharedDocument();
  const { move, loading: moveLoading } = useMoveSharedDocuments();
  const { deleteDocuments, loading: deleteLoading } =
    useDeleteSharedDocuments();
  const { create: createFolder, loading: createFolderLoading } =
    useCreateSharedFolder();
  const { deleteFolder, loading: deleteFolderLoading } =
    useDeleteSharedFolder();
  const { updateVisibility, loading: updateVisibilityLoading } =
    useUpdateFolderVisibility();
  const { rename: renameDocument, loading: renameDocLoading } =
    useRenameSharedDocument();
  const { rename: renameFolder, loading: renameFolderLoading } =
    useRenameSharedFolder();
  const { update: updateDocument, loading: updateDocLoading } =
    useUpdateSharedDocument();
  const { moveFolder, loading: moveFolderLoading } = useMoveSharedFolder();
  const {
    downloadFile,
    getPreviewUrl,
    loading: downloadFileLoading,
  } = useDownloadFile();
  const { downloadFolder, loading: downloadFolderLoading } =
    useDownloadFolder();
  const { downloadSelection, loading: downloadSelectionLoading } =
    useDownloadSelection();
  const { fetchSelectionInfo, loading: selectionInfoLoading } =
    useSelectionInfo();
  const {
    createDefaultFolders,
    isCreating: isCreatingDefaultFolders,
    workspaceId,
  } = useCreateDefaultFolders();

  // Hooks pour la corbeille
  const {
    documents: trashDocuments,
    folders: trashFolders,
    totalDocuments: trashTotalDocuments,
    totalFolders: trashTotalFolders,
    totalSize: trashTotalSize,
    loading: trashLoading,
    isInitialLoading: trashInitialLoading,
    refetch: refetchTrash,
  } = useTrashItems();
  const { restore: restoreFromTrash, loading: restoreLoading } =
    useRestoreFromTrash();
  const { emptyTrash, loading: emptyTrashLoading } = useEmptyTrash();
  const {
    permanentlyDelete: permanentlyDeleteDocs,
    loading: permanentDeleteDocsLoading,
  } = usePermanentlyDeleteDocuments();
  const {
    permanentlyDelete: permanentlyDeleteFolders,
    loading: permanentDeleteFoldersLoading,
  } = usePermanentlyDeleteFolders();
  const { bulkUpdateTags, loading: bulkTagsLoading } = useBulkUpdateTags();
  const { tags: workspaceTags } = useDocumentTags();

  // Temps réel : un document/dossier du workspace a changé (upload, déplacement,
  // suppression, ou classement automatique via une automatisation côté serveur).
  // On rafraîchit toutes les listes — l'arbre de gauche ne se relançant jamais
  // seul, c'est ce qui permet de voir le doc classé apparaître sans navigation.
  // Debounce léger : une automatisation peut créer plusieurs docs (rafale d'events).
  const sharedDocsRefreshTimer = useRef(null);
  useEffect(() => {
    return () => {
      if (sharedDocsRefreshTimer.current) {
        clearTimeout(sharedDocsRefreshTimer.current);
      }
    };
  }, []);
  useSubscription(SHARED_DOCUMENTS_CHANGED_SUBSCRIPTION, {
    variables: { workspaceId },
    skip: !workspaceId,
    onData: () => {
      if (sharedDocsRefreshTimer.current) {
        clearTimeout(sharedDocsRefreshTimer.current);
      }
      sharedDocsRefreshTimer.current = setTimeout(() => {
        refetchDocs();
        refetchAllDocs();
        refetchFolders();
        refetchTrash();
      }, 400);
    },
  });

  // Automatisations (pour le badge du bouton)
  const { automations: documentAutomations } =
    useDocumentAutomations(workspaceId);
  const activeAutomationsCount = useMemo(
    () => documentAutomations?.filter((a) => a.isActive).length || 0,
    [documentAutomations],
  );

  // État pour la gestion des tags en masse
  const [showBulkTagsModal, setShowBulkTagsModal] = useState(false);
  const [bulkTagsToAdd, setBulkTagsToAdd] = useState([]);
  const [bulkTagsToRemove, setBulkTagsToRemove] = useState([]);

  // État pour la prévisualisation de documents
  const [previewDocument, setPreviewDocument] = useState(null);

  // Vérifier si un document peut être prévisualisé
  const canPreview = (doc) => {
    if (!doc) return false;
    const mimeType = doc.mimeType || "";
    return (
      mimeType.startsWith("image/") ||
      mimeType.startsWith("video/") ||
      mimeType === "application/pdf"
    );
  };

  // Créer les dossiers par défaut si aucun dossier n'existe
  // Utiliser un ref pour éviter les race conditions (mise à jour synchrone)
  const defaultFoldersInitiatedRef = useRef(false);

  useEffect(() => {
    const initDefaultFolders = async () => {
      // Ne créer les dossiers par défaut que si:
      // 1. workspaceId est disponible
      // 2. Les dossiers ont été chargés (pas en loading initial)
      // 3. On n'a pas déjà initié la création (ref synchrone)
      // 4. Le rôle permet de créer des dossiers (grille chargée)
      if (
        isReady &&
        canCreateSharedDocuments &&
        workspaceId &&
        !foldersInitialLoading &&
        !defaultFoldersInitiatedRef.current &&
        !isCreatingDefaultFolders
      ) {
        // Marquer immédiatement comme initié (évite les race conditions)
        defaultFoldersInitiatedRef.current = true;
        // Passer les noms des dossiers existants pour éviter les doublons
        const existingNames = folders.map((f) => f.name);
        const created = await createDefaultFolders(existingNames);
        if (created.length > 0) {
          refetchFolders();
        }
      }
    };

    initDefaultFolders();
  }, [
    isReady,
    canCreateSharedDocuments,
    workspaceId,
    foldersInitialLoading,
    folders,
    isCreatingDefaultFolders,
    createDefaultFolders,
    refetchFolders,
  ]);

  // Les documents sont déjà filtrés côté serveur via debouncedSearch
  // On utilise directement les documents retournés par l'API
  const filteredDocuments = documents;

  // Détection des doublons :
  // - Priorité au hash SHA-256 du contenu (identifie un doublon exact peu importe le nom)
  // - Fallback nom + taille + mime pour les anciens documents sans hash
  const duplicateGroups = useMemo(() => {
    const groups = {};
    filteredDocuments.forEach((doc) => {
      const key = doc.fileHash
        ? `hash:${doc.fileHash}`
        : `meta:${(doc.originalName || doc.name || "").trim().toLowerCase()}_${doc.fileSize}_${doc.mimeType || doc.fileExtension}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(doc);
    });
    return Object.values(groups).filter((group) => group.length > 1);
  }, [filteredDocuments]);

  const duplicateDocIds = useMemo(() => {
    const ids = new Set();
    duplicateGroups.forEach((group) => {
      group.forEach((doc) => ids.add(doc.id));
    });
    return ids;
  }, [duplicateGroups]);

  const duplicateCount = useMemo(() => {
    return duplicateGroups.reduce((acc, group) => acc + group.length - 1, 0);
  }, [duplicateGroups]);

  // Détection des doublons sur TOUS les documents (tous dossiers confondus)
  // Même logique : hash en priorité, fallback métadonnées
  const allDuplicateGroups = useMemo(() => {
    const groups = {};
    allDocuments.forEach((doc) => {
      const key = doc.fileHash
        ? `hash:${doc.fileHash}`
        : `meta:${(doc.originalName || doc.name || "").trim().toLowerCase()}_${doc.fileSize}_${doc.mimeType || doc.fileExtension}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(doc);
    });
    return Object.values(groups).filter((group) => group.length > 1);
  }, [allDocuments]);

  const allDuplicateCount = useMemo(() => {
    return allDuplicateGroups.reduce((acc, group) => acc + group.length - 1, 0);
  }, [allDuplicateGroups]);

  const getFolderName = useCallback(
    (folderId) => {
      if (!folderId) return "Documents à classer";
      const folder = folders.find((f) => f.id === folderId);
      return folder?.name || "Dossier inconnu";
    },
    [folders],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't trigger if user is typing in an input
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.isContentEditable
      ) {
        return;
      }

      // Delete key - delete selected documents (si le rôle le permet)
      if (
        e.key === "Delete" &&
        selectedDocuments.length > 0 &&
        canDeleteSharedDocuments
      ) {
        e.preventDefault();
        setShowDeleteModal(true);
      }

      // Escape - clear selection or close panels
      if (e.key === "Escape") {
        if (showDetailsPanel) {
          setShowDetailsPanel(false);
          setSelectedDocumentDetails(null);
        } else if (selectedDocuments.length > 0 || selectedFolders.length > 0) {
          setSelectedDocuments([]);
          setSelectedFolders([]);
        }
      }

      // Ctrl/Cmd + A - select all documents
      if ((e.ctrlKey || e.metaKey) && e.key === "a") {
        e.preventDefault();
        if (filteredDocuments.length > 0) {
          setSelectedDocuments(filteredDocuments.map((doc) => doc.id));
        }
      }

      // Ctrl/Cmd + F - focus search
      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        document.querySelector('input[placeholder="Rechercher..."]')?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    selectedDocuments,
    selectedFolders,
    filteredDocuments,
    showDetailsPanel,
    canDeleteSharedDocuments,
  ]);

  // Compter les documents "à classer"
  const pendingCount = stats?.pendingDocuments || 0;

  // État pour le parent du nouveau dossier
  const [newFolderParentId, setNewFolderParentId] = useState(null);
  // Choix de l'emplacement du nouveau dossier (arbre dépliable dans la modale)
  const [showParentPicker, setShowParentPicker] = useState(false);

  // Handler pour le déplacement de documents via drag & drop
  const handleTreeMove = useCallback(
    async (docIds, targetFolderId) => {
      try {
        await move(docIds, targetFolderId, { silent: true });
        refetchFolders();
        refetchAllDocs();
        refetchDocs();
      } catch (error) {
        console.error("Erreur déplacement document:", error);
      }
    },
    [move, refetchFolders, refetchAllDocs, refetchDocs],
  );

  // Handler pour le déplacement de dossiers via drag & drop
  const handleTreeMoveFolder = useCallback(
    async (folderId, targetParentId, { order } = {}) => {
      try {
        await moveFolder(folderId, targetParentId, { silent: true, order });
        refetchFolders();
        refetchAllDocs();
        refetchDocs();
      } catch (error) {
        console.error("Erreur déplacement dossier:", error);
      }
    },
    [moveFolder, refetchFolders, refetchAllDocs, refetchDocs],
  );

  // État pour le context menu du tree
  const [treeContextMenu, setTreeContextMenu] = useState(null);

  // ZIP download dialog
  const [showZipDialog, setShowZipDialog] = useState(false);
  const [zipSelectionInfo, setZipSelectionInfo] = useState(null);
  const [excludedSubfolders, setExcludedSubfolders] = useState([]);

  // Context menu for main content area
  const [contentContextMenu, setContentContextMenu] = useState(null);

  // Long-press for mobile
  const longPressTimerRef = useRef(null);
  const longPressTriggeredRef = useRef(false);

  // Gestion de l'upload avec progression
  const handleFileUpload = useCallback(
    async (files) => {
      if (!files || files.length === 0) return;

      const fileArray = Array.from(files);
      setIsUploading(true);
      setTotalFilesToUpload(fileArray.length);
      setUploadingFiles(fileArray.map((f) => f.name));
      setUploadProgress(0);

      try {
        for (let i = 0; i < fileArray.length; i++) {
          const file = fileArray[i];
          setUploadingFiles([file.name]);
          await upload(file, {
            folderId: selectedFolder,
          });
          // Update progress after each file
          setUploadProgress(Math.round(((i + 1) / fileArray.length) * 100));
        }
        refetchDocs();
        refetchAllDocs();
        refetchFolders();
      } catch (error) {
        console.error("Erreur upload:", error);
      } finally {
        // Reset after a short delay to show 100%
        setTimeout(() => {
          setIsUploading(false);
          setUploadProgress(0);
          setUploadingFiles([]);
          setTotalFilesToUpload(0);
        }, 500);
      }
    },
    [upload, selectedFolder, refetchDocs, refetchAllDocs, refetchFolders],
  );

  // Gestion de l'import de dossier avec création de la structure
  const handleFolderUpload = useCallback(
    async (files) => {
      if (!files || files.length === 0) return;

      const fileArray = Array.from(files);
      setIsUploading(true);
      setTotalFilesToUpload(fileArray.length);
      setUploadingFiles(fileArray.map((f) => f.name));
      setUploadProgress(0);

      try {
        // Extraire les chemins de dossiers uniques depuis webkitRelativePath
        // Ex: "MonDossier/sous-dossier/fichier.pdf" -> ["MonDossier", "MonDossier/sous-dossier"]
        const folderPaths = new Set();
        for (const file of fileArray) {
          const parts = file.webkitRelativePath.split("/");
          for (let i = 1; i < parts.length; i++) {
            folderPaths.add(parts.slice(0, i).join("/"));
          }
        }

        // Trier par profondeur pour créer les parents d'abord
        const sortedPaths = Array.from(folderPaths).sort(
          (a, b) => a.split("/").length - b.split("/").length,
        );

        // Créer les dossiers et stocker le mapping chemin -> id
        // Récupérer les dossiers existants pour éviter les doublons
        const { data: foldersData } = await refetchFolders();
        let existingFolders =
          foldersData?.sharedFolders?.folders || folders || [];

        const folderIdMap = {};
        for (const folderPath of sortedPaths) {
          const parts = folderPath.split("/");
          const folderName = parts[parts.length - 1];
          const parentPath =
            parts.length > 1 ? parts.slice(0, -1).join("/") : null;

          const parentId = parentPath
            ? folderIdMap[parentPath]
            : selectedFolder || null;

          // Vérifier si le dossier existe déjà
          const existing = existingFolders.find(
            (f) =>
              f.name === folderName &&
              (f.parentId || null) === (parentId || null),
          );

          if (existing) {
            folderIdMap[folderPath] = existing.id;
          } else {
            const folder = await createFolder(
              { name: folderName, parentId },
              { silent: true },
            );
            folderIdMap[folderPath] = folder.id;
            // Ajouter le nouveau dossier à la liste pour les sous-dossiers suivants
            existingFolders = [...existingFolders, { ...folder, parentId }];
          }
        }

        // Uploader chaque fichier dans son dossier correspondant
        for (let i = 0; i < fileArray.length; i++) {
          const file = fileArray[i];
          const parts = file.webkitRelativePath.split("/");
          const folderPath = parts.slice(0, -1).join("/");
          const folderId = folderIdMap[folderPath] || selectedFolder;

          setUploadingFiles([file.name]);
          await upload(file, { folderId });
          setUploadProgress(Math.round(((i + 1) / fileArray.length) * 100));
        }

        toast.success("Dossier importé avec succès");
        refetchDocs();
        refetchAllDocs();
        refetchFolders();

        // Mettre en surbrillance le dossier racine importé pour montrer où il se trouve
        const rootFolderPath = sortedPaths[0];
        const rootFolderId = folderIdMap[rootFolderPath];
        if (rootFolderId) {
          setHighlightedFolderId(rootFolderId);
          // Retirer la surbrillance après 4 secondes
          setTimeout(() => setHighlightedFolderId(null), 4000);
        }
      } catch (error) {
        console.error("Erreur upload dossier:", error);
      } finally {
        setTimeout(() => {
          setIsUploading(false);
          setUploadProgress(0);
          setUploadingFiles([]);
          setTotalFilesToUpload(0);
        }, 500);
      }
    },
    [
      upload,
      createFolder,
      selectedFolder,
      folders,
      refetchDocs,
      refetchAllDocs,
      refetchFolders,
    ],
  );

  // Gestion du drag & drop natif
  const handleDragOver = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      // Pas de zone de dépôt si l'import n'est pas autorisé
      if (isReadOnly || !canCreateSharedDocuments) return;
      setIsDragActive(true);
    },
    [isReadOnly, canCreateSharedDocuments],
  );

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragActive(false);
      if (isReadOnly || !canCreateSharedDocuments) return;
      const files = Array.from(e.dataTransfer.files);
      handleFileUpload(files);
    },
    [handleFileUpload, isReadOnly, canCreateSharedDocuments],
  );

  const handleFileInputChange = useCallback(
    (e) => {
      const files = Array.from(e.target.files);
      // Détecter si c'est un import de dossier via webkitRelativePath
      const isFolder =
        files.length > 0 &&
        files[0].webkitRelativePath &&
        files[0].webkitRelativePath.includes("/");
      if (isFolder) {
        handleFolderUpload(files);
      } else {
        handleFileUpload(files);
      }
      e.target.value = ""; // Reset input
    },
    [handleFileUpload, handleFolderUpload],
  );

  const openFileDialog = () => {
    fileInputRef.current?.click();
  };

  // Sélection de documents
  const lastSelectedIndexRef = useRef(null);

  const toggleDocumentSelection = (docId) => {
    setSelectedDocuments((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId],
    );
  };

  // Sélection avancée avec Shift+clic et Ctrl/Cmd+clic
  const handleDocumentClick = (docId, event) => {
    const currentIndex = filteredDocuments.findIndex((d) => d.id === docId);

    if (event.shiftKey && lastSelectedIndexRef.current !== null) {
      // Sélection par plage avec Shift
      const start = Math.min(lastSelectedIndexRef.current, currentIndex);
      const end = Math.max(lastSelectedIndexRef.current, currentIndex);
      const rangeIds = filteredDocuments.slice(start, end + 1).map((d) => d.id);

      setSelectedDocuments((prev) => {
        const newSelection = new Set(prev);
        rangeIds.forEach((id) => newSelection.add(id));
        return [...newSelection];
      });
    } else if (event.ctrlKey || event.metaKey) {
      // Toggle avec Ctrl/Cmd
      toggleDocumentSelection(docId);
      lastSelectedIndexRef.current = currentIndex;
    } else {
      // Clic simple - toggle (ajouter/retirer de la sélection)
      toggleDocumentSelection(docId);
      lastSelectedIndexRef.current = currentIndex;
    }
  };

  const toggleSelectAll = () => {
    if (selectedDocuments.length === filteredDocuments.length) {
      setSelectedDocuments([]);
    } else {
      setSelectedDocuments(filteredDocuments.map((doc) => doc.id));
    }
  };

  // Actions
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      const input = {
        name: newFolderName.trim(),
        parentId: newFolderParentId || null,
      };
      if (newFolderVisibility === "private") {
        input.visibility = "private";
        input.allowedUserIds = newFolderAllowedUserIds;
      }
      await createFolder(input);
      setNewFolderName("");
      setNewFolderParentId(null);
      setShowParentPicker(false);
      setNewFolderVisibility("public");
      setNewFolderAllowedUserIds([]);
      setShowNewFolderModal(false);
      refetchFolders();
      refetchDocs();
      refetchAllDocs();
    } catch (error) {
      console.error("Erreur création dossier:", error);
    }
  };

  // Ouvre la modale de déplacement en capturant tout de suite les documents
  // ciblés, indépendamment des mutations ultérieures de `selectedDocuments`.
  const openMoveModal = (ids) => {
    setMoveDocIds(ids);
    setMoveTarget(undefined);
    setMoveNewFolderOpen(false);
    setMoveNewFolderName("");
    setShowMoveModal(true);
  };

  // Crée un dossier depuis la fenêtre de déplacement, dans le dossier
  // sélectionné (ou à la racine), puis le sélectionne comme destination.
  const handleCreateFolderFromMove = async () => {
    const name = moveNewFolderName.trim();
    if (!name) return;
    try {
      const created = await createFolder({
        name,
        parentId: moveTarget || null,
      });
      setMoveNewFolderName("");
      setMoveNewFolderOpen(false);
      await refetchFolders();
      if (created?.id) setMoveTarget(created.id);
    } catch (error) {
      console.error("Erreur création dossier:", error);
    }
  };

  const handleMoveDocuments = async (targetFolderId) => {
    const idsToMove = moveDocIds.length > 0 ? moveDocIds : selectedDocuments;
    if (idsToMove.length === 0) {
      setShowMoveModal(false);
      return;
    }
    try {
      await move(idsToMove, targetFolderId);
      setSelectedDocuments([]);
      setMoveDocIds([]);
      setMoveTarget(undefined);
      setShowMoveModal(false);
      refetchDocs();
      refetchAllDocs();
      refetchFolders();
    } catch (error) {
      console.error("Erreur déplacement:", error);
    }
  };

  const handleDeleteDocuments = async () => {
    try {
      await deleteDocuments(selectedDocuments);
      setSelectedDocuments([]);
      setShowDeleteModal(false);
      refetchDocs();
      refetchAllDocs();
    } catch (error) {
      console.error("Erreur suppression:", error);
    }
  };

  const handleDeleteFolder = async () => {
    if (multiDeletePending) {
      try {
        // Only delete top-level folders — the backend cascades to subfolders,
        // so attempting to delete a descendant that's also selected would fail.
        const selectedSet = new Set(selectedFolders);
        const topLevelFolderIds = selectedFolders.filter((id) => {
          const folder = folders.find((f) => f.id === id);
          return !folder?.parentId || !selectedSet.has(folder.parentId);
        });

        const folderResults = await Promise.allSettled(
          topLevelFolderIds.map((id) => deleteFolder(id)),
        );
        // Only delete documents not inside a folder being deleted — those
        // are cascade-deleted by the backend.
        const allDeletedFolderIds = new Set(selectedFolders);
        const docsToDelete = selectedDocuments.filter((docId) => {
          const doc = allDocuments.find((d) => d.id === docId);
          return !doc?.folderId || !allDeletedFolderIds.has(doc.folderId);
        });
        if (docsToDelete.length > 0) {
          await deleteDocuments(docsToDelete).catch((err) => {
            console.error("Erreur suppression documents:", err);
          });
        }
        const failedFolders = folderResults.filter(
          (r) => r.status === "rejected",
        ).length;
        if (failedFolders > 0) {
          toast.error(
            `${failedFolders} dossier${failedFolders > 1 ? "s n'ont" : " n'a"} pas pu être supprimé${failedFolders > 1 ? "s" : ""}`,
          );
        }
        if (selectedFolder && selectedFolders.includes(selectedFolder)) {
          setSelectedFolder(null);
        }
        setSelectedFolders([]);
        setSelectedDocuments([]);
        setShowDeleteFolderModal(false);
        setMultiDeletePending(false);
        refetchFolders();
        refetchDocs();
        refetchAllDocs();
      } catch (error) {
        console.error("Erreur suppression multiple:", error);
      }
      return;
    }

    if (!folderToDelete) return;
    try {
      await deleteFolder(folderToDelete);
      if (selectedFolder === folderToDelete) {
        setSelectedFolder(null);
      }
      setFolderToDelete(null);
      setShowDeleteFolderModal(false);
      refetchFolders();
      refetchDocs();
      refetchAllDocs();
    } catch (error) {
      console.error("Erreur suppression dossier:", error);
    }
  };

  const handleRename = async () => {
    if (!itemToRename || !newName.trim()) return;
    try {
      if (itemToRename.type === "folder") {
        await renameFolder(itemToRename.id, newName.trim());
        refetchFolders();
        refetchAllDocs();
      } else {
        await renameDocument(itemToRename.id, newName.trim());
        refetchDocs();
        refetchAllDocs();
      }
      setShowRenameModal(false);
      setItemToRename(null);
      setNewName("");
    } catch (error) {
      console.error("Erreur renommage:", error);
    }
  };

  const handleDownload = (doc) => {
    downloadFile(doc);
  };

  // Folder selection toggle
  // Get all descendant folder IDs recursively
  const getDescendantFolderIds = useCallback(
    (parentId) => {
      const descendants = [];
      const children = folders.filter((f) => f.parentId === parentId);
      for (const child of children) {
        descendants.push(child.id);
        descendants.push(...getDescendantFolderIds(child.id));
      }
      return descendants;
    },
    [folders],
  );

  const toggleFolderSelection = useCallback(
    (folderId) => {
      const allFolderIds = [folderId, ...getDescendantFolderIds(folderId)];
      const folderIdSet = new Set(allFolderIds);

      // Find all documents inside these folders
      const docIdsInFolders = allDocuments
        .filter((d) => d.folderId && folderIdSet.has(d.folderId))
        .map((d) => d.id);

      setSelectedFolders((prev) => {
        const isSelected = prev.includes(folderId);
        if (isSelected) {
          const toRemove = new Set(allFolderIds);
          return prev.filter((id) => !toRemove.has(id));
        } else {
          const next = new Set(prev);
          allFolderIds.forEach((id) => next.add(id));
          return [...next];
        }
      });

      setSelectedDocuments((prev) => {
        const isSelected = selectedFolders.includes(folderId);
        if (isSelected) {
          // Uncheck: remove documents in these folders
          const toRemove = new Set(docIdsInFolders);
          return prev.filter((id) => !toRemove.has(id));
        } else {
          // Check: add documents in these folders
          const next = new Set(prev);
          docIdsInFolders.forEach((id) => next.add(id));
          return [...next];
        }
      });
    },
    [getDescendantFolderIds, allDocuments, selectedFolders],
  );

  // Check if any folders have subfolders
  const hasSubfolders = useCallback(
    (folderIds) => {
      return folderIds.some((folderId) =>
        folders.some((f) => f.parentId === folderId),
      );
    },
    [folders],
  );

  // Callback quand un transfert est créé depuis les documents partagés
  const handleTransferCreated = useCallback((shareLink, accessKey) => {
    const fullLink = `${window.location.origin}/transfer/${shareLink}?key=${accessKey}`;
    setTransferLink(fullLink);
    setShowTransferModal(false);
    setTransferOverrideDocs(null);
    setShowTransferSuccessDialog(true);
  }, []);

  const copyTransferLink = useCallback(() => {
    navigator.clipboard.writeText(transferLink);
    toast.success("Lien copié dans le presse-papier");
  }, [transferLink]);

  const openTransferLink = useCallback(() => {
    window.open(transferLink, "_blank");
  }, [transferLink]);

  // Normalise la sélection pour le ZIP : on ne garde que les dossiers
  // racines (les sous-dossiers sont inclus côté backend via l'arborescence)
  // et uniquement les documents qui ne sont dans aucun dossier sélectionné.
  // Sinon le backend reçoit des sous-dossiers à plat et des documents déjà
  // contenus dans les dossiers, qui apparaissent alors en « individuels ».
  const getZipSelection = useCallback(() => {
    const selectedSet = new Set(selectedFolders);
    const topLevelFolderIds = selectedFolders.filter((id) => {
      const folder = folders.find((f) => f.id === id);
      return !folder?.parentId || !selectedSet.has(folder.parentId);
    });
    const standaloneDocIds = selectedDocuments.filter((docId) => {
      const doc = allDocuments.find((d) => d.id === docId);
      return !doc?.folderId || !selectedSet.has(doc.folderId);
    });
    return { folderIds: topLevelFolderIds, documentIds: standaloneDocIds };
  }, [selectedFolders, selectedDocuments, folders, allDocuments]);

  // Open ZIP configuration dialog or download directly
  const handleZipDownload = useCallback(async () => {
    const { folderIds, documentIds: docIds } = getZipSelection();

    if (folderIds.length === 0 && docIds.length === 0) {
      toast.error("Aucun élément sélectionné");
      return;
    }

    // If there are folders with subfolders, show the dialog
    if (folderIds.length > 0 && hasSubfolders(folderIds)) {
      // Fetch info about the selection
      const info = await fetchSelectionInfo({ folderIds, documentIds: docIds });
      if (info) {
        setZipSelectionInfo(info);
        setExcludedSubfolders([]);
        setShowZipDialog(true);
      }
      return;
    }

    // Direct download without dialog
    await downloadSelection({ folderIds, documentIds: docIds });
  }, [getZipSelection, hasSubfolders, fetchSelectionInfo, downloadSelection]);

  // Execute ZIP download with exclusions
  const handleZipDownloadConfirm = useCallback(async () => {
    const { folderIds, documentIds } = getZipSelection();
    await downloadSelection({
      folderIds,
      documentIds,
      excludedFolderIds: excludedSubfolders,
    });
    setShowZipDialog(false);
    setZipSelectionInfo(null);
    setExcludedSubfolders([]);
  }, [getZipSelection, excludedSubfolders, downloadSelection]);

  // Toggle subfolder exclusion
  const toggleSubfolderExclusion = useCallback((subfolderId) => {
    setExcludedSubfolders((prev) =>
      prev.includes(subfolderId)
        ? prev.filter((id) => id !== subfolderId)
        : [...prev, subfolderId],
    );
  }, []);

  // Handle content area context menu
  const handleContentContextMenu = useCallback(
    (e) => {
      // Only show if there's a selection
      if (selectedFolders.length === 0 && selectedDocuments.length === 0)
        return;
      e.preventDefault();
      setContentContextMenu({ x: e.clientX, y: e.clientY });
    },
    [selectedFolders, selectedDocuments],
  );

  // Mobile long-press handlers
  const handleTouchStart = useCallback(
    (e) => {
      if (selectedFolders.length === 0 && selectedDocuments.length === 0)
        return;
      longPressTriggeredRef.current = false;
      longPressTimerRef.current = setTimeout(() => {
        longPressTriggeredRef.current = true;
        const touch = e.touches[0];
        setContentContextMenu({ x: touch.clientX, y: touch.clientY });
      }, 600);
    },
    [selectedFolders, selectedDocuments],
  );

  const handleTouchMove = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  // Close content context menu on click outside
  useEffect(() => {
    if (!contentContextMenu) return;
    const handleClick = () => setContentContextMenu(null);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, [contentContextMenu]);

  // Clear folder selection when navigating
  useEffect(() => {
    setSelectedFolders([]);
    setShowDuplicateBanner(true);
  }, [selectedFolder, showTrash]);

  // Total selection count (folders + documents)
  const totalSelectionCount = selectedFolders.length + selectedDocuments.length;

  // Open document details panel
  const handleOpenDetails = (doc) => {
    setSelectedDocumentDetails(doc);
    setShowDetailsPanel(true);
  };

  // === Tags du panneau « Détails » ===
  // Les ajouts/retraits s'enchaînent vite (la popup reste ouverte) : chaque
  // enregistrement envoie la liste complète des tags. Lancées en parallèle, les
  // requêtes pouvaient arriver dans le désordre et une liste périmée écrasait
  // la bonne (tag « perdu » après rechargement). On part donc toujours de la
  // dernière liste voulue (ref, à jour sans attendre le rendu) et on enregistre
  // les modifications l'une après l'autre.
  const detailsTagsRef = useRef({ docId: null, tags: [], saved: [] });
  const tagSaveChainRef = useRef(Promise.resolve());
  const pendingTagSavesRef = useRef(0);

  const applyDetailsTags = useCallback((docId, nextTags) => {
    detailsTagsRef.current = {
      ...detailsTagsRef.current,
      docId,
      tags: nextTags,
    };
    setSelectedDocumentDetails((prev) =>
      prev && prev.id === docId ? { ...prev, tags: nextTags } : prev,
    );
  }, []);

  const saveDetailsTags = useCallback(
    (docId, nextTags) => {
      applyDetailsTags(docId, nextTags);
      pendingTagSavesRef.current += 1;
      tagSaveChainRef.current = tagSaveChainRef.current
        .then(async () => {
          // Une modification plus récente est en file : elle enverra la liste
          // finale, inutile d'envoyer celle-ci.
          const latest = detailsTagsRef.current;
          if (pendingTagSavesRef.current > 1 && latest.docId === docId) return;
          const tags = latest.docId === docId ? latest.tags : nextTags;
          try {
            await updateDocument(docId, { tags });
            if (detailsTagsRef.current.docId === docId) {
              detailsTagsRef.current.saved = tags;
            }
          } catch (error) {
            // Échec : revenir au dernier état enregistré
            console.error("Erreur enregistrement tags:", error);
            if (
              detailsTagsRef.current.docId === docId &&
              pendingTagSavesRef.current === 1
            ) {
              applyDetailsTags(docId, detailsTagsRef.current.saved);
            }
          }
        })
        .finally(() => {
          pendingTagSavesRef.current -= 1;
          if (pendingTagSavesRef.current === 0) {
            refetchDocs();
            refetchAllDocs();
          }
        });
    },
    [applyDetailsTags, updateDocument, refetchDocs, refetchAllDocs],
  );

  // Ouverture du panneau : repartir des tags du document affiché
  useEffect(() => {
    if (!selectedDocumentDetails) return;
    if (detailsTagsRef.current.docId !== selectedDocumentDetails.id) {
      const tags = selectedDocumentDetails.tags || [];
      detailsTagsRef.current = {
        docId: selectedDocumentDetails.id,
        tags,
        saved: tags,
      };
    }
  }, [selectedDocumentDetails]);

  // Les tags du document ont changé ailleurs (renommage ou suppression dans
  // « Gérer », tags en masse, temps réel) : resynchroniser le panneau, sauf
  // pendant un enregistrement en cours.
  const detailsDocId = selectedDocumentDetails?.id;
  useEffect(() => {
    if (!detailsDocId || pendingTagSavesRef.current > 0) return;
    const fresh =
      documents.find((d) => d.id === detailsDocId) ||
      allDocuments.find((d) => d.id === detailsDocId);
    if (!fresh || !Array.isArray(fresh.tags)) return;
    const current = detailsTagsRef.current.tags || [];
    const same =
      current.length === fresh.tags.length &&
      current.every((t, idx) => t === fresh.tags[idx]);
    if (same) return;
    detailsTagsRef.current = {
      docId: detailsDocId,
      tags: fresh.tags,
      saved: fresh.tags,
    };
    setSelectedDocumentDetails((prev) =>
      prev && prev.id === detailsDocId ? { ...prev, tags: fresh.tags } : prev,
    );
  }, [documents, allDocuments, detailsDocId]);

  // Add tag to document (accepte un nom explicite, sinon l'état `newTag`)
  const handleAddTag = async (tagName) => {
    const tag = (typeof tagName === "string" ? tagName : newTag).trim();
    if (!tag || !selectedDocumentDetails) return;
    const docId = selectedDocumentDetails.id;
    const currentTags =
      detailsTagsRef.current.docId === docId
        ? detailsTagsRef.current.tags
        : selectedDocumentDetails.tags || [];
    if (currentTags.includes(tag)) {
      toast.error("Ce tag existe déjà");
      return;
    }
    setNewTag("");
    saveDetailsTags(docId, [...currentTags, tag]);
  };

  // Remove tag from document
  const handleRemoveTag = async (tagToRemove) => {
    if (!selectedDocumentDetails) return;
    const docId = selectedDocumentDetails.id;
    const currentTags =
      detailsTagsRef.current.docId === docId
        ? detailsTagsRef.current.tags
        : selectedDocumentDetails.tags || [];
    if (!currentTags.includes(tagToRemove)) return;
    saveDetailsTags(
      docId,
      currentTags.filter((t) => t !== tagToRemove),
    );
  };

  // Après un renommage / une suppression de tag dans « Gérer » : recharger les
  // listes (leurs variables ne correspondent pas aux refetch du hook).
  const handleTagsRegistryChanged = useCallback(() => {
    refetchDocs();
    refetchAllDocs();
  }, [refetchDocs, refetchAllDocs]);

  // === Trash operations ===
  const handleRestoreItems = async (overrides) => {
    // Les setState étant asynchrones, on accepte des IDs explicites pour la
    // restauration depuis le menu "..." (sinon on lirait l'ancien state vide).
    const documentIds = overrides?.documentIds ?? selectedTrashDocuments;
    const folderIds = overrides?.folderIds ?? selectedTrashFolders;
    try {
      await restoreFromTrash({
        documentIds,
        folderIds,
      });
      setSelectedTrashDocuments([]);
      setSelectedTrashFolders([]);
      refetchDocs();
      refetchAllDocs();
      refetchFolders();
    } catch (error) {
      console.error("Erreur restauration:", error);
    }
  };

  const handleEmptyTrash = async () => {
    try {
      await emptyTrash();
      setShowEmptyTrashModal(false);
      setSelectedTrashDocuments([]);
      setSelectedTrashFolders([]);
    } catch (error) {
      console.error("Erreur vidage corbeille:", error);
    }
  };

  const handlePermanentDelete = async () => {
    try {
      if (selectedTrashDocuments.length > 0) {
        await permanentlyDeleteDocs(selectedTrashDocuments);
      }
      if (selectedTrashFolders.length > 0) {
        await permanentlyDeleteFolders(selectedTrashFolders);
      }
      setShowPermanentDeleteModal(false);
      setSelectedTrashDocuments([]);
      setSelectedTrashFolders([]);
    } catch (error) {
      console.error("Erreur suppression définitive:", error);
    }
  };

  const toggleTrashDocumentSelection = (docId) => {
    setSelectedTrashDocuments((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId],
    );
  };

  const toggleTrashFolderSelection = (folderId) => {
    setSelectedTrashFolders((prev) =>
      prev.includes(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId],
    );
  };

  const selectAllTrashItems = () => {
    const allFolderIds = trashFolders.map((f) => f.id);
    const orphanDocIds = orphanTrashDocuments.map((d) => d.id);
    if (
      selectedTrashDocuments.length === orphanDocIds.length &&
      selectedTrashFolders.length === allFolderIds.length
    ) {
      setSelectedTrashDocuments([]);
      setSelectedTrashFolders([]);
    } else {
      setSelectedTrashDocuments(orphanDocIds);
      setSelectedTrashFolders(allFolderIds);
    }
  };

  // Calculer le nombre d'éléments "racine" dans la corbeille (dossiers + documents orphelins)
  // Documents orphelins = documents dont le dossier parent n'est pas dans la corbeille
  const trashedFolderIds = useMemo(
    () => trashFolders.map((f) => f.id),
    [trashFolders],
  );

  const orphanTrashDocuments = useMemo(
    () =>
      trashDocuments.filter(
        (doc) =>
          !doc.originalFolderId ||
          !trashedFolderIds.includes(doc.originalFolderId),
      ),
    [trashDocuments, trashedFolderIds],
  );

  const getDocumentsInTrashFolder = useCallback(
    (folderId) =>
      trashDocuments.filter((doc) => doc.originalFolderId === folderId),
    [trashDocuments],
  );

  const trashItemsCount = trashFolders.length + orphanTrashDocuments.length;
  const selectedTrashCount =
    selectedTrashDocuments.length + selectedTrashFolders.length;

  const toggleTrashFolderExpanded = (folderId) => {
    setExpandedTrashFolders((prev) =>
      prev.includes(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId],
    );
  };

  // Nom du dossier sélectionné
  const selectedFolderData = useMemo(
    () => folders.find((f) => f.id === selectedFolder) || null,
    [folders, selectedFolder],
  );

  const selectedFolderName = useMemo(() => {
    if (selectedFolder === null) return "Documents à classer";
    const folder = folders.find((f) => f.id === selectedFolder);
    return folder?.name || "Dossier";
  }, [selectedFolder, folders]);

  // Breadcrumb - chemin du dossier sélectionné
  const breadcrumbPath = useMemo(() => {
    const path = [];

    if (selectedFolder === null) {
      return [{ id: null, name: "Documents à classer", isInbox: true }];
    }

    // Remonter la hiérarchie des dossiers
    let currentFolderId = selectedFolder;
    while (currentFolderId) {
      const folder = folders.find((f) => f.id === currentFolderId);
      if (folder) {
        path.unshift({ id: folder.id, name: folder.name, color: folder.color });
        currentFolderId = folder.parentId;
      } else {
        break;
      }
    }

    return path;
  }, [selectedFolder, folders]);

  // Sous-dossiers du dossier courant (affichés dans la zone de droite pour
  // permettre la navigation au clic, comme un explorateur de fichiers).
  // selectedFolder === null = "Documents à classer" : on n'y affiche que les
  // fichiers non classés, pas les dossiers (accessibles via l'explorateur).
  const currentSubfolders = useMemo(() => {
    if (selectedFolder === null) return [];
    return folders
      .filter((f) => (f.parentId || null) === selectedFolder)
      .sort(
        (a, b) =>
          (a.order ?? 0) - (b.order ?? 0) ||
          (a.name || "").localeCompare(b.name || ""),
      );
  }, [folders, selectedFolder]);

  // On masque les sous-dossiers pendant une recherche : les résultats sont
  // alors filtrés côté serveur sur les documents uniquement.
  const showSubfolders = !debouncedSearch && currentSubfolders.length > 0;

  // Nombre de sous-dossiers directs par dossier (pour afficher « X dossiers »
  // sur les cartes). Le nombre de fichiers vient de folder.documentsCount.
  const subfolderCountByParent = useMemo(() => {
    const counts = new Map();
    for (const f of folders) {
      const parent = f.parentId || null;
      counts.set(parent, (counts.get(parent) || 0) + 1);
    }
    return counts;
  }, [folders]);

  // Toggle sort
  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("desc");
    }
  };

  // Get sort icon
  const getSortIcon = (field) => {
    if (sortBy !== field)
      return <ArrowUpDown className="h-3 w-3 text-muted-foreground" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="h-3 w-3" />
    ) : (
      <ArrowDown className="h-3 w-3" />
    );
  };

  return (
    <>
      <div
        className="h-[calc(100vh-4rem)] flex flex-col overflow-hidden"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileInputChange}
          accept=".jpg,.jpeg,.png,.gif,.webp,.heic,.heif,.mp4,.webm,.mov,.avi,.mkv,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          webkitdirectory=""
          directory=""
          multiple
          onChange={handleFileInputChange}
          className="hidden"
        />

        {/* Header */}
        <div className="flex-shrink-0 border-b bg-background">
          <div className="px-3 py-3 sm:px-6 sm:py-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-lg sm:text-2xl font-medium truncate">
                  Documents partagés
                </h1>
              </div>
              {/* Actions masquées si le rôle ne permet pas de modifier */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                {canShareFolders && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="secondary"
                          size="icon"
                          className="relative"
                          aria-label={
                            pendingAccessRequests > 0
                              ? `Accès clients, ${pendingAccessRequests} demande(s) en attente`
                              : "Accès clients"
                          }
                          onClick={() =>
                            setClientAccess({
                              folderId: selectedFolderData?.id || null,
                            })
                          }
                        >
                          <Link2 className="h-4 w-4" strokeWidth={1.5} />
                          {pendingAccessRequests > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-[#5b50ff] text-white text-[10px] font-semibold">
                              {pendingAccessRequests}
                            </span>
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        className="bg-[#202020] text-white border-0"
                      >
                        <p>Accès clients</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {canEditAutomations && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant={
                            activeAutomationsCount > 0 ? "default" : "secondary"
                          }
                          size="icon"
                          className="relative"
                          style={
                            activeAutomationsCount > 0
                              ? { backgroundColor: "#5b50ff" }
                              : {}
                          }
                          disabled={isReadOnly}
                          title={readOnlyTooltip}
                          onClick={() =>
                            startTransition(() => setShowAutomationsModal(true))
                          }
                        >
                          <Zap className="h-4 w-4" strokeWidth={1.5} />
                          {activeAutomationsCount > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-white text-[#5b50ff] text-[10px] font-semibold shadow-sm border">
                              {activeAutomationsCount}
                            </span>
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        className="bg-[#202020] text-white border-0"
                      >
                        <p>Automatisations</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {canCreateSharedDocuments && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="secondary"
                          size="icon"
                          disabled={isReadOnly}
                          title={readOnlyTooltip}
                          onClick={() => {
                            // Créer dans le dossier courant (modifiable dans
                            // la modale) ; à la racine depuis la corbeille.
                            setNewFolderParentId(
                              showTrash ? null : selectedFolder,
                            );
                            setShowNewFolderModal(true);
                          }}
                        >
                          <FolderPlus className="h-4 w-4" strokeWidth={1.5} />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        className="bg-[#202020] text-white border-0"
                      >
                        <p>Nouveau dossier</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {canCreateSharedDocuments && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        disabled={isReadOnly || isUploading || uploadLoading}
                        title={readOnlyTooltip}
                        className="cursor-pointer font-normal bg-black text-white hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90 gap-1.5 sm:gap-2"
                      >
                        {isUploading || uploadLoading ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload size={16} aria-hidden="true" />
                        )}
                        <span className="hidden sm:inline">Importer</span>
                        <ChevronDown className="h-4 w-4 opacity-50 hidden sm:block" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={openFileDialog}>
                        <File className="h-4 w-4 mr-2" />
                        Importer des fichiers
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => folderInputRef.current?.click()}
                      >
                        <Folder className="h-4 w-4 mr-2" />
                        Importer un dossier
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>

            {/* Stats */}
            {/* <div className="flex items-center gap-6 mt-4 text-sm">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <FileText className="h-4 w-4" />
              <span>{stats?.totalDocuments || 0} document(s)</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Folder className="h-4 w-4" />
              <span>{stats?.totalFolders || 0} dossier(s)</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Archive className="h-4 w-4" />
              <span>{formatTotalSize(stats?.totalSize || 0)}</span>
            </div>
          </div> */}
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1 flex overflow-hidden min-h-0">
          {/* Mobile Sidebar - Sheet drawer */}
          {isMobile && (
            <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
              <SheetContent side="left" className="w-[280px] p-0 flex flex-col">
                <SheetTitle className="sr-only">
                  Explorateur de fichiers
                </SheetTitle>
                <div className="px-3 pr-12 h-14 border-b flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground/80 uppercase tracking-wide">
                    Explorateur
                  </span>
                  {canCreateSharedDocuments && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 opacity-60 hover:opacity-100"
                      onClick={() => {
                        setNewFolderParentId(selectedFolder);
                        setShowNewFolderModal(true);
                      }}
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto">
                  {foldersInitialLoading || allDocsInitialLoading ? (
                    <DocumentsTreeSkeleton />
                  ) : (
                    <div className="pt-2 pb-2">
                      <DraggableTree
                        folders={folders}
                        documents={allDocuments}
                        pendingCount={pendingCount}
                        selectedFolder={selectedFolder}
                        selectedFolders={selectedFolders}
                        highlightedFolderId={highlightedFolderId}
                        onToggleFolderSelection={toggleFolderSelection}
                        dragEnabled={canEditSharedDocuments}
                        linkedFolderIds={linkedFolderIds}
                        onMove={handleTreeMove}
                        onMoveFolder={handleTreeMoveFolder}
                        onSelectFolder={(folderId) => {
                          setSelectedFolder(folderId);
                          setShowTrash(false);
                          setMobileSidebarOpen(false);
                        }}
                        onSelectDocument={(docId) => {
                          setSelectedDocuments([docId]);
                          setMobileSidebarOpen(false);
                        }}
                        onContextMenu={(e, itemId, item) => {
                          e.preventDefault();
                          setTreeContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            itemId,
                            item,
                          });
                        }}
                      />
                    </div>
                  )}
                </div>
                {/* Corbeille button */}
                <div className="px-2 py-2 border-t">
                  <button
                    onClick={() => {
                      setShowTrash(true);
                      setSelectedFolder(null);
                      setMobileSidebarOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors",
                      showTrash
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    )}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Corbeille</span>
                    {trashItemsCount > 0 && (
                      <Badge
                        variant="secondary"
                        className="ml-auto font-normal h-5 px-1.5 text-xs"
                      >
                        {trashItemsCount}
                      </Badge>
                    )}
                  </button>
                </div>
              </SheetContent>
            </Sheet>
          )}

          {/* Desktop Sidebar - Tree avec Dossiers et Documents */}
          {!isMobile && (
            <div
              ref={sidebarRef}
              className="border-r bg-muted/20 flex-shrink-0 flex flex-col relative overflow-hidden min-h-0"
              style={{
                width: sidebarWidth,
                minWidth: sidebarWidth,
                maxWidth: sidebarWidth,
              }}
            >
              <div className="px-3 h-14 border-b flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground/80 uppercase tracking-wide">
                  Explorateur
                </span>
                {canCreateSharedDocuments && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 opacity-60 hover:opacity-100"
                    onClick={() => {
                      setNewFolderParentId(selectedFolder);
                      setShowNewFolderModal(true);
                    }}
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto">
                {foldersInitialLoading || allDocsInitialLoading ? (
                  <DocumentsTreeSkeleton />
                ) : (
                  <div className="pt-2 pb-2">
                    <DraggableTree
                      folders={folders}
                      documents={allDocuments}
                      pendingCount={pendingCount}
                      selectedFolder={selectedFolder}
                      selectedFolders={selectedFolders}
                      highlightedFolderId={highlightedFolderId}
                      onToggleFolderSelection={toggleFolderSelection}
                      dragEnabled={canEditSharedDocuments}
                      linkedFolderIds={linkedFolderIds}
                      onMove={handleTreeMove}
                      onMoveFolder={handleTreeMoveFolder}
                      onSelectFolder={(folderId) => {
                        setSelectedFolder(folderId);
                        setShowTrash(false);
                      }}
                      onSelectDocument={(docId) =>
                        setSelectedDocuments([docId])
                      }
                      onContextMenu={(e, itemId, item) => {
                        e.preventDefault();
                        setTreeContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          itemId,
                          item,
                        });
                      }}
                    />

                    {/* Context Menu for tree items - using DropdownMenu for programmatic control */}
                    {treeContextMenu && (
                      <DropdownMenu
                        open={!!treeContextMenu}
                        onOpenChange={(open) =>
                          !open && setTreeContextMenu(null)
                        }
                      >
                        <DropdownMenuTrigger asChild>
                          <div
                            style={{
                              position: "fixed",
                              left: treeContextMenu.x,
                              top: treeContextMenu.y,
                              width: 1,
                              height: 1,
                              pointerEvents: "none",
                            }}
                          />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" side="bottom">
                          {treeContextMenu.item.isFolder &&
                            !treeContextMenu.item.isInbox && (
                              <>
                                {canCreateSharedDocuments &&
                                  !(
                                    selectedFolders.includes(
                                      treeContextMenu.itemId,
                                    ) &&
                                    selectedFolders.length +
                                      selectedDocuments.length >
                                      1
                                  ) && (
                                    <DropdownMenuItem
                                      onClick={() => {
                                        setNewFolderParentId(
                                          treeContextMenu.itemId,
                                        );
                                        setShowNewFolderModal(true);
                                        setTreeContextMenu(null);
                                      }}
                                    >
                                      <FolderPlus className="size-4 mr-2" />
                                      Nouveau sous-dossier
                                    </DropdownMenuItem>
                                  )}
                                <DropdownMenuItem
                                  onClick={() => {
                                    const clickedId = treeContextMenu.itemId;
                                    const isMultiSelection =
                                      selectedFolders.includes(clickedId) &&
                                      selectedFolders.length +
                                        selectedDocuments.length >
                                        1;
                                    if (isMultiSelection) {
                                      setTreeContextMenu(null);
                                      handleZipDownload();
                                    } else {
                                      downloadFolder(
                                        clickedId,
                                        treeContextMenu.item.name,
                                      );
                                      setTreeContextMenu(null);
                                    }
                                  }}
                                  disabled={
                                    downloadFolderLoading ||
                                    downloadSelectionLoading ||
                                    selectionInfoLoading
                                  }
                                >
                                  <Download className="size-4 mr-2" />
                                  {(() => {
                                    const clickedId = treeContextMenu.itemId;
                                    const isMultiSelection =
                                      selectedFolders.includes(clickedId) &&
                                      selectedFolders.length +
                                        selectedDocuments.length >
                                        1;
                                    const count =
                                      selectedFolders.length +
                                      selectedDocuments.length;
                                    if (isMultiSelection) {
                                      return downloadSelectionLoading ||
                                        selectionInfoLoading
                                        ? "Préparation..."
                                        : `Télécharger en ZIP (${count})`;
                                    }
                                    return downloadFolderLoading
                                      ? "Téléchargement..."
                                      : "Télécharger en ZIP";
                                  })()}
                                </DropdownMenuItem>
                                {canShareFolders &&
                                  !(
                                    selectedFolders.includes(
                                      treeContextMenu.itemId,
                                    ) &&
                                    selectedFolders.length +
                                      selectedDocuments.length >
                                      1
                                  ) && (
                                    <DropdownMenuItem
                                      disabled={
                                        treeContextMenu.item.data
                                          ?.visibility === "private"
                                      }
                                      onClick={() => {
                                        setClientAccess({
                                          folderId: treeContextMenu.itemId,
                                        });
                                        setTreeContextMenu(null);
                                      }}
                                    >
                                      <Link2 className="size-4 mr-2" />
                                      {treeContextMenu.item.data?.visibility ===
                                      "private"
                                        ? "Partager au client (dossier privé)"
                                        : "Partager au client"}
                                    </DropdownMenuItem>
                                  )}
                                {canCreateFileTransfers && (
                                  <DropdownMenuItem
                                    onClick={() => {
                                      const clickedId = treeContextMenu.itemId;
                                      const isMultiSelection =
                                        selectedFolders.includes(clickedId) &&
                                        selectedFolders.length +
                                          selectedDocuments.length >
                                          1;
                                      if (isMultiSelection) {
                                        setShowTransferModal(true);
                                        setTreeContextMenu(null);
                                        return;
                                      }
                                      const allFolderIds = [
                                        clickedId,
                                        ...getDescendantFolderIds(clickedId),
                                      ];
                                      const folderIdSet = new Set(allFolderIds);
                                      const docIdsInFolders = allDocuments
                                        .filter(
                                          (d) =>
                                            d.folderId &&
                                            folderIdSet.has(d.folderId),
                                        )
                                        .map((d) => d.id);
                                      setSelectedFolders(allFolderIds);
                                      setSelectedDocuments(docIdsInFolders);
                                      setShowTransferModal(true);
                                      setTreeContextMenu(null);
                                    }}
                                  >
                                    <Send className="size-4 mr-2" />
                                    {(() => {
                                      const clickedId = treeContextMenu.itemId;
                                      const isMultiSelection =
                                        selectedFolders.includes(clickedId) &&
                                        selectedFolders.length +
                                          selectedDocuments.length >
                                          1;
                                      const count =
                                        selectedFolders.length +
                                        selectedDocuments.length;
                                      return isMultiSelection
                                        ? `Transférer (${count})`
                                        : "Transférer";
                                    })()}
                                  </DropdownMenuItem>
                                )}
                                {/* Gérer la visibilité */}
                                {canEditSharedDocuments &&
                                  treeContextMenu.item.data
                                    ?.canManageVisibility &&
                                  !(
                                    selectedFolders.includes(
                                      treeContextMenu.itemId,
                                    ) &&
                                    selectedFolders.length +
                                      selectedDocuments.length >
                                      1
                                  ) && (
                                    <DropdownMenuItem
                                      onClick={() => {
                                        const folder =
                                          treeContextMenu.item.data;
                                        setFolderToEditVisibility(folder);
                                        setEditVisibility(
                                          folder.visibility || "public",
                                        );
                                        setEditAllowedUserIds(
                                          folder.allowedUserIds || [],
                                        );
                                        setShowVisibilityModal(true);
                                        setTreeContextMenu(null);
                                      }}
                                    >
                                      {treeContextMenu.item.data?.visibility ===
                                      "private" ? (
                                        <Lock className="size-4 mr-2" />
                                      ) : (
                                        <Globe className="size-4 mr-2" />
                                      )}
                                      Gérer la visibilité
                                    </DropdownMenuItem>
                                  )}
                                {/* Séparateur seulement si Renommer ou Supprimer suit */}
                                {(canDeleteSharedDocuments ||
                                  (canEditSharedDocuments &&
                                    !(
                                      selectedFolders.includes(
                                        treeContextMenu.itemId,
                                      ) &&
                                      selectedFolders.length +
                                        selectedDocuments.length >
                                        1
                                    ))) && <DropdownMenuSeparator />}
                              </>
                            )}
                          {/* Renommer - pas pour inbox */}
                          {canEditSharedDocuments &&
                            !treeContextMenu.item.isInbox &&
                            !(
                              treeContextMenu.item.isFolder &&
                              selectedFolders.includes(
                                treeContextMenu.itemId,
                              ) &&
                              selectedFolders.length +
                                selectedDocuments.length >
                                1
                            ) && (
                              <DropdownMenuItem
                                onClick={() => {
                                  const isFolder =
                                    treeContextMenu.item.isFolder;
                                  const itemId = treeContextMenu.itemId;
                                  const id = isFolder
                                    ? itemId
                                    : itemId.replace("doc-", "");
                                  setItemToRename({
                                    id,
                                    name: treeContextMenu.item.name,
                                    type: isFolder ? "folder" : "document",
                                  });
                                  setNewName(treeContextMenu.item.name);
                                  setShowRenameModal(true);
                                  setTreeContextMenu(null);
                                }}
                              >
                                <Pencil className="size-4 mr-2" />
                                Renommer
                              </DropdownMenuItem>
                            )}
                          {!treeContextMenu.item.isFolder && (
                            <>
                              <DropdownMenuItem
                                onClick={() => {
                                  if (treeContextMenu.item.data) {
                                    handleDownload(treeContextMenu.item.data);
                                  }
                                  setTreeContextMenu(null);
                                }}
                              >
                                <Download className="size-4 mr-2" />
                                Télécharger
                              </DropdownMenuItem>
                              {canCreateFileTransfers && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    const docId =
                                      treeContextMenu.itemId.replace(
                                        "doc-",
                                        "",
                                      );
                                    setSelectedDocuments([docId]);
                                    setSelectedFolders([]);
                                    setShowTransferModal(true);
                                    setTreeContextMenu(null);
                                  }}
                                >
                                  <Send className="size-4 mr-2" />
                                  Transférer
                                </DropdownMenuItem>
                              )}
                            </>
                          )}
                          {/* Supprimer - pas pour inbox */}
                          {canDeleteSharedDocuments &&
                            !treeContextMenu.item.isInbox && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  variant="destructive"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (treeContextMenu.item.isFolder) {
                                      const clickedId = treeContextMenu.itemId;
                                      // If the right-clicked folder is part of
                                      // the multi-selection, delete all selected
                                      // folders. Otherwise just this one.
                                      if (
                                        selectedFolders.includes(clickedId) &&
                                        selectedFolders.length > 1
                                      ) {
                                        setMultiDeletePending(true);
                                        setFolderToDelete(null);
                                      } else {
                                        setMultiDeletePending(false);
                                        setFolderToDelete(clickedId);
                                      }
                                      setShowDeleteFolderModal(true);
                                    } else {
                                      const docId =
                                        treeContextMenu.itemId.replace(
                                          "doc-",
                                          "",
                                        );
                                      setSelectedDocuments([docId]);
                                      setShowDeleteModal(true);
                                    }
                                    setTreeContextMenu(null);
                                  }}
                                >
                                  <Trash2 className="size-4 mr-2" />
                                  {(() => {
                                    if (!treeContextMenu.item.isFolder)
                                      return "Supprimer";
                                    const clickedId = treeContextMenu.itemId;
                                    const isMultiSelection =
                                      selectedFolders.includes(clickedId) &&
                                      selectedFolders.length > 1;
                                    return isMultiSelection
                                      ? `Supprimer (${selectedFolders.length})`
                                      : "Supprimer";
                                  })()}
                                </DropdownMenuItem>
                              </>
                            )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                )}
              </div>

              {/* Corbeille button */}
              <div className="px-2 py-2 border-t">
                <button
                  onClick={() => {
                    setShowTrash(true);
                    setSelectedFolder(null);
                  }}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors",
                    showTrash
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Corbeille</span>
                  {trashItemsCount > 0 && (
                    <Badge
                      variant="secondary"
                      className="ml-auto font-normal h-5 px-1.5 text-xs"
                    >
                      {trashItemsCount}
                    </Badge>
                  )}
                </button>
              </div>

              {/* Resize handle */}
              <div
                className={cn(
                  "absolute right-0 top-0 bottom-0 w-[3px] cursor-col-resize hover:bg-primary/10 transition-colors",
                  isResizing && "bg-primary/20",
                )}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsResizing(true);
                }}
              />
            </div>
          )}

          {/* Content area */}
          <div
            className="flex-1 flex flex-col overflow-hidden min-h-0"
            onContextMenu={handleContentContextMenu}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Toolbar */}
            <div className="flex-shrink-0 px-2 sm:px-4 min-h-12 sm:min-h-14 border-b bg-background flex flex-col justify-center py-1.5 sm:py-2">
              {/* Upload Progress Bar */}
              {isUploading && !showTrash && (
                <div className="mb-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Upload en cours...{" "}
                      {uploadingFiles[0] && `(${uploadingFiles[0]})`}
                    </span>
                    <span className="font-medium">{uploadProgress}%</span>
                  </div>
                  <Progress value={uploadProgress} className="h-1.5" />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-4">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {/* Mobile sidebar toggle + separator */}
                  {isMobile && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 h-8 w-8"
                        onClick={() => setMobileSidebarOpen(true)}
                      >
                        <PanelLeft className="h-5 w-5" />
                      </Button>
                      <Separator orientation="vertical" className="h-5" />
                    </>
                  )}

                  {/* Breadcrumb / Trash header */}
                  {showTrash ? (
                    <>
                      <Trash2 className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="font-normal text-sm sm:text-base">
                        Corbeille
                      </span>
                      <span className="text-xs font-normal text-muted-foreground">
                        ({trashItemsCount})
                      </span>
                    </>
                  ) : (
                    <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                      <button
                        onClick={() => {
                          setSelectedFolder(null);
                          setShowTrash(false);
                        }}
                        className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
                      >
                        <Home className="h-4 w-4" />
                      </button>
                      {breadcrumbPath.map((item, index) => (
                        <div
                          key={item.id || "inbox"}
                          className="flex items-center gap-1 min-w-0"
                        >
                          <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground flex-shrink-0" />
                          <button
                            onClick={() => {
                              setSelectedFolder(item.id);
                              setShowTrash(false);
                            }}
                            className={cn(
                              "truncate max-w-[80px] sm:max-w-[150px] text-xs sm:text-sm transition-colors",
                              index === breadcrumbPath.length - 1
                                ? "font-medium text-foreground"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {item.name}
                          </button>
                        </div>
                      ))}
                      <span className="text-xs text-muted-foreground ml-1 shrink-0">
                        ({filteredDocuments.length}
                        {hasMore ? "+" : ""})
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
                  {showTrash ? (
                    /* Trash actions */
                    <>
                      {selectedTrashCount > 0 && (
                        <>
                          <span className="text-xs font-normal text-muted-foreground hidden sm:inline">
                            {selectedTrashCount} sélectionné(s)
                          </span>
                          {canEditSharedDocuments && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="secondary"
                                    size="icon"
                                    onClick={handleRestoreItems}
                                    disabled={restoreLoading}
                                  >
                                    {restoreLoading ? (
                                      <LoaderCircle className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <RotateCcw
                                        className="h-4 w-4"
                                        strokeWidth={1.5}
                                      />
                                    )}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent
                                  side="bottom"
                                  className="bg-[#202020] text-white border-0"
                                >
                                  <p>Restaurer</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                          {canDeleteSharedDocuments && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() =>
                                      setShowPermanentDeleteModal(true)
                                    }
                                    className="bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                                  >
                                    <Trash2
                                      className="h-4 w-4"
                                      strokeWidth={1.5}
                                    />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent
                                  side="bottom"
                                  className="bg-[#202020] text-white border-0"
                                >
                                  <p>Supprimer définitivement</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                        </>
                      )}
                      {trashItemsCount > 0 && canDeleteSharedDocuments && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setShowEmptyTrashModal(true)}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4 sm:mr-1.5" />
                                <span className="hidden sm:inline">
                                  Vider la corbeille
                                </span>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent
                              side="bottom"
                              className="bg-[#202020] text-white border-0 sm:hidden"
                            >
                              <p>Vider la corbeille</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </>
                  ) : (
                    /* Normal document actions */
                    <>
                      {totalSelectionCount > 0 && (
                        <>
                          <span className="text-xs font-normal text-muted-foreground hidden sm:inline">
                            {totalSelectionCount} sélectionné(s)
                            {selectedFolders.length > 0 &&
                              selectedDocuments.length > 0 && (
                                <span className="ml-0.5">
                                  ({selectedFolders.length} dossier
                                  {selectedFolders.length > 1 ? "s" : ""},{" "}
                                  {selectedDocuments.length} doc
                                  {selectedDocuments.length > 1 ? "s" : ""})
                                </span>
                              )}
                          </span>
                          {/* ZIP download button */}
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="secondary"
                                  size="icon"
                                  onClick={handleZipDownload}
                                  disabled={
                                    downloadSelectionLoading ||
                                    selectionInfoLoading
                                  }
                                >
                                  {downloadSelectionLoading ||
                                  selectionInfoLoading ? (
                                    <LoaderCircle className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Package
                                      className="h-4 w-4"
                                      strokeWidth={1.5}
                                    />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent
                                side="bottom"
                                className="bg-[#202020] text-white border-0"
                              >
                                <p>Télécharger en ZIP</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                          {selectedDocuments.length > 0 && (
                            <>
                              {canEditSharedDocuments && (
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="secondary"
                                        size="icon"
                                        onClick={() =>
                                          openMoveModal(selectedDocuments)
                                        }
                                      >
                                        <FolderInput
                                          className="h-4 w-4"
                                          strokeWidth={1.5}
                                        />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent
                                      side="bottom"
                                      className="bg-[#202020] text-white border-0"
                                    >
                                      <p>Déplacer</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              )}
                              {canDeleteSharedDocuments && (
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => setShowDeleteModal(true)}
                                        className="bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                                      >
                                        <Trash2
                                          className="h-4 w-4"
                                          strokeWidth={1.5}
                                        />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent
                                      side="bottom"
                                      className="bg-[#202020] text-white border-0"
                                    >
                                      <p>Supprimer</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              )}
                              {canEditSharedDocuments && (
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="secondary"
                                        size="icon"
                                        onClick={() =>
                                          setShowBulkTagsModal(true)
                                        }
                                      >
                                        <Tag
                                          className="h-4 w-4"
                                          strokeWidth={1.5}
                                        />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent
                                      side="bottom"
                                      className="bg-[#202020] text-white border-0"
                                    >
                                      <p>Assigner des tags</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              )}
                            </>
                          )}
                          {/* Clear selection */}
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => {
                                    setSelectedDocuments([]);
                                    setSelectedFolders([]);
                                  }}
                                  className="h-8 w-8"
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent
                                side="bottom"
                                className="bg-[#202020] text-white border-0"
                              >
                                <p>Tout désélectionner</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </>
                      )}

                      {/* Doublons */}
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant={
                                allDuplicateCount > 0 ? "secondary" : "ghost"
                              }
                              size="icon"
                              className="relative"
                              onClick={() => setShowDuplicatesModal(true)}
                              disabled={allDocsLoading}
                            >
                              <Copy className="h-4 w-4" strokeWidth={1.5} />
                              {allDuplicateCount > 0 && (
                                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-[#5a50ff] text-white text-[10px] font-semibold shadow-sm">
                                  {allDuplicateCount}
                                </span>
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent
                            side="bottom"
                            className="bg-[#202020] text-white border-0"
                          >
                            <p>Doublons</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>

                      {/* Tri */}
                      <TooltipProvider>
                        <DropdownMenu>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <Button variant="secondary" size="icon">
                                  <ArrowUpDown
                                    className="h-4 w-4"
                                    strokeWidth={1.5}
                                  />
                                </Button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent
                              side="bottom"
                              className="bg-[#202020] text-white border-0"
                            >
                              <p>Trier</p>
                            </TooltipContent>
                          </Tooltip>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem
                              onClick={() => handleSort("name")}
                              className="justify-between"
                            >
                              Nom
                              {getSortIcon("name")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleSort("createdAt")}
                              className="justify-between"
                            >
                              Date
                              {getSortIcon("createdAt")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleSort("fileSize")}
                              className="justify-between"
                            >
                              Taille
                              {getSortIcon("fileSize")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TooltipProvider>

                      {/* Recherche */}
                      <div className="relative hidden sm:block">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Rechercher..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-8 pr-8 w-32 md:w-48 h-8 text-sm"
                        />
                        <SearchExactToggle
                          pressed={searchExact}
                          onPressedChange={setSearchExact}
                          className="absolute right-1 top-1/2 -translate-y-1/2"
                        />
                      </div>
                      {/* Mobile search icon toggle */}
                      {isMobile && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8 sm:hidden"
                            >
                              <Search className="h-4 w-4" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-64 p-2" align="end">
                            <div className="relative">
                              <Input
                                placeholder="Rechercher..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-8 pr-8 text-sm"
                                autoFocus
                              />
                              <SearchExactToggle
                                pressed={searchExact}
                                onPressedChange={setSearchExact}
                                className="absolute right-1 top-1/2 -translate-y-1/2"
                              />
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}

                      {/* Gérer les tags (registre du workspace) */}
                      {canEditSharedDocuments && (
                        <TagManager
                          onChanged={handleTagsRegistryChanged}
                          trigger={
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 gap-1.5"
                            >
                              <Tag className="h-4 w-4" />
                              <span className="hidden sm:inline">Tags</span>
                            </Button>
                          }
                        />
                      )}

                      {/* Filtres avancés */}
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant={hasActiveFilters ? "default" : "outline"}
                            size="sm"
                            className="h-8 gap-1.5"
                          >
                            {hasActiveFilters ? (
                              <FilterX className="h-4 w-4" />
                            ) : (
                              <Filter className="h-4 w-4" />
                            )}
                            <span className="hidden sm:inline">Filtres</span>
                            {hasActiveFilters && (
                              <Badge
                                variant="secondary"
                                className="ml-0.5 sm:ml-1 h-5 px-1.5 text-xs"
                              >
                                {
                                  [
                                    filterFileType,
                                    filterDateFrom || filterDateTo,
                                    filterMinSize || filterMaxSize,
                                    filterStatus,
                                    filterTags.length > 0,
                                  ].filter(Boolean).length
                                }
                              </Badge>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80" align="end">
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="font-medium text-sm">
                                Filtres avancés
                              </h4>
                              {hasActiveFilters && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={clearFilters}
                                  className="h-7 text-xs"
                                >
                                  Réinitialiser
                                </Button>
                              )}
                            </div>

                            {/* Type de fichier */}
                            <div className="space-y-2">
                              <Label className="text-xs">Type de fichier</Label>
                              <Select
                                value={filterFileType || "all"}
                                onValueChange={(v) =>
                                  setFilterFileType(v === "all" ? "" : v)
                                }
                              >
                                <SelectTrigger className="h-8 text-sm">
                                  <SelectValue placeholder="Tous les types" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">
                                    Tous les types
                                  </SelectItem>
                                  <SelectItem value="image">Images</SelectItem>
                                  <SelectItem value="video">Vidéos</SelectItem>
                                  <SelectItem value="pdf">PDF</SelectItem>
                                  <SelectItem value="document">
                                    Documents
                                  </SelectItem>
                                  <SelectItem value="spreadsheet">
                                    Tableurs
                                  </SelectItem>
                                  <SelectItem value="other">Autres</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            {/* Statut */}
                            <div className="space-y-2">
                              <Label className="text-xs">Statut</Label>
                              <Select
                                value={filterStatus || "all"}
                                onValueChange={(v) =>
                                  setFilterStatus(v === "all" ? "" : v)
                                }
                              >
                                <SelectTrigger className="h-8 text-sm">
                                  <SelectValue placeholder="Tous les statuts" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">
                                    Tous les statuts
                                  </SelectItem>
                                  <SelectItem value="pending">
                                    En attente
                                  </SelectItem>
                                  <SelectItem value="classified">
                                    Classé
                                  </SelectItem>
                                  <SelectItem value="archived">
                                    Archivé
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            {/* Tags */}
                            {workspaceTags.length > 0 && (
                              <div className="space-y-2">
                                <Label className="text-xs">Tags</Label>
                                <div className="flex flex-wrap gap-1.5">
                                  {workspaceTags.map((t) => {
                                    const active = filterTags.includes(t.name);
                                    return (
                                      <button
                                        key={t.id}
                                        type="button"
                                        onClick={() =>
                                          setFilterTags((prev) =>
                                            active
                                              ? prev.filter((x) => x !== t.name)
                                              : [...prev, t.name],
                                          )
                                        }
                                        className={cn(
                                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition",
                                          active
                                            ? "text-white"
                                            : "text-foreground hover:bg-muted",
                                        )}
                                        style={
                                          active
                                            ? {
                                                backgroundColor: t.color,
                                                borderColor: t.color,
                                              }
                                            : { borderColor: `${t.color}55` }
                                        }
                                      >
                                        <span
                                          className="h-1.5 w-1.5 rounded-full"
                                          style={{
                                            backgroundColor: active
                                              ? "#fff"
                                              : t.color,
                                          }}
                                        />
                                        {t.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Date */}
                            <div className="space-y-2">
                              <Label className="text-xs">Période</Label>
                              <DateRangePicker
                                className="[&_button]:h-8 [&_button]:text-sm"
                                popoverClassName="z-[101]"
                                side="left"
                                align="start"
                                date={{
                                  from: filterDateFrom
                                    ? new Date(`${filterDateFrom}T00:00:00`)
                                    : undefined,
                                  to: filterDateTo
                                    ? new Date(`${filterDateTo}T00:00:00`)
                                    : undefined,
                                }}
                                setDate={(range) => {
                                  setFilterDateFrom(
                                    range?.from
                                      ? format(range.from, "yyyy-MM-dd")
                                      : "",
                                  );
                                  setFilterDateTo(
                                    range?.to
                                      ? format(range.to, "yyyy-MM-dd")
                                      : "",
                                  );
                                }}
                              />
                            </div>

                            {/* Taille */}
                            <div className="space-y-2">
                              <Label className="text-xs">Taille (Ko)</Label>
                              <div className="grid grid-cols-2 gap-2">
                                <Input
                                  type="number"
                                  value={filterMinSize}
                                  onChange={(e) =>
                                    setFilterMinSize(e.target.value)
                                  }
                                  className="h-8 text-sm"
                                  placeholder="Min"
                                  min="0"
                                />
                                <Input
                                  type="number"
                                  value={filterMaxSize}
                                  onChange={(e) =>
                                    setFilterMaxSize(e.target.value)
                                  }
                                  className="h-8 text-sm"
                                  placeholder="Max"
                                  min="0"
                                />
                              </div>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Documents list / Trash view */}
            <div className="flex-1 overflow-y-auto">
              {showTrash ? (
                /* Trash view */
                trashInitialLoading ? (
                  <DocumentsListSkeleton />
                ) : trashItemsCount === 0 ? (
                  <div className="h-full min-h-[400px] flex items-center justify-center">
                    <div className="flex flex-col items-center gap-2 text-muted-foreground/60">
                      <Trash2 className="h-8 w-8" />
                      <p className="text-sm">La corbeille est vide</p>
                      <p className="text-xs">
                        Les éléments supprimés restent ici jusqu'à leur
                        suppression définitive
                      </p>
                    </div>
                  </div>
                ) : (
                  <div>
                    {/* Header */}
                    <div className="flex items-center gap-2 sm:gap-3 px-2 sm:px-4 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider border-b">
                      <span className="w-6 hidden sm:block"></span>
                      {/* Sélection inutile sans droit de restaurer
                          (« edit ») ni de supprimer */}
                      {canManageTrash && (
                        <Checkbox
                          checked={
                            selectedTrashFolders.length ===
                              trashFolders.length &&
                            selectedTrashDocuments.length ===
                              orphanTrashDocuments.length &&
                            trashItemsCount > 0
                          }
                          onCheckedChange={() => {
                            if (
                              selectedTrashFolders.length ===
                                trashFolders.length &&
                              selectedTrashDocuments.length ===
                                orphanTrashDocuments.length
                            ) {
                              setSelectedTrashFolders([]);
                              setSelectedTrashDocuments([]);
                            } else {
                              setSelectedTrashFolders(
                                trashFolders.map((f) => f.id),
                              );
                              setSelectedTrashDocuments(
                                orphanTrashDocuments.map((d) => d.id),
                              );
                            }
                          }}
                          className="h-4 w-4"
                        />
                      )}
                      <span className="flex-1">Nom</span>
                      <span className="w-24 text-right hidden sm:block">
                        Taille
                      </span>
                      <span className="w-40 text-right hidden lg:block">
                        Supprimé le
                      </span>
                      {canManageTrash && <span className="w-8 sm:w-10"></span>}
                    </div>

                    {/* Trashed folders with their contents */}
                    {trashFolders.map((folder) => {
                      const docsInFolder = getDocumentsInTrashFolder(folder.id);
                      const isExpanded = expandedTrashFolders.includes(
                        folder.id,
                      );
                      const hasDocuments = docsInFolder.length > 0;

                      return (
                        <div key={`folder-${folder.id}`}>
                          {/* Folder row */}
                          <div
                            className={cn(
                              "flex items-center gap-2 sm:gap-3 px-2 sm:px-4 py-2.5 sm:py-3 hover:bg-accent/50 transition-colors group border-b",
                              selectedTrashFolders.includes(folder.id) &&
                                "bg-accent/30",
                            )}
                          >
                            {/* Expand/collapse button */}
                            <button
                              onClick={() =>
                                hasDocuments &&
                                toggleTrashFolderExpanded(folder.id)
                              }
                              className={cn(
                                "w-6 h-6 flex items-center justify-center rounded hover:bg-accent hidden sm:flex",
                                !hasDocuments && "invisible",
                              )}
                            >
                              <ChevronRight
                                className={cn(
                                  "h-4 w-4 transition-transform",
                                  isExpanded && "rotate-90",
                                )}
                              />
                            </button>
                            {canManageTrash && (
                              <Checkbox
                                checked={selectedTrashFolders.includes(
                                  folder.id,
                                )}
                                onCheckedChange={() =>
                                  toggleTrashFolderSelection(folder.id)
                                }
                                className="h-4 w-4"
                              />
                            )}
                            <div
                              className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0"
                              onClick={() =>
                                hasDocuments &&
                                toggleTrashFolderExpanded(folder.id)
                              }
                            >
                              {isExpanded ? (
                                <FolderOpen
                                  className="h-4 w-4 flex-shrink-0"
                                  style={{ color: folder.color }}
                                />
                              ) : (
                                <Folder
                                  className="h-4 w-4 flex-shrink-0"
                                  style={{ color: folder.color }}
                                />
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-normal truncate">
                                  {folder.name}
                                  {hasDocuments && (
                                    <span className="ml-2 text-xs text-muted-foreground">
                                      ({docsInFolder.length} fichier
                                      {docsInFolder.length > 1 ? "s" : ""})
                                    </span>
                                  )}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Dossier
                                </p>
                              </div>
                            </div>
                            <span className="w-24 text-right text-sm text-muted-foreground hidden sm:block">
                              {hasDocuments
                                ? formatFileSize(
                                    docsInFolder.reduce(
                                      (acc, d) => acc + d.fileSize,
                                      0,
                                    ),
                                  )
                                : "—"}
                            </span>
                            <span className="w-40 text-right text-sm text-muted-foreground hidden lg:block">
                              {format(
                                new Date(folder.trashedAt),
                                "d MMM yyyy HH:mm",
                                {
                                  locale: fr,
                                },
                              )}
                            </span>
                            {/* Restaurer (« edit ») / supprimer : menu absent
                                en lecture seule */}
                            {canManageTrash && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0 sm:opacity-0 sm:group-hover:opacity-100"
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {canEditSharedDocuments && (
                                    <DropdownMenuItem
                                      onClick={() => {
                                        setSelectedTrashFolders([folder.id]);
                                        setSelectedTrashDocuments([]);
                                        handleRestoreItems({
                                          folderIds: [folder.id],
                                          documentIds: [],
                                        });
                                      }}
                                    >
                                      <RotateCcw className="h-4 w-4 mr-2" />
                                      Restaurer
                                    </DropdownMenuItem>
                                  )}
                                  {canDeleteSharedDocuments && (
                                    <>
                                      {canEditSharedDocuments && (
                                        <DropdownMenuSeparator />
                                      )}
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setSelectedTrashFolders([folder.id]);
                                          setSelectedTrashDocuments([]);
                                          setShowPermanentDeleteModal(true);
                                        }}
                                        variant="destructive"
                                      >
                                        <Trash2 className="h-4 w-4 mr-2" />
                                        Supprimer définitivement
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>

                          {/* Documents inside folder (when expanded) */}
                          {isExpanded &&
                            docsInFolder.map((doc) => (
                              <div
                                key={`doc-${doc.id}`}
                                className={cn(
                                  "flex items-center gap-2 sm:gap-3 px-2 sm:px-4 py-2 sm:py-2.5 hover:bg-accent/30 transition-colors group border-b bg-muted/20",
                                  selectedTrashDocuments.includes(doc.id) &&
                                    "bg-accent/20",
                                )}
                              >
                                <span className="w-6 hidden sm:block"></span>
                                <span className="w-4 border-l-2 border-b-2 border-muted-foreground/30 h-4 rounded-bl-sm hidden sm:block"></span>
                                {canManageTrash && (
                                  <Checkbox
                                    checked={selectedTrashDocuments.includes(
                                      doc.id,
                                    )}
                                    onCheckedChange={() =>
                                      toggleTrashDocumentSelection(doc.id)
                                    }
                                    className="h-4 w-4"
                                  />
                                )}
                                <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                                  {getFileIcon(doc.mimeType, doc.fileExtension)}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-normal truncate">
                                      {doc.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground sm:hidden">
                                      {formatFileSize(doc.fileSize)}
                                    </p>
                                  </div>
                                </div>
                                <span className="w-24 text-right text-sm text-muted-foreground hidden sm:block">
                                  {formatFileSize(doc.fileSize)}
                                </span>
                                <span className="w-40 text-right text-sm text-muted-foreground hidden lg:block">
                                  —
                                </span>
                                {canManageTrash && (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 w-8 p-0 sm:opacity-0 sm:group-hover:opacity-100"
                                      >
                                        <MoreHorizontal className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      {canEditSharedDocuments && (
                                        <DropdownMenuItem
                                          onClick={() => {
                                            setSelectedTrashDocuments([doc.id]);
                                            setSelectedTrashFolders([]);
                                            handleRestoreItems({
                                              documentIds: [doc.id],
                                              folderIds: [],
                                            });
                                          }}
                                        >
                                          <RotateCcw className="h-4 w-4 mr-2" />
                                          Restaurer
                                        </DropdownMenuItem>
                                      )}
                                      {canDeleteSharedDocuments && (
                                        <>
                                          {canEditSharedDocuments && (
                                            <DropdownMenuSeparator />
                                          )}
                                          <DropdownMenuItem
                                            onClick={() => {
                                              setSelectedTrashDocuments([
                                                doc.id,
                                              ]);
                                              setSelectedTrashFolders([]);
                                              setShowPermanentDeleteModal(true);
                                            }}
                                            variant="destructive"
                                          >
                                            <Trash2 className="h-4 w-4 mr-2" />
                                            Supprimer définitivement
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                )}
                              </div>
                            ))}
                        </div>
                      );
                    })}

                    {/* Orphan trashed documents (not in a trashed folder) */}
                    {orphanTrashDocuments.map((doc) => (
                      <div
                        key={`doc-${doc.id}`}
                        className={cn(
                          "flex items-center gap-2 sm:gap-3 px-2 sm:px-4 py-2.5 sm:py-3 hover:bg-accent/50 transition-colors group border-b",
                          selectedTrashDocuments.includes(doc.id) &&
                            "bg-accent/30",
                        )}
                      >
                        <span className="w-6 hidden sm:block"></span>
                        {canManageTrash && (
                          <Checkbox
                            checked={selectedTrashDocuments.includes(doc.id)}
                            onCheckedChange={() =>
                              toggleTrashDocumentSelection(doc.id)
                            }
                            className="h-4 w-4"
                          />
                        )}
                        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                          {getFileIcon(doc.mimeType, doc.fileExtension)}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-normal truncate">
                              {doc.name}
                            </p>
                            <p className="text-xs text-muted-foreground sm:hidden">
                              {formatFileSize(doc.fileSize)}
                            </p>
                            {doc.description && (
                              <p className="text-xs text-muted-foreground truncate hidden sm:block">
                                {doc.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="w-24 text-right text-sm text-muted-foreground hidden sm:block">
                          {formatFileSize(doc.fileSize)}
                        </span>
                        <span className="w-40 text-right text-sm text-muted-foreground hidden lg:block">
                          {format(new Date(doc.trashedAt), "d MMM yyyy HH:mm", {
                            locale: fr,
                          })}
                        </span>
                        {canManageTrash && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canEditSharedDocuments && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    setSelectedTrashDocuments([doc.id]);
                                    setSelectedTrashFolders([]);
                                    handleRestoreItems({
                                      documentIds: [doc.id],
                                      folderIds: [],
                                    });
                                  }}
                                >
                                  <RotateCcw className="h-4 w-4 mr-2" />
                                  Restaurer
                                </DropdownMenuItem>
                              )}
                              {canDeleteSharedDocuments && (
                                <>
                                  {canEditSharedDocuments && (
                                    <DropdownMenuSeparator />
                                  )}
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setSelectedTrashDocuments([doc.id]);
                                      setSelectedTrashFolders([]);
                                      setShowPermanentDeleteModal(true);
                                    }}
                                    variant="destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Supprimer définitivement
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    ))}
                  </div>
                )
              ) : (
                /* Regular documents view */
                <>
                  {/* Zone de drop */}
                  {isDragActive && (
                    <div className="absolute inset-0 z-50 bg-primary/5 border border-dashed border-primary/40 rounded-lg flex items-center justify-center m-4">
                      <div className="text-center">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
                          <Upload className="h-5 w-5 text-primary" />
                        </div>
                        <p className="text-sm font-medium text-foreground">
                          Déposez vos fichiers ici
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          PDF, Images, Documents
                        </p>
                      </div>
                    </div>
                  )}

                  {showDuplicateBanner &&
                    duplicateGroups.length > 0 &&
                    !showTrash && (
                      <div className="mx-2 sm:mx-4 mt-2 p-3 bg-[#5a50ff]/5 dark:bg-[#5a50ff]/10 border border-[#5a50ff]/20 dark:border-[#5a50ff]/30 rounded-lg flex items-center gap-3">
                        <AlertTriangle className="h-4 w-4 text-[#5a50ff] flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-[#5a50ff] dark:text-[#8b83ff]">
                            {duplicateCount} doublon
                            {duplicateCount > 1 ? "s" : ""} détecté
                            {duplicateCount > 1 ? "s" : ""}
                          </p>
                          <p className="text-xs text-[#5a50ff]/70 dark:text-[#8b83ff]/70 mt-0.5">
                            {duplicateGroups.length} groupe
                            {duplicateGroups.length > 1 ? "s" : ""} de fichiers
                            identiques (même taille et type). Sélectionnez les
                            doublons à supprimer.
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-shrink-0 border-[#5a50ff]/30 text-[#5a50ff] hover:bg-[#5a50ff]/10 dark:border-[#5a50ff]/40 dark:text-[#8b83ff] dark:hover:bg-[#5a50ff]/20"
                          onClick={() => {
                            const idsToSelect = [];
                            duplicateGroups.forEach((group) => {
                              const sorted = [...group].sort(
                                (a, b) =>
                                  new Date(a.createdAt) - new Date(b.createdAt),
                              );
                              sorted
                                .slice(1)
                                .forEach((doc) => idsToSelect.push(doc.id));
                            });
                            setSelectedDocuments(idsToSelect);
                          }}
                        >
                          <Copy className="h-3.5 w-3.5 mr-1.5" />
                          Sélectionner les doublons
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-[#5a50ff] hover:text-[#4a40ef] flex-shrink-0"
                          onClick={() => setShowDuplicateBanner(false)}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}

                  {/* Sous-dossiers : navigation au clic */}
                  {showSubfolders && (
                    <div className="px-2 sm:px-4 pt-3 pb-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                        Dossiers
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                        {currentSubfolders.map((folder) => (
                          <button
                            key={folder.id}
                            type="button"
                            onClick={() => {
                              setSelectedFolder(folder.id);
                              setShowTrash(false);
                              setSelectedDocuments([]);
                            }}
                            className="group flex items-center gap-2 border rounded-lg px-3 py-2.5 text-left hover:border-[#5b4eff]/50 hover:bg-accent/40 transition-all min-w-0"
                          >
                            <FolderClosed
                              className="h-5 w-5 shrink-0"
                              style={{
                                color: folder.color || "currentColor",
                                opacity: 0.8,
                              }}
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-normal truncate">
                                {folder.name}
                              </p>
                              {(() => {
                                const folderCount =
                                  subfolderCountByParent.get(folder.id) || 0;
                                const fileCount = folder.documentsCount || 0;
                                const parts = [];
                                if (folderCount > 0) {
                                  parts.push(
                                    `${folderCount} dossier${folderCount > 1 ? "s" : ""}`,
                                  );
                                }
                                parts.push(
                                  `${fileCount} fichier${fileCount > 1 ? "s" : ""}`,
                                );
                                return (
                                  <p className="text-xs text-muted-foreground truncate">
                                    {parts.join(" · ")}
                                  </p>
                                );
                              })()}
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground/50 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {docsInitialLoading ? (
                    <DocumentsListSkeleton />
                  ) : filteredDocuments.length === 0 ? (
                    showSubfolders ? null : (
                      <div className="h-full min-h-[400px] flex items-center justify-center">
                        <div className="flex flex-col items-center gap-2 text-muted-foreground/60">
                          <FileText className="h-5 w-5" />
                          <p className="text-sm">
                            {searchQuery
                              ? "Aucun résultat"
                              : selectedFolder === null
                                ? "Aucun document à classer"
                                : "Aucun document"}
                          </p>
                          {!searchQuery && selectedFolder === null && (
                            <p className="text-xs text-center max-w-xs">
                              Les fichiers importés sans dossier apparaissent
                              ici. Vos dossiers sont dans l&apos;explorateur.
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  ) : viewMode === "list" ? (
                    /* Vue liste */
                    <div>
                      {/* Header */}
                      <div className="flex items-center gap-2 sm:gap-3 px-2 sm:px-4 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider border-b">
                        <Checkbox
                          checked={
                            selectedDocuments.length ===
                              filteredDocuments.length &&
                            filteredDocuments.length > 0
                          }
                          onCheckedChange={toggleSelectAll}
                          className="h-4 w-4"
                        />
                        <button
                          className="flex-1 flex items-center gap-1 hover:text-foreground transition-colors text-left"
                          onClick={() => handleSort("name")}
                        >
                          Nom
                          {getSortIcon("name")}
                        </button>
                        <button
                          className="w-24 hidden sm:flex items-center gap-1 justify-end hover:text-foreground transition-colors"
                          onClick={() => handleSort("fileSize")}
                        >
                          Taille
                          {getSortIcon("fileSize")}
                        </button>
                        <button
                          className="w-24 sm:w-32 hidden md:flex items-center gap-1 justify-end hover:text-foreground transition-colors"
                          onClick={() => handleSort("createdAt")}
                        >
                          Date
                          {getSortIcon("createdAt")}
                        </button>
                        <span className="w-8 sm:w-10"></span>
                      </div>

                      {/* Documents */}
                      <div className="divide-y">
                        {filteredDocuments.map((doc) => (
                          <div
                            key={doc.id}
                            className={cn(
                              "flex items-center gap-2 sm:gap-3 px-2 sm:px-4 py-2.5 sm:py-3 hover:bg-accent/50 transition-colors group cursor-pointer select-none",
                              selectedDocuments.includes(doc.id) &&
                                "bg-accent/30",
                            )}
                            onClick={(e) => handleDocumentClick(doc.id, e)}
                            onDoubleClick={() => {
                              if (canPreview(doc)) {
                                setPreviewDocument(doc);
                              } else {
                                handleDownload(doc);
                              }
                            }}
                          >
                            <Checkbox
                              checked={selectedDocuments.includes(doc.id)}
                              onCheckedChange={() =>
                                toggleDocumentSelection(doc.id)
                              }
                              onClick={(e) => e.stopPropagation()}
                              className="h-4 w-4"
                            />
                            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                              {getFileIcon(doc.mimeType, doc.fileExtension)}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 sm:gap-2">
                                  <p className="text-sm font-normal truncate">
                                    {doc.name}
                                  </p>
                                  {/* Badge doublon */}
                                  {duplicateDocIds.has(doc.id) && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-[#5a50ff]/10 text-[#5a50ff] dark:bg-[#5a50ff]/20 dark:text-[#8b83ff] flex-shrink-0">
                                      <Copy className="h-2.5 w-2.5" />
                                      Doublon
                                    </span>
                                  )}
                                  {/* Tags inline - hide on mobile */}
                                  {doc.tags && doc.tags.length > 0 && (
                                    <div className="hidden sm:flex flex-shrink-0">
                                      <TagPills
                                        tags={doc.tags}
                                        registry={workspaceTags}
                                        max={2}
                                        variant="list"
                                      />
                                    </div>
                                  )}
                                  {/* Comments indicator */}
                                  {doc.comments && doc.comments.length > 0 && (
                                    <div className="flex items-center gap-0.5 text-muted-foreground flex-shrink-0">
                                      <MessageSquare className="h-3 w-3" />
                                      <span className="text-[10px]">
                                        {doc.comments.length}
                                      </span>
                                    </div>
                                  )}
                                </div>
                                {/* Show file size inline on mobile */}
                                <p className="text-xs text-muted-foreground sm:hidden">
                                  {formatFileSize(doc.fileSize)}
                                </p>
                                {doc.description && (
                                  <p className="text-xs text-muted-foreground truncate hidden sm:block">
                                    {doc.description}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="w-24 text-right text-sm text-muted-foreground hidden sm:block">
                              {formatFileSize(doc.fileSize)}
                            </span>
                            <span className="w-24 sm:w-32 text-right text-sm text-muted-foreground hidden md:block">
                              {format(new Date(doc.createdAt), "d MMM yyyy", {
                                locale: fr,
                              })}
                            </span>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 sm:opacity-0 sm:group-hover:opacity-100"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => handleOpenDetails(doc)}
                                >
                                  <Info className="h-4 w-4 mr-2" />
                                  Détails
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleDownload(doc)}
                                >
                                  <Download className="h-4 w-4 mr-2" />
                                  Télécharger
                                </DropdownMenuItem>
                                {canCreateFileTransfers && (
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setTransferOverrideDocs([doc]);
                                      setSelectedDocuments([doc.id]);
                                      setSelectedFolders([]);
                                      setShowTransferModal(true);
                                    }}
                                  >
                                    <Send className="h-4 w-4 mr-2" />
                                    Transférer
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                  onClick={() => {
                                    if (canPreview(doc)) {
                                      setPreviewDocument(doc);
                                    } else {
                                      handleDownload(doc);
                                    }
                                  }}
                                >
                                  <Eye className="h-4 w-4 mr-2" />
                                  Aperçu
                                </DropdownMenuItem>
                                {canEditSharedDocuments && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openMoveModal([doc.id]);
                                      }}
                                    >
                                      <FolderInput className="h-4 w-4 mr-2" />
                                      Déplacer
                                    </DropdownMenuItem>
                                  </>
                                )}
                                {canDeleteSharedDocuments && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      variant="destructive"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedDocuments([doc.id]);
                                        setShowDeleteModal(true);
                                      }}
                                    >
                                      <Trash2 className="h-4 w-4 mr-2" />
                                      Supprimer
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        ))}
                      </div>

                      {/* Load More Button - List View */}
                      {hasMore && (
                        <div className="flex justify-center py-4">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={loadMore}
                            disabled={docsLoading}
                            className="gap-2"
                          >
                            {docsLoading ? (
                              <LoaderCircle className="h-4 w-4 animate-spin" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                            Charger plus de documents
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Vue grille */
                    <div className="px-2 sm:px-4 py-2">
                      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-4">
                        {filteredDocuments.map((doc) => (
                          <div
                            key={doc.id}
                            className={cn(
                              "group relative border rounded-lg sm:rounded-xl p-3 sm:p-4 hover:border-[#5b4eff]/50 hover:shadow-sm transition-all cursor-pointer select-none",
                              selectedDocuments.includes(doc.id) &&
                                "border-[#5b4eff] bg-[#5b4eff]/5",
                            )}
                            onClick={(e) => handleDocumentClick(doc.id, e)}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              if (canPreview(doc)) {
                                setPreviewDocument(doc);
                              } else {
                                handleDownload(doc);
                              }
                            }}
                          >
                            <div className="absolute top-2 left-2">
                              <Checkbox
                                checked={selectedDocuments.includes(doc.id)}
                                onCheckedChange={() =>
                                  toggleDocumentSelection(doc.id)
                                }
                                className="h-4 w-4"
                                onClick={(e) => e.stopPropagation()}
                              />
                            </div>
                            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 w-6 p-0"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => handleOpenDetails(doc)}
                                  >
                                    <Info className="h-4 w-4 mr-2" />
                                    Détails
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => handleDownload(doc)}
                                  >
                                    <Download className="h-4 w-4 mr-2" />
                                    Télécharger
                                  </DropdownMenuItem>
                                  {canCreateFileTransfers && (
                                    <DropdownMenuItem
                                      onClick={() => {
                                        setTransferOverrideDocs([doc]);
                                        setSelectedDocuments([doc.id]);
                                        setSelectedFolders([]);
                                        setShowTransferModal(true);
                                      }}
                                    >
                                      <Send className="h-4 w-4 mr-2" />
                                      Transférer
                                    </DropdownMenuItem>
                                  )}
                                  {canDeleteSharedDocuments && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        variant="destructive"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedDocuments([doc.id]);
                                          setShowDeleteModal(true);
                                        }}
                                      >
                                        <Trash2 className="h-4 w-4 mr-2" />
                                        Supprimer
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                            <div className="flex flex-col items-center pt-4">
                              <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center mb-3 relative overflow-hidden">
                                {doc.mimeType?.startsWith("image/") ? (
                                  <PreviewImage
                                    src={getPreviewUrl(doc.id) || doc.fileUrl}
                                    alt={doc.name}
                                    className="w-full h-full object-cover rounded-lg"
                                    containerClassName="w-full h-full"
                                  />
                                ) : (
                                  getFileIcon(doc.mimeType, doc.fileExtension)
                                )}
                                {/* Comments/Tags indicator on grid card */}
                                {((doc.tags && doc.tags.length > 0) ||
                                  (doc.comments &&
                                    doc.comments.length > 0)) && (
                                  <div className="absolute -top-1 -right-1 w-4 h-4 bg-[#5b4eff] rounded-full flex items-center justify-center">
                                    <span className="text-[8px] text-white font-medium">
                                      {(doc.tags?.length || 0) +
                                        (doc.comments?.length || 0)}
                                    </span>
                                  </div>
                                )}
                              </div>
                              <p className="text-sm font-medium text-center truncate w-full">
                                {doc.name}
                              </p>
                              {duplicateDocIds.has(doc.id) && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-[#5a50ff]/10 text-[#5a50ff] dark:bg-[#5a50ff]/20 dark:text-[#8b83ff] mt-1">
                                  <Copy className="h-2.5 w-2.5" />
                                  Doublon
                                </span>
                              )}
                              <p className="text-xs text-muted-foreground mt-1">
                                {formatFileSize(doc.fileSize)}
                              </p>
                              {/* Tags on grid */}
                              {doc.tags && doc.tags.length > 0 && (
                                <div className="flex justify-center mt-1.5">
                                  <TagPills
                                    tags={doc.tags}
                                    registry={workspaceTags}
                                    max={2}
                                    variant="grid"
                                    justify="justify-center"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Load More Button - Grid View */}
                      {hasMore && (
                        <div className="flex justify-center py-4 col-span-full">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={loadMore}
                            disabled={docsLoading}
                            className="gap-2"
                          >
                            {docsLoading ? (
                              <LoaderCircle className="h-4 w-4 animate-spin" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                            Charger plus de documents
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Modal nouveau dossier */}
        <Dialog
          open={showNewFolderModal}
          onOpenChange={(open) => {
            setShowNewFolderModal(open);
            if (!open) {
              setNewFolderName("");
              setNewFolderParentId(null);
              setShowParentPicker(false);
              setNewFolderVisibility("public");
              setNewFolderAllowedUserIds([]);
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Nouveau dossier</DialogTitle>
              <DialogDescription>
                Créez un dossier pour organiser vos documents
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <Input
                placeholder="Nom du dossier"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
                autoFocus
              />

              {/* Emplacement : dossier courant par défaut, modifiable */}
              <div className="space-y-2">
                <Label className="text-sm font-normal text-muted-foreground">
                  Emplacement
                </Label>
                <button
                  type="button"
                  onClick={() => setShowParentPicker((v) => !v)}
                  className="w-full flex items-center gap-2 rounded-md border px-3 py-2 text-sm text-left hover:bg-accent transition-colors"
                  aria-expanded={showParentPicker}
                >
                  <FolderClosed className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 min-w-0 truncate">
                    {newFolderParentId
                      ? getFolderPath(folders, newFolderParentId) || "Dossier"
                      : "Racine (aucun dossier parent)"}
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {showParentPicker ? "Fermer" : "Modifier"}
                  </span>
                </button>
                {showParentPicker && (
                  <div className="rounded-md border p-2">
                    <FolderPickerTree
                      folders={folders}
                      value={newFolderParentId || null}
                      onSelect={(id) => {
                        setNewFolderParentId(id);
                        setShowParentPicker(false);
                      }}
                      rootOption={{
                        label: "Racine (aucun dossier parent)",
                        icon: Folder,
                      }}
                      className="max-h-56"
                    />
                  </div>
                )}
              </div>

              {/* Visibilité */}
              <div className="space-y-3 pt-2">
                <Label className="text-sm font-normal text-muted-foreground">
                  Visibilité
                </Label>
                <div className="flex gap-2 pt-1">
                  <Button
                    type="button"
                    variant={
                      newFolderVisibility === "public" ? "default" : "outline"
                    }
                    size="sm"
                    className={
                      newFolderVisibility === "public"
                        ? "bg-[#5b4eff] hover:bg-[#4a3ecc]"
                        : ""
                    }
                    onClick={() => {
                      setNewFolderVisibility("public");
                      setNewFolderAllowedUserIds([]);
                    }}
                  >
                    <Globe className="size-4 mr-1.5" />
                    Public
                  </Button>
                  <Button
                    type="button"
                    variant={
                      newFolderVisibility === "private" ? "default" : "outline"
                    }
                    size="sm"
                    className={
                      newFolderVisibility === "private"
                        ? "bg-[#5b4eff] hover:bg-[#4a3ecc]"
                        : ""
                    }
                    onClick={() => setNewFolderVisibility("private")}
                  >
                    <Lock className="size-4 mr-1.5" />
                    Privé
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground pt-1">
                  {newFolderVisibility === "public"
                    ? "Visible par tous les membres du workspace."
                    : "Visible uniquement par vous et les membres sélectionnés."}
                </p>
              </div>

              {newFolderVisibility === "private" && (
                <MemberSelector
                  selectedMembers={newFolderAllowedUserIds}
                  onMembersChange={setNewFolderAllowedUserIds}
                />
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowNewFolderModal(false)}
              >
                Annuler
              </Button>
              <Button
                onClick={handleCreateFolder}
                disabled={!newFolderName.trim() || createFolderLoading}
                className="bg-[#5b4eff] hover:bg-[#4a3ecc]"
              >
                {createFolderLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  "Créer"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal visibilité */}
        <Dialog
          open={showVisibilityModal}
          onOpenChange={(open) => {
            setShowVisibilityModal(open);
            if (!open) {
              setFolderToEditVisibility(null);
              setEditVisibility("public");
              setEditAllowedUserIds([]);
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Gérer la visibilité</DialogTitle>
              <DialogDescription>
                {folderToEditVisibility && (
                  <>
                    Modifier la visibilité du dossier{" "}
                    <span className="font-medium text-foreground">
                      {folderToEditVisibility.name}
                    </span>
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-3">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Visibilité</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={
                      editVisibility === "public" ? "default" : "outline"
                    }
                    size="sm"
                    className={
                      editVisibility === "public"
                        ? "bg-[#5b4eff] hover:bg-[#4a3ecc]"
                        : ""
                    }
                    onClick={() => {
                      setEditVisibility("public");
                      setEditAllowedUserIds([]);
                    }}
                  >
                    <Globe className="size-4 mr-1.5" />
                    Public
                  </Button>
                  <Button
                    type="button"
                    variant={
                      editVisibility === "private" ? "default" : "outline"
                    }
                    size="sm"
                    className={
                      editVisibility === "private"
                        ? "bg-[#5b4eff] hover:bg-[#4a3ecc]"
                        : ""
                    }
                    onClick={() => setEditVisibility("private")}
                  >
                    <Lock className="size-4 mr-1.5" />
                    Privé
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {editVisibility === "public"
                    ? "Visible par tous les membres du workspace."
                    : "Visible uniquement par vous et les membres sélectionnés."}
                </p>
              </div>

              {editVisibility === "private" && (
                <MemberSelector
                  selectedMembers={editAllowedUserIds}
                  onMembersChange={setEditAllowedUserIds}
                />
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowVisibilityModal(false)}
              >
                Annuler
              </Button>
              <Button
                onClick={async () => {
                  if (!folderToEditVisibility) return;
                  try {
                    await updateVisibility(
                      folderToEditVisibility.id,
                      editVisibility,
                      editVisibility === "private" ? editAllowedUserIds : [],
                    );
                    setShowVisibilityModal(false);
                    setFolderToEditVisibility(null);
                    refetchFolders();
                  } catch (error) {
                    console.error("Erreur mise à jour visibilité:", error);
                  }
                }}
                disabled={updateVisibilityLoading}
                className="bg-[#5b4eff] hover:bg-[#4a3ecc]"
              >
                {updateVisibilityLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  "Enregistrer"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal déplacer */}
        <Dialog
          open={showMoveModal}
          onOpenChange={(open) => {
            setShowMoveModal(open);
            if (!open) {
              setMoveTarget(undefined);
              setMoveNewFolderOpen(false);
              setMoveNewFolderName("");
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Déplacer vers</DialogTitle>
              <DialogDescription>
                Sélectionnez le dossier de destination
              </DialogDescription>
            </DialogHeader>
            <div className="py-2 space-y-3">
              <FolderPickerTree
                folders={folders}
                value={moveTarget}
                onSelect={setMoveTarget}
                rootOption={{ label: "Documents à classer", icon: Inbox }}
                revealIds={[
                  selectedFolder,
                  typeof moveTarget === "string" ? moveTarget : null,
                ].filter(Boolean)}
                className="max-h-[40vh]"
              />

              {/* Nouveau dossier dans la destination sélectionnée */}
              {canCreateSharedDocuments &&
                (moveNewFolderOpen ? (
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">
                      Nouveau dossier dans{" "}
                      <span className="font-medium text-foreground">
                        {moveTarget
                          ? getFolderPath(folders, moveTarget)
                          : "la racine"}
                      </span>
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        value={moveNewFolderName}
                        onChange={(e) => setMoveNewFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateFolderFromMove();
                          }
                          if (e.key === "Escape") {
                            e.stopPropagation();
                            setMoveNewFolderOpen(false);
                            setMoveNewFolderName("");
                          }
                        }}
                        placeholder="Nom du dossier"
                        className="h-8"
                        autoFocus
                      />
                      <Button
                        size="sm"
                        className="h-8 bg-[#5b4eff] hover:bg-[#4a3ecc]"
                        onClick={handleCreateFolderFromMove}
                        disabled={
                          !moveNewFolderName.trim() || createFolderLoading
                        }
                      >
                        {createFolderLoading ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          "Créer"
                        )}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0"
                        onClick={() => {
                          setMoveNewFolderOpen(false);
                          setMoveNewFolderName("");
                        }}
                        aria-label="Annuler"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 gap-1.5 text-muted-foreground"
                    onClick={() => setMoveNewFolderOpen(true)}
                  >
                    <FolderPlus className="h-4 w-4" />
                    {moveTarget ? "Nouveau sous-dossier" : "Nouveau dossier"}
                  </Button>
                ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowMoveModal(false)}>
                Annuler
              </Button>
              <Button
                onClick={() => handleMoveDocuments(moveTarget ?? null)}
                disabled={moveTarget === undefined || moveLoading}
                className="bg-[#5b4eff] hover:bg-[#4a3ecc]"
              >
                {moveLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  "Déplacer ici"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal supprimer documents (vers corbeille) */}
        <AlertDialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Mettre à la corbeille ?</AlertDialogTitle>
              <AlertDialogDescription>
                {selectedDocuments.length} document(s) seront déplacé(s) vers la
                corbeille. Vous pourrez les restaurer depuis la corbeille.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteDocuments}
                disabled={deleteLoading}
                className="bg-destructive hover:bg-destructive/90"
              >
                {deleteLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  "Mettre à la corbeille"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Modal supprimer dossier (vers corbeille) */}
        <AlertDialog
          open={showDeleteFolderModal}
          onOpenChange={(open) => {
            setShowDeleteFolderModal(open);
            if (!open) {
              setMultiDeletePending(false);
              setFolderToDelete(null);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {(() => {
                  if (!multiDeletePending) {
                    return "Mettre ce dossier à la corbeille ?";
                  }
                  const selectedSet = new Set(selectedFolders);
                  const topLevelCount = selectedFolders.filter((id) => {
                    const folder = folders.find((f) => f.id === id);
                    return (
                      !folder?.parentId || !selectedSet.has(folder.parentId)
                    );
                  }).length;
                  return topLevelCount > 1
                    ? `Mettre ces ${topLevelCount} dossiers à la corbeille ?`
                    : "Mettre ce dossier à la corbeille ?";
                })()}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {multiDeletePending
                  ? "Les dossiers sélectionnés et tous les documents qu'ils contiennent seront déplacés vers la corbeille. Vous pourrez les restaurer depuis la corbeille."
                  : "Le dossier et tous les documents qu'il contient seront déplacés vers la corbeille. Vous pourrez les restaurer depuis la corbeille."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteFolder}
                disabled={deleteFolderLoading}
                className="bg-destructive hover:bg-destructive/90"
              >
                {deleteFolderLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  "Mettre à la corbeille"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Modal gestion tags en masse */}
        <Dialog
          open={showBulkTagsModal}
          onOpenChange={(open) => {
            setShowBulkTagsModal(open);
            if (!open) {
              setBulkTagsToAdd([]);
              setBulkTagsToRemove([]);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Assigner des tags</DialogTitle>
              <DialogDescription>
                Ajoutez ou supprimez des tags pour {selectedDocuments.length}{" "}
                document(s) sélectionné(s)
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {/* Ajouter des tags */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Ajouter des tags</Label>
                <TagSelector
                  value={bulkTagsToAdd}
                  onAdd={(name) => {
                    setBulkTagsToAdd((prev) =>
                      prev.includes(name) ? prev : [...prev, name],
                    );
                    // Ré-assigner un tag annule sa suppression en attente
                    setBulkTagsToRemove((prev) =>
                      prev.filter((t) => t !== name),
                    );
                  }}
                  onRemove={(name) =>
                    setBulkTagsToAdd((prev) => prev.filter((t) => t !== name))
                  }
                  // On n'exclut un tag que s'il est présent sur TOUS les
                  // documents sélectionnés (intersection) : un tag manquant sur
                  // au moins un document reste proposable pour l'ajouter aux
                  // autres. On exclut aussi ceux marqués pour suppression.
                  excludeNames={(() => {
                    const selDocs = documents.filter((d) =>
                      selectedDocuments.includes(d.id),
                    );
                    if (selDocs.length === 0) return [];
                    const [first, ...rest] = selDocs;
                    const common = (first.tags || []).filter((tag) =>
                      rest.every((d) => (d.tags || []).includes(tag)),
                    );
                    return common.filter(
                      (tag) => !bulkTagsToRemove.includes(tag),
                    );
                  })()}
                  placeholder="Choisir ou créer un tag..."
                  size="sm"
                />
                <p className="text-xs text-muted-foreground">
                  Réutilisez un tag existant ou créez-en un nouveau
                </p>
              </div>

              {/* Tags existants à supprimer */}
              {(() => {
                // Collecter tous les tags uniques des documents sélectionnés
                const selectedDocs = documents.filter((d) =>
                  selectedDocuments.includes(d.id),
                );
                const allTags = [
                  ...new Set(selectedDocs.flatMap((d) => d.tags || [])),
                ];
                if (allTags.length === 0) return null;

                const visibleTags = allTags.filter(
                  (tag) => !bulkTagsToRemove.includes(tag),
                );
                if (visibleTags.length === 0) return null;

                return (
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">
                      Supprimer des tags existants
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {visibleTags.map((tag) => {
                        const c = resolveTagColor(tag, workspaceTags);
                        return (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1.5 rounded-full pl-2 pr-1 py-0.5 text-xs font-medium border"
                            style={{
                              backgroundColor: `${c}14`,
                              color: c,
                              borderColor: `${c}33`,
                            }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: c }}
                            />
                            {tag}
                            <button
                              type="button"
                              aria-label={`Supprimer le tag ${tag}`}
                              className="inline-flex items-center justify-center rounded-full h-4 w-4 hover:bg-black/10 cursor-pointer"
                              onClick={() =>
                                setBulkTagsToRemove((prev) =>
                                  prev.includes(tag) ? prev : [...prev, tag],
                                )
                              }
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Cliquez sur la croix d'un tag pour le supprimer
                    </p>
                  </div>
                );
              })()}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowBulkTagsModal(false)}
              >
                Annuler
              </Button>
              <Button
                onClick={async () => {
                  const addTags = bulkTagsToAdd
                    .map((t) => t.trim())
                    .filter((t) => t.length > 0);
                  const removeTags = bulkTagsToRemove;

                  if (addTags.length === 0 && removeTags.length === 0) {
                    toast.error(
                      "Veuillez ajouter ou supprimer au moins un tag",
                    );
                    return;
                  }

                  try {
                    await bulkUpdateTags(selectedDocuments, {
                      addTags: addTags.length > 0 ? addTags : undefined,
                      removeTags:
                        removeTags.length > 0 ? removeTags : undefined,
                    });
                    setShowBulkTagsModal(false);
                    setBulkTagsToAdd([]);
                    setBulkTagsToRemove([]);
                    setSelectedDocuments([]);
                    refetchDocs();
                  } catch (error) {
                    // Error is handled by the hook
                  }
                }}
                disabled={bulkTagsLoading}
              >
                {bulkTagsLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Appliquer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal renommer */}
        <Dialog open={showRenameModal} onOpenChange={setShowRenameModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                Renommer{" "}
                {itemToRename?.type === "folder" ? "le dossier" : "le document"}
              </DialogTitle>
              <DialogDescription>
                Entrez le nouveau nom pour "{itemToRename?.name}"
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nouveau nom"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newName.trim()) {
                    handleRename();
                  }
                }}
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowRenameModal(false)}
              >
                Annuler
              </Button>
              <Button
                onClick={handleRename}
                disabled={
                  !newName.trim() ||
                  newName === itemToRename?.name ||
                  renameDocLoading ||
                  renameFolderLoading
                }
              >
                {renameDocLoading || renameFolderLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Renommer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Document Details Panel */}
        <Dialog
          open={showDetailsPanel}
          onOpenChange={(open) => {
            setShowDetailsPanel(open);
            if (!open) {
              setSelectedDocumentDetails(null);
              setNewTag("");
            }
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader className="min-w-0 pr-6">
              <DialogTitle className="flex items-center gap-2 min-w-0">
                {selectedDocumentDetails &&
                  getFileIcon(
                    selectedDocumentDetails.mimeType,
                    selectedDocumentDetails.fileExtension,
                    "size-5",
                  )}
                <span className="truncate min-w-0 flex-1">
                  {selectedDocumentDetails?.name}
                </span>
              </DialogTitle>
              <DialogDescription>
                Détails et métadonnées du document
              </DialogDescription>
            </DialogHeader>

            {selectedDocumentDetails && (
              <div className="space-y-4 py-2 min-w-0">
                {/* File Info */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <File className="h-4 w-4" />
                    <span>Taille</span>
                  </div>
                  <div>{formatFileSize(selectedDocumentDetails.fileSize)}</div>

                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    <span>Ajouté le</span>
                  </div>
                  <div>
                    {format(
                      new Date(selectedDocumentDetails.createdAt),
                      "d MMMM yyyy à HH:mm",
                      { locale: fr },
                    )}
                  </div>

                  {selectedDocumentDetails.uploadedByName && (
                    <>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <User className="h-4 w-4" />
                        <span>Par</span>
                      </div>
                      <div>{selectedDocumentDetails.uploadedByName}</div>
                    </>
                  )}
                </div>

                <Separator />

                {/* Tags Section */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Tag className="h-4 w-4" />
                      Tags
                    </div>
                    {canEditSharedDocuments && (
                      <TagManager
                        onChanged={handleTagsRegistryChanged}
                        trigger={
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-muted-foreground"
                          >
                            Gérer
                          </Button>
                        }
                      />
                    )}
                  </div>
                  <TagSelector
                    value={selectedDocumentDetails.tags || []}
                    onAdd={handleAddTag}
                    onRemove={handleRemoveTag}
                    disabled={!canEditSharedDocuments}
                    size="sm"
                  />
                </div>

                <Separator />

                {/* Comments Section */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MessageSquare className="h-4 w-4" />
                    Commentaires
                    {(selectedDocumentDetails.comments || []).length > 0 && (
                      <Badge variant="secondary" className="text-xs">
                        {selectedDocumentDetails.comments.length}
                      </Badge>
                    )}
                  </div>
                  <ScrollArea className="max-h-40">
                    {(selectedDocumentDetails.comments || []).length > 0 ? (
                      <div className="space-y-2">
                        {selectedDocumentDetails.comments.map(
                          (comment, idx) => (
                            <div
                              key={idx}
                              className="bg-muted/50 rounded-lg p-3 text-sm"
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-medium text-xs">
                                  {comment.authorName || "Utilisateur"}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {format(
                                    new Date(comment.createdAt),
                                    "d MMM yyyy",
                                    { locale: fr },
                                  )}
                                </span>
                              </div>
                              <p className="text-muted-foreground">
                                {comment.text}
                              </p>
                            </div>
                          ),
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Aucun commentaire
                      </p>
                    )}
                  </ScrollArea>
                </div>
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0 min-w-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownload(selectedDocumentDetails)}
                className="gap-1"
              >
                <Download className="h-4 w-4" />
                Télécharger
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const url = getPreviewUrl(selectedDocumentDetails?.id);
                  if (url) window.open(url, "_blank");
                }}
                className="gap-1"
              >
                <ExternalLink className="h-4 w-4" />
                Ouvrir
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal vider la corbeille */}
        <AlertDialog
          open={showEmptyTrashModal}
          onOpenChange={setShowEmptyTrashModal}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                Vider la corbeille ?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Cette action est irréversible. Tous les éléments de la corbeille
                ({trashFolders.length} dossier(s) contenant{" "}
                {
                  trashDocuments.filter(
                    (d) =>
                      d.originalFolderId &&
                      trashedFolderIds.includes(d.originalFolderId),
                  ).length
                }{" "}
                fichier(s)
                {orphanTrashDocuments.length > 0 &&
                  ` et ${orphanTrashDocuments.length} document(s) individuels`}
                ) seront définitivement supprimés.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleEmptyTrash}
                disabled={emptyTrashLoading}
                className="bg-destructive hover:bg-destructive/90"
              >
                {emptyTrashLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  "Vider la corbeille"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Modal suppression définitive */}
        <AlertDialog
          open={showPermanentDeleteModal}
          onOpenChange={setShowPermanentDeleteModal}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                Supprimer définitivement ?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Cette action est irréversible.{" "}
                {selectedTrashDocuments.length > 0 &&
                  `${selectedTrashDocuments.length} document(s)`}
                {selectedTrashDocuments.length > 0 &&
                  selectedTrashFolders.length > 0 &&
                  " et "}
                {selectedTrashFolders.length > 0 &&
                  `${selectedTrashFolders.length} dossier(s)`}{" "}
                seront définitivement supprimé(s).
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction
                onClick={handlePermanentDelete}
                disabled={
                  permanentDeleteDocsLoading || permanentDeleteFoldersLoading
                }
                className="bg-destructive hover:bg-destructive/90"
              >
                {permanentDeleteDocsLoading || permanentDeleteFoldersLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  "Supprimer définitivement"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Modal prévisualisation de document */}
        <Dialog
          open={!!previewDocument}
          onOpenChange={(open) => !open && setPreviewDocument(null)}
        >
          <DialogContent className="max-w-[95vw] sm:max-w-6xl h-[90vh] sm:h-[85vh] flex flex-col p-0">
            <DialogHeader className="px-3 pt-3 pb-2 sm:px-6 sm:pt-6 sm:pb-4 border-b pr-12 sm:pr-14">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  {previewDocument &&
                    getFileIcon(
                      previewDocument.mimeType,
                      previewDocument.fileExtension,
                      "h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground flex-shrink-0",
                    )}
                  <div className="min-w-0">
                    <DialogTitle className="truncate text-sm sm:text-base font-normal">
                      {previewDocument?.name || previewDocument?.originalName}
                    </DialogTitle>
                    <DialogDescription className="text-xs mt-0.5 sm:mt-1">
                      {previewDocument &&
                        formatFileSize(previewDocument.fileSize)}{" "}
                      •{" "}
                      {previewDocument &&
                        format(
                          new Date(previewDocument.createdAt),
                          "dd MMM yyyy",
                          { locale: fr },
                        )}
                    </DialogDescription>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const url = getPreviewUrl(previewDocument?.id);
                      if (url) window.open(url, "_blank");
                    }}
                    className="h-8 px-2 sm:px-3"
                  >
                    <ExternalLink className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Ouvrir</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDownload(previewDocument)}
                    className="h-8 px-2 sm:px-3"
                  >
                    <Download className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Télécharger</span>
                  </Button>
                </div>
              </div>
            </DialogHeader>
            <div className="flex-1 overflow-hidden bg-muted/30">
              {previewDocument?.mimeType?.startsWith("image/") ? (
                <div className="h-full flex items-center justify-center p-4">
                  <PreviewImage
                    src={
                      getPreviewUrl(previewDocument.id) ||
                      previewDocument.fileUrl
                    }
                    alt={previewDocument.name}
                    className="max-h-full max-w-full object-contain rounded-lg shadow-lg"
                    containerClassName="h-full w-full flex items-center justify-center"
                    loaderSize="h-8 w-8"
                  />
                </div>
              ) : previewDocument?.mimeType?.startsWith("video/") ? (
                <div className="h-full flex items-center justify-center p-4">
                  <video
                    src={
                      getPreviewUrl(previewDocument.id) ||
                      previewDocument.fileUrl
                    }
                    controls
                    className="max-h-full max-w-full rounded-lg shadow-lg"
                  >
                    Votre navigateur ne supporte pas la lecture vidéo.
                  </video>
                </div>
              ) : previewDocument?.mimeType === "application/pdf" ? (
                <iframe
                  src={
                    getPreviewUrl(previewDocument.id) || previewDocument.fileUrl
                  }
                  className="w-full h-full border-0"
                  title={previewDocument.name}
                />
              ) : (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center text-muted-foreground">
                    <File className="h-16 w-16 mx-auto mb-4" />
                    <p>
                      Prévisualisation non disponible pour ce type de fichier
                    </p>
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => {
                        const url = getPreviewUrl(previewDocument?.id);
                        if (url) window.open(url, "_blank");
                      }}
                    >
                      <ExternalLink className="h-4 w-4 mr-2" />
                      Ouvrir dans un nouvel onglet
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Content area context menu */}
        {contentContextMenu && (
          <DropdownMenu
            open={!!contentContextMenu}
            onOpenChange={(open) => !open && setContentContextMenu(null)}
          >
            <DropdownMenuTrigger asChild>
              <div
                style={{
                  position: "fixed",
                  left: contentContextMenu.x,
                  top: contentContextMenu.y,
                  width: 1,
                  height: 1,
                  pointerEvents: "none",
                }}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="bottom">
              <DropdownMenuItem
                onClick={() => {
                  setContentContextMenu(null);
                  handleZipDownload();
                }}
                disabled={downloadSelectionLoading || selectionInfoLoading}
              >
                <Package className="size-4 mr-2" />
                {downloadSelectionLoading
                  ? "Préparation..."
                  : `Télécharger en ZIP (${totalSelectionCount})`}
              </DropdownMenuItem>
              {canCreateFileTransfers && (
                <DropdownMenuItem
                  onClick={() => {
                    setContentContextMenu(null);
                    setShowTransferModal(true);
                  }}
                >
                  <Send className="size-4 mr-2" />
                  {`Transférer (${totalSelectionCount})`}
                </DropdownMenuItem>
              )}
              {canEditSharedDocuments && selectedDocuments.length > 0 && (
                <DropdownMenuItem
                  onClick={() => {
                    setContentContextMenu(null);
                    openMoveModal(selectedDocuments);
                  }}
                >
                  <FolderInput className="size-4 mr-2" />
                  Déplacer
                </DropdownMenuItem>
              )}
              {canDeleteSharedDocuments &&
                (selectedDocuments.length > 0 ||
                  selectedFolders.length > 0) && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => {
                        setContentContextMenu(null);
                        if (selectedFolders.length > 0) {
                          setMultiDeletePending(true);
                          setFolderToDelete(null);
                          setShowDeleteFolderModal(true);
                        } else {
                          setShowDeleteModal(true);
                        }
                      }}
                    >
                      <Trash2 className="size-4 mr-2" />
                      {`Supprimer (${totalSelectionCount})`}
                    </DropdownMenuItem>
                  </>
                )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* ZIP Configuration Dialog */}
        <Dialog open={showZipDialog} onOpenChange={setShowZipDialog}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Configurer le téléchargement ZIP</DialogTitle>
              <DialogDescription>
                Sélectionnez les sous-dossiers à inclure dans l'archive.
              </DialogDescription>
            </DialogHeader>
            {zipSelectionInfo && (
              <div className="space-y-4 max-h-[400px] overflow-y-auto">
                {/* Folders tree (dossiers + fichiers imbriqués) */}
                {zipSelectionInfo.folders.map((folder) => (
                  <ZipTreeNode
                    key={folder.id}
                    node={folder}
                    isRoot
                    excludedSubfolders={excludedSubfolders}
                    onToggleExclusion={toggleSubfolderExclusion}
                  />
                ))}

                {/* Individual documents */}
                {zipSelectionInfo.documents.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Documents individuels
                    </div>
                    {zipSelectionInfo.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center gap-2 py-1 px-2"
                      >
                        <File className="size-3.5 text-muted-foreground/70 shrink-0" />
                        <span className="text-sm truncate flex-1">
                          {doc.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatFileSize(doc.size)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Summary */}
                <Separator />
                {(() => {
                  const folderTotals = zipSelectionInfo.folders.reduce(
                    (acc, f) => {
                      const t = computeZipNodeTotals(f, excludedSubfolders);
                      acc.files += t.files;
                      acc.size += t.size;
                      return acc;
                    },
                    { files: 0, size: 0 },
                  );
                  const docsSize = zipSelectionInfo.documents.reduce(
                    (sum, d) => sum + d.size,
                    0,
                  );
                  const totalFiles =
                    folderTotals.files + zipSelectionInfo.documents.length;
                  const totalSize = folderTotals.size + docsSize;
                  return (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Total</span>
                      <span className="font-medium">
                        {totalFiles} fichier{totalFiles > 1 ? "s" : ""} —{" "}
                        {formatFileSize(totalSize)}
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowZipDialog(false);
                  setZipSelectionInfo(null);
                }}
              >
                Annuler
              </Button>
              <Button
                onClick={handleZipDownloadConfirm}
                disabled={downloadSelectionLoading}
                className="bg-black text-white hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90"
              >
                {downloadSelectionLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                Télécharger
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Mobile floating action bar */}
        {isMobile && totalSelectionCount > 0 && !showTrash && (
          <div className="fixed bottom-4 left-4 right-4 z-50 bg-background border rounded-xl shadow-lg px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-sm font-medium">
              {totalSelectionCount} sélectionné
              {totalSelectionCount > 1 ? "s" : ""}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleZipDownload}
                disabled={downloadSelectionLoading || selectionInfoLoading}
              >
                {downloadSelectionLoading || selectionInfoLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
              </Button>
              {canCreateFileTransfers && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowTransferModal(true)}
                >
                  <Send className="h-4 w-4" />
                </Button>
              )}
              {selectedDocuments.length > 0 && (
                <>
                  {canEditSharedDocuments && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openMoveModal(selectedDocuments)}
                    >
                      <FolderInput className="h-4 w-4" />
                    </Button>
                  )}
                  {canDeleteSharedDocuments && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowDeleteModal(true)}
                      className="bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedDocuments([]);
                  setSelectedFolders([]);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
      <DocumentAutomationsModal
        open={showAutomationsModal}
        onOpenChange={setShowAutomationsModal}
        onDocumentsChanged={() => {
          refetchFolders();
          refetchDocs();
          refetchAllDocs();
          refetchTrash();
        }}
      />

      {canShareFolders && (
        <ClientAccessDialog
          open={Boolean(clientAccess)}
          onOpenChange={(open) => {
            if (!open) setClientAccess(null);
          }}
          folders={folders}
          initialFolderId={clientAccess?.folderId || null}
          isReadOnly={isReadOnly}
        />
      )}

      {/* Modal de transfert depuis documents partagés */}
      <TransferFromDocsModal
        open={showTransferModal}
        onOpenChange={(open) => {
          setShowTransferModal(open);
          if (!open) setTransferOverrideDocs(null);
        }}
        selectedDocumentIds={selectedDocuments}
        selectedFolderIds={selectedFolders}
        documents={documents}
        folders={folders}
        allDocuments={allDocuments}
        preselectedDocs={transferOverrideDocs}
        workspaceId={workspaceId}
        onTransferCreated={handleTransferCreated}
      />

      {/* Dialog succès transfert avec QR code */}
      <Dialog
        open={showTransferSuccessDialog}
        onOpenChange={setShowTransferSuccessDialog}
      >
        <DialogContent className="max-w-xs p-6 gap-0">
          <div className="flex flex-col items-center space-y-6">
            <div className="text-center space-y-2">
              <DialogTitle className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                Transfert créé
              </DialogTitle>
              <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">
                Scannez pour accéder aux fichiers
              </DialogDescription>
            </div>

            <QrCode.Root value={transferLink} encoding={{ ecc: "M" }}>
              <QrCode.Frame className="w-48 h-48 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-4 shadow-lg">
                <QrCode.Pattern className="fill-gray-900 dark:fill-white" />
              </QrCode.Frame>
            </QrCode.Root>

            <div className="text-center space-y-2">
              <div className="flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <ExternalLink className="w-4 h-4 flex-shrink-0" />
                <span className="font-mono text-xs break-all">
                  {transferLink.replace(/^https?:\/\//, "")}
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Pointez votre caméra sur le QR code
              </p>
            </div>

            <div className="flex gap-2 w-full">
              <Button
                variant="outline"
                onClick={copyTransferLink}
                className="flex-1 font-normal h-9 text-sm"
              >
                <Link2 className="w-4 h-4 mr-1.5" />
                Copier
              </Button>
              <Button
                onClick={() => {
                  openTransferLink();
                  setShowTransferSuccessDialog(false);
                }}
                className="flex-1 font-normal h-9 text-sm bg-[#5a50ff] hover:bg-[#5a50ff]/90"
              >
                <ExternalLink className="w-4 h-4 mr-1.5" />
                Ouvrir
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modale des doublons */}
      <Dialog open={showDuplicatesModal} onOpenChange={setShowDuplicatesModal}>
        <DialogContent className="max-w-4xl sm:max-w-4xl h-[90vh] !grid-rows-[auto_1fr_auto] grid">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Copy className="h-5 w-5 text-[#5a50ff]" />
              Doublons détectés
              {allDuplicateCount > 0 && (
                <Badge
                  variant="secondary"
                  className="bg-[#5a50ff]/10 text-[#5a50ff] dark:bg-[#5a50ff]/20 dark:text-[#8b83ff]"
                >
                  {allDuplicateCount} doublon{allDuplicateCount > 1 ? "s" : ""}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              {allDuplicateGroups.length > 0
                ? `${allDuplicateGroups.length} groupe${allDuplicateGroups.length > 1 ? "s" : ""} de fichiers similaires (même taille et type) détecté${allDuplicateGroups.length > 1 ? "s" : ""} dans tous vos documents.`
                : "Aucun doublon détecté dans vos documents."}
            </DialogDescription>
          </DialogHeader>

          <div className="overflow-y-auto -mx-6 px-6 min-h-0">
            {allDuplicateGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <CheckCircle2 className="h-12 w-12 mb-3 text-green-500" />
                <p className="text-sm font-medium">Aucun doublon</p>
                <p className="text-xs mt-1">Tous vos documents sont uniques.</p>
              </div>
            ) : (
              <div className="space-y-4 pb-4">
                {allDuplicateGroups.map((group, groupIndex) => (
                  <div
                    key={groupIndex}
                    className="border rounded-lg overflow-hidden"
                  >
                    <div className="bg-muted/50 px-3 py-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-medium">
                          {group.length} fichiers similaires
                        </span>
                        <span className="text-muted-foreground">
                          · {formatFileSize(group[0]?.fileSize)} ·{" "}
                          {group[0]?.mimeType || group[0]?.fileExtension}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-[#5a50ff] hover:text-[#4a40ef] hover:bg-[#5a50ff]/5 dark:text-[#8b83ff] dark:hover:bg-[#5a50ff]/10"
                        onClick={() => {
                          const sorted = [...group].sort(
                            (a, b) =>
                              new Date(a.createdAt) - new Date(b.createdAt),
                          );
                          const duplicateIds = sorted.slice(1).map((d) => d.id);
                          setSelectedDocuments(duplicateIds);
                          setSelectedFolders([]);
                          setShowDuplicatesModal(false);
                        }}
                      >
                        Sélectionner les doublons
                      </Button>
                    </div>
                    <div className="divide-y">
                      {[...group]
                        .sort(
                          (a, b) =>
                            new Date(a.createdAt) - new Date(b.createdAt),
                        )
                        .map((doc, docIndex) => (
                          <div
                            key={doc.id}
                            className={cn(
                              "flex items-center gap-3 px-3 py-2 text-sm",
                              docIndex === 0 &&
                                "bg-green-50/50 dark:bg-green-900/10",
                            )}
                          >
                            {getFileIcon(
                              doc.mimeType,
                              doc.fileExtension,
                              "h-4 w-4 flex-shrink-0 text-muted-foreground",
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="truncate font-medium">
                                {doc.originalName}
                              </p>
                              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                                <Folder className="h-3 w-3" />
                                {getFolderName(doc.folderId)}
                                <span>·</span>
                                {format(
                                  new Date(doc.createdAt),
                                  "dd MMM yyyy",
                                  { locale: fr },
                                )}
                              </p>
                            </div>
                            {docIndex === 0 && (
                              <Badge
                                variant="outline"
                                className="text-[10px] h-5 border-green-300 text-green-700 dark:border-green-700 dark:text-green-400 flex-shrink-0"
                              >
                                Original
                              </Badge>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {allDuplicateGroups.length > 0 && (
            <DialogFooter className="sm:justify-between gap-2">
              <Button
                variant="outline"
                onClick={() => setShowDuplicatesModal(false)}
                className="font-normal"
              >
                Fermer
              </Button>
              <Button
                variant="default"
                className="bg-[#5a50ff] hover:bg-[#4a40ef] text-white font-normal"
                onClick={() => {
                  const allDuplicateIds = [];
                  allDuplicateGroups.forEach((group) => {
                    const sorted = [...group].sort(
                      (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
                    );
                    sorted.slice(1).forEach((d) => allDuplicateIds.push(d.id));
                  });
                  setSelectedDocuments(allDuplicateIds);
                  setSelectedFolders([]);
                  setShowDuplicatesModal(false);
                }}
              >
                Sélectionner tous les doublons ({allDuplicateCount})
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
