import {
  ConfirmModal, DialogBody, DialogButton, DialogControlsSection, Dropdown, Field, Focusable,
  Router, showModal, SliderField, ToggleField
} from "@decky/ui";
import { useEffect, useState } from "react";
import { store, useStore } from "./api";
import { installationLabel, joinInterval, message, size, splitInterval, updatesLabel } from "./model";

export const managerRoute = "/autoflatpaks";
export function useFolders() {
  const [folders, setFolders] = useState<{ label: string; data: string }[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    async function load() {
      try {
        const drives = await SteamClient.InstallFolder.GetInstallFolders();
        setFolders(drives.map(d => ({
          label: d.strUserLabel || d.strDriveName, data: d.nFolderIndex === 0 ? "home" : d.strDriveName
        })));
      } catch (e) { setError(message(e)); }
    }
    void load();
  }, []);
  return { folders, error };
}

export function Lines({ lines }: { lines: string[] }) {
  return <Focusable style={{ maxHeight: "45vh", overflowY: "auto", overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
    {lines.map((line, index) => <Field key={`${index}:${line}`} label={line} focusable />)}
  </Focusable>;
}

export function Status() {
  const { updates, busy, error, warning, failures } = useStore();
  const label = busy || error || warning || (updates === null ? "Not checked yet" : updates.length ? updatesLabel(updates.length) : "Up to date");
  return <Field focusable label={<span style={{ overflowWrap: "anywhere", color: !busy && error ? "var(--gpColor-Red)" : undefined }}>{label}</span>}>
    {failures.length > 0 && <DialogButton onClick={() => showModal(
      <ConfirmModal bAlertDialog bAllowFullSize strTitle="Failed changes"><Lines lines={failures} /></ConfirmModal>
    )}>View errors ({failures.length})</DialogButton>}
  </Field>;
}

function Updates() {
  const { updates } = useStore();
  return <Lines lines={updates?.length ? updates.map(u => {
    const action = { i: "Install", u: "Update", r: "Remove" }[u.op];
    return `${action} ${u.application} · ${u.branch} · ${installationLabel[u.installation]} · ${size(u.download_size)}${u.partial ? " (partial)" : ""}`;
  }) : ["No updates available."]} />;
}

const sliders = [
  ["days", "Days", 30, 1], ["hours", "Hours", 23, 1], ["minutes", "Minutes", 55, 5]
] as const;

export function SettingsPage() {
  const { settings, updates, busy, queue } = useStore();
  const { folders, error } = useFolders();
  const interval = splitInterval(settings?.updateInterval ?? 720);
  const locationDisabled = !!busy || !!queue.length;
  return <DialogBody>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Updates</div>
      <Status />
      {!settings && !busy && <DialogButton onClick={store.loadSettings}>Retry loading settings</DialogButton>}
      <Field label="Check for new versions">
        <DialogButton disabled={!!busy || !settings} onClick={() => store.check("manual")}>Check for Updates</DialogButton>
      </Field>
      <Field label="Install available updates">
        <DialogButton disabled={!!busy || !settings} onClick={() => store.check("all")}>Update All</DialogButton>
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
    {settings && <>
      <DialogControlsSection>
        <div className="SettingsDialogSubHeader">Automatic updates</div>
        <Field focusable label={`Check every ${interval.days}d ${interval.hours}h ${interval.minutes}m`} />
        {sliders.map(([key, label, max, step]) => <SliderField key={key} label={label} showValue min={0} max={max}
          step={step} value={interval[key]} onChange={value => store.save({ updateInterval: joinInterval({ ...interval, [key]: value }) })} />)}
        <ToggleField label="Check after startup" checked={settings.checkOnBootEnabled}
          onChange={checkOnBootEnabled => store.save({ checkOnBootEnabled })} />
        <ToggleField label="Install updates automatically" checked={settings.unattendedUpgradesEnabled}
          onChange={unattendedUpgradesEnabled => store.save({ unattendedUpgradesEnabled })} />
      </DialogControlsSection>
      <DialogControlsSection>
        <div className="SettingsDialogSubHeader">Notifications</div>
        <ToggleField label="Show notification" checked={settings.showToast} onChange={showToast => store.save({ showToast })} />
        <ToggleField label="Play sound" checked={settings.playSound} onChange={playSound => store.save({ playSound })} />
      </DialogControlsSection>
      <DialogControlsSection>
        <div className="SettingsDialogSubHeader">New apps</div>
        <Field label="Install new apps for" description={queue.length ? "Finish the queue before changing locations." : undefined}>
          <Dropdown disabled={locationDisabled} selectedOption={settings.installLocation}
            rgOptions={[{ label: "All users (system)", data: "system" }, { label: "Only this user", data: "user" }]}
            onChange={({ data }) => store.save({ installLocation: data })} />
        </Field>
        <Field label="Default app data location" description={error || "This does not move existing data."}>
          <Dropdown disabled={locationDisabled || !folders.length} rgOptions={folders} selectedOption={settings.appDataLocation}
            strDefaultLabel="Location unavailable" onChange={({ data }) => store.save({ appDataLocation: data })} />
        </Field>
      </DialogControlsSection>
    </>}
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">About</div>
      <Field label="Version" focusable>{__PLUGIN_VERSION__}</Field>
    </DialogControlsSection>
  </DialogBody>;
}
