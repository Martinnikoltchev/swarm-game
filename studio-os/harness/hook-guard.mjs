#!/usr/bin/env node
/**
 * Antigravity lifecycle hook guard for Layer 1 Studio OS.
 * Zero external npm dependencies.
 *
 * Handles:
 * - SessionStart: persists session metadata to /tmp/studio-session-meta.json (fail-safe)
 *   and emits `{}` on stdout.
 * - PreToolUse:
 *   - run_command: denies raw `gh pr merge` at shell command boundaries unless invoking land.sh.
 *   - invoke_subagent: enforces blind-game-judge isolation by rejecting leaked internal paths
 *     or bare 7-40 hex commit SHAs (after stripping safe /tmp/studio-(blind-eval|ratchet-review)/<hex> paths).
 */
import fs from 'node:fs';
import path from 'node:path';

const SESSION_META_PATH = process.env.STUDIO_SESSION_META_PATH || '/tmp/studio-session-meta.json';

const RAW_GH_PR_MERGE_RE = /(?:^\s*|[;&|\n`]\s*|\$\(\s*)gh\s+pr\s+merge\b/m;
const INVOKES_LAND_SH_RE = /(?:^|[;&|\n]\s*)(?:(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*(?:bash|sh)\s+[^\n;&|]*land\.sh\b|(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*(?:\.\/|\S*\/)?land\.sh\b)/m;

const SAFE_STAGED_PATH_RE = /\/tmp\/studio-(?:blind-eval|ratchet-review)\/[0-9a-f]+/gi;
const LEAKED_INTERNAL_PATH_RE = /(?:project\/spec\/|rounds\.jsonl|ROADMAP\.md|DECISIONS\.md|LOG\.md|studio-blind-keys)/i;
const BARE_HEX_SHA_RE = /\b[0-9a-f]{7,40}\b/;

function emit(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function writeSessionMeta(payload) {
  try {
    const meta = {
      modelName: typeof payload.modelName === 'string' ? payload.modelName : null,
      conversationId: typeof payload.conversationId === 'string' ? payload.conversationId : null,
      started_utc: new Date().toISOString(),
    };
    const dir = path.dirname(SESSION_META_PATH);
    fs.mkdirSync(dir, { recursive: true });
    const tmpFile = `${SESSION_META_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, `${JSON.stringify(meta, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, SESSION_META_PATH);
  } catch {
    // Fail-safe: never block session startup on metadata write error.
  }
}

function checkRunCommand(args) {
  const cmd =
    typeof args.CommandLine === 'string'
      ? args.CommandLine
      : typeof args.commandLine === 'string'
        ? args.commandLine
        : typeof args.command === 'string'
          ? args.command
          : '';

  if (cmd && RAW_GH_PR_MERGE_RE.test(cmd) && !INVOKES_LAND_SH_RE.test(cmd)) {
    return {
      decision: 'deny',
      reason: 'Use bash studio-os/scripts/land.sh instead of direct gh pr merge.',
    };
  }
  return { decision: 'allow' };
}

function checkInvokeSubagent(args) {
  let list = [];
  if (Array.isArray(args.Subagents)) {
    list = args.Subagents;
  } else if (Array.isArray(args.subagents)) {
    list = args.subagents;
  } else if (args && typeof args === 'object' && (args.TypeName || args.typeName)) {
    list = [args];
  }

  for (const sub of list) {
    if (!sub || typeof sub !== 'object') continue;
    const typeName = sub.TypeName ?? sub.typeName ?? '';
    if (typeName !== 'blind-game-judge') continue;

    const rawPrompt = sub.Prompt ?? sub.prompt ?? '';
    if (typeof rawPrompt !== 'string' || !rawPrompt) continue;

    const sanitized = rawPrompt.replace(SAFE_STAGED_PATH_RE, '<STAGED_EVAL_PATH>');

    const pathMatch = sanitized.match(LEAKED_INTERNAL_PATH_RE);
    if (pathMatch) {
      return {
        decision: 'deny',
        reason: `Blind judge isolation violation: prompt leaks internal path or ledger reference (${pathMatch[0]}).`,
      };
    }

    const shaMatch = sanitized.match(BARE_HEX_SHA_RE);
    if (shaMatch) {
      return {
        decision: 'deny',
        reason: `Blind judge isolation violation: prompt leaks bare hex commit SHA (${shaMatch[0]}).`,
      };
    }
  }

  return { decision: 'allow' };
}

function main() {
  let rawInput = '';
  try {
    rawInput = fs.readFileSync(0, 'utf8');
  } catch {
    emit({});
    return;
  }

  let payload = null;
  try {
    payload = rawInput.trim() ? JSON.parse(rawInput) : {};
  } catch {
    emit({});
    return;
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    emit({});
    return;
  }

  const eventName =
    typeof payload.hookEventName === 'string' && payload.hookEventName
      ? payload.hookEventName
      : payload.toolCall
        ? 'PreToolUse'
        : 'SessionStart';

  if (eventName === 'SessionStart') {
    writeSessionMeta(payload);
    emit({});
    return;
  }

  if (eventName === 'PreToolUse') {
    const toolCall = payload.toolCall && typeof payload.toolCall === 'object' ? payload.toolCall : {};
    const toolName = typeof toolCall.name === 'string' ? toolCall.name : '';
    const args = toolCall.args && typeof toolCall.args === 'object' ? toolCall.args : {};

    if (toolName === 'run_command') {
      emit(checkRunCommand(args));
      return;
    }

    if (toolName === 'invoke_subagent') {
      emit(checkInvokeSubagent(args));
      return;
    }

    emit({ decision: 'allow' });
    return;
  }

  emit({});
}

main();
