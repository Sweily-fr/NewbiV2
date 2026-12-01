"use client";

/**
 * FolderPickerTree — choix d'un dossier dans une arborescence repliable.
 *
 * Utilisé par la fenêtre « Déplacer vers » et par la modale « Nouveau
 * dossier » (choix de l'emplacement). Les dossiers sont repliés par défaut,
 * sauf le chemin menant au dossier sélectionné ; une barre de recherche filtre
 * l'arbre (insensible aux majuscules et aux accents) en gardant les dossiers
 * parents des résultats pour situer chaque dossier trouvé.
 *
 * Props :
 *  - folders:       dossiers à plat ({ id, name, parentId, color, order })
 *  - value:         id sélectionné, null pour l'option racine, undefined = rien
 *  - onSelect:      (id | null) => void
 *  - rootOption?:   { label, icon } option racine affichée en tête (id null)
 *  - excludeIds?:   ids de dossiers à masquer (avec leurs sous-dossiers)
 *  - revealIds?:    ids à rendre visibles à l'ouverture (parents dépliés)
 *  - autoFocusSearch?: bool
 *  - className?:    classes de la zone scrollable (hauteur max)
 */

import * as React from "react";
import { ChevronRight, Folder, FolderOpen, Search, X } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { createSearchMatcher } from "@/src/utils/search-text";

