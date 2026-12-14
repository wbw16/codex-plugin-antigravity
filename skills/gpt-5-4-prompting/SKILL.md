---
name: gpt-5-4-prompting
description: >-
  Compose compact, XML-structured operator prompts for OpenAI Codex and GPT-5.4
  coding, review, diagnosis, and research workflows. Use when drafting or tightening
  prompts to send to Codex via codex-rescue or codex exec.
---

# GPT-5.4 & Codex Prompting Guide

Use this skill when shaping a task prompt for OpenAI Codex (`codex-rescue` / `codex-companion.mjs task` / `codex exec`).

Prompt Codex like an operator, not a collaborator. Keep prompts compact and block-structured with XML tags. State the task, the output contract, the follow-through defaults, and the small set of extra constraints that matter.

## Core Rules

- Prefer one clear task per Codex run. Split unrelated asks into separate runs.
- Tell Codex what done looks like. Do not assume it will infer the desired end state.
- Add explicit grounding and verification rules for any task where unsupported guesses would hurt quality.
- Prefer better prompt contracts over raising reasoning effort or adding long natural-language explanations.
- Use XML tags consistently so the prompt has stable internal structure.

## Default Prompt Recipe

- `<task>`: the concrete job and the relevant repository or failure context.
- `<structured_output_contract>` or `<compact_output_contract>`: exact shape, ordering, and brevity requirements.
- `<default_follow_through_policy>`: what Codex should do by default instead of asking routine questions.
- `<verification_loop>` or `<completeness_contract>`: required for debugging, implementation, or risky fixes.
- `<grounding_rules>` or `<citation_rules>`: required for review, research, or anything that could drift into unsupported claims.

## When to Add Blocks

- **Coding or debugging**: add `completeness_contract`, `verification_loop`, and `missing_context_gating`.
- **Review or adversarial review**: add `grounding_rules`, `structured_output_contract`, and `dig_deeper_nudge` (note: built-in `review` and `adversarial-review` subcommands already include their own review contracts).
- **Research or recommendation tasks**: add `research_mode` and `citation_rules`.
- **Write-capable tasks**: add `action_safety` so Codex stays narrow and avoids unrelated refactors.
- **Follow-up runs (`--resume-last`)**: send only the delta instruction instead of restating the whole prompt unless the direction changed materially.

## References

- Reusable XML blocks: [references/prompt-blocks.md](references/prompt-blocks.md)
- End-to-end templates: [references/codex-prompt-recipes.md](references/codex-prompt-recipes.md)
- Common failure modes to avoid: [references/codex-prompt-antipatterns.md](references/codex-prompt-antipatterns.md)
