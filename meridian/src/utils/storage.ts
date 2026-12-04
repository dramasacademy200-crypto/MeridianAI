import type { ChatThread, MemoryItem, ReasoningMode, VoiceOption } from "../types/chat";

const THREADS_KEY = "meridian_threads_v1";
const ACTIVE_THREAD_KEY = "meridian_active_thread_v1";
const INSTRUCTIONS_KEY = "meridian_custom_instructions_v1";
const MEMORIES_KEY = "meridian_memories_v1";
const THEME_KEY = "meridian_theme_v1";
const VOICE_KEY = "meridian_voice_v1";
const MODE_KEY = "meridian_mode_v1";

export function loadThreads(): ChatThread[] {
  try {
    const raw = localStorage.getItem(THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveThreads(threads: ChatThread[]): void {
  try {
    // Strip large attachment base64 previews only if quota exceeded
    localStorage.setItem(THREADS_KEY, JSON.stringify(threads));
  } catch {
    try {
      const compact = threads.map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({
          ...m,
          audioUrl: undefined,
          attachments: m.attachments?.map((a) => ({
            ...a,
            data: a.data.length > 50000 ? "" : a.data,
            previewUrl: undefined,
          })),
        })),
      }));
      localStorage.setItem(THREADS_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota overflow silently
    }
  }
}

export function loadActiveThreadId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_THREAD_KEY);
  } catch {
    return null;
  }
}

export function saveActiveThreadId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_THREAD_KEY, id);
    else localStorage.removeItem(ACTIVE_THREAD_KEY);
  } catch {
    // Ignore
  }
}

export function loadCustomInstructions(): string {
  try {
    return localStorage.getItem(INSTRUCTIONS_KEY) || "";
  } catch {
    return "";
  }
}

export function saveCustomInstructions(text: string): void {
  try {
    localStorage.setItem(INSTRUCTIONS_KEY, text);
  } catch {
    // Ignore
  }
}

export function loadMemories(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(MEMORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMemories(items: MemoryItem[]): void {
  try {
    localStorage.setItem(MEMORIES_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function loadTheme(): "light" | "dark" {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") return stored;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // Ignore
  }
  return "light";
}

export function saveTheme(theme: "light" | "dark"): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadVoice(): VoiceOption {
  try {
    const v = localStorage.getItem(VOICE_KEY) as VoiceOption | null;
    if (v && ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"].includes(v)) return v;
  } catch {
    // Ignore
  }
  return "Kore";
}

export function saveVoice(voice: VoiceOption): void {
  try {
    localStorage.setItem(VOICE_KEY, voice);
  } catch {
    // Ignore
  }
}

export function loadPreferredMode(): ReasoningMode {
  try {
    const m = localStorage.getItem(MODE_KEY) as ReasoningMode | null;
    if (m && ["instant", "balanced", "deep", "max", "research"].includes(m)) return m;
  } catch {
    // Ignore
  }
  return "balanced";
}

export function savePreferredMode(mode: ReasoningMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Ignore
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
