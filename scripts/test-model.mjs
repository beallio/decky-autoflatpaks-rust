import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const bundle = await build({
  absWorkingDir: fileURLToPath(new URL("../", import.meta.url)),
  stdin: { contents: 'export * from "./src/model"; export * from "./src/store";', resolveDir: fileURLToPath(new URL("../", import.meta.url)) },
  bundle: true, write: false, format: "esm", platform: "neutral", target: "es2020"
});
const { browse, defaults, packageKey, splitInterval, joinInterval, intervalText, completionText, due, updatesLabel, updatingLabel, matchPackages, createStore } =
  await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

function pkg(name, extra = {}) {
  const application = `org.${name}`;
  return {
    name, application, kind: "app", ref: `${application}/x86_64/stable`, arch: "x86_64", branch: "stable", origin: "flathub",
    description: "Music player", installed: true, installation: "user", installed_size: 500, download_size: 100,
    updateable: true, masked: false, parent_masked: false, eol: null, ...extra
  };
}
const a = pkg("A");
const b = pkg("B", { parent_masked: true, updateable: false, installed_size: 200 });
const c = pkg("C", { installed: false, installation: null, installed_size: 1000, download_size: 10, updateable: false });
const d = pkg("D", { installed: false, installation: null, updateable: false });
const runtime = pkg("A.Debug", { kind: "runtime" });
const packages = [b, a, c, d, runtime];
const select = (filter, aggressive = false, rows = packages) => browse(rows, { ...defaults, ...filter }, aggressive,
  new Set([packageKey(b, "user")]), "user");

test("filters combine, including inherited holds and the installation of queued items", () => {
  assert.deepEqual(select({}), [a, b]);
  assert.deepEqual(select({ type: "runtime" }), [runtime]);
  assert.deepEqual(select({ status: "queued" }, false, [b, { ...b, installation: "system" }]), [b]);
  assert.deepEqual(select({ status: "updateable" }), [a]);
  assert.deepEqual(select({ mask: "masked" }), [b]);
  for (const search of ["ORG.a", "mUSic", "FlAtHuB", "X86_64"]) {
    assert.deepEqual(select({ search, mask: "unmasked" }), [a]);
  }
  assert.deepEqual(select({ search: ".*" }), []);
});

test("aggressive hiding is opt-in and leaves translations visible", () => {
  const locale = pkg("A.Locale");
  const rows = [locale, runtime, pkg("B.BaseApp"), pkg("C.BaseExtension"), pkg("A.Sources"), pkg("Old", { eol: "obsolete" })];
  assert.equal(select({ type: "all" }, false, rows).length, rows.length);
  assert.deepEqual(select({ type: "all" }, true, rows), [locale]);
});

test("size uses download bytes only for packages not installed", () => {
  assert.deepEqual(select({ sort: "z2a" }), [b, a]);
  assert.deepEqual(select({ sort: "largest" }), [a, b]);
  assert.deepEqual(select({ sort: "smallest" }), [b, a]);
  assert.deepEqual(select({ status: "notinstalled", sort: "largest" }), [d, c]);
  assert.deepEqual(select({ status: "notinstalled", sort: "smallest" }), [c, d]);
});

test("interval respects a five-minute minimum and day boundaries", () => {
  assert.deepEqual(splitInterval(1505), { days: 1, hours: 1, minutes: 5 });
  assert.equal(joinInterval(splitInterval(0)), 5);
  for (const minutes of [5, 55, 60, 720, 1440, 44635]) assert.equal(joinInterval(splitInterval(minutes)), minutes);
});
test("interval text drops empty units and uses natural plurals", () => {
  assert.equal(intervalText(splitInterval(720)), "12 hours");
  assert.equal(intervalText(splitInterval(1505)), "1 day 1 hour 5 minutes");
  assert.equal(intervalText(splitInterval(1445)), "1 day 5 minutes");
});
test("completion text distinguishes success, partial and total failure", () => {
  assert.equal(completionText(1, 0), "1 change completed");
  assert.equal(completionText(2, 0), "All 2 changes completed");
  assert.equal(completionText(3, 1), "2 of 3 changes completed, 1 failed");
  assert.equal(completionText(1, 1), "0 of 1 changes completed, 1 failed");
});
const settings = { updateInterval: 5, lastCheckTimestamp: 100, installLocation: "user", checkOnBootEnabled: true };
test("startup, elapsed time and the retry deadline", () => {
  assert.equal(due(settings, 100, true, 0), true);
  assert.equal(due({ ...settings, checkOnBootEnabled: false }, 100, true, 0), false);
  assert.equal(due(settings, 300099, false, 0), false);
  assert.equal(due(settings, 300100, false, 0), true);
  assert.equal(due(settings, 300100, true, 900000), false);
  assert.equal(due(settings, 900000, false, 900000), true);
});
test("notification grammar includes zero", () => {
  assert.equal(updatesLabel(0), "0 updates available");
  assert.equal(updatesLabel(1), "1 update available");
  assert.equal(updatesLabel(2), "2 updates available");
  assert.equal(updatingLabel(1), "Updating 1 package...");
  assert.equal(updatingLabel(2), "Updating 2 packages...");
});

