import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { portalOrigin } from "@/lib/install-config";

export class FeedbackAgentError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly code = "feedback_agent_error",
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "FeedbackAgentError";
  }
}

export const unauthorizedError = (message = "Unauthorized") =>
  new FeedbackAgentError(message, 401, "unauthorized");
export const forbiddenError = (message = "Forbidden") =>
  new FeedbackAgentError(message, 403, "forbidden");
export const notFoundError = (message = "Not found") =>
  new FeedbackAgentError(message, 404, "not_found");
export const conflictError = (message: string) =>
  new FeedbackAgentError(message, 409, "conflict");
export const configurationError = (message: string) =>
  new FeedbackAgentError(message, 503, "not_configured");
export const validationError = (message: string, details?: unknown) =>
  new FeedbackAgentError(message, 400, "validation_error", details);

export function assertFeedbackAgentBrowserOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = portalOrigin();
  if (origin !== expected)
    throw forbiddenError(
      "Feedback Agent browser request must use the exact portal origin",
    );
}

export async function readAgentRequestBody(
  request: Request,
  maxBytes = 65_536,
) {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes)
    throw validationError("Agent request body is too large");
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw validationError("Agent request body is too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function agentJsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ success: true, data }, init);
}

export function agentJsonError(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "validation_error",
          message: "Invalid request",
          details: error.flatten(),
        },
      },
      { status: 400 },
    );
  }
  if (error instanceof FeedbackAgentError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.status },
    );
  }
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "internal_error",
        message: "Feedback Agent request failed",
      },
    },
    { status: 500 },
  );
}
