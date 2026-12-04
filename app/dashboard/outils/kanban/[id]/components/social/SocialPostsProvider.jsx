"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Settings2 } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { SocialNetworkIconStack } from "./SocialNetworkIcon";
import {
  POLL_INTERVAL_MS,
  shouldPollSocialPosts,
  useBoardSocialPosts,
  useSocialPostMutations,
  useSocialPublishingStatus,
} from "@/src/hooks/useSocialPublishing";

// Chargée à la première ouverture : rien de plus à télécharger pour un
// tableau qui ne programme pas de post
const SocialPostModal = dynamic(
  () => import("./SocialPostModal").then((m) => m.SocialPostModal),
  { ssr: false },
);
const BoardSocialAccountsDialog = dynamic(
  () =>
    import("./BoardSocialAccountsDialog").then(
      (m) => m.BoardSocialAccountsDialog,
    ),
  { ssr: false },
);

const noopSubscribe = () => () => {};

/**
 * Posts par carte, lus par chaque badge via useSyncExternalStore : seuls les
 * badges dont le post change re-rendent (pas les 300 cartes du tableau).
 * Les posts viennent du cache Apollo, normalisés par id : un post inchangé
 * garde sa référence d'une requête à l'autre.
 */
function createPostsStore() {
  let byTask = new Map();
  const listeners = new Set();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get(taskId) {
      return (taskId && byTask.get(String(taskId))) || null;
    },
    setPosts(posts) {
      const next = new Map();
      for (const post of posts || []) {
        if (post?.taskId) next.set(String(post.taskId), post);
      }
      let changed = next.size !== byTask.size;
      if (!changed) {
        for (const [taskId, post] of next) {
          if (byTask.get(taskId) !== post) {
            changed = true;
            break;
          }
        }
      }
      byTask = next;
      if (changed) listeners.forEach((l) => l());
    },
  };
}

const SocialPostsStoreContext = createContext(null);
const SocialPublishingContext = createContext(null);

/** Post réseaux sociaux lié à une carte (null sinon) */
export function useTaskSocialPost(taskId) {
  const store = useContext(SocialPostsStoreContext);
  const getSnapshot = useCallback(
    () => (store ? store.get(taskId) : null),
    [store, taskId],
  );
  return useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    getSnapshot,
    () => null,
  );
}

/** Fonctionnalité, droits et actions (null hors de la page du tableau) */
export function useSocialPublishing() {
  return useContext(SocialPublishingContext);
}

/**
 * Monté par la page du tableau : état de la fonctionnalité, posts du
 * tableau, fenêtre de programmation (création et modification).
 */
