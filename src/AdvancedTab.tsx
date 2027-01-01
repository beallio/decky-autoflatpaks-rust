import { ConfirmModal, DialogBody, DialogButton, DialogControlsSection, Dropdown, Field, showModal, ToggleField } from "@decky/ui";
import { useState } from "react";
import { store, useStore } from "./api";
import { installationLabel, type Installation } from "./model";
import { Lines, Status, useFolders } from "./SettingsPage";

function report(text: string) {
  showModal(<ConfirmModal bAlertDialog bAllowFullSize strTitle="Maintenance"><Lines lines={text.split("\n")} /></ConfirmModal>);
}
function unused() {
  void store.unused(rows => {
    if (!rows.length) return report("No unused packages.");
    showModal(<ConfirmModal bDestructiveWarning bAllowFullSize strTitle="Unused packages" strOKButtonText="Remove packages"
      onOK={() => store.clean(rows)}>
      <Lines lines={rows.map(r => `${r.application} · ${r.branch} · ${installationLabel[r.installation]}`)} />
    </ConfirmModal>);
  });
}

export function AdvancedTab() {
  const { settings, busy } = useStore();
  const { folders, error } = useFolders();
  const [source, setSource] = useState(settings?.appDataLocation ?? "home");
  const [destination, setDestination] = useState(source);
  const [installation, setInstallation] = useState<Installation>("user");
  const from = folders.find(d => d.data === source);
  const to = folders.find(d => d.data === destination);
  function confirmMove() {
    showModal(<ConfirmModal bDestructiveWarning strTitle={`Move app data from ${from?.label} to ${to?.label}?`}
      strOKButtonText="Migrate" onOK={() => store.migrate(source, destination, report)}>
      WARNING: This procedure WILL overwrite on file conflicts with files from the source directory and symlink the target directory to "~/.var/app". This process may take several minutes to complete depending on the amount of data to migrate.
    </ConfirmModal>);
  }
  function confirmRepair() {
    showModal(<ConfirmModal bDestructiveWarning strTitle={`Repair the ${installationLabel[installation]} installation?`}
      strDescription="Flatpak removes invalid files and reinstalls missing ones. This may take several minutes. Keep apps closed."
      strOKButtonText="Repair" onOK={() => store.repair(installation, false, report)} />);
  }
  return <DialogBody>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Settings</div>
      <Status />
      <ToggleField label="Aggressive package filtering" description="Hide BaseApp, BaseExtension, Debug, Sources and end-of-life packages."
        disabled={!settings} checked={!!settings?.aggressiveEnabled} onChange={aggressiveEnabled => store.save({ aggressiveEnabled })} />
    </DialogControlsSection>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Migrate app data</div>
      <Field label="Source" description={error}>
        <Dropdown disabled={!!busy || !folders.length} selectedOption={source} rgOptions={folders} strDefaultLabel="Location unavailable"
          onChange={({ data }) => setSource(data)} />
      </Field>
      <Field label="Destination">
        <Dropdown disabled={!!busy || !folders.length} selectedOption={destination} rgOptions={folders} strDefaultLabel="Location unavailable"
          onChange={({ data }) => setDestination(data)} />
      </Field>
      <Field label="Move all app data" description="Back up your data and close all Flatpaks first.">
        <DialogButton disabled={!!busy || !from || !to || source === destination} onClick={() => store.prepare(confirmMove, report)}>Migrate</DialogButton>
      </Field>
    </DialogControlsSection>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">System maintenance</div>
      <Field label="Clean unused packages" description="Review packages no other app needs.">
        <DialogButton disabled={!!busy} onClick={unused}>Review</DialogButton>
      </Field>
      <Field label="Repair installation" description="System repair needs administrator rights. You can still check it.">
        <Dropdown disabled={!!busy} selectedOption={installation} onChange={({ data }) => setInstallation(data)}
          rgOptions={[{ label: "User", data: "user" }, { label: "System", data: "system" }]} />
      </Field>
      <Field label="Check without making changes">
        <DialogButton disabled={!!busy} onClick={() => store.repair(installation, true, report)}>Check</DialogButton>
      </Field>
      <Field label="Repair broken packages">
        <DialogButton disabled={!!busy} onClick={() => store.prepare(confirmRepair, report)}>Repair</DialogButton>
      </Field>
    </DialogControlsSection>
  </DialogBody>;
}
