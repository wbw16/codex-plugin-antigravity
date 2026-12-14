---
name: codex-rescue
description: >-
  Delegate coding, debugging, root-cause investigation, or follow-up implementation
  tasks to OpenAI Codex, manage background Codex jobs (status, result, cancel),
  and verify local Codex CLI readiness (setup). Use when the user wants Antigravity
  to control or hand off tasks to Codex, resume a Codex session, check Codex job
  progress/results, or mentions codex rescue, Codex models, Codex setup, 让Codex修/写/查, or 委派给Codex.
---

# OpenAI Codex Delegation & Job Control (`codex-rescue`)

Control the local OpenAI Codex CLI through `$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs` and the `codex-rescue` subagent.

Always pass `--cwd "<repo-dir>"` (the target workspace/repository path) when invoking `codex-companion.mjs`.

## 1. Environment & Auth Readiness (`setup`)

When checking whether Codex is ready or troubleshooting Codex errors, run:

```bash
node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" setup --cwd "<repo-dir>" --json
```

- If Codex CLI is missing and `npm` is available, use `ask_question` (`(Recommended) Install Codex`, `Skip for now`) before running `npm install -g @openai/codex`.
- If Codex is installed but unauthenticated, instruct the user to run `codex login` in their terminal.

To list models, efforts, and service tiers, run `node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" models --cwd "<repo-dir>" --json`. Inherit Codex defaults unless the user requests overrides.

## 2. Delegating Tasks to Codex (`rescue` / `task`)

Use `--write` only when the user asks for changes. Keep investigations and diagnosis read-only.

1. **Check for a resumable Codex thread** (unless the user already specified `--resume` or `--fresh`):
   ```bash
   node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" task-resume-candidate --cwd "<repo-dir>" --json
   ```
   - If `available: true`, call `ask_question` once with:
     - `Continue current Codex thread`
     - `Start a new Codex thread`
     Prefix `(Recommended)` on `Continue current Codex thread` if the user's message is clearly a follow-up ("continue", "keep going", "apply the top fix", "继续"), otherwise prefix `(Recommended)` on `Start a new Codex thread`.
   - Pass `--resume` or `--fresh` accordingly.

2. **Delegate via the `codex-rescue` subagent** (preferred so prompt tightening and forwarding stay isolated):
   - Call `invoke_subagent` with `TypeName: "codex-rescue"`, `Role: "Codex Task Forwarder"`, and pass the target `--cwd "<repo-dir>"`, routing flags (`--resume` / `--fresh`, `--background` / `--wait`, optional `--model <id>`, `--effort <level>`, `--service-tier <tier>`), whether read-only was requested, and the user's task text.
   - Wait for the subagent notification (do not poll) and present Codex's output verbatim to the user.
   - *(Direct CLI alternative)*: You may also invoke `codex-companion.mjs task` directly via `run_command`:
     ```bash
     node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" task --cwd "<repo-dir>" [--write] [--background] [--resume-last|--fresh] [--model <m>] [--effort <e>] [--service-tier <tier>] -- "<prompt>"
     ```
     Note: `task --background` detaches its own background worker process immediately and prints a job ID (`task-...`).

If a foreground completion notification times out, recover by job ID using the same status and result commands as for background work. If no ID was captured, list jobs and match by workspace, task and start time. Avoid guessing when multiple jobs match.

A detached launch returns a job ID. The subagent notification confirms submission only. Report the ID. If the user wants the result now, wait with `status "<job-id>" --cwd "<repo-dir>" --wait --timeout-ms 180000 --json` using the same helper, then fetch `result` once the job finishes. If `waitTimedOut` is true, report the current phase and ID. Continue waiting for explicit monitoring requests. Never automatically replay a write task after disconnection or timeout.

## 3. Managing Background Codex Jobs (`status`, `result`, `cancel`)

- **Check status**:
  ```bash
  node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" status [job-id] --cwd "<repo-dir>" [--all]
  ```
  - Without `job-id`: render a compact Markdown table of active/recent runs (job ID, kind, status, phase, elapsed/duration, Codex session ID, summary).
  - With `job-id`: present the full command output without summarizing.

- **Fetch stored result**:
  ```bash
  node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" result [job-id] --cwd "<repo-dir>"
  ```
  - Present the full stored output verbatim (job ID, status, verdict/summary/findings/touched files, exact paths and line numbers).

- **Cancel active job**:
  ```bash
  node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" cancel [job-id] --cwd "<repo-dir>"
  ```

## 4. Result Handling Rules

- Preserve Codex's structure, evidence boundaries, file paths, and touched-files list.
- If Codex made edits (`--write`), explicitly state that Codex modified files and list the touched files reported by the helper.
- **Honest failure relay**: If a `codex-rescue` run fails or errors out, report the actionable stderr/status and stop — do **not** silently fall back to implementing the task yourself unless the user asks you to take over.
