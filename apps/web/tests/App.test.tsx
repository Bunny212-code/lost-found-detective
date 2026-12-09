import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.js";

describe("web smoke & health status test", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders landing heading and displays /health API and DB status", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ok",
          uptime: 42,
          db: "ok",
          version: "0.1.0",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<App />);

    expect(screen.getByText(/AI-Powered Lost & Found Platform/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("API Status")).toBeInTheDocument();
      expect(screen.getByText("Database")).toBeInTheDocument();
      expect(screen.getAllByText("ok")).toHaveLength(2);
      expect(screen.getByText("0.1.0")).toBeInTheDocument();
    });
  });
});
