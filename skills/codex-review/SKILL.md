---
name: codex-review
description: >-
  Run read-only OpenAI Codex code reviews (review) or design-challenging reviews
  (adversarial-review) against local Git state via the Codex companion runtime.
  Use when the user asks Codex to review changes, do a cross-model code review,
  challenge implementation/architecture tradeoffs, or mentions codex review,
  adversarial review, /codex:review, /codex:adversarial-review, 用Codex审查代码,
  Codex review, or 对抗式审查.
---

# OpenAI Codex Review (`review` & `adversarial-review`)

Run a read-only code review or adversarial design review through the local OpenAI Codex CLI companion script:
`$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs`

## Core Guardrail (CRITICAL)

- **Review-only**: Do **not** edit files, apply patches, or fix issues automatically after a review.
- Present Codex's output verbatim (preserving verdict, summary, severity-ordered findings, exact file paths/line numbers, and next steps), then **STOP** and ask the user which findings, if any, they want fixed before modifying any file.

## 1. Choose Review Subcommand

- **`review`** (Standard native code review):
  - Checks implementation defects, bugs, regressions, and code quality on local Git changes.
  - Supports `--base <ref>` and `--scope <auto|working-tree|branch>`. Does **not** take extra focus text or `--scope staged`/`unstaged`.
- **`adversarial-review`** (Challenge / architectural review):
  - Challenges the chosen approach, hidden assumptions, tradeoffs, and failure modes under real-world conditions.
  - Supports `--base <ref>`, `--scope <auto|working-tree|branch>`, **plus optional `[focus text]`** after flags.

Always pass `--cwd "<repo-dir>"` (or `cd "<repo-dir>" && ...`) so `codex-companion.mjs` inspects the target Git repository.

## 2. Decide Foreground vs. Background Execution

- If the user explicitly asked for `--wait` (foreground) or `--background` (background), follow their choice without asking.
- Otherwise, estimate the diff size first in the target repository:
  - Working-tree review: check `git status --short --untracked-files=all`, `git diff --shortstat --cached`, and `git diff --shortstat`.
  - Base-branch review: check `git diff --shortstat <base>...HEAD`.
  - Treat untracked files/directories as reviewable work. Only conclude there is nothing to review if the relevant scope is genuinely empty.
  - Recommend waiting **only** when the change is tiny (1–2 files total). Otherwise recommend background.
  - Call `ask_question` once with two options (putting the recommended option first with `(Recommended)`):
    - `(Recommended) Run in background` / `Wait for results` (or vice versa for tiny diffs).

## 3. Run the Review

### Foreground flow
Run with `run_command` (`WaitMsBeforeAsync: 10000`, `NotificationTimeoutSeconds: 180`):

```bash
node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" review --cwd "<repo-dir>" [flags]
# or for adversarial review:
node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" adversarial-review --cwd "<repo-dir>" [flags] [focus text]
```

If Antigravity backgrounds the command because Codex takes longer than 10 seconds, wait for the completion notification without polling in a loop, then return Codex's full output verbatim.

### Background flow
Launch with `run_command` (`WaitMsBeforeAsync: 500`):

```bash
node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" review --cwd "<repo-dir>" --background [flags]
```

Tell the user that the Codex review has started in the background (Antigravity will notify automatically on completion, or you can inspect progress anytime via `codex-companion.mjs status --cwd "<repo-dir>"`).

## 4. Handling Review Output & Errors

- Preserve Codex's verdict, summary, findings (ordered by severity), file paths + line numbers, and evidence boundaries (observed facts vs. inferences/open questions).
- If Codex is missing or unauthenticated, run `node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" setup --json` and guide the user to run `codex login` (or install `@openai/codex`) rather than improvising workarounds.
