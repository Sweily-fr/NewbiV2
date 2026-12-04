import { addDays, format, startOfDay } from "date-fns";
import { dayToDate } from "@/src/utils/recurrenceDays";

/**
 * Indisponibilités des membres dans le calendrier : couleurs, période
 * demandée à l'API et découpage des créneaux jour par jour.
 */

export const AVAILABILITY_STORAGE_KEY = "calendar-availability-members";

// Une couleur par membre, dans l'ordre de la liste des membres
export const AVAILABILITY_COLORS = [
  "#f97316",
  "#0ea5e9",
  "#10b981",
  "#ec4899",
  "#8b5cf6",
  "#eab308",
  "#ef4444",
  "#14b8a6",
];

export const AVAILABILITY_SOURCE_LABELS = {
  newbi: "calendrier Newbi",
  google: "Google Agenda",
  microsoft: "Outlook",
  apple: "Apple Calendar",
  booking: "jour bloqué de la prise de rendez-vous",
};

const HOUR_MS = 60 * 60 * 1000;

export const availabilityColor = (index) =>
  AVAILABILITY_COLORS[
    ((index % AVAILABILITY_COLORS.length) + AVAILABILITY_COLORS.length) %
      AVAILABILITY_COLORS.length
  ];

/** Jours affichés [from, to] (AAAA-MM-JJ) → bornes ISO de la requête. */
export function availabilityQueryRange({ from, to }) {
  if (!from || !to) return null;
  return {
    startDate: startOfDay(dayToDate(from)).toISOString(),
    endDate: startOfDay(addDays(dayToDate(to), 1)).toISOString(),
  };
}

/**
 * Bornes réelles d'un créneau : une journée entière couvre ses jours de
 * minuit à minuit (fin incluse, sauf si elle tombe déjà à minuit).
 */
export function slotBounds(slot) {
  const start = new Date(slot.start);
  const end = new Date(slot.end);
  if (!slot.allDay) return { start, end };
  const firstDay = startOfDay(start);
  const endsAtMidnight =
    end.getTime() === startOfDay(end).getTime() && end > firstDay;
  const lastDay = startOfDay(endsAtMidnight ? addDays(end, -1) : end);
  return {
    start: firstDay,
    end: addDays(lastDay < firstDay ? firstDay : lastDay, 1),
  };
}

/**
 * Parties des créneaux qui tombent ce jour-là, en heures depuis minuit
 * (startHour, endHour), triées.
 */
export function daySegments(slots, day) {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  const segments = [];
  for (const slot of slots || []) {
    const { start, end } = slotBounds(slot);
    if (end <= dayStart || start >= dayEnd) continue;
    const from = start > dayStart ? start : dayStart;
    const to = end < dayEnd ? end : dayEnd;
    if (to - from < 60 * 1000) continue;
    segments.push({
      startHour: (from - dayStart) / HOUR_MS,
      endHour: (to - dayStart) / HOUR_MS,
      from,
      to,
      wholeDay: from.getTime() === dayStart.getTime() && to >= dayEnd,
      sources: slot.sources || [],
    });
  }
  return segments.sort((a, b) => a.startHour - b.startHour);
}

const hourLabel = (date) =>
  date.getMinutes() ? format(date, "H'h'mm") : format(date, "H'h'");

/** « 9h–11h » ou « toute la journée ». */
export function segmentLabel(segment) {
  if (segment.wholeDay) return "toute la journée";
  const end = segment.endHour >= 24 ? "24h" : hourLabel(segment.to);
  return `${hourLabel(segment.from)}–${end}`;
}

const sourcesLabel = (sources) =>
  sources
    .map((source) => AVAILABILITY_SOURCE_LABELS[source] || source)
    .join(", ");

/** Texte de l'infobulle d'un membre sur une journée. */
export function memberDayTitle(name, segments) {
  if (!segments.length) return `${name} : disponible`;
  return `${name} indisponible : ${segments
    .map(
      (segment) =>
        `${segmentLabel(segment)} (${sourcesLabel(segment.sources)})`,
    )
    .join(", ")}`;
}

/** Lecture du choix enregistré (liste d'identifiants). */
export function readAvailabilityMembers() {
  try {
    const raw = localStorage.getItem(AVAILABILITY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function storeAvailabilityMembers(ids) {
  try {
    localStorage.setItem(AVAILABILITY_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Stockage indisponible (navigation privée) : choix non retenu
  }
}
