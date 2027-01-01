import { DialogBody, DialogButton, DialogControlsSection, Field, Navigation } from "@decky/ui";

export function AboutTab() {
  return <DialogBody>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Using AutoFlatpaks</div>
      <Field focusable highlightOnFocus label="Browse" description="Press A on a package for details. Press Y for filters. To install from Flathub, choose Not installed. Search matches the name, description, package ID or source. Combine it with type, status and hold filters." />
      <Field focusable highlightOnFocus label="Queue changes" description="Select the eye to hold or release updates, arrows to update, download to install or trash to uninstall. Select again to undo. Press X to apply. You can leave this page, but keep your device awake until the queue finishes." />
      <Field focusable highlightOnFocus label="Hold updates" description="A hold (mask) keeps a package and related translations and debug files out of automatic updates and notifications. It also affects Discover. Release a parent hold on the parent package. Manual updates keep a direct hold in place afterward." />
      <Field focusable highlightOnFocus label="Steam Settings → AutoFlatpaks" description="Check for updates, see the list or update all. Choose an interval and whether to check after startup or install automatically. Notifications and sounds can be turned on or off separately." />
      <Field focusable highlightOnFocus label="Advanced" description="Hide developer and end-of-life packages, move data, remove unused packages or check and repair an installation. System-wide holds and system-wide repairs are not possible because they need administrator rights." />
      <Field focusable highlightOnFocus label="App data" description="New apps use ~/.var/app at home or .steamos/autoflatpaks/appdata on the selected drive. A link in ~/.var/app points to external data. App files are not moved. Links remain after plugin removal. Migrate back home before removing the drive or plugin." />
    </DialogControlsSection>
    <DialogControlsSection>
      <div className="SettingsDialogSubHeader">Credits</div>
      <Field label={`AutoFlatpaks ${__PLUGIN_VERSION__}`} description="This is a fork of jurassicplayer/decky-autoflatpaks. Thanks to jurassicplayer for the original plugin.">
        <DialogButton onClick={() => Navigation.NavigateToExternalWeb("https://github.com/jurassicplayer/decky-autoflatpaks")}>Original project</DialogButton>
      </Field>
      <Field label="jurassicplayer">
        <DialogButton onClick={() => Navigation.NavigateToExternalWeb("https://github.com/jurassicplayer")}>GitHub</DialogButton>
      </Field>
      <Field label="Support the original author">
        <DialogButton onClick={() => Navigation.NavigateToExternalWeb("https://ko-fi.com/jurassicplayer")}>Ko-fi</DialogButton>
      </Field>
    </DialogControlsSection>
  </DialogBody>;
}
