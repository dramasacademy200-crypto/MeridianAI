import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === "MY_GEMINI_API_KEY") {
    return undefined;
  }
  return key;
}

function createClients() {
  const apiKey = getApiKey();
  const ai = new GoogleGenAI({
    apiKey: apiKey || "",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  const ttsAi = new GoogleGenAI({
    apiKey: apiKey || "",
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return { ai, ttsAi, hasKey: Boolean(apiKey) };
}

function extractErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      try {
        const inner = JSON.parse(parsed.error.message);
        if (inner?.error?.message) return String(inner.error.message);
      } catch {
        return String(parsed.error.message);
      }
    }
  } catch {
    // Check if raw contains embedded JSON
    const match = raw.match(/"message"\s*:\s*"([^"]+)"/);
    if (match?.[1]) return match[1].replace(/\\n/g, " ");
  }
  return raw;
}

function isTransientError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    raw.includes("503") ||
    raw.includes("unavailable") ||
    raw.includes("high demand") ||
    raw.includes("overloaded") ||
    raw.includes("502") ||
    raw.includes("504") ||
    raw.includes("econnreset") ||
    raw.includes("etimedout")
  );
}

async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 650
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientError(err)) {
        const jitter = Math.floor(Math.random() * 250);
        const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const cleanMsg = extractErrorMessage(err);
  console.error("[Gemini API Error]", raw);

  if (raw.includes("API_KEY_INVALID") || raw.includes("API key not valid")) {
    return {
      status: 400,
      message:
        "The configured Gemini API key is invalid. Please check your key in the Settings > Secrets panel.",
    };
  }
  if (raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message:
        "Permission denied for the Gemini API key. Please verify your key in the Settings > Secrets panel.",
    };
  }
  if (isTransientError(err)) {
    return {
      status: 503,
      message: `Temporary high demand (${cleanMsg || "503 Unavailable"}). Please click Retry in a few seconds.`,
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Rate limit or quota reached for the current API key. Wait a moment and retry, or upgrade your key in Settings > Secrets.",
    };
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return {
      status: 404,
      message: `Requested model endpoint was not found (${cleanMsg}).`,
    };
  }
  return {
    status: 500,
    message: cleanMsg || "Unexpected error communicating with Gemini API.",
  };
}

interface IncomingAttachment {
  mimeType: string;
  data: string;
  name?: string;
}

interface IncomingMessage {
  role: "user" | "model";
  text: string;
  attachments?: IncomingAttachment[];
}

interface CanvasContext {
  title: string;
  language: string;
  content: string;
}

type ReasoningMode = "instant" | "balanced" | "deep" | "max" | "research";

const BASE_SYSTEM_PROMPT = `You are Meridian, a next-generation reasoning, research, coding, and multimodal AI workspace.

Core capabilities and formatting standards:
1. Deliver clear, rigorous, deeply helpful answers structured with clean Markdown headings, bullet lists, tables, and fenced code blocks with explicit language tags (\`\`\`tsx, \`\`\`html, \`\`\`python, \`\`\`svg, etc.).
2. When the user asks to build a web app, interactive tool, visualization, SVG illustration/diagram, or long-form document, provide a complete, self-contained, production-grade artifact inside a single fenced code block (e.g. \`\`\`html for interactive UIs/charts/games, \`\`\`svg for clean vector illustrations/diagrams, or \`\`\`markdown for polished articles) so the user can immediately preview and edit it in the Canvas pane.
3. For math, science, engineering, and debugging, verify every step carefully before concluding.
4. When live web search or URL context is active, synthesize across sources, verify facts, and cite concrete details accurately.`;

const app = express();
app.use(express.json({ limit: "30mb" }));

