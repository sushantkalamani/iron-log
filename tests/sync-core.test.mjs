// Tests for the pure sync core embedded in index.html.
// Run: node tests/sync-core.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("// === SYNC CORE START ===");
const end = html.indexOf("// === SYNC CORE END ===");
assert.ok(start >= 0 && end > start, "sync core markers present");
const core = html.slice(start, end);
const { parseRepoSpec, mergeSessions, mergePlans, mergeTombstones, plansHash, syncHash } =
  new Function(core + "; return {parseRepoSpec,mergeSessions,mergePlans,mergeTombstones,plansHash,syncHash};")();

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok -", name); };
const sess = (id, date, extra = {}) => ({
  id, date, type: "Legs",
  exercises: [{ name: "Leg Press", target: "", sets: [{ w: 50, reps: 10 }], note: "" }],
  ...extra,
});

// --- repo spec ---
test("parseRepoSpec defaults branch to main", () => {
  assert.deepEqual(parseRepoSpec("sushantkalamani/iron-log-data"),
    { owner: "sushantkalamani", repo: "iron-log-data", branch: "main" });
});
test("parseRepoSpec supports test branch", () => {
  assert.equal(parseRepoSpec("sushantkalamani/iron-log-data@sync-test").branch, "sync-test");
});
test("parseRepoSpec rejects junk", () => {
  assert.equal(parseRepoSpec("not a repo"), null);
  assert.equal(parseRepoSpec(""), null);
});

// --- first-sync safety ---
test("first sync: empty remote never removes local sessions", () => {
  const local = [sess("a", "2026-12-20"), sess("b", "2026-12-22")];
  const { sessions } = mergeSessions(local, [], []);
  assert.equal(sessions.length, 2);
});
test("first sync: local history uploads unchanged (ids preserved)", () => {
  const local = [sess("a", "2025-10-07"), sess("b", "2026-07-22")];
  const { sessions } = mergeSessions(local, [], []);
  assert.deepEqual(sessions.map(s => s.id), ["a", "b"]);
});
test("union merge keeps sessions from both sides", () => {
  const { sessions } = mergeSessions([sess("a", "2026-12-20")], [sess("b", "2026-12-21")], []);
  assert.deepEqual(sessions.map(s => s.id), ["a", "b"]);
});
test("invalid remote sessions are ignored, local kept", () => {
  const { sessions } = mergeSessions([sess("a", "2026-12-20")],
    [{ id: "x" }, null, { id: "y", date: "nope", type: "Legs", exercises: [] }], []);
  assert.deepEqual(sessions.map(s => s.id), ["a"]);
});

// --- edits / conflicts ---
test("newer updatedAt wins for same id", () => {
  const local = [sess("a", "2026-12-20", { updatedAt: "2026-12-20T10:00:00Z" })];
  const remoteEdit = sess("a", "2026-12-20", { updatedAt: "2026-12-21T10:00:00Z" });
  remoteEdit.exercises[0].sets[0].w = 60;
  const { sessions } = mergeSessions(local, [remoteEdit], []);
  assert.equal(sessions[0].exercises[0].sets[0].w, 60);
});
test("local wins ties (device data never silently replaced)", () => {
  const local = [sess("a", "2026-12-20")];
  const remote = [sess("a", "2026-12-20")];
  remote[0].exercises[0].sets[0].w = 999;
  const { sessions } = mergeSessions(local, remote, []);
  assert.equal(sessions[0].exercises[0].sets[0].w, 50);
});

// --- tombstones ---
test("tombstone removes remote copy of locally deleted session", () => {
  const { sessions } = mergeSessions([], [sess("a", "2026-12-20")],
    [{ id: "a", deletedAt: "2026-12-25T00:00:00Z" }]);
  assert.equal(sessions.length, 0);
});
test("session edited after deletion survives tombstone", () => {
  const s = sess("a", "2026-12-20", { updatedAt: "2026-12-26T00:00:00Z" });
  const { sessions, tombstones } = mergeSessions([s], [],
    [{ id: "a", deletedAt: "2026-12-25T00:00:00Z" }]);
  assert.equal(sessions.length, 1);
  assert.equal(tombstones.length, 0);
});
test("mergeTombstones keeps latest per id", () => {
  const t = mergeTombstones(
    [{ id: "a", deletedAt: "2026-01-01T00:00:00Z" }],
    [{ id: "a", deletedAt: "2026-02-01T00:00:00Z" }, { id: "b", deletedAt: "2026-01-15T00:00:00Z" }]);
  assert.equal(t.find(x => x.id === "a").deletedAt, "2026-02-01T00:00:00Z");
  assert.equal(t.length, 2);
});

