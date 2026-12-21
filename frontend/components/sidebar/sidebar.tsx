"use client";

export { AppSidebar } from "./app-sidebar";
export type { AppSidebarProps } from "./app-sidebar";

import { useState, useEffect, useCallback, useMemo, useRef, memo, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Plus, Search, Star, AudioLines, FolderArchive, Folder, SquarePen, FileText, ImageIcon, Clapperboard, Bot, Headset, ListChecks, type LucideIcon } from "lucide-react";
import { chatService, folderService } from "@/lib/services";
import { getRouteUiSnapshot, subscribeRouteUi, useIsStarredRoute, useIsVoiceRoute, useIsAssetsRoute, useIsProjectsRoute, useActiveStudio } from "@/lib/route-ui-store";
import { toast } from "@/lib/toast";
import { startNewChatInFolder } from "@/lib/newChat";
import { AppSidebar } from "./app-sidebar";
import type { Assistant, Chat, FolderItem } from "./sidebar-types";
import { AssistantsSection } from "./sidebar-assistants-section";
import { ChatsSection } from "./sidebar-chats-section";

interface SidebarProps {
  chats: Chat[];
  folders: FolderItem[];
  assistants: Assistant[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  assistantsHasMore?: boolean;
  onLoadMoreAssistants?: () => void;
  onRefresh: () => void;
  onMobileClose: () => void;
  onLogout?: () => void;
  hasMore?: boolean;
  loadingMoreChats?: boolean;
  onLoadMore?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

function NavRow({
  icon: Icon,
  label,
  active,
  badge,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  badge?: "New" | "Beta";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13.5px] transition-colors cursor-pointer ${
        active
          ? "bg-accent-soft text-accent-ink font-medium"
          : "text-foreground hover:bg-sidebar-accent"
      }`}
    >
      <Icon className={`w-4 h-4 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
      <span className="min-w-0 truncate">{label}</span>
      {badge && (
        <span
          className={`shrink-0 whitespace-nowrap text-[10px] font-semibold ${
            badge === "New" ? "text-accent-ink" : "text-faint"
          }`}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

function SidebarInner({
  chats,
  folders = [],
  assistants,
  searchQuery,
  onSearchChange,
  assistantsHasMore,
  onLoadMoreAssistants,
  onRefresh,
  onMobileClose,
  onLogout,
  hasMore,
  loadingMoreChats,
  onLoadMore,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const router = useRouter();
  const activeChatIdRef = useRef<number | null>(getRouteUiSnapshot().activeChatId);
  const routeUiRef = useRef(getRouteUiSnapshot());

  useEffect(() => {
    const unsub = subscribeRouteUi(() => {
      const snapshot = getRouteUiSnapshot();
      routeUiRef.current = snapshot;
      activeChatIdRef.current = snapshot.activeChatId;
    });
    routeUiRef.current = getRouteUiSnapshot();
    activeChatIdRef.current = routeUiRef.current.activeChatId;
    return unsub;
  }, []);
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);
  const isStarredRoute = useIsStarredRoute();
  const isVoiceRoute = useIsVoiceRoute();
  const isAssetsRoute = useIsAssetsRoute();
  const isProjectsRoute = useIsProjectsRoute();
  const activeStudio = useActiveStudio();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState(searchQuery);
  const [specialistsExpanded, setSpecialistsExpanded] = useState(false);
  const [agentsExpanded, setAgentsExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const TOP_ACCORDION_STORAGE_KEY = "sidebarTopAccordionState_v2";
  const [hasHydratedTopAccordion, setHasHydratedTopAccordion] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TOP_ACCORDION_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{ assistantsExpanded: boolean; specialistsExpanded: boolean; agentsExpanded: boolean }>;

      const specialists = parsed.specialistsExpanded ?? parsed.assistantsExpanded;
      if (typeof specialists === "boolean") setSpecialistsExpanded(specialists);
      if (typeof parsed.agentsExpanded === "boolean") setAgentsExpanded(parsed.agentsExpanded);
    } catch {
      // ignore invalid localStorage payload
    } finally {
      setHasHydratedTopAccordion(true);
    }
  }, []);

  useEffect(() => {
    if (!hasHydratedTopAccordion) return;
    try {
      localStorage.setItem(
        TOP_ACCORDION_STORAGE_KEY,
        JSON.stringify({ specialistsExpanded, agentsExpanded }),
      );
    } catch {
      // ignore quota / private browsing errors
    }
  }, [hasHydratedTopAccordion, specialistsExpanded, agentsExpanded]);

  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const [pendingMoveForChat, setPendingMoveForChat] = useState<number | null>(null);
  const [pendingMoveNewFolderId, setPendingMoveNewFolderId] = useState<number | null>(null);
  const sidebarRenderCountRef = useRef(0);
  const chatFolderByIdRef = useRef<Map<number, number | null>>(new Map());

  const specialists = useMemo(() => assistants.filter((a) => a.kind !== "AGENT"), [assistants]);
  const agents = useMemo(() => assistants.filter((a) => a.kind === "AGENT"), [assistants]);

  const safeFolders = useMemo(() => (Array.isArray(folders) ? folders : []), [folders]);
  const [localFolders, setLocalFolders] = useState<FolderItem[]>(safeFolders);
  useEffect(() => {
    if (!pendingMoveForChat) {
      setLocalFolders(safeFolders);
    }
  }, [safeFolders, pendingMoveForChat]);

  useEffect(() => {
    setSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    };
    const onOpenAssistants = () => setSpecialistsExpanded(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("ai-colab:open-assistants", onOpenAssistants);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("ai-colab:open-assistants", onOpenAssistants);
    };
  }, []);

  useEffect(() => {
    const handler = () => {
      setCreateFolderOpen(true);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("open-create-folder-dialog", handler);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("open-create-folder-dialog", handler);
      }
    };
  }, []);

  useEffect(() => {
    const next = new Map<number, number | null>();
    for (const c of chats) {
      next.set(c.id, c.folderId ?? null);
    }
    chatFolderByIdRef.current = next;
  }, [chats]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    sidebarRenderCountRef.current += 1;
    const snap = getRouteUiSnapshot();
    console.debug("[SidebarInner render]", {
      count: sidebarRenderCountRef.current,
      activeChatId: snap.activeChatId,
      isDraftRoute: snap.isDraftRoute,
      isStarredRoute: snap.isStarredRoute,
      chats: chats.length,
      folders: localFolders.length,
      assistants: assistants.length,
    });
  });

