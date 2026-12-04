"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";

import {
  Users,
  FileMinus,
  MessageCircleQuestionMark,
  Bell,
  FileText,
  ClipboardCheck,
  Receipt,
  BarChart3,
  FolderOpen,
  Truck,
  Command as CommandIcon,
} from "lucide-react";

import { NavDocuments } from "@/src/components/nav-documents";
import {
  DashboardIcon as CircleGauge,
  ShopIcon as ShoppingBasket,
  SearchIcon as Search,
  ReceiptItemIcon,
  DiagramIcon,
  HealthIcon,
  ClipboardImportIcon,
  ClipboardTickIcon,
  DocumentText2Icon,
  MenuBoardIcon,
  UserEditIcon,
  TaskIcon,
  MicroscopeIcon,
  SlashIcon,
  BrushIcon,
  CalendarTickIcon,
  DocumentCloudIcon,
  DocumentTextIcon,
  SendIcon,
  DirectboxSendIcon,
  NoteTextIcon as Calendar,
  Element4Icon,
  ChartIcon,
} from "@/src/components/icons";
import { NavMain } from "@/src/components/nav-main";
import { NavSecondary } from "@/src/components/nav-secondary";
import { NavUser } from "@/src/components/nav-user";
import { SidebarViewTabs } from "@/src/components/sidebar-view-tabs";
import { GestionnaireSidebarHeader } from "@/src/components/gestionnaire/gestionnaire-sidebar-header";
import {
  GESTIONNAIRE_PATH,
  isGestionnairePath,
} from "@/src/lib/gestionnaire-paths";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useOrganizationType } from "@/src/hooks/useOrganizationType";
import { useAccountingView } from "@/src/contexts/accounting-view-context";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/src/components/ui/sidebar";
import { getCurrentUser } from "../lib/auth/api";
import { useUser } from "../lib/auth/hooks";
import { TeamSwitcher } from "@/src/components/team-switcher";
import { useDashboardLayoutContext } from "@/src/contexts/dashboard-layout-context";
import { authClient } from "@/src/lib/auth-client";
import { useOrganizationInvitations } from "@/src/hooks/useOrganizationInvitations";
import { EmailVerificationBadge } from "@/src/components/email-verification-badge";
import { useActivityNotifications } from "@/src/hooks/useActivityNotifications";
import { useReconciliationCount } from "@/src/hooks/useReconciliation";
import { useNavigationLabels } from "@/src/hooks/useNavigationLabels";
import { applyNavigationLabels } from "@/src/lib/navigation-labels";

