import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Globe,
  Loader2,
  PanelRightOpen,
  Pencil,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react";
import type {
  CanvasArtifact,
  ChatMessage,
  ReasoningMode,
  VoiceOption,
} from "../types/chat";
import {
  extractPrimaryCanvasArtifact,
  formatBytes,
} from "../utils/media";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
  onRegenerate: (assistantMessageId: string) => void;
  onEditUserMessage: (messageId: string, newText: string) => void;
  onSelectStarter: (prompt: string, mode: ReasoningMode, useSearch?: boolean) => void;
  preferredVoice: VoiceOption;
  onMessageAudioReady: (messageId: string, audioUrl: string) => void;
}

const MODE_LABELS: Record<ReasoningMode, string> = {
  instant: "Instant",
  balanced: "Balanced",
  deep: "Deep Think",
  max: "Max Reason",
  research: "Deep Research",
};

const STARTERS: Array<{
  title: string;
  description: string;
  prompt: string;
  mode: ReasoningMode;
  useSearch?: boolean;
}> = [
  {
    title: "Build Interactive App in Canvas",
    description: "Single-file HTML simulation with live controls and charts",
    prompt:
      "Build a sleek interactive compound interest & financial runway simulator in a single self-contained HTML block with live sliders, tabular projections, and a clean canvas chart.",
    mode: "deep",
  },
  {
    title: "Deep Web Research Briefing",
    description: "Multi-source synthesis with live web search citations",
    prompt:
      "Research the current state of reasoning AI models and open-weight coding benchmarks in 2026. Provide an executive summary, comparison table, and verified sources.",
    mode: "research",
    useSearch: true,
  },
  {
    title: "Maximum Depth Architecture",
    description: "Step-by-step system design with formal edge-case analysis",
    prompt:
      "Design a distributed, multi-region rate limiter using Redis and token buckets. Analyze clock skew, race conditions with Lua scripts, and failure modes.",
    mode: "max",
  },
  {
    title: "Publication-Grade Vector Diagram",
    description: "Clean geometric SVG diagram rendered live in Canvas",
    prompt:
      "Create a crisp, well-labeled SVG architecture diagram illustrating a semantic RAG pipeline with document chunking, embedding vectors, hybrid retrieval, and streaming synthesis.",
    mode: "deep",
  },
];