app.post("/api/chat", async (req: Request, res: Response) => {
  const { ai, hasKey } = createClients();
  if (!hasKey) {
    res.status(400).json({
      error:
        "Gemini API key is not configured. Please add GEMINI_API_KEY in the Settings > Secrets panel.",
    });
    return;
  }

  const {
    messages = [],
    mode = "balanced",
    useSearch = false,
    useUrlContext = false,
    customInstructions = "",
    memoryContext = "",
    canvasContext = null,
  } = req.body as {
    messages: IncomingMessage[];
    mode?: ReasoningMode;
    useSearch?: boolean;
    useUrlContext?: boolean;
    customInstructions?: string;
    memoryContext?: string;
    canvasContext?: CanvasContext | null;
  };

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: "At least one message is required." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const isInstant = mode === "instant";
    const model = isInstant ? "gemini-3.1-flash-lite" : "gemini-4-hydrogen";

    let thinkingConfig: {
      thinkingLevel: ThinkingLevel;
      includeThoughts?: boolean;
    };

    switch (mode) {
      case "instant":
        thinkingConfig = {
          thinkingLevel: ThinkingLevel.MINIMAL,
          includeThoughts: false,
        };
        break;
      case "deep":
        thinkingConfig = {
          thinkingLevel: ThinkingLevel.HIGH,
          includeThoughts: true,
        };
        break;
      case "max":
      case "research":
        thinkingConfig = {
          thinkingLevel: ThinkingLevel.XHIGH,
          includeThoughts: true,
        };
        break;
      case "balanced":
      default:
        thinkingConfig = {
          thinkingLevel: ThinkingLevel.MEDIUM,
          includeThoughts: true,
        };
        break;
    }

    const lastUserText = messages[messages.length - 1]?.text || "";
    const hasUrlInPrompt = /https?:\/\/[^\s]+/i.test(lastUserText);

    const tools: Array<Record<string, unknown>> = [];
    if (useSearch || mode === "research") {
      tools.push({ googleSearch: {} });
    }
    if (useUrlContext || mode === "research" || hasUrlInPrompt) {
      tools.push({ urlContext: {} });
    }

    const systemParts = [BASE_SYSTEM_PROMPT];
    if (mode === "research") {
      systemParts.push(
        "DEEP RESEARCH MODE ACTIVE: Perform comprehensive multi-source synthesis. Organize your report with an Executive Summary, Key Findings, Comparative Analysis / Evidence Table, Nuances & Limitations, and Actionable Takeaways."
      );
    }
    if (customInstructions.trim()) {
      systemParts.push(
        `User Custom Instructions:\n${customInstructions.trim()}`
      );
    }
    if (memoryContext.trim()) {
      systemParts.push(
        `Relevant Saved Knowledge & Memory:\n${memoryContext.trim()}`
      );
    }
    if (canvasContext && canvasContext.content.trim()) {
      systemParts.push(
        `Active Canvas Document ("${canvasContext.title}", language: ${canvasContext.language}):\n\`\`\`${canvasContext.language}\n${canvasContext.content.slice(0, 14000)}\n\`\`\`\nIf the user asks to modify, fix, or extend the Canvas, output the complete updated code/document in a single fenced block.`
      );
    }

    const contents = messages.map((msg) => {
      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];
      if (msg.attachments && msg.attachments.length > 0) {
        for (const att of msg.attachments) {
          if (att.data && att.mimeType) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.data,
              },
            });
          }
        }
      }
      if (msg.text) {
        parts.push({ text: msg.text });
      }
      if (parts.length === 0) {
        parts.push({ text: " " });
      }
      return {
        role: msg.role,
        parts,
      };
    });

    const config: Record<string, unknown> = {
      systemInstruction: systemParts.join("\n\n"),
      thinkingConfig,
    };
    if (tools.length > 0) {
      config.tools = tools;
    }

    let activeModel = model;
    let emittedAnyOutput = false;
    const seenUris = new Set<string>();
    const collectedSources: Array<{ title: string; uri: string }> = [];
    let lastUsage: Record<string, unknown> | undefined;

    const runStream = async (
      targetModel: string,
      targetConfig: Record<string, unknown>
    ) => {
      const responseStream = await ai.models.generateContentStream({
        model: targetModel,
        contents,
        config: targetConfig,
      });

      for await (const chunk of responseStream) {
        const candidate = chunk.candidates?.[0];
        const parts = candidate?.content?.parts ?? [];

        for (const part of parts) {
          const p = part as { text?: string; thought?: boolean };
          if (typeof p.text === "string" && p.text.length > 0) {
            emittedAnyOutput = true;
            if (p.thought) {
              sendEvent({ type: "thought", text: p.text });
            } else {
              sendEvent({ type: "text", text: p.text });
            }
          }
        }

        const groundingChunks = candidate?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const gc of groundingChunks) {
            const web = (gc as { web?: { uri?: string; title?: string } }).web;
            if (web?.uri && !seenUris.has(web.uri)) {
              seenUris.add(web.uri);
              collectedSources.push({
                title: web.title || web.uri,
                uri: web.uri,
              });
            }
          }
        }

        if (chunk.usageMetadata) {
          lastUsage = chunk.usageMetadata as unknown as Record<string, unknown>;
        }
      }
    };

    try {
      await runStream(activeModel, config);
    } catch (primaryErr) {
      console.error(
        `[Chat primary ${activeModel} failed]`,
        extractErrorMessage(primaryErr)
      );
      if (!emittedAnyOutput && isTransientError(primaryErr)) {
        await new Promise((resolve) => setTimeout(resolve, 1100));
        const nextModel =
          activeModel === "gemini-4-hydrogen"
            ? "gemini-3.1-flash-lite"
            : "gemini-4-hydrogen";
        activeModel = nextModel;
        const fallbackConfig: Record<string, unknown> = {
          systemInstruction: config.systemInstruction,
          thinkingConfig:
            nextModel === "gemini-4-hydrogen"
              ? { thinkingLevel: ThinkingLevel.LOW, includeThoughts: false }
              : { thinkingLevel: ThinkingLevel.MINIMAL },
        };
        if (config.tools) {
          fallbackConfig.tools = config.tools;
        }
        await runStream(activeModel, fallbackConfig);
      } else {
        throw primaryErr;
      }
    }

    if (collectedSources.length > 0) {
      sendEvent({ type: "sources", sources: collectedSources });
    }
    if (lastUsage) {
      sendEvent({ type: "usage", usage: lastUsage });
    }
    sendEvent({ type: "done", model: activeModel });
    res.end();
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendEvent({ type: "error", error: formatted.message });
    res.end();
  }
});

