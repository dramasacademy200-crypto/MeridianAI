import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Download,
  Moon,
  Pin,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { ChatThread } from "../types/chat";

interface SidebarProps {
  threads: ChatThread[];
  activeThreadId: string;
  onSelectThread: (id: string) => void;
  onNewChat: () => void;
  onDeleteThread: (id: string) => void;
  onTogglePin: (id: string) => void;
  onExportThread: () => void;
  onOpenStudio: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  memoryCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  threads,
  activeThreadId,
  onSelectThread,
  onNewChat,
  onDeleteThread,
  onTogglePin,
  onExportThread,
  onOpenStudio,
  theme,
  onToggleTheme,
  isOpenMobile,
  onCloseMobile,
  memoryCount,
}) => {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? threads.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.messages.some((m) => m.text.toLowerCase().includes(q))
        )
      : threads;
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  }, [threads, query]);

  const pinned = filtered.filter((t) => t.pinned);
  const recent = filtered.filter((t) => !t.pinned);

  const renderThreadItem = (thread: ChatThread) => {
    const active = thread.id === activeThreadId;
    return (
      <div
        key={thread.id}
        className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors cursor-pointer ${
          active
            ? "bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
            : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
        }`}
        onClick={() => {
          onSelectThread(thread.id);
          onCloseMobile();
        }}
      >
        <span className="truncate flex-1 text-[13px]">{thread.title}</span>
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(thread.id);
            }}
            className={`rounded p-1 hover:bg-slate-300/60 dark:hover:bg-slate-700 transition-colors cursor-pointer ${
              thread.pinned
                ? "text-blue-600 dark:text-blue-400"
                : "text-slate-400"
            }`}
            title={thread.pinned ? "Unpin chat" : "Pin chat"}
            aria-label={thread.pinned ? "Unpin chat" : "Pin chat"}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteThread(thread.id);
            }}
            className="rounded p-1 text-slate-400 hover:bg-slate-300/60 dark:hover:bg-slate-700 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
            title="Delete chat"
            aria-label="Delete chat"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex h-full w-68 flex-col border-r border-slate-200 dark:border-slate-800 bg-[#f3f4f6] dark:bg-[#0f141d]">
      {/* Brand + New Chat */}
      <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-slate-900 dark:text-slate-100"
          >
            <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.75" />
            <path
              d="M12 4.5V19.5M4.5 12H19.5M7 7L17 17M17 7L7 17"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Meridian
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Chat</span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Thread List */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {pinned.length > 0 && (
          <div>
            <div className="px-2 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Pinned
            </div>
            <div className="space-y-0.5">{pinned.map(renderThreadItem)}</div>
          </div>
        )}

        <div>
          <div className="px-2 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Conversations
          </div>
          {recent.length === 0 && pinned.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400">
              No matching chats.
            </p>
          ) : (
            <div className="space-y-0.5">{recent.map(renderThreadItem)}</div>
          )}
        </div>
      </div>

      {/* Bottom Utilities */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-1">
        <button
          type="button"
          onClick={onOpenStudio}
          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Memory & Audio Studio</span>
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {memoryCount}
          </span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onExportThread}
            className="flex flex-1 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Chat</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            title={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block h-full shrink-0">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
