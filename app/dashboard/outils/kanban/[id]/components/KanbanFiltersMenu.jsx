"use client";

import { format, isSameDay } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Calendar as CalendarIcon,
  Check,
  CircleDashed,
  Filter,
  Flag,
  Tag,
  Users,
  X,
} from "lucide-react";

import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Calendar } from "@/src/components/ui/calendar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { cn } from "@/src/lib/utils";
import {
  DATE_FIELD_OPTIONS,
  DATE_PRESET_OPTIONS,
  PRIORITY_FILTER_OPTIONS,
  UNASSIGNED_MEMBER_ID,
} from "@/src/utils/kanban-task-filters";

function CheckBox({ checked }) {
  return (
    <span
      className={cn(
        "ml-auto flex h-4 w-4 shrink-0 items-center justify-center rounded border",
        checked
          ? "border-primary bg-primary text-white"
          : "border-muted-foreground/50",
      )}
    >
      {checked && <Check className="h-3 w-3" strokeWidth={3} />}
    </span>
  );
}

function CountBadge({ count }) {
  if (!count) return null;
  return (
    <Badge variant="secondary" className="ml-auto h-5 px-1.5 text-[10px]">
      {count}
    </Badge>
  );
}

// Garde le menu ouvert quand on coche une option (sélection multiple)
const keepOpen = (handler) => (event) => {
  event.preventDefault();
  handler();
};

function formatDay(date) {
  return format(date, "d MMM yyyy", { locale: fr });
}

function dateFilterSummary(filters) {
  const preset = DATE_PRESET_OPTIONS.find(
    (p) => p.value === filters.datePreset,
  );
  if (preset) return preset.label;
  const { from, to } = filters.dateRange || {};
  if (!from) return null;
  if (!to || isSameDay(from, to)) return formatDay(from);
  return `${formatDay(from)} - ${formatDay(to)}`;
}

/**
 * Bouton « Filtres » du tableau Kanban : statut, priorité, membres,
 * étiquettes et dates, combinables entre eux.
 */