const update = { name: a.name, application: a.application, installation: "user", branch: "stable", remote: "flathub", op: "u" };
test("matching checks branch, remote and installation, without guessing an architecture", () => {
  const other = [{ ...a, installation: "system" }, { ...a, branch: "beta" }, { ...a, origin: "other" }];
  assert.deepEqual(matchPackages([update], [...other, a]), [a]);
  assert.deepEqual(matchPackages([update], other), [undefined]);
  assert.deepEqual(matchPackages([update], [a, { ...a, arch: "i386" }]), [undefined]);
  assert.deepEqual(matchPackages([{ ...update, op: "i", application: c.application }], packages), [c]);
});

const ok = { ok: true, message: "Done" };
async function fixture(overrides) {
  const toasts = [];
  const store = createStore({
    settings: async () => settings, save: async patch => ({ ...settings, ...patch }),
    packages: async () => ({ packages }), updates: async () => [update], ...overrides
  }, body => toasts.push(body));
  await store.loadSettings();
  return { store, toasts };
}
test("a refusal and a thrown RPC do not block later jobs or leave stale buttons", async () => {
  const calls = [];
  const { store, toasts } = await fixture({
    mask: async ref => { calls.push(ref); return { ok: false, message: "Configure not allowed for user" }; },
    uninstall: async ref => { calls.push(ref); throw new Error("Lost connection"); },
    install: async ref => { calls.push(ref); return ok; }
  });
  store.toggle("mask", a);
  store.toggle("uninstall", b);
  store.toggle("install", c);
  await store.apply();
  assert.deepEqual(calls, [a.ref, b.ref, c.ref]);
  assert.deepEqual(toasts, ["1 of 3 changes completed, 2 failed"]);
  assert.deepEqual(store.snapshot().failures, ["Hold A (User): Configure not allowed for user", "Uninstall B (User): Lost connection"]);
  store.clearFailures();
  assert.deepEqual(store.snapshot().failures, []);
  assert.equal(store.snapshot().busy, "");
  assert.deepEqual(store.snapshot().queue, []);
});
test("progress advances even after a failed change and clears on completion", async () => {
  const seen = [];
  const { store } = await fixture({
    mask: async () => {
      seen.push(store.snapshot().progress);
      if (seen.length === 1) throw new Error("Disconnected");
      return ok;
    }
  });
  store.toggle("mask", a);
  store.toggle("mask", b);
  await store.apply();
  assert.deepEqual(seen, [{ current: 1, total: 2 }, { current: 2, total: 2 }]);
  assert.equal(store.snapshot().progress, null);
});
test("Update All and cleanup keep the manual queue and use scoped operations", async () => {
  const calls = [];
  const { store } = await fixture({
    update: async (...args) => { calls.push(args); return ok; }, unused: async () => [b],
    uninstall: async (...args) => { calls.push(args); return ok; }
  });
  store.toggle("install", c);
  const manual = store.snapshot().queue;
  await store.check("all");
  await store.clean([b]);
  assert.equal(store.snapshot().queue, manual);
  assert.deepEqual(calls, [[a.application, a.arch, a.branch, a.origin, "user", false], [b.ref, b.kind, "user", true]]);
});
test("cleanup finds a package that another program installed after the last load", async () => {
  const calls = [];
  let installed = [a];
  const { store } = await fixture({
    packages: async () => ({ packages: installed }), unused: async () => [b],
    uninstall: async (...args) => { calls.push(args); return ok; }
  });
  await store.refresh();
  installed = [a, b];
  await store.clean([b]);
  assert.deepEqual(calls, [[b.ref, b.kind, "user", true]]);
  assert.deepEqual(store.snapshot().failures, []);
});
test("the queue distinguishes installation and kind, and an update preserves a newly applied hold", async () => {
  const masks = [];
  const { store } = await fixture({
    mask: async () => ok,
    update: async (...args) => { masks.push(args.at(-1)); return ok; }
  });
  const system = { ...a, installation: "system" };
  const runtime = { ...a, kind: "runtime" };
  store.toggle("mask", a);
  store.toggle("mask", system);
  store.toggle("mask", runtime);
  store.toggle("mask", system);
  store.toggle("mask", runtime);
  store.toggle("update", a);
  assert.equal(store.snapshot().queue.length, 2);
  await store.apply();
  assert.deepEqual(masks, [true]);
});
test("automatic checks cannot interrupt manual work", async () => {
  let checks = 0;
  let finish;
  const { store } = await fixture({
    updates: async () => { checks++; return []; },
    mask: () => new Promise(resolve => { finish = resolve; })
  });
  store.toggle("mask", a);
  const pending = store.apply();
  await store.tick();
  assert.equal(checks, 0);
  finish(ok);
  await pending;
  assert.equal(checks, 1);
});
test("failed checks stay silent and do not retry on the next tick", async () => {
  let calls = 0;
  const { store, toasts } = await fixture({ updates: async () => { calls++; throw new Error("Offline"); } });
  await store.tick();
  await store.tick();
  assert.equal(calls, 1);
  assert.deepEqual(toasts, []);
  assert.equal(store.snapshot().busy, "");
  assert.equal(store.snapshot().settings.lastCheckTimestamp, settings.lastCheckTimestamp);
});
test("maintenance fails closed on running apps and query errors", async () => {
  const results = [];
  for (const running of [async () => ["A", "B"], async () => { throw new Error("Cannot inspect apps"); }]) {
    const { store } = await fixture({ running });
    await store.repair("system", false, text => results.push(text));
    await store.migrate("home", "/external", text => results.push(text));
  }
  assert.deepEqual(results, ["Close these apps first and keep them closed:\nA\nB", "Close these apps first and keep them closed:\nA\nB", "Cannot inspect apps", "Cannot inspect apps"]);
});
