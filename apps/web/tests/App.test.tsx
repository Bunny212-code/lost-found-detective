import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../src/App.js";

describe("web smoke test", () => {
  it("renders the landing page heading", () => {
    render(<App />);
    expect(screen.getByText(/AI-Powered Lost & Found Platform/i)).toBeInTheDocument();
  });
});
