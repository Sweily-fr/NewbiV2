import React, {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
  Suspense,
  lazy,
} from "react";
import { flushSync } from "react-dom";
import {
  LoaderCircle,
  X,
  CalendarIcon,
  Clock,
  FileText,
  MessageSquare,
  Flag,
  Users,
  UserPlus,
  Columns,
  Tag,
  Paperclip,
  Play,
  Square,
  Euro,
  Lock,
  Circle,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/src/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
} from "@/src/components/ui/dropdown-menu";
import { Badge } from "@/src/components/ui/badge";
import { Calendar } from "@/src/components/ui/calendar";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/src/components/ui/tabs";
import { UserAvatar } from "@/src/components/ui/user-avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/src/components/ui/tooltip";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Checklist } from "@/src/components/Checklist";
// TaskActivity est lourd (1600+ lignes) — chargé en lazy pour ne pas bloquer
// l'ouverture du modal. Un skeleton est affiché en attendant le chunk.
const TaskActivity = lazy(() =>
  import("./TaskActivity").then((m) => ({ default: m.TaskActivity })),
);
import { TimerControls } from "./TimerControls";
import { LocalTimerControls } from "./LocalTimerControls";
import {
  calculateTaskAmount,
  formatTaskAmount,
  getEffectiveSeconds,
} from "./taskAmount";
import { TaskImageUpload } from "./TaskImageUpload";
import { useTaskImageUpload } from "../hooks/useTaskImageUpload";
import { useAssignedMembersInfo } from "@/src/hooks/useAssignedMembersInfo";
import { cn } from "@/src/lib/utils";
import { useSubscriptionAccess } from "@/src/hooks/useSubscriptionAccess";
import { useMyPermissions } from "@/src/hooks/useMyPermissions";
import { useTaskViewers } from "../hooks/useTaskPresence";
import { TaskViewersBanner, PRESENCE_RING_CLASS } from "./TaskViewers";
import { perfMark } from "@/src/utils/kanbanPerf";

// Sub-components extracted for maintainability
import { PendingCommentsView } from "./task-modal/PendingCommentsView";
import { TaskDescriptionField } from "./task-modal/TaskDescriptionField";
import { isCollabDescriptionEnabled } from "./task-modal/collabConfig";
import { useSession } from "@/src/lib/auth-client";
import { TaskModalHeader } from "./task-modal/TaskModalHeader";
import { LinkedTasksField } from "./task-modal/LinkedTasksField";
import { SocialPostSection } from "./social/SocialPostSection";
import { ConvertTaskToSocialPostButton } from "./social/SocialPostsProvider";
import { computeAutoSaveSignature } from "../hooks/taskFormSignature";

/**
 * Affiche le temps suivi avec les secondes, et défile en direct (1 s) quand le
 * timer est en cours. Utilisé comme déclencheur du popover de contrôle du timer.
 */
