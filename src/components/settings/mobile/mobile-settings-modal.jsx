"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import MobileSettingsNavigation from "./mobile-settings-navigation";

// Import des sections (même contenu que desktop)
import PreferencesSection from "../preferences-section";
import GeneraleSection from "../generale-section";
import MenuSection from "../menu-section";
import CoordonneesBancairesSection from "../coordonnees-bancaires-section";
import InformationsLegalesSection from "../informations-legales-section";
import EspacesSection from "../espaces-section";
import FacturationSection from "../facturation-section";
import { SubscriptionSection } from "../subscription-section";
import { StorageSection } from "../storage-section";
import { SecuritySection } from "../security-section";
import PersonnesSection from "../personnes-section";
import UserInfoSection from "../user-info-section";
import { NotificationsSection } from "../notifications-section";
import ManagerSpendingSection from "../manager-spending-section";
import { AccessDeniedPage } from "@/src/components/rbac/AccessDeniedPage";

export function MobileSettingsModal({
  open,
  onClose,
  session,
  organization,
  updateOrganization,
  refetchOrganization,
  formIsSubmitting,
  isDirty,
  onSubmit,
  // Droits du rôle (calculés par la modale bureau, mêmes règles)
  canManageOrgSettings = true,
  canManageSubscription = true,
  showBilling = true,
  showOrgSettings = true,
  isAccountManager = false,
  initialTab = null,
}) {
  // Lien direct vers le stockage (bandeau, notification) : onglet ouvert
  const opensStorage = initialTab === "stockage";
  const [activeTab, setActiveTab] = useState(
    opensStorage ? "stockage" : "generale",
  );
  const [showNavigation, setShowNavigation] = useState(!opensStorage);
  useEffect(() => {
    if (open && opensStorage) {
      setActiveTab("stockage");
      setShowNavigation(false);
    }
  }, [open, opensStorage]);

  if (!open) return null;

  // Configuration des onglets (même que desktop)
  const tabs = [
    { id: "user-info", label: "Informations utilisateur", icon: "User" },
    { id: "generale", label: "Générale", icon: "Building2" },
    {
      id: "coordonnees-bancaires",
      label: "Coordonnées bancaires",
      icon: "CreditCard",
    },
    {
      id: "informations-legales",
      label: "Informations légales",
      icon: "FileText",
    },
    { id: "menu", label: "Menu", icon: "PanelLeft" },
    { id: "espaces", label: "Espaces", icon: "Settings" },
    { id: "personnes", label: "Accès", icon: "Users", disabled: true },
    { id: "facturation", label: "Facturation", icon: "CreditCard" },
    { id: "preferences", label: "Préférences", icon: "Settings2" },
    { id: "notifications", label: "Notifications", icon: "Bell" },
    { id: "security", label: "Sécurité", icon: "Shield" },
    { id: "subscription", label: "Abonnement", icon: "Crown" },
    { id: "stockage", label: "Stockage", icon: "HardDrive" },
    { id: "depenses-clients", label: "Dépenses clients", icon: "Wallet" },
  ]
    // Dépenses clients : comptes gestionnaires seulement. Abonnement et
    // facturation Newbi sans « Voir l'abonnement » : listés, leur contenu
    // propose de demander l'accès
    .filter((tab) => isAccountManager || tab.id !== "depenses-clients");

  const currentTab = tabs.find((tab) => tab.id === activeTab);

  // Enregistrer : « Modifier » les informations de l'entreprise
  const hasSaveFooter =
    canManageOrgSettings &&
    ["generale", "coordonnees-bancaires", "informations-legales"].includes(
      activeTab,
    );

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setShowNavigation(false);
  };

  const renderContent = () => {
    // Sans « Voir » : la section propose de demander l'accès
    if (
      !showOrgSettings &&
      [
        "generale",
        "coordonnees-bancaires",
        "informations-legales",
        "security",
        "menu",
      ].includes(activeTab)
    ) {
      return (
        <AccessDeniedPage
          moduleKey="orgSettings"
          action="view"
          canView={false}
          embedded
        />
      );
    }
    if (!showBilling && ["facturation", "subscription"].includes(activeTab)) {
      return (
        <AccessDeniedPage
          moduleKey="billing"
          action="view"
          canView={false}
          embedded
        />
      );
    }
    switch (activeTab) {
      case "user-info":
        return (
          <UserInfoSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            onTabChange={handleTabChange}
          />
        );
      case "generale":
        return (
          <GeneraleSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            canManageOrgSettings={canManageOrgSettings}
          />
        );
      case "menu":
        return <MenuSection canManageOrgSettings={canManageOrgSettings} />;
      case "coordonnees-bancaires":
        return (
          <CoordonneesBancairesSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            canManageOrgSettings={canManageOrgSettings}
          />
        );
      case "informations-legales":
        return (
          <InformationsLegalesSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            canManageOrgSettings={canManageOrgSettings}
          />
        );
      case "espaces":
        return (
          <EspacesSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
          />
        );
      case "personnes":
        return (
          <PersonnesSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
          />
        );
      case "facturation":
        return (
          <FacturationSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            canManageSubscription={canManageSubscription}
          />
        );
      case "depenses-clients":
        return isAccountManager ? <ManagerSpendingSection /> : null;
      case "stockage":
        return <StorageSection onTabChange={handleTabChange} />;
      case "subscription":
        return (
          <SubscriptionSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            canManageSubscription={canManageSubscription}
          />
        );
      case "preferences":
        return (
          <PreferencesSection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            onClose={onClose}
          />
        );
      case "notifications":
        return <NotificationsSection onClose={onClose} />;
      case "security":
        return (
          <SecuritySection
            session={session}
            organization={organization}
            updateOrganization={updateOrganization}
            refetchOrganization={refetchOrganization}
            canManageOrgSettings={canManageOrgSettings}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col animate-in slide-in-from-right duration-300">
      {/* Header */}
      <div className="flex-shrink-0">
        <div className="relative flex items-center justify-center px-4 py-3">
          {/* Bouton retour */}
          <Button
            variant="ghost"
            size="sm"
            onClick={showNavigation ? onClose : () => setShowNavigation(true)}
            className="absolute left-1 p-2"
          >
            <ChevronLeft className="h-5 w-5 text-muted-foreground" />
          </Button>

          {/* Titre centré */}
          <h1 className="text-base font-medium text-foreground">
            {showNavigation ? "Paramètres" : currentTab?.label}
          </h1>
        </div>
      </div>

      {/* Contenu principal avec animation */}
      <div className="flex-1 overflow-hidden relative">
        {/* Vue navigation */}
        <div
          className={`absolute inset-0 transition-transform duration-300 ease-in-out ${
            showNavigation ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <MobileSettingsNavigation
            tabs={tabs}
            activeTab={activeTab}
            session={session}
            onTabSelect={(tabId) => {
              setActiveTab(tabId);
              setShowNavigation(false);
            }}
          />
        </div>

        {/* Vue contenu */}
        <div
          className={`absolute inset-0 transition-transform duration-300 ease-in-out ${
            showNavigation ? "translate-x-full" : "translate-x-0"
          }`}
        >
          <div className="h-full overflow-y-auto">
            <div className={`px-4 pt-4 ${hasSaveFooter ? "pb-24" : "pb-8"}`}>
              {renderContent()}
            </div>
          </div>
        </div>
      </div>

      {/* Footer fixe avec boutons Annuler / Valider */}
      {hasSaveFooter && !showNavigation && (
        <div className="flex-shrink-0 border-t bg-background px-4 py-3 flex gap-3">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => setShowNavigation(true)}
          >
            Annuler
          </Button>
          <Button
            className="flex-1 bg-[#5b4eff] hover:bg-[#4a3fdf] text-white"
            disabled={formIsSubmitting || !isDirty}
            onClick={onSubmit}
          >
            {formIsSubmitting ? "Sauvegarde..." : "Valider"}
          </Button>
        </div>
      )}
    </div>
  );
}
