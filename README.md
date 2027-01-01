# AutoFlatpaks (Rust) (Decky Loader Plugin)

AutoFlatpaks lets you install, update, and remove Flatpak apps from Steam Settings. You do not need to switch to Desktop Mode. Flatpaks are apps that you usually install from Discover in Desktop Mode.

This plugin is a fork of [jurassicplayer/decky-autoflatpaks](https://github.com/jurassicplayer/decky-autoflatpaks).

<p>
  <img src="assets/settings.png" alt="AutoFlatpaks page in Steam Settings with the update and package buttons" width="48%">
  <img src="assets/packages.png" alt="Manage Packages page with installed apps and one queued change" width="48%">
</p>

## Install

1. Install [Decky Loader](https://decky.xyz/) if you do not have it.
2. Uninstall the original AutoFlatpaks first. Press the Quick Access button (`…`). Open Decky (the plug icon). Select the gear icon. Open **Plugins**. Select **Uninstall** next to AutoFlatpaks.
3. Download `decky-autoflatpaks-rust.zip` from the [latest release](https://github.com/beallio/decky-autoflatpaks-rust/releases/latest) to your Deck. Leave the file zipped.
4. Open Decky settings. Open **General**. Turn on **Developer mode**. Open **Developer**. Select **Install Plugin from ZIP File**. Choose `decky-autoflatpaks-rust.zip`.

## Everyday use

Press the **Steam** button. Open **Settings**. Select **AutoFlatpaks** in the left menu. The plugin page is in Steam Settings, not in the Quick Access menu.

### Updates

- Select **Check for Updates** to look for new versions.
- Select **View** next to **Available updates** to see the list.
- Select **Update All** to install all available updates.
- By default, the plugin checks for updates every 12 hours and after startup. You can change the interval with the **Days**, **Hours**, and **Minutes** sliders. You can also turn off **Check after startup**.
- The plugin does not install updates automatically by default. Turn on **Install updates automatically** if you want automatic updates.
- You can turn **Show notification** and **Play sound** on or off separately.

### Manage Packages

Select **Manage Packages** to open the package list. It has four tabs: **Browse**, **History**, **Advanced**, and **About**.

- **Browse** shows only installed apps at first.
- Press **Y** or select **Filters** to open **Filters**. Set **Status** to **Not installed** to find new apps.
- Select a package to see its details.
- Select an action icon on a row to add a change to the queue. Select the icon again to remove it from the queue.
- Changes stay in the queue until you start them. Press **X** or select **Apply** to run the queued changes.
- You can hold updates for an app to keep its current version. Release the hold when you want updates again.
- **History** shows recent Flatpak changes.
- **Advanced** lets you hide developer and end-of-life packages, move app data between drives, remove unused packages, and check or repair an installation.
- **About** shows short help notes and credits.

### All users or only this user

In **Settings** > **AutoFlatpaks**, open **Install new apps for** under **New apps**.

- **All users (system)** installs new apps for everyone on the Deck. This is the default.
- **Only this user** installs new apps for your Deck user account only. Switching Steam accounts does not change your Deck user account.
- Changing this setting affects new installs only. It does not move apps that you already installed.

### App data location

In **Settings** > **AutoFlatpaks**, use **Default app data location** to choose where new apps store their settings and saves. Changing this setting does not move existing app data.

To move existing app data to another drive, open **Manage Packages** > **Advanced**. Close all running Flatpak apps. Choose a **Source** and a **Destination**. Select **Migrate**.

If you store app data on a second drive, keep that drive connected while you use those apps. Move the app data back to home before you remove the drive or uninstall the plugin.

## Limits

- For apps installed for all users, SteamOS does not let the plugin hold or release updates, or run a repair. The plugin shows an error instead of asking for a password.
- Installing, updating, and uninstalling need no password for either installation type.
- Holding updates, releasing updates, and repairing work for apps installed for only this user.
- Checking an installation without making changes (**Check** in **Advanced**) works for both installation types.
- Do not let the Deck sleep, restart Steam, or switch to Desktop Mode while a change is in progress. Wait until the change finishes.

## Troubleshooting

- **Missing AutoFlatpaks page:** Open Steam **Settings**. Look for **AutoFlatpaks** in the left menu. It is not in the Quick Access menu. Restart Steam if the page still does not appear.
- **Update check fails:** Check your internet connection. Then try again.
- **Permission error:** Check if the app is installed for all users. Holding updates, releasing updates, and repairing do not work for apps installed for all users. If a different change fails with this error, go back to Gaming Mode and try again.
- **Cannot move app data or repair:** Close all running Flatpak apps. Then try again.
- **Still stuck:** Open an issue on [GitHub](https://github.com/beallio/decky-autoflatpaks-rust/issues). Include the error message and what you tried to do.

## Credits

[Jurassicplayer](https://github.com/jurassicplayer/decky-autoflatpaks) created the original AutoFlatpaks plugin. [beallio](https://github.com/beallio) maintains this fork.

See [DEVELOPMENT.md](DEVELOPMENT.md) for developer documentation.
