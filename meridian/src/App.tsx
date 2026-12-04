import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, PanelRight, SlidersHorizontal } from "lucide-react";
import type {
  Attachment,
  CanvasArtifact,
  ChatMessage,
  ChatThread,
  MemoryItem,
  MessageUsage,
  ReasoningMode,
  VoiceOption,
  WebSource,
} from "./types/chat";
import {
  cosineSimilarity,
  loadActiveThreadId,
  loadCustomInstructions,
  loadMemories,
  loadPreferredMode,
  loadTheme,
  loadThreads,
  loadVoice,
  saveActiveThreadId,
  saveCustomInstructions,
  saveMemories,
  savePreferredMode,
  saveTheme,
  saveThreads,
  saveVoice,
} from "./utils/storage";
import { createId, extractPrimaryCanvasArtifact } from "./utils/media";
import { Sidebar } from "./components/Sidebar";
import { MessageList } from "./components/MessageList";
import { Composer } from "./components/Composer";
import { CanvasPane } from "./components/CanvasPane";
import { MemoryAndStudioModal } from "./components/MemoryAndStudioModal";

function createNewThread(): ChatThread {
  const now = Date.now();
  return {
    id: createId("thread"),
    title: "New Chat",
    createdAt: now,
    updatedAt: now,
    messages: [],
    canvas: null,
  };
}

