# Studio Round Log (Pointer)

The canonical, machine-written round ledger lives in **[`rounds.jsonl`](rounds.jsonl)** (appended via `node studio-os/harness/record-round.mjs` and summarized by `node studio-os/harness/studio-metrics.mjs`).

- **Active & Recent Rounds (`ROUND-005` onward):** [`project/state/rounds.jsonl`](rounds.jsonl)
- **Archived Early Rounds (`ROUND-000`–`ROUND-004`):** [`project/state/archive/LOG_ROUND_000_004.md`](archive/LOG_ROUND_000_004.md)
- **Live Work Board (Tasks, Bugs, Refactors & Parked Ideas):** GitHub Issues (`gh issue list --state open`)

Do not append manual Markdown table rows here—record every round in `rounds.jsonl` so telemetry, `on_loan` settlements, `ratchet_rulings`, and `friction_reports` remain machine-verifiable.
