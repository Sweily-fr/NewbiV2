import { describe, it, expect } from "vitest";
import {
  availabilityColor,
  availabilityQueryRange,
  daySegments,
  memberDayTitle,
  slotBounds,
} from "@/src/utils/team-availability";

const local = (day, time = "00:00") => new Date(`${day}T${time}:00`);

describe("indisponibilités de l'équipe", () => {
  it("demande les jours affichés de minuit à minuit", () => {
    const range = availabilityQueryRange({
      from: "2026-12-07",
      to: "2026-12-13",
    });
    expect(new Date(range.startDate)).toEqual(local("2026-12-07"));
    expect(new Date(range.endDate)).toEqual(local("2026-12-14"));
    expect(availabilityQueryRange({ from: null, to: "2026-12-13" })).toBeNull();
  });

  it("découpe un créneau sur plusieurs jours", () => {
    const slots = [
      {
        start: local("2026-12-08", "22:00").toISOString(),
        end: local("2026-12-09", "02:30").toISOString(),
        allDay: false,
        sources: ["google"],
      },
    ];
    const first = daySegments(slots, local("2026-12-08"));
    expect(first).toHaveLength(1);
    expect(first[0].startHour).toBe(22);
    expect(first[0].endHour).toBe(24);

    const second = daySegments(slots, local("2026-12-09"));
    expect(second[0].startHour).toBe(0);
    expect(second[0].endHour).toBe(2.5);
    expect(daySegments(slots, local("2026-12-10"))).toHaveLength(0);
  });

  it("étend une journée entière à tout le jour", () => {
    const slot = {
      start: local("2026-12-08", "00:00").toISOString(),
      end: local("2026-12-08", "00:00").toISOString(),
      allDay: true,
      sources: ["newbi"],
    };
    expect(slotBounds(slot).end).toEqual(local("2026-12-09"));
    const [segment] = daySegments([slot], local("2026-12-08"));
    expect(segment.wholeDay).toBe(true);
    expect(memberDayTitle("Marie", [segment])).toBe(
      "Marie indisponible : toute la journée (calendrier Newbi)",
    );
  });

  it("nomme les horaires et la provenance", () => {
    const [segment] = daySegments(
      [
        {
          start: local("2026-12-08", "09:00"),
          end: local("2026-12-08", "10:30"),
          allDay: false,
          sources: ["newbi", "microsoft"],
        },
      ],
      local("2026-12-08"),
    );
    expect(memberDayTitle("Paul", [segment])).toBe(
      "Paul indisponible : 9h–10h30 (calendrier Newbi, Outlook)",
    );
  });

  it("nomme les jours bloqués de la prise de rendez-vous", () => {
    const [segment] = daySegments(
      [
        {
          start: local("2026-12-08", "09:00"),
          end: local("2026-12-08", "14:00"),
          allDay: false,
          sources: ["booking"],
        },
      ],
      local("2026-12-08"),
    );
    expect(memberDayTitle("Moi", [segment])).toBe(
      "Moi indisponible : 9h–14h (jour bloqué de la prise de rendez-vous)",
    );
  });

  it("donne une couleur par membre, en boucle", () => {
    expect(availabilityColor(0)).toBe(availabilityColor(8));
    expect(availabilityColor(0)).not.toBe(availabilityColor(1));
  });
});
