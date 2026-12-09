import {
  AuthResponseSchema,
  HealthResponseSchema,
  type AuthResponse,
  type HealthResponse,
  type PrivateItem,
  type PublicRegisterRole,
} from "@lost-found/shared";

const AUTH_STORAGE_KEY = "lf_auth";

export function loadStoredAuth(): AuthResponse | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    return AuthResponseSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveStoredAuth(auth: AuthResponse | null): void {
  if (!auth) {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

async function apiRequest<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch("/health");
  const data: unknown = await response.json();
  return HealthResponseSchema.parse(data);
}

export async function loginApi(email: string, password: string): Promise<AuthResponse> {
  const data = await apiRequest<unknown>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return AuthResponseSchema.parse(data);
}

export async function registerApi(input: {
  email: string;
  password: string;
  name: string;
  role: PublicRegisterRole;
}): Promise<AuthResponse> {
  const data = await apiRequest<unknown>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return AuthResponseSchema.parse(data);
}

export async function submitItemApi(
  type: "lost" | "found",
  formData: FormData,
  token: string
): Promise<PrivateItem> {
  return apiRequest<PrivateItem>(`/api/items/${type}`, { method: "POST", body: formData }, token);
}

export async function fetchMyItemsApi(token: string): Promise<{ items: PrivateItem[] }> {
  return apiRequest<{ items: PrivateItem[] }>("/api/items/mine", {}, token);
}

export interface MatchSummary {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostTitle: string;
  foundTitle: string;
  score: number;
  reasoning: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  locked: boolean;
  passed: boolean;
  createdAt: string;
}

export async function fetchMatchesApi(token: string): Promise<{ matches: MatchSummary[] }> {
  return apiRequest<{ matches: MatchSummary[] }>("/api/matches", {}, token);
}

export interface VerificationChallengeResponse {
  verificationId: string;
  matchId: string;
  attempts: number;
  maxAttempts: number;
  locked: boolean;
  passed: boolean;
  questions: Array<{ id: string; question: string }>;
}

export async function fetchQuestionsApi(
  matchId: string,
  token: string
): Promise<VerificationChallengeResponse> {
  return apiRequest<VerificationChallengeResponse>(`/api/matches/${matchId}/questions`, {}, token);
}

export interface VerifyResultResponse {
  verificationId: string;
  matchId: string;
  passed: boolean;
  locked: boolean;
  attempts: number;
  remainingAttempts: number;
  score: number;
  reasoning: string;
  riskFlag: boolean;
}

export async function submitVerificationApi(
  matchId: string,
  answers: Array<{ id: string; answer: string }>,
  token: string
): Promise<VerifyResultResponse> {
  return apiRequest<VerifyResultResponse>(
    `/api/matches/${matchId}/verify`,
    { method: "POST", body: JSON.stringify({ answers }) },
    token
  );
}

export async function markReturnedApi(matchId: string, token: string): Promise<void> {
  await apiRequest(`/api/matches/${matchId}/mark-returned`, { method: "POST" }, token);
}

export interface NotificationItem {
  id: string;
  matchId: string | null;
  subject: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export async function fetchNotificationsApi(
  token: string
): Promise<{ notifications: NotificationItem[] }> {
  return apiRequest<{ notifications: NotificationItem[] }>("/api/notifications", {}, token);
}

export async function markNotificationReadApi(id: string, token: string): Promise<void> {
  await apiRequest(`/api/notifications/${id}/read`, { method: "PATCH" }, token);
}

export interface StaffOverviewResponse {
  matches: Array<MatchSummary & { flagged: boolean }>;
  flaggedItems: Array<{
    id: string;
    type: string;
    title: string;
    status: string;
    needsReview: boolean;
  }>;
  agentLogs: Array<{
    id: string;
    agentName: string;
    itemOrMatchId: string;
    inputSummary: Record<string, unknown>;
    outputSummary: Record<string, unknown>;
    durationMs: number;
    createdAt: string;
  }>;
}

export async function fetchStaffOverviewApi(token: string): Promise<StaffOverviewResponse> {
  return apiRequest<StaffOverviewResponse>("/api/staff/overview", {}, token);
}
