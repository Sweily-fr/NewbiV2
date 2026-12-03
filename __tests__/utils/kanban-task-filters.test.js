import { describe, expect, it } from "vitest";
import {
  EMPTY_KANBAN_FILTERS,
  UNASSIGNED_MEMBER_ID,
  collectBoardTags,
  countActiveKanbanFilters,
  getDoneColumnIds,
  matchesKanbanFilters,
  toTaskDate,
} from "@/src/utils/kanban-task-filters";

// Mercredi 10 juin 2026, 12h (heure locale)
const NOW = new Date(2026, 5, 10, 12, 0, 0);

const iso = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();

const task = (overrides = {}) => ({
  id: "t1",
  title: "Tâche",
  columnId: "todo",
  priority: "",
  assignedMembers: [],
  tags: [],
  dueDate: null,
  startDate: null,
  createdAt: null,
  ...overrides,
});

const filters = (overrides = {}) => ({ ...EMPTY_KANBAN_FILTERS, ...overrides });
const match = (t, f, opts = {}) =>
  matchesKanbanFilters(t, filters(f), { now: NOW, ...opts });

describe("matchesKanbanFilters", () => {
  it("laisse tout passer sans filtre", () => {
    expect(match(task(), {})).toBe(true);
  });

  it("filtre par statut (colonne), OU entre colonnes", () => {
    expect(match(task({ columnId: "doing" }), { columnIds: ["todo"] })).toBe(
      false,
    );
    expect(
      match(task({ columnId: "doing" }), { columnIds: ["todo", "doing"] }),
    ).toBe(true);
  });

  it("filtre par priorité, y compris « aucune »", () => {
    expect(match(task({ priority: "HIGH" }), { priorities: ["high"] })).toBe(
      true,
    );
    expect(match(task({ priority: "" }), { priorities: ["none"] })).toBe(true);
    expect(match(task({ priority: null }), { priorities: ["none"] })).toBe(
      true,
    );
    expect(match(task({ priority: "low" }), { priorities: ["high"] })).toBe(
      false,
    );
  });

  it("filtre par membre et par tâches non assignées", () => {
    const assigned = task({ assignedMembers: ["u1"] });
    expect(match(assigned, { memberIds: ["u1"] })).toBe(true);
    expect(match(assigned, { memberIds: ["u2"] })).toBe(false);
    expect(match(task(), { memberIds: [UNASSIGNED_MEMBER_ID] })).toBe(true);
    expect(match(assigned, { memberIds: [UNASSIGNED_MEMBER_ID] })).toBe(false);
    expect(match(assigned, { memberIds: [UNASSIGNED_MEMBER_ID, "u1"] })).toBe(
      true,
    );
  });

  it("filtre par étiquette", () => {
    const tagged = task({ tags: [{ name: "Client" }, { name: "Urgent" }] });
    expect(match(tagged, { tagNames: ["Client"] })).toBe(true);
    expect(match(tagged, { tagNames: ["Interne"] })).toBe(false);
    expect(match(task(), { tagNames: ["Client"] })).toBe(false);
  });

  it("combine les familles de filtres (ET)", () => {
    const t = task({
      columnId: "doing",
      priority: "high",
      assignedMembers: ["u1"],
      dueDate: iso(2026, 5, 10, 18),
    });
    const all = {
      columnIds: ["doing"],
      priorities: ["high"],
      memberIds: ["u1"],
      datePreset: "today",
    };
    expect(match(t, all)).toBe(true);
    expect(match(t, { ...all, memberIds: ["u2"] })).toBe(false);
    expect(match(t, { ...all, priorities: ["low"] })).toBe(false);
    expect(match(t, { ...all, datePreset: "noDate" })).toBe(false);
  });

  describe("dates", () => {
    it("aujourd'hui, cette semaine, ce mois-ci, 7 prochains jours", () => {
      const today = task({ dueDate: iso(2026, 5, 10, 9) });
      const sunday = task({ dueDate: iso(2026, 5, 14) });
      const nextMonday = task({ dueDate: iso(2026, 5, 15) });
      const endOfMonth = task({ dueDate: iso(2026, 5, 30) });

      expect(match(today, { datePreset: "today" })).toBe(true);
      expect(match(sunday, { datePreset: "today" })).toBe(false);
      expect(match(sunday, { datePreset: "thisWeek" })).toBe(true);
      expect(match(nextMonday, { datePreset: "thisWeek" })).toBe(false);
      expect(match(nextMonday, { datePreset: "next7days" })).toBe(true);
      expect(match(endOfMonth, { datePreset: "next7days" })).toBe(false);
      expect(match(endOfMonth, { datePreset: "thisMonth" })).toBe(true);
    });

    it("sans date", () => {
      expect(match(task(), { datePreset: "noDate" })).toBe(true);
      expect(
        match(task({ dueDate: iso(2026, 5, 1) }), { datePreset: "noDate" }),
      ).toBe(false);
    });

    it("en retard ignore les tâches terminées", () => {
      const late = task({ dueDate: iso(2026, 5, 1) });
      expect(match(late, { datePreset: "overdue" })).toBe(true);
      expect(
        match(task({ dueDate: iso(2026, 5, 20) }), { datePreset: "overdue" }),
      ).toBe(false);
      expect(
        match(
          late,
          { datePreset: "overdue" },
          {
            doneColumnIds: new Set(["todo"]),
          },
        ),
      ).toBe(false);
      expect(
        match({ ...late, status: "DONE" }, { datePreset: "overdue" }),
      ).toBe(false);
    });

    it("plage personnalisée inclusive, sur le champ choisi", () => {
      const t = task({
        dueDate: iso(2026, 6, 5),
        startDate: iso(2026, 5, 3, 8),
      });
      const range = {
        from: new Date(2026, 5, 1),
        to: new Date(2026, 5, 3),
      };
      expect(match(t, { dateRange: range })).toBe(false);
      expect(match(t, { dateRange: range, dateField: "startDate" })).toBe(true);
      // Un seul jour sélectionné (pas encore de fin)
      expect(
        match(t, {
          dateRange: { from: new Date(2026, 5, 3) },
          dateField: "startDate",
        }),
      ).toBe(true);
    });
  });
});