// --- seed dedupe ---
test("identical seed copy dedupes against synced copy", () => {
  const seedCopy = sess("seed-new-id", "2025-10-07"); // no updatedAt
  const synced = sess("real-id", "2025-10-07", { updatedAt: "2026-08-01T00:00:00Z" });
  const { sessions } = mergeSessions([seedCopy], [synced], []);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].id, "real-id");
});
test("two stamped identical workouts are both kept", () => {
  const a = sess("a", "2026-12-20", { updatedAt: "2026-12-20T10:00:00Z" });
  const b = sess("b", "2026-12-20", { updatedAt: "2026-12-20T18:00:00Z" });
  const { sessions } = mergeSessions([a, b], [], []);
  assert.equal(sessions.length, 2);
});

// --- plans / routine ---
const plan = (id, name, ex = "Squat", extra = {}) =>
  ({ id, name, color: "#2A9D8F", exercises: [{ name: ex, target: "3x10" }], ...extra });

test("routine pull: newer revision accepted when local clean", () => {
  const local = [plan("p1", "Legs")];
  const meta = { plansRevision: 3, plansHash: plansHash(local) };
  const remote = { revision: 4, plans: [plan("p1", "Legs", "Hack Squat")] };
  const r = mergePlans(local, remote, meta);
  assert.equal(r.acceptedRemote, true);
  assert.equal(r.plans[0].exercises[0].name, "Hack Squat");
  assert.equal(r.revision, 4);
});
test("routine pull: same/older revision ignored", () => {
  const local = [plan("p1", "Legs")];
  const meta = { plansRevision: 4, plansHash: plansHash(local) };
  const r = mergePlans(local, { revision: 4, plans: [plan("p1", "Legs", "Other")] }, meta);
  assert.equal(r.acceptedRemote, false);
  assert.equal(r.plans[0].exercises[0].name, "Squat");
});
test("both sides edited routine: newer plan wins per day", () => {
  const local = [plan("p1", "Legs", "Local Squat", { updatedAt: "2026-12-26T10:00:00Z" }),
                 plan("p2", "Push", "Bench", { updatedAt: "2026-12-20T10:00:00Z" })];
  const meta = { plansRevision: 3, plansHash: "stale-hash" };
  const remote = { revision: 4, plans: [
    plan("p1", "Legs", "Remote Squat", { updatedAt: "2026-12-25T10:00:00Z" }),
    plan("p2", "Push", "Incline Bench", { updatedAt: "2026-12-26T12:00:00Z" }),
  ]};
  const r = mergePlans(local, remote, meta);
  assert.equal(r.plans.find(p => p.id === "p1").exercises[0].name, "Local Squat");
  assert.equal(r.plans.find(p => p.id === "p2").exercises[0].name, "Incline Bench");
});
test("deleted day tombstone respected in merge", () => {
  const local = [plan("p1", "Legs", "Squat", { updatedAt: "2026-12-20T10:00:00Z" })];
  const meta = { plansRevision: 3, plansHash: "stale" };
  const remote = { revision: 4, plans: [plan("p2", "Push", "Bench")],
    deletedPlans: [{ id: "p1", name: "Legs", deletedAt: "2026-12-25T00:00:00Z" }] };
  const r = mergePlans(local, remote, meta);
  assert.deepEqual(r.plans.map(p => p.id), ["p2"]);
});
test("empty remote plans never wipe local routine", () => {
  const local = [plan("p1", "Legs")];
  assert.equal(mergePlans(local, { revision: 9, plans: [] }, {}).plans.length, 1);
  assert.equal(mergePlans(local, null, {}).plans.length, 1);
});

// --- hash ---
test("hash is stable and content-sensitive", () => {
  assert.equal(syncHash([{ a: 1, b: 2 }]), syncHash([{ b: 2, a: 1 }]));
  assert.notEqual(syncHash([{ a: 1 }]), syncHash([{ a: 2 }]));
});

console.log(`\n${passed} tests passed`);