const data = {
  teams: [
    {
      name: "Sweily",
      logo: Users,
      plan: "Enterprise",
    },
    {
      name: "Newbi",
      logo: Users,
      plan: "Startup",
    },
    {
      name: "Cabinet comptable",
      logo: Users,
      plan: "Pro",
    },
  ],
  navMain: [
    {
      title: "Accueil",
      url: "/dashboard",
      icon: Element4Icon,
    },
    {
      title: "Transactions",
      url: "/dashboard/outils/transactions",
      icon: ChartIcon,
    },
  ],
  navFinances: [
    {
      title: "Vue d'ensemble",
      url: "/dashboard/outils/analytiques/vue-densemble",
      icon: CircleGauge,
    },
    {
      title: "Prévision",
      url: "/dashboard/outils/prevision",
      icon: HealthIcon,
    },
    {
      title: "Analytiques",
      url: "/dashboard/outils/analytiques",
      icon: DiagramIcon,
    },
  ],
  navVentes: [
    {
      title: "Factures clients",
      url: "/dashboard/outils/factures",
      icon: DocumentText2Icon,
    },
    {
      title: "Devis",
      url: "/dashboard/outils/devis",
      icon: ClipboardTickIcon,
    },
    {
      title: "Bons de commande",
      url: "/dashboard/outils/bons-commande",
      icon: ClipboardImportIcon,
    },
    {
      title: "Bons de livraison",
      url: "/dashboard/outils/bons-de-livraison",
      icon: Truck,
    },
    {
      title: "Catalogues",
      url: "/dashboard/catalogues",
      icon: MenuBoardIcon,
    },
  ],
  navClients: [
    {
      title: "Mes clients",
      url: "/dashboard/clients",
      icon: UserEditIcon,
    },
    {
      title: "Listes",
      url: "/dashboard/clients/listes",
      icon: TaskIcon,
    },
    {
      title: "Segments",
      url: "/dashboard/clients/segments",
      icon: MicroscopeIcon,
    },
    {
      title: "Bloqués",
      url: "/dashboard/clients/blocked",
      icon: SlashIcon,
    },
  ],
  navAfterVentes: [
    {
      title: "Factures d'achat",
      url: "/dashboard/outils/factures-achat",
      icon: ShoppingBasket,
    },
    {
      title: "Calendrier",
      url: "/dashboard/calendar",
      icon: Calendar,
    },
  ],
  navProjets: [
    {
      title: "Kanban",
      url: "/dashboard/outils/kanban",
      isPro: false,
      hasKanbanBoards: true,
    },
  ],
  navDocuments: [
    {
      title: "Transfert de fichiers",
      url: "/dashboard/outils/transferts-fichiers",
      icon: DocumentTextIcon,
    },
    {
      title: "Documents partagés",
      url: "/dashboard/outils/documents-partages",
      icon: DocumentCloudIcon,
    },
  ],
  navCommunication: [
    {
      title: "Signature de mail",
      url: "/dashboard/outils/signatures-mail",
      isPro: false,
      icon: BrushIcon,
    },
    {
      title: "Prise de rendez-vous",
      url: "/dashboard/outils/rendez-vous",
      isPro: false,
      icon: CalendarTickIcon,
    },
    {
      title: "Campagnes e-mail",
      url: "/dashboard/outils/campagnes-email",
      isPro: false,
      icon: SendIcon,
    },
    {
      title: "Prospection",
      url: "/dashboard/outils/prospection",
      isPro: false,
      icon: DirectboxSendIcon,
    },
  ],
  navSecondary: [
    {
      title: "Recherche",
      url: "#",
      icon: Search,
    },
  ],
  // Espace gestionnaire (cabinet qui gère les comptes de ses clients)
  navGestionnaire: [
    {
      title: "Clients",
      url: GESTIONNAIRE_PATH,
      icon: UserEditIcon,
      activePaths: [`${GESTIONNAIRE_PATH}/clients`],
    },
    {
      title: "Factures clients",
      url: `${GESTIONNAIRE_PATH}/factures`,
      icon: DocumentText2Icon,
    },
    {
      title: "Devis",
      url: `${GESTIONNAIRE_PATH}/devis`,
      icon: ClipboardTickIcon,
    },
    {
      title: "Bons de commande",
      url: `${GESTIONNAIRE_PATH}/bons-commande`,
      icon: ClipboardImportIcon,
    },
    {
      title: "Bons de livraison",
      url: `${GESTIONNAIRE_PATH}/bons-de-livraison`,
      icon: Truck,
    },
    {
      title: "Avoirs",
      url: `${GESTIONNAIRE_PATH}/avoirs`,
      icon: FileMinus,
    },
  ],
  // Navigation pour la vue Comptabilité (cabinets comptables)
  navAccounting: [
    {
      title: "Saisie",
      url: "/dashboard/comptabilite/saisie",
      icon: FileText,
      items: [
        {
          section: "Factures",
          items: [
            {
              title: "Factures fournisseurs",
              url: "/dashboard/comptabilite/saisie/factures-fournisseurs",
            },
            {
              title: "Factures clients",
              url: "/dashboard/comptabilite/saisie/factures-clients",
            },
          ],
        },
        {
          section: "Banque",
          items: [
            {
              title: "Transactions",
              url: "/dashboard/comptabilite/saisie/transactions",
            },
            {
              title: "Rapprochement bancaire",
              url: "/dashboard/comptabilite/saisie/rapprochement-bancaire",
            },
          ],
        },
        {
          section: "Écritures",
          items: [
            {
              title: "Journaux",
              url: "/dashboard/comptabilite/saisie/journaux",
            },
            {
              title: "Saisie en masse",
              url: "/dashboard/comptabilite/saisie/saisie-masse",
            },
          ],
        },
      ],
    },
    {
      title: "Révision",
      url: "/dashboard/comptabilite/revision",
      icon: ClipboardCheck,
      items: [
        {
          section: "Balances",
          items: [
            {
              title: "Balance générale",
              url: "/dashboard/comptabilite/revision/balance-generale",
            },
            {
              title: "Balance fournisseurs",
              url: "/dashboard/comptabilite/revision/balance-fournisseurs",
            },
            {
              title: "Balance clients",
              url: "/dashboard/comptabilite/revision/balance-clients",
            },
            {
              title: "Balance âgée",
              url: "/dashboard/comptabilite/revision/balance-agee",
            },
          ],
        },
        {
          section: "Grand livre",
          items: [
            {
              title: "Grand livre",
              url: "/dashboard/comptabilite/revision/grand-livre",
            },
          ],
        },
        {
          section: "Outils de révision",
          items: [
            {
              title: "Guide de révision",
              url: "/dashboard/comptabilite/revision/guide-revision",
            },
            {
              title: "Feuilles maîtresses",
              url: "/dashboard/comptabilite/revision/feuilles-maitresses",
            },
          ],
        },
      ],
    },
    {
      title: "Fiscalité",
      url: "/dashboard/comptabilite/fiscalite",
      icon: Receipt,
      items: [
        {
          section: "Mes déclarations",
          items: [
            {
              title: "Statut des télédéclarations",
              url: "/dashboard/comptabilite/fiscalite/teledeclarations",
            },
          ],
        },
        {
          section: "TVA - Déclarations",
          items: [
            {
              title: "TVA - Déclarations",
              url: "/dashboard/comptabilite/fiscalite/tva-declarations",
            },
            {
              title: "TVA - Demande de remboursement",
              url: "/dashboard/comptabilite/fiscalite/tva-remboursement",
            },
            {
              title: "TVA - Acompte (CA12)",
              url: "/dashboard/comptabilite/fiscalite/tva-acompte",
            },
          ],
        },
        {
          section: "Liasse fiscale",
          items: [
            {
              title: "IS - Acompte (2571)",
              url: "/dashboard/comptabilite/fiscalite/is-acompte",
            },
            {
              title: "IS - Solde (2572)",
              url: "/dashboard/comptabilite/fiscalite/is-solde",
            },
            {
              title: "CVAE - Acompte (1329 AC)",
              url: "/dashboard/comptabilite/fiscalite/cvae-acompte",
            },
            {
              title: "CVAE - Solde (1329 DEF)",
              url: "/dashboard/comptabilite/fiscalite/cvae-solde",
            },
            {
              title: "DAS2 - Honoraires",
              url: "/dashboard/comptabilite/fiscalite/das2",
            },
          ],
        },
      ],
    },
    {
      title: "États Financiers",
      url: "/dashboard/comptabilite/etats-financiers",
      icon: BarChart3,
      items: [
        {
          section: "Bilan",
          items: [
            {
              title: "Compte de résultat",
              url: "/dashboard/comptabilite/etats-financiers/compte-resultat",
            },
            {
              title: "Soldes Intermédiaires de Gestion",
              url: "/dashboard/comptabilite/etats-financiers/sig",
            },
          ],
        },
        {
          section: "Plaquettes",
          items: [
            {
              title: "Plaquettes",
              url: "/dashboard/comptabilite/etats-financiers/plaquettes",
            },
          ],
        },
      ],
    },
    {
      title: "Dossier du client",
      url: "/dashboard/comptabilite/dossier-client",
      icon: FolderOpen,
      items: [
        {
          section: "Documents partagés",
          items: [
            {
              title: "Documents partagés",
              url: "/dashboard/comptabilite/dossier-client/documents",
            },
          ],
        },
        {
          section: "Liste des tiers",
          items: [
            {
              title: "Fournisseurs",
              url: "/dashboard/comptabilite/dossier-client/fournisseurs",
            },
            {
              title: "Clients",
              url: "/dashboard/comptabilite/dossier-client/clients",
            },
          ],
        },
      ],
    },
  ],
};

