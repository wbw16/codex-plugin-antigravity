import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { sendBrokerShutdown } from "../scripts/lib/broker-lifecycle.mjs";
import { terminateProcessTree } from "../scripts/lib/process.mjs";

const cli = fileURLToPath(new URL("../scripts/codex-companion.mjs", import.meta.url));
function fixture(t, mode = "normal") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-"));
  const cwd = path.join(dir, "repo");
  fs.mkdirSync(cwd);
  execFileSync("git", ["init", "-q"], { cwd });
  fs.writeFileSync(path.join(cwd, "new.txt"), "sample");
  const binary = path.join(dir, "codex");
  fs.writeFileSync(binary, '#!/bin/sh\nexec node "$FAKE_CODEX" "$@"\n');
  fs.chmodSync(binary, 0o755);
  const env = {
    ...process.env, HOME: dir, TMPDIR: dir, PATH: dir + path.delimiter + process.env.PATH,
    FAKE_CODEX: fileURLToPath(new URL("fake-codex.mjs", import.meta.url)),
    FAKE_LOG: path.join(dir, "rpc.log"), FAKE_MODE: mode,
    CODEX_COMPANION_DATA: dir, CODEX_COMPANION_RPC_TIMEOUT_MS: "1500",
    CODEX_COMPANION_IDLE_TIMEOUT_MS: "3500"
  };
  delete env.CODEX_COMPANION_APP_SERVER_ENDPOINT;
  t.after(async () => {
    for (const root of [path.join(dir, "state"), path.join(dir, "codex-companion")]) {
      if (!fs.existsSync(root)) continue;
      for (const name of fs.readdirSync(root)) {
        const file = path.join(root, name, "broker.json");
        if (fs.existsSync(file)) {
          const session = JSON.parse(fs.readFileSync(file, "utf8"));
          await sendBrokerShutdown(session.endpoint);
          if (session.pid) terminateProcessTree(session.pid);
        }
      }
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  function raw(...args) {
    const p = spawnSync(process.execPath, [cli, ...args], { env, cwd, encoding: "utf8", timeout: 6500 });
    assert.ifError(p.error);
    return p;
  }
  const run = (command, ...args) => raw(command, "--json", ...args);
  function json(...args) {
    const p = run(...args);
    assert.equal(p.status, 0, p.stderr);
    return JSON.parse(p.stdout);
  }
  const calls = () => fs.readFileSync(env.FAKE_LOG, "utf8").trim().split("\n").map(line => JSON.parse(line));
  return { run, raw, json, calls, env };
}

test("broker reports a lost app-server after turn/start and persists the failure", t => {
  const { run, json } = fixture(t, "disconnect");
  const p = run("task", "sample");
  assert.equal(p.status, 1);
  assert.match(p.stderr, /closed|disconnected|exited/i);
  assert.equal(json("status").latestFinished.status, "failed");
});

test("silent turn times out and leaves a readable job result", t => {
  const { run, json, env } = fixture(t, "silent");
  env.CODEX_COMPANION_IDLE_TIMEOUT_MS = "450";
  assert.match(run("task", "sample").stderr, /No Codex activity/);
  assert.match(json("result").job.errorMessage, /450 ms/);
});

test("a missing handshake times out", t => {
  const { run, env } = fixture(t, "no-handshake");
  env.CODEX_COMPANION_RPC_TIMEOUT_MS = "400";
  assert.match(run("task", "test").stderr, /initialize timed out/);
});

test("non-retryable error without turn/completed ends the job", t => {
  const { run } = fixture(t, "error");
  assert.match(run("task", "test").stderr, /provider failed/);
});

for (const cmd of ["review", "task"]) {
  test(cmd + " can finish from an explicit final item if turn/completed is missing", t => {
    const { json } = fixture(t, "no-end");
    const output = json(cmd, ...(cmd === "task" ? ["sample"] : []));
    assert.equal(output.rawOutput ?? output.codex.stdout, "OK");
  });
}

test("discover all pages and validate the effective thread model", t => {
  const { json, run, calls } = fixture(t);
  assert.deepEqual(json("models").models[1].efforts, ["low", "max", "ultra"]);
  const p = run("task", "--effort", "medium", "test");
  assert.match(p.stderr, /low, max, ultra/);
  assert(!calls().some(c => c.method === "turn/start"));
  assert.equal(json("task", "--wait", "--service-tier", "fast", "--effort", "ULTRA", "test").rawOutput, "OK");
  assert.equal(calls().findLast(c => c.method === "thread/start").params.serviceTier, "fast");
  assert.equal(calls().findLast(c => c.method === "turn/start").params.effort, "ultra");
  json("task", "--resume-last", "--effort", "max", "continue");
  assert.equal(calls().findLast(c => c.method === "thread/resume").params.sandbox, "read-only");
});

test("older servers without model/list still receive the requested effort", t => {
  const { json } = fixture(t, "legacy");
  assert.equal(json("task", "--effort", "max", "test").rawOutput, "OK");
});

for (const cmd of ["task", "review", "adversarial-review"]) {
  test(cmd + " detaches and stores the finished result", t => {
    const { json, calls } = fixture(t, "delayed");
    const job = json(cmd, "--background", ...(cmd === "task" ? ["test"] : []));
    assert.equal(job.status, "queued");
    const snapshot = json("status", job.jobId, "--wait", "--poll-interval-ms", "100", "--timeout-ms", "5000");
    assert.equal(snapshot.job.status, "completed", JSON.stringify(snapshot));
    assert.match(json("result", job.jobId).storedJob.rendered, /OK/);
    assert.equal(calls().find(c => c.method === "thread/start").params.sandbox, "read-only");
  });
}

test("a killed worker no longer blocks status or future tasks", t => {
  const { json } = fixture(t, "silent");
  const { jobId } = json("task", "--background", "sample");
  const { job } = json("status", jobId);
  process.kill(job.pid, "SIGKILL");
  const final = json("status", jobId, "--wait", "--poll-interval-ms", "100", "--timeout-ms", "2000");
  assert.equal(final.job.status, "failed");
  assert.match(json("result", jobId).job.errorMessage, /worker exited/);
});

test("cancel interrupts an ongoing review and records cancellation", t => {
  const { json, run } = fixture(t, "silent");
  const { jobId } = json("review", "--background");
  const snapshot = json("status", jobId, "--wait", "--timeout-ms", "1500");
  assert.equal(snapshot.waitTimedOut, true);
  assert.ok(snapshot.job.turnId);
  assert.match(run("result", jobId).stderr, /still running/);
  assert.equal(json("cancel", jobId).turnInterrupted, true);
  assert.equal(json("result", jobId).job.status, "cancelled");
});

test("retryable errors allow a normal final response and prompt flags stay literal", t => {
  const { json, calls } = fixture(t, "retry");
  const prompt = "Explain --write and --effort without editing";
  assert.equal(json("task", "--", prompt).rawOutput, "OK");
  assert.equal(calls().find(c => c.method === "thread/start").params.sandbox, "read-only");
  assert.equal(calls().find(c => c.method === "turn/start").params.input[0].text, prompt);
});

test("foreground stderr gives the caller a recovery ID without changing the answer", t => {
  const { raw, json } = fixture(t);
  const p = raw("task", "Explain --write without editing");
  assert.equal(p.stdout, "OK\n", p.stderr);
  const [, id] = p.stderr.match(/Job ID: (task-\S+)/);
  assert.equal(json("result", id).storedJob.result.rawOutput, "OK");
  assert.equal(json("status", id).job.write, false);
});
