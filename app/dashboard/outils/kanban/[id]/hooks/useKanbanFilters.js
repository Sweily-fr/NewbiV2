import { useCallback, useMemo, useState } from "react";
import {
  EMPTY_KANBAN_FILTERS,
  countActiveKanbanFilters,
  getDoneColumnIds,
  matchesKanbanFilters,
} from "@/src/utils/kanban-task-filters";

const toggleValue = (list, value) =>
  list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];

/**
 * Filtres combinés du tableau Kanban : statut (colonne), priorité,
 * membres, étiquettes et dates. Les filtres s'additionnent (ET entre
 * familles, OU dans une même famille).
 *
 * @param {object} params
 * @param {string[]} params.selectedMemberIds membres sélectionnés (gérés par useKanbanMemberFilter)
 * @param {Array} params.columns colonnes du tableau (pour le filtre « En retard »)
 */
export const useKanbanFilters = ({ selectedMemberIds = [], columns = [] }) => {
  const [columnIds, setColumnIds] = useState([]);
  const [priorities, setPriorities] = useState([]);
  const [tagNames, setTagNames] = useState([]);
  const [dateField, setDateField] = useState(EMPTY_KANBAN_FILTERS.dateField);
  const [datePreset, setDatePreset] = useState(null);
  const [dateRange, setDateRangeState] = useState(null);

  const toggleColumnId = useCallback(
    (id) => setColumnIds((prev) => toggleValue(prev, id)),
    [],
  );
  const togglePriority = useCallback(
    (value) => setPriorities((prev) => toggleValue(prev, value)),
    [],
  );
  const toggleTagName = useCallback(
    (name) => setTagNames((prev) => toggleValue(prev, name)),
    [],
  );

  // Préréglage et plage personnalisée s'excluent mutuellement
  const selectDatePreset = useCallback((preset) => {
    setDatePreset((prev) => (prev === preset ? null : preset));
    setDateRangeState(null);
  }, []);

  const setDateRange = useCallback((range) => {
    setDateRangeState(range?.from ? range : null);
    setDatePreset(null);
  }, []);

  const clearDateFilter = useCallback(() => {
    setDatePreset(null);
    setDateRangeState(null);
  }, []);

  const clearFilters = useCallback(() => {
    setColumnIds([]);
    setPriorities([]);
    setTagNames([]);
    setDatePreset(null);
    setDateRangeState(null);
  }, []);

  const filters = useMemo(
    () => ({
      columnIds,
      priorities,
      memberIds: selectedMemberIds,
      tagNames,
      dateField,
      datePreset,
      dateRange,
    }),
    [
      columnIds,
      priorities,
      selectedMemberIds,
      tagNames,
      dateField,
      datePreset,
      dateRange,
    ],
  );

  const activeFilterCount = countActiveKanbanFilters(filters);

  // Ne dépend que des titres de colonnes, pas des tâches qu'elles contiennent
  const columnTitlesKey = columns
    .map((column) => `${column.id}:${column.title}`)
    .join("|");
  const doneColumnIds = useMemo(
    () => getDoneColumnIds(columns),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [columnTitlesKey],
  );

  // Prédicat utilisé par l'affichage et par le drag & drop
  const matchesFilters = useCallback(
    (task) =>
      activeFilterCount === 0 ||
      matchesKanbanFilters(task, filters, { doneColumnIds }),
    [filters, activeFilterCount, doneColumnIds],
  );

  const filterTasksByFilters = useCallback(
    (tasks = []) =>
      activeFilterCount === 0 ? tasks : tasks.filter(matchesFilters),
    [activeFilterCount, matchesFilters],
  );

  return {
    filters,
    activeFilterCount,
    toggleColumnId,
    togglePriority,
    toggleTagName,
    setDateField,
    selectDatePreset,
    setDateRange,
    clearDateFilter,
    clearFilters,
    matchesFilters,
    filterTasksByFilters,
  };
};
