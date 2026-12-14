// Optional integration test. Only synthetic Git content and a loopback provider are used.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { sendBrokerShutdown } from "../scripts/lib/broker-lifecycle.mjs";
import { terminateProcessTree } from "../scripts/lib/process.mjs";

const exec = promisify(execFile);
const cli = fileURLToPath(new URL("../scripts/codex-companion.mjs", import.meta.url));
function respond(res, text) {
  const response = { id: "resp_1", object: "response", status: "in_progress", output: [] };
  const item = { id: "msg_1", type: "message", role: "assistant", phase: "final_answer", status: "completed",
    content: [{ type: "output_text", text, annotations: [] }] };
  const events = [
    { type: "response.created", response },
    { type: "response.output_item.added", output_index: 0, item: { ...item, status: "in_progress", content: [] } },
    { type: "response.output_text.delta", item_id: item.id, output_index: 0, content_index: 0, delta: text },
    { type: "response.output_item.done", output_index: 0, item },
    { type: "response.completed", response: { ...response, status: "completed", output: [item] } }
  ];
  res.setHeader("Content-Type", "text/event-stream");
  res.end(events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""));
}

test("real Codex app-server with local Responses fixture", { skip: process.env.TEST_CODEX_CLI !== "1" }, async t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "agy-cli-")));
  const cwd = path.join(dir, "repo");
  const home = path.join(dir, "home");
  fs.mkdirSync(cwd);
  fs.mkdirSync(home);
  const env = { HOME: home, CODEX_HOME: home, CODEX_COMPANION_DATA: dir, TMPDIR: dir, PATH: process.env.PATH,
    CODEX_COMPANION_IDLE_TIMEOUT_MS: "10000", CODEX_COMPANION_RPC_TIMEOUT_MS: "10000" };
  const options = { cwd, env, timeout: 20000 };
  let answer = "OK";
  const server = http.createServer((req, res) => {
    req.resume();
    if (req.url === "/v1/responses") respond(res, answer);
    else res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    const state = path.join(dir, "state");
    if (fs.existsSync(state)) {
      for (const entry of fs.readdirSync(state)) {
        const file = path.join(state, entry, "broker.json");
        if (fs.existsSync(file)) {
          const session = JSON.parse(fs.readFileSync(file, "utf8"));
          await sendBrokerShutdown(session.endpoint);
          if (session.pid) terminateProcessTree(session.pid);
        }
      }
    }
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  fs.writeFileSync(path.join(home, "config.toml"), `model_provider = "localtest"
model = "gpt-6.2-sol"
[model_providers.localtest]
name = "localtest"
base_url = "http://127.0.0.1:${server.address().port}/v1"
wire_api = "responses"
stream_max_retries = 0
request_max_retries = 0
[projects."${cwd}"]
trust_level = "trusted"
`);
  const git = (...args) => exec("git", args, options);
  const run = async (...args) => JSON.parse((await exec(process.execPath, [cli, ...args, "--json"], options)).stdout);
  t.diagnostic((await exec("codex", ["--version"], options)).stdout.trim());
  await git("init", "-q");
  fs.writeFileSync(path.join(cwd, "file.txt"), "initial");
  await git("add", "file.txt");
  await git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-m", "init");
  fs.writeFileSync(path.join(cwd, "file.txt"), "modified");
  const task = await run("task", "--fresh", "--effort", "max", "sample");
  assert.equal(task.rawOutput, "OK");
  const resumed = await run("task", "--resume-last", "--effort", "ultra", "continue");
  assert.equal(resumed.threadId, task.threadId);
  assert.equal(resumed.rawOutput, "OK");
  answer = JSON.stringify({ findings: [], overall_correctness: "patch is correct", overall_explanation: "OK", overall_confidence_score: 1 });
  const { jobId } = await run("review", "--background");
  assert.ok(jobId);
  const status = await run("status", jobId, "--wait", "--poll-interval-ms", "200", "--timeout-ms", "13000");
  assert.equal(status.job.status, "completed", JSON.stringify(status));
  assert.equal((await run("result", jobId)).storedJob.result.codex.stdout, "OK");
  answer = JSON.stringify({ verdict: "approve", summary: "OK", findings: [], next_steps: [] });
  assert.equal((await run("adversarial-review")).result.summary, "OK");
});
