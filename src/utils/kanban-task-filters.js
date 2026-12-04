import {
  addDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";

// Filtres combinés du tableau Kanban (gestion de projet).
// Logique : ET entre les familles de filtres (statut, priorité, membre,
// étiquette, date), OU à l'intérieur d'une même famille.

// Semaines du lundi au dimanche, comme le Gantt et le calendrier
const WEEK_OPTIONS = { weekStartsOn: 1 };

// Valeur spéciale du filtre membres : tâches sans personne assignée
export const UNASSIGNED_MEMBER_ID = "__unassigned__";

// Valeur spéciale du filtre priorité : tâches sans priorité
export const NO_PRIORITY = "none";

export const PRIORITY_FILTER_OPTIONS = [
  {
    value: "high",
    label: "Urgent",
    color: "text-red-500",
    fill: "fill-red-500",
  },
  {
    value: "medium",
    label: "Moyen",
    color: "text-yellow-500",
    fill: "fill-yellow-500",
  },
  {
    value: "low",
    label: "Faible",
    color: "text-green-500",
    fill: "fill-green-500",
  },
  {
    value: NO_PRIORITY,
    label: "Aucune",
    color: "text-[#8D8D8D]",
    fill: "fill-gray-400",
  },
];

export const DATE_FIELD_OPTIONS = [
  { value: "dueDate", label: "Échéance" },
  { value: "startDate", label: "Début" },
  { value: "createdAt", label: "Création" },
];

export const DATE_PRESET_OPTIONS = [
  { value: "overdue", label: "En retard", dueOnly: true },
  { value: "today", label: "Aujourd'hui" },
  { value: "thisWeek", label: "Cette semaine" },
  { value: "next7days", label: "7 prochains jours" },
  { value: "thisMonth", label: "Ce mois-ci" },
  { value: "noDate", label: "Sans date" },
];

export const EMPTY_KANBAN_FILTERS = Object.freeze({
  columnIds: [],
  priorities: [],
  memberIds: [],
  tagNames: [],
  dateField: "dueDate",
  datePreset: null,
  dateRange: null,
});

/**
 * Convertit une date de tâche (ISO, timestamp numérique ou Date) en Date.
 */
export function toTaskDate(value) {
  if (value === null || value === undefined || value === "") return null;
  let date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "number") {
    date = new Date(value);
  } else if (typeof value === "string" && /^\d+$/.test(value)) {
    date = new Date(Number(value));
  } else if (typeof value === "string") {
    date = parseISO(value);
  } else {
    return null;
  }
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizePriority(priority) {
  const value = (priority || "").toString().toLowerCase();
  return !value || value === NO_PRIORITY ? NO_PRIORITY : value;
}

function isTaskDone(task, doneColumnIds) {
  if (task?.status && String(task.status).toLowerCase() === "done") {
    return true;
  }
  return Boolean(doneColumnIds && doneColumnIds.has(task?.columnId));
}

/**
 * Bornes [from, to] d'un préréglage de date, ou null si le préréglage
 * ne se traduit pas en plage (overdue, noDate).
 */
export function getDatePresetBounds(preset, now = new Date()) {
  switch (preset) {
    case "today":
      return { from: startOfDay(now), to: endOfDay(now) };
    case "thisWeek":
      return {
        from: startOfWeek(now, WEEK_OPTIONS),
        to: endOfWeek(now, WEEK_OPTIONS),
      };
    case "next7days":
      return { from: startOfDay(now), to: endOfDay(addDays(now, 6)) };
    case "thisMonth":
      return { from: startOfMonth(now), to: endOfMonth(now) };
    default:
      return null;
  }
}

function matchesDateFilter(task, filters, now, doneColumnIds) {
  const { datePreset, dateRange } = filters;
  const hasRange = Boolean(dateRange?.from);
  if (!datePreset && !hasRange) return true;

  const field = filters.dateField || "dueDate";
  const date = toTaskDate(task?.[field]);

  if (datePreset === "noDate") return !date;
  if (!date) return false;

  if (datePreset === "overdue") {
    // Toujours sur l'échéance : une tâche terminée n'est plus en retard
    const due = toTaskDate(task?.dueDate);
    return Boolean(due) && due < now && !isTaskDone(task, doneColumnIds);
  }

  let bounds = getDatePresetBounds(datePreset, now);
  if (!bounds && hasRange) {
    bounds = {
      from: startOfDay(dateRange.from),
      to: endOfDay(dateRange.to || dateRange.from),
    };
  }
  if (!bounds) return true;
  return date >= bounds.from && date <= bounds.to;
}

/**
 * Nombre de familles de filtres actives (pour le badge du bouton Filtres).
 */
export function countActiveKanbanFilters(filters = EMPTY_KANBAN_FILTERS) {
  let count = 0;
  if (filters.columnIds?.length) count += 1;
  if (filters.priorities?.length) count += 1;
  if (filters.memberIds?.length) count += 1;
  if (filters.tagNames?.length) count += 1;
  if (filters.datePreset || filters.dateRange?.from) count += 1;
  return count;
}

export function hasActiveKanbanFilters(filters) {
  return countActiveKanbanFilters(filters) > 0;
}

/**
 * Vrai si la tâche passe tous les filtres actifs.
 * @param {object} task
 * @param {object} filters voir EMPTY_KANBAN_FILTERS
 * @param {{ now?: Date, doneColumnIds?: Set<string> }} [options]
 */
export function matchesKanbanFilters(task, filters, options = {}) {
  if (!task) return false;
  if (!filters) return true;
  const now = options.now || new Date();

  if (filters.columnIds?.length && !filters.columnIds.includes(task.columnId)) {
    return false;
  }

  if (
    filters.priorities?.length &&
    !filters.priorities.includes(normalizePriority(task.priority))
  ) {
    return false;
  }

  if (filters.memberIds?.length) {
    const assigned = Array.isArray(task.assignedMembers)
      ? task.assignedMembers.filter(Boolean)
      : [];
    const wantsUnassigned = filters.memberIds.includes(UNASSIGNED_MEMBER_ID);
    const matchesMember = assigned.some((id) => filters.memberIds.includes(id));
    if (!matchesMember && !(wantsUnassigned && assigned.length === 0)) {
      return false;
    }
  }

  if (filters.tagNames?.length) {
    const names = Array.isArray(task.tags)
      ? task.tags.map((tag) => tag?.name).filter(Boolean)
      : [];
    if (!names.some((name) => filters.tagNames.includes(name))) {
      return false;
    }
  }

  return matchesDateFilter(task, filters, now, options.doneColumnIds);
}

/**
 * Étiquettes distinctes utilisées sur les tâches du tableau (triées).
 */
export function collectBoardTags(tasks = []) {
  const byName = new Map();
  for (const task of tasks) {
    if (!Array.isArray(task?.tags)) continue;
    for (const tag of task.tags) {
      if (tag?.name && !byName.has(tag.name)) byName.set(tag.name, tag);
    }
  }
  return [...byName.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "fr", { sensitivity: "base" }),
  );
}

// Colonnes considérées comme « terminées » (pour le filtre En retard)
const DONE_COLUMN_PATTERN =
  /(termin|done|fini|complet|complét|livr|clos|ferm)/i;

/**
 * Ids des colonnes dont le titre indique des tâches terminées.
 */
export function getDoneColumnIds(columns = []) {
  return new Set(
    columns
      .filter(
        (column) => column?.title && DONE_COLUMN_PATTERN.test(column.title),
      )
      .map((column) => column.id),
  );
}
