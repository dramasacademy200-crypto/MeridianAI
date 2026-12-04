export type ReasoningMode = "instant" | "balanced" | "deep" | "max" | "research";

export type VoiceOption = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  data: string;
  size: number;
  previewUrl?: string;
}

export interface WebSource {
  title: string;
  uri: string;
}

export interface MessageUsage {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  thought?: string;
  thoughtDurationMs?: number;
  responseDurationMs?: number;
  sources?: WebSource[];
  attachments?: Attachment[];
  mode?: ReasoningMode;
  modelUsed?: string;
  createdAt: number;
  usage?: MessageUsage;
  error?: string;
  audioUrl?: string;
}

export interface CanvasArtifact {
  id: string;
  title: string;
  language: string;
  content: string;
  updatedAt: number;
}

export interface ChatThread {
  id: string;
  title: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  canvas?: CanvasArtifact | null;
}

export interface MemoryItem {
  id: string;
  text: string;
  createdAt: number;
  embedding?: number[];
}

export interface PodcastTurn {
  speaker: string;
  text: string;
  style?: string;
}

export interface PodcastResult {
  title: string;
  turns: PodcastTurn[];
  audioDataUrl: string;
}
