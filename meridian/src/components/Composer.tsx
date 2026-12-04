import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  FileText,
  Globe,
  Link2,
  Loader2,
  Mic,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import type { Attachment, ReasoningMode } from "../types/chat";
import { blobToBase64, fileToAttachment, formatBytes } from "../utils/media";

interface ComposerProps {
  input: string;
  onChangeInput: (val: string) => void;
  attachments: Attachment[];
  onAddAttachments: (files: Attachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  mode: ReasoningMode;
  onChangeMode: (mode: ReasoningMode) => void;
  useSearch: boolean;
  onToggleSearch: () => void;
  useUrlContext: boolean;
  onToggleUrlContext: () => void;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
}

const MODES: Array<{ id: ReasoningMode; label: string; hint: string }> = [
  { id: "instant", label: "Instant", hint: "Ultra-fast replies" },
  { id: "balanced", label: "Balanced", hint: "Everyday intelligence" },
  { id: "deep", label: "Deep Think", hint: "Coding & STEM reasoning" },
  { id: "max", label: "Max Reason", hint: "Maximum reasoning depth" },
  { id: "research", label: "Deep Research", hint: "Multi-source web synthesis" },
];

export const Composer: React.FC<ComposerProps> = ({
  input,
  onChangeInput,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  mode,
  onChangeMode,
  useSearch,
  onToggleSearch,
  useUrlContext,
  onToggleUrlContext,
  isStreaming,
  onSend,
  onStop,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    const results: Attachment[] = [];
    for (const file of Array.from(fileList)) {
      try {
        results.push(await fileToAttachment(file));
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : "Failed to attach file."
        );
      }
    }
    if (results.length > 0) {
      onAddAttachments(results);
    }
  };

  const handleToggleMic = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      return;
    }

    setUploadError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);
        setRecordSeconds(0);
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) return;

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Transcription failed.");
          }
          if (data.text) {
            onChangeInput(
              input ? `${input.trimEnd()} ${data.text}` : data.text
            );
            textareaRef.current?.focus();
          }
        } catch (err) {
          setUploadError(
            err instanceof Error
              ? err.message
              : "Could not transcribe audio."
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setUploadError(
        "Microphone permission denied or unavailable in this browser."
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && (input.trim() || attachments.length > 0)) {
        onSend();
      }
    }
  };

  const canSend =
    !isStreaming &&
    !isTranscribing &&
    (Boolean(input.trim()) || attachments.length > 0);

  return (
    <div className="px-4 sm:px-6 pb-4 pt-2">
      <div className="mx-auto max-w-3xl">
        {/* Reasoning Mode Selector Strip */}
        <div className="mb-2 flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#131822] p-1 border border-slate-200/80 dark:border-slate-800"
            role="radiogroup"
            aria-label="Reasoning mode"
          >
            {MODES.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeMode(m.id)}
                  title={m.hint}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Input Box */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            processFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border bg-white dark:bg-[#131822] transition-colors ${
            isDragging
              ? "border-blue-500 ring-2 ring-blue-500/20"
              : "border-slate-200 dark:border-slate-800 focus-within:border-slate-400 dark:focus-within:border-slate-600"
          }`}
        >
          {/* Attachment Previews */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-slate-100 dark:border-slate-800 px-3.5 pt-3 pb-2.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="relative flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/80 px-2.5 py-1.5 text-xs"
                >
                  {att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="h-8 w-8 rounded object-cover"
                    />
                  ) : (
                    <FileText className="h-4 w-4 text-slate-500 shrink-0" />
                  )}
                  <div className="max-w-36 truncate font-medium text-slate-800 dark:text-slate-200">
                    {att.name}
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {formatBytes(att.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => onChangeInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message Meridian, paste URLs, or drop images, PDFs, audio, and code..."
            className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-48"
          />

          {/* Bottom Toolbar */}
          <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            <div className="flex items-center gap-1 overflow-x-auto">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept="image/*,.pdf,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,audio/*"
                onChange={(e) => {
                  processFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Attach images, PDFs, code, or audio"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Attach</span>
              </button>

              <button
                type="button"
                onClick={onToggleSearch}
                disabled={mode === "research"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  useSearch || mode === "research"
                    ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                title="Toggle live Google Search grounding"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Web Search</span>
              </button>

              <button
                type="button"
                onClick={onToggleUrlContext}
                disabled={mode === "research"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  useUrlContext || mode === "research"
                    ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                title="Read URLs included in your prompt"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">URL Reader</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleMic}
                disabled={isTranscribing || isStreaming}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isRecording
                    ? "bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                title={
                  isRecording
                    ? "Stop recording & transcribe"
                    : "Voice dictation"
                }
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Transcribing...</span>
                  </>
                ) : isRecording ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span className="tabular-nums">
                      0:{String(recordSeconds).padStart(2, "0")}
                    </span>
                  </>
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer"
                  aria-label="Stop generating"
                  title="Stop generating"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSend}
                  disabled={!canSend}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
                  aria-label="Send message"
                  title="Send message"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {uploadError && (
          <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
            {uploadError}
          </p>
        )}
      </div>
    </div>
  );
};
