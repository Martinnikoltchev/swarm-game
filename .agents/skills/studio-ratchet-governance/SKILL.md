---
name: studio-ratchet-governance
description: How Product/Design and Engineering enforce the Leak-Proof Blind Ratchet-Review Protocol, upfront feature shift declarations, mechanical baseline reproduction, and Never-Overridable Hard Floors without bureaucratic friction.
---

# Leak-Proof Ratchet Governance

Quality needs both an **Engine** (fast creative iteration) and a **Lock** (never silently going blind to a quality dimension we already learned to see). This protocol keeps ratchets honest without letting implementers game checks OR letting stale checks freeze good design pivots.

## 1. Clear Authority & Hard Floors
- **Product / Feature Designer** is the sole authority over `studio/RATCHETS.md` and `studio/ratchets.json` (no separate check-owner role).
- **Implementing engineers** may never edit `studio/RATCHETS.md`, `studio/ratchets.json`, bots, or measurement harnesses (`packages/verify/**`).
- **Four Never-Overridable Hard Floors** block every commit and are never eligible for revision:
  1. Zero crashes or soft-locks.
  2. Zero lost saves or broken forward save migrations.
  3. Zero determinism mismatches or multiplayer desyncs.
  4. Zero half-finished player-visible replacements (art epochs, missing textures/primitives, unwired audio/copy/controls).
- Everything else starts as an advisory **diagnostic** and earns blocking status in `studio/ratchets.json` only after proving it catches planted faults and matches creative judgment—always recording *why it exists* (in player terms), *what makes it obsolete*, and holdout seeds unseen by builders.

## 2. Normal Path: Upfront Feature Intent
- When designing a feature (`studio/features/FEAT-NNN.md`), Product declares **up front** which existing ratchets the feature is intentionally meant to shift and why. Once the feature builds cleanly, Product verifies raw harness numbers and updates `studio/ratchets.json` in its own reviewed commit before merge.

## 3. Unexpected Trip: The Zero-Prose, Zero-Metric Blind Firewall
- When an unexpected ratchet trips during implementation, the engineer may NOT argue, justify, summarize metrics, or suggest new thresholds.
- The engineer emits **ONLY** a 3-field JSON stub validated against `studio/ops/ratchet_review_request.schema.json` (`additionalProperties: false`):
  `{ "feature_id": "FEAT-NNN", "tripped_ratchet_ids": ["..."], "commit_sha": "<sha>" }`.
- The automated QA harness checks out `origin/main` and `commit_sha`, attaches raw machine-generated run + holdout numbers, and **strips branch commit messages and new code comments** so zero persuasive framing leaks through.
- A **fresh Product agent** (never exposed to the implementer's chat thread) rules solely from `FEAT-NNN.md` and the raw evidence:
  - `KEEP_RATCHET` — Fix the implementation.
  - `REVISE_RATCHET` — Feature intent legitimately changes this envelope; Product updates `studio/ratchets.json` in its own commit and logs an entry in `studio/ops/ratchet_overrides.jsonl`.
  - `RETIRE_RATCHET` — Obsolete condition met; delete cleanly and log in `ratchet_overrides.jsonl`.
- **Fail-Closed Default:** On silence, timeout, or ambiguity, the ratchet stands (`KEEP_RATCHET`).

## 4. Suspected Broken Check: Mechanical Baseline Reproduction
- Never accept free-text `"the test is broken"` claims. Automatically run the exact check against **`origin/main`** (without the feature):
  - Fails on `origin/main` too → confirmed harness bug; QA fixes the harness code without loosening thresholds.
  - Passes on `origin/main` and fails only with the feature → genuine ratchet trip; fix the code or use the 3-field stub above.

## 5. Periodic Override Drift Audit
- Every ~5 rounds (or after several overrides accumulate), fresh eyes inspect all entries in `studio/ops/ratchet_overrides.jsonl` together with `git log -p studio/ratchets.json` to catch gradual "boiling the frog" erosion of the same quality dimension.
