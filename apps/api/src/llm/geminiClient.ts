import { GoogleGenAI } from "@google/genai";
import { withRetryBackoff } from "./retry.js";
import type { GenerateJsonRequest, LLMClient } from "./types.js";

export interface GeminiClientConfig {
  apiKey: string;
  model: string;
  embedModel: string;
}

export class GeminiLLMClient implements LLMClient {
  private readonly ai: GoogleGenAI;
  private readonly model: string;
  private readonly embedModel: string;

  constructor(config: GeminiClientConfig) {
    if (!config.apiKey) {
      throw new Error("GEMINI_API_KEY is required for GeminiLLMClient");
    }
    this.ai = new GoogleGenAI({ apiKey: config.apiKey });
    this.model = config.model;
    this.embedModel = config.embedModel;
  }

  async generateJson<TOutput>(request: GenerateJsonRequest<TOutput>): Promise<TOutput> {
    const attemptGeneration = async (extraInstruction?: string): Promise<TOutput> => {
      const promptText = extraInstruction
        ? `${request.userPrompt}\n\n${extraInstruction}`
        : request.userPrompt;

      const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [
        promptText,
      ];

      if (request.image) {
        contents.push({
          inlineData: {
            data: request.image.base64,
            mimeType: request.image.mimeType,
          },
        });
      }

      const response = await withRetryBackoff(() =>
        this.ai.models.generateContent({
          model: this.model,
          contents,
          config: {
            systemInstruction: request.systemPrompt,
            responseMimeType: "application/json",
          },
        })
      );

      const rawText = response.text ?? "";
      const parsedJson: unknown = JSON.parse(rawText);
      return request.schema.parse(parsedJson);
    };

    try {
      return await attemptGeneration();
    } catch {
      // Retry once on invalid JSON or Zod validation failure per AGENTS.md
      return await attemptGeneration(
        "Your previous response failed JSON/schema validation. Return strictly valid JSON matching the required schema."
      );
    }
  }

  async embed(text: string): Promise<number[]> {
    const response = await withRetryBackoff(() =>
      this.ai.models.embedContent({
        model: this.embedModel,
        contents: text,
      })
    );

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error("Gemini embedContent returned an empty embedding vector");
    }
    return values;
  }
}