describe("toTaskDate", () => {
  it("accepte ISO, timestamp et Date", () => {
    const d = new Date(2026, 0, 2);
    expect(toTaskDate(d.toISOString()).getTime()).toBe(d.getTime());
    expect(toTaskDate(String(d.getTime())).getTime()).toBe(d.getTime());
    expect(toTaskDate(d.getTime()).getTime()).toBe(d.getTime());
    expect(toTaskDate(d)).toBe(d);
    expect(toTaskDate("pas une date")).toBeNull();
    expect(toTaskDate(null)).toBeNull();
  });
});

describe("countActiveKanbanFilters", () => {
  it("compte les familles actives", () => {
    expect(countActiveKanbanFilters(filters())).toBe(0);
    expect(
      countActiveKanbanFilters(
        filters({
          columnIds: ["a", "b"],
          memberIds: ["u1"],
          datePreset: "today",
        }),
      ),
    ).toBe(3);
  });
});

describe("collectBoardTags / getDoneColumnIds", () => {
  it("dédoublonne et trie les étiquettes", () => {
    const tags = collectBoardTags([
      { tags: [{ name: "b" }, { name: "A" }] },
      { tags: [{ name: "b" }] },
      { tags: null },
    ]);
    expect(tags.map((t) => t.name)).toEqual(["A", "b"]);
  });

  it("repère les colonnes terminées", () => {
    const ids = getDoneColumnIds([
      { id: "1", title: "À faire" },
      { id: "2", title: "Terminé" },
      { id: "3", title: "Done" },
    ]);
    expect([...ids]).toEqual(["2", "3"]);
  });
});
