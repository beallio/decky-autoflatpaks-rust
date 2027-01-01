import { ConfirmModal, DialogButton, Dropdown, Field, Focusable, showModal, TextField } from "@decky/ui";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FaDownload, FaEye, FaEyeSlash, FaSyncAlt, FaTrash } from "react-icons/fa";
import { store, useStore } from "./api";
import {
  browse, installationLabel, labels, packageKey, packageSize, size,
  type Filters, type Operation, type Package
} from "./model";
import { Lines, Status } from "./SettingsPage";

const statuses = { all: "All", installed: "Installed", notinstalled: "Not installed", queued: "Queued", updateable: "Updates available" };
const filters = [
  ["type", "Type", { all: "All", app: "App", runtime: "Runtime" }],
  ["status", "Status", statuses],
  ["mask", "Hold", { all: "All", masked: "Held", unmasked: "Not held" }],
  ["sort", "Sort", { a2z: "Name (A to Z)", z2a: "Name (Z to A)", largest: "Size (largest)", smallest: "Size (smallest)" }]
] as const;
interface FilterProps { value: Filters; change: (f: Filters) => void }
function Options({ value, change }: FilterProps) {
  const [current, setCurrent] = useState(value);
  const pending = useRef<{ timer: number; value: Filters }>();
  useEffect(() => () => {
    if (pending.current) {
      clearTimeout(pending.current.timer);
      change(pending.current.value);
    }
  }, [change]);
  function update(patch: Partial<Filters>) {
    const next = { ...current, ...patch };
    setCurrent(next);
    clearTimeout(pending.current?.timer);
    pending.current = undefined;
    if (patch.search === undefined) return change(next);
    const timer = window.setTimeout(() => {
      pending.current = undefined;
      change(next);
    }, 200);
    pending.current = { timer, value: next };
  }
  return <Focusable style={{ maxHeight: "70vh", overflowY: "auto" }}>
    <TextField label="Search" value={current.search} bShowClearAction bAlwaysShowClearAction
      onChange={event => update({ search: event.target.value })} />
    <Focusable flow-children="grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 12, alignItems: "end" }}>
      {filters.map(([key, label, options]) => <Field key={key} label={label} padding="compact" childrenLayout="below" childrenContainerWidth="max">
        <Dropdown menuLabel={label} selectedOption={current[key]} rgOptions={Object.entries(options).map(([data, label]) => ({ data, label }))}
          onChange={({ data }) => update({ [key]: data })} />
      </Field>)}
    </Focusable>
  </Focusable>;
}

export function PagedList<T>({ rows, render, resetKey }: {
  rows: T[]; render: (row: T, i: number) => ReactNode; resetKey?: string;
}) {
  const [limit, setLimit] = useState(100);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setLimit(100);
    container.current?.scrollTo(0, 0);
  }, [resetKey]);
  const visible = useMemo(() => rows.slice(0, limit).map(render), [rows, limit, render]);
  function more() {
    if (limit < rows.length) setLimit(limit + 100);
  }
  return <Focusable ref={container} style={{ overflowY: "auto", minHeight: 0, flex: 1, padding: "4px 8px",
    marginTop: 8, borderTop: "1px solid rgba(255,255,255,0.08)" }}
    onScroll={({ currentTarget: el }) => { if (el.scrollHeight - el.scrollTop - el.clientHeight < 700) more(); }}
    onFocus={({ currentTarget: el, target }) => {
      const last = el.lastElementChild;
      if (last && last.getBoundingClientRect().bottom - target.getBoundingClientRect().bottom < 700) more();
    }}>
    {visible}
  </Focusable>;
}

const rowHeight = 58;
const rowStep = rowHeight + 6;
const windowStep = 25;
// The full catalog has about 19000 rows. Mount only those near the screen: focus moves get slow with thousands.
function PackageList({ rows, render, resetKey }: { rows: Package[]; render: (p: Package) => ReactNode; resetKey: string }) {
  const [start, setStart] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    container.current?.scrollTo(0, 0);
    setStart(0);
  }, [resetKey]);
  const first = Math.min(start, Math.max(0, Math.ceil(rows.length / windowStep) - 1) * windowStep);
  const last = Math.min(rows.length, first + windowStep * 4);
  const visible = useMemo(() => rows.slice(first, last).map(render), [rows, first, last, render]);
  // A long touch scroll can unmount the focused row: continue from a row on screen.
  const hadFocus = useRef(false);
  useLayoutEffect(() => {
    const el = container.current;
    if (!hadFocus.current || !el || el.ownerDocument.activeElement !== el.ownerDocument.body) return;
    el.querySelectorAll(".af-package")[Math.ceil(el.scrollTop / rowStep) - first]
      ?.querySelector("button")?.focus({ preventScroll: true });
  }, [first]);
  return <Focusable ref={container} style={{ overflowY: "auto", minHeight: 0, flex: 1, padding: "0 8px",
    marginTop: 8, borderTop: "1px solid rgba(255,255,255,0.08)", overflowAnchor: "none" }}
    onScroll={({ currentTarget: el }) => {
      if (el !== container.current) return;
      hadFocus.current = el.contains(el.ownerDocument.activeElement);
      setStart(Math.max(0, Math.floor(el.scrollTop / rowStep / windowStep) - 1) * windowStep);
    }}>
    <div style={{ height: first * rowStep }} />
    {visible}
    <div style={{ height: (rows.length - last) * rowStep }} />
  </Focusable>;
}

