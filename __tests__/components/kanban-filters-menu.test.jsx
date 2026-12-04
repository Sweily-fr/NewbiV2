import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanFiltersMenu } from "@/app/dashboard/outils/kanban/[id]/components/KanbanFiltersMenu";
import { EMPTY_KANBAN_FILTERS } from "@/src/utils/kanban-task-filters";

/**
 * Bouton « Filtres » du Kanban : affiche le nombre de familles de filtres
 * actives et propose statut, priorité, membres, étiquettes et dates.
 */

const handlers = () => ({
  onOpen: vi.fn(),
  onToggleColumn: vi.fn(),
  onTogglePriority: vi.fn(),
  onToggleMember: vi.fn(),
  onToggleTag: vi.fn(),
  onDateFieldChange: vi.fn(),
  onDatePresetSelect: vi.fn(),
  onDateRangeChange: vi.fn(),
  onClearDate: vi.fn(),
  onClearAll: vi.fn(),
});

describe("KanbanFiltersMenu", () => {
  it("affiche le nombre de filtres actifs sur le bouton", () => {
    render(
      <KanbanFiltersMenu
        filters={{
          ...EMPTY_KANBAN_FILTERS,
          columnIds: ["c1"],
          datePreset: "today",
        }}
        activeFilterCount={2}
        {...handlers()}
      />,
    );
    const button = screen.getByRole("button", { name: "Filtres (2 actifs)" });
    expect(button).toHaveTextContent("2");
  });

  it("propose toutes les familles de filtres et efface tout", async () => {
    const user = userEvent.setup();
    const h = handlers();
    render(
      <KanbanFiltersMenu
        filters={{ ...EMPTY_KANBAN_FILTERS, memberIds: ["u1"] }}
        activeFilterCount={1}
        columns={[{ id: "c1", title: "À faire" }]}
        {...h}
      />,
    );
    await user.click(screen.getByRole("button", { name: /Filtres/ }));
    expect(h.onOpen).toHaveBeenCalled();
    for (const label of [
      "Par statut",
      "Par priorité",
      "Par utilisateurs",
      "Par étiquette",
      "Par date",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    fireEvent.click(screen.getByText("Effacer tous les filtres"));
    expect(h.onClearAll).toHaveBeenCalled();
  });
});