function TaskTimeLabel({ timeTracking, readOnly = false }) {
  const isRunning = !!timeTracking?.isRunning;
  // Re-render chaque seconde uniquement quand le timer tourne.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  const totalSeconds = getEffectiveSeconds(timeTracking);

  if (totalSeconds <= 0 && !isRunning) {
    // Lecture seule : pas d'invitation à démarrer le chronomètre
    if (readOnly) {
      return (
        <span className="text-sm" style={{ color: "#8D8D8D" }}>
          Vide
        </span>
      );
    }
    return (
      <>
        <Play className="h-3 w-3" style={{ color: "#8D8D8D" }} />
        <span className="text-sm" style={{ color: "#8D8D8D" }}>
          Start
        </span>
      </>
    );
  }

  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const formatted =
    h > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${m}m ${s}s` : `${s}s`;

  if (isRunning) {
    return (
      <>
        <Square className="h-3 w-3 fill-red-500 text-red-500" />
        <span className="text-sm text-red-500 font-medium tabular-nums">
          {formatted}
        </span>
      </>
    );
  }

  return (
    <span className="text-sm text-foreground/70 tabular-nums">{formatted}</span>
  );
}

// Classes d'interaction retirées d'un déclencheur affiché en lecture seule
const INTERACTIVE_CLASS = /^(cursor-pointer|hover:\S+|transition(-\S+)?)$/;

/**
 * Déclencheur d'un sélecteur de la fiche (status, dates, priorité, tags,
 * membres, temps). Sans le droit de modifier, la valeur est affichée en
 * lecture simple : même contenu dans un bloc non interactif (ni menu, ni
 * survol, ni curseur cliquable, ni focus clavier).
 */
function PickerTrigger({ canEdit, trigger: Trigger, children }) {
  if (canEdit) return <Trigger asChild>{children}</Trigger>;
  const { className = "", style, children: content } = children.props;
  const readOnlyClassName = className
    .split(/\s+/)
    .filter((c) => c && !INTERACTIVE_CLASS.test(c))
    .join(" ");
  return (
    <div className={cn(readOnlyClassName, "w-fit")} style={style}>
      {content}
    </div>
  );
}

// Checklist en lecture seule (rôle sans écriture) : ni ajout, ni coche, ni
// suppression. Même rendu que le composant Checklist partagé.
function ChecklistReadOnly({ items = [] }) {
  if (!items?.length) return null;
  const completedCount = items.filter((item) => item?.completed).length;
  const progress = Math.round((completedCount / items.length) * 100);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-base font-semibold">Checklist</h4>
        <span className="text-xs text-muted-foreground">
          {completedCount} sur {items.length} ({progress}%)
        </span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${progress}%`, backgroundColor: "#5b50FF" }}
        />
      </div>
      <div className="space-y-1">
        {items.map((item, index) => (
          <div key={item?.id || index} className="flex items-center gap-2 py-1">
            {item?.completed ? (
              <div
                className="flex items-center justify-center rounded-full flex-shrink-0"
                style={{
                  width: "20px",
                  height: "20px",
                  backgroundColor: "#5b50FF",
                }}
              >
                <CheckCircle2 className="h-5 w-5 text-white" />
              </div>
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground flex-shrink-0" />
            )}
            <span
              className={`flex-1 text-sm ${item?.completed ? "line-through text-muted-foreground" : ""}`}
            >
              {item?.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TaskActivityFallback() {
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="h-8 w-32 bg-muted/60 rounded animate-pulse" />
      <div className="h-16 w-full bg-muted/40 rounded animate-pulse" />
      <div className="h-16 w-3/4 bg-muted/40 rounded animate-pulse" />
    </div>
  );
}

/* legacy-removed
  if (!form) return "";
  const tagsKey = Array.isArray(form.tags)
    ? form.tags.map((t) => t?.name || "").join("|")
    : "";
  const checklistKey = Array.isArray(form.checklist)
    ? form.checklist
        .map((i) => `${i?.id || ""}:${i?.text || ""}:${i?.completed ? 1 : 0}`)
        .join("|")
    : "";
  const membersKey = Array.isArray(form.assignedMembers)
    ? form.assignedMembers.join("|")
    : "";
  return [
    form.title || "",
    form.description || "",
    form.status || "",
    form.priority || "",
    form.startDate || "",
    form.dueDate || "",
    form.columnId || "",
    tagsKey,
    checklistKey,
    membersKey,
  ].join("");
}

/**
 * Modal pour créer ou modifier une tâche
 */
export function TaskModal({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  isEditing = false,
  taskForm,
  setTaskForm,
  board,
  prevTask: prevTaskProp = null,
  nextTask: nextTaskProp = null,
  currentIndex: currentIndexProp = -1,
  totalTasks: totalTasksProp = 0,
  workspaceId,
  addTag,
  removeTag,
  addChecklistItem,
  toggleChecklistItem,
  removeChecklistItem,
  addPendingComment,
  removePendingComment,
  updatePendingComment,
  openEditTaskModal,
  openLinkedTask,
  initialFormRef: externalInitialFormRef,
  localMutationRef,
  // Membres / tags / checklist envoyés élément par élément (édition)
  taskFieldOps = null,
}) {
  const { isReadOnly, isOwner } = useSubscriptionAccess();
  // Droits du rôle (tout autorisé tant que la grille n'est pas chargée) :
  // remplir la tâche = « create » à la création, « edit » ensuite (dates,
  // membres, checklist, description, pièces jointes…). Retirer une pièce
  // jointe modifie la tâche : « edit » aussi (exigé par deleteTaskImage).
  const { canDo, isReady } = useMyPermissions();
  const canEditKanban =
    !isReady || canDo("kanban", isEditing ? "edit" : "create");
  // Pièces jointes choisies à la création : envoyées après createTask par
  // uploadTaskImage, qui exige « edit » → bloc masqué sans ce droit
  const canAttachKanban = isEditing || !isReady || canDo("kanban", "edit");
  // Ajout, modification et suppression des commentaires
  const canCommentKanban = !isReady || canDo("kanban", "comment");
  // Sélecteurs (status, dates, priorité, tags, membres) fermés en lecture seule
  const pickerOpen = canEditKanban ? undefined : false;
  // Autres membres qui ont aussi cette tâche ouverte (présence temps réel)
  const viewers = useTaskViewers(isEditing ? taskForm?.id : null);
  // Identité affichée sur le curseur dans l'éditeur collaboratif
  const { data: session } = useSession();
  const collabUser = useMemo(() => {
    const u = session?.user;
    if (!u) return null;
    const name = [u.name, u.lastName].filter(Boolean).join(" ") || u.email;
    return { name, image: u.image || null };
  }, [session?.user]);
  const hasViewers = viewers.length > 0;
  const readOnlyTooltip = isReadOnly
    ? isOwner
      ? "Mode lecture seule · Renouvelez votre abonnement"
      : "Mode lecture seule · Contactez l'administrateur"
    : undefined;

  // Navigation prev/next entre tâches — calculée par le parent pour éviter
  // que TaskModal dépende de board.tasks (qui change à chaque subscription).
  const prevTask = prevTaskProp;
  const nextTask = nextTaskProp;
  const currentIndex = currentIndexProp;
  const totalTasks = totalTasksProp;

  // Mesure : premier render du TaskModal avec isOpen=true
  const firstOpenRef = useRef(false);
  if (isOpen && !firstOpenRef.current) {
    firstOpenRef.current = true;
    perfMark("TaskModal render isOpen=true");
  }
  if (!isOpen && firstOpenRef.current) {
    firstOpenRef.current = false;
  }

  // Mesure : après le premier paint (commit + browser paint)
  useEffect(() => {
    if (!isOpen) return;
    perfMark("TaskModal useEffect (after commit)");
    let rafId;
    rafId = requestAnimationFrame(() => {
      perfMark("TaskModal first paint (after rAF)");
    });
    return () => cancelAnimationFrame(rafId);
  }, [isOpen]);

  // flushPendingSaveRef : filled later (after autoSaveRef/triggerAutoSaveRef are declared)
  // pour pouvoir flusher depuis goToPrev/goToNext qui sont mémorisés tôt.
  const flushPendingSaveRef = useRef(null);

  const goToPrev = useCallback(() => {
    if (prevTask && openEditTaskModal) {
      flushPendingSaveRef.current?.();
      openEditTaskModal(prevTask);
    }
  }, [prevTask, openEditTaskModal]);
  const goToNext = useCallback(() => {
    if (nextTask && openEditTaskModal) {
      flushPendingSaveRef.current?.();
      openEditTaskModal(nextTask);
    }
  }, [nextTask, openEditTaskModal]);

  // Ouvrir une tâche liée : même mécanique que prev/next (on flushe la
  // sauvegarde en attente avant de changer de tâche ou de tableau).
  const handleOpenLinkedTask = useCallback(
    (linkedTask) => {
      if (!linkedTask || !openLinkedTask) return;
      flushPendingSaveRef.current?.();
      openLinkedTask(linkedTask);
    },
    [openLinkedTask],
  );

  const handleLinkedTasksChange = useCallback(
    (nextLinkedTasks) => {
      setTaskForm((prev) => ({ ...prev, linkedTasks: nextLinkedTasks }));
    },
    [setTaskForm],
  );

  // Raccourcis clavier pour navigation
  useEffect(() => {
    if (!isOpen || !isEditing) return;
    const handleKey = (e) => {
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.isContentEditable
      )
        return;
      if (e.altKey && e.key === "ArrowUp") {
        e.preventDefault();
        goToPrev();
      }
      if (e.altKey && e.key === "ArrowDown") {
        e.preventDefault();
        goToNext();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, isEditing, goToPrev, goToNext]);
  // Titre auto-extensible : le textarea grandit en hauteur pour afficher
  // un titre long sur plusieurs lignes au lieu de le tronquer.
  const titleRef = useRef(null);
  const autoResizeTitle = useCallback((el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);
  useEffect(() => {
    // Différé après le paint : à l'ouverture, la largeur du modal n'est pas
    // encore stabilisée et scrollHeight ne renverrait qu'une seule ligne.
    const id = requestAnimationFrame(() => autoResizeTitle(titleRef.current));
    return () => cancelAnimationFrame(id);
  }, [taskForm.title, isOpen, autoResizeTitle]);

  // Optimisation: handlers mémorisés pour éviter les re-renders
  const handleTitleChange = useCallback(
    (e) => {
      autoResizeTitle(e.target);
      setTaskForm((prev) => ({ ...prev, title: e.target.value }));
    },
    [setTaskForm, autoResizeTitle],
  );

  const handleNewTagChange = useCallback(
    (e) => {
      setTaskForm((prev) => ({ ...prev, newTag: e.target.value }));
    },
    [setTaskForm],
  );

  // ── Membres, tags, checklist ──────────────────────────────────────────
  // En édition, chaque changement part tout de suite en mutation atomique
  // (taskFieldOps) ; en création, il reste dans le formulaire jusqu'à
  // « Créer la tâche ».
  const listOps = isEditing && taskFieldOps ? taskFieldOps : null;

  const handleChecklistChange = useCallback(
    (updatedItems) => {
      if (listOps) {
        if (canEditKanban) listOps.changeChecklist(updatedItems);
        return;
      }
      setTaskForm((prev) => ({ ...prev, checklist: updatedItems }));
    },
    [setTaskForm, listOps, canEditKanban],
  );

  const handleTagAdd = useCallback(
    (rawName) => {
      const name = (rawName || "").trim();
      if (!name) return;
      if (listOps) {
        if (canEditKanban) listOps.addTag({ name, className: "" });
        return;
      }
      setTaskForm((prev) =>
        (prev.tags || []).some(
          (t) => (t?.name || "").toLowerCase() === name.toLowerCase(),
        )
          ? prev
          : { ...prev, tags: [...(prev.tags || []), { name, className: "" }] },
      );
    },
    [setTaskForm, listOps, canEditKanban],
  );

  const handleTagRemove = useCallback(
    (tagName) => {
      if (listOps) {
        if (canEditKanban) listOps.removeTag(tagName);
        return;
      }
      setTaskForm((prev) => ({
        ...prev,
        tags: (prev.tags || []).filter((t) => t?.name !== tagName),
      }));
    },
    [setTaskForm, listOps, canEditKanban],
  );

  const handleTagsClear = useCallback(() => {
    if (listOps) {
      if (canEditKanban) listOps.clearTags();
      return;
    }
    setTaskForm((prev) => ({ ...prev, tags: [] }));
  }, [setTaskForm, listOps, canEditKanban]);

  // Hook pour l'upload d'images (uniquement en mode édition avec un taskId)
  const taskId = taskForm.id || taskForm._id;
  // Tâche reprise par « Programmer en post » (texte, échéance, pièces jointes)
  const socialSourceTask = useMemo(
    () =>
      taskId
        ? {
            id: taskId,
            title: taskForm.title,
            description: taskForm.description,
            dueDate: taskForm.dueDate,
            images: taskForm.images,
          }
        : null,
    [
      taskId,
      taskForm.title,
      taskForm.description,
      taskForm.dueDate,
      taskForm.images,
    ],
  );
  const boardId = board?.id;
  const {
    isUploading: isUploadingImage,
    uploadProgress,
    uploadImage,
    deleteImage,
    handleDrop: handleImageDrop,
  } = useTaskImageUpload(taskId, workspaceId, boardId);

  // Handler pour l'upload de fichiers dans la description (mode édition)
  const handleDescriptionImageUpload = useCallback(
    async (files) => {
      if (!taskId) return;

      const uploadedImages = [];
      for (const file of files) {
        const result = await uploadImage(file, "description");
        if (result) {
          uploadedImages.push(result);
        }
      }

      // Mettre à jour le formulaire avec les nouvelles images
      // On déduplique par id car la subscription temps réel peut avoir déjà
      // synchronisé taskForm.images depuis le cache Apollo avant qu'on arrive ici
      if (uploadedImages.length > 0) {
        setTaskForm((prev) => {
          const existingIds = new Set(
            (prev.images || []).map((img) => img.id).filter(Boolean),
          );
          const newImages = uploadedImages.filter(
            (img) => !existingIds.has(img.id),
          );
          if (newImages.length === 0) return prev;
          return {
            ...prev,
            images: [...(prev.images || []), ...newImages],
          };
        });
      }
    },
    [taskId, uploadImage, setTaskForm],
  );

  // Handlers pour le mode local (création de tâche - fichiers en attente)
  const handleAddPendingFiles = useCallback(
    (files) => {
      setTaskForm((prev) => ({
        ...prev,
        pendingFiles: [...(prev.pendingFiles || []), ...files],
      }));
    },
    [setTaskForm],
  );

  const handleRemovePendingFile = useCallback(
    (index) => {
      setTaskForm((prev) => ({
        ...prev,
        pendingFiles: (prev.pendingFiles || []).filter((_, i) => i !== index),
      }));
    },
    [setTaskForm],
  );

  // Handler pour supprimer une image
  const handleDeleteImage = useCallback(
    async (imageId) => {
      const success = await deleteImage(imageId);
      if (success) {
        setTaskForm((prev) => ({
          ...prev,
          images: (prev.images || []).filter((img) => img.id !== imageId),
        }));
      }
    },
    [deleteImage, setTaskForm],
  );

  const handleTimeChange = useCallback(
    (e) => {
      const time = e.target.value;
      if (!time) return;

      setTaskForm((prev) => {
        if (!prev.dueDate) return prev;

        const [hours, minutes] = time.split(":").map(Number);
        const newDate = new Date(prev.dueDate);
        newDate.setHours(hours, minutes, 0, 0);
        return { ...prev, dueDate: newDate.toISOString() };
      });
    },
    [setTaskForm],
  );

  const handleDateChange = useCallback(
    (date) => {
      if (!date) {
        setTaskForm((prev) => ({ ...prev, dueDate: "" }));
        return;
      }

      setTaskForm((prev) => {
        // Si une date est déjà définie, on conserve l'heure existante
        if (prev.dueDate) {
          const existingDate = new Date(prev.dueDate);
          date.setHours(
            existingDate.getHours(),
            existingDate.getMinutes(),
            0,
            0,
          );
        } else {
          // Par défaut, on met 18h00 comme heure
          date.setHours(18, 0, 0, 0);
        }

        const isoDate = date.toISOString();

        return { ...prev, dueDate: isoDate };
      });
    },
    [setTaskForm],
  );

  // Mémoriser les props pour TaskActivity (ne change que si comments/activity changent)
  const taskActivityData = useMemo(
    () => ({
      id: taskForm.id || taskForm._id,
      comments: taskForm.comments || [],
      activity: taskForm.activity || [],
      claudeWorkingSince: taskForm.claudeWorkingSince || null,
      claudeCodingSince: taskForm.claudeCodingSince || null,
      userId: taskForm.userId,
    }),
    [
      taskForm.id,
      taskForm._id,
      taskForm.comments,
      taskForm.activity,
      taskForm.claudeWorkingSince,
      taskForm.claudeCodingSince,
      taskForm.userId,
    ],
  );

  // Convert priority to uppercase for the Select component
  const getDisplayPriority = (priority) => {
    if (!priority) return "NONE";
    return priority.toUpperCase();
  };

  // Convert priority to lowercase for submission
  const getSubmitPriority = (priority) => {
    if (!priority) return "";
    return priority.toLowerCase();
  };

  const handleSubmit = () => {
    if (!taskForm.title.trim()) {
      return;
    }

    // Convert priority to lowercase before submission
    const formData = {
      ...taskForm,
      priority: getSubmitPriority(taskForm.priority),
    };

    // Call the parent's onSubmit with the updated form data
    onSubmit(formData);
  };

  // Auto-save en mode édition — sauvegarde uniquement quand aucun champ texte n'est focus
  const autoSaveRef = useRef(null);
  // Utiliser le ref partagé du hook si disponible, sinon fallback local (mode création)
  const localInitialFormRef = useRef(null);
  const initialFormRef = externalInitialFormRef || localInitialFormRef;
  const textInputFocusedRef = useRef(false);

  // Ref sur la dernière valeur connue de assignedMembers pour éviter les
  // closures stale dans handleMemberToggle lors de clics rapides (React
  // ne flush pas le state entre deux clics consécutifs).
  const assignedMembersRef = useRef(taskForm?.assignedMembers || []);
  useEffect(() => {
    assignedMembersRef.current = taskForm?.assignedMembers || [];
  }, [taskForm?.assignedMembers]);

  // Capturer l'état initial à l'ouverture (signature légère)
  useEffect(() => {
    if (isOpen && isEditing) {
      initialFormRef.current = computeAutoSaveSignature(taskForm);
    }
  }, [isOpen, isEditing]);

  // Fonction de sauvegarde réutilisable
  const triggerAutoSave = useCallback(() => {
    if (!isOpen || !isEditing || !taskForm?.title?.trim()) return;
    // Rôle sans écriture : l'API refuserait, on n'envoie rien
    if (!canEditKanban) return;
    const current = computeAutoSaveSignature(taskForm);
    if (current === initialFormRef.current) return;
    // Marquer que c'est une mutation locale pour éviter que le hook
    // ne re-synchronise le form avec les données du board
    if (localMutationRef) localMutationRef.current = true;
    const formData = {
      ...taskForm,
      priority: getSubmitPriority(taskForm.priority),
    };
    onSubmit(formData);
    initialFormRef.current = current;
  }, [isOpen, isEditing, taskForm, onSubmit, localMutationRef, canEditKanban]);

  // Ref qui pointe toujours vers la dernière version de triggerAutoSave.
  // Assigné pendant le render (pas dans un effect) pour garantir que le flush
  // utilise le taskForm le plus récent, même si le flush est appelé avant
  // que les effects de ce render n'aient commité.
  const triggerAutoSaveRef = useRef(triggerAutoSave);
  triggerAutoSaveRef.current = triggerAutoSave;

  // Ref sur le DescriptionEditor pour forcer la propagation de son contenu
  // vers taskForm.description avant un flush (ex: Escape sans blur préalable).
  const descriptionEditorRef = useRef(null);

  // Flush immédiat : commit l'éditeur de description (déjà propagé à chaque
  // keystroke via handleInput, donc no-op dans 99% des cas), annule un timer
  // en attente, puis sauvegarde.
  //
  // Important : on N'utilise PLUS `flushSync` ici. C'était utilisé pour
  // garantir que triggerAutoSave lise la dernière description, mais le
  // DescriptionEditor propage déjà chaque keystroke via onChange, donc
  // taskForm.description est toujours à jour. Le flushSync coûtait des
  // dizaines de ms de blocage main thread à la fermeture pour rien.
  const flushAutoSave = useCallback(() => {
    if (descriptionEditorRef.current?.commit) {
      descriptionEditorRef.current.commit();
    }
    if (autoSaveRef.current) {
      clearTimeout(autoSaveRef.current);
      autoSaveRef.current = null;
    }
    triggerAutoSaveRef.current?.();
  }, []);
  // Exposer flushAutoSave à goToPrev/goToNext via un ref.
  flushPendingSaveRef.current = flushAutoSave;

  // Auto-save quand taskForm change.
  // - Champ texte focus : on attend le blur (cf. handleTextInputBlur → flushAutoSave)
  //   pour ne pas spammer une activité "a modifié la description" à chaque frappe.
  // - Autres champs : sauvegarde immédiate.
  useEffect(() => {
    if (!isOpen || !isEditing || !taskForm?.title?.trim()) return;

    const current = computeAutoSaveSignature(taskForm);
    if (current === initialFormRef.current) return;

    if (autoSaveRef.current) clearTimeout(autoSaveRef.current);

    // Si l'utilisateur est encore en train de taper dans un champ texte,
    // on diffère la sauvegarde au blur (handleTextInputBlur). Cela évite
    // de générer plusieurs entrées d'activité pour une seule édition.
    if (textInputFocusedRef.current) {
      return;
    }

    triggerAutoSave();

    return () => {
      if (autoSaveRef.current) clearTimeout(autoSaveRef.current);
    };
  }, [isOpen, isEditing, taskForm, triggerAutoSave]);

  // Filet de sécurité : si le modal se ferme / démonte avec une sauvegarde en attente, la flusher.
  useEffect(() => {
    if (!isOpen || !isEditing) return;
    return () => {
      if (autoSaveRef.current) {
        clearTimeout(autoSaveRef.current);
        autoSaveRef.current = null;
        triggerAutoSaveRef.current?.();
      }
    };
  }, [isOpen, isEditing]);

  // Handlers pour tracker le focus des champs texte
  const handleTextInputFocus = useCallback(() => {
    textInputFocusedRef.current = true;
  }, []);

  const handleTextInputBlur = useCallback(() => {
    textInputFocusedRef.current = false;
    // Flush immédiat au blur si une sauvegarde est en attente
    flushAutoSave();
  }, [flushAutoSave]);

  // Fermeture du modal : on ferme IMMÉDIATEMENT (ressenti instantané),
  // la sauvegarde part en background. Le commit() de l'éditeur est sync
  // mais ne bloque pas (pas de flushSync) — la mutation Apollo elle aussi
  // est async. Si l'utilisateur a tapé du texte juste avant Escape, c'est
  // déjà propagé via handleInput à chaque keystroke.
  const handleClose = useCallback(() => {
    // Commit éventuel + sauvegarde, sans bloquer le close
    if (descriptionEditorRef.current?.commit) {
      descriptionEditorRef.current.commit();
    }
    if (autoSaveRef.current) {
      clearTimeout(autoSaveRef.current);
      autoSaveRef.current = null;
    }
    // Save fire-and-forget, mutation Apollo en arrière-plan
    triggerAutoSaveRef.current?.();
    // Ferme immédiatement
    onClose?.();
  }, [onClose]);

  // Toggle membre : assignTaskMember / unassignTaskMember (mutations
  // atomiques) en édition, formulaire seul en création.
  //
  // IMPORTANT : on lit l'état courant depuis un ref (et non depuis `taskForm`
  // via closure) pour gérer correctement les clics rapides : deux clics avant
  // un re-render verraient la même closure et enverraient deux assignations
  // au lieu d'une assignation puis d'un retrait.
  const handleMemberToggle = useCallback(
    (memberId) => {
      // Rôle sans écriture : l'API refuserait
      if (listOps && !canEditKanban) return;
      const current = assignedMembersRef.current || [];
      const assign = !current.includes(memberId);
      const newMembers = assign
        ? [...current, memberId]
        : current.filter((id) => id !== memberId);

      // Mettre à jour le ref IMMÉDIATEMENT pour que le prochain clic (même
      // avant re-render) voit la nouvelle valeur.
      assignedMembersRef.current = newMembers;

      if (listOps) {
        listOps.setMember(memberId, assign);
        return;
      }
      setTaskForm((prev) => ({ ...prev, assignedMembers: newMembers }));
    },
    [setTaskForm, listOps, canEditKanban],
  );

  // Gestion de la date d'échéance
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);
  const [priorityPopoverOpen, setPriorityPopoverOpen] = useState(false);
  const [membersPopoverOpen, setMembersPopoverOpen] = useState(false);
  const [showDescription, setShowDescription] = useState(
    !!taskForm.description,
  );
  const [tagsInputFocused, setTagsInputFocused] = useState(false);

  // Synchroniser showDescription quand la description change (ex: chargement async)
  useEffect(() => {
    if (taskForm.description) {
      setShowDescription(true);
    }
  }, [taskForm.description]);

  // Récupérer les infos des membres assignés (et du créateur de la tâche)
  const membersAndCreatorIds = [
    ...(taskForm.assignedMembers || []),
    ...(taskForm.userId ? [taskForm.userId] : []),
  ];
  const { members: membersInfo } = useAssignedMembersInfo(membersAndCreatorIds);

  // Générer une couleur pour un tag basée sur son nom
  const getTagColor = (tagName) => {
    const colors = [
      { bg: "#DBEAFE", text: "#1D4ED8", border: "#BFDBFE" }, // blue
      { bg: "#DCFCE7", text: "#15803D", border: "#BBF7D0" }, // green
      { bg: "#FEF3C7", text: "#B45309", border: "#FDE68A" }, // amber
      { bg: "#FEE2E2", text: "#B91C1C", border: "#FECACA" }, // red
      { bg: "#EDE9FE", text: "#6D28D9", border: "#DDD6FE" }, // violet
      { bg: "#FCE7F3", text: "#BE185D", border: "#FBCFE8" }, // pink
      { bg: "#CFFAFE", text: "#0E7490", border: "#A5F3FC" }, // cyan
      { bg: "#FFEDD5", text: "#C2410C", border: "#FED7AA" }, // orange
    ];

    // Utiliser le hash du nom pour choisir une couleur de façon consistante
    let hash = 0;
    for (let i = 0; i < tagName.length; i++) {
      hash = tagName.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % colors.length;
    return colors[index];
  };

  // Formater la date pour l'affichage
  const formatDate = (dateString) => {
    if (!dateString) return "Choisir une date";
    const date = new Date(dateString);
    return format(date, "PPP", { locale: fr });
  };

  // Formater l'heure pour l'affichage
  const formatTimeDisplay = (dateString) => {
    if (!dateString) return "18:00";
    const date = new Date(dateString);
    return date.toTimeString().slice(0, 5);
  };

  // Formater pour l'input time (HH:MM)
  const formatTimeInput = (dateString) => {
    if (!dateString) return "18:00";
    const date = new Date(dateString);
    return date.toTimeString().slice(0, 5);
  };

  // Formater la date de création
  const formatCreatedDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return format(date, "d MMMM yyyy 'à' HH:mm", { locale: fr });
  };

  // Trouver le créateur de la tâche
  const getCreatorInfo = () => {
    if (!taskForm.userId) {
      return { name: "Inconnu", image: null };
    }

    // D'abord chercher dans les membres du board
    const creatorFromBoard = board?.members?.find(
      (m) => String(m.id) === String(taskForm.userId),
    );
    if (creatorFromBoard) {
      return { name: creatorFromBoard.name, image: creatorFromBoard.image };
    }

    // Sinon utiliser les infos chargées via useAssignedMembersInfo
    const creatorFromQuery = membersInfo?.find(
      (m) => String(m.id) === String(taskForm.userId),
    );
    if (creatorFromQuery) {
      return { name: creatorFromQuery.name, image: creatorFromQuery.image };
    }

    return { name: "Inconnu", image: null };
  };

  // Ne rendre que la version (desktop OU mobile) correspondant au viewport.
  // Avant : les DEUX versions étaient rendues en parallèle (hidden via CSS)
  // → 2x le coût de render JSX/React pour rien.
  const [isLgDesktop, setIsLgDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsLgDesktop(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        noAnimation
        className={`!max-w-[calc(100vw-2rem)] !w-[calc(100vw-2rem)] h-[calc(100vh-2rem)] p-0 bg-card text-card-foreground overflow-hidden flex flex-col ${
          hasViewers ? PRESENCE_RING_CLASS : ""
        }`}
      >
        <DialogDescription className="sr-only">
          {isEditing
            ? "Détails et édition de la tâche"
            : "Création d'une nouvelle tâche"}
        </DialogDescription>
        {/* Version Desktop : 2 colonnes */}
        {isLgDesktop && (
          <div className="flex flex-col h-full">
            <TaskModalHeader
              isEditing={isEditing}
              board={board}
              taskForm={taskForm}
              prevTask={prevTask}
              nextTask={nextTask}
              currentIndex={currentIndex}
              totalTasks={totalTasks}
              goToPrev={goToPrev}
              goToNext={goToNext}
              viewers={viewers}
            />

            <div className="flex flex-1 min-h-0">
              {/* Partie gauche : Formulaire */}
              <div className="flex-1 flex flex-col border-r">
                {isEditing ? (
                  <DialogHeader className="sr-only">
                    <DialogTitle>Modifier la tâche</DialogTitle>
                  </DialogHeader>
                ) : (
                  <DialogHeader className="px-6 py-4 border-b border-border relative flex-shrink-0">
                    <DialogTitle className="text-lg font-semibold">
                      Créer une nouvelle tâche
                    </DialogTitle>
                  </DialogHeader>
                )}

                <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 h-0 min-h-0">
                  {isEditing && !canEditKanban && (
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted/40 text-xs text-muted-foreground w-fit">
                      <Lock className="h-3 w-3" />
                      Lecture seule · Votre rôle ne permet pas de modifier cette
                      tâche
                    </div>
                  )}
                  {/* Titre — gros, hover gris, focus border + montant à droite */}
                  <div className="flex items-start gap-3">
                    {canEditKanban ? (
                      <textarea
                        ref={titleRef}
                        value={taskForm.title}
                        onChange={handleTitleChange}
                        rows={1}
                        onFocus={(e) => {
                          e.target.setSelectionRange(0, 0);
                          handleTextInputFocus();
                        }}
                        onBlur={handleTextInputBlur}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            e.target.blur();
                          }
                        }}
                        className="flex-1 min-w-0 resize-none overflow-hidden leading-snug break-words text-2xl font-semibold text-foreground bg-transparent outline-none caret-[#5A50FF] px-2 py-1 -mx-2 rounded-md border border-transparent hover:bg-muted/40 focus:bg-transparent focus:border-border/60 transition-all placeholder:text-muted-foreground/30"
                        placeholder="Titre de la tâche"
                      />
                    ) : (
                      // Lecture seule : titre en texte simple
                      <p className="flex-1 min-w-0 leading-snug break-words text-2xl font-semibold text-foreground px-2 py-1 -mx-2 border border-transparent">
                        {taskForm.title}
                      </p>
                    )}
                    {(() => {
                      const amount = calculateTaskAmount(taskForm.timeTracking);
                      if (amount == null) return null;
                      return (
                        <Badge
                          variant="outline"
                          className="flex-shrink-0 inline-flex items-center gap-1 py-1 px-2.5 text-sm font-medium rounded-md text-foreground/80 tabular-nums"
                        >
                          <Euro className="h-3.5 w-3.5" />
                          <span>{formatTaskAmount(amount)}</span>
                        </Badge>
                      );
                    })()}
                  </div>

                  {/* Grille 2 colonnes : Status à Tags */}
                  <div className="grid grid-cols-2 gap-x-8 gap-y-0">
                    {/* Colonne 1 */}
                    <div className="space-y-0">
                      {/* Status */}
                      <div className="flex items-center gap-4 py-2.5">
                        <Label
                          className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                          style={{ color: "#8D8D8D" }}
                        >
                          <Columns className="h-4 w-4" />
                          Status
                        </Label>
                        <div className="flex-1">
                          <DropdownMenu modal={false} open={pickerOpen}>
                            <PickerTrigger
                              canEdit={canEditKanban}
                              trigger={DropdownMenuTrigger}
                            >
                              <button
                                className="px-2 py-1 rounded-md flex-shrink-0 text-xs font-medium border flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity"
                                style={{
                                  backgroundColor: `${board?.columns?.find((c) => c.id === taskForm.columnId)?.color || "#94a3b8"}20`,
                                  borderColor: `${board?.columns?.find((c) => c.id === taskForm.columnId)?.color || "#94a3b8"}20`,
                                  color:
                                    board?.columns?.find(
                                      (c) => c.id === taskForm.columnId,
                                    )?.color || "#94a3b8",
                                }}
                              >
                                <div
                                  className="w-2 h-2 rounded-full flex-shrink-0"
                                  style={{
                                    backgroundColor:
                                      board?.columns?.find(
                                        (c) => c.id === taskForm.columnId,
                                      )?.color || "#94a3b8",
                                  }}
                                />
                                <span>
                                  {board?.columns?.find(
                                    (c) => c.id === taskForm.columnId,
                                  )?.title || "Sélectionner un status"}
                                </span>
                              </button>
                            </PickerTrigger>
                            <DropdownMenuContent
                              align="start"
                              onCloseAutoFocus={(e) => e.preventDefault()}
                            >
                              {board?.columns?.map((column) => (
                                <DropdownMenuItem
                                  key={column.id}
                                  onClick={() =>
                                    setTaskForm({
                                      ...taskForm,
                                      columnId: column.id,
                                    })
                                  }
                                  className={cn(
                                    "flex items-center gap-2 cursor-pointer",
                                    taskForm.columnId === column.id &&
                                      "bg-accent",
                                  )}
                                >
                                  <div
                                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                    style={{ backgroundColor: column.color }}
                                  />
                                  <span>{column.title}</span>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>

                      {/* Date de début */}
                      <div className="flex items-center gap-4 py-2.5">
                        <Label
                          className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                          style={{ color: "#8D8D8D" }}
                        >
                          <CalendarIcon className="h-4 w-4" />
                          Dates
                        </Label>
                        <div className="flex-1">
                          <Popover modal={false} open={pickerOpen}>
                            <PickerTrigger
                              canEdit={canEditKanban}
                              trigger={PopoverTrigger}
                            >
                              <div
                                className={cn(
                                  "text-sm cursor-pointer px-3 py-1 rounded-md hover:bg-muted/60 transition-colors inline-block",
                                  !taskForm.startDate &&
                                    "text-muted-foreground",
                                )}
                              >
                                {taskForm.startDate ? (
                                  <span>
                                    {formatDate(taskForm.startDate)} à{" "}
                                    {formatTimeDisplay(taskForm.startDate)}
                                  </span>
                                ) : (
                                  <span>
                                    {canEditKanban
                                      ? "Choisir une date"
                                      : "Aucune date"}
                                  </span>
                                )}
                              </div>
                            </PickerTrigger>
                            <PopoverContent
                              className="w-auto p-0"
                              side="bottom"
                              align="start"
                            >
                              <div className="flex flex-col">
                                <div className="border-b p-4">
                                  <Calendar
                                    mode="single"
                                    selected={
                                      taskForm.startDate
                                        ? new Date(taskForm.startDate)
                                        : undefined
                                    }
                                    onSelect={(date) => {
                                      if (date) {
                                        const [hours, minutes] =
                                          taskForm.startDate
                                            ? [
                                                new Date(
                                                  taskForm.startDate,
                                                ).getHours(),
                                                new Date(
                                                  taskForm.startDate,
                                                ).getMinutes(),
                                              ]
                                            : [9, 0];
                                        date.setHours(hours, minutes, 0, 0);
                                        setTaskForm({
                                          ...taskForm,
                                          startDate: date.toISOString(),
                                        });
                                      }
                                    }}
                                    initialFocus
                                    locale={fr}
                                    fromDate={new Date()}
                                    className="border-0"
                                  />
                                </div>
                                <div className="p-4 flex items-center gap-2">
                                  <div className="relative flex-1">
                                    <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                      <Clock className="h-4 w-4 text-gray-500" />
                                    </div>
                                    <Input
                                      type="time"
                                      value={
                                        taskForm.startDate
                                          ? formatTimeInput(taskForm.startDate)
                                          : "09:00"
                                      }
                                      onChange={(e) => {
                                        const time = e.target.value;
                                        if (!time || !taskForm.startDate)
                                          return;
                                        const [hours, minutes] = time
                                          .split(":")
                                          .map(Number);
                                        const newDate = new Date(
                                          taskForm.startDate,
                                        );
                                        newDate.setHours(hours, minutes, 0, 0);
                                        setTaskForm({
                                          ...taskForm,
                                          startDate: newDate.toISOString(),
                                        });
                                      }}
                                      className="pl-10 appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-datetime-edit-ampm-field]:hidden"
                                      step="300"
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setTaskForm({
                                        ...taskForm,
                                        startDate: "",
                                      })
                                    }
                                    disabled={!taskForm.startDate}
                                  >
                                    Effacer
                                  </Button>
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>
                    </div>

                    {/* Colonne 2 */}
                    <div className="space-y-0">
                      {/* Priorité */}
                      <div className="flex items-center gap-4 py-2.5">
                        <Label
                          className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                          style={{ color: "#8D8D8D" }}
                        >
                          <Flag className="h-4 w-4" />
                          Priorité
                        </Label>
                        <div className="flex-1">
                          <DropdownMenu modal={false} open={pickerOpen}>
                            <PickerTrigger
                              canEdit={canEditKanban}
                              trigger={DropdownMenuTrigger}
                            >
                              <button className="bg-transparent border-0 p-0 cursor-pointer hover:opacity-80 transition-opacity">
                                {taskForm.priority &&
                                taskForm.priority.toLowerCase() !== "none" ? (
                                  <Badge
                                    variant="outline"
                                    className="inline-flex items-center gap-1 py-1 px-2.5 text-xs font-medium rounded-md text-muted-foreground"
                                  >
                                    <Flag
                                      className={`h-4 w-4 ${
                                        taskForm.priority.toLowerCase() ===
                                        "high"
                                          ? "text-red-500 fill-red-500"
                                          : taskForm.priority.toLowerCase() ===
                                              "medium"
                                            ? "text-yellow-500 fill-yellow-500"
                                            : "text-green-500 fill-green-500"
                                      }`}
                                    />
                                    <span className="text-muted-foreground">
                                      {taskForm.priority.toLowerCase() ===
                                      "high"
                                        ? "Urgent"
                                        : taskForm.priority.toLowerCase() ===
                                            "medium"
                                          ? "Moyen"
                                          : "Faible"}
                                    </span>
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="inline-flex items-center gap-1 py-1 px-2.5 text-xs font-medium rounded-md text-muted-foreground"
                                  >
                                    <Flag className="h-4 w-4 text-gray-400 fill-gray-400" />
                                    <span className="text-muted-foreground">
                                      -
                                    </span>
                                  </Badge>
                                )}
                              </button>
                            </PickerTrigger>
                            <DropdownMenuContent
                              align="start"
                              onCloseAutoFocus={(e) => e.preventDefault()}
                            >
                              {[
                                {
                                  value: "HIGH",
                                  label: "Urgent",
                                  color: "text-red-500 fill-red-500",
                                },
                                {
                                  value: "MEDIUM",
                                  label: "Moyen",
                                  color: "text-yellow-500 fill-yellow-500",
                                },
                                {
                                  value: "LOW",
                                  label: "Faible",
                                  color: "text-green-500 fill-green-500",
                                },
                                {
                                  value: "NONE",
                                  label: "Aucune",
                                  color: "text-gray-400 fill-gray-400",
                                },
                              ].map((priority) => (
                                <DropdownMenuItem
                                  key={priority.value}
                                  onClick={() =>
                                    setTaskForm({
                                      ...taskForm,
                                      priority: priority.value,
                                    })
                                  }
                                  className={cn(
                                    "flex items-center gap-2 cursor-pointer",
                                    taskForm.priority?.toUpperCase() ===
                                      priority.value && "bg-accent",
                                  )}
                                >
                                  <Flag
                                    className={`h-4 w-4 ${priority.color}`}
                                  />
                                  <span>{priority.label}</span>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>

                      {/* Date de fin */}
                      <div className="flex items-center gap-4 py-2.5">
                        <Label
                          className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                          style={{ color: "#8D8D8D" }}
                        >
                          <Clock className="h-4 w-4" />
                          Date de fin
                        </Label>
                        <div className="flex-1">
                          <Popover modal={false} open={pickerOpen}>
                            <PickerTrigger
                              canEdit={canEditKanban}
                              trigger={PopoverTrigger}
                            >
                              <div
                                className={cn(
                                  "text-sm cursor-pointer px-3 py-1 rounded-md hover:bg-muted/60 transition-colors inline-block",
                                  !taskForm.dueDate && "text-muted-foreground",
                                )}
                              >
                                {taskForm.dueDate ? (
                                  <span>
                                    {formatDate(taskForm.dueDate)} à{" "}
                                    {formatTimeDisplay(taskForm.dueDate)}
                                  </span>
                                ) : (
                                  <span>
                                    {canEditKanban
                                      ? "Choisir une date"
                                      : "Aucune date"}
                                  </span>
                                )}
                              </div>
                            </PickerTrigger>
                            <PopoverContent
                              className="w-auto p-0"
                              side="bottom"
                              align="start"
                            >
                              <div className="flex flex-col">
                                <div className="border-b p-4">
                                  <Calendar
                                    mode="single"
                                    selected={
                                      taskForm.dueDate
                                        ? new Date(taskForm.dueDate)
                                        : undefined
                                    }
                                    onSelect={(date) => {
                                      if (date) {
                                        const [hours, minutes] =
                                          taskForm.dueDate
                                            ? [
                                                new Date(
                                                  taskForm.dueDate,
                                                ).getHours(),
                                                new Date(
                                                  taskForm.dueDate,
                                                ).getMinutes(),
                                              ]
                                            : [18, 0];
                                        date.setHours(hours, minutes, 0, 0);
                                        setTaskForm({
                                          ...taskForm,
                                          dueDate: date.toISOString(),
                                        });
                                      }
                                    }}
                                    initialFocus
                                    locale={fr}
                                    fromDate={new Date()}
                                    className="border-0"
                                  />
                                </div>
                                <div className="p-4 flex items-center gap-2">
                                  <div className="relative flex-1">
                                    <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                      <Clock className="h-4 w-4 text-gray-500" />
                                    </div>
                                    <Input
                                      type="time"
                                      value={
                                        taskForm.dueDate
                                          ? formatTimeInput(taskForm.dueDate)
                                          : "18:00"
                                      }
                                      onChange={(e) => {
                                        const time = e.target.value;
                                        if (!time || !taskForm.dueDate) return;
                                        const [hours, minutes] = time
                                          .split(":")
                                          .map(Number);
                                        const newDate = new Date(
                                          taskForm.dueDate,
                                        );
                                        newDate.setHours(hours, minutes, 0, 0);
                                        setTaskForm({
                                          ...taskForm,
                                          dueDate: newDate.toISOString(),
                                        });
                                      }}
                                      className="pl-10 appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-datetime-edit-ampm-field]:hidden"
                                      step="300"
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setTaskForm({ ...taskForm, dueDate: "" })
                                    }
                                    disabled={!taskForm.dueDate}
                                  >
                                    Effacer
                                  </Button>
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Tags + Membres — intégrés dans la grille */}
                  <div className="grid grid-cols-2 gap-x-8 gap-y-0">
                    {/* Tags */}
                    <div className="flex items-center gap-4 py-2.5">
                      <Label
                        className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                        style={{ color: "#8D8D8D" }}
                      >
                        <Tag className="h-4 w-4" />
                        Tags
                      </Label>
                      <div className="flex-1">
                        <Popover modal={false} open={pickerOpen}>
                          <PickerTrigger
                            canEdit={canEditKanban}
                            trigger={PopoverTrigger}
                          >
                            <div className="cursor-pointer">
                              {taskForm.tags?.length > 0 ? (
                                <div className="flex flex-wrap gap-1 min-w-0">
                                  {taskForm.tags.map((tag, i) => {
                                    const color = getTagColor(tag.name);
                                    return (
                                      <Tooltip key={i} delayDuration={0}>
                                        <TooltipTrigger asChild>
                                          <span
                                            className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium"
                                            style={{
                                              backgroundColor: color.bg,
                                              color: color.text,
                                              border: `1px solid ${color.border}`,
                                            }}
                                          >
                                            {tag.name?.length > 25
                                              ? tag.name.slice(0, 25) + "…"
                                              : tag.name}
                                          </span>
                                        </TooltipTrigger>
                                        <TooltipContent side="top">
                                          {tag.name}
                                        </TooltipContent>
                                      </Tooltip>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span
                                  className={cn(
                                    "text-sm px-3 py-1 rounded-md",
                                    canEditKanban &&
                                      "hover:bg-muted/60 transition-colors",
                                  )}
                                  style={{ color: "#8D8D8D" }}
                                >
                                  Vide
                                </span>
                              )}
                            </div>
                          </PickerTrigger>
                          <PopoverContent
                            className="w-56 p-0"
                            side="bottom"
                            align="start"
                            onCloseAutoFocus={(e) => e.preventDefault()}
                          >
                            {/* Tags actuels */}
                            {taskForm.tags?.length > 0 && (
                              <div className="flex flex-wrap gap-1 px-3 pt-2.5 pb-1">
                                {taskForm.tags.map((tag, i) => {
                                  const color = getTagColor(tag.name);
                                  return (
                                    <Tooltip key={i} delayDuration={0}>
                                      <TooltipTrigger asChild>
                                        <span
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium"
                                          style={{
                                            backgroundColor: color.bg,
                                            color: color.text,
                                            border: `1px solid ${color.border}`,
                                          }}
                                        >
                                          {tag.name?.length > 25
                                            ? tag.name.slice(0, 25) + "…"
                                            : tag.name}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleTagRemove(tag.name)
                                            }
                                            className="hover:opacity-70 cursor-pointer"
                                          >
                                            <X className="h-2.5 w-2.5" />
                                          </button>
                                        </span>
                                      </TooltipTrigger>
                                      <TooltipContent side="top">
                                        {tag.name}
                                      </TooltipContent>
                                    </Tooltip>
                                  );
                                })}
                              </div>
                            )}
                            <div className="px-3 pt-2 pb-1.5 border-b border-border/40">
                              <input
                                placeholder="Rechercher ou créer..."
                                className="w-full bg-transparent border-none outline-none text-sm placeholder:text-muted-foreground/40 p-0"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (
                                    e.key === "Enter" &&
                                    e.currentTarget.value.trim()
                                  ) {
                                    e.preventDefault();
                                    handleTagAdd(e.currentTarget.value);
                                    e.currentTarget.value = "";
                                  }
                                }}
                              />
                            </div>
                            <div className="p-1.5 max-h-[200px] overflow-y-auto">
                              <p className="text-[10px] font-medium text-muted-foreground/50 uppercase tracking-wider px-1.5 pb-1">
                                Appuyer Entrée pour créer
                              </p>
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    {/* Membres */}
                    <div className="flex items-center gap-4 py-2.5">
                      <Label
                        className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                        style={{ color: "#8D8D8D" }}
                      >
                        <Users className="h-4 w-4" />
                        Membres
                      </Label>
                      <div className="flex-1">
                        <DropdownMenu modal={false} open={pickerOpen}>
                          <PickerTrigger
                            canEdit={canEditKanban}
                            trigger={DropdownMenuTrigger}
                          >
                            <div className="cursor-pointer">
                              {taskForm.assignedMembers?.length > 0 ? (
                                <div className="flex -space-x-1.5">
                                  {taskForm.assignedMembers
                                    .slice(0, 4)
                                    .map((memberId, idx) => {
                                      const info = membersInfo.find(
                                        (m) => m.id === memberId,
                                      );
                                      return (
                                        <UserAvatar
                                          key={memberId}
                                          src={info?.image}
                                          name={info?.name || memberId}
                                          size="xs"
                                          className="h-6 w-6 ring-1 ring-background"
                                          style={{
                                            zIndex:
                                              taskForm.assignedMembers.length -
                                              idx,
                                          }}
                                        />
                                      );
                                    })}
                                  {taskForm.assignedMembers.length > 4 && (
                                    <div className="h-6 w-6 rounded-full bg-muted border border-background flex items-center justify-center text-[8px] font-medium text-muted-foreground">
                                      +{taskForm.assignedMembers.length - 4}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span
                                  className={cn(
                                    "text-sm px-3 py-1 rounded-md",
                                    canEditKanban &&
                                      "hover:bg-muted/60 transition-colors",
                                  )}
                                  style={{ color: "#8D8D8D" }}
                                >
                                  Vide
                                </span>
                              )}
                            </div>
                          </PickerTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="w-60 p-0"
                            onCloseAutoFocus={(e) => e.preventDefault()}
                          >
                            <div className="px-2 pt-2 pb-0.5">
                              <span className="text-[10px] font-medium text-muted-foreground/50 uppercase tracking-wider">
                                Membres
                              </span>
                            </div>
                            <div className="p-1.5 pt-0.5 space-y-0.5 max-h-[280px] overflow-y-auto">
                              {board?.members?.map((member) => {
                                const isSelected = (
                                  taskForm.assignedMembers || []
                                ).includes(member.id);
                                return (
                                  <button
                                    key={member.id}
                                    onClick={() =>
                                      handleMemberToggle(member.id)
                                    }
                                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-accent transition-colors cursor-pointer"
                                  >
                                    <div
                                      className={`rounded-full flex-shrink-0 ${isSelected ? "ring-[1.5px] ring-[#5A50FF] ring-offset-1 ring-offset-background" : ""}`}
                                    >
                                      <UserAvatar
                                        src={member.image}
                                        name={member.name}
                                        size="xs"
                                        className="h-5 w-5"
                                      />
                                    </div>
                                    <span className="flex-1 text-left text-xs font-medium truncate">
                                      {member.name}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Gestion du temps */}
                    <div className="flex items-center gap-4 py-2.5">
                      <Label
                        className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                        style={{ color: "#8D8D8D" }}
                      >
                        <Clock className="h-4 w-4" />
                        Temps
                      </Label>
                      <div className="flex-1">
                        {/* Chronomètre fermé (lecture seule) si le rôle ne
                            permet pas d'écrire */}
                        <Popover
                          modal={false}
                          open={canEditKanban ? undefined : false}
                        >
                          <PickerTrigger
                            canEdit={canEditKanban}
                            trigger={PopoverTrigger}
                          >
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md hover:bg-muted/60 transition-colors cursor-pointer">
                              <TaskTimeLabel
                                timeTracking={taskForm.timeTracking}
                                readOnly={!canEditKanban}
                              />
                            </div>
                          </PickerTrigger>
                          <PopoverContent
                            className="w-80 p-0"
                            side="bottom"
                            align="start"
                            onCloseAutoFocus={(e) => e.preventDefault()}
                          >
                            {isEditing && (taskForm.id || taskForm._id) ? (
                              <TimerControls
                                taskId={taskForm.id || taskForm._id}
                                timeTracking={taskForm.timeTracking}
                                onTimerUpdate={(newTimeTracking) => {
                                  setTaskForm((prev) => ({
                                    ...prev,
                                    timeTracking: newTimeTracking,
                                  }));
                                }}
                                inline
                              />
                            ) : (
                              <LocalTimerControls
                                timeTracking={taskForm.timeTracking}
                                onTimeTrackingChange={(newTimeTracking) => {
                                  setTaskForm((prev) => ({
                                    ...prev,
                                    timeTracking: newTimeTracking,
                                  }));
                                }}
                                inline
                              />
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    {/* Tâches liées (informatif, lien symétrique) */}
                    <LinkedTasksField
                      layout="row"
                      taskId={isEditing ? taskId : null}
                      boardId={boardId}
                      boardTitle={board?.title || ""}
                      columns={board?.columns || []}
                      workspaceId={workspaceId}
                      linkedTasks={taskForm.linkedTasks || []}
                      onChange={handleLinkedTasksChange}
                      onOpenTask={handleOpenLinkedTask}
                      isEditing={isEditing}
                      disabled={isReadOnly || !canEditKanban}
                    />
                  </div>

                  {/* Post réseaux sociaux (rien si la tâche n'en a pas) */}
                  {isEditing && (
                    <div className="mb-4 empty:hidden">
                      <SocialPostSection
                        taskId={taskId}
                        dueDate={taskForm.dueDate}
                      />
                      <ConvertTaskToSocialPostButton task={socialSourceTask} />
                    </div>
                  )}

                  {/* Description — sous la grille des propriétés */}
                  <div className="space-y-1 border-t border-border/30 pt-4">
                    {!showDescription &&
                    !taskForm.description &&
                    // En collaboratif le document partagé fait foi : l'éditeur
                    // est toujours affiché (le cache peut être en retard)
                    !(isCollabDescriptionEnabled() && isEditing) ? (
                      canEditKanban && (
                        <button
                          type="button"
                          onClick={() => setShowDescription(true)}
                          className="text-sm text-muted-foreground/50 hover:text-muted-foreground transition-colors bg-transparent border-0 p-0 cursor-pointer"
                        >
                          Ajouter une description...
                        </button>
                      )
                    ) : (
                      <TaskDescriptionField
                        ref={descriptionEditorRef}
                        taskId={isEditing ? taskForm?.id : null}
                        user={collabUser}
                        value={taskForm.description}
                        onChange={(html) =>
                          setTaskForm((prev) => ({
                            ...prev,
                            description: html,
                          }))
                        }
                        onFocus={handleTextInputFocus}
                        onBlur={handleTextInputBlur}
                        placeholder="Ajouter une description..."
                        readOnly={!canEditKanban}
                      />
                    )}
                  </div>

                  {/* Checklist */}
                  <div className="space-y-3 mt-6">
                    {canEditKanban ? (
                      <Checklist
                        items={taskForm.checklist}
                        onChange={handleChecklistChange}
                      />
                    ) : (
                      <ChecklistReadOnly items={taskForm.checklist} />
                    )}
                  </div>

                  {/* Pièces jointes */}
                  {canAttachKanban && (
                    <div className="space-y-2 mt-6">
                      <Label className="text-sm font-normal flex items-center gap-2">
                        <Paperclip className="h-4 w-4 text-muted-foreground" />
                        Pièces jointes
                      </Label>
                      {isEditing && taskId ? (
                        <TaskImageUpload
                          images={taskForm.images || []}
                          onUpload={handleDescriptionImageUpload}
                          onDelete={
                            canEditKanban ? handleDeleteImage : undefined
                          }
                          disabled={!canEditKanban}
                          isUploading={isUploadingImage}
                          uploadProgress={uploadProgress}
                          maxImages={10}
                          placeholder="Glissez des fichiers ici ou cliquez pour sélectionner"
                        />
                      ) : (
                        <TaskImageUpload
                          localMode
                          pendingFiles={taskForm.pendingFiles || []}
                          onAddFiles={handleAddPendingFiles}
                          onRemoveFile={handleRemovePendingFile}
                          maxImages={10}
                          placeholder="Glissez des fichiers ici ou cliquez pour sélectionner"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* Footer fixe — uniquement en mode création */}
                {!isEditing && (
                  <div className="border-t border-border bg-card px-6 py-3 flex-shrink-0">
                    <div className="flex justify-end gap-3">
                      <Button
                        variant="outline"
                        onClick={handleClose}
                        disabled={isLoading}
                        className="px-6 border-input"
                      >
                        Annuler
                      </Button>
                      {canEditKanban && (
                        <Button
                          onClick={handleSubmit}
                          disabled={
                            isReadOnly || isLoading || !taskForm.title.trim()
                          }
                          title={readOnlyTooltip}
                          className="px-6 text-white hover:opacity-90"
                          style={{ backgroundColor: "#5b50FF" }}
                        >
                          {isLoading ? (
                            <>
                              <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                              Création...
                            </>
                          ) : (
                            "Créer la tâche"
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Partie droite : Activité et commentaires */}
              <div className="w-[420px] flex flex-col">
                <div className="px-5 py-2.5 border-b border-border bg-background">
                  <h3 className="text-sm font-medium">Activité</h3>
                </div>
                <div className="flex-1 min-h-0 overflow-hidden px-2 bg-muted/40">
                  {isEditing && (taskForm.id || taskForm._id) ? (
                    <Suspense fallback={<TaskActivityFallback />}>
                      <TaskActivity
                        task={taskActivityData}
                        workspaceId={workspaceId}
                        currentUser={board?.members?.find(
                          (m) => m.userId === taskActivityData.userId,
                        )}
                        boardMembers={board?.members || []}
                        columns={board?.columns || []}
                        onTaskUpdate={setTaskForm}
                        canComment={canCommentKanban}
                      />
                    </Suspense>
                  ) : (
                    <PendingCommentsView
                      pendingComments={taskForm.pendingComments || []}
                      addPendingComment={addPendingComment}
                      removePendingComment={removePendingComment}
                      updatePendingComment={updatePendingComment}
                      currentUser={board?.members?.[0]}
                      canComment={canCommentKanban}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Version Mobile/Tablette : Onglets */}
        {!isLgDesktop && (
          <div className="flex flex-col h-full">
            <DialogHeader className="px-4 py-3 border-b border-border flex-shrink-0">
              <DialogTitle className="text-base font-semibold">
                {isEditing ? "Modifier la tâche" : "Créer une nouvelle tâche"}
              </DialogTitle>
              <TaskViewersBanner
                viewers={viewers}
                className="mt-1 w-fit max-w-full"
              />
            </DialogHeader>

            <Tabs
              defaultValue="details"
              className="flex-1 flex flex-col overflow-hidden"
            >
              <TabsList className="w-full rounded-none border-b bg-muted/20 h-12 flex-shrink-0">
                <TabsTrigger
                  value="details"
                  className="flex-1 data-[state=active]:bg-background"
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Détails
                </TabsTrigger>
                <TabsTrigger
                  value="activity"
                  className="flex-1 data-[state=active]:bg-background"
                >
                  <MessageSquare className="h-4 w-4 mr-2" />
                  Activité
                </TabsTrigger>
              </TabsList>

              <TabsContent
                value="details"
                className="flex-1 flex flex-col overflow-hidden m-0 data-[state=active]:flex"
              >
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                  {isEditing && !canEditKanban && (
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted/40 text-xs text-muted-foreground w-fit">
                      <Lock className="h-3 w-3" />
                      Lecture seule · Votre rôle ne permet pas de modifier cette
                      tâche
                    </div>
                  )}
                  {/* Contenu du formulaire (même que desktop) */}
                  {/* Titre */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor="task-title-mobile"
                        className="text-sm font-normal"
                      >
                        Titre <span className="text-red-500">*</span>
                      </Label>
                      {(() => {
                        const amount = calculateTaskAmount(
                          taskForm.timeTracking,
                        );
                        if (amount == null) return null;
                        return (
                          <Badge
                            variant="outline"
                            className="flex-shrink-0 inline-flex items-center gap-1 py-0.5 px-2 text-xs font-medium rounded-md text-foreground/80 tabular-nums"
                          >
                            <Euro className="h-3.5 w-3.5" />
                            <span>{formatTaskAmount(amount)}</span>
                          </Badge>
                        );
                      })()}
                    </div>
                    {canEditKanban ? (
                      <Input
                        id="task-title-mobile"
                        value={taskForm.title}
                        onChange={handleTitleChange}
                        onFocus={(e) => {
                          e.target.setSelectionRange(0, 0);
                          handleTextInputFocus();
                        }}
                        onBlur={handleTextInputBlur}
                        className="w-full bg-background text-foreground border-input focus:border-primary"
                        placeholder="Titre de la tâche"
                      />
                    ) : (
                      // Lecture seule : titre en texte simple
                      <p className="text-sm font-medium text-foreground break-words">
                        {taskForm.title}
                      </p>
                    )}
                  </div>

                  {/* Description - Collapse comme sur desktop */}
                  <div className="space-y-2">
                    {!showDescription &&
                    !(isCollabDescriptionEnabled() && isEditing) ? (
                      canEditKanban && (
                        <button
                          type="button"
                          onClick={() => setShowDescription(true)}
                          className="text-sm font-medium flex items-center gap-1 hover:opacity-80 transition-opacity bg-transparent border-0 p-0 cursor-pointer"
                          style={{ color: "#5b50FF" }}
                        >
                          + Ajouter une description
                        </button>
                      )
                    ) : (
                      <>
                        <Label className="text-sm font-normal">
                          Description
                        </Label>
                        <TaskDescriptionField
                          ref={descriptionEditorRef}
                          taskId={isEditing ? taskForm?.id : null}
                          user={collabUser}
                          value={taskForm.description}
                          onChange={(html) =>
                            setTaskForm((prev) => ({
                              ...prev,
                              description: html,
                            }))
                          }
                          onFocus={handleTextInputFocus}
                          onBlur={handleTextInputBlur}
                          placeholder="Ajouter une description..."
                          readOnly={!canEditKanban}
                        />
                      </>
                    )}
                  </div>

                  {/* Status et Priorité - Une seule colonne */}
                  <div className="space-y-4">
                    {/* Status */}
                    <div className="flex items-center gap-4 py-2.5">
                      <Label
                        className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                        style={{ color: "#8D8D8D" }}
                      >
                        <Columns className="h-4 w-4" />
                        Status
                      </Label>
                      <div className="flex-1">
                        <DropdownMenu modal={false} open={pickerOpen}>
                          <PickerTrigger
                            canEdit={canEditKanban}
                            trigger={DropdownMenuTrigger}
                          >
                            <button
                              className="px-2 py-1 rounded-md flex-shrink-0 text-xs font-medium border flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity"
                              style={{
                                backgroundColor: `${board?.columns?.find((c) => c.id === taskForm.columnId)?.color || "#94a3b8"}20`,
                                borderColor: `${board?.columns?.find((c) => c.id === taskForm.columnId)?.color || "#94a3b8"}20`,
                                color:
                                  board?.columns?.find(
                                    (c) => c.id === taskForm.columnId,
                                  )?.color || "#94a3b8",
                              }}
                            >
                              <div
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{
                                  backgroundColor:
                                    board?.columns?.find(
                                      (c) => c.id === taskForm.columnId,
                                    )?.color || "#94a3b8",
                                }}
                              />
                              <span className="truncate">
                                {board?.columns?.find(
                                  (c) => c.id === taskForm.columnId,
                                )?.title || "Status"}
                              </span>
                            </button>
                          </PickerTrigger>
                          <DropdownMenuContent
                            align="start"
                            onCloseAutoFocus={(e) => e.preventDefault()}
                          >
                            {board?.columns?.map((column) => (
                              <DropdownMenuItem
                                key={column.id}
                                onClick={() =>
                                  setTaskForm({
                                    ...taskForm,
                                    columnId: column.id,
                                  })
                                }
                                className={cn(
                                  "flex items-center gap-2 cursor-pointer",
                                  taskForm.columnId === column.id &&
                                    "bg-accent",
                                )}
                              >
                                <div
                                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: column.color }}
                                />
                                <span>{column.title}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Priorité */}
                    <div className="flex items-center gap-4 py-2.5">
                      <Label
                        className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2"
                        style={{ color: "#8D8D8D" }}
                      >
                        <Flag className="h-4 w-4" />
                        Priorité
                      </Label>
                      <div className="flex-1">
                        <DropdownMenu modal={false} open={pickerOpen}>
                          <PickerTrigger
                            canEdit={canEditKanban}
                            trigger={DropdownMenuTrigger}
                          >
                            <button className="bg-transparent border-0 p-0 cursor-pointer hover:opacity-80 transition-opacity">
                              {taskForm.priority &&
                              taskForm.priority.toLowerCase() !== "none" ? (
                                <Badge
                                  variant="outline"
                                  className="inline-flex items-center gap-1 py-1 px-2.5 text-xs font-medium rounded-md text-muted-foreground"
                                >
                                  <Flag
                                    className={`h-4 w-4 ${
                                      taskForm.priority.toLowerCase() === "high"
                                        ? "text-red-500 fill-red-500"
                                        : taskForm.priority.toLowerCase() ===
                                            "medium"
                                          ? "text-yellow-500 fill-yellow-500"
                                          : "text-green-500 fill-green-500"
                                    }`}
                                  />
                                  <span className="text-muted-foreground">
                                    {taskForm.priority.toLowerCase() === "high"
                                      ? "Urgent"
                                      : taskForm.priority.toLowerCase() ===
                                          "medium"
                                        ? "Moyen"
                                        : "Faible"}
                                  </span>
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="inline-flex items-center gap-1 py-1 px-2.5 text-xs font-medium rounded-md text-muted-foreground"
                                >
                                  <Flag className="h-4 w-4 text-gray-400 fill-gray-400" />
                                  <span className="text-muted-foreground">
                                    -
                                  </span>
                                </Badge>
                              )}
                            </button>
                          </PickerTrigger>
                          <DropdownMenuContent
                            align="start"
                            onCloseAutoFocus={(e) => e.preventDefault()}
                          >
                            {[
                              {
                                value: "HIGH",
                                label: "Urgent",
                                color: "text-red-500 fill-red-500",
                              },
                              {
                                value: "MEDIUM",
                                label: "Moyen",
                                color: "text-yellow-500 fill-yellow-500",
                              },
                              {
                                value: "LOW",
                                label: "Faible",
                                color: "text-green-500 fill-green-500",
                              },
                              {
                                value: "NONE",
                                label: "Aucune",
                                color: "text-gray-400 fill-gray-400",
                              },
                            ].map((priority) => (
                              <DropdownMenuItem
                                key={priority.value}
                                onClick={() =>
                                  setTaskForm({
                                    ...taskForm,
                                    priority: priority.value,
                                  })
                                }
                                className={cn(
                                  "flex items-center gap-2 cursor-pointer",
                                  taskForm.priority?.toUpperCase() ===
                                    priority.value && "bg-accent",
                                )}
                              >
                                <Flag className={`h-4 w-4 ${priority.color}`} />
                                <span>{priority.label}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>

                  {/* Date de début */}
                  <div className="flex items-center gap-4">
                    <Label className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2">
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      Date de début
                    </Label>
                    <div className="flex-1">
                      <Popover modal={false} open={pickerOpen}>
                        <PickerTrigger
                          canEdit={canEditKanban}
                          trigger={PopoverTrigger}
                        >
                          <div
                            className={cn(
                              "text-sm cursor-pointer px-3 py-1 rounded-md hover:bg-muted/60 transition-colors inline-block",
                              !taskForm.startDate && "text-muted-foreground",
                            )}
                          >
                            {taskForm.startDate ? (
                              <span>
                                {formatDate(taskForm.startDate)} à{" "}
                                {formatTimeDisplay(taskForm.startDate)}
                              </span>
                            ) : (
                              <span>
                                {canEditKanban
                                  ? "Choisir une date"
                                  : "Aucune date"}
                              </span>
                            )}
                          </div>
                        </PickerTrigger>
                        <PopoverContent
                          className="w-auto p-0"
                          side="bottom"
                          align="start"
                        >
                          <div className="flex flex-col">
                            <div className="border-b p-4">
                              <Calendar
                                mode="single"
                                selected={
                                  taskForm.startDate
                                    ? new Date(taskForm.startDate)
                                    : undefined
                                }
                                onSelect={(date) => {
                                  if (date) {
                                    const [hours, minutes] = taskForm.startDate
                                      ? [
                                          new Date(
                                            taskForm.startDate,
                                          ).getHours(),
                                          new Date(
                                            taskForm.startDate,
                                          ).getMinutes(),
                                        ]
                                      : [9, 0];
                                    date.setHours(hours, minutes, 0, 0);
                                    setTaskForm({
                                      ...taskForm,
                                      startDate: date.toISOString(),
                                    });
                                  }
                                }}
                                initialFocus
                                locale={fr}
                                fromDate={new Date()}
                                className="border-0"
                              />
                            </div>
                            <div className="p-4 flex items-center gap-2">
                              <div className="relative flex-1">
                                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                  <Clock className="h-4 w-4 text-gray-500" />
                                </div>
                                <Input
                                  type="time"
                                  value={
                                    taskForm.startDate
                                      ? formatTimeInput(taskForm.startDate)
                                      : "09:00"
                                  }
                                  onChange={(e) => {
                                    const time = e.target.value;
                                    if (!time || !taskForm.startDate) return;
                                    const [hours, minutes] = time
                                      .split(":")
                                      .map(Number);
                                    const newDate = new Date(
                                      taskForm.startDate,
                                    );
                                    newDate.setHours(hours, minutes, 0, 0);
                                    setTaskForm({
                                      ...taskForm,
                                      startDate: newDate.toISOString(),
                                    });
                                  }}
                                  className="pl-10 appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-datetime-edit-ampm-field]:hidden"
                                  step="300"
                                />
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setTaskForm({ ...taskForm, startDate: "" })
                                }
                                disabled={!taskForm.startDate}
                              >
                                Effacer
                              </Button>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>

                  {/* Date de fin */}
                  <div className="flex items-center gap-4">
                    <Label className="text-sm font-normal w-32 flex-shrink-0 flex items-center gap-2">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      Date de fin
                    </Label>
                    <div className="flex-1">
                      <Popover modal={false} open={pickerOpen}>
                        <PickerTrigger
                          canEdit={canEditKanban}
                          trigger={PopoverTrigger}
                        >
                          <div
                            className={cn(
                              "text-sm cursor-pointer px-3 py-1 rounded-md hover:bg-muted/60 transition-colors inline-block",
                              !taskForm.dueDate && "text-muted-foreground",
                            )}
                          >
                            {taskForm.dueDate ? (
                              <span>
                                {formatDate(taskForm.dueDate)} à{" "}
                                {formatTimeDisplay(taskForm.dueDate)}
                              </span>
                            ) : (
                              <span>
                                {canEditKanban
                                  ? "Choisir une date"
                                  : "Aucune date"}
                              </span>
                            )}
                          </div>
                        </PickerTrigger>
                        <PopoverContent
                          className="w-auto p-0"
                          side="bottom"
                          align="start"
                        >
                          <div className="flex flex-col">
                            <div className="border-b p-4">
                              <Calendar
                                mode="single"
                                selected={
                                  taskForm.dueDate
                                    ? new Date(taskForm.dueDate)
                                    : undefined
                                }
                                onSelect={(date) => {
                                  if (date) {
                                    const [hours, minutes] = taskForm.dueDate
                                      ? [
                                          new Date(taskForm.dueDate).getHours(),
                                          new Date(
                                            taskForm.dueDate,
                                          ).getMinutes(),
                                        ]
                                      : [18, 0];
                                    date.setHours(hours, minutes, 0, 0);
                                    setTaskForm({
                                      ...taskForm,
                                      dueDate: date.toISOString(),
                                    });
                                  }
                                }}
                                initialFocus
                                locale={fr}
                                fromDate={new Date()}
                                className="border-0"
                              />
                            </div>
                            <div className="p-4 flex items-center gap-2">
                              <div className="relative flex-1">
                                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                  <Clock className="h-4 w-4 text-gray-500" />
                                </div>
                                <Input
                                  type="time"
                                  value={
                                    taskForm.dueDate
                                      ? formatTimeInput(taskForm.dueDate)
                                      : "18:00"
                                  }
                                  onChange={(e) => {
                                    const time = e.target.value;
                                    if (!time || !taskForm.dueDate) return;
                                    const [hours, minutes] = time
                                      .split(":")
                                      .map(Number);
                                    const newDate = new Date(taskForm.dueDate);
                                    newDate.setHours(hours, minutes, 0, 0);
                                    setTaskForm({
                                      ...taskForm,
                                      dueDate: newDate.toISOString(),
                                    });
                                  }}
                                  className="pl-10 appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-datetime-edit-ampm-field]:hidden"
                                  step="300"
                                />
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setTaskForm({ ...taskForm, dueDate: "" })
                                }
                                disabled={!taskForm.dueDate}
                              >
                                Effacer
                              </Button>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>

                  {/* Tags et Membres - Une seule colonne */}
                  <div className="space-y-4">
                    {/* Tags */}
                    <div className="space-y-2">
                      <Label className="text-sm font-normal flex items-center gap-2">
                        <Tag className="h-4 w-4 text-muted-foreground" />
                        Tags
                      </Label>
                      <div className="relative">
                        {taskForm.tags.length > 0 && canEditKanban && (
                          <button
                            type="button"
                            onClick={handleTagsClear}
                            className="absolute -top-2 -right-2 z-10 w-5 h-5 rounded-full bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors"
                            title="Supprimer tous les tags"
                          >
                            <X className="h-3 w-3 text-muted-foreground" />
                          </button>
                        )}
                        <div
                          className={cn(
                            "text-sm",
                            canEditKanban
                              ? "min-h-10 rounded-md border border-input px-3 py-2 ring-offset-background transition-all focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 cursor-text"
                              : // Lecture seule : tags affichés tels quels
                                "py-1",
                          )}
                          onClick={() => {
                            if (!tagsInputFocused && canEditKanban) {
                              setTagsInputFocused(true);
                            }
                          }}
                        >
                          {taskForm.tags.length > 0 || tagsInputFocused ? (
                            <div className="flex flex-wrap gap-2 items-center min-h-full">
                              {taskForm.tags.map((tag, index) => {
                                const color = getTagColor(tag.name);
                                return (
                                  <Tooltip key={index} delayDuration={0}>
                                    <TooltipTrigger asChild>
                                      <div
                                        className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border"
                                        style={{
                                          backgroundColor: color.bg,
                                          borderColor: color.border,
                                          color: color.text,
                                        }}
                                      >
                                        {tag.name?.length > 25
                                          ? tag.name.slice(0, 25) + "…"
                                          : tag.name}
                                        {canEditKanban && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleTagRemove(tag.name)
                                            }
                                            className="ml-1.5 rounded-full outline-none hover:opacity-70 transition-opacity"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        )}
                                      </div>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                      {tag.name}
                                    </TooltipContent>
                                  </Tooltip>
                                );
                              })}
                              {tagsInputFocused && (
                                <Input
                                  autoFocus
                                  placeholder={
                                    taskForm.tags.length === 0
                                      ? "Ajouter des tags..."
                                      : ""
                                  }
                                  className="flex-1 min-w-[120px] border-0 shadow-none focus-visible:ring-0 px-0 h-6"
                                  onFocus={() => setTagsInputFocused(true)}
                                  onBlur={() => setTagsInputFocused(false)}
                                  onKeyDown={(e) => {
                                    if (
                                      e.key === "Enter" &&
                                      e.currentTarget.value.trim()
                                    ) {
                                      e.preventDefault();
                                      handleTagAdd(e.currentTarget.value);
                                      e.currentTarget.value = "";
                                    }
                                  }}
                                />
                              )}
                            </div>
                          ) : (
                            <div className="text-sm text-muted-foreground">
                              {canEditKanban
                                ? "Ajouter des tags..."
                                : "Aucun tag"}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Membres assignés */}
                    <div className="space-y-2">
                      <Label className="text-sm font-normal flex items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        Membres
                      </Label>
                      <div>
                        <DropdownMenu modal={false} open={pickerOpen}>
                          <PickerTrigger
                            canEdit={canEditKanban}
                            trigger={DropdownMenuTrigger}
                          >
                            {taskForm.assignedMembers &&
                            taskForm.assignedMembers.length > 0 ? (
                              <div className="flex -space-x-2 cursor-pointer">
                                {taskForm.assignedMembers
                                  .slice(0, 3)
                                  .map((memberId, idx) => {
                                    const memberInfo = membersInfo.find(
                                      (m) => m.id === memberId,
                                    );
                                    return (
                                      <div
                                        key={memberId}
                                        className="relative group/avatar"
                                      >
                                        <UserAvatar
                                          src={memberInfo?.image}
                                          name={memberInfo?.name || memberId}
                                          size="sm"
                                          className={cn(
                                            "border border-background ring-1 ring-border/10",
                                            canEditKanban &&
                                              "hover:ring-primary/50 transition-all",
                                          )}
                                          style={{
                                            zIndex:
                                              taskForm.assignedMembers.length -
                                              idx,
                                          }}
                                        />
                                      </div>
                                    );
                                  })}
                                {taskForm.assignedMembers.length > 3 && (
                                  <div className="w-6 h-6 rounded-full bg-muted/80 border border-background flex items-center justify-center text-[9px] font-semibold text-muted-foreground flex-shrink-0">
                                    +{taskForm.assignedMembers.length - 3}
                                  </div>
                                )}
                              </div>
                            ) : canEditKanban ? (
                              <button
                                type="button"
                                className="w-7 h-7 rounded-full border border-muted-foreground/30 hover:border-muted-foreground/50 hover:bg-muted/10 flex items-center justify-center cursor-pointer transition-colors bg-transparent p-0"
                                title="Ajouter des membres"
                              >
                                <UserPlus className="h-4 w-4 text-muted-foreground" />
                              </button>
                            ) : (
                              <span className="text-sm text-muted-foreground">
                                Aucun membre
                              </span>
                            )}
                          </PickerTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="w-72 max-h-[400px] overflow-y-auto"
                            onCloseAutoFocus={(e) => e.preventDefault()}
                          >
                            {board?.members?.map((member) => (
                              <DropdownMenuCheckboxItem
                                key={member.id}
                                checked={(
                                  taskForm.assignedMembers || []
                                ).includes(member.id)}
                                onCheckedChange={() =>
                                  handleMemberToggle(member.id)
                                }
                                className="flex items-center gap-3 cursor-pointer"
                              >
                                <UserAvatar
                                  src={member.image}
                                  name={member.name}
                                  size="sm"
                                />
                                <div className="flex-1">
                                  <div className="text-sm font-medium">
                                    {member.name}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {member.email}
                                  </div>
                                </div>
                              </DropdownMenuCheckboxItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>

                  {/* Timer et facturation (masqué en édition si le rôle ne
                      permet pas d'écrire) */}
                  {isEditing &&
                  (taskForm.id || taskForm._id) &&
                  canEditKanban ? (
                    <div className="mt-6">
                      <TimerControls
                        taskId={taskForm.id || taskForm._id}
                        timeTracking={taskForm.timeTracking}
                        onTimerUpdate={(newTimeTracking) => {
                          setTaskForm((prev) => ({
                            ...prev,
                            timeTracking: newTimeTracking,
                          }));
                        }}
                      />
                    </div>
                  ) : (
                    !isEditing && (
                      <div className="mt-6">
                        <LocalTimerControls
                          timeTracking={taskForm.timeTracking}
                          onTimeTrackingChange={(newTimeTracking) => {
                            setTaskForm((prev) => ({
                              ...prev,
                              timeTracking: newTimeTracking,
                            }));
                          }}
                        />
                      </div>
                    )
                  )}

                  {/* Post réseaux sociaux (rien si la tâche n'en a pas) */}
                  {isEditing && (
                    <div className="mt-6 empty:hidden">
                      <SocialPostSection
                        taskId={taskId}
                        dueDate={taskForm.dueDate}
                      />
                      <ConvertTaskToSocialPostButton task={socialSourceTask} />
                    </div>
                  )}

                  {/* Tâches liées (informatif, lien symétrique) */}
                  <div className="mt-6">
                    <LinkedTasksField
                      layout="stacked"
                      taskId={isEditing ? taskId : null}
                      boardId={boardId}
                      boardTitle={board?.title || ""}
                      columns={board?.columns || []}
                      workspaceId={workspaceId}
                      linkedTasks={taskForm.linkedTasks || []}
                      onChange={handleLinkedTasksChange}
                      onOpenTask={handleOpenLinkedTask}
                      isEditing={isEditing}
                      disabled={isReadOnly || !canEditKanban}
                    />
                  </div>

                  {/* Checklist */}
                  <div className="space-y-3 mt-6">
                    {canEditKanban ? (
                      <Checklist
                        items={taskForm.checklist}
                        onChange={handleChecklistChange}
                      />
                    ) : (
                      <ChecklistReadOnly items={taskForm.checklist} />
                    )}
                  </div>

                  {/* Pièces jointes */}
                  {canAttachKanban && (
                    <div className="space-y-2 mt-6">
                      <Label className="text-sm font-normal flex items-center gap-2">
                        <Paperclip className="h-4 w-4 text-muted-foreground" />
                        Pièces jointes
                      </Label>
                      {isEditing && (taskForm.id || taskForm._id) ? (
                        <TaskImageUpload
                          images={taskForm.images || []}
                          onUpload={handleDescriptionImageUpload}
                          onDelete={
                            canEditKanban ? handleDeleteImage : undefined
                          }
                          disabled={!canEditKanban}
                          isUploading={isUploadingImage}
                          uploadProgress={uploadProgress}
                          maxImages={10}
                          placeholder="Glissez des fichiers ici ou cliquez pour sélectionner"
                        />
                      ) : (
                        <TaskImageUpload
                          localMode
                          pendingFiles={taskForm.pendingFiles || []}
                          onAddFiles={handleAddPendingFiles}
                          onRemoveFile={handleRemovePendingFile}
                          maxImages={10}
                          placeholder="Glissez des fichiers ici ou cliquez pour sélectionner"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* Footer fixe mobile — uniquement en mode création */}
                {!isEditing && (
                  <div className="border-t border-border bg-card px-4 py-3 flex-shrink-0">
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 border-input"
                      >
                        Annuler
                      </Button>
                      {canEditKanban && (
                        <Button
                          onClick={handleSubmit}
                          disabled={
                            isReadOnly || isLoading || !taskForm.title.trim()
                          }
                          title={readOnlyTooltip}
                          className="flex-1 text-white hover:opacity-90"
                          style={{ backgroundColor: "#5b50FF" }}
                        >
                          {isLoading ? (
                            <>
                              <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                              Création...
                            </>
                          ) : (
                            "Créer la tâche"
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* Onglet Activité (mobile) */}
              <TabsContent
                value="activity"
                className="flex-1 flex flex-col overflow-hidden m-0 data-[state=active]:flex bg-muted/40"
              >
                <div className="flex-1 min-h-0 overflow-hidden">
                  {isEditing && (taskForm.id || taskForm._id) ? (
                    <Suspense fallback={<TaskActivityFallback />}>
                      <TaskActivity
                        task={taskActivityData}
                        workspaceId={workspaceId}
                        currentUser={board?.members?.find(
                          (m) => m.userId === taskActivityData.userId,
                        )}
                        boardMembers={board?.members || []}
                        columns={board?.columns || []}
                        onTaskUpdate={setTaskForm}
                        canComment={canCommentKanban}
                      />
                    </Suspense>
                  ) : (
                    <PendingCommentsView
                      pendingComments={taskForm.pendingComments || []}
                      addPendingComment={addPendingComment}
                      removePendingComment={removePendingComment}
                      updatePendingComment={updatePendingComment}
                      currentUser={board?.members?.[0]}
                      canComment={canCommentKanban}
                    />
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
