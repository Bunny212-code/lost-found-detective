import { HealthResponseSchema, type HealthResponse } from "@lost-found/shared";

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch("/health");
  const data: unknown = await response.json();
  return HealthResponseSchema.parse(data);
}
