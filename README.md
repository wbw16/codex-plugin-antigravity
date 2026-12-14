# OpenAI Codex Plugin for Antigravity

基于 [`openai/codex-plugin-cc`](https://github.com/openai/codex-plugin-cc)（Apache-2.0）移植与适配的 Google Antigravity 插件。

让你在 Antigravity 中直接调用本地 OpenAI Codex CLI，完成**只读代码审查**、**对抗式架构与设计审查**，以及**委派棘手调试与代码实现任务**。

## 包含组件

- **Skills**
  - `codex-review`：基于本地 Git 变更运行只读 Codex 代码审查（`review`）与挑战设计假设的对抗式审查（`adversarial-review`）。
  - `codex-rescue`：将调试、根因排查或代码实现任务委派给 OpenAI Codex（`task`），支持恢复已有 Codex 会话、查看/获取/取消后台任务（`status`、`result`、`cancel`），以及检查本地环境与登录状态（`setup`）。
  - `codex-prompting`：面向 Codex 的结构化 XML 提示词模块、模板与反模式参考。
- **Subagents**
  - `codex-rescue`：轻量级转发子智能体，负责整理提示词并调用 `scripts/codex-companion.mjs task`，避免主智能体自行改写仓库代码。

## 环境要求

- [Google Antigravity](https://antigravity.google/)
- Node.js 18.18+
- 本地已安装 OpenAI Codex CLI（`npm install -g @openai/codex` 或 `brew install codex`），并已完成登录认证（`codex login`）

## 安装与验证

### 方式一：直接克隆到 Antigravity 全局插件目录（推荐）

```bash
mkdir -p "$HOME/.gemini/config/plugins"
git clone https://github.com/wbw16/codex-plugin-antigravity.git "$HOME/.gemini/config/plugins/codex"
```

### 方式二：克隆到任意目录后使用 `agy` 安装

```bash
git clone https://github.com/wbw16/codex-plugin-antigravity.git
agy plugin install ./codex-plugin-antigravity
```

### 验证安装状态

```bash
agy plugin validate "$HOME/.gemini/config/plugins/codex" --strict
node "$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs" setup --json
```

> **提示：** 插件内置的 Skills 与 Subagent 默认引用 `$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs`，因此建议将安装目录名保持为 `codex`，以确保所有内置命令开箱即用。

## 使用示例

安装完成后，Antigravity 会自动发现并加载插件的 Skills 与 Subagent。可直接在对话中使用如下指令：

- **常规代码审查**：`"用 Codex 审查当前仓库的代码改动 (codex review)"`
- **对抗式设计审查**：`"用 Codex 做一次对抗式审查，挑出架构与设计隐患"`
- **任务委派 (`codex-rescue`)**：`"把这个棘手问题委派给 Codex 排查并修复 (codex rescue)"`
- **后台任务管理**：让 Antigravity 查询 Codex 任务状态、读取执行结果或取消正在运行的任务。

## Companion CLI 用法 (1.1.0)

在目标 Git 仓库中运行以下命令（若安装在其他路径，请将 `helper` 指向对应的脚本位置）：

```bash
helper="$HOME/.gemini/config/plugins/codex/scripts/codex-companion.mjs"
node "$helper" models --json
node "$helper" task --fresh -- "排查测试失败原因，不要修改文件"
node "$helper" task --resume-last --write -- "应用刚才提出的修复方案并运行验证"
node "$helper" review --background --json
job_id="替换为启动命令返回的任务ID"
node "$helper" status "$job_id" --wait --timeout-ms 180000 --json
node "$helper" result "$job_id"
```

将启动命令返回的 ID 赋给 `job_id` 即可追踪任务；如需中止任务可执行 `cancel <job-id>`。`status --wait` 超时只代表本次等待结束，后台任务仍会继续运行（可在 JSON 输出中查看 `waitTimedOut` 字段）。后台启动命令本身不会主动推送完成通知。

- `task`、`review` 与 `adversarial-review` 均支持 `--background`、`--model <id>` 和 `--service-tier <id>`。默认在前台运行；审查命令始终为只读，仅 `task --write` 会请求工作区写入权限。
- `task` 与 `adversarial-review` 额外支持 `--effort <level>`。脚本会根据 Codex 模型目录校验当前生效模型支持的推理强度；对于未列出的模型或不支持模型发现的旧版服务端，则交由 Codex 服务端校验。请使用完整模型 ID（不再支持旧版 `spark` 简写）；不传覆盖参数时默认继承本地 Codex 配置。
- `transfer --source <path>` 为可选的旧版 Claude JSONL 会话导入命令，日常运行不依赖任何 Claude 组件；旧版 stop gate 与斜杠命令已移除。

### 任务存储与故障恢复

任务记录与日志中可能包含提示词、代码片段和模型输出。Companion 默认在 `~/.gemini/codex-companion/state` 下按工作区保留活跃任务及最近 50 条已完成任务；可通过将 `CODEX_COMPANION_DATA` 设为绝对路径来更改存储根目录（请确保所有命令使用相同配置）。旧版临时目录下的任务索引不会自动迁移，Codex 会话历史仍保存在 Codex 本地数据中。

当连接断开或收到终态错误时，任务会被标记为失败。若已收到最终回复或审查结果但缺少完成事件，脚本会额外等待 2 秒以接收剩余事件，并要求已追踪的子智能体全部结束。若连续 30 分钟未收到相关轮次事件，脚本会请求中断该轮次并标记失败。对写入任务进行重试前，请先检查工作区改动与任务日志（发出中断请求并不保证所有底层操作已完全停止）。

- `CODEX_COMPANION_RPC_TIMEOUT_MS`：单次 RPC 请求超时时间（含初始化），默认 `60000`（毫秒）。
- `CODEX_COMPANION_IDLE_TIMEOUT_MS`：单轮无活动超时时间，默认 `1800000`（30 分钟）；执行长耗时静默命令时可适当调大。
- 共享的 `app-server` Broker 在无客户端连接 5 分钟后自动退出；`status` 会自动检测异常退出且未保存结果的后台 Worker。

### 开发与测试

```bash
node --test tests/*.test.mjs
TEST_CODEX_CLI=1 node --test tests/app-server.test.mjs
agy plugin validate . --strict
```

可选集成测试（`TEST_CODEX_CLI=1`）使用临时 Codex 目录、一次性 Git 仓库和本地环回 Responses 桩服务运行真实 Codex CLI，无需登录模型账号。CI 自动验证 Codex CLI `0.174.0` 与 `0.177.4` 兼容性。

## 开源协议与声明

本项目基于 Apache License 2.0 开源，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

- 原始项目（[`openai/codex-plugin-cc`](https://github.com/openai/codex-plugin-cc)）：Copyright 2026 OpenAI.
- Google Antigravity 移植与修改（[`wbw16/codex-plugin-antigravity`](https://github.com/wbw16/codex-plugin-antigravity)）：Copyright 2026 wbw16.