export function KanbanFiltersMenu({
  filters,
  activeFilterCount,
  columns = [],
  tags = [],
  members = [],
  membersLoading = false,
  onOpen,
  onToggleColumn,
  onTogglePriority,
  onToggleMember,
  onToggleTag,
  onDateFieldChange,
  onDatePresetSelect,
  onDateRangeChange,
  onClearDate,
  onClearAll,
}) {
  const hasDateFilter = Boolean(filters.datePreset || filters.dateRange?.from);
  const dateSummary = dateFilterSummary(filters);

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) onOpen?.();
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant={activeFilterCount > 0 ? "primary" : "outline"}
          size="icon"
          className="relative"
          title="Filtres"
          aria-label={
            activeFilterCount > 0
              ? `Filtres (${activeFilterCount} actifs)`
              : "Filtres"
          }
        >
          <Filter size={14} aria-hidden="true" />
          {activeFilterCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#5A50FF] text-[9px] font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[250px]">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Les filtres se combinent entre eux
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        {/* Statut (colonnes) */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="whitespace-nowrap">
            <CircleDashed className="h-4 w-4 mr-2" />
            Par statut
            <CountBadge count={filters.columnIds.length} />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-[240px] max-h-[320px] overflow-y-auto">
            {columns.length === 0 ? (
              <div className="text-xs text-muted-foreground px-2 py-4 text-center">
                Aucune colonne
              </div>
            ) : (
              columns.map((column) => (
                <DropdownMenuItem
                  key={column.id}
                  onSelect={keepOpen(() => onToggleColumn(column.id))}
                  className="cursor-pointer gap-2"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: column.color || "#94a3b8" }}
                  />
                  <span className="truncate">{column.title}</span>
                  <CheckBox checked={filters.columnIds.includes(column.id)} />
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {/* Priorité */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="whitespace-nowrap">
            <Flag className="h-4 w-4 mr-2" />
            Par priorité
            <CountBadge count={filters.priorities.length} />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-[200px]">
            {PRIORITY_FILTER_OPTIONS.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onSelect={keepOpen(() => onTogglePriority(option.value))}
                className="cursor-pointer gap-2"
              >
                <Flag className={cn("h-4 w-4", option.color, option.fill)} />
                {option.label}
                <CheckBox checked={filters.priorities.includes(option.value)} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {/* Membres */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="whitespace-nowrap">
            <Users className="h-4 w-4 mr-2" />
            Par utilisateurs
            <CountBadge count={filters.memberIds.length} />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-[250px] max-h-[360px] overflow-y-auto">
            <DropdownMenuItem
              onSelect={keepOpen(() => onToggleMember(UNASSIGNED_MEMBER_ID))}
              className="cursor-pointer gap-2 text-sm"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-muted-foreground/50">
                <Users className="h-3 w-3 text-muted-foreground" />
              </span>
              Non assignées
              <CheckBox
                checked={filters.memberIds.includes(UNASSIGNED_MEMBER_ID)}
              />
            </DropdownMenuItem>
            {membersLoading ? (
              <div className="text-xs text-muted-foreground px-2 py-4 text-center">
                Chargement...
              </div>
            ) : members.length > 0 ? (
              members.map((member) => (
                <DropdownMenuItem
                  key={member.id}
                  onSelect={keepOpen(() => onToggleMember(member.id))}
                  className="cursor-pointer gap-2 text-sm"
                >
                  {member.image ? (
                    <img
                      src={member.image}
                      alt={member.name || member.email}
                      className="h-6 w-6 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-xs font-medium">
                      {(member.name || member.email || "?")
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                  )}
                  <span className="flex-1 truncate">
                    {member.name || member.email}
                  </span>
                  <CheckBox checked={filters.memberIds.includes(member.id)} />
                </DropdownMenuItem>
              ))
            ) : (
              <div className="text-xs text-muted-foreground px-2 py-4 text-center">
                Aucun membre
              </div>
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {/* Étiquettes */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="whitespace-nowrap">
            <Tag className="h-4 w-4 mr-2" />
            Par étiquette
            <CountBadge count={filters.tagNames.length} />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-[220px] max-h-[320px] overflow-y-auto">
            {tags.length === 0 ? (
              <div className="text-xs text-muted-foreground px-2 py-4 text-center">
                Aucune étiquette sur ce tableau
              </div>
            ) : (
              tags.map((tag) => (
                <DropdownMenuItem
                  key={tag.name}
                  onSelect={keepOpen(() => onToggleTag(tag.name))}
                  className="cursor-pointer gap-2"
                >
                  <span
                    className={cn(
                      "truncate rounded px-1.5 py-0.5 text-xs border",
                      tag.className,
                    )}
                    style={{
                      backgroundColor: tag.bg || undefined,
                      color: tag.text || undefined,
                      borderColor: tag.border || undefined,
                    }}
                  >
                    {tag.name}
                  </span>
                  <CheckBox checked={filters.tagNames.includes(tag.name)} />
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {/* Dates */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="whitespace-nowrap">
            <CalendarIcon className="h-4 w-4 mr-2" />
            Par date
            <CountBadge count={hasDateFilter ? 1 : 0} />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-auto p-0" sideOffset={6}>
            <div className="flex gap-1 border-b px-3 pt-3 pb-2.5">
              {DATE_FIELD_OPTIONS.map((option) => {
                const active = filters.dateField === option.value;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    variant={active ? "secondary" : "ghost"}
                    size="sm"
                    className={cn(
                      "h-7 flex-1 px-2 text-xs font-normal",
                      active && "font-medium",
                    )}
                    onClick={() => onDateFieldChange(option.value)}
                  >
                    {option.label}
                  </Button>
                );
              })}
            </div>
            <div className="flex max-w-[296px] flex-wrap gap-1.5 px-3 pt-2.5 pb-2.5">
              {DATE_PRESET_OPTIONS.map((preset) => {
                const active = filters.datePreset === preset.value;
                return (
                  <Button
                    key={preset.value}
                    type="button"
                    variant={active ? "primary" : "outline"}
                    size="sm"
                    className={cn(
                      "h-7 rounded-full px-3 text-xs font-normal",
                      active && "font-medium",
                    )}
                    title={
                      preset.dueOnly
                        ? "Échéance dépassée, tâche non terminée"
                        : undefined
                    }
                    onClick={() => onDatePresetSelect(preset.value)}
                  >
                    {preset.label}
                  </Button>
                );
              })}
            </div>
            <div className="border-t px-3 pt-2 pb-1">
              <Calendar
                mode="range"
                selected={filters.dateRange || undefined}
                onSelect={onDateRangeChange}
                defaultMonth={filters.dateRange?.from || undefined}
                locale={fr}
                numberOfMonths={1}
                weekStartsOn={1}
                className="p-0"
              />
            </div>
            <div className="flex min-h-11 items-center justify-between gap-3 border-t px-3 py-1.5">
              <p
                className={cn(
                  "truncate text-xs",
                  dateSummary ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {dateSummary || "Aucune période sélectionnée"}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 shrink-0 px-2 text-xs"
                disabled={!hasDateFilter}
                onClick={onClearDate}
              >
                Effacer
              </Button>
            </div>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onClearAll}
          disabled={activeFilterCount === 0}
          className="cursor-pointer"
        >
          <X className="h-4 w-4 mr-2" />
          Effacer tous les filtres
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
