import { ConfirmModal, DialogBody, DialogButton, DialogControlsSection, Dropdown, Field, Focusable, showModal, ToggleField } from "@decky/ui";
import { useState } from "react";
import { store, useStore } from "./api";
import { installationLabel, type Installation } from "./model";
import { Lines, Status, useFolders, useKeepFocus } from "./SettingsPage";

function report(text: string) {
  const modal = showModal(<ConfirmModal bAlertDialog bAllowFullSize strTitle="Maintenance"><Lines lines={text.split("\n")} /></ConfirmModal>);
  void modal.ClosedPromise.then(() => store.clearError(text));
}
function unused() {
  void store.unused(rows => {
    if (!rows.length) return report("No unused packages.");
    showModal(<ConfirmModal bDestructiveWarning bAllowFullSize strTitle="Unused packages" strOKButtonText="Remove packages"
      onOK={() => { void store.clean(rows); }}>
      <Lines lines={rows.map(r => `${r.name} · ${r.branch} · ${installationLabel[r.installation]}`)} />
    </ConfirmModal>);
  });
}

export function AdvancedTab() {
  const { settings, busy, error, failures, warning } = useStore();
  const { folders, error: folderError, loading } = useFolders();
  const [selectedSource, setSource] = useState<string>();
  const [selectedDestination, setDestination] = useState<string>();
  const source = selectedSource ?? settings?.appDataLocation ?? "home";
  const destination = selectedDestination ?? folders.find(d => d.data !== source)?.data ?? source;
  const [installation, setInstallation] = useState<Installation>("user");
  const from = folders.find(d => d.data === source);
  const to = folders.find(d => d.data === destination);
  const disabled = !!busy || !settings || !folders.length;
  const defaultLabel = loading ? "Loading…" : "Location unavailable";
  const moveHint = loading ? "Loading…" : folders.length < 2 ? "Connect another drive to move app data." :
    source === destination ? "Choose a different source and destination." : "Back up your data and close all Flatpaks first.";
  // Dialog actions return nothing: Steam keeps a dialog open until a returned promise settles.
  function confirmMove() {
    showModal(<ConfirmModal bDestructiveWarning strTitle={`Move app data from ${from?.label} to ${to?.label}?`}
      strOKButtonText="Migrate" onOK={() => { void store.migrate(source, destination, report); }}>
      Existing files with the same name at the destination will be overwritten. Apps then use the new location. This may take several minutes.
    </ConfirmModal>);
  }
  function confirmRepair() {
    showModal(<ConfirmModal bDestructiveWarning strTitle={`Repair the ${installationLabel[installation]} installation?`}
      strDescription="Flatpak removes invalid files and reinstalls missing ones. This may take several minutes. Keep apps closed."
      strOKButtonText="Repair" onOK={() => { void store.repair(installation, false, report); }} />);
  }
  const root = useKeepFocus(busy);
  // The status stays above the scrolling part, so progress is visible from every row.
  return <Focusable ref={root} style={{ display: "flex", flexDirection: "column", height: "100%" }}>
    {!!(busy || error || warning || failures.length) && <div style={{ flexShrink: 0, paddingBottom: 8 }}><Status /></div>}
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}><DialogBody>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Settings</div>
      <ToggleField label="Aggressive package filtering" description="Hide developer, debug, and end-of-life packages."
        disabled={!settings} checked={!!settings?.aggressiveEnabled} onChange={aggressiveEnabled => store.save({ aggressiveEnabled })} />
    </DialogControlsSection>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Migrate app data</div>
      <Field label="Source" description={folderError} childrenContainerWidth="fixed" disabled={disabled}>
        <Dropdown menuLabel="Source" disabled={disabled} selectedOption={source} rgOptions={folders} strDefaultLabel={defaultLabel}
          onChange={({ data }) => setSource(data)} />
      </Field>
      <Field label="Destination" childrenContainerWidth="fixed" disabled={disabled}>
        <Dropdown menuLabel="Destination" disabled={disabled} selectedOption={destination} rgOptions={folders} strDefaultLabel={defaultLabel}
          onChange={({ data }) => setDestination(data)} />
      </Field>
      <Field label="Move all app data" description={moveHint}>
        <DialogButton disabled={disabled || !from || !to || source === destination} onClick={() => store.prepare(confirmMove, report)}>
          {busy.includes("Moving app data") ? "Moving…" : "Migrate"}
        </DialogButton>
      </Field>
    </DialogControlsSection>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">System maintenance</div>
      <Field label="Clean unused packages" description="Review packages no other app needs.">
        <DialogButton disabled={!!busy} onClick={unused}>{busy.includes("unused packages") ? "Checking…" : "Review"}</DialogButton>
      </Field>
      <Field label="Repair installation" description="System repair needs administrator rights. You can still check it."
        disabled={!!busy} childrenContainerWidth="fixed">
        <Dropdown menuLabel="Repair installation" disabled={!!busy} selectedOption={installation} onChange={({ data }) => setInstallation(data)}
          rgOptions={[{ label: "User", data: "user" }, { label: "System", data: "system" }]} />
      </Field>
      <Field label="Check without making changes">
        <DialogButton disabled={!!busy} onClick={() => store.repair(installation, true, report)}>
          {busy === "Checking installation" ? "Checking…" : "Check"}
        </DialogButton>
      </Field>
      <Field label="Repair broken packages">
        <DialogButton disabled={!!busy} onClick={() => store.prepare(confirmRepair, report)}>
          {busy === "Repairing" ? "Repairing…" : "Repair"}
        </DialogButton>
      </Field>
    </DialogControlsSection>
  </DialogBody></div></Focusable>;
}
