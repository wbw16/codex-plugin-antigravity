// Modified by wbw16 for Google Antigravity (adapted from openai/codex-plugin-cc).
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { resolveWorkspaceRoot } from "./workspace.mjs";

const JOBS_DIR_NAME = "jobs";
const MAX_JOBS = 50;

export function resolveStateDir(cwd) {
  const workspaceRoot = resolveWorkspaceRoot(cwd);
  let canonicalWorkspaceRoot = workspaceRoot;
  try {
    canonicalWorkspaceRoot = fs.realpathSync.native(workspaceRoot);
  } catch {
    canonicalWorkspaceRoot = workspaceRoot;
  }

  const slugSource = path.basename(workspaceRoot) || "workspace";
  const slug = slugSource.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "workspace";
  const hash = createHash("sha256").update(canonicalWorkspaceRoot).digest("hex").slice(0, 16);
  const dataDir = process.env.CODEX_COMPANION_DATA || path.join(os.homedir(), ".gemini", "codex-companion");
  return path.join(dataDir, "state", `${slug}-${hash}`);
}

export function resolveJobsDir(cwd) {
  return path.join(resolveStateDir(cwd), JOBS_DIR_NAME);
}

export function ensureStateDir(cwd) {
  fs.mkdirSync(resolveJobsDir(cwd), { recursive: true, mode: 0o700 });
}

function active(job) {
  return job.status === "queued" || job.status === "running";
}

// Per-job files are the source of truth. Concurrent workers never rewrite a shared index.
export function listJobs(cwd) {
  const dir = resolveJobsDir(cwd);
  if (!fs.existsSync(dir)) return [];
  const jobs = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    let job;
    try {
      job = readJobFile(path.join(dir, name));
    } catch (error) {
      if (error.code === "ENOENT") continue; // Concurrent pruning.
      throw error;
    }
    if (active(job) && Number.isInteger(job.pid) && job.pid > 0) {
      try {
        process.kill(job.pid, 0);
      } catch (error) {
        if (error.code === "ESRCH") {
          // Re-read after checking the process. It may have finished normally.
          job = readJobFile(path.join(dir, name));
          if (active(job)) {
            job = { ...job, status: "failed", phase: "failed", pid: null,
              completedAt: new Date().toISOString(), errorMessage: "Codex worker exited without recording a result." };
            writeRecord(cwd, job.id, job);
          }
        }
      }
    }
    const { request, rendered, result, ...summary } = job;
    jobs.push(summary);
  }
  return jobs;
}

function pruneFinishedJobs(cwd) {
  const finished = listJobs(cwd).filter(job => !active(job))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const job of finished.slice(MAX_JOBS)) {
    fs.rmSync(resolveJobFile(cwd, job.id), { force: true });
    fs.rmSync(resolveJobLogFile(cwd, job.id), { force: true });
  }
}

export function generateJobId(prefix = "job") {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

function writeRecord(cwd, jobId, payload) {
  ensureStateDir(cwd);
  const jobFile = resolveJobFile(cwd, jobId);
  const temp = `${jobFile}.${process.pid}.tmp`;
  const record = { ...payload, updatedAt: new Date().toISOString() };
  fs.writeFileSync(temp, JSON.stringify(record) + "\n", { mode: 0o600 });
  fs.renameSync(temp, jobFile);
  return jobFile;
}

export function writeJobFile(cwd, jobId, payload) {
  const file = writeRecord(cwd, jobId, payload);
  if (!active(payload)) pruneFinishedJobs(cwd);
  return file;
}

export function readJobFile(jobFile) {
  return JSON.parse(fs.readFileSync(jobFile, "utf8"));
}

export function resolveJobLogFile(cwd, jobId) {
  ensureStateDir(cwd);
  return path.join(resolveJobsDir(cwd), `${jobId}.log`);
}

export function resolveJobFile(cwd, jobId) {
  ensureStateDir(cwd);
  return path.join(resolveJobsDir(cwd), `${jobId}.json`);
}
