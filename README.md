# AutoFlatpaks (Rust) (Decky Loader Plugin)

AutoFlatpaks lets you install, remove and update Flatpak apps from Steam Settings without switching to Desktop Mode. It is a fork of [jurassicplayer/decky-autoflatpaks](https://github.com/jurassicplayer/decky-autoflatpaks) with the backend rewritten in Rust. It runs as your regular user, **not as root**.

<p>
  <img src="assets/settings.png" alt="AutoFlatpaks page in Steam Settings with the update and package buttons" width="48%">
  <img src="assets/packages.png" alt="Manage Packages page with installed apps and one queued change" width="48%">
</p>

## Install

1. Install [Decky Loader](https://decky.xyz/) if you don't already have it.
2. **Uninstall the original AutoFlatpaks first.** Press the Quick Access button (`…`), open Decky (the plug icon), select the gear, then open **Plugins** and choose **Uninstall** next to AutoFlatpaks.
3. Releases will be on the [releases page](https://github.com/beallio/decky-autoflatpaks-rust/releases). Download `decky-autoflatpaks-rust.zip` to your Deck and leave it zipped.
4. In Decky settings, open **General** and turn on **Developer mode**. Open **Developer**, select **Install Plugin from ZIP File** and choose the downloaded ZIP.

## Use

Press the **Steam** button, open **Settings** and select **AutoFlatpaks** on the left.

- **Check for updates** to see what's available. Choose **Update All** to install the available updates.
- **Automatic updates** are off by default. Turn them on if you want the plugin to install updates for you. You can also change how often it checks. The default is every 12 hours.
- Open **Manage Packages** to find apps, install or remove them, or update them individually. Hold updates for an app to keep its current version. Remove the hold when you're ready to update it again.
- Choose the **app data location** for files such as app settings and saves. This is separate from who can use the app. Close the app before moving existing data, and keep the drive connected while using it.

### All users or only this user

**All users** installs an app for everyone who uses the Deck. This is the default. **Only this user** installs it just for your Linux account. Switching Steam accounts doesn't switch Linux accounts. Changing this choice doesn't move apps you've already installed.

## Limits

- Holding or releasing updates for an app installed for all users requires administrator rights. So does repairing that installation. The plugin shows an error instead of asking for a password.
- **Don't put the Deck to sleep during an update.** Wait for it to finish.

## Troubleshooting

- **No AutoFlatpaks page:** Look in Steam Settings, not Quick Access. Restart Steam if the page is missing.
- **Can't check for updates:** Check your internet connection and try again. If an app is running, close it before updating.
- **Permission denied:** Check whether the app is installed for all users. Make sure you're using the Deck directly and the screen is unlocked. The limits above still apply.
- **Still stuck?** [Report the problem](https://github.com/beallio/decky-autoflatpaks-rust/issues) with the message you saw and what you were trying to do.

## Credits

Original plugin by [Jurassicplayer](https://github.com/jurassicplayer/decky-autoflatpaks). Rust rewrite by [beallio](https://github.com/beallio). See [DEVELOPMENT.md](DEVELOPMENT.md) for developer notes.
