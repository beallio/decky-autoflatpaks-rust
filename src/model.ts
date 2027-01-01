export type Installation = "user" | "system";
export interface Package {
  ref: string;
  kind: "app" | "runtime";
  application: string;
  arch: string;
  branch: string;
  origin: string;
  name: string;
  description: string;
  version: string;
  installed_size: number;
  download_size: number;
  installed: boolean;
  installation: Installation | null;
  updateable: boolean;
  masked: boolean;
  parent: string | null;
  parent_masked: boolean;
  eol: string | null;
}
export interface Unused {
  name: string;
  application: string;
  branch: string;
  installation: Installation;
}
export interface Update extends Unused {
  op: "i" | "u" | "r";
  remote: string;
  download_size: number;
  partial: boolean;
}
export type Action = { ok: true; message: string } | { ok: false; code: "not_authorized" | "failed"; message: string };
export interface Settings {
  showToast: boolean;
  playSound: boolean;
  checkOnBootEnabled: boolean;
  unattendedUpgradesEnabled: boolean;
  aggressiveEnabled: boolean;
  updateInterval: number;
  lastCheckTimestamp: number;
  appDataLocation: string;
  installLocation: Installation;
}
export interface LogEntry { time_ms: number; message: string; installation: Installation }
export type Operation = "mask" | "unmask" | "install" | "uninstall" | "update";
export const labels = { mask: "Hold", unmask: "Release", install: "Install", uninstall: "Uninstall", update: "Update" };
export const installationLabel = { user: "User", system: "System" };
export const packageKey = (p: Package, target: Installation) => `${p.installation ?? target}:${p.kind}:${p.ref}`;
export const packageSize = (p: Package) => p.installed ? p.installed_size : p.download_size;
export function size(bytes: number) {
  if (!bytes) return "Size unknown";
  const power = Math.min(5, Math.floor(Math.log10(bytes) / 3));
  return `${Number((bytes / 1000 ** power).toFixed(1))} ${["B", "kB", "MB", "GB", "TB", "PB"][power]}`;
}
export const updatesLabel = (n: number) => `${n} update${n === 1 ? "" : "s"} available`;
export const updatingLabel = (n: number) => `Updating ${n} package${n === 1 ? "" : "s"}...`;
export const message = (e: unknown) => e instanceof Error ? e.message : String(e);

export interface Filters {
  search: string;
  type: "all" | Package["kind"];
  status: "all" | "installed" | "notinstalled" | "queued" | "updateable";
  mask: "all" | "masked" | "unmasked";
  sort: "a2z" | "z2a" | "largest" | "smallest";
}
export const defaults: Filters = { search: "", type: "app", status: "installed", mask: "all", sort: "a2z" };

const collator = new Intl.Collator(undefined, { sensitivity: "base" });
export function browse(packages: Package[], f: Filters, aggressive: boolean, queued: Set<string>, target: Installation) {
  const search = f.search.toLowerCase();
  return packages.filter(p => {
    if (f.type !== "all" && f.type !== p.kind) return false;
    if (f.status === "installed" && !p.installed || f.status === "notinstalled" && p.installed ||
        f.status === "updateable" && !p.updateable || f.status === "queued" && !queued.has(packageKey(p, target))) return false;
    if (f.mask !== "all" && (p.masked || p.parent_masked) !== (f.mask === "masked")) return false;
    if (aggressive && (p.eol !== null || /\.(BaseApp|BaseExtension|Debug|Sources)/.test(p.application))) return false;
    return !search || p.name.toLowerCase().includes(search) || p.description.toLowerCase().includes(search) ||
      p.ref.toLowerCase().includes(search) || p.origin.toLowerCase().includes(search);
  }).sort((a, b) => {
    switch (f.sort) {
      case "largest": return packageSize(b) - packageSize(a);
      case "smallest": return packageSize(a) - packageSize(b);
      case "z2a": return collator.compare(b.name, a.name);
      case "a2z": return collator.compare(a.name, b.name);
    }
  });
}

// Transactions lack architecture. Never guess between multiple installed references.
export function matchPackages(rows: (Update | Unused)[], packages: Package[]) {
  const wanted = new Set(rows.map(r => r.application));
  const candidates = new Map<string, Package[]>();
  for (const p of packages) {
    if (!wanted.has(p.application)) continue;
    const list = candidates.get(p.application);
    if (list) list.push(p);
    else candidates.set(p.application, [p]);
  }
  return rows.map(r => {
    const matches = candidates.get(r.application)?.filter(p => p.branch === r.branch &&
      (!("remote" in r) || !r.remote || r.remote === p.origin) &&
      (p.installation === r.installation || ("op" in r && r.op === "i" && !p.installed)));
    return matches?.length === 1 ? matches[0] : undefined;
  });
}

interface Interval { days: number; hours: number; minutes: number }
export function splitInterval(total: number): Interval {
  return { days: Math.floor(total / 1440), hours: Math.floor(total / 60) % 24, minutes: total % 60 };
}
export function intervalText(interval: Interval) {
  return Object.entries(interval).filter(([, n]) => n > 0)
    .map(([unit, n]) => `${n} ${n === 1 ? unit.slice(0, -1) : unit}`).join(" ");
}
export function completionText(total: number, failed: number) {
  if (failed) return `${total - failed} of ${total} changes completed, ${failed} failed`;
  return total === 1 ? "1 change completed" : `All ${total} changes completed`;
}
export function joinInterval({ days, hours, minutes }: Interval) {
  return Math.max(5, days * 1440 + hours * 60 + minutes);
}
export function due(settings: Settings, now: number, startup: boolean, retryAt: number) {
  if (retryAt) return now >= retryAt;
  return (startup && settings.checkOnBootEnabled) || now - settings.lastCheckTimestamp >= settings.updateInterval * 60000;
}
