"use client";

import { useState } from "react";
import { Link2Off, Loader2, Plus, RefreshCw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/src/components/ui/alert-dialog";
import { Button } from "@/src/components/ui/button";
import {
  useBoardSocialAccountActions,
  useConnectSocialAccount,
} from "@/src/hooks/useSocialPublishing";
import { getAccountConnectorKey } from "@/src/utils/social-post-rules";
import {
  SocialAccountAvatar,
  SocialAccountConnectorMention,
  SocialNetworkIcon,
  getSocialAccountName,
} from "./SocialNetworkIcon";
import { useSocialPublishing } from "./SocialPostsProvider";

const SAFE_DASHBOARD_PATH = /^\/dashboard\/[^/]/;

/**
 * Retour après une connexion lancée depuis cette fenêtre : la page du
 * tableau avec ?socialAccounts=open pour la rouvrir.
 */
export function buildBoardAccountsReturnTo(pathname) {
  const path = SAFE_DASHBOARD_PATH.test(pathname || "")
    ? pathname
    : "/dashboard/outils/kanban";
  return `${path}?socialAccounts=open`;
}

function AccountRow({ account, children }) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-[#f8f9fa] px-2.5 py-2 dark:bg-[#141414]">
      <SocialAccountAvatar account={account} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="truncate text-sm font-medium">
            {account.displayName || getSocialAccountName(account)}
          </p>
          <SocialAccountConnectorMention account={account} />
        </div>
        {account.displayName && account.username && (
          <p className="truncate text-xs text-muted-foreground">
            {getSocialAccountName(account)}
          </p>
        )}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1">{children}</div>
    </div>
  );
}

function Section({ title, hint, children }) {
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Réseaux sociaux du tableau : comptes proposés pour ses posts (retirer,
 * reconnecter), comptes déjà connectés à l'espace à y ajouter, et
 * connexion d'un nouveau compte (rattaché à ce tableau).
 */
export function BoardSocialAccountsDialog({ open, onOpenChange }) {
  const social = useSocialPublishing();
  const { status, boardId, workspaceId, isReadOnly } = social || {};
  const { connect, connecting } = useConnectSocialAccount(workspaceId, {
    boardId,
  });
  const { attach, detach, pendingId } = useBoardSocialAccountActions({
    boardId,
    workspaceId,
  });
  const [toDetach, setToDetach] = useState(null);

  const accounts = status?.accounts || [];
  const attachable = status?.attachableAccounts || [];
  const connectors = status?.connectors || [];
  const connectorKeys = new Set(connectors.map((c) => c.key));
  const manage = !!status?.canManageAccounts && !isReadOnly;
  const busy = !!connecting || !!pendingId;

  const handleConnect = (platform, connector) =>
    connect(platform, buildBoardAccountsReturnTo(window.location.pathname), {
      connector,
    });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Réseaux sociaux du tableau</DialogTitle>
            <DialogDescription>
              Les comptes connectés ici sont ceux proposés pour programmer les
              posts de ce tableau. Chaque tableau a ses propres comptes.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <Section title="Comptes du tableau">
              {accounts.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">
                  Aucun compte n&apos;est encore connecté à ce tableau.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {accounts.map((account) => {
                    const connectorKey = getAccountConnectorKey(account);
                    const needsReconnect = account.status !== "active";
                    return (
                      <AccountRow key={account.id} account={account}>
                        {needsReconnect && (
                          <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-400">
                            À reconnecter
                          </span>
                        )}
                        {manage &&
                          needsReconnect &&
                          connectorKeys.has(connectorKey) && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleConnect(account.platform, connectorKey)
                              }
                              disabled={busy}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Reconnecter
                            </Button>
                          )}
                        {manage && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setToDetach(account)}
                            disabled={busy}
                            className="text-red-500 hover:text-red-600 dark:text-red-400"
                            aria-label={`Déconnecter ${getSocialAccountName(account)} de ce tableau`}
                          >
                            {pendingId === account.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Link2Off className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">
                              Déconnecter
                            </span>
                          </Button>
                        )}
                      </AccountRow>
                    );
                  })}
                </div>
              )}
            </Section>

            {manage && attachable.length > 0 && (
              <Section
                title="Comptes déjà connectés à l'espace"
                hint="Ajoutez-les à ce tableau sans vous reconnecter au réseau."
              >
                <div className="space-y-1.5">
                  {attachable.map((account) => (
                    <AccountRow key={account.id} account={account}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => attach(account)}
                        disabled={busy}
                      >
                        {pendingId === account.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        Ajouter
                      </Button>
                    </AccountRow>
                  ))}
                </div>
              </Section>
            )}

            {manage && connectors.length > 0 && (
              <Section
                title="Connecter un nouveau compte"
                hint="Le compte sera ajouté à ce tableau."
              >
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {connectors.map((connector) => (
                    <button
                      key={connector.key}
                      type="button"
                      onClick={() =>
                        handleConnect(connector.platform, connector.key)
                      }
                      disabled={busy}
                      title={connector.description || undefined}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#eeeff1] px-2.5 py-2 text-left text-sm hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#232323]"
                    >
                      {connecting === connector.key ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <SocialNetworkIcon
                          platform={connector.platform}
                          title=""
                        />
                      )}
                      <span className="min-w-0 truncate">
                        {connector.label}
                      </span>
                    </button>
                  ))}
                </div>
              </Section>
            )}

            {!status?.canManageAccounts && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Votre rôle ne permet pas de gérer les comptes de réseaux
                sociaux. Demandez à un administrateur de les connecter à ce
                tableau.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!toDetach}
        onOpenChange={(value) => !value && setToDetach(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Déconnecter{" "}
              {toDetach ? getSocialAccountName(toDetach) : "ce compte"} de ce
              tableau ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Les posts de ce tableau programmés sur ce compte ne seront pas
              publiés dessus. Le compte reste connecté à l&apos;espace et aux
              autres tableaux qui l&apos;utilisent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              className="cursor-pointer bg-red-500 text-white hover:bg-red-600"
              onClick={async () => {
                const account = toDetach;
                setToDetach(null);
                if (account) await detach(account);
              }}
            >
              Déconnecter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
