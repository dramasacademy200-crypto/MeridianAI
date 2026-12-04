import type { Attachment, CanvasArtifact } from "../types/chat";

export function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export async function fileToAttachment(file: File): Promise<Attachment> {
  const maxBytes = 15 * 1024 * 1024; // 15MB cap
  if (file.size > maxBytes) {
    throw new Error(`"${file.name}" exceeds the 15 MB upload limit.`);
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`));
    reader.readAsDataURL(file);
  });

  const commaIdx = dataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const mimeType = inferMimeType(file);
  const isImage = mimeType.startsWith("image/");

  return {
    id: createId("att"),
    name: file.name,
    mimeType,
    data: base64,
    size: file.size,
    previewUrl: isImage ? dataUrl : undefined,
  };
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    txt: "text/plain",
    md: "text/markdown",
    csv: "text/csv",
    json: "application/json",
    js: "text/javascript",
    ts: "text/plain",
    tsx: "text/plain",
    jsx: "text/plain",
    py: "text/plain",
    html: "text/html",
    css: "text/css",
    pdf: "application/pdf",
    mp3: "audio/mp3",
    wav: "audio/wav",
    webm: "audio/webm",
    m4a: "audio/mp4",
    ogg: "audio/ogg",
  };
  return map[ext] || "application/octet-stream";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function extractPrimaryCanvasArtifact(markdownText: string): CanvasArtifact | null {
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let bestMatch: { lang: string; code: string } | null = null;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(markdownText)) !== null) {
    const lang = (match[1] || "text").toLowerCase().trim();
    const code = match[2].trim();
    if (!code) continue;

    // Prefer substantial html/svg/web/python blocks for automatic canvas detection
    if (
      !bestMatch ||
      code.length > bestMatch.code.length ||
      (["html", "svg"].includes(lang) && !["html", "svg"].includes(bestMatch.lang))
    ) {
      bestMatch = { lang, code };
    }
  }

  if (!bestMatch || bestMatch.code.length < 180) {
    return null;
  }

  const title = inferArtifactTitle(bestMatch.lang, bestMatch.code);
  return {
    id: createId("canvas"),
    title,
    language: bestMatch.lang,
    content: bestMatch.code,
    updatedAt: Date.now(),
  };
}

export function inferArtifactTitle(lang: string, code: string): string {
  if (lang === "html") {
    const titleMatch = code.match(/<title>([^<]+)<\/title>/i);
    if (titleMatch?.[1]) return titleMatch[1].trim().slice(0, 48);
    return "Interactive HTML Preview";
  }
  if (lang === "svg") return "Vector SVG Illustration";
  if (lang === "markdown" || lang === "md") {
    const h1 = code.match(/^#\s+(.+)$/m);
    if (h1?.[1]) return h1[1].trim().slice(0, 48);
    return "Markdown Document";
  }
  const labels: Record<string, string> = {
    tsx: "React TypeScript Component",
    jsx: "React Component",
    ts: "TypeScript Module",
    typescript: "TypeScript Module",
    js: "JavaScript Module",
    javascript: "JavaScript Module",
    python: "Python Script",
    py: "Python Script",
    css: "Stylesheet",
    json: "JSON Data",
    sql: "SQL Query",
  };
  return labels[lang] || `${lang.toUpperCase()} Snippet`;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to encode audio blob."));
    reader.readAsDataURL(blob);
  });
}
