import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ModelClient } from "./agent";

/** Cấu hình AI phía server, null khi chưa bật hoặc chưa có key. Không đặt key vào biến NEXT_PUBLIC_*. */
export function aiConfig(): { apiKey: string; model: string } | null {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (process.env.AI_FORMAT_ENABLED !== "true" || !apiKey) return null;
  return { apiKey, model: process.env.AI_MODEL?.trim() || "claude-haiku-5-5" };
}

export function createModelClient(apiKey: string): ModelClient {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 30_000 });
  return { create: (params, signal) => client.messages.create(params, { signal }) };
}