app.post("/api/transcribe", async (req: Request, res: Response) => {
  const { ai, hasKey } = createClients();
  if (!hasKey) {
    res.status(400).json({
      error:
        "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  try {
    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };
    if (!audioBase64) {
      res.status(400).json({ error: "No audio payload provided." });
      return;
    }

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "audio/webm",
                data: audioBase64,
              },
            },
            {
              text: "Transcribe this spoken audio accurately into clean text. Return only the transcription without extra commentary.",
            },
          ],
        },
      })
    );

    res.json({ text: (response.text ?? "").trim() });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/tts", async (req: Request, res: Response) => {
  const { ttsAi, hasKey } = createClients();
  if (!hasKey) {
    res.status(400).json({
      error:
        "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  try {
    const {
      text,
      voiceName = "Kore",
      style = "Clear, articulate, natural conversational delivery",
    } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: "Text is required for speech synthesis." });
      return;
    }

    // Trim markdown formatting slightly and cap length for fast, clean read-aloud
    const cleanText = text
      .replace(/```[\s\S]*?```/g, " [code block omitted] ")
      .replace(/[#*_`>]/g, "")
      .trim()
      .slice(0, 3500);

    const response = await withRetry(() =>
      ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      })
    );

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(500).json({ error: "No audio generated by TTS model." });
      return;
    }

    res.json({
      audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/podcast", async (req: Request, res: Response) => {
  const { ai, ttsAi, hasKey } = createClients();
  if (!hasKey) {
    res.status(400).json({
      error:
        "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  try {
    const { topic, contextText = "" } = req.body as {
      topic?: string;
      contextText?: string;
    };

    if (!topic?.trim() && !contextText.trim()) {
      res
        .status(400)
        .json({ error: "Provide a topic or conversation text for the audio briefing." });
      return;
    }

    const scriptPrompt = `Write a concise, engaging 2-host audio briefing dialogue between Alex and Sam (4 to 6 short turns total, around 130 words total).
Topic: ${topic || "Summary of our discussion"}
Source Context: ${contextText.slice(0, 6000)}

Keep each line natural and conversational. You may occasionally include subtle natural cues like <breath> or |yeah| sparingly.`;

    const scriptConfig = {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          turns: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                speaker: { type: Type.STRING },
                text: { type: Type.STRING },
                style: { type: Type.STRING },
              },
              required: ["speaker", "text"],
            },
          },
        },
        required: ["title", "turns"],
      },
    };

    let scriptRes;
    try {
      scriptRes = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: scriptPrompt,
          config: scriptConfig,
        })
      );
    } catch (scriptErr) {
      if (isTransientError(scriptErr)) {
        scriptRes = await withRetry(() =>
          ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: scriptPrompt,
            config: scriptConfig,
          })
        );
      } else {
        throw scriptErr;
      }
    }

    const parsed = JSON.parse((scriptRes.text ?? "{}").trim()) as {
      title?: string;
      turns?: Array<{ speaker: string; text: string; style?: string }>;
    };

    const turns = (parsed.turns ?? []).slice(0, 8);
    if (turns.length === 0) {
      res.status(500).json({ error: "Could not generate dialogue script." });
      return;
    }

    const parts = turns.map((t) => {
      const normalizedSpeaker = t.speaker.toLowerCase().includes("sam")
        ? "Sam"
        : "Alex";
      return {
        text: `${normalizedSpeaker}: ${t.text}`,
        speechMetadata: {
          speaker: normalizedSpeaker,
          style:
            t.style ||
            (normalizedSpeaker === "Alex"
              ? "Enthusiastic, insightful podcast host"
              : "Thoughtful, articulate co-host"),
        },
      };
    });

    const audioRes = await withRetry(() =>
      ttsAi.models.generateContent({
        model: "gemini-3.8-flash-tts",
        contents: [{ role: "user", parts }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: "Alex",
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: "Puck" },
                  },
                },
                {
                  speaker: "Sam",
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: "Kore" },
                  },
                },
              ],
            },
          },
        },
      })
    );

    const base64Audio =
      audioRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(500).json({ error: "No audio returned by podcast synthesizer." });
      return;
    }

    res.json({
      title: parsed.title || "Audio Briefing",
      turns,
      audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/embed", async (req: Request, res: Response) => {
  const { ai, hasKey } = createClients();
  if (!hasKey) {
    res.status(400).json({
      error:
        "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  try {
    const { texts } = req.body as { texts?: string[] };
    if (!Array.isArray(texts) || texts.length === 0) {
      res.status(400).json({ error: "Provide an array of texts to embed." });
      return;
    }

    const result = await withRetry(() =>
      ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: texts,
      })
    );

    const embeddings = (result.embeddings ?? []).map((e) => e.values ?? []);
    res.json({ embeddings });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Meridian server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