function details(p: Package) {
  const lines = [
    `Installed size: ${size(p.installed_size)}`, `Download size: ${size(p.download_size)}`,
    `Version: ${p.version || "Unknown"}`, `Package ID: ${p.kind}/${p.ref}`, `Source: ${p.origin}`,
    `Installation: ${p.installation ? installationLabel[p.installation] : "Not installed"}`, p.description
  ];
  if (p.eol !== null) lines.push(`End of life: ${p.eol}`);
  if (p.parent_masked) lines.push(`Release the hold on ${p.parent} to allow updates.`);
  if (p.installation === "system") lines.push("System-wide holds need administrator rights.");
  showModal(<ConfirmModal bAlertDialog bAllowFullSize strTitle={p.name}><Lines lines={lines} /></ConfirmModal>);
}

const holdColor = "var(--gpColor-Yellow, #ffc53d)";
const installColor = "var(--gpColor-Green, #59bf40)";
const colors = { mask: holdColor, unmask: holdColor, update: installColor, install: installColor, uninstall: "var(--gpColor-Red, #de3618)" };
// Not inline: Steam's own focus colors must win on the focused button.
const queuedCss = [["mask", holdColor], ["install", installColor], ["uninstall", colors.uninstall]].map(([name, color]) =>
  `button.DialogButton.af-queued-${name}:not(:focus):not(.gpfocus) { background: color-mix(in srgb, ${color} 35%, #171d25); }`).join("\n");
