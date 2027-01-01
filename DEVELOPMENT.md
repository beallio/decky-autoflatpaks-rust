# Development

## Project layout

| Path | Purpose |
|---|---|
| `src/` | React frontend for Steam Settings and Manage Packages. `scripts/build-frontend.mjs` bundles it into `dist/index.js` with esbuild. Steam and Decky provide React, React DOM, and `@decky/ui`. `@decky/manifest` maps to `plugin.json`. |
| `backend-rust/` | Native Rust backend built on `decky-plugin` from [beallio/decky-loader](https://github.com/beallio/decky-loader). |
| `main.py` | Unmodified SDK shim. The Python Decky Loader imports `main.py` to start and relay calls to `bin/backend`. The Rust Decky Loader starts `bin/backend` directly. |
| `scripts/package.sh` | Packages `dist/index.js`, the static `bin/backend` binary, `main.py`, `plugin.json`, `package.json`, `README.md`, and `LICENSE` into `out/decky-autoflatpaks-rust.zip`. |

See [docs/parity.md](docs/parity.md) for feature parity with the original plugin and device test records. See [docs/ui-review/status.md](docs/ui-review/status.md) for the UI review status and fix plan.

## Tools and quality gates

On Linux, install Node 24, pnpm 10.33.0, rustup, `readelf`, and `zip`. `rust-toolchain.toml` selects Rust 1.98.1, Clippy, rustfmt, and the `x86_64-unknown-linux-musl` target.

```sh
pnpm install --frozen-lockfile
scripts/quality-gates
pnpm package  # build only the ZIP
pnpm watch    # rebuild the frontend with an inline source map on file changes
```

`scripts/quality-gates` runs these checks:

- `plugin.json` has an empty `flags` array.
- `src/`, `backend-rust/src/`, and `main.py` do not call `sudo` or `pkexec`.
- Rust formatting (`cargo fmt --check`), Clippy (`-D warnings`), and Rust unit tests pass.
- `backend-rust/Cargo.toml` and `package.json` have the same version.
- `main.py` matches `shim/main.py` from the pinned `decky-plugin` crate byte for byte.
- TypeScript type checking, frontend tests, and `pnpm audit --prod` pass.
- `pnpm package` builds the ZIP and rejects a backend binary that needs a dynamic loader (`INTERP`).

CI runs `scripts/quality-gates` on pull requests, pushes to `main`, and releases. The dependency audit workflow runs `cargo deny --manifest-path backend-rust/Cargo.toml check advisories bans sources` and `pnpm audit --prod` on pull requests, pushes to `main`, daily schedules, manual runs, and releases. Build-tool advisories from `pnpm audit` do not fail the workflow.

Dependabot groups weekly updates for Cargo, npm, and GitHub Actions. Update `decky-plugin` and major `@types/react` versions manually.

## Backend API

Call backend methods with positional arguments through `callable` from `@decky/api`.

- `installation` is `"user"` or `"system"`.
- `kind` is `"app"` or `"runtime"`.
- `ref` is `application/arch/branch` without a kind prefix.
- `location` is `"home"` or a mounted drive path under `/run/media` or `/mnt`.
- Sizes use bytes. Timestamps use milliseconds since the Unix epoch.

| Method | Arguments | Result |
|---|---|---|
| `get_settings` | | `Settings` |
| `set_settings` | `Partial<Settings>` | `Settings` |
| `list_packages` | | `{ packages: Package[]; degraded: boolean; warning: string \| null }` |
| `list_updates` | | `Update[]` |
| `list_unused` | | `Unused[]` |
| `list_running` | | `string[]` (sorted unique names) |
| `history` | | `{ time_ms: number; message: string; installation: Installation }[]` (newest first, up to 500 entries) |
| `mask` / `unmask` | `ref, installation` | `Action` |
| `install` | `ref, kind, origin, installation, appDataLocation` | `Action` |
| `uninstall` | `ref, kind, installation, noRelated: boolean` | `Action` |
| `update` | `application, arch \| null, branch, remote, installation, keepMask: boolean` | `Action` |
| `repair` | `installation, dryRun` | `Action` (`message` contains up to the last 20 lines of output) |
| `list_appdata` | `location` | `string[]` |
| `migrate_appdata` | `application, source, destination` | `Action` |

`Update` and `Unused` rows include the display `name`. `install` and `update` return `ok: false` when Flatpak changes the app but skips a related part.

Query methods reject with a readable error string on failure. Mutation methods return `{ ok: true, message }` or `{ ok: false, code, message }`, where `code` is `"not_authorized"` or `"failed"`.

## App data storage

When you select a drive under `/run/media` or `/mnt`, the backend stores app data in `.steamos/autoflatpaks/appdata/<app-id>` on that drive. It places a symbolic link in `~/.var/app/<app-id>` pointing to that folder. `migrate_appdata` copies files to a temporary directory first, switches the directory and link atomically, and removes the old copy afterward.

## Security boundary and SteamOS limits

Treat all RPC input as untrusted. Validate package identifiers, installation values, and app data paths in Rust, not only in the UI. Pass arguments directly to programs. Never run a shell.

Keep `plugin.json` `flags` empty. The backend runs as the regular `deck` user (UID 1000) and relies on Flatpak and polkit for authorization. Do not elevate privileges or ask for passwords.

On SteamOS, polkit has these rules:

- Polkit allows system-wide `install`, `uninstall`, and `update` for a member of `wheel`, but only while the local session is active. The session ends when Gaming Mode stops, for example when the user switches to Desktop Mode. Flatpak can then skip a part of a running install.
- Polkit refuses system-wide `mask` and `unmask` without an administrator password. They use the `configure` action, which needs `auth_admin_keep`.
- A real system-wide `flatpak repair` requires UID 0. Dry-run checks (`--dry-run`) work for both user and system installations.

The queue runs in the Steam frontend (`src/store.ts`) and is not saved. A Steam restart stops the changes that did not start yet.

Report denied operations to the caller. Do not retry with higher privileges or switch the target installation.

## Known test gap

We did not test updating a system-wide app from an old version to a new version. Only root can install an old version to test against. See [docs/parity.md](docs/parity.md) for details.

## Updating the SDK

1. Update the `decky-plugin` revision in `backend-rust/Cargo.toml`.
2. Run `cargo update -p decky-plugin --manifest-path backend-rust/Cargo.toml`.
3. Copy `shim/main.py` from the pinned crate to `main.py` without edits.
4. Run `scripts/quality-gates`.
5. Commit `main.py`, `backend-rust/Cargo.toml`, and `backend-rust/Cargo.lock`.

## Versioning and release

Keep the plugin name `AutoFlatpaks (Rust)` in `plugin.json` unchanged. Decky Loader uses this name to identify installs.

This repository follows [Semantic Versioning](https://semver.org/) independently of the original plugin. To prepare a release:

1. Set the same `X.Y.Z` version in `package.json` and `backend-rust/Cargo.toml`.
2. Refresh `backend-rust/Cargo.lock`.
3. Run `scripts/quality-gates`.
4. Push a matching `vX.Y.Z` tag.

The release workflow publishes a GitHub Release with `decky-autoflatpaks-rust.zip` and `decky-autoflatpaks-rust.zip.sha256` after CI and the dependency audit pass.
