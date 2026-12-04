import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/src/hooks/useAssignedMembersInfo", () => ({
  useAssignedMembersInfo: () => ({ members: [], loading: false }),
}));

import { MonthView } from "@/app/dashboard/calendar/components/month-view";
import { WeekView } from "@/app/dashboard/calendar/components/week-view";
import { CalendarDndProvider } from "@/app/dashboard/calendar/components/calendar-dnd-context";

/**
 * Calendrier, indisponibilités des membres choisis : une bande par membre
 * en vue semaine, une pastille par membre pris en vue mois, avec ses
 * horaires en infobulle (jamais le détail des événements).
 */

const local = (day, time = "00:00") => new Date(`${day}T${time}:00`);

const availability = [
  {
    userId: "u1",
    name: "Marie",
    color: "#f97316",
    connectedCalendars: 1,
    slots: [
      {
        start: local("2026-11-18", "09:00").toISOString(),
        end: local("2026-11-18", "11:00").toISOString(),
        allDay: false,
        sources: ["google"],
      },
    ],
  },
  {
    userId: "u2",
    name: "Paul",
    color: "#0ea5e9",
    connectedCalendars: 0,
    slots: [
      {
        start: local("2026-11-19").toISOString(),
        end: local("2026-11-19").toISOString(),
        allDay: true,
        sources: ["newbi"],
      },
    ],
  },
];

const wrap = (ui) =>
  render(
    <CalendarDndProvider onEventUpdate={() => {}}>{ui}</CalendarDndProvider>,
  );

describe("indisponibilités dans le calendrier", () => {
  it("vue semaine : une bande par créneau, avec horaires et provenance", () => {
    wrap(
      <WeekView
        currentDate={local("2026-11-18", "12:00")}
        events={[]}
        onEventSelect={() => {}}
        onEventCreate={() => {}}
        availability={availability}
      />,
    );
    expect(
      screen.getByRole("img", {
        name: "Marie indisponible : 9h–11h (Google Agenda)",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: "Paul indisponible : toute la journée (calendrier Newbi)",
      }),
    ).toBeTruthy();
  });

  it("vue mois : une pastille par membre pris ce jour-là", () => {
    wrap(
      <MonthView
        currentDate={local("2026-11-20", "12:00")}
        events={[]}
        onEventSelect={() => {}}
        onEventCreate={() => {}}
        availability={availability}
      />,
    );
    expect(screen.getAllByRole("img", { name: /indisponible/ })).toHaveLength(
      2,
    );
  });

  it("sans membre choisi, rien n'est affiché", () => {
    wrap(
      <WeekView
        currentDate={local("2026-11-18", "12:00")}
        events={[]}
        onEventSelect={() => {}}
        onEventCreate={() => {}}
      />,
    );
    expect(screen.queryAllByRole("img", { name: /indisponible/ })).toHaveLength(
      0,
    );
  });
});
