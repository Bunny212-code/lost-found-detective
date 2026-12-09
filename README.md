# The Lost & Found Detective

**Live Deployment:** https://lost-found-detective-cnmv.onrender.com

An AI-powered Lost & Found platform that connects lost-item reports with found-item submissions using multimodal signals (images, descriptions, timestamps, and locations), verifies ownership through AI-generated hidden-attribute questions, notifies users, and coordinates physical recovery through a multi-agent workflow.

---

## Architecture

```mermaid
flowchart LR
  Web["React + Vite + Tailwind UI"] -->|"REST + Multipart"| API["Express 5 API"]
  API -->|"Auth & RBAC"| Auth["JWT + bcrypt + Role Guards"]
  API -->|"Magic-byte Upload"| Storage["StorageService (Local / Neon S3)"]
  API -->|"Background Pipeline"| Intake["IntakeAgent (Gemini Vision + 768d Embed)"]
  Intake -->|"SHA-256 Cache"| Cache["image_analysis_cache"]
  Intake -->|"Triggers"| Match["MatchingAgent (SQL/pgvector + Batched Gemini)"]
  Match -->|"Proposed >= HIGH"| Notify["In-App Notifications"]
  Web -->|"Owner Claim"| Verify["VerificationAgent (3 Questions + Grader)"]
  Verify -->|"<= 3 Attempts"| Staff["Staff Desk (Mark Returned & Audit)"]
  API --> DB[("PostgreSQL + pgvector")]
```

---

## Item Status State Machine

```mermaid
stateDiagram-v2
  [*] --> analysing: Item uploaded
  analysing --> reported: IntakeAgent completes (or flags needs_review)
  reported --> matched: MatchingAgent finds score >= MATCH_THRESHOLD_HIGH
  matched --> verifying: Owner requests verification questions
  verifying --> verifying: Failed attempt (< 3)
  verifying --> verified: VerificationAgent passes claim
  verified --> returned: Staff marks item returned
```

---

## Requirements Coverage

| Problem Statement Requirement                | Implementation                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Analyse images & descriptions                | `apps/api/src/agents/intakeAgent.ts`, `apps/api/src/prompts/intake.ts`                                 |
| Analyse timestamps & locations               | `apps/api/src/services/itemService.ts` (`findMatchCandidates`), `apps/api/src/agents/matchingAgent.ts` |
| Autonomously identify potential matches      | `apps/api/src/agents/matchingAgent.ts`, `apps/api/src/prompts/matching.ts`                             |
| Verify ownership through relevant questions  | `apps/api/src/agents/verificationAgent.ts`, `apps/api/src/routes/matches.ts`                           |
| Notify users about possible matches & pickup | `apps/api/src/services/notificationService.ts`, `apps/api/src/routes/notifications.ts`                 |
| Coordinated agentic workflow & audit trail   | `apps/api/src/index.ts`, `apps/api/src/services/agentLogService.ts`                                    |
| Privacy & PII protection                     | `packages/shared/src/item.ts`, `apps/api/src/routes/items.ts`                                          |
| Private photo storage & magic-byte upload    | `apps/api/src/services/storage.ts`, `apps/api/src/middleware/upload.ts`                                |

---

## Clean-Clone Local Setup

```bash
git clone https://github.com/Bunny212-code/lost-found-detective.git
cd lost-found-detective
cp .env.example .env
npm install
docker compose up -d postgres
npm run build --workspace=packages/shared
npm run db:migrate
npm run dev
```

To run the full verification suite locally (uses `FakeLLMClient` and in-memory repositories; no live Gemini calls):

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

---

## Privacy & Anti-Fraud Measures

- **Public vs. Private Schemas:** `PublicItemSchema` in `packages/shared` strictly omits `hiddenDetails`, `reporterId`, `custodyLocation`, `email`, and `phone`. Items flagged `isSensitive = true` return a placeholder instead of a photo URL on public routes.
- **Private Object Storage:** `items.photo_ref` stores only a random UUID object key; authorized views generate short-lived presigned URLs via `StorageService.getSignedUrl`.
- **Cache Isolation:** `image_analysis_cache` keys on SHA-256 of image bytes and stores only public visual attributes—never `hiddenDetails`.
- **Upload Hardening:** `multer` 2.x enforces size limits (`MAX_FILE_SIZE_MB`) and verifies JPEG, PNG, and WebP magic bytes to block spoofed MIME types.
- **Verification Attempt Cap & Risk Flag:** Database `CHECK (attempts <= 3)` and route enforcement lock claims after 3 failures and flag repeat failed claimants for staff review.
- **No Staff Self-Registration:** Public registration only allows `owner` or `finder`. One staff account is seeded idempotently from `STAFF_EMAIL` and `STAFF_PASSWORD`.

---

## Design Decisions & Trade-Offs

- **In-Process Background Pipeline vs. Job Queue:** Intake and matching run asynchronously in-process after `POST /api/items/{lost,found}` returns `201`, behind `triggerBackgroundPipeline` so it can be moved to the `jobs` Postgres table without changing routes.
- **Two-Stage Matching:** Stage 1 narrows candidates in SQL (opposite type, category, `found.event_time >= lost.event_time`, `pgvector` cosine distance, coordinate distance, top 5); Stage 2 scores all 5 in a single batched Gemini call to minimize free-tier quota usage.
- **Unified Monolith Service:** Express 5 serves the built Vite React app from `apps/web/dist` so deployment requires one free Render web service and one URL.

---

## Future Scope / Not Done Yet

- **Postgres Job Worker:** `jobs` table exists in schema, but background execution is currently in-process rather than polled by a separate worker.
- **Interactive Map Picker:** Coordinates are plain numeric latitude/longitude inputs rather than an interactive map widget.
- **Email / SMTP Notifications:** Notifications are in-app only; email/SMS delivery is deferred.
- **Offline Evaluation Harness:** Automated precision/recall eval scripts against labeled match datasets are not yet implemented.
- **Fallback LLM Provider:** `LLMClient` is abstracted for multiple providers, with only `GeminiLLMClient` and `FakeLLMClient` implemented.
- **Node 22 Upgrade:** Runtime targets Node 20 LTS.
- **Remaining `npm audit` Advisories:** Remaining advisories are either dev/test-only (`vitest`/`tinypool`, `drizzle-kit`/`esbuild`) or transitive dependencies (`tar`/`glob` via `bcrypt`'s `@mapbox/node-pre-gyp`, `zod`/`uuid` via `@google/genai`) requiring breaking major upgrades.