function ThoughtDrawer({
  thought,
  isThinkingActive,
  durationMs,
}: {
  thought: string;
  isThinkingActive: boolean;
  durationMs?: number;
}) {
  const [expanded, setExpanded] = useState(isThinkingActive);

  useEffect(() => {
    if (isThinkingActive) setExpanded(true);
  }, [isThinkingActive]);

  const secondsLabel = durationMs
    ? `${(durationMs / 1000).toFixed(1)}s`
    : undefined;

  return (
    <div className="mb-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <Brain className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span>
            {isThinkingActive
              ? "Reasoning in progress..."
              : secondsLabel
                ? `Reasoning process · ${secondsLabel}`
                : "Reasoning process"}
          </span>
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-slate-200/80 dark:border-slate-800 px-3.5 py-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-wrap font-mono max-h-64 overflow-y-auto">
          {thought}
        </div>
      )}
    </div>
  );
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isStreaming,
  onOpenCanvas,
  onRegenerate,
  onEditUserMessage,
  onSelectStarter,
  preferredVoice,
  onMessageAudioReady,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<Record<string, string>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, messages[messages.length - 1]?.text, messages[messages.length - 1]?.thought]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const handleReadAloud = async (msg: ChatMessage) => {
    if (playingId === msg.id && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlayingId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
    }

    const playUrl = (url: string) => {
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => setPlayingId(null);
      audio.onerror = () => setPlayingId(null);
      setPlayingId(msg.id);
      audio.play().catch(() => setPlayingId(null));
    };

    if (msg.audioUrl) {
      playUrl(msg.audioUrl);
      return;
    }

    setTtsLoadingId(msg.id);
    setTtsError((prev) => {
      const next = { ...prev };
      delete next[msg.id];
      return next;
    });

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: msg.text,
          voiceName: preferredVoice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Speech synthesis failed.");
      }
      onMessageAudioReady(msg.id, data.audioDataUrl);
      playUrl(data.audioDataUrl);
    } catch (err) {
      setTtsError((prev) => ({
        ...prev,
        [msg.id]: err instanceof Error ? err.message : "Speech synthesis error.",
      }));
    } finally {
      setTtsLoadingId(null);
    }
  };

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 overflow-y-auto">
        <div className="w-full max-w-3xl">
          <div className="mb-8 text-center">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              What would you like to reason through today?
            </h1>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
              Switch seamlessly between instant answers, deep multi-step reasoning,
              live web research, interactive Canvas apps, and voice tools.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {STARTERS.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() =>
                  onSelectStarter(item.prompt, item.mode, item.useSearch)
                }
                className="flex flex-col items-start justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <div>
                  <div className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.description}
                  </p>
                </div>
                <div className="mt-3 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                  {MODE_LABELS[item.mode]}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-3xl space-y-7">
        {messages.map((msg, idx) => {
          const isLast = idx === messages.length - 1;
          const isMsgStreaming = isStreaming && isLast && msg.role === "model";

          if (msg.role === "user") {
            const isEditing = editingId === msg.id;
            return (
              <div key={msg.id} className="group flex flex-col items-end">
                <div className="max-w-[85%] rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-[#161c28] px-4 py-3 text-slate-900 dark:text-slate-100">
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-2">
                      {msg.attachments.map((att) =>
                        att.previewUrl ? (
                          <img
                            key={att.id}
                            src={att.previewUrl}
                            alt={att.name}
                            className="h-24 w-24 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                          />
                        ) : (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                          >
                            <FileText className="h-3.5 w-3.5 text-slate-500" />
                            <span className="max-w-36 truncate font-medium">
                              {att.name}
                            </span>
                            <span className="text-slate-400 tabular-nums">
                              {formatBytes(att.size)}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="space-y-2 min-w-[260px] sm:min-w-[380px]">
                      <textarea
                        rows={3}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editDraft.trim()) {
                              onEditUserMessage(msg.id, editDraft.trim());
                            }
                            setEditingId(null);
                          }}
                          className="rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white cursor-pointer"
                        >
                          Save & Run
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap text-[15px] leading-relaxed">
                      {msg.text}
                    </div>
                  )}
                </div>

                {!isStreaming && !isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(msg.id);
                      setEditDraft(msg.text);
                    }}
                    className="mt-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
            );
          }

          // Model response
          const detectedCanvas = !isMsgStreaming
            ? extractPrimaryCanvasArtifact(msg.text)
            : null;
          const isThinkingActive =
            isMsgStreaming && Boolean(msg.thought) && !msg.text;

          return (
            <div key={msg.id} className="space-y-2">
              {msg.thought && (
                <ThoughtDrawer
                  thought={msg.thought}
                  isThinkingActive={isThinkingActive}
                  durationMs={msg.thoughtDurationMs}
                />
              )}

              {msg.error ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div>{msg.error}</div>
                </div>
              ) : msg.text ? (
                <MarkdownRenderer
                  content={msg.text}
                  onOpenCanvas={onOpenCanvas}
                />
              ) : isMsgStreaming ? (
                <div className="flex items-center gap-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Synthesizing response...</span>
                </div>
              ) : null}

              {/* Web Grounding Sources */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="pt-2">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <Globe className="h-3.5 w-3.5" />
                    <span>Sources</span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                    {msg.sources.map((src, sIdx) => (
                      <a
                        key={`${src.uri}-${sIdx}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline max-w-xs truncate"
                      >
                        <span className="tabular-nums text-slate-400">
                          [{sIdx + 1}]
                        </span>
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Action & Metadata Row */}
              {!isMsgStreaming && (msg.text || msg.error) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/70">
                  <div className="flex items-center gap-1">
                    {msg.text && (
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    )}

                    {msg.text && (
                      <button
                        type="button"
                        onClick={() => handleReadAloud(msg)}
                        disabled={ttsLoadingId === msg.id}
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {ttsLoadingId === msg.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Synthesizing...</span>
                          </>
                        ) : playingId === msg.id ? (
                          <>
                            <Square className="h-3 w-3 fill-current" />
                            <span>Stop Audio</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>Read Aloud</span>
                          </>
                        )}
                      </button>
                    )}

                    {detectedCanvas && (
                      <button
                        type="button"
                        onClick={() => onOpenCanvas(detectedCanvas)}
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <PanelRightOpen className="h-3.5 w-3.5" />
                        <span>Open in Canvas</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRegenerate(msg.id)}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{msg.error ? "Retry" : "Regenerate"}</span>
                    </button>
                  </div>

                  {/* Quiet unboxed metadata with middle-dot separators */}
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                    {msg.mode && <span>{MODE_LABELS[msg.mode]}</span>}
                    {msg.responseDurationMs && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{(msg.responseDurationMs / 1000).toFixed(1)}s</span>
                      </>
                    )}
                    {msg.usage?.totalTokenCount && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msg.usage.totalTokenCount} tokens</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {ttsError[msg.id] && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {ttsError[msg.id]}
                </p>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