export function SocialPostsProvider({
  boardId,
  workspaceId,
  columns,
  canCreate = true,
  canEdit = true,
  isReadOnly = false,
  children,
}) {
  // Comptes de ce tableau seulement (chaque tableau a les siens)
  const status = useSocialPublishingStatus(workspaceId, { boardId });
  const enabled = status.enabled;

  const { posts, startPolling, stopPolling } = useBoardSocialPosts({
    boardId,
    workspaceId,
    enabled,
  });

  const store = useMemo(createPostsStore, [boardId]);
  useEffect(() => {
    store.setPosts(enabled ? posts : []);
  }, [store, posts, enabled]);

  // Rafraîchissement : seulement quand une publication approche ou est en
  // cours. Réévalué chaque minute tant qu'un post est programmé.
  const postsRef = useRef(posts);
  postsRef.current = posts;
  useEffect(() => {
    if (!enabled) return undefined;
    let polling = false;
    const apply = () => {
      const needed = shouldPollSocialPosts(postsRef.current, new Date());
      if (needed && !polling) startPolling(POLL_INTERVAL_MS);
      if (!needed && polling) stopPolling();
      polling = needed;
    };
    apply();
    const hasPending = posts.some(
      (p) => p.status === "scheduled" || p.status === "publishing",
    );
    const timer = hasPending ? setInterval(apply, 60 * 1000) : null;
    return () => {
      if (timer) clearInterval(timer);
      if (polling) stopPolling();
    };
  }, [enabled, posts, startPolling, stopPolling]);

  const mutations = useSocialPostMutations({ boardId, workspaceId });

  // Fenêtre de programmation : { open, post (modification), restoreDraft,
  // sourceTask (tâche convertie en post) }
  const [composer, setComposer] = useState({
    open: false,
    post: null,
    restoreDraft: false,
    sourceTask: null,
  });
  const [composerMounted, setComposerMounted] = useState(false);
  const openComposer = useCallback((options = {}) => {
    setComposerMounted(true);
    setComposer({
      open: true,
      post: options.post || null,
      restoreDraft: !!options.restoreDraft,
      sourceTask: options.post ? null : options.sourceTask || null,
    });
  }, []);
  const closeComposer = useCallback(() => {
    setComposer((prev) => ({ ...prev, open: false }));
  }, []);

  const canSchedule = enabled && canCreate && status.canSchedule;

  // Fenêtre « Réseaux sociaux du tableau » (connecter, ajouter, retirer)
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [accountsMounted, setAccountsMounted] = useState(false);
  const openAccounts = useCallback(() => {
    setAccountsMounted(true);
    setAccountsOpen(true);
  }, []);
  const canOpenAccounts =
    enabled && (status.canManageAccounts || status.canSchedule);

  // Retour d'une connexion lancée depuis la fenêtre (?socialPost=new) : on
  // la rouvre avec le brouillon, puis on nettoie l'adresse
  const searchParams = useSearchParams();
  const wantsComposer = searchParams?.get("socialPost") === "new";
  useEffect(() => {
    if (!wantsComposer || !status.loaded) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("socialPost");
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch {
      // Adresse non modifiable : sans conséquence
    }
    if (canSchedule && !isReadOnly) openComposer({ restoreDraft: true });
  }, [wantsComposer, status.loaded, canSchedule, isReadOnly, openComposer]);

  // Retour d'une connexion lancée depuis « Réseaux sociaux du tableau »
  const wantsAccounts = searchParams?.get("socialAccounts") === "open";
  useEffect(() => {
    if (!wantsAccounts || !status.loaded) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("socialAccounts");
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch {
      // Adresse non modifiable : sans conséquence
    }
    if (canOpenAccounts) openAccounts();
  }, [wantsAccounts, status.loaded, canOpenAccounts, openAccounts]);

  const value = useMemo(
    () => ({
      enabled,
      status,
      boardId,
      workspaceId,
      columns: columns || [],
      canSchedule,
      canEdit: enabled && canEdit,
      isReadOnly,
      mutations,
      openComposer,
      canOpenAccounts,
      openAccounts,
    }),
    [
      enabled,
      status,
      boardId,
      workspaceId,
      columns,
      canSchedule,
      canEdit,
      isReadOnly,
      mutations,
      openComposer,
      canOpenAccounts,
      openAccounts,
    ],
  );

  return (
    <SocialPublishingContext.Provider value={value}>
      <SocialPostsStoreContext.Provider value={store}>
        {children}
        {enabled && composerMounted && (
          <SocialPostModal
            open={composer.open}
            onClose={closeComposer}
            post={composer.post}
            restoreDraft={composer.restoreDraft}
            sourceTask={composer.sourceTask}
          />
        )}
        {enabled && accountsMounted && (
          <BoardSocialAccountsDialog
            open={accountsOpen}
            onOpenChange={setAccountsOpen}
          />
        )}
      </SocialPostsStoreContext.Provider>
    </SocialPublishingContext.Provider>
  );
}

/**
 * Bouton « Programmer un post » de la barre d'onglets. Masqué si la
 * fonctionnalité est désactivée ou si le rôle ne permet pas de créer.
 * Icône seule sur mobile.
 */
export function ScheduleSocialPostButton({ disabled, title }) {
  const social = useSocialPublishing();
  if (!social?.canSchedule) return null;
  return (
    <Button
      variant="outline"
      className="cursor-pointer"
      onClick={() => social.openComposer()}
      disabled={disabled}
      title={title || "Programmer un post sur les réseaux sociaux"}
      aria-label="Programmer un post"
    >
      <SocialNetworkIconStack
        platforms={["instagram", "tiktok", "linkedin"]}
        size={16}
        decorative
      />
      <span className="hidden sm:inline">Programmer un post</span>
    </Button>
  );
}

/**
 * Bouton « Réseaux sociaux du tableau » de la barre d'onglets : comptes
 * connectés à ce tableau. Icône seule.
 */
export function BoardSocialAccountsButton({ disabled }) {
  const social = useSocialPublishing();
  if (!social?.canOpenAccounts) return null;
  return (
    <Button
      variant="outline"
      size="icon"
      className="cursor-pointer"
      onClick={() => social.openAccounts()}
      disabled={disabled}
      title="Réseaux sociaux du tableau"
      aria-label="Réseaux sociaux du tableau"
    >
      <Settings2 size={16} aria-hidden="true" />
    </Button>
  );
}

/**
 * Bouton « Convertir en post » de la fenêtre d'une tâche : ouvre la
 * fenêtre de programmation avec le titre, la description, l'échéance et
 * les pièces jointes de la tâche, qui devient la carte du post. Masqué si
 * la tâche a déjà un post ou si le rôle ne permet pas de programmer.
 */
export function ConvertTaskToSocialPostButton({ task, className }) {
  const social = useSocialPublishing();
  const post = useTaskSocialPost(task?.id);
  if (!social?.canSchedule || social.isReadOnly || !task?.id || post) {
    return null;
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      onClick={() => social.openComposer({ sourceTask: task })}
      title="Convertir cette tâche en post réseaux sociaux"
    >
      <SocialNetworkIconStack
        platforms={["instagram", "tiktok", "linkedin"]}
        size={14}
        decorative
      />
      Convertir en post
    </Button>
  );
}