export default function App() {
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    const saved = loadThreads();
    return saved.length > 0 ? saved : [createNewThread()];
  });

  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const savedId = loadActiveThreadId();
    const savedThreads = loadThreads();
    if (savedId && savedThreads.some((t) => t.id === savedId)) {
      return savedId;
    }
    return savedThreads[0]?.id || threads[0].id;
  });

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [mode, setMode] = useState<ReasoningMode>(() => loadPreferredMode());
  const [useSearch, setUseSearch] = useState(false);
  const [useUrlContext, setUseUrlContext] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);

  const [theme, setTheme] = useState<"light" | "dark">(() => loadTheme());
  const [customInstructions, setCustomInstructions] = useState(() =>
    loadCustomInstructions()
  );
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadMemories());
  const [preferredVoice, setPreferredVoice] = useState<VoiceOption>(() =>
    loadVoice()
  );

  const [isCanvasOpen, setIsCanvasOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isStudioOpen, setIsStudioOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveThreads(threads);
  }, [threads]);

  useEffect(() => {
    saveActiveThreadId(activeThreadId);
  }, [activeThreadId]);

  useEffect(() => {
    savePreferredMode(mode);
  }, [mode]);

  const activeThread = useMemo(() => {
    return (
      threads.find((t) => t.id === activeThreadId) ||
      threads[0] ||
      createNewThread()
    );
  }, [threads, activeThreadId]);

  const activeCanvas = activeThread.canvas || null;

  useEffect(() => {
    if (!activeCanvas) {
      setIsCanvasOpen(false);
    }
  }, [activeThreadId, activeCanvas]);

  const updateThread = useCallback(
    (threadId: string, updater: (t: ChatThread) => ChatThread) => {
      setThreads((prev) =>
        prev.map((t) => (t.id === threadId ? updater(t) : t))
      );
    },
    []
  );

  const handleNewChat = () => {
    if (isStreaming) abortRef.current?.abort();
    const fresh = createNewThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setInput("");
    setAttachments([]);
    setIsCanvasOpen(false);
  };

  const handleDeleteThread = (id: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === id) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleTogglePin = (id: string) => {
    updateThread(id, (t) => ({ ...t, pinned: !t.pinned }));
  };

  const handleExportThread = () => {
    const lines: string[] = [`# ${activeThread.title}\n`];
    for (const m of activeThread.messages) {
      lines.push(`## ${m.role === "user" ? "User" : "Meridian"}\n`);
      if (m.thought) {
        lines.push(`<details>\n<summary>Reasoning</summary>\n\n${m.thought}\n\n</details>\n`);
      }
      lines.push(`${m.text}\n`);
    }
    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeTitle =
      activeThread.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "meridian-chat";
    a.download = `${safeTitle}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddMemory = async (text: string) => {
    let embedding: number[] | undefined;
    try {
      const res = await fetch("/api/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts: [text] }),
      });
      if (res.ok) {
        const data = await res.json();
        embedding = data.embeddings?.[0];
      }
    } catch {
      // Allow saving note even if embedding lookup fails
    }

    const item: MemoryItem = {
      id: createId("mem"),
      text,
      createdAt: Date.now(),
      embedding,
    };
    const next = [item, ...memories];
    setMemories(next);
    saveMemories(next);
  };

  const handleDeleteMemory = (id: string) => {
    const next = memories.filter((m) => m.id !== id);
    setMemories(next);
    saveMemories(next);
  };

  const retrieveRelevantMemories = async (
    queryText: string
  ): Promise<string> => {
    if (memories.length === 0 || !queryText.trim()) return "";
    const embeddedMemories = memories.filter(
      (m) => m.embedding && m.embedding.length > 0
    );

    if (embeddedMemories.length > 0) {
      try {
        const res = await fetch("/api/embed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texts: [queryText] }),
        });
        if (res.ok) {
          const data = await res.json();
          const qVec: number[] | undefined = data.embeddings?.[0];
          if (qVec && qVec.length > 0) {
            const ranked = embeddedMemories
              .map((m) => ({
                text: m.text,
                score: cosineSimilarity(qVec, m.embedding!),
              }))
              .filter((r) => r.score > 0.3)
              .sort((a, b) => b.score - a.score)
              .slice(0, 4);
            if (ranked.length > 0) {
              return ranked.map((r) => `- ${r.text}`).join("\n");
            }
          }
        }
      } catch {
        // Fallback below
      }
    }

    return memories
      .slice(0, 3)
      .map((m) => `- ${m.text}`)
      .join("\n");
  };

  const runCompletion = async (
    threadId: string,
    conversationMessages: ChatMessage[],
    overrideMode?: ReasoningMode,
    overrideSearch?: boolean
  ) => {
    const effectiveMode = overrideMode ?? mode;
    const effectiveSearch = overrideSearch ?? useSearch;

    const assistantMsgId = createId("msg");
    const startTime = Date.now();
    let thoughtStart: number | null = null;
    let thoughtEnd: number | null = null;

    const placeholderAssistant: ChatMessage = {
      id: assistantMsgId,
      role: "model",
      text: "",
      thought: "",
      mode: effectiveMode,
      createdAt: startTime,
    };

    updateThread(threadId, (t) => ({
      ...t,
      updatedAt: Date.now(),
      messages: [...conversationMessages, placeholderAssistant],
    }));

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      const lastUserPrompt =
        conversationMessages[conversationMessages.length - 1]?.text || "";
      const memoryContext = await retrieveRelevantMemories(lastUserPrompt);

      const payloadMessages = conversationMessages.map((m) => ({
        role: m.role,
        text: m.text,
        attachments: m.attachments?.map((a) => ({
          mimeType: a.mimeType,
          data: a.data,
          name: a.name,
        })),
      }));

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: payloadMessages,
          mode: effectiveMode,
          useSearch: effectiveSearch,
          useUrlContext,
          customInstructions,
          memoryContext,
          canvasContext: isCanvasOpen ? activeCanvas : null,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMsg = `Request failed (${response.status})`;
        try {
          const errJson = await response.json();
          if (errJson.error) errorMsg = errJson.error;
        } catch {
          // Ignore parse error
        }
        throw new Error(errorMsg);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("Streaming reader unavailable.");

      const decoder = new TextDecoder();
      let buffer = "";
      let accumulatedText = "";
      let accumulatedThought = "";
      let sources: WebSource[] | undefined;
      let usage: MessageUsage | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const rawEvent of events) {
          const line = rawEvent
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!line) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          let parsed: {
            type: string;
            text?: string;
            sources?: WebSource[];
            usage?: MessageUsage;
            error?: string;
          };
          try {
            parsed = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (parsed.type === "thought" && parsed.text) {
            if (!thoughtStart) thoughtStart = Date.now();
            accumulatedThought += parsed.text;
          } else if (parsed.type === "text" && parsed.text) {
            if (thoughtStart && !thoughtEnd) thoughtEnd = Date.now();
            accumulatedText += parsed.text;
          } else if (parsed.type === "sources" && parsed.sources) {
            sources = parsed.sources;
          } else if (parsed.type === "usage" && parsed.usage) {
            usage = parsed.usage;
          } else if (parsed.type === "error") {
            throw new Error(parsed.error || "Generation failed.");
          }

          const currentThoughtDuration =
            thoughtStart && thoughtEnd
              ? thoughtEnd - thoughtStart
              : thoughtStart
                ? Date.now() - thoughtStart
                : undefined;

          updateThread(threadId, (t) => ({
            ...t,
            updatedAt: Date.now(),
            messages: t.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    text: accumulatedText,
                    thought: accumulatedThought || undefined,
                    thoughtDurationMs: currentThoughtDuration,
                    sources,
                    usage,
                  }
                : m
            ),
          }));
        }
      }

      const finalDuration = Date.now() - startTime;
      const autoArtifact = extractPrimaryCanvasArtifact(accumulatedText);

      updateThread(threadId, (t) => ({
        ...t,
        updatedAt: Date.now(),
        canvas:
          autoArtifact &&
          (["html", "svg"].includes(autoArtifact.language) || isCanvasOpen)
            ? autoArtifact
            : t.canvas,
        messages: t.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                responseDurationMs: finalDuration,
              }
            : m
        ),
      }));

      if (
        autoArtifact &&
        (["html", "svg"].includes(autoArtifact.language) || isCanvasOpen)
      ) {
        setIsCanvasOpen(true);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        // User stopped stream cleanly
      } else {
        const message =
          err instanceof Error ? err.message : "Failed to generate response.";
        updateThread(threadId, (t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, error: message } : m
          ),
        }));
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleSend = async (
    overrideText?: string,
    overrideMode?: ReasoningMode,
    overrideSearch?: boolean
  ) => {
    const textToSend = (overrideText ?? input).trim();
    if (!textToSend && attachments.length === 0) return;
    if (isStreaming) return;

    const userMsg: ChatMessage = {
      id: createId("msg"),
      role: "user",
      text: textToSend,
      attachments: attachments.length > 0 ? [...attachments] : undefined,
      createdAt: Date.now(),
    };

    const nextMessages = [...activeThread.messages, userMsg];
    const shouldAutoTitle = activeThread.messages.length === 0;
    const derivedTitle = shouldAutoTitle
      ? textToSend.slice(0, 46) || attachments[0]?.name || "New Chat"
      : activeThread.title;

    updateThread(activeThread.id, (t) => ({
      ...t,
      title: derivedTitle,
      updatedAt: Date.now(),
      messages: nextMessages,
    }));

    if (!overrideText) {
      setInput("");
      setAttachments([]);
    }

    await runCompletion(
      activeThread.id,
      nextMessages,
      overrideMode,
      overrideSearch
    );
  };

  const handleRegenerate = async (assistantMessageId: string) => {
    if (isStreaming) return;
    const idx = activeThread.messages.findIndex(
      (m) => m.id === assistantMessageId
    );
    if (idx <= 0) return;
    const historyUpToUser = activeThread.messages.slice(0, idx);
    await runCompletion(activeThread.id, historyUpToUser);
  };

  const handleEditUserMessage = async (messageId: string, newText: string) => {
    if (isStreaming) return;
    const idx = activeThread.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;
    const updatedUser: ChatMessage = {
      ...activeThread.messages[idx],
      text: newText,
      createdAt: Date.now(),
    };
    const nextHistory = [...activeThread.messages.slice(0, idx), updatedUser];
    await runCompletion(activeThread.id, nextHistory);
  };

  const handleOpenCanvas = (artifact: CanvasArtifact) => {
    updateThread(activeThread.id, (t) => ({
      ...t,
      canvas: artifact,
    }));
    setIsCanvasOpen(true);
  };

  const handleOpenBlankCanvas = () => {
    if (activeCanvas) {
      setIsCanvasOpen((prev) => !prev);
      return;
    }
    handleOpenCanvas({
      id: createId("canvas"),
      title: "Untitled Canvas",
      language: "html",
      content:
        "<!doctype html>\n<html>\n  <head>\n    <meta charset=\"utf-8\" />\n    <title>Canvas Preview</title>\n  </head>\n  <body style=\"font-family: system-ui; padding: 2rem;\">\n    <h1>Canvas Workspace</h1>\n    <p>Ask Meridian to build a UI, chart, SVG diagram, or document here.</p>\n  </body>\n</html>",
      updatedAt: Date.now(),
    });
  };

  const activeThreadContext = useMemo(() => {
    return activeThread.messages
      .slice(-8)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
      .join("\n\n");
  }, [activeThread.messages]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#fafafa] dark:bg-[#0b0e14] text-slate-900 dark:text-slate-100">
      {/* Left Navigation Sidebar */}
      <Sidebar
        threads={threads}
        activeThreadId={activeThread.id}
        onSelectThread={(id) => {
          if (isStreaming) abortRef.current?.abort();
          setActiveThreadId(id);
        }}
        onNewChat={handleNewChat}
        onDeleteThread={handleDeleteThread}
        onTogglePin={handleTogglePin}
        onExportThread={handleExportThread}
        onOpenStudio={() => setIsStudioOpen(true)}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === "dark" ? "light" : "dark"))
        }
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        memoryCount={memories.length}
      />

      {/* Main Workspace + Split Canvas */}
      <div className="flex min-w-0 flex-1 overflow-hidden">
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Clean Top Workspace Header */}
          <header className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0b0e14]/90 backdrop-blur-xs px-4 sm:px-6 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden shrink-0 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeThread.title}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsStudioOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Studio & Memory</span>
              </button>

              <button
                type="button"
                onClick={handleOpenBlankCanvas}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isCanvasOpen
                    ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                    : "border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span>Canvas</span>
              </button>
            </div>
          </header>

          {/* Messages & Composer */}
          <MessageList
            messages={activeThread.messages}
            isStreaming={isStreaming}
            onOpenCanvas={handleOpenCanvas}
            onRegenerate={handleRegenerate}
            onEditUserMessage={handleEditUserMessage}
            onSelectStarter={(prompt, starterMode, starterSearch) => {
              setMode(starterMode);
              if (typeof starterSearch === "boolean") {
                setUseSearch(starterSearch);
              }
              handleSend(prompt, starterMode, starterSearch);
            }}
            preferredVoice={preferredVoice}
            onMessageAudioReady={(msgId, audioUrl) => {
              updateThread(activeThread.id, (t) => ({
                ...t,
                messages: t.messages.map((m) =>
                  m.id === msgId ? { ...m, audioUrl } : m
                ),
              }));
            }}
          />

          <Composer
            input={input}
            onChangeInput={setInput}
            attachments={attachments}
            onAddAttachments={(files) =>
              setAttachments((prev) => [...prev, ...files])
            }
            onRemoveAttachment={(id) =>
              setAttachments((prev) => prev.filter((a) => a.id !== id))
            }
            mode={mode}
            onChangeMode={setMode}
            useSearch={useSearch}
            onToggleSearch={() => setUseSearch((v) => !v)}
            useUrlContext={useUrlContext}
            onToggleUrlContext={() => setUseUrlContext((v) => !v)}
            isStreaming={isStreaming}
            onSend={() => handleSend()}
            onStop={() => abortRef.current?.abort()}
          />
        </main>

        {/* Interactive Split Canvas */}
        {isCanvasOpen && activeCanvas && (
          <div className="fixed inset-0 z-30 lg:static lg:z-auto lg:w-[48%] xl:w-[50%] shrink-0 h-full">
            <CanvasPane
              artifact={activeCanvas}
              onChange={(updated) =>
                updateThread(activeThread.id, (t) => ({
                  ...t,
                  canvas: updated,
                }))
              }
              onRefineWithAI={(instruction) => {
                handleSend(
                  `Update the active Canvas ("${activeCanvas.title}") according to this instruction:\n${instruction}`
                );
              }}
              onClose={() => setIsCanvasOpen(false)}
              isGenerating={isStreaming}
            />
          </div>
        )}
      </div>

      {/* Custom Instructions, Semantic Memory Vault, and Dual-Speaker Audio Studio */}
      <MemoryAndStudioModal
        isOpen={isStudioOpen}
        onClose={() => setIsStudioOpen(false)}
        customInstructions={customInstructions}
        onSaveInstructions={(val) => {
          setCustomInstructions(val);
          saveCustomInstructions(val);
        }}
        memories={memories}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
        preferredVoice={preferredVoice}
        onChangeVoice={(v) => {
          setPreferredVoice(v);
          saveVoice(v);
        }}
        activeThreadContext={activeThreadContext}
      />
    </div>
  );
}
