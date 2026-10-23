/**
 * Sandbox Code Execution Service
 * ================================
 * Uses Judge0 CE (self-hosted or RapidAPI) as the sandboxed execution backend.
 * No candidate code ever runs directly on the Express process.
 *
 * Environment variables required:
 *   JUDGE0_API_URL   - e.g. https://judge0-ce.p.rapidapi.com  OR http://localhost:2358
 *   JUDGE0_API_KEY   - RapidAPI key (omit for self-hosted without auth)
 *   JUDGE0_API_HOST  - RapidAPI host header (omit for self-hosted)
 *
 * Judge0 Language IDs (CE stable):
 *   Python 3  → 71
 *   JavaScript (Node.js 18) → 93
 *   Java 17   → 91  (or 62 for older builds)
 *   C++ 17    → 54
 */

import axios from "axios";

const JUDGE0_URL = process.env.JUDGE0_API_URL || "https://judge0-ce.p.rapidapi.com";
const JUDGE0_KEY = process.env.JUDGE0_API_KEY || "";
const JUDGE0_HOST = process.env.JUDGE0_API_HOST || "judge0-ce.p.rapidapi.com";

// Default resource caps (overridable per question)
const DEFAULT_CPU_TIMEOUT_S = 5;
const DEFAULT_MEMORY_LIMIT_KB = 256 * 1024; // 256 MB

/** Maps candidate language identifiers to Judge0 language IDs */
const LANGUAGE_ID_MAP = {
  python: 71,
  javascript: 93,
  java: 91,
  cpp: 54,
};

/**
 * Builds axios headers for Judge0 API calls.
 */
function judge0Headers() {
  const headers = {
    "Content-Type": "application/json",
    "X-RapidAPI-Key": JUDGE0_KEY,
    "X-RapidAPI-Host": JUDGE0_HOST,
  };
  // For self-hosted Judge0 without RapidAPI, omit auth headers
  if (!JUDGE0_KEY) {
    delete headers["X-RapidAPI-Key"];
    delete headers["X-RapidAPI-Host"];
  }
  return headers;
}

/**
 * Submits a code solution to Judge0 and polls until a terminal result is returned.
 *
 * @param {object} opts
 * @param {string} opts.code         - Source code to execute
 * @param {string} opts.language     - "python" | "javascript" | "java" | "cpp"
 * @param {string} opts.stdin        - Input string for the program
 * @param {string} opts.expectedOutput - Expected output for result comparison (optional)
 * @param {number} opts.timeLimitS   - CPU time limit in seconds (default 5)
 * @param {number} opts.memoryLimitKB - Memory limit in KB (default 262144)
 * @returns {object} { status, stdout, stderr, time, memory, passed }
 */
