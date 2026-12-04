import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, PanelRightOpen } from "lucide-react";
import { createId, inferArtifactTitle } from "../utils/media";
import type { CanvasArtifact } from "../types/chat";

interface MarkdownRendererProps {
  content: string;
  onOpenCanvas?: (artifact: CanvasArtifact) => void;
}

function CodeBlock({
  language,
  code,
  onOpenCanvas,
}: {
  language: string;
  code: string;
  onOpenCanvas?: (artifact: CanvasArtifact) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleOpen = () => {
    if (!onOpenCanvas) return;
    onOpenCanvas({
      id: createId("canvas"),
      title: inferArtifactTitle(language, code),
      language: language || "text",
      content: code,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-300">
        <span className="font-mono font-medium lowercase tracking-tight text-slate-300 whitespace-nowrap shrink-0">
          {language || "code"}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenCanvas && (
            <button
              type="button"
              onClick={handleOpen}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Open in Canvas Studio"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>Open in Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed font-mono text-slate-100 m-0">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  onOpenCanvas,
}) => {
  return (
    <div className="prose-meridian">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const raw = String(children ?? "");
            const match = /language-([a-zA-Z0-9_-]+)/.exec(className || "");
            const isBlock = Boolean(match) || raw.includes("\n");

            if (isBlock) {
              const lang = match?.[1] || "text";
              return (
                <CodeBlock
                  language={lang}
                  code={raw.replace(/\n$/, "")}
                  onOpenCanvas={onOpenCanvas}
                />
              );
            }

            return (
              <code
                className="rounded-md bg-slate-100 dark:bg-slate-800/80 px-1.5 py-0.5 text-[0.875em] font-mono text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700/70"
                {...props}
              >
                {children}
              </code>
            );
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-2 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
