import type { EngineContentPart, EngineEvent, EngineStreamOptions } from "@agent-native/core/agent/engine";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { jsonSchema, streamText, tool, type ModelMessage, type UserContent, type AssistantContent } from "ai";
import { completion, FLASH } from "../../../src/lib/ai/flash.js";

// Core's generic engine does not expose provider routing. Use its public
// engine contract for the managed model and keep tool execution in Core.
function messagesFor(options: EngineStreamOptions) {
  const messages: ModelMessage[] = [];
  for (const message of options.messages) {
    const user: Exclude<UserContent, string> = [];
    const assistant: Exclude<AssistantContent, string> = [];
    for (const part of message.content) {
      switch (part.type) {
        case "text":
          if (message.role === "assistant") assistant.push(part);
          else user.push(part);
          break;
        case "image": user.push({ type: "image", image: part.data, mediaType: part.mediaType }); break;
        case "file": user.push(part); break;
        case "tool-call":
          assistant.push({ type: "tool-call", toolCallId: part.id, toolName: part.name, input: part.input });
          break;
        case "tool-result":
          messages.push({ role: "tool", content: [{ type: "tool-result", toolCallId: part.toolCallId,
            toolName: part.toolName, output: { type: part.isError ? "error-text" : "text", value: part.content } }] });
          for (const image of part.images ?? []) {
            if (image.data) user.push({ type: "image", image: image.data, mediaType: image.mediaType });
            else if (image.url?.startsWith("https://")) user.push({ type: "image", image: new URL(image.url) });
          }
          break;
      }
    }
    if (assistant.length) messages.push({ role: "assistant", content: assistant });
    if (user.length) messages.push({ role: "user", content: user });
  }
  return messages;
}

export async function* streamFlash(key: string, options: EngineStreamOptions): AsyncGenerator<EngineEvent> {
  const signal = AbortSignal.any([options.abortSignal, AbortSignal.timeout(90_000)]);
  const provider = createOpenRouter({
    apiKey: key,
    fetch: async (_url, init) => {
      if (typeof init?.body !== "string") throw new Error("Expected a JSON request");
      const request = { ...JSON.parse(init.body), model: FLASH };
      return (await completion(key, request, init.signal ? AbortSignal.any([signal, init.signal]) : signal)).response;
    },
  });
  const tools = Object.fromEntries(options.tools.map(t => [t.name,
    tool({ description: t.description, inputSchema: jsonSchema(t.inputSchema as Parameters<typeof jsonSchema>[0]) })]));
  const result = streamText({
    model: provider.chat(FLASH), system: options.systemPrompt, messages: messagesFor(options),
    tools, maxOutputTokens: options.maxOutputTokens, temperature: options.temperature,
    abortSignal: signal, maxRetries: 0, onError: () => {},
  });
  const parts: EngineContentPart[] = [];
  for await (const event of result.fullStream) {
    if (event.type === "text-delta") {
      const last = parts[parts.length - 1];
      if (last?.type === "text") last.text += event.text;
      else parts.push({ type: "text", text: event.text });
      yield { type: "text-delta", text: event.text };
    } else if (event.type === "tool-call") {
      if (event.invalid || !options.tools.some(t => t.name === event.toolName)) throw new Error("Invalid tool call");
      const call = { type: "tool-call" as const, id: event.toolCallId, name: event.toolName, input: event.input };
      parts.push(call);
      yield call;
    } else if (event.type === "error" || event.type === "abort") {
      throw new Error("Provider interrupted");
    } else if (event.type === "finish") {
      if (!parts.length || !["stop", "tool-calls", "length"].includes(event.finishReason)) throw new Error("Incomplete answer");
      yield { type: "usage", inputTokens: event.totalUsage.inputTokens ?? 0,
        outputTokens: event.totalUsage.outputTokens ?? 0, cacheReadTokens: event.totalUsage.cachedInputTokens };
      yield { type: "assistant-content", parts };
      yield { type: "stop", reason: event.finishReason === "length" ? "max_tokens" :
        parts.some(p => p.type === "tool-call") ? "tool_use" : "end_turn" };
      return;
    }
  }
  throw new Error("Provider returned no final response");
}
