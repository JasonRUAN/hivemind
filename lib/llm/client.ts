import { llmConfig } from "@/lib/config";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class LlmNotConfiguredError extends Error {
  constructor() {
    super("LLM 未配置：请在 .env.local 中设置 LLM_API_KEY。");
    this.name = "LlmNotConfiguredError";
  }
}

interface StreamOptions {
  messages: ChatMessage[];
  temperature?: number;
  signal?: AbortSignal;
}

/**
 * Streams a chat completion from any OpenAI-compatible endpoint
 * (DeepSeek, OpenAI, Moonshot, ...), yielding text deltas as they arrive.
 */
export async function* streamChat(
  opts: StreamOptions,
): AsyncGenerator<string, void, unknown> {
  if (!llmConfig.apiKey) throw new LlmNotConfiguredError();

  const res = await fetch(`${llmConfig.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${llmConfig.apiKey}`,
    },
    body: JSON.stringify({
      model: llmConfig.model,
      messages: opts.messages,
      temperature: opts.temperature ?? 0.7,
      stream: true,
    }),
    signal: opts.signal,
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(`LLM 请求失败 (${res.status}) ${detail.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const json = JSON.parse(payload);
        const delta: string | undefined = json.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        // ignore keep-alive / partial fragments
      }
    }
  }
}

/** Collects a full (non-streamed) completion and returns the text. */
export async function completeChat(opts: StreamOptions): Promise<string> {
  let out = "";
  for await (const delta of streamChat(opts)) out += delta;
  return out;
}

/** Extracts the first JSON object from an LLM response (handles code fences). */
export function parseJsonFromText<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
