import type { GenerateJsonRequest, LLMClient } from "./client.js";

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export function isRateLimitError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const record = err as Record<string, unknown>;
  if (record["status"] === 429 || record["statusCode"] === 429) return true;
  if (typeof record["message"] === "string" && record["message"].includes("429")) {
    return true;
  }
  return false;
}

/**
 * Retries an async operation with exponential backoff when a 429 rate-limit error occurs.
 */
export async function withRetryBackoff<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const maxDelayMs = options.maxDelayMs ?? 8000;
  const sleep = options.sleep ?? defaultSleep;

  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (!isRateLimitError(error) || attempt >= maxRetries) {
        throw error;
      }
      const delay = Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
      attempt += 1;
      await sleep(delay);
    }
  }
}

/**
 * Calls LLMClient.generateJson and retries once with corrective feedback on validation failure.
 */
export async function generateJsonWithFeedbackRetry<TOutput>(
  llm: LLMClient,
  request: GenerateJsonRequest<TOutput>,
  feedback = "Your previous output failed JSON/schema validation. Return strictly valid JSON matching the required schema."
): Promise<TOutput> {
  try {
    return await llm.generateJson<TOutput>(request);
  } catch {
    return await llm.generateJson<TOutput>({
      ...request,
      userPrompt: `${request.userPrompt}\n\n${feedback}`,
    });
  }
}
