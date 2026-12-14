# OpenAI Codex Plugin for Antigravity

Google Antigravity plugin adapted from [`openai/codex-plugin-cc`](https://github.com/openai/codex-plugin-cc) (Apache-2.0).

Invoke your local OpenAI Codex CLI directly from Antigravity for read-only code reviews, adversarial architectural reviews, and delegated debugging or implementation tasks.

## Included Customizations

- **Skills**
  - `codex-review`: Run read-only Codex code reviews (`review`) and design-challenging reviews (`adversarial-review`) against local Git changes.
  - `codex-rescue`: Delegate debugging, root-cause investigation, or implementation tasks to OpenAI Codex (`task`), resume existing Codex threads, inspect/cancel background jobs (`status`, `result`, `cancel`), and verify local CLI readiness (`setup`).
  - `codex-prompting`: Structured XML-block prompting patterns and recipes for Codex tasks.
- **Subagents**
  - `codex-rescue`: Thin forwarding subagent that shapes task requests and invokes `scripts/codex-companion.mjs task` without performing independent repository edits on the main agent side.

## Requirements

- [Google Antigravity](https://antigravity.google/)
- Node.js 18.18+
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

## Companion CLI (1.1.0)

Run these commands in the target repository. For another installation path, set `helper` to its companion script.

```bash
helper="$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs"
node "$helper" models --json
node "$helper" task --fresh -- "Diagnose the failing test without editing"
node "$helper" task --resume-last --write -- "Apply the proposed fix and verify it"
node "$helper" review --background --json
job_id="replace-with-returned-job-id"
node "$helper" status "$job_id" --wait --timeout-ms 180000 --json
node "$helper" result "$job_id"
```

Set `job_id` with the ID from the launch command. Use `cancel <job-id>` to stop a job. A status wait can expire while the job continues. Look for `waitTimedOut` in JSON. A background launch does not itself deliver a completion notification.

- `task`, `review` and `adversarial-review` support `--background`, `--model <id>` and `--service-tier <id>`. Foreground execution is the default. Reviews are read-only. Only `task --write` requests workspace writes.
- `task` and `adversarial-review` also accept `--effort <level>`. The helper checks the effective model against the Codex catalog. For unlisted models and older servers without model discovery, Codex validates the request. Use full model IDs instead of the former `spark` shortcut. Omit overrides to inherit Codex settings.
- `transfer --source <path>` is an optional legacy Claude JSONL import. Normal operation has no Claude dependency. The old stop gate and slash commands have been removed.

### Job storage and recovery

Jobs and logs may include prompts, code, and model output. The companion retains the latest 50 finished jobs per workspace plus active jobs under `~/.gemini/codex-companion/state`. Set `CODEX_COMPANION_DATA` to an absolute directory to change the data root. Use the same setting for all commands. The old temporary job index is not migrated. Codex thread history remains in Codex.

The companion reports a failed job on disconnect or terminal error. If a final answer or review arrived without a completion event, it waits two seconds for remaining events and requires tracked subagents to finish. After 30 minutes without relevant turn events, the companion requests an interrupt and reports failure. Check the workspace and job log before retrying a write. An interrupt request does not guarantee that all work stopped.

- `CODEX_COMPANION_RPC_TIMEOUT_MS` defaults to 60000 per request, including initialization.
- `CODEX_COMPANION_IDLE_TIMEOUT_MS` defaults to 1800000 per inactive turn. Increase it for long silent commands.
- The shared broker exits after five minutes without clients. `status` detects workers that have exited without saving a result.

### Development

```bash
node --test tests/*.test.mjs
TEST_CODEX_CLI=1 node --test tests/app-server.test.mjs
agy plugin validate . --strict
```

The optional integration test runs the installed CLI with a temporary Codex home, a disposable Git repository and a local Responses fixture. No model account is required. CI checks Codex CLI 0.174.0 and 0.177.4.

## License & Attribution

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

- Original work ([`openai/codex-plugin-cc`](https://github.com/openai/codex-plugin-cc)): Copyright 2026 OpenAI.
- Google Antigravity adaptation and modifications ([`wbw16/codex-plugin-antigravity`](https://github.com/wbw16/codex-plugin-antigravity)): Copyright 2026 wbw16.
