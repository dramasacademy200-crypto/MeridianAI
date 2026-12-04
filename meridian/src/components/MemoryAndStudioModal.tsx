import React, { useState } from "react";
import {
  BookOpen,
  Download,
  Headphones,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type { MemoryItem, PodcastResult, VoiceOption } from "../types/chat";

interface MemoryAndStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  customInstructions: string;
  onSaveInstructions: (val: string) => void;
  memories: MemoryItem[];
  onAddMemory: (text: string) => Promise<void>;
  onDeleteMemory: (id: string) => void;
  preferredVoice: VoiceOption;
  onChangeVoice: (voice: VoiceOption) => void;
  activeThreadContext: string;
}

const VOICES: Array<{ id: VoiceOption; label: string; tone: string }> = [
  { id: "Kore", label: "Kore", tone: "Warm, balanced & clear" },
  { id: "Puck", label: "Puck", tone: "Bright, expressive & upbeat" },
  { id: "Charon", label: "Charon", tone: "Calm, deep & analytical" },
  { id: "Fenrir", label: "Fenrir", tone: "Crisp, direct & authoritative" },
  { id: "Zephyr", label: "Zephyr", tone: "Airy, gentle & conversational" },
];

export const MemoryAndStudioModal: React.FC<MemoryAndStudioModalProps> = ({
  isOpen,
  onClose,
  customInstructions,
  onSaveInstructions,
  memories,
  onAddMemory,
  onDeleteMemory,
  preferredVoice,
  onChangeVoice,
  activeThreadContext,
}) => {
  const [tab, setTab] = useState<"instructions" | "memory" | "podcast">(
    "instructions"
  );
  const [draftInstructions, setDraftInstructions] =
    useState(customInstructions);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newMemory, setNewMemory] = useState("");
  const [isEmbedding, setIsEmbedding] = useState(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);

  const [podcastTopic, setPodcastTopic] = useState("");
  const [isGeneratingPodcast, setIsGeneratingPodcast] = useState(false);
  const [podcastError, setPodcastError] = useState<string | null>(null);
  const [podcastResult, setPodcastResult] = useState<PodcastResult | null>(
    null
  );

  if (!isOpen) return null;

  const handleSaveInstructions = () => {
    onSaveInstructions(draftInstructions);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleAddMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemory.trim() || isEmbedding) return;
    setIsEmbedding(true);
    setMemoryError(null);
    try {
      await onAddMemory(newMemory.trim());
      setNewMemory("");
    } catch (err) {
      setMemoryError(
        err instanceof Error ? err.message : "Could not embed memory."
      );
    } finally {
      setIsEmbedding(false);
    }
  };

  const handleGeneratePodcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGeneratingPodcast) return;
    const topicToUse =
      podcastTopic.trim() ||
      (activeThreadContext
        ? "Synthesize a crisp audio briefing of our current conversation"
        : "");
    if (!topicToUse && !activeThreadContext) {
      setPodcastError("Enter a topic or start a conversation first.");
      return;
    }

    setIsGeneratingPodcast(true);
    setPodcastError(null);
    try {
      const res = await fetch("/api/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicToUse,
          contextText: activeThreadContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create audio overview.");
      }
      setPodcastResult(data as PodcastResult);
    } catch (err) {
      setPodcastError(
        err instanceof Error ? err.message : "Failed to generate audio."
      );
    } finally {
      setIsGeneratingPodcast(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Personalization, Memory, and Audio Studio"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Workspace Intelligence & Audio Studio
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="border-b border-slate-200 dark:border-slate-800 px-6 py-2.5 bg-slate-50/60 dark:bg-[#0f141d]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab("instructions")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === "instructions"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Custom Instructions & Voice</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("memory")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === "memory"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Semantic Memory ({memories.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("podcast")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === "podcast"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Headphones className="h-3.5 w-3.5" />
              <span>Audio Overview</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === "instructions" && (
            <div className="space-y-6">
              <div>
                <label className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Custom System Instructions
                </label>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Tell Meridian your role, preferred coding stack, tone, or
                  formatting rules. Applied automatically to every conversation.
                </p>
                <textarea
                  rows={5}
                  value={draftInstructions}
                  onChange={(e) => setDraftInstructions(e.target.value)}
                  placeholder="Example: I am a full-stack TypeScript engineer. Prefer concise answers with edge-case notes, runnable examples, and zero boilerplate."
                  className="mt-3 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-emerald-600 dark:text-emerald-400">
                    {savedNotice ? "Preferences saved." : ""}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveInstructions}
                    className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer"
                  >
                    Save Instructions
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
                <label className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Read Aloud Voice
                </label>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Select the studio voice used when clicking Read Aloud on any
                  response.
                </p>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {VOICES.map((v) => {
                    const active = preferredVoice === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => onChangeVoice(v.id)}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? "border-blue-600 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30"
                            : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                      >
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {v.label}
                        </span>
                        <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {v.tone}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === "memory" && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Semantic Knowledge Vault
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Save project facts, architecture notes, or personal preferences.
                  Each note is indexed with embeddings so Meridian retrieves only
                  the memories relevant to your current question.
                </p>
              </div>

              <form onSubmit={handleAddMemorySubmit} className="flex gap-2">
                <input
                  type="text"
                  value={newMemory}
                  onChange={(e) => setNewMemory(e.target.value)}
                  placeholder="Add a persistent fact or note (e.g., Our backend uses Postgres 16 on Cloud Run)..."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newMemory.trim() || isEmbedding}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isEmbedding ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>Save Note</span>
                </button>
              </form>

              {memoryError && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {memoryError}
                </p>
              )}

              <div className="space-y-2">
                {memories.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No saved memories yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Add context above to persist facts across all threads.
                    </p>
                  </div>
                ) : (
                  memories.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-slate-800 dark:text-slate-200">
                          {m.text}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Saved {new Date(m.createdAt).toLocaleDateString()}
                          {m.embedding ? " · Indexed" : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(m.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-red-600 dark:hover:text-red-400 transition-colors shrink-0 cursor-pointer"
                        aria-label="Delete memory"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === "podcast" && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Dual-Speaker Audio Overview
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Turn the current conversation or any topic into a crisp
                  two-host studio dialogue between Alex and Sam.
                </p>
              </div>

              <form onSubmit={handleGeneratePodcast} className="space-y-3">
                <input
                  type="text"
                  value={podcastTopic}
                  onChange={(e) => setPodcastTopic(e.target.value)}
                  placeholder={
                    activeThreadContext
                      ? "Optional focus angle (leave blank to summarize this chat)..."
                      : "Enter any topic to turn into a two-host audio briefing..."
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {activeThreadContext
                      ? "Current conversation context attached"
                      : "Standalone topic mode"}
                  </span>
                  <button
                    type="submit"
                    disabled={isGeneratingPodcast}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isGeneratingPodcast ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Synthesizing Studio Audio...</span>
                      </>
                    ) : (
                      <>
                        <Headphones className="h-3.5 w-3.5" />
                        <span>Generate Audio Overview</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {podcastError && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {podcastError}
                </p>
              )}

              {podcastResult && (
                <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {podcastResult.title}
                    </h4>
                    <a
                      href={podcastResult.audioDataUrl}
                      download="meridian-audio-overview.wav"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download WAV</span>
                    </a>
                  </div>

                  <audio
                    controls
                    src={podcastResult.audioDataUrl}
                    className="w-full"
                  />

                  <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                    {podcastResult.turns.map((turn, idx) => (
                      <div key={idx} className="text-xs leading-relaxed">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {turn.speaker}:{" "}
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {turn.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
