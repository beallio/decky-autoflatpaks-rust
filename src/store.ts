import type { Rpc } from "./api";
import {
  completionText, due, installationLabel, labels, matchPackages, message, packageKey, updatesLabel, updatingLabel,
  type Action, type Installation, type Operation, type Package, type Settings, type Unused, type Update
} from "./model";

interface Job {
  key: string;
  label: string;
  run: () => Promise<Action>;
}
interface ManualJob extends Job {
  id: string;
  action: Operation;
  name: string;
}
interface State {
  settings: Settings | null;
  busy: string;
  progress: { current: number; total: number } | null;
  error: string;
  warning: string;
  packages: Package[] | null;
  updates: Update[] | null;
  queue: ManualJob[];
  failures: string[];
  completed: number;
}
export function createStore(api: Rpc, notify: (body: string, prefs: Pick<Settings, "showToast" | "playSound">) => void) {
  let state: State = {
    settings: null, busy: "", progress: null, error: "", warning: "", packages: null, updates: null, queue: [], failures: [], completed: 0
  };
  const subscribers = new Set<() => void>();
  function patch(change: Partial<State>) {
    state = { ...state, ...change };
    subscribers.forEach(update => update());
  }
  function toast(text: string) {
    notify(text, state.settings ?? { showToast: true, playSound: true });
  }
  async function run(label: string, work: () => Promise<void>, onError?: (text: string) => void) {
    if (state.busy) return;
    patch({ busy: label, error: "" });
    try {
      await work();
    } catch (error) {
      patch({ error: message(error) });
      onError?.(message(error));
    } finally {
      patch({ busy: "" });
    }
  }

  let saved: Settings;
  let writes = Promise.resolve();
  let intervalTimer: number | undefined;
  let pendingInterval: (() => void) | undefined;
  function save(change: Partial<Settings>) {
    if (!state.settings) return;
    patch({ settings: { ...state.settings, ...change } });
    function persist() {
      writes = writes.then(async () => {
        try {
          saved = await api.save(change);
        } catch (error) {
          const settings = { ...state.settings! };
          for (const key of Object.keys(change) as (keyof Settings)[]) {
            if (settings[key] === change[key]) Object.assign(settings, { [key]: saved[key] });
          }
          patch({ settings, error: `Could not save settings: ${message(error)}` });
        }
      });
    }
    if (change.updateInterval !== undefined) {
      clearTimeout(intervalTimer);
      pendingInterval = persist;
      intervalTimer = window.setTimeout(() => {
        pendingInterval = undefined;
        persist();
      }, 350);
    } else persist();
  }
  function loadSettings() {
    return run("Loading settings", async () => {
      saved = await api.settings();
      patch({ settings: saved });
    }, toast);
  }
  async function catalog() {
    const { packages, degraded, warning } = await api.packages();
    patch({ packages, warning: warning || (degraded ? "Remote catalog unavailable. Showing installed packages only." : "") });
    return packages;
  }
  async function transactions() {
    const updates = await api.updates();
    patch({ updates });
    return updates;
  }
  async function reload() {
    patch({ busy: "Loading packages" });
    const results = await Promise.allSettled([catalog(), transactions()]);
    const errors = results.flatMap(result => result.status === "rejected" ? [message(result.reason)] : []);
    if (errors.length) patch({ error: errors.join("\n") });
  }

  async function process(jobs: Job[], manual = false) {
    if (!jobs.length) return;
    const failures: string[] = [];
    patch({ failures: [] });
    try {
      for (const [i, job] of jobs.entries()) {
        patch({ busy: `Working ${i + 1} of ${jobs.length}: ${job.label}`, progress: { current: i + 1, total: jobs.length } });
        try {
          const result = await job.run();
          if (!result.ok) failures.push(`${job.label}: ${result.message}`);
        } catch (error) {
          failures.push(`${job.label}: ${message(error)}`);
        }
      }
    } finally {
      patch({ failures, progress: null, completed: state.completed + 1, ...(manual && { queue: [] }) });
      toast(completionText(jobs.length, failures.length));
      await reload();
    }
  }
  // A hold and a manual update can be queued in either order.
  const changedMasks = new Map<string, boolean>();
  function toggle(action: Operation, p: Package) {
    if (state.busy || !state.settings) return;
    const installation = p.installation ?? state.settings.installLocation;
    const id = packageKey(p, installation);
    const key = `${action}:${id}`;
    if (state.queue.some(job => job.key === key)) {
      patch({ queue: state.queue.filter(job => job.key !== key) });
      return;
    }
    const name = `${p.name} (${installationLabel[installation]} · ${p.ref})`;
    const job: ManualJob = {
      action, name, id, key, label: `${labels[action]} ${p.name} (${installationLabel[installation]})`,
      async run() {
        switch (action) {
          case "install": return api.install(p.ref, p.kind, p.origin, installation, state.settings!.appDataLocation);
          case "uninstall": return api.uninstall(p.ref, p.kind, installation, false);
          case "update": return api.update(p.application, p.arch, p.branch, p.origin, installation, changedMasks.get(id) ?? p.masked);
          case "mask": case "unmask": {
            const result = await api[action](p.ref, installation);
            if (result.ok) changedMasks.set(id, action === "mask");
            return result;
          }
        }
      }
    };
    patch({ queue: [...state.queue, job] });
  }
  function apply() {
    return run("Applying changes", async () => {
      changedMasks.clear();
      await process(state.queue, true);
    });
  }
  async function batch(rows: (Update | Unused)[]) {
    if (!rows.length) return;
    let matches = matchPackages(rows, state.packages ?? []);
    // Another program, such as Discover, can change packages after the last load.
    if (matches.includes(undefined)) matches = matchPackages(rows, await catalog());
    await process(rows.map((row, index) => {
      const { application, installation, branch } = row;
      const p = matches[index];
      const remove = !("op" in row) || row.op === "r";
      const action = remove ? "uninstall" : "update";
      return {
        key: `${action}:${installation}:${p?.kind}:${p?.ref ?? `${application}/${branch}`}`,
        label: `${labels[action]} ${p?.name || application} (${installationLabel[installation]})`,
        async run() {
          if (remove) {
            if (!p) throw new Error("Could not identify a unique installed package.");
            return api.uninstall(p.ref, p.kind, installation, true);
          }
          if (p?.masked || p?.parent_masked) throw new Error("Updates are held.");
          return api.update(application, p?.arch ?? null, branch, row.remote, installation, false);
        }
      };
    }));
  }

  let startup = true;
  let retryAt = 0;
  function check(mode: "manual" | "all" | "scheduled") {
    return run(mode === "all" ? "Updating packages" : "Checking", async () => {
      const updates = await transactions();
      const n = updates.length;
      if (mode !== "manual") {
        retryAt = 0;
        save({ lastCheckTimestamp: Date.now() });
      }
      if (mode === "manual") toast(updatesLabel(n));
      else if (mode === "all") await batch(updates);
      else if (n && state.settings!.unattendedUpgradesEnabled) {
        toast(updatingLabel(n));
        await batch(updates);
      } else if (n) toast(updatesLabel(n));
    }, text => {
      if (mode === "scheduled") retryAt = Date.now() + 15 * 60000;
      else toast(text);
    });
  }
  async function tick() {
    if (state.busy || !state.settings) return;
    const checkNow = due(state.settings, Date.now(), startup, retryAt);
    startup = false;
    if (checkNow) await check("scheduled");
  }
  function start() {
    void loadSettings();
    let timer: number;
    const first = window.setTimeout(() => {
      void tick();
      timer = window.setInterval(tick, 60000);
    }, 30000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      clearTimeout(intervalTimer);
      pendingInterval?.();
      pendingInterval = undefined;
    };
  }

  function unused(show: (rows: Unused[]) => void) {
    return run("Searching for unused packages", async () => show(await api.unused()));
  }
  function clean(confirmed: Unused[]) {
    return run("Checking unused packages", async () => {
      const key = (row: Unused) => `${row.installation}:${row.application}/${row.branch}`;
      const allowed = new Set(confirmed.map(key));
      await batch((await api.unused()).filter(row => allowed.has(key(row))));
    });
  }
  function maintenance(label: string, task: () => void | Promise<void>, report: (text: string) => void) {
    return run("Checking running apps", async () => {
      const running = await api.running();
      if (running.length) throw new Error(`Close these apps first and keep them closed:\n${running.join("\n")}`);
      patch({ busy: label });
      await task();
    }, report);
  }
  function repair(installation: Installation, dryRun: boolean, report: (text: string) => void) {
    return maintenance(dryRun ? "Checking installation" : "Repairing", async () => {
      const result = await api.repair(installation, dryRun);
      if (!result.ok) throw new Error(result.message);
      report(result.message || "Done");
      if (!dryRun) await reload();
    }, report);
  }
  function migrate(source: string, destination: string, report: (text: string) => void) {
    return maintenance("Moving app data", async () => {
      const apps = await api.appData(source);
      if (!apps.length) return report("No app data to move.");
      await process(apps.map(app => ({
        key: `move:${source}:${destination}:${app}`, label: `Moving app data for ${app}`,
        run: () => api.migrate(app, source, destination)
      })));
    }, report);
  }
  return {
    snapshot: () => state,
    subscribe(update: () => void) {
      subscribers.add(update);
      return () => { subscribers.delete(update); };
    },
    start, tick, loadSettings, save, toggle, apply, check, unused, clean, repair, migrate,
    clearFailures: () => patch({ failures: [] }),
    clearError: (error: string) => { if (state.error === error) patch({ error: "" }); },
    prepare: (confirm: () => void, report: (text: string) => void) => maintenance("Checking running apps", confirm, report),
    refresh: () => run("Loading packages", reload)
  };
}
