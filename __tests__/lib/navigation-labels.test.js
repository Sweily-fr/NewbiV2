import { describe, it, expect } from "vitest";
import {
  applyNavigationLabels,
  parseNavigationLabels,
  resolveNavigationLabel,
  sanitizeNavigationLabel,
  serializeNavigationLabels,
  NAVIGATION_LABEL_MAX_LENGTH,
} from "@/src/lib/navigation-labels";

describe("navigation-labels", () => {
  it("garde seulement les clés connues et les noms modifiés", () => {
    expect(
      parseNavigationLabels(
        JSON.stringify({
          "/dashboard": "  Mon   QG ",
          "/dashboard/outils/transactions": "Transactions",
          "group:ventes": "",
          "/inconnu": "x",
        }),
      ),
    ).toEqual({ "/dashboard": "Mon QG" });
  });

  it("ignore une valeur illisible", () => {
    expect(parseNavigationLabels("{pas du json")).toEqual({});
    expect(parseNavigationLabels(null)).toEqual({});
    expect(parseNavigationLabels(["a"])).toEqual({});
  });

  it("limite la longueur et retire les chevrons", () => {
    const long = "a".repeat(80);
    expect(sanitizeNavigationLabel(long)).toHaveLength(
      NAVIGATION_LABEL_MAX_LENGTH,
    );
    expect(sanitizeNavigationLabel("<b>Ventes</b>")).toBe("bVentes/b");
  });

  it("enregistre une chaîne vide quand tout est par défaut", () => {
    expect(serializeNavigationLabels({ "/dashboard": "Accueil" })).toBe("");
    expect(serializeNavigationLabels({ "group:clients": "CRM" })).toBe(
      '{"group:clients":"CRM"}',
    );
  });

  it("résout un nom avec repli sur le nom par défaut", () => {
    const labels = { "group:ventes": "Facturation" };
    expect(resolveNavigationLabel(labels, "group:ventes")).toBe("Facturation");
    expect(resolveNavigationLabel(labels, "group:clients")).toBe("Clients");
  });

  it("renomme les entrées du menu selon leur adresse", () => {
    const items = [
      { title: "Accueil", url: "/dashboard" },
      { title: "Transactions", url: "/dashboard/outils/transactions" },
    ];
    const result = applyNavigationLabels(items, { "/dashboard": "Mon QG" });
    expect(result[0]).toEqual({ title: "Mon QG", url: "/dashboard" });
    expect(result[1]).toBe(items[1]);
  });
});
