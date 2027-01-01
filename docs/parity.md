# Parity with the original plugin

Compared with jurassicplayer/decky-autoflatpaks 1.6.8. Tested on 2027-01-01 on a SteamOS 3.10.3 VM (Flatpak 1.18.6) with the release ZIP installed through Decky Loader. The backend ran as `deck` (UID 1000). The test app was `org.freedesktop.Platform.VdpauInfo//26.08`.

"Both" means that the user and the system installation were tested.

## Features

| Original feature | Here | Result | Evidence on the VM |
|---|---|---|---|
| Quick Access panel | Steam Settings > AutoFlatpaks | pass | Page shown in the Settings sidebar; all controls below are on it |
| Status bar and progress | Status row with spinner, progress and last error | pass | "Checking", "Working 1 of 1: Update VdpauInfo (User)", "25 updates available", "Up to date", "1 change failed" |
| Manage Packages button | Same, opens `/autoflatpaks` | pass | Opened from Settings |
| Check for updates | Same | pass, both | 31 rows parsed from real `flatpak update --no-deps` output |
| Available updates list | Dialog with name, branch, installation and size | pass | 25 items shown |
| Update all | Same | pass | Updated the test app; 25 held packages were not changed |
| Update interval (days, hours, minutes) | Three sliders, 5 minutes minimum | pass | Saved to `settings.json`; 0 becomes 5 |
| Check on boot | "Check after startup" | pass | Updates were listed after a Steam restart without a manual check |
| Unattended upgrades | "Install updates automatically" | pass | Timer started the check and updated the only package that was not held |
| Toast and sound toggles | Same | pass | All four combinations of the switches sent the correct toast and sound values to Decky; the sound was not listened to |
| Package list, installed and remote | Same, plus the installation and branch in each row | pass, both | 19369 packages in 3.8 s |
| Filters: search, type, status, mask, sort | Same; search ignores case | pass | Filter dialog used on the VM; logic covered by tests |
| Aggressive filtering | Same; the switch now works (it was always on) | pass | 4414 apps with the switch off, 3510 with it on |
| Package information | Same, plus version, source and end-of-life text | pass | Dialog |
| Action queue, apply, continue after failure | Same; removals ask for confirmation | pass | One refused and one good action in the same queue |
| Install | Same, with a choice of installation | pass, both | 57 s user and 33 s system, including runtimes; no password |
| Uninstall | Same | pass, both | Through the queue and directly |
| Update one package | Same | user: pass. System: see limits | User: older commit to latest |
| Update a masked package, keep the mask | Same | pass | Updated, mask still set |
| Mask and unmask ("hold" and "release") | Same | user: pass. System: refused with a clear error | "SteamOS did not allow this change to system-wide apps…" |
| Parent mask for Locale and Debug packages | Same, plus wildcard masks | pass | A hold on ProtonPlus also held its Locale package, and both left the update list; wildcards covered by tests |
| Default app data location | Same | pass | Install created the folder on a second drive and the link in `~/.var/app` |
| Migrate app data | Same; copies first, then switches, then deletes | pass | Home to drive and back; content, link and modification time kept |
| Running app check before migration and repair | Same | pass | Repair refused while the test app was running |
| Clean unused packages | Same | pass | Found and removed 6 unused system runtimes |
| Repair, dry run | "Check" | pass, both | 22 s user, 5 s system |
| Repair | Same | user: pass. System: refused with a clear error | No installed package was lost |
| Package history | "History" tab, user and system entries | pass | 18 entries |
| About and help | Same | pass | Tab |
| Settings file | Same keys, plus `installLocation` | pass | `settings.json`, owner `deck`, mode 600 |

## Intentional differences

- The scheduler uses a one-minute timer. The original waited for a change of the battery state.
- A failed scheduled check runs again after 15 minutes. The original waited for the next interval.
- When Flatpak changes an app but skips one of its parts, such as codecs, the change is listed as failed with the reason. Flatpak and the original report success. Covered by a test with real Flatpak output, not repeated on the VM.
- Not carried over: the "Work in progress" roadmap text, and `getSpaceRemaining`, which no screen used.

## Limits

- Polkit does not let `deck` change system-wide masks without an administrator password, and a real system-wide repair needs UID 0. The plugin does not ask for a password, so it shows an error.
- A system-wide update from an old version to a new one was not tested, because only root can install an old version. The same command did a real system-wide install, and polkit reports `app-update` and `runtime-update` as allowed.

## Physical Steam Deck, read only

SteamOS 3.9.10, Flatpak 1.18.4, plugin not installed. The loader runs as UID 1000. Polkit allows install, uninstall and update for apps and runtimes, and refuses `configure`, as on the VM. `flatpak list` gives the same 14 columns for 5 user apps and 9 system apps. An SD card is mounted below `/run/media/deck`, where the plugin accepts app data.