const ellipsis = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 } as const;
const metadata = { whiteSpace: "nowrap", flexShrink: 0 } as const;
interface RowProps {
  p: Package;
  queuedMask: boolean;
  queuedUpdate: boolean;
  queuedInstall: boolean;
  disabled: boolean;
  toggle: typeof store.toggle;
}
const PackageRow = memo(function PackageRow({ p, queuedMask, queuedUpdate, queuedInstall, disabled, toggle }: RowProps) {
  const hold = p.masked ? "unmask" : "mask";
  const install = p.installed ? "uninstall" : "install";
  const changes = [queuedMask && labels[hold], queuedUpdate && labels.update, queuedInstall && labels[install]].filter(Boolean).join(", ");
  function button(action: Operation, icon: ReactNode, active: boolean, blocked = false) {
    const hint = `${active ? "Cancel" : "Queue"} ${labels[action].toLowerCase()}`;
    const accent = colors[action];
    return <DialogButton disabled={disabled || blocked} onOKActionDescription={disabled || blocked ? undefined : hint}
      className={active ? `af-queued-${action === "unmask" ? "mask" : action === "update" ? "install" : action}` : undefined}
      aria-label={`${hint} for ${p.name}`} aria-pressed={active} onClick={() => toggle(action, p)}
      style={{ minWidth: 44, width: 44, minHeight: 44, height: 44, padding: 0, display: "flex", alignItems: "center",
        justifyContent: "center", flexShrink: 0, boxSizing: "border-box",
        border: active ? `2px solid ${accent}` : undefined }}>
      <span aria-hidden="true">{icon}</span>
    </DialogButton>;
  }
  return <Focusable className="af-package" flow-children="horizontal" style={{ display: "flex", gap: 8, alignItems: "center",
    height: rowHeight, marginBottom: rowStep - rowHeight }}>
    <DialogButton onClick={() => details(p)} onOKActionDescription="Package details"
      style={{ minWidth: 0, flex: 1, height: "100%", textAlign: "left", padding: "8px 12px", lineHeight: 1.4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <strong style={ellipsis}>{p.name}</strong>
        {p.branch !== "stable" && <span style={metadata}>{p.branch}</span>}
        <span style={metadata}>· {size(packageSize(p))}</span>
        {p.installation && <span style={{ ...metadata, padding: "1px 6px", border: "1px solid currentColor", fontSize: 12 }}>{installationLabel[p.installation]}</span>}
        {(p.masked || p.parent_masked) && <span style={metadata}>{p.masked ? "· Held" : "· Held by parent"}</span>}
        {p.updateable && <span style={metadata}>· Update available</span>}
      </div>
      <div style={{ ...ellipsis, fontSize: 14 }}>{changes && <strong>Queued: {changes} · </strong>}{p.description}</div>
    </DialogButton>
    {button(hold, p.masked || p.parent_masked ? <FaEyeSlash /> : <FaEye />, queuedMask, !p.masked && p.parent_masked)}
    {p.updateable ? button("update", <FaSyncAlt />, queuedUpdate, queuedInstall || p.parent_masked) :
      <div style={{ width: 44, flexShrink: 0 }} aria-hidden="true" />}
    {button(install, p.installed ? <FaTrash /> : <FaDownload />, queuedInstall, queuedUpdate)}
  </Focusable>;
});

export function BrowseTab({ value, change }: FilterProps) {
  const { packages, queue, busy, settings } = useStore();
  const attempted = useRef(false);
  useEffect(() => {
    if (settings && !packages && !busy && !attempted.current) {
      attempted.current = true;
      void store.refresh();
    }
  }, [settings, packages, busy]);
  const target = settings?.installLocation ?? "system";
  const queued = useMemo(() => new Set(queue.map(job => job.key)), [queue]);
  const [retried, setRetried] = useState(false);
  const queueFilter = value.status === "queued" ? queue : null;
  const rows = useMemo(() => browse(packages ?? [], value, !!settings?.aggressiveEnabled,
    new Set(queueFilter?.map(job => job.id)), target), [packages, value, settings?.aggressiveEnabled, queueFilter, target]);
  const root = useRef<HTMLDivElement>(null);
  const focusIndex = useRef<number | null>(null);
  const toggle = useCallback((action: Operation, p: Package) => {
    const list = root.current;
    const row = list?.ownerDocument.activeElement?.closest(".af-package");
    if (value.status === "queued" && list && row && list.contains(row)) {
      focusIndex.current = Array.from(list.querySelectorAll(".af-package")).indexOf(row);
    }
    store.toggle(action, p);
  }, [value.status]);
  useLayoutEffect(() => {
    if (!packages) return;
    const list = root.current;
    const index = focusIndex.current;
    focusIndex.current = null;
    if (index === null || !list || list.ownerDocument.activeElement !== list.ownerDocument.body) return;
    const cards = list.querySelectorAll(".af-package");
    const next = cards[Math.min(index, cards.length - 1)] ?? list;
    next.querySelector<HTMLElement>('button:not(:disabled), [tabindex="0"]')?.focus();
  }, [rows]);
  const disabled = !!busy;
  const render = useCallback((p: Package) => {
    const id = packageKey(p, target);
    return <PackageRow key={`${id}:${p.origin}`} p={p} disabled={disabled} toggle={toggle}
      queuedMask={queued.has(`${p.masked ? "unmask" : "mask"}:${id}`)} queuedUpdate={queued.has(`update:${id}`)}
      queuedInstall={queued.has(`${p.installed ? "uninstall" : "install"}:${id}`)} />;
  }, [target, queued, disabled, toggle]);
  function options() {
    showModal(<ConfirmModal bAlertDialog bAllowFullSize strTitle="Filters"><Options value={value} change={change} /></ConfirmModal>);
  }
  const canApply = !busy && queue.length > 0;
  function apply() {
    if (!canApply) return;
    const removals = queue.filter(job => job.action === "uninstall");
    if (!removals.length) void store.apply();
    else showModal(<ConfirmModal bDestructiveWarning bAllowFullSize strTitle="Remove these packages and apply the queue?"
      strOKButtonText="Apply" onOK={() => { void store.apply(); }}><Lines lines={removals.map(job => job.name)} /></ConfirmModal>);
  }
  const type = { app: "apps", runtime: "runtimes", all: "packages" }[value.type];
  const summary = value.status === "installed" || value.status === "queued" || value.status === "all"
    ? `${statuses[value.status]} ${type}` : `${statuses[value.status]} · ${type}`;
  return <Focusable ref={root} style={{ display: "flex", flexDirection: "column", height: "100%" }}
    onOptionsButton={options} onOptionsActionDescription="Filters" onSecondaryButton={canApply ? apply : undefined}
    onSecondaryActionDescription={canApply ? `Apply queue (${queue.length})` : undefined}>
    <style>{queuedCss}</style>
    <Focusable flow-children="horizontal" style={{ display: "flex", gap: 12, padding: "0 8px" }}>
      <DialogButton disabled={!!busy || !settings} onClick={store.refresh}>{busy === "Loading packages" ? "Loading…" : "Refresh"}</DialogButton>
      <DialogButton onClick={options}>Filters</DialogButton>
      <DialogButton disabled={!canApply} onClick={apply}>Apply ({queue.length})</DialogButton>
    </Focusable>
    <Status />
    {!settings || !packages ? ((!busy || retried) && <Field label={!settings ? "Could not load settings" : "Could not load packages"}>
      <DialogButton disabled={!!busy} onClick={() => {
        setRetried(true);
        focusIndex.current = 0;
        void (settings ? store.refresh() : store.loadSettings());
      }}>{busy ? "Loading…" : "Try Again"}</DialogButton>
    </Field>) : <>
      <div style={{ ...ellipsis, padding: "4px 8px 0", fontSize: 14, flexShrink: 0 }}>
        {rows.length} package{rows.length === 1 ? "" : "s"} · {summary}
        {value.mask !== "all" && (value.mask === "masked" ? " · Held" : " · Not held")}{value.search && ` · “${value.search}”`}
      </div>
      {rows.length ? <PackageList rows={rows} resetKey={JSON.stringify(value)} render={render} /> :
        <Field focusable highlightOnFocus label="No matching packages." />}
    </>}
  </Focusable>;
}
