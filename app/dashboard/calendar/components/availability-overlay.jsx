"use client";

import { memo, useMemo } from "react";
import { CalendarOff } from "lucide-react";

import { daySegments, memberDayTitle } from "@/src/utils/team-availability";
import { StartHour, WeekCellsHeight } from "./constants";

const LANE_WIDTH = 5;
const LANE_GAP = 2;

// Hachures discrètes sous les événements : un membre au moins est pris
const HATCH_STYLE = {
  backgroundImage:
    "repeating-linear-gradient(135deg, rgba(100,116,139,0.14) 0 4px, transparent 4px 9px)",
};

/**
 * Indisponibilités d'une colonne de jour (vues semaine et jour) :
 *   - hachures grises sous les événements, plus marquées si plusieurs
 *     membres sont pris au même moment ;
 *   - une bande de couleur par membre sur le bord droit, avec son nom et
 *     ses horaires en infobulle.
 * Les clics passent au travers (création d'un événement sur le créneau).
 */
export const AvailabilityColumn = memo(function AvailabilityColumn({
  day,
  availability,
}) {
  const perMember = useMemo(
    () =>
      (availability || []).map((member) => ({
        member,
        segments: daySegments(member.slots, day),
      })),
    [availability, day],
  );
  if (!perMember.some(({ segments }) => segments.length)) return null;

  const top = (hour) => (hour - StartHour) * WeekCellsHeight;

  return (
    <>
      {perMember.map(({ member, segments }) =>
        segments.map((segment) => (
          <div
            key={`hatch-${member.userId}-${segment.startHour}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 z-0"
            style={{
              ...HATCH_STYLE,
              top: `${top(segment.startHour)}px`,
              height: `${(segment.endHour - segment.startHour) * WeekCellsHeight}px`,
            }}
          />
        )),
      )}
      {perMember.map(({ member, segments }, index) => {
        if (!segments.length) return null;
        const title = memberDayTitle(member.name, segments);
        return segments.map((segment) => (
          <div
            key={`lane-${member.userId}-${segment.startHour}`}
            role="img"
            aria-label={title}
            title={title}
            className="absolute z-[25] rounded-full opacity-80 hover:opacity-100"
            style={{
              backgroundColor: member.color,
              right: `${2 + index * (LANE_WIDTH + LANE_GAP)}px`,
              width: `${LANE_WIDTH}px`,
              top: `${top(segment.startHour) + 1}px`,
              height: `${Math.max(
                (segment.endHour - segment.startHour) * WeekCellsHeight - 2,
                4,
              )}px`,
            }}
          />
        ));
      })}
    </>
  );
});

/**
 * Vue mois : une pastille par membre pris ce jour-là (horaires en
 * infobulle).
 */
export const AvailabilityDayDots = memo(function AvailabilityDayDots({
  day,
  availability,
}) {
  const busy = useMemo(
    () =>
      (availability || [])
        .map((member) => ({
          member,
          segments: daySegments(member.slots, day),
        }))
        .filter(({ segments }) => segments.length),
    [availability, day],
  );
  if (!busy.length) return null;

  return (
    <span className="mt-1 ml-auto flex shrink-0 items-center gap-0.5 pe-1">
      {busy.slice(0, 4).map(({ member, segments }) => {
        const title = memberDayTitle(member.name, segments);
        const wholeDay = segments.some((segment) => segment.wholeDay);
        return (
          <span
            key={member.userId}
            role="img"
            aria-label={title}
            title={title}
            className="inline-block size-2 rounded-full"
            style={
              wholeDay
                ? { backgroundColor: member.color }
                : {
                    backgroundColor: "transparent",
                    boxShadow: `inset 0 0 0 2px ${member.color}`,
                  }
            }
          />
        );
      })}
      {busy.length > 4 && (
        <span
          className="text-muted-foreground text-[10px]"
          title={busy
            .slice(4)
            .map(({ member, segments }) =>
              memberDayTitle(member.name, segments),
            )
            .join("\n")}
        >
          +{busy.length - 4}
        </span>
      )}
    </span>
  );
});

/**
 * Légende au-dessus de la grille : membres affichés, avec un mot pour ceux
 * dont seul le calendrier Newbi est connu.
 */
export function AvailabilityLegend({
  availability,
  unavailable,
  monthView,
  onHide,
}) {
  if (!availability?.length && !unavailable) return null;
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-2 text-xs">
      <span className="inline-flex items-center gap-1">
        <CalendarOff className="size-3.5" aria-hidden="true" />
        Indisponibilités
      </span>
      {unavailable ? (
        <span>momentanément illisibles</span>
      ) : (
        availability.map((member) => (
          <span
            key={member.userId}
            className="inline-flex items-center gap-1"
            title={
              member.connectedCalendars > 0
                ? `${member.name} : calendrier Newbi et ${member.connectedCalendars} ${member.connectedCalendars > 1 ? "agendas connectés" : "agenda connecté"}`
                : `${member.name} : calendrier Newbi et prise de rendez-vous seulement (aucun agenda connecté)`
            }
          >
            <span
              className="inline-block size-2 rounded-full"
              style={{ backgroundColor: member.color }}
              aria-hidden="true"
            />
            <span className="text-foreground">{member.name}</span>
            {member.connectedCalendars === 0 && (
              <span className="text-muted-foreground/80">(Newbi seul)</span>
            )}
          </span>
        ))
      )}
      {monthView && !unavailable && (
        <span className="text-muted-foreground/80">
          · pastille pleine : toute la journée
        </span>
      )}
      {onHide && (
        <button
          type="button"
          onClick={onHide}
          className="hover:text-foreground cursor-pointer underline-offset-2 hover:underline"
        >
          Masquer
        </button>
      )}
    </div>
  );
}
