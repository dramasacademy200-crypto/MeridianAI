import React, { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { CanvasArtifact } from "../types/chat";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface CanvasPaneProps {
  artifact: CanvasArtifact;
  onChange: (updated: CanvasArtifact) => void;
  onRefineWithAI: (instruction: string) => void;
  onClose: () => void;
  isGenerating: boolean;
}

export const CanvasPane: React.FC<CanvasPaneProps> = ({
  artifact,
  onChange,
  onRefineWithAI,
  onClose,
  isGenerating,
}) => {
  const isPreviewable = useMemo(() => {
    const lang = artifact.language.toLowerCase();
    const trimmed = artifact.content.trim().toLowerCase();
    return (
      lang === "html" ||
      lang === "svg" ||
      lang === "markdown" ||
      lang === "md" ||
      trimmed.startsWith("<!doctype") ||
      trimmed.startsWith("<html") ||
      trimmed.startsWith("<svg")
    );
  }, [artifact.language, artifact.content]);

  const [viewMode, setViewMode] = useState<"preview" | "code">(
    isPreviewable ? "preview" : "code"
  );
  const [copied, setCopied] = useState(false);
  const [refinePrompt, setRefinePrompt] = useState("");

  const previewSrcDoc = useMemo(() => {
    const lang = artifact.language.toLowerCase();
    const content = artifact.content.trim();
    if (lang === "svg" || content.toLowerCase().startsWith("<svg")) {
      return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body {
        margin: 0;
        padding: 24px;
        min-height: 100vh;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #f8fafc;
        font-family: system-ui, sans-serif;
      }
      svg {
        max-width: 100%;
        max-height: 85vh;
        height: auto;
      }
    </style>
  </head>
  <body>${artifact.content}</body>
</html>`;
    }
    return artifact.content;
  }, [artifact.language, artifact.content]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownload = () => {
    const extMap: Record<string, string> = {
      html: "html",
      svg: "svg",
      markdown: "md",
      md: "md",
      typescript: "ts",
      ts: "ts",
      tsx: "tsx",
      javascript: "js",
      js: "js",
      jsx: "jsx",
      python: "py",
      py: "py",
      css: "css",
      json: "json",
      sql: "sql",
    };
    const ext = extMap[artifact.language.toLowerCase()] || "txt";
    const safeName =
      artifact.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "canvas-artifact";
    const blob = new Blob([artifact.content], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitRefine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refinePrompt.trim() || isGenerating) return;
    onRefineWithAI(refinePrompt.trim());
    setRefinePrompt("");
  };

  const quickActions = useMemo(() => {
    const lang = artifact.language.toLowerCase();
    if (lang === "markdown" || lang === "md" || lang === "text") {
      return [
        "Tighten prose & clarity",
        "Expand with concrete examples",
        "Format as executive brief",
      ];
    }
    if (lang === "svg") {
      return [
        "Add finer geometric detail",
        "Improve color harmony",
        "Add clean labels",
      ];
    }
    return [
      "Polish design & spacing",
      "Add error handling",
      "Make mobile responsive",
    ];
  }, [artifact.language]);

  const isMarkdownDoc =
    artifact.language.toLowerCase() === "markdown" ||
    artifact.language.toLowerCase() === "md";

  return (
    <aside className="flex h-full flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f141d]">
      {/* Canvas Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="min-w-0 flex-1">
          <input
            type="text"
            value={artifact.title}
            onChange={(e) =>
              onChange({
                ...artifact,
                title: e.target.value,
                updatedAt: Date.now(),
              })
            }
            aria-label="Canvas title"
            className="w-full truncate bg-transparent font-display text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
          />
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono lowercase">{artifact.language}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {artifact.content.split("\n").length} lines
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPreviewable && (
            <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === "preview"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("code")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === "code"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Code</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Copy content"
            aria-label="Copy content"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Download file"
            aria-label="Download file"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close Canvas"
            aria-label="Close Canvas"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="flex-1 overflow-hidden">
        {viewMode === "preview" && isPreviewable ? (
          isMarkdownDoc ? (
            <div className="h-full overflow-y-auto p-6 bg-white dark:bg-[#0f141d]">
              <MarkdownRenderer content={artifact.content} />
            </div>
          ) : (
            <iframe
              title={artifact.title}
              sandbox="allow-scripts"
              srcDoc={previewSrcDoc}
              className="h-full w-full border-0 bg-white"
            />
          )
        ) : (
          <textarea
            value={artifact.content}
            onChange={(e) =>
              onChange({
                ...artifact,
                content: e.target.value,
                updatedAt: Date.now(),
              })
            }
            spellCheck={false}
            aria-label="Canvas source editor"
            className="h-full w-full resize-none border-0 bg-slate-950 p-5 font-mono text-[13px] leading-relaxed text-slate-100 focus:outline-none"
          />
        )}
      </div>

      {/* Quick AI Iterate Footer */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131822] p-3">
        <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1">
          {quickActions.map((action) => (
            <button
              key={action}
              type="button"
              disabled={isGenerating}
              onClick={() => onRefineWithAI(action)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-blue-600 dark:text-blue-400" />
              <span>{action}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmitRefine} className="flex items-center gap-2">
          <input
            type="text"
            value={refinePrompt}
            onChange={(e) => setRefinePrompt(e.target.value)}
            placeholder="Ask Meridian to edit or extend this canvas..."
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!refinePrompt.trim() || isGenerating}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Apply</span>
          </button>
        </form>
      </div>
    </aside>
  );
};
