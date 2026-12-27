// Integration tests: syncNow/pullRoutine against a mock GitHub Contents API.
// Run: node tests/sync-integration.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("// ================= GitHub sync");
const end = html.indexOf("// ================= Days");
assert.ok(start >= 0 && end > start);
const moduleCode = html.slice(start, end);

function makeWorld({ localSessions, localPlans, remote = {}, failFetch = false, staleMetaReads = 0 }) {
  const files = new Map(); // path -> {obj, sha}
  let shaCounter = 0;
  for (const [path, obj] of Object.entries(remote)) {
    files.set(path, { obj: structuredClone(obj), sha: "sha" + (++shaCounter) });
  }
  const writes = []; const gets = [];
  const storeData = new Map();
  const state = {
    sessions: structuredClone(localSessions),
    plans: structuredClone(localPlans),
    draft: { editingId: null, type: null, exercises: [] },
    sync: { token: "test-token", repo: "sushantkalamani/iron-log-data@sync-test" },
    syncMeta: {}, tombstones: [], deletedPlans: [],
  };
  const statusEl = { textContent: "", style: {} };
  const ctx = {
    console, setTimeout, clearTimeout, TextEncoder, TextDecoder, btoa, atob,
    state,
    SESS_KEY: "sess", PLANS_KEY: "plans", SYNC_KEY: "sync", SYNC_META_KEY: "meta",
    TOMB_KEY: "tomb", DELETED_PLANS_KEY: "delplans", BACKUP_KEY: "backups",
    store: {
      get: k => storeData.has(k) ? structuredClone(storeData.get(k)) : null,
      set: (k, v) => storeData.set(k, structuredClone(v)),
    },
    $: () => statusEl,
    uid: () => "uid" + Math.random().toString(36).slice(2, 8),
    renderChips() {}, renderHistory() {}, renderStats() {}, renderDays() {},
    draftHasData: () => false, planByName: n => state.plans.find(p => p.name === n),
    loadTemplate() {}, noticeSheet() {}, toast() {},
    defaultPlans: () => [{ name: "Legs", color: "#2A9D8F", exercises: [{ name: "Leg Press", target: "3x10" }] }],
    fetch: async (url, opts = {}) => {
      if (failFetch) throw new Error("network down");
      const path = decodeURIComponent(url.split("/contents/")[1].split("?")[0]);
      const method = opts.method || "GET";
      const respond = (status, body) => ({
        ok: status >= 200 && status < 300, status,
        headers: { get: () => null },
        json: async () => body,
      });
      if (method === "GET") { gets.push(path);
        if (path === "data/meta.json" && staleMetaReads > 0 && files.has(path)) {
          staleMetaReads--;
          const stale = { version: 1, years: [], sessionCount: 0, sessionsHash: "stale", plansRevision: 0, tombstones: [] };
          return respond(200, { sha: "stale-sha",
            content: Buffer.from(JSON.stringify(stale), "utf8").toString("base64") });
        }
        const f = files.get(path);
        if (!f) return respond(404, { message: "Not Found" });
        return respond(200, {
          sha: f.sha,
          content: Buffer.from(JSON.stringify(f.obj), "utf8").toString("base64"),
        });
      }
      if (method === "PUT") {
        const body = JSON.parse(opts.body);
        const existing = files.get(path);
        if (existing && body.sha !== existing.sha) return respond(409, { message: "conflict" });
        if (!existing && body.sha) return respond(422, { message: "sha for new file" });
        const obj = JSON.parse(Buffer.from(body.content, "base64").toString("utf8"));
        const sha = "sha" + (++shaCounter);
        files.set(path, { obj, sha });
        writes.push(path);
        return respond(existing ? 200 : 201, { content: { sha } });
      }
      return respond(405, {});
    },
  };
  vm.createContext(ctx);
  vm.runInContext(moduleCode, ctx);
  return { ctx, state, files, writes, gets, storeData, statusEl };
}

const sess = (id, date, w = 50) => ({
  id, date, type: "Legs",
  exercises: [{ name: "Leg Press", target: "", sets: [{ w, reps: 10 }], note: "" }],
});
const legsPlan = (ex = "Leg Press") =>
  [{ id: "p1", name: "Legs", color: "#2A9D8F", exercises: [{ name: ex, target: "3x10" }] }];

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok -", name); };

await test("first sync uploads local history, verifies, local ids preserved", async () => {
  const w = makeWorld({
    localSessions: [sess("a", "2025-10-07"), sess("b", "2026-12-20")],
    localPlans: legsPlan(),
  });
  await w.ctx.syncNow(true);
  assert.equal(w.state.syncMeta.verified, true);
  assert.equal(w.state.syncMeta.sessionCount, 2);
  assert.equal(w.state.sessions.map(s => s.id).join(","), "a,b");
  assert.equal(w.files.get("data/sessions-2025.json").obj.sessions.length, 1);
  assert.equal(w.files.get("data/sessions-2026.json").obj.sessions.length, 1);
  assert.equal(w.files.get("data/meta.json").obj.sessionCount, 2);
  assert.match(w.statusEl.textContent, /verified/);
  // pre-sync snapshot taken
  assert.ok((w.storeData.get("backups") || []).length >= 1);
});