export function FolderPickerTree({
  folders = [],
  value,
  onSelect,
  rootOption,
  excludeIds = [],
  revealIds = [],
  autoFocusSearch = false,
  className,
}) {
  const [query, setQuery] = React.useState("");

  // Arbre : enfants par parent, dossiers exclus (et leurs descendants) retirés
  const { byId, childrenOf } = React.useMemo(() => {
    const active = folders.filter((f) => !f.trashedAt);
    const map = new Map(active.map((f) => [f.id, f]));
    const children = new Map();
    for (const f of active) {
      const pid = f.parentId && map.has(f.parentId) ? f.parentId : null;
      if (!children.has(pid)) children.set(pid, []);
      children.get(pid).push(f);
    }
    for (const list of children.values()) {
      list.sort(
        (a, b) =>
          (a.order ?? 0) - (b.order ?? 0) ||
          (a.name || "").localeCompare(b.name || ""),
      );
    }
    // Retirer les dossiers exclus de leur parent : leurs descendants
    // deviennent ainsi inaccessibles.
    const excluded = new Set(excludeIds);
    for (const [pid, list] of children) {
      children.set(
        pid,
        list.filter((f) => !excluded.has(f.id)),
      );
    }
    return { byId: map, childrenOf: children };
  }, [folders, excludeIds]);

  const ancestorsOf = React.useCallback(
    (id) => {
      const result = [];
      let current = byId.get(id);
      const seen = new Set();
      while (current?.parentId && byId.has(current.parentId)) {
        if (seen.has(current.parentId)) break;
        seen.add(current.parentId);
        result.push(current.parentId);
        current = byId.get(current.parentId);
      }
      return result;
    },
    [byId],
  );

  // Dépliés par défaut : chemin vers la sélection et vers les ids à révéler
  const [expanded, setExpanded] = React.useState(() => {
    const initial = new Set();
    for (const id of [value, ...revealIds]) {
      if (id) ancestorsOf(id).forEach((a) => initial.add(a));
    }
    return initial;
  });

  // Un dossier à révéler arrivé après l'ouverture (ex. dossier fraîchement
  // créé) : déplier ses parents.
  const revealKey = revealIds.join("|");
  React.useEffect(() => {
    if (!revealIds.length) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const id of revealIds) {
        if (id) ancestorsOf(id).forEach((a) => next.add(a));
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey, ancestorsOf]);

  const toggle = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Recherche : dossiers correspondants + leurs parents (pour le contexte)
  const trimmed = query.trim();
  const searchVisible = React.useMemo(() => {
    if (!trimmed) return null;
    const matches = createSearchMatcher(trimmed);
    const visible = new Set();
    const matched = new Set();
    const walk = (pid) => {
      for (const f of childrenOf.get(pid) || []) {
        if (matches(f.name)) {
          matched.add(f.id);
          visible.add(f.id);
          ancestorsOf(f.id).forEach((a) => visible.add(a));
        }
        walk(f.id);
      }
    };
    walk(null);
    return { visible, matched };
  }, [trimmed, childrenOf, ancestorsOf]);

  const rows = [];
  const walk = (pid, depth) => {
    for (const f of childrenOf.get(pid) || []) {
      if (searchVisible && !searchVisible.visible.has(f.id)) continue;
      const hasChildren = (childrenOf.get(f.id) || []).length > 0;
      // En recherche, tout le chemin des résultats est déplié
      const isOpen = searchVisible ? true : expanded.has(f.id);
      rows.push({ folder: f, depth, hasChildren, isOpen });
      if (hasChildren && isOpen) walk(f.id, depth + 1);
    }
  };
  walk(null, 0);

  const RootIcon = rootOption?.icon || Folder;
  const showRoot =
    rootOption && (!trimmed || createSearchMatcher(trimmed)(rootOption.label));

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un dossier…"
          autoFocus={autoFocusSearch}
          className="w-full h-8 rounded-md border bg-transparent pl-8 pr-8 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring placeholder:text-muted-foreground"
          aria-label="Rechercher un dossier"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label="Effacer la recherche"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div
        className={cn("max-h-[45vh] overflow-y-auto space-y-0.5", className)}
        role="tree"
      >
        {showRoot && (
          <button
            type="button"
            role="treeitem"
            aria-selected={value === null}
            onClick={() => onSelect?.(null)}
            className={cn(
              "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-left transition-colors",
              value === null
                ? "bg-[#5b4eff]/10 text-[#5b4eff] dark:text-[#8b83ff]"
                : "hover:bg-accent",
            )}
          >
            <span className="w-4 shrink-0" />
            <RootIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">{rootOption.label}</span>
          </button>
        )}

        {rows.map(({ folder, depth, hasChildren, isOpen }) => {
          const isSelected = value === folder.id;
          const Icon = isOpen && hasChildren ? FolderOpen : Folder;
          return (
            <div
              key={folder.id}
              role="treeitem"
              aria-selected={isSelected}
              aria-expanded={hasChildren ? isOpen : undefined}
              className={cn(
                "flex items-center gap-1 rounded-md text-sm transition-colors",
                isSelected
                  ? "bg-[#5b4eff]/10 text-[#5b4eff] dark:text-[#8b83ff]"
                  : "hover:bg-accent",
              )}
              style={{ paddingLeft: depth * 16 + 8 }}
            >
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggle(folder.id)}
                  disabled={!!searchVisible}
                  className="h-6 w-4 shrink-0 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-60"
                  aria-label={isOpen ? "Replier" : "Déplier"}
                >
                  <ChevronRight
                    className={cn(
                      "h-3.5 w-3.5 transition-transform",
                      isOpen && "rotate-90",
                    )}
                  />
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => onSelect?.(folder.id)}
                onDoubleClick={() => hasChildren && toggle(folder.id)}
                className="flex-1 min-w-0 flex items-center gap-2 py-1.5 pr-2 text-left"
              >
                <Icon
                  className="h-4 w-4 shrink-0"
                  style={{ color: folder.color || undefined }}
                />
                <span
                  className={cn(
                    "truncate",
                    searchVisible?.matched.has(folder.id) && "font-medium",
                  )}
                >
                  {folder.name}
                </span>
              </button>
            </div>
          );
        })}

        {rows.length === 0 && !showRoot && (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            {trimmed ? "Aucun dossier trouvé" : "Aucun dossier"}
          </p>
        )}
      </div>
    </div>
  );
}

/** Chemin lisible d'un dossier (« Clients / Dupont »). */
export function getFolderPath(folders, folderId) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const names = [];
  const seen = new Set();
  let current = byId.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : null;
  }
  return names.join(" / ");
}

export default FolderPickerTree;
