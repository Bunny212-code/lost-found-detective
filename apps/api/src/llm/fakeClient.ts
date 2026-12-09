import type { GenerateJsonRequest, LLMClient } from "./types.js";

export type FakeJsonHandler = (request: GenerateJsonRequest<unknown>) => unknown;

export class FakeLLMClient implements LLMClient {
  private readonly handlers: FakeJsonHandler[] = [];
  private readonly defaultVectorSize: number;

  constructor(defaultVectorSize = 768) {
    this.defaultVectorSize = defaultVectorSize;
  }

  enqueueJsonResponse(response: unknown | FakeJsonHandler): void {
    if (typeof response === "function") {
      this.handlers.push(response as FakeJsonHandler);
    } else {
      this.handlers.push(() => response);
    }
  }

  async generateJson<TOutput>(request: GenerateJsonRequest<TOutput>): Promise<TOutput> {
    const handler = this.handlers.shift();
    if (!handler) {
      throw new Error("FakeLLMClient: no queued JSON response available");
    }
    const raw = handler(request as GenerateJsonRequest<unknown>);
    return request.schema.parse(raw);
  }

  async embed(text: string): Promise<number[]> {
    const vector = new Array<number>(this.defaultVectorSize).fill(0);
    for (let i = 0; i < text.length; i += 1) {
      const idx = i % this.defaultVectorSize;
      vector[idx] = (vector[idx] ?? 0) + text.charCodeAt(i) / 1000;
    }
    return vector;
  }
}
