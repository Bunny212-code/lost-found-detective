import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthResponse } from "@lost-found/shared";
import { AuthProvider } from "../src/context/AuthContext.js";
import { LoginPage } from "../src/pages/LoginPage.js";
import { NotificationsPage } from "../src/pages/NotificationsPage.js";
import { RegisterPage } from "../src/pages/RegisterPage.js";
import { ReportItemPage } from "../src/pages/ReportItemPage.js";
import { StaffPage } from "../src/pages/StaffPage.js";

function renderWithProviders(ui: React.ReactElement, initialAuth: AuthResponse | null = null) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider initialAuth={initialAuth}>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("Web pages accessibility and rendering", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders accessible labels on LoginPage and RegisterPage", () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();

    renderWithProviders(<RegisterPage />);
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("I am a...")).toBeInTheDocument();
  });

  it("shows custodyLocation only on found ReportItemPage", () => {
    const { unmount } = renderWithProviders(<ReportItemPage type="lost" />);
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Custody Location/i)).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<ReportItemPage type="found" />);
    expect(screen.getByLabelText(/Custody Location/i)).toBeInTheDocument();
  });

  it("renders StaffPage matches and agent activity timeline", async () => {
    const staffAuth: AuthResponse = {
      token: "staff-token",
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "staff@test.com",
        name: "Staff",
        role: "staff",
        createdAt: "2026-12-09T10:00:00.000Z",
      },
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          matches: [
            {
              id: "22222222-2222-4222-8222-222222222222",
              lostItemId: "33333333-3333-4333-8333-333333333333",
              foundItemId: "44444444-4444-4444-8444-444444444444",
              lostTitle: "Lost Wallet",
              foundTitle: "Found Wallet",
              score: 90,
              reasoning: "Exact match",
              status: "verified",
              attempts: 1,
              maxAttempts: 3,
              locked: false,
              passed: true,
              flagged: false,
              createdAt: "2026-12-09T10:00:00.000Z",
            },
          ],
          flaggedItems: [],
          agentLogs: [
            {
              id: "55555555-5555-4555-8555-555555555555",
              agentName: "matching",
              itemOrMatchId: "22222222-2222-4222-8222-222222222222",
              inputSummary: {},
              outputSummary: { proposed: 1 },
              durationMs: 45,
              createdAt: "2026-12-09T10:00:00.000Z",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    renderWithProviders(<StaffPage />, staffAuth);
    await waitFor(() => {
      expect(screen.getByText(/Lost Wallet ↔ Found Wallet/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Mark Returned" })).toBeInTheDocument();
      expect(screen.getByText("matching")).toBeInTheDocument();
    });
  });

  it("renders empty NotificationsPage cleanly", async () => {
    const ownerAuth: AuthResponse = {
      token: "owner-token",
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "owner@test.com",
        name: "Owner",
        role: "owner",
        createdAt: "2026-12-09T10:00:00.000Z",
      },
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ notifications: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    renderWithProviders(<NotificationsPage />, ownerAuth);
    await waitFor(() => {
      expect(screen.getByText("No notifications yet.")).toBeInTheDocument();
    });
  });
});
