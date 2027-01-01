import {
  ConfirmModal, DialogBody, DialogButton, DialogControlsSection, Dropdown, Field, Focusable,
  ProgressBar, Router, showModal, SliderField, SteamSpinner, ToggleField
} from "@decky/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { store, useStore } from "./api";
import { installationLabel, intervalText, joinInterval, matchPackages, message, size, splitInterval, updatesLabel } from "./model";

export const managerRoute = "/autoflatpaks";
export function useFolders() {
  const [folders, setFolders] = useState<{ label: string; data: string }[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    async function load() {
      try {
        const drives = await SteamClient.InstallFolder.GetInstallFolders();
        setFolders(drives.map(d => {
          // Steam runs in a container and can report the drive as it sees it from inside.
          const drive = d.strDriveName.replace(/^\/run\/host(\/root)?(?=\/)/, "");
          return { label: d.strUserLabel || drive, data: d.nFolderIndex === 0 ? "home" : drive };
        }));
      } catch (e) { setError(message(e)); }
      finally { setLoading(false); }
    }
    void load();
  }, []);
  return { folders, error, loading };
}

export function Lines({ lines }: { lines: string[] }) {
  const items = lines.filter(line => line.trim());
  // Split long reports into pieces that fit on screen when Steam scrolls to focus.
  const parts = items.flatMap(line => line.match(/.{1,240}(?:\s|$)|.{1,240}/gu) ?? []);
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    list.current?.querySelector<HTMLElement>(".af-line")?.focus();
  }, []);
  function jumpToEnd() {
    const rows = list.current?.querySelectorAll<HTMLElement>(".af-line");
    const last = rows?.[rows.length - 1];
    last?.focus();
    last?.scrollIntoView({ block: "nearest" });
  }
  return <>
    <style>{`.af-line.gpfocus, .af-line:focus, .af-line:focus-within { box-shadow: inset 0 0 0 2px var(--gpColor-Blue, #1a9fff) !important; }`}</style>
    <div>{items.length} {items.length === 1 ? "item" : "items"}{parts.length > 5 && " · Press X to jump to the end"}</div>
    <Focusable ref={list} onSecondaryButton={parts.length > 5 ? jumpToEnd : undefined}
      onSecondaryActionDescription={parts.length > 5 ? "Jump to end" : undefined}
      style={{ maxHeight: "60vh", overflowY: "auto", overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
      {parts.map((line, index) => <Field key={index} className="af-line" label={line} focusable highlightOnFocus />)}
    </Focusable>
  </>;
}

export function Status() {
  const { updates, busy, error, warning, failures, progress } = useStore();
  const failed = failures.length ? `${failures.length} change${failures.length === 1 ? "" : "s"} failed` : "";
  const label = busy || failed || error || warning || (updates === null ? "Not checked yet" : updates.length ? updatesLabel(updates.length) : "Up to date");
  function errors() {
    const modal = showModal(<ConfirmModal bAlertDialog bAllowFullSize strTitle="Failed changes" strOKButtonText="Dismiss">
      <Lines lines={failures} />
    </ConfirmModal>);
    void modal.ClosedPromise.then(() => {
      if (store.snapshot().failures === failures) store.clearFailures();
    });
  }
  return <Field focusable highlightOnFocus label={<span style={{ overflowWrap: "anywhere",
    color: !busy && (error || failed) ? "var(--gpColor-Red, #ec5d5e)" : undefined }}>
    {busy && !progress && <SteamSpinner style={{ width: 20, height: 20, verticalAlign: "middle", marginRight: 8 }} />}
    {label}
  </span>} description={progress && <ProgressBar indeterminate={progress.total === 1}
    nProgress={(progress.current - 1) / progress.total * 100} />}>
    {failures.length > 0 && <DialogButton onClick={errors}>View errors ({failures.length})</DialogButton>}
  </Field>;
}

function Updates() {
  const { updates, packages } = useStore();
  const matches = useMemo(() => matchPackages(updates ?? [], packages ?? []), [updates, packages]);
  return <Lines lines={updates?.length ? updates.map((u, i) => {
    const action = { i: "Install", u: "Update", r: "Remove" }[u.op];
    return `${action} ${matches[i]?.name || u.application} · ${u.branch} · ${installationLabel[u.installation]} · ${size(u.download_size)}${u.partial ? " (partial)" : ""}`;
  }) : ["No updates available."]} />;
}

const sliders = [
  ["days", "Days", 30, 1, " d"], ["hours", "Hours", 23, 1, " h"], ["minutes", "Minutes", 55, 5, " min"]
] as const;

export function SettingsPage() {
  const { settings, updates, busy, queue, error } = useStore();
  const { folders, error: folderError, loading } = useFolders();
  const interval = splitInterval(settings?.updateInterval ?? 720);
  const locationDisabled = !settings || !!busy || !!queue.length;
  const queueHint = queue.length ? "Finish the queue before changing locations." : undefined;
  const checkButton = useRef<HTMLDivElement>(null);
  const retrying = useRef(false);
  useLayoutEffect(() => {
    if (!retrying.current || busy) return;
    retrying.current = false;
    const button = checkButton.current;
    if (settings && button && button.ownerDocument.activeElement === button.ownerDocument.body) button.focus();
  }, [settings, busy]);
  return <DialogBody>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Updates</div>
      {!settings && (error || retrying.current) ? <Field label="Could not load settings" description={error}>
        <DialogButton disabled={!!busy} onClick={() => { retrying.current = true; void store.loadSettings(); }}>
          {busy ? "Loading…" : "Try Again"}
        </DialogButton>
      </Field> : <Status />}
      <Field label="Check for new versions">
        <DialogButton ref={checkButton} disabled={!!busy || !settings} onClick={() => store.check("manual")}>
          {busy === "Checking" ? "Checking…" : "Check for Updates"}
        </DialogButton>
      </Field>
      <Field label="Install available updates">
        <DialogButton disabled={!!busy || !settings} onClick={() => store.check("all")}>
          {busy === "Updating packages" || busy.includes(": Update ") ? "Updating…" : "Update All"}
        </DialogButton>
      </Field>
      <Field label="Available updates">
        <DialogButton disabled={!updates?.length} onClick={() => showModal(
          <ConfirmModal bAlertDialog bAllowFullSize strTitle="Available updates"><Updates /></ConfirmModal>
        )}>View ({updates?.length ?? 0})</DialogButton>
      </Field>
    </DialogControlsSection>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Packages</div>
      <Field label="Browse, install and remove Flatpaks">
        <DialogButton onClick={() => { Router.CloseSideMenus(); Router.Navigate(managerRoute); }}>Manage Packages</DialogButton>
      </Field>
    </DialogControlsSection>
      <DialogControlsSection>
        <div className="SettingsDialogSubHeader">Automatic updates</div>
        <Field focusable highlightOnFocus label={`Check every ${intervalText(interval)}`} />
        {sliders.map(([key, label, max, step, suffix]) => <SliderField key={key} disabled={!settings} label={label} showValue
          valueSuffix={suffix} min={key === "minutes" && !interval.days && !interval.hours ? 5 : 0} max={max}
          step={step} value={interval[key]} onChange={value => store.save({ updateInterval: joinInterval({ ...interval, [key]: value }) })} />)}
        <ToggleField disabled={!settings} label="Check after startup" checked={settings?.checkOnBootEnabled ?? true}
          onChange={checkOnBootEnabled => store.save({ checkOnBootEnabled })} />
        <ToggleField disabled={!settings} label="Install updates automatically" checked={settings?.unattendedUpgradesEnabled ?? false}
          onChange={unattendedUpgradesEnabled => store.save({ unattendedUpgradesEnabled })} />
      </DialogControlsSection>
      <DialogControlsSection>
        <div className="SettingsDialogSubHeader">Notifications</div>
        <ToggleField disabled={!settings} label="Show notification" checked={settings?.showToast ?? true} onChange={showToast => store.save({ showToast })} />
        <ToggleField disabled={!settings} label="Play sound" checked={settings?.playSound ?? true} onChange={playSound => store.save({ playSound })} />
      </DialogControlsSection>
      <DialogControlsSection>
        <div className="SettingsDialogSubHeader">New apps</div>
        <Field label="Install new apps for" disabled={locationDisabled} childrenContainerWidth="fixed" description={queueHint}>
          <Dropdown menuLabel="Install new apps for" disabled={locationDisabled} selectedOption={settings?.installLocation ?? "system"}
            rgOptions={[{ label: "All users (system)", data: "system" }, { label: "Only this user", data: "user" }]}
            onChange={({ data }) => store.save({ installLocation: data })} />
        </Field>
        <Field label="Default app data location" disabled={locationDisabled || !folders.length} childrenContainerWidth="fixed"
          description={queueHint || folderError || "This does not move existing data."}>
          <Dropdown menuLabel="Default app data location" disabled={locationDisabled || !folders.length} rgOptions={folders}
            selectedOption={settings?.appDataLocation ?? "home"} strDefaultLabel={loading ? "Loading…" : "Location unavailable"}
            onChange={({ data }) => store.save({ appDataLocation: data })} />
        </Field>
      </DialogControlsSection>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">About</div>
      <Field label="Version" focusable highlightOnFocus>{__PLUGIN_VERSION__}</Field>
    </DialogControlsSection>
  </DialogBody>;
}
