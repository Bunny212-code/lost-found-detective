import { z } from "zod";

export interface ImageAttachment {
  base64: string;
  mimeType: string;
}

export interface GenerateJsonRequest<TOutput> {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<TOutput, z.ZodTypeDef, unknown>;
  image?: ImageAttachment;
}

export interface LLMClient {
  generateJson<TOutput>(request: GenerateJsonRequest<TOutput>): Promise<TOutput>;
  embed(text: string): Promise<number[]>;
}