  const handleCreateFolder = async (
    opts?: { forChatId?: number }
  ) => {
    if (!newFolderName.trim()) return;
    try {
      const res = await folderService.create({ name: newFolderName.trim() });
      const created: FolderItem = { id: res.data.data.id, name: newFolderName.trim() };
      toast.success("Folder created");
      setNewFolderName("");
      setCreateFolderOpen(false);

      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("folder-created"));
        }
      } catch {
        // ignore cross-environment issues
      }

      if (opts?.forChatId !== undefined) {
        setLocalFolders(prev => [created, ...prev]);
        setPendingMoveNewFolderId(created.id);
        setPendingMoveForChat(opts.forChatId);
      }
      onRefresh();
    } catch {
      toast.error("Failed to create folder");
    }
  };

  const handleNewChat = (folderId?: number | null) => {
    onMobileClose();
    startNewChatInFolder(router, folderId, { isDraftRoute: routeUiRef.current.isDraftRoute });
  };

  const handleDeleteChat = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await chatService.delete(deleteTarget);
      toast.success("Chat deleted");
      onRefresh();
      if (activeChatIdRef.current === deleteTarget) {
        router.push("/home");
      }
      setDeleteTarget(null);
    } catch {
      toast.error("Failed to delete chat");
    } finally {
      setDeleting(false);
    }
  };

  const handleArchiveChat = async (e: MouseEvent, chatId: number) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      await chatService.archive(chatId);
      onRefresh();
      if (activeChatIdRef.current === chatId) {
        router.push("/home");
      }
    } catch { /* ignore */ }
  };

  const handlePinChat = async (chatId: number) => {
    try {
      await chatService.pin(chatId);
      onRefresh();
    } catch {
      toast.error("Failed to update pin");
    }
  };

  const handleRenameChat = async (chatId: number, newTitle: string) => {
    try {
      await chatService.update(chatId, { title: newTitle });
      toast.success("Chat renamed");
      onRefresh();
    } catch {
      toast.error("Failed to rename chat");
    }
  };

  const handleMoveChat = async (chatId: number, folderId: number | null) => {
    try {
      await chatService.update(chatId, { folderId });
      toast.success("Chat moved");
      onRefresh();
    } catch {
      toast.error("Failed to move chat");
    }
  };

  const handleShareChat = async (chatId: number) => {
    try {
      const res = await chatService.share(chatId);
      const shareUrl = `${window.location.origin}/share/${res.data.data.shareId}`;
      const chatTitle = chats.find((chat) => chat.id === chatId)?.title || "Colab Platforms AI";

      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({
            title: chatTitle,
            text: "Check out this chat on Colab Platforms AI",
            url: shareUrl,
          });
          toast.success("Chat shared successfully!");
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
        }
      }

      await navigator.clipboard.writeText(shareUrl);
      toast.success("Share link copied to clipboard!");
    } catch {
      toast.error("Failed to share chat");
    }
  };

  const handleOpenCreateFolderForMove = (chatId: number) => {
    setPendingMoveForChat(chatId);
    setPendingMoveNewFolderId(null);
    setCreateFolderOpen(true);
  };

  const handleAssistantSelected = useCallback((assistant: Assistant) => {
    onMobileClose();
    localStorage.setItem("selectedAssistantId", String(assistant.id));
    window.dispatchEvent(
      new CustomEvent("assistant-selected", {
        detail: { assistant },
      }),
    );
    routerRef.current.push("/home");
  }, [onMobileClose]);

  const filteredChats = useMemo(() => chats.filter((c: Chat) => !c.isArchived), [chats]);

  const unfoldered = useMemo(() => {
    const sortByPin = (a: Chat, b: Chat) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
    return filteredChats.filter((c: Chat) => !c.folderId).slice().sort(sortByPin);
  }, [filteredChats]);

  const collapsedIcons = (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-sidebar-accent rounded-lg cursor-pointer"
            onClick={() => handleNewChat()}
          >
            <Plus className="w-5 h-5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">New Chat</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-sidebar-accent rounded-lg cursor-pointer"
            onClick={() => {
              if (onToggleCollapse) onToggleCollapse();
              setSearchOpen(true);
              setTimeout(() => {
                searchInputRef.current?.focus();
              }, 100);
            }}
          >
            <Search className="w-4 h-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Search chats</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={`h-9 w-9 rounded-lg cursor-pointer ${
              isStarredRoute
                ? "text-yellow-500 bg-yellow-500/10 hover:bg-yellow-500/15"
                : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent"
            }`}
            onClick={() => { onMobileClose(); router.push("/starred"); }}
          >
            <Star className={`w-4 h-4 ${isStarredRoute ? "fill-current" : ""}`} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Starred Messages</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={`h-9 w-9 rounded-lg cursor-pointer ${
              isVoiceRoute
                ? "text-primary bg-primary/10 hover:bg-primary/15"
                : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent"
            }`}
            onClick={() => { onMobileClose(); router.push("/voice"); }}
          >
            <AudioLines className="w-4 h-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Voice Chats</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={`h-9 w-9 rounded-lg cursor-pointer ${
              isAssetsRoute
                ? "text-primary bg-primary/10 hover:bg-primary/15"
                : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent"
            }`}
            onClick={() => { onMobileClose(); router.push("/assets"); }}
          >
            <FolderArchive className="w-4 h-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Assets Vault</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label="SEO Agent"
            className={`h-9 w-9 rounded-lg cursor-pointer ${
              activeStudio === "seo"
                ? "text-primary bg-primary/10 hover:bg-primary/15"
                : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent"
            }`}
            onClick={() => { onMobileClose(); router.push("/seo-audit"); }}
          >
            <ListChecks className="w-4 h-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">SEO Agent</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={`h-9 w-9 rounded-lg cursor-pointer ${
              isProjectsRoute
                ? "text-primary bg-primary/10 hover:bg-primary/15"
                : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent"
            }`}
            onClick={() => { onMobileClose(); router.push("/projects"); }}
          >
            <Folder className="w-4 h-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Projects</TooltipContent>
      </Tooltip>
    </>
  );

  return (
    <AppSidebar
      variant="chat"
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      onMobileClose={onMobileClose}
      onLogout={onLogout}
      collapsedIcons={collapsedIcons}
    >
      <div className="px-3 pb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => handleNewChat()}
          className="flex-1 h-10 flex items-center gap-2 px-3 rounded-lg border border-border bg-surface text-[13.5px] font-medium text-foreground shadow-cl hover:border-line-strong transition-colors cursor-pointer"
        >
          <SquarePen className="w-4 h-4 text-primary" />
          New chat
        </button>
        <button
          type="button"
          onClick={() => {
            setSearchOpen((o) => !o);
            setTimeout(() => searchInputRef.current?.focus(), 0);
          }}
          aria-label="Search chats"
          className="h-10 flex items-center gap-1.5 px-3 rounded-lg border border-border bg-surface text-muted-foreground hover:border-line-strong transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span className="text-[11px] text-faint">⌘K</span>
        </button>
      </div>

      {searchOpen && (
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
            <Input
              ref={searchInputRef}
              placeholder="Search chats..."
              value={search}
              onChange={(e) => {
                const value = e.target.value;
                setSearch(value);
                onSearchChange(value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setSearch("");
                  onSearchChange("");
                  setSearchOpen(false);
                }
              }}
              className="h-9 border-border bg-surface pl-9 text-sm focus-visible:ring-1 focus-visible:ring-primary/30 focus-visible:ring-offset-0"
            />
          </div>
        </div>
      )}

      <ScrollArea className="flex-1 px-2 min-h-0">
        <div className="py-2 space-y-0.5">
          <NavRow icon={Folder} label="Projects" active={isProjectsRoute} onClick={() => { onMobileClose(); router.push("/projects"); }} />

          <AssistantsSection
            title="Specialists"
            icon={Headset}
            guideId="assistants"
            assistants={specialists}
            assistantsExpanded={specialistsExpanded}
            setAssistantsExpanded={setSpecialistsExpanded}
            assistantsHasMore={assistantsHasMore}
            onLoadMoreAssistants={onLoadMoreAssistants}
            onAssistantSelected={handleAssistantSelected}
          />
          <AssistantsSection
            title="Agents"
            icon={Bot}
            guideId="agents"
            assistants={agents}
            assistantsExpanded={agentsExpanded}
            setAssistantsExpanded={setAgentsExpanded}
            onAssistantSelected={handleAssistantSelected}
          >
            <button
              type="button"
              onClick={() => { onMobileClose(); router.push("/seo-audit"); }}
              aria-current={activeStudio === "seo" ? "page" : undefined}
              className={`w-full flex items-center gap-2 pl-9 pr-3 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                activeStudio === "seo"
                  ? "bg-accent-soft text-accent-ink font-medium"
                  : "text-foreground hover:bg-sidebar-accent"
              }`}
            >
              <ListChecks className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate flex-1 text-left">SEO Agent</span>
            </button>
          </AssistantsSection>

          <NavRow icon={FileText} label="Documents" active={activeStudio === "documents"} onClick={() => { onMobileClose(); router.push("/documents"); }} />
          <NavRow icon={ImageIcon} label="Image Studio" active={activeStudio === "image"} onClick={() => { onMobileClose(); router.push("/image-studio"); }} />
          <NavRow icon={Clapperboard} label="Video Studio" badge="New" active={activeStudio === "video"} onClick={() => { onMobileClose(); router.push("/video-studio"); }} />
          <NavRow icon={FolderArchive} label="Assets" active={isAssetsRoute} onClick={() => { onMobileClose(); router.push("/assets"); }} />
          <NavRow icon={Star} label="Starred" active={isStarredRoute} onClick={() => { onMobileClose(); router.push("/starred"); }} />
          <NavRow icon={AudioLines} label="Voice chats" badge="Beta" active={isVoiceRoute} onClick={() => { onMobileClose(); router.push("/voice"); }} />

          <div className="my-3 border-t border-border" />

          <ChatsSection
            onMobileClose={onMobileClose}
            unfoldered={unfoldered}
            localFolders={localFolders}
            setDeleteTarget={setDeleteTarget}
            handleArchiveChat={handleArchiveChat}
            handlePinChat={handlePinChat}
            handleRenameChat={handleRenameChat}
            handleMoveChat={handleMoveChat}
            handleShareChat={handleShareChat}
            handleOpenCreateFolderForMove={handleOpenCreateFolderForMove}
            pendingMoveForChat={pendingMoveForChat}
            pendingMoveNewFolderId={pendingMoveNewFolderId}
            setPendingMoveForChat={setPendingMoveForChat}
            setPendingMoveNewFolderId={setPendingMoveNewFolderId}
            hasMore={hasMore}
            loadingMoreChats={loadingMoreChats}
            onLoadMore={onLoadMore}
          />
        </div>
      </ScrollArea>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={() => setDeleteTarget(null)}
        title="Delete Chat"
        description="This will permanently delete this chat and all its messages. This action cannot be undone."
        onConfirm={handleDeleteChat}
        loading={deleting}
      />

      <Dialog open={createFolderOpen} onOpenChange={(open) => { setCreateFolderOpen(open); if (!open && !pendingMoveNewFolderId) setPendingMoveForChat(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Project Folder</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input
              placeholder="e.g. Marketing Campaign"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              autoFocus
              onKeyDown={(e) => { if (e.key === "Enter") handleCreateFolder(pendingMoveForChat !== null ? { forChatId: pendingMoveForChat } : undefined); }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setCreateFolderOpen(false); setPendingMoveForChat(null); }}>Cancel</Button>
            <Button
              onClick={() => handleCreateFolder(pendingMoveForChat !== null ? { forChatId: pendingMoveForChat } : undefined)}
              disabled={!newFolderName.trim()}
            >
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </AppSidebar>
  );
}

export const Sidebar = memo(SidebarInner, (prev, next) => {
  const keys = Object.keys(next) as (keyof typeof next)[];
  let same = true;
  for (const key of keys) {
    if (prev[key] !== next[key]) {
      if (process.env.NODE_ENV === "development") {
        console.debug(`[Sidebar memo] prop "${String(key)}" changed`, { prev: prev[key], next: next[key] });
      }
      same = false;
    }
  }
  return same;
});
