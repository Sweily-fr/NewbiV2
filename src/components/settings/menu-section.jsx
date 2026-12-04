"use client";

import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Separator } from "@/src/components/ui/separator";
import { toast } from "@/src/components/ui/sonner";
import { useActiveOrganization } from "@/src/lib/organization-client";
import {
  NAVIGATION_LABEL_MAX_LENGTH,
  NAVIGATION_LABEL_SECTIONS,
  parseNavigationLabels,
  sanitizeNavigationLabel,
  serializeNavigationLabels,
} from "@/src/lib/navigation-labels";

/**
 * Paramètres > Espace de travail > Menu : renommer les entrées du menu
 * latéral (Accueil, Transactions, Ventes...). Les noms valent pour tout
 * l'espace de travail ; un champ vide reprend le nom par défaut.
 */
export default function MenuSection({ canManageOrgSettings = true }) {
  const { organization, updateOrganization } = useActiveOrganization();
  const saved = useMemo(
    () => parseNavigationLabels(organization?.navigationLabels),
    [organization?.navigationLabels],
  );

  const [values, setValues] = useState(saved);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setValues(saved);
  }, [saved]);

  const current = useMemo(() => parseNavigationLabels(values), [values]);
  const isDirty =
    serializeNavigationLabels(current) !== serializeNavigationLabels(saved);
  const hasCustomLabels = Object.keys(current).length > 0;

  const handleChange = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const save = async (labels, successMessage) => {
    if (!canManageOrgSettings) return;
    setIsSaving(true);
    try {
      await updateOrganization({
        navigationLabels: serializeNavigationLabels(labels),
      });
      toast.success(successMessage);
    } catch (error) {
      console.error("Erreur mise à jour des noms du menu:", error);
      toast.error("Impossible d'enregistrer les noms du menu");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setValues({});
    if (Object.keys(saved).length > 0) {
      save({}, "Noms du menu par défaut rétablis");
    }
  };

  // La section est dans le formulaire des paramètres : Entrée ne doit pas
  // enregistrer les informations de l'entreprise
  const handleKeyDown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (isDirty && !isSaving) save(current, "Noms du menu enregistrés");
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-medium mb-1 hidden md:block">Menu</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Renommez les entrées du menu pour qu&apos;elles parlent à votre
          équipe. Les noms s&apos;appliquent à tous les membres de l&apos;espace
          de travail. Laissez un champ vide pour garder le nom par défaut.
        </p>
        <Separator className="hidden md:block bg-[#eeeff1] dark:bg-[#232323]" />
      </div>

      {!canManageOrgSettings && (
        <p className="text-sm text-muted-foreground">
          Seuls les membres autorisés à modifier les paramètres de l&apos;espace
          peuvent renommer le menu.
        </p>
      )}

      {NAVIGATION_LABEL_SECTIONS.map((section) => (
        <div key={section.title} className="space-y-3">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            {section.title}
          </h3>
          <div className="space-y-2">
            {section.items.map((item) => {
              const inputId = `navigation-label-${item.key}`;
              const value = values[item.key] ?? "";
              const isCustom = Boolean(current[item.key]);
              return (
                <div
                  key={item.key}
                  className="flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between md:gap-4"
                >
                  <label
                    htmlFor={inputId}
                    className="text-sm font-normal md:w-56 shrink-0"
                  >
                    {item.defaultLabel}
                    {item.isGroup && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        groupe
                      </span>
                    )}
                  </label>
                  <div className="flex items-center gap-2 md:w-80">
                    <Input
                      id={inputId}
                      value={value}
                      placeholder={item.defaultLabel}
                      maxLength={NAVIGATION_LABEL_MAX_LENGTH}
                      disabled={!canManageOrgSettings || isSaving}
                      onChange={(event) =>
                        handleChange(item.key, event.target.value)
                      }
                      onBlur={(event) =>
                        handleChange(
                          item.key,
                          sanitizeNavigationLabel(event.target.value),
                        )
                      }
                      onKeyDown={handleKeyDown}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 cursor-pointer"
                      title={`Revenir à « ${item.defaultLabel} »`}
                      aria-label={`Revenir au nom par défaut « ${item.defaultLabel} »`}
                      disabled={!canManageOrgSettings || isSaving || !value}
                      onClick={() => handleChange(item.key, "")}
                      style={{ visibility: isCustom ? "visible" : "hidden" }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Barre collée en bas de la zone qui défile : toujours visible */}
      {canManageOrgSettings && (
        <div className="sticky bottom-0 z-10 -mx-2 flex flex-row justify-end gap-2 border-t border-[#eeeff1] bg-white px-2 py-2.5 dark:border-[#232323] dark:bg-[#0A0A0A]">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="cursor-pointer"
            disabled={isSaving || (!hasCustomLabels && !isDirty)}
            onClick={handleReset}
          >
            Rétablir les noms par défaut
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-[#5b4eff] cursor-pointer hover:bg-[#5b4eff] dark:text-white"
            disabled={isSaving || !isDirty}
            onClick={() => save(current, "Noms du menu enregistrés")}
          >
            {isSaving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      )}
    </div>
  );
}
