#!/usr/bin/env node
import fs from "node:fs";
import readline from "node:readline";

if (process.argv[2] !== "app-server" || process.argv.includes("--help")) {
  console.log("codex-cli fixture");
  process.exit(0);
}
const mode = process.env.FAKE_MODE;
const send = (obj) => console.log(JSON.stringify(obj));
const threadId = "fixture-thread";
const turn = { id: "fixture-turn", status: "inProgress" };
const event = (method, params) => send({ method, params: { threadId, turnId: turn.id, ...params } });
const input = readline.createInterface({ input: process.stdin });
for await (const line of input) {
  const { id, method, params } = JSON.parse(line);
  if (id == null) continue;
  fs.appendFileSync(process.env.FAKE_LOG, line + "\n");
  const reply = (result) => send({ id, result });
  switch (method) {
    case "initialize":
      if (mode !== "no-handshake") reply({});
      break;
    case "model/list":
      if (mode === "legacy") send({ id, error: { code: -32601, message: "unknown method" } });
      else if (!params.cursor) reply({ data: [{ model: "other" }], nextCursor: "next" });
      else reply({ data: [{ model: "fixture", isDefault: true, defaultReasoningEffort: "low",
        supportedReasoningEfforts: ["low", "max", "ultra"].map(reasoningEffort => ({ reasoningEffort })),
        serviceTiers: [{ id: "fast" }] }] });
      break;
    case "thread/start":
    case "thread/resume":
      reply({ thread: { id: threadId }, model: params.model ?? "fixture" });
      break;
    case "turn/start":
    case "review/start": {
      const review = method === "review/start";
      reply({ turn, ...(review && { reviewThreadId: threadId }) });
      event("turn/started", { turn });
      if (mode === "disconnect") setTimeout(() => process.exit(0), 50);
      if (mode === "disconnect" || mode === "silent") break;
      if (mode === "delayed") await new Promise(resolve => setTimeout(resolve, 600));
      if (mode === "retry") {
        event("error", { error: { message: "transient" }, willRetry: true });
      }
      if (mode === "error") {
        event("error", { error: { message: "provider failed" }, willRetry: false });
        break;
      }
      const text = params.outputSchema ? JSON.stringify({ verdict: "approve", summary: "OK", findings: [], next_steps: [] }) : "OK";
      const item = review ? { type: "exitedReviewMode", review: "OK" } : { type: "agentMessage", phase: "final_answer", text };
      event("item/completed", { item });
      if (mode === "no-end") break;
      event("turn/completed", { turn: { ...turn, status: "completed" } });
      break;
    }
    default: reply({});
  }
}
