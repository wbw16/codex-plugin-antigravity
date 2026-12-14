import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { collectReviewContext, getWorkingTreeState } from "../scripts/lib/git.mjs";

function repo(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "review-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  execFileSync("git", ["init", "-q"], { cwd });
  return cwd;
}

test("non-ASCII, newline and whitespace paths survive Git collection", t => {
  const cwd = repo(t);
  const name = " 说明\n文档.md ";
  fs.writeFileSync(path.join(cwd, name), "中文内容");
  assert.deepEqual(getWorkingTreeState(cwd).untracked, [name]);
  assert.match(collectReviewContext(cwd, { mode: "working-tree" }).content, /中文内容/);
  execFileSync("git", ["add", "--", name], { cwd });
  assert.deepEqual(getWorkingTreeState(cwd).staged, [name]);
});

test("self-collect mode omits file bodies for both the file count and byte limits", t => {
  const cwd = repo(t);
  fs.writeFileSync(path.join(cwd, "sample"), "MARKER".repeat(100));
  for (const options of [{ maxInlineFiles: 0 }, { maxInlineDiffBytes: 500 }]) {
    const context = collectReviewContext(cwd, { mode: "working-tree" }, options);
    assert.equal(context.inputMode, "self-collect");
    assert.doesNotMatch(context.content, /MARKER/);
    assert.match(context.content, /sample/);
  }
});
