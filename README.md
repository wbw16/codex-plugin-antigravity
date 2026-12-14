# OpenAI Codex Plugin for Antigravity

Google Antigravity plugin adapted from [`openai/codex-plugin-cc`](https://github.com/openai/codex-plugin-cc) (v1.0.6, Apache-2.0).

Invoke your local OpenAI Codex CLI directly from Antigravity for read-only code reviews, adversarial architectural reviews, and delegated debugging or implementation tasks.

## Included Customizations

- **Skills**
  - `codex-review`: Run read-only Codex code reviews (`review`) and design-challenging reviews (`adversarial-review`) against local Git changes.
  - `codex-rescue`: Delegate debugging, root-cause investigation, or implementation tasks to OpenAI Codex (`task`), resume existing Codex threads, inspect/cancel background jobs (`status`, `result`, `cancel`), and verify local CLI readiness (`setup`).
  - `gpt-5-4-prompting`: Structured XML-block prompting patterns and recipes for Codex / GPT-5.4 tasks.
- **Subagents**
  - `codex-rescue`: Thin forwarding subagent that shapes task requests and invokes `scripts/codex-companion.mjs task` without performing independent repository edits on the main agent side.

## Requirements

- [Google Antigravity](https://antigravity.google/)
- Node.js 18+
- Local OpenAI Codex CLI (`npm install -g @openai/codex` or `brew install codex`), authenticated via `codex login`

## Installation

### Option 1: Clone directly into Antigravity's global plugins directory (Recommended)

```bash
mkdir -p "$HOME/.gemini/config/plugins"
git clone https://github.com/wbw16/codex-plugin-antigravity.git "$HOME/.gemini/config/plugins/codex"
```

### Option 2: Clone elsewhere and install with `agy`

```bash
git clone https://github.com/wbw16/codex-plugin-antigravity.git
agy plugin install ./codex-plugin-antigravity
```

### Verify Installation

```bash
agy plugin validate "$HOME/.gemini/config/plugins/codex" --strict
node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" setup --json
```

> **Note:** Skills and subagents in this plugin reference `$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs` by default, so installing under the directory name `codex` ensures all bundled commands work out of the box.

## Usage Examples

Once installed, Antigravity automatically discovers the plugin's skills and subagent. Try prompts such as:

- **Standard Code Review**: `"用 Codex 审查当前仓库的代码改动 (codex review)"`
- **Adversarial Review**: `"用 Codex 做一次对抗式审查，挑出架构与设计隐患"`
- **Task Delegation (`codex-rescue`)**: `"把这个棘手问题委派给 Codex 排查并修复 (codex rescue)"`
- **Background Job Control**: Ask Antigravity to check Codex job status, fetch results, or cancel a running job.

## Key Changes from Upstream (`openai/codex-plugin-cc` v1.0.6)

- Replaced `.claude-plugin/plugin.json` with Antigravity root `plugin.json` and added `assets/logo.svg`.
- Updated `scripts/lib/app-server.mjs` to read `../../plugin.json` and report client name `"Antigravity"`.
- Removed Claude Code-specific slash command wrappers (`commands/`) and lifecycle hooks (`hooks/`, `scripts/session-lifecycle-hook.mjs`, `scripts/stop-review-gate-hook.mjs`).
- Rewrote `skills/codex-review`, `skills/codex-rescue`, `skills/gpt-5-4-prompting`, and `agents/codex-rescue.md` for Antigravity's native toolset (`run_command`, `read_file`, `manage_task`, `ask_question`, `invoke_subagent`) and portable `$HOME` paths.

## License & Attribution

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Original work Copyright 2026 OpenAI ([`openai/codex-plugin-cc`](https://github.com/openai/codex-plugin-cc)).