await test("second sync with no changes writes nothing", async () => {
  const w = makeWorld({ localSessions: [sess("a", "2026-12-20")], localPlans: legsPlan() });
  await w.ctx.syncNow(true);
  const firstWrites = w.writes.length;
  assert.ok(firstWrites > 0);
  await w.ctx.syncNow(true);
  assert.equal(w.writes.length, firstWrites, "no redundant commits");
});

await test("new local workout syncs up; remote-only session merges down", async () => {
  const w = makeWorld({ localSessions: [sess("a", "2026-12-20")], localPlans: legsPlan() });
  await w.ctx.syncNow(true);
  // Muse/other device adds a session remotely
  const remoteFile = w.files.get("data/sessions-2026.json");
  remoteFile.obj.sessions.push(sess("remote1", "2026-12-21"));
  remoteFile.sha = "sha-remote";
  const meta = w.files.get("data/meta.json");
  meta.obj.sessionCount = 2; meta.sha = "sha-meta2";
  // user logs locally
  w.state.sessions.push(sess("local1", "2026-12-22"));
  await w.ctx.syncNow(true);
  assert.equal(w.state.sessions.map(s => s.id).join(","), "a,remote1,local1");
  assert.equal(w.files.get("data/meta.json").obj.sessionCount, 3);
});

await test("Muse routine edit pulls in on sync, history untouched", async () => {
  const w = makeWorld({ localSessions: [sess("a", "2026-12-20")], localPlans: legsPlan() });
  await w.ctx.syncNow(true);
  const plans = w.files.get("data/plans.json");
  plans.obj.revision += 1;
  plans.obj.updatedBy = "muse";
  plans.obj.plans[0].exercises[0].name = "Hack Squat";
  plans.obj.plans[0].updatedAt = new Date().toISOString();
  plans.sha = "sha-plans2";
  await w.ctx.syncNow(false);
  assert.equal(w.state.plans[0].exercises[0].name, "Hack Squat");
  assert.equal(w.state.sessions.length, 1);
});

await test("pullRoutine applies Muse edit; refuses when local routine dirty", async () => {
  const w = makeWorld({ localSessions: [sess("a", "2026-12-20")], localPlans: legsPlan() });
  await w.ctx.syncNow(true);
  const plans = w.files.get("data/plans.json");
  plans.obj.revision += 1;
  plans.obj.plans[0].exercises[0].name = "Hack Squat";
  plans.sha = "sha-plans2";
  await w.ctx.pullRoutine(true);
  assert.equal(w.state.plans[0].exercises[0].name, "Hack Squat");
  // now local dirty + another remote edit
  w.state.plans[0].exercises[0].name = "My Edit";
  plans.obj.revision += 1;
  plans.obj.plans[0].exercises[0].name = "Muse Edit 2";
  plans.sha = "sha-plans3";
  await w.ctx.pullRoutine(true);
  assert.equal(w.state.plans[0].exercises[0].name, "My Edit", "local edit not clobbered");
  assert.match(w.statusEl.textContent, /unsynced routine changes/);
});

await test("offline failure keeps local data, marks dirty, no crash", async () => {
  const w = makeWorld({
    localSessions: [sess("a", "2026-12-20")], localPlans: legsPlan(), failFetch: true,
  });
  await w.ctx.syncNow(true);
  assert.equal(w.state.sessions.length, 1);
  assert.equal(w.state.syncMeta.dirty, true);
  assert.match(w.statusEl.textContent, /local data is safe/);
});

await test("deleted session stays deleted after sync (tombstone)", async () => {
  const w = makeWorld({
    localSessions: [sess("a", "2026-12-20"), sess("b", "2026-12-21")],
    localPlans: legsPlan(),
  });
  await w.ctx.syncNow(true);
  w.ctx.recordTombstone("b");
  w.state.sessions = w.state.sessions.filter(s => s.id !== "b");
  await w.ctx.syncNow(true);
  assert.equal(w.state.sessions.map(s => s.id).join(","), "a");
  assert.equal(w.files.get("data/meta.json").obj.sessionCount, 1);
  assert.equal(w.files.get("data/meta.json").obj.tombstones.length, 1);
  // stale remote copy reappears (other device) -> still deleted
  const f = w.files.get("data/sessions-2026.json");
  f.obj.sessions.push(sess("b", "2026-12-21")); f.sha = "sha-stale";
  await w.ctx.syncNow(true);
  assert.equal(w.state.sessions.map(s => s.id).join(","), "a");
});

console.log(`\n${passed} integration tests passed`);

await test("stale meta read after write does not fail verification", async () => {
  const w = makeWorld({ localSessions: [sess("a", "2026-12-20")], localPlans: legsPlan(),
    staleMetaReads: 2 });
  await w.ctx.syncNow(true);
  assert.equal(w.state.syncMeta.verified, true);
  assert.match(w.statusEl.textContent, /verified/);
});
console.log(`\n${passed} integration tests passed (incl. stale-read)`);

await test("background sync with no changes skips session file fetches", async () => {
  const w = makeWorld({ localSessions: [sess("a", "2026-12-20")], localPlans: legsPlan() });
  await w.ctx.syncNow(true);
  w.gets.length = 0; w.writes.length = 0;
  await w.ctx.syncNow(false);
  assert.equal(w.writes.length, 0);
  assert.equal(w.gets.filter(g => g.includes("sessions-")).length, 0,
    "no session files fetched when nothing changed");
  assert.match(w.statusEl.textContent, /verified/);
});
console.log(`\n${passed} integration tests passed (final)`);