export function AppSidebar({
  onCommunityClick,
  onOpenNotifications,
  onOpenEInvoicingPromo,
  ...props
}) {
  const pathname = usePathname();
  // Espace gestionnaire : en-tête et menu du cabinet
  const inGestionnaire = isGestionnairePath(pathname);
  const { session } = useUser();
  // Utilisateur avec repli sur le cache localStorage (user-cache). La nav est
  // statique : elle ne doit pas être remplacée par un squelette pendant les
  // (re)chargements d'abonnement/organisation — un échec ponctuel de l'un
  // d'eux laissait la sidebar en squelette jusqu'à un rechargement manuel.
  const { user } = useDashboardLayoutContext();
  const [theme, setTheme] = React.useState("light");
  const [notificationCount, setNotificationCount] = React.useState(0);
  const { listInvitations } = useOrganizationInvitations();

  // Hook pour les notifications d'activité (assignations de tâches)
  const { unreadCount: activityUnreadCount } = useActivityNotifications();
  const reconciliationCount = useReconciliationCount();

  // Noms du menu choisis par l'espace (Paramètres > Espace de travail > Menu)
  const { labels: navigationLabels, label: navigationLabel } =
    useNavigationLabels();
  const nav = React.useMemo(
    () => ({
      main: applyNavigationLabels(data.navMain, navigationLabels),
      finances: applyNavigationLabels(data.navFinances, navigationLabels),
      ventes: applyNavigationLabels(data.navVentes, navigationLabels),
      clients: applyNavigationLabels(data.navClients, navigationLabels),
      afterVentes: applyNavigationLabels(data.navAfterVentes, navigationLabels),
      documents: applyNavigationLabels(data.navDocuments, navigationLabels),
      communication: applyNavigationLabels(
        data.navCommunication,
        navigationLabels,
      ),
    }),
    [navigationLabels],
  );
  const groupLabels = React.useMemo(
    () => ({
      ventes: navigationLabel("group:ventes"),
      pilotage: navigationLabel("group:pilotage"),
      clients: navigationLabel("group:clients"),
      taches: navigationLabel("group:taches"),
      documents: navigationLabel("group:documents"),
      communication: navigationLabel("group:communication"),
    }),
    [navigationLabel],
  );

  // Vérifier si l'organisation est un cabinet comptable
  const { isAccountingFirm, loading: orgTypeLoading } = useOrganizationType();

  // Récupérer la vue active (Entreprise ou Comptabilité)
  const { activeView } = useAccountingView();

  // Récupérer l'état de la sidebar pour adapter les skeletons
  const { state: sidebarState } = useSidebar();
  const isCollapsed = sidebarState === "collapsed";

  // Déterminer si on est sur une page d'outil qui nécessite la sidebar masquée
  // Exception : l'éditeur de signature (/signatures-mail/<id>) garde la
  // sidebar en mode rétréci (icon), il a son propre panneau latéral.
  const isSignaturePage = /\/dashboard\/outils\/signatures-mail\/[^/]+$/.test(
    pathname || "",
  );
  const isToolPage =
    pathname?.includes("/dashboard/outils/") &&
    (pathname?.includes("/new") ||
      pathname?.includes("/nouveau") ||
      pathname?.includes("/edit") ||
      pathname?.includes("/editer") ||
      pathname?.includes("/view") ||
      pathname?.includes("/avoir/")) &&
    !isSignaturePage; // Exception pour la page de signature

  // Utiliser offcanvas pour les pages d'outils (sauf signature), icon pour les autres
  const collapsibleMode = isToolPage ? "offcanvas" : "icon";

  // Nombre d'invitations non lues, rafraîchi par polling. Séparé du total
  // affiché : dépendre de activityUnreadCount ici recréait l'intervalle et
  // relançait 2 requêtes réseau à chaque notification d'activité.
  const [invitationsUnread, setInvitationsUnread] = React.useState(0);

  React.useEffect(() => {
    const fetchInvitations = async () => {
      // Onglet en arrière-plan : inutile de rafraîchir un badge invisible
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        // Récupérer les IDs déjà lus depuis le localStorage
        const readNotifications =
          typeof window !== "undefined"
            ? JSON.parse(localStorage.getItem("readNotifications") || "[]")
            : [];

        // Récupérer les invitations reçues
        const { data: receivedInvitations } =
          await authClient.organization.listUserInvitations();
        const pendingReceived =
          receivedInvitations?.filter(
            (inv) =>
              inv.status === "pending" && !readNotifications.includes(inv.id),
          ) || [];

        // Récupérer les invitations envoyées
        const sentResult = await listInvitations();
        const pendingSent = sentResult.success
          ? sentResult.data?.filter(
              (inv) =>
                inv.status === "pending" && !readNotifications.includes(inv.id),
            ) || []
          : [];

        // Invitations de cabinets (gestionnaires), comptées comme les autres
        let pendingCabinet = [];
        try {
          const res = await fetch("/api/invitations-gestionnaire");
          if (res.ok) {
            const { invitations = [] } = await res.json();
            pendingCabinet = invitations.filter(
              (inv) => !readNotifications.includes(inv.id),
            );
          }
        } catch {
          // Compteur sans les invitations de cabinets
        }

        setInvitationsUnread(
          pendingReceived.length + pendingSent.length + pendingCabinet.length,
        );
      } catch (error) {
        console.error(
          "Erreur lors de la récupération des notifications:",
          error,
        );
      }
    };

    if (session?.user) {
      fetchInvitations();

      // Rafraîchir toutes les 2 minutes (30 s avant) : un badge
      // d'invitations n'a pas besoin de plus, et chaque passage relit les
      // invitations reçues et envoyées (plus l'organisation complète en écho).
      // Le marquage « lu » rafraîchit tout de suite (événement ci-dessous).
      const interval = setInterval(fetchInvitations, 120000);

      // Écouter les marquages "lu" depuis le panneau de notifications
      const handleNotificationsRead = () => fetchInvitations();
      window.addEventListener("notificationsRead", handleNotificationsRead);

      return () => {
        clearInterval(interval);
        window.removeEventListener(
          "notificationsRead",
          handleNotificationsRead,
        );
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id]);

  // Total affiché : invitations non lues + activité non lue
  React.useEffect(() => {
    setNotificationCount(invitationsUnread + (activityUnreadCount || 0));
  }, [invitationsUnread, activityUnreadCount]);

  // Effet pour détecter le thème depuis localStorage au chargement du composant
  React.useEffect(() => {
    // Vérifier si on est côté client (browser)
    if (typeof window !== "undefined") {
      // Récupérer le thème depuis localStorage ou utiliser "light" par défaut
      const storedTheme = localStorage.getItem("vite-ui-theme") || "light";
      setTheme(storedTheme);

      // Écouter les changements de thème
      const handleStorageChange = () => {
        const updatedTheme = localStorage.getItem("vite-ui-theme") || "light";
        setTheme(updatedTheme);
      };

      // Ajouter un écouteur pour les changements de localStorage
      window.addEventListener("storage", handleStorageChange);

      // Écouter également les changements de classe sur l'élément html pour
      // détecter les changements de thème. L'attribut class de <html> mute
      // aussi pour d'autres raisons (scroll-lock des modales Radix...) : ne
      // réagir que si le thème a réellement changé.
      let lastObservedTheme = document.documentElement.classList.contains(
        "dark",
      )
        ? "dark"
        : "light";
      const observer = new MutationObserver(() => {
        const nextTheme = document.documentElement.classList.contains("dark")
          ? "dark"
          : "light";
        if (nextTheme === lastObservedTheme) return;
        lastObservedTheme = nextTheme;
        setTheme(nextTheme);
        localStorage.setItem("vite-ui-theme", nextTheme);
      });

      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });

      // Nettoyage
      return () => {
        window.removeEventListener("storage", handleStorageChange);
        observer.disconnect();
      };
    }
  }, []);

  let isLoading = false;

  return (
    <Sidebar collapsible={collapsibleMode} {...props}>
      <SidebarHeader>
        {inGestionnaire ? <GestionnaireSidebarHeader /> : <TeamSwitcher />}
      </SidebarHeader>
      <SidebarContent className="mt-1">
        {user ? (
          <>
            {/* Tabs pour les cabinets comptables */}
            {isAccountingFirm && !orgTypeLoading && !inGestionnaire && (
              <SidebarViewTabs />
            )}

            {/* Navigation conditionnelle selon la vue active */}
            {inGestionnaire ? (
              // Espace gestionnaire : même interface, menu du cabinet
              <NavMain
                items={data.navGestionnaire}
                showProjets={false}
                onOpenNotifications={onOpenNotifications}
                notificationCount={notificationCount}
              />
            ) : activeView === "accounting" && isAccountingFirm ? (
              // Vue Comptabilité : afficher uniquement les liens comptables
              <NavMain
                items={data.navAccounting}
                onOpenNotifications={onOpenNotifications}
                notificationCount={notificationCount}
                reconciliationCount={reconciliationCount}
              />
            ) : (
              // Vue Entreprise : afficher la navigation standard
              <NavMain
                items={nav.main}
                navFinances={nav.finances}
                navVentes={nav.ventes}
                navClients={nav.clients}
                navAfterVentes={nav.afterVentes}
                navProjets={data.navProjets}
                navDocuments={nav.documents}
                navCommunication={nav.communication}
                groupLabels={groupLabels}
                onOpenNotifications={onOpenNotifications}
                notificationCount={notificationCount}
                reconciliationCount={reconciliationCount}
              />
            )}
            <NavSecondary
              items={data.navSecondary}
              onCommunityClick={onCommunityClick}
              onOpenEInvoicingPromo={onOpenEInvoicingPromo}
              onOpenNotifications={onOpenNotifications}
              notificationCount={notificationCount}
              className="mt-auto"
            />
          </>
        ) : (
          <>
            {/* NavMain Skeleton */}
            <div className={isCollapsed ? "px-1 py-2" : "px-2 py-2"}>
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className={
                      isCollapsed
                        ? "flex justify-center py-1.5"
                        : "flex w-full items-center gap-2 px-2 py-1.5"
                    }
                  >
                    <Skeleton
                      className={
                        isCollapsed
                          ? "h-8 w-8 bg-[#EBEBEB] dark:bg-[#292929] rounded-sm"
                          : "h-8 w-full bg-[#EBEBEB] dark:bg-[#292929] rounded-sm"
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* NavDocuments Skeleton - Masqué en mode rétréci */}
            {!isCollapsed && (
              <div className="px-4 py-6">
                <Skeleton className="h-5 w-16 mb-2 bg-[#EBEBEB] dark:bg-[#292929] rounded-sm" />
                <div className="space-y-2">
                  <div className="flex items-center gap-2 py-1.5">
                    <Skeleton className="h-8 w-full bg-[#EBEBEB] dark:bg-[#292929] rounded-sm" />
                  </div>
                  <div className="flex items-center gap-2 py-1.5">
                    <Skeleton className="h-8 w-full bg-[#EBEBEB] dark:bg-[#292929] rounded-sm" />
                  </div>
                </div>
              </div>
            )}

            {/* NavSecondary Skeleton */}
            <div
              className={
                isCollapsed ? "px-1 py-2 mt-auto" : "px-2 py-2 mt-auto"
              }
            >
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className={
                      isCollapsed
                        ? "flex justify-center py-1.5"
                        : "flex items-center gap-2 px-2 py-1.5"
                    }
                  >
                    <Skeleton
                      className={
                        isCollapsed
                          ? "h-8 w-8 bg-[#EBEBEB] dark:bg-[#292929] rounded-sm"
                          : "h-8 w-full bg-[#EBEBEB] dark:bg-[#292929] rounded-sm"
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </SidebarContent>
      <SidebarFooter>
        {user ? (
          <NavUser user={user} />
        ) : (
          <div
            className={
              isCollapsed
                ? "flex justify-center py-1.5"
                : "flex items-center gap-2 px-2 py-1.5"
            }
          >
            <Skeleton className="h-8 w-8 rounded-full bg-[#EBEBEB] dark:bg-[#292929]" />
            {!isCollapsed && (
              <div className="flex-1">
                <Skeleton className="h-4 w-24 mb-1 bg-[#EBEBEB] dark:bg-[#292929] rounded-sm" />
                <Skeleton className="h-3 w-32 bg-[#EBEBEB] dark:bg-[#292929] rounded-sm" />
              </div>
            )}
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
