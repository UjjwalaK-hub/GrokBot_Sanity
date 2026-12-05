# GrokBot_Sanity

Agent SDK project (`@grok/agent-sdk`) plus a TypeScript sanity runner engine.
This file is for coding agents editing the project. The served agent's prompt
is `bot/instructions.md`. Architecture and configuration: `README.md`.

## Loop

```bash
npm run check                                   # tsc --noEmit
npm test                                        # node:test, mock BTS Studio + headless Chromium
npx --yes "@grok/agent-sdk@0.7.7" validate --dir .
npx --yes "@grok/agent-sdk@0.7.7" info --dir . --json
npx --yes "@grok/agent-sdk@0.7.7" tool call run_smoke_suite --dir . --input '{"environment":"prod"}' --json
npx --yes "@grok/agent-sdk@0.7.7" eval --dir . --list
```

Run the CLI under Node, never Bun.

## Layout

- `bot/` is the Agent SDK surface. One tool per file in `bot/tools/`.
  `bot/lib/` is import-only.
- `suites/` is the runner engine and never imports `@grok/agent-sdk`. Tools
  call `executeSuite()` from `suites/index.ts`.
- `mock/` is the mock BTS Studio used by tests, by `npm run mock`, and by the
  zero-config fallback.
- `evals/` holds the filesystem evals (`evals/evals.config.ts` is required).

## Invariants

- Every request goes through `EnvironmentPolicy` (`suites/core/policy.ts`).
  Never add a raw `fetch`, or a Playwright context without
  `BrowserSession`. Prod must stay read-only.
- Run state lives in `ctx.host.kv` (`suites/core/history.ts`). Never use
  module-level maps.
- Tool return types are `type` aliases, never `interface`.
- Classification and report wording belong in `bot/instructions.md`, not in
  TypeScript.
- Never deploy, and never run `slack create`, without explicit user
  approval.
