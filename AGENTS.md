# AGENTS.md — Engineering & Quality Rules

This file defines mandatory rules for all contributors and AI coding agents working in **The Lost & Found Detective** repository.

## 1. AI & Prompt Discipline

- **No hard-coded match results or canned questions.** All matching, attribute extraction, question generation, and answer grading logic must execute live through the `LLMClient` interface.
- **Prompts live in `apps/api/src/prompts/`** as separate files, never inline inside service, route, or agent functions.
- **Strict Zod validation on all model outputs.** Every structured LLM response must be parsed with a Zod schema. On validation failure, retry once with corrective feedback; if it fails a second time, fail gracefully and log the failure in `AgentLog`.
- **Rate-limit resilience.** All live LLM calls must use the retry-with-backoff helper for HTTP `429` / transient rate-limit errors.

## 2. Security, Privacy & Configuration

- **No secrets in the repo.** Never commit `.env`, API keys, or credentials.
- **Startup env validation.** All configuration is read from `process.env` and validated with Zod at server startup; fail fast on missing or invalid required variables.
- **Zero PII leakage.** Public API response schemas in `packages/shared` must never expose `hidden_details` or reporter contact info (`email`, `phone`, etc.).

## 3. Testing & Workflow Discipline

- **Tests mock the LLM via `FakeLLMClient`.** Unit and integration tests must never make live network calls to Gemini.
- **TDD first.** Write the failing test first before implementing the corresponding behavior.
- **Small commits & phase gates.** Make small, focused commits, review at the end of each phase, and do not start the next phase until the current phase's exit check (`npm install`, `lint`, `typecheck`, `test`, `build`) passes cleanly.
