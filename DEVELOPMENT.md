# Development

## Layout

| Path | Purpose |
|---|---|
| `src/` | React frontend for Steam Settings and Manage Packages. `scripts/build-frontend.mjs` bundles it into `dist/index.js` with esbuild. React, React DOM and `@decky/ui` come from Steam and Decky; `@decky/manifest` is `plugin.json`. |
| `backend-rust/` | Native backend, built on `decky-plugin` from [beallio/decky-loader](https://github.com/beallio/decky-loader). |
| `main.py` | Unmodified SDK shim. The Python loader imports it to start and relay calls to `bin/backend`. The Rust loader starts `bin/backend` directly. |
| `scripts/package.sh` | Packages the frontend, static backend, shim, manifests, README and license in `out/decky-autoflatpaks-rust.zip`. |

[docs/parity.md](docs/parity.md) compares the features with the original plugin and records the device tests. [docs/ui-review/](docs/ui-review/status.md) holds the UI review and its fix plan.

## Tools and quality gates

Use Node 24, pnpm 10.33.0, rustup, `readelf` and `zip` on Linux. `rust-toolchain.toml` selects Rust 1.98.1, Clippy, rustfmt and the `x86_64-unknown-linux-musl` target.

```sh
pnpm install --frozen-lockfile
scripts/quality-gates
pnpm package  # build just the ZIP
pnpm watch    # rebuild the frontend with an inline source map on changes
```

The gates check plugin privileges, Rust formatting, Clippy, Rust tests, version agreement, SDK shim parity, TypeScript types, frontend tests and production dependency advisories. They build the ZIP and reject a backend that needs a dynamic loader.

CI also runs `cargo deny --manifest-path backend-rust/Cargo.toml check advisories bans sources` and `pnpm audit --prod` on pull requests, pushes to main, daily and before release. Build-tool advisories from `pnpm audit` are report-only. Dependabot groups weekly updates; update the SDK manually.

## Backend API

Call methods with positional arguments using `callable` from `@decky/api`. `installation` is `user` or `system`, `kind` is `app` or `runtime`, and `ref` is `application/arch/branch` without a kind prefix. A location is `home` or a drive path. Sizes are bytes; timestamps are milliseconds since the Unix epoch.

| Method | Arguments | Result |
|---|---|---|
| `get_settings` | | `Settings` |
| `set_settings` | `Partial<Settings>` | `Settings` |
| `list_packages` | | `{ packages: Package[]; degraded: boolean; warning: string or null }` |
| `list_updates` | | `Update[]` |
| `list_unused` | | `Unused[]` |
| `list_running` | | `string[]` (sorted unique names) |
| `history` | | `{ time_ms: number; message: string; installation: Installation }[]` newest first |
| `mask` / `unmask` | `ref, installation` | `Action` |
| `install` | `ref, kind, origin, installation, appDataLocation` | `Action` |
| `uninstall` | `ref, kind, installation, noRelated: boolean` | `Action` |
| `update` | `application, arch or null, branch, remote, installation, keepMask: boolean` | `Action` |
| `repair` | `installation, dryRun` | `Action` (message contains the output tail) |
| `list_appdata` | `location` | `string[]` |
| `migrate_appdata` | `application, source, destination` | `Action` |

`Update` and `Unused` rows contain the display `name`. `install` and `update` return `ok: false` when Flatpak changed the app but skipped a related part. Queries reject with a readable string on failure. Flatpak operations return `{ ok: true, message }` or `{ ok: false, code, message }`, with `code` set to `not_authorized` or `failed`.

## Security boundary

Treat RPC input as untrusted. Validate package identifiers, installation choices and app data paths in Rust, not just in the UI. Pass arguments directly to programs, never through a shell. Keep `plugin.json` flags empty. The backend runs as `deck` and relies on Flatpak to ask polkit for authorization; it must not elevate privileges or collect passwords.

On SteamOS, polkit allows system-wide install, uninstall and update for a member of `wheel` in an active local session. Changing system masks uses the configure action, which requires `auth_admin_keep`. A real system repair requires UID 0. Report denied operations to the caller rather than retrying with more privileges or changing the target installation.

## Updating the SDK

1. Update the `decky-plugin` revision in `backend-rust/Cargo.toml` and run `cargo update -p decky-plugin --manifest-path backend-rust/Cargo.toml`.
2. Copy the pinned crate's `shim/main.py` to `main.py` without editing it. Run `scripts/quality-gates` and commit both files with the updated Cargo lockfile.

## Versioning and release

Keep the Decky plugin name `AutoFlatpaks (Rust)` stable: Decky uses it to identify installs. Versions follow [Semantic Versioning](https://semver.org/) independently of the original plugin. Set the same `X.Y.Z` in `package.json` and `backend-rust/Cargo.toml`, refresh `backend-rust/Cargo.lock` and run the gates. Only a matching `vX.Y.Z` tag publishes a GitHub Release with the ZIP and its SHA-256 checksum after CI and the audit pass.
