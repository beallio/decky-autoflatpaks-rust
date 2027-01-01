import { ConfirmModal, DialogButton, Dropdown, Field, Focusable, showModal, SteamSpinner, TextField } from "@decky/ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FaDownload, FaEye, FaEyeSlash, FaSyncAlt, FaTrash } from "react-icons/fa";
import { store, useStore } from "./api";
import {
  browse, installationLabel, labels, packageKey, packageSize, size,
  type Filters, type Installation, type Operation, type Package
} from "./model";
import { Lines, Status } from "./SettingsPage";

const filters = [
  ["type", "Type", { all: "All", app: "App", runtime: "Runtime" }],
  ["status", "Status", { all: "All", installed: "Installed", notinstalled: "Not installed", queued: "Queued", updateable: "Updateable" }],
  ["mask", "Mask", { all: "All", masked: "Held", unmasked: "Not held" }],
  ["sort", "Sort", { a2z: "Name (A to Z)", z2a: "Name (Z to A)", largest: "Size (largest)", smallest: "Size (smallest)" }]
] as const;
interface FilterProps { value: Filters; change: (f: Filters) => void }
function Options({ value, change }: FilterProps) {
  const [current, setCurrent] = useState(value);
  function update(patch: Partial<Filters>) {
    const next = { ...current, ...patch };
    setCurrent(next);
    change(next);
  }
  return <Focusable style={{ maxHeight: "55vh", overflowY: "auto" }}>
    <TextField label="Search" value={current.search} bShowClearAction bAlwaysShowClearAction
      onChange={event => update({ search: event.target.value })} />
    {filters.map(([key, label, options]) => <Field key={key} label={label}>
      <Dropdown selectedOption={current[key]} rgOptions={Object.entries(options).map(([data, label]) => ({ data, label }))}
        onChange={({ data }) => update({ [key]: data })} />
    </Field>)}
  </Focusable>;
}

export function PagedList<T>({ rows, render }: { rows: T[]; render: (row: T, i: number) => ReactNode }) {
  const [limit, setLimit] = useState(100);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setLimit(100);
    container.current?.scrollTo(0, 0);
  }, [rows]);
  function more() {
    if (limit < rows.length) setLimit(limit + 100);
  }
  return <Focusable ref={container} style={{ overflowY: "auto", minHeight: 0, flex: 1, padding: "4px 8px" }}
    onScroll={({ currentTarget: el }) => { if (el.scrollHeight - el.scrollTop - el.clientHeight < 700) more(); }}
    onFocus={({ currentTarget: el, target }) => {
      const last = el.lastElementChild;
      if (last && last.getBoundingClientRect().bottom - target.getBoundingClientRect().bottom < 700) more();
    }}>
    {rows.slice(0, limit).map(render)}
  </Focusable>;
}

function details(p: Package) {
  const lines = [
    `Installed size: ${size(p.installed_size)}`, `Download size: ${size(p.download_size)}`,
    `Version: ${p.version || "Unknown"}`, `Reference: ${p.kind}/${p.ref}`, `Origin: ${p.origin}`,
    `Installation: ${p.installation ? installationLabel[p.installation] : "Not installed"}`, p.description
  ];
  if (p.eol !== null) lines.push(`End of life: ${p.eol}`);
  if (p.parent_masked) lines.push(`Release the hold on ${p.parent} to allow updates.`);
  if (p.installation === "system") lines.push("System-wide holds need administrator rights.");
  showModal(<ConfirmModal bAlertDialog strTitle={p.name}><Lines lines={lines} /></ConfirmModal>);
}

function PackageRow({ p, queued, target, disabled }: {
  p: Package; queued: Set<string>; target: Installation; disabled: boolean;
}) {
  const id = packageKey(p, target);
  const has = (action: Operation) => queued.has(`${action}:${id}`);
  function button(action: Operation, icon: ReactNode, blocked = false) {
    const active = has(action);
    const hint = `${active ? "Dequeue" : "Queue"} ${labels[action].toLowerCase()}`;
    const color = action === "uninstall" ? "Red" : action === "mask" || action === "unmask" ? "Yellow" : "Green";
    return <DialogButton disabled={disabled || blocked} onOKActionDescription={hint} onClick={() => store.toggle(action, p)}
      style={{ minWidth: 42, width: 42, padding: 0, boxShadow: active ? `inset 0 -4px var(--gpColor-${color})` : undefined }}>
      <span title={hint} aria-label={hint}>{icon}</span>
    </DialogButton>;
  }
  return <Focusable flow-children="horizontal" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
    <DialogButton onClick={() => details(p)} onOKActionDescription="Package details"
      style={{ minWidth: 0, flex: 1, textAlign: "left", padding: "8px 12px", lineHeight: 1.4 }}>
      <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        <strong>{p.name}</strong> · {size(packageSize(p))}
        {p.installation && <span style={{ padding: "1px 6px", marginLeft: 8, border: "1px solid currentColor", fontSize: 12 }}>{installationLabel[p.installation]}</span>}
        {p.masked ? " · Held" : p.parent_masked ? " · Held by parent" : ""}{p.updateable && " · Update available"}
      </div>
      <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontSize: 14 }}>{p.description}</div>
    </DialogButton>
    {p.masked ? button("unmask", <FaEyeSlash />) : button("mask", p.parent_masked ? <FaEyeSlash /> : <FaEye />, p.parent_masked)}
    {p.updateable && button("update", <FaSyncAlt />, has("uninstall") || p.parent_masked)}
    {p.installed ? button("uninstall", <FaTrash />, has("update")) : button("install", <FaDownload />)}
  </Focusable>;
}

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
  const queueFilter = value.status === "queued" ? queue : null;
  const rows = useMemo(() => browse(packages ?? [], value, !!settings?.aggressiveEnabled,
    new Set(queueFilter?.map(job => job.id)), target), [packages, value, settings?.aggressiveEnabled, queueFilter, target]);
  function options() {
    showModal(<ConfirmModal bAlertDialog strTitle="Filters"><Options value={value} change={change} /></ConfirmModal>);
  }
  function apply() {
    if (busy || !queue.length) return;
    const removals = queue.filter(job => job.action === "uninstall");
    if (!removals.length) void store.apply();
    else showModal(<ConfirmModal bDestructiveWarning strTitle="Remove these packages and apply the queue?"
      strOKButtonText="Apply" onOK={store.apply}><Lines lines={removals.map(job => job.name)} /></ConfirmModal>);
  }
  return <Focusable style={{ display: "flex", flexDirection: "column", height: "100%" }}
    onOptionsButton={options} onOptionsActionDescription="Filters" onSecondaryButton={apply} onSecondaryActionDescription="Apply queue">
    <Focusable flow-children="horizontal" style={{ display: "flex", gap: 12, padding: "0 8px" }}>
      <DialogButton disabled={!!busy || !settings} onClick={store.refresh}>Refresh</DialogButton>
      <DialogButton onClick={options}>Filters</DialogButton>
      <DialogButton disabled={!!busy || !queue.length} onClick={apply}>Apply ({queue.length})</DialogButton>
    </Focusable>
    <Status />
    {!packages && busy ? <SteamSpinner /> : !rows.length ? <Field focusable label="No matching packages." /> :
      <PagedList rows={rows} render={p => <PackageRow key={`${packageKey(p, target)}:${p.origin}`} p={p}
        queued={queued} target={target} disabled={!!busy} />} />}
  </Focusable>;
}