export async function executeCode({
  code,
  language,
  stdin = "",
  expectedOutput = null,
  timeLimitS = DEFAULT_CPU_TIMEOUT_S,
  memoryLimitKB = DEFAULT_MEMORY_LIMIT_KB,
}) {
  const languageId = LANGUAGE_ID_MAP[language?.toLowerCase()];
  if (!languageId) {
    return {
      status: "error",
      error: `Unsupported language: ${language}. Supported: python, javascript, java, cpp`,
    };
  }

  if (!JUDGE0_URL) {
    return buildSandboxUnavailableResponse();
  }

  try {
    // Step 1: Create submission
    const submitRes = await axios.post(
      `${JUDGE0_URL}/submissions?base64_encoded=false&wait=false`,
      {
        source_code: code,
        language_id: languageId,
        stdin,
        expected_output: expectedOutput,
        cpu_time_limit: timeLimitS,
        memory_limit: memoryLimitKB,
      },
      { headers: judge0Headers(), timeout: 10000 }
    );

    const token = submitRes.data?.token;
    if (!token) {
      return { status: "error", error: "Judge0 did not return a submission token." };
    }

    // Step 2: Poll for result (max 20 attempts × 500ms = 10s)
    const MAX_POLLS = 20;
    const POLL_INTERVAL_MS = 500;

    for (let i = 0; i < MAX_POLLS; i++) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

      const pollRes = await axios.get(
        `${JUDGE0_URL}/submissions/${token}?base64_encoded=false`,
        { headers: judge0Headers(), timeout: 8000 }
      );

      const data = pollRes.data;
      const statusId = data.status?.id;

      // Status IDs: 1=In Queue, 2=Processing, 3=Accepted, 4=WA, 5=TLE, 6=CE, 7=SIGSEGV, 11=RE, 12=MLE, 13=Internal Error
      if (statusId <= 2) continue; // Still running

      const stdout = (data.stdout || "").trim();
      const stderr = (data.stderr || data.compile_output || "").trim();
      const timeTakenMs = Math.round((parseFloat(data.time) || 0) * 1000);
      const memoryKB = data.memory || 0;

      let passed = false;
      if (expectedOutput !== null) {
        passed = normalizeOutput(stdout) === normalizeOutput(expectedOutput);
      }

      return {
        status: mapJudge0Status(statusId),
        statusId,
        stdout,
        stderr,
        timeTakenMs,
        memoryKB,
        passed,
      };
    }

    return { status: "timeout", error: "Execution timed out waiting for Judge0 response." };
  } catch (err) {
    if (err.code === "ECONNREFUSED" || err.code === "ENOTFOUND") {
      return buildSandboxUnavailableResponse();
    }
    return { status: "error", error: `Judge0 API error: ${err.message}` };
  }
}

/**
 * Runs code against multiple test cases and returns per-case results.
 * @param {object} opts
 * @returns {Array} Array of per-test-case results
 */
export async function runAgainstTestCases({
  code,
  language,
  testCases,         // [{ input, output }]
  timeLimitS,
  memoryLimitKB,
}) {
  const results = [];
  for (const tc of testCases) {
    const result = await executeCode({
      code,
      language,
      stdin: tc.input || "",
      expectedOutput: tc.output,
      timeLimitS,
      memoryLimitKB,
    });
    results.push(result);
  }
  return results;
}

/** Normalizes output for comparison (trim trailing whitespace per line) */
function normalizeOutput(str) {
  return (str || "")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

/** Maps Judge0 status IDs to human-readable strings */
function mapJudge0Status(id) {
  const map = {
    3: "accepted",
    4: "wrong_answer",
    5: "time_limit_exceeded",
    6: "compilation_error",
    7: "runtime_error",
    8: "runtime_error",
    9: "runtime_error",
    10: "runtime_error",
    11: "runtime_error",
    12: "memory_limit_exceeded",
    13: "internal_error",
  };
  return map[id] || "error";
}

/** Returns a safe response when Judge0 is not configured */
function buildSandboxUnavailableResponse() {
  return {
    status: "sandbox_unavailable",
    error:
      "Code execution sandbox is not configured. Set JUDGE0_API_URL and JUDGE0_API_KEY in server/.env. " +
      "Self-host Judge0 CE (https://github.com/judge0/judge0) or use the RapidAPI hosted version.",
    sandboxAvailable: false,
  };
}

/**
 * Checks if the Judge0 sandbox is reachable.
 * Returns { available: boolean, message: string }
 */
export async function checkSandboxHealth() {
  if (!JUDGE0_URL || !JUDGE0_KEY && !JUDGE0_URL.startsWith("http://localhost")) {
    return {
      available: false,
      message: "JUDGE0_API_URL not configured. Set environment variables to enable code execution.",
    };
  }
  try {
    await axios.get(`${JUDGE0_URL}/about`, {
      headers: judge0Headers(),
      timeout: 4000,
    });
    return { available: true, message: "Judge0 sandbox is reachable." };
  } catch {
    return {
      available: false,
      message: "Judge0 sandbox is unreachable. Verify JUDGE0_API_URL and credentials.",
    };
  }
}
