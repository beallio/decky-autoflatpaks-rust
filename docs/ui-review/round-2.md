# Round 1 items

| ID | Status | Evidence |
| --- | --- | --- |
| UI-01 | fixed | `BrowseTab.tsx:123-163`, `r2-queued.png` — active buttons render colored borders/tints with fallback hex values and rows display `Queued: Uninstall` / `Queued: Hold` text (see UI-22 for focus-state regression on active buttons). |
| UI-02 | fixed | `BrowseTab.tsx:39-48`, `BrowseTab.tsx:211`, `r2-filters.png` — `bAllowFullSize`, `maxHeight: "70vh"`, and a 2×2 compact grid fit `SEARCH`, `Type`, `Status`, `Hold`, `Sort`, and `Close` without scrolling. |
| UI-03 | fixed | `model.ts:70`, `BrowseTab.tsx:20-38`, `BrowseTab.tsx:77-107`, `BrowseTab.tsx:135-163` — hoisted `Intl.Collator`, 200 ms debounced search with unmount flush, 100-row windowed `PackageList`, and `React.memo(PackageRow)` with primitive queue props (verified by device timings: ≤100 mounted rows, 27 ms far-end focus step, 23 ms queue toggle). |
| UI-04 | fixed | `BrowseTab.tsx:160-161`, `r2-queued.png`, `r2-search.png` — non-updateable rows render a 44 px placeholder spacer; all cards end at `x=947` and Hold/Uninstall columns align vertically across rows. |
| UI-05 | fixed | `BrowseTab.tsx:144-145`, `r2-browse.png`, `r2-queued.png` — row icon buttons are 44×44 CSS px (66×66 screen px at 1280×800) with centered icons. |
| UI-06 | fixed | `SettingsPage.tsx:96-111`, `BrowseTab.tsx:81-84`, `BrowseTab.tsx:183-201`, `HistoryTab.tsx:34-37`, `r2-refused.png`, `r2-dismissed.png` — Retry stays mounted in Settings and restores focus on success; `PackageList` resets scroll only on `resetKey` change and restores focus on `Status: Queued` dequeue (scroll and focus stay on `VdpauInfo (System)` after apply); `HistoryTab` keeps `PagedList` mounted during refreshes. |
| UI-07 | fixed | `SettingsPage.tsx:31-54`, `BrowseTab.tsx:120`, `BrowseTab.tsx:218`, `AdvancedTab.tsx:8`, `AdvancedTab.tsx:15`, `r2-updatesmodal.png`, `r2-refusedmodal.png`, `r2-removeconfirm.png` — `Lines` filters blank lines, focuses row 1 on open with `highlightOnFocus`, shows item count and `Press X to jump to the end` (`onSecondaryButton`) for >5 rows, raises height to `60vh`, and all modals set `bAllowFullSize` (see UI-23 for the ineffective blue outline rule). |
| UI-08 | fixed | `SettingsPage.tsx:56-75`, `store.ts:119`, `store.ts:269`, `model.ts:117-120`, `r2-refused.png`, `r2-refusedmodal.png`, `r2-dismissed.png` — red `1 change failed` overrides update count beside `View errors (1)`, closing `Failed changes` (`Dismiss`) calls `store.clearFailures()` and clears the banner, and `completionText()` reports failures explicitly. |
| UI-09 | fixed | `BrowseTab.tsx:142`, `BrowseTab.tsx:213`, `BrowseTab.tsx:224-225`, `r2-browse.png`, `r2-queued.png` — `X APPLY QUEUE` is omitted when empty and shows `X APPLY QUEUE (2)` when queued; disabled/blocked row buttons omit `onOKActionDescription`. |
| UI-10 | fixed | `BrowseTab.tsx:140-150` — `aria-label` (with plain action text + `p.name`) and `aria-pressed={active}` are placed directly on `<DialogButton>`, and the icon is wrapped in `<span aria-hidden="true">`. |
| UI-11 | partly fixed | `SettingsPage.tsx:71-73`, `store.ts:109`, `r2-working.png` — `<SteamSpinner>` and busy button labels (`Updating…`, `Checking…`, etc.) work, but `<ProgressBar nProgress={progress.current / progress.total} />` passes a `0..1` fraction to Steam's `0..100` percentage prop: in `r2-working.png` (`Working 1 of 1: Update VdpauInfo (User)`), the blue bar fills only 8 px of the 805 px track (1%), and multi-item batches stay at 0–1% for the entire run. Fix: pass `indeterminate={progress.total === 1}` and `nProgress={progress.total > 1 ? (progress.current / progress.total) * 100 : undefined}` (or `((progress.current - 1) / progress.total) * 100`). |
| UI-12 | fixed | `BrowseTab.tsx:126-127`, `BrowseTab.tsx:152-157`, `r2-browse.png` — package name ellipsizes inside a flex row while size, `User`/`System` badge, `Held`, and `Update available` use `flexShrink: 0`. |
| UI-13 | fixed | `BrowseTab.tsx:220-222`, `BrowseTab.tsx:231-239`, `r2-browse.png`, `r2-search.png` — `!settings || !packages` renders explicit error rows with `Try Again` before `"No matching packages."`, and a summary line shows count and active filters (`8 packages · Installed apps`, `4 packages · Not installed · apps · “vdpauinfo”`). |
| UI-14 | fixed | `ManagerPage.tsx:12-18`, `BrowseTab.tsx:65-66`, `BrowseTab.tsx:97-98`, `r2-queued.png`, `r2-advanced.png` — outer `overflowY: "auto"` wrapper removed, `AdvancedTab`/`AboutTab` render `<DialogBody>` directly, and `PackageList`/`PagedList` add a clean top margin and divider below the status/summary area. |
| UI-15 | fixed | `SettingsPage.tsx:10-29`, `SettingsPage.tsx:107-160`, `AdvancedTab.tsx:33`, `AdvancedTab.tsx:55-77`, `BrowseTab.tsx:43-46`, `r2-settings3.png`, `r2-dropdown.png`, `r2-advanced.png` — all dropdowns pass `menuLabel` and aligned widths (`childrenContainerWidth="fixed"` or uniform grid), Retry is wrapped in `<Field>`, Settings sections stay mounted while loading, `useFolders()` exposes `loading` (`"Loading…"`), and `New apps` passes `disabled={locationDisabled}` and `queueHint`. |
| UI-16 | fixed | `AdvancedTab.tsx:25-35`, `AdvancedTab.tsx:49`, `r2-advanced.png` — `source` tracks `settings.appDataLocation`, `destination` auto-picks a different drive (`/home` vs `/run/media/deck/AFTEST`), `moveHint` explains single-drive/same-drive states, and `<Status />` is moved out of `Settings` into a conditional top section. |
| UI-17 | fixed | `ManagerPage.tsx:16`, `BrowseTab.tsx:11-15`, `BrowseTab.tsx:113`, `AdvancedTab.tsx:39`, `AdvancedTab.tsx:51`, `SettingsPage.tsx:77-84`, `model.ts:113-116`, `r2-settings2.png`, `r2-updatesmodal.png`, `r2-refusedmodal.png`, `r2-filters.png`, `r2-history.png`, `r2-advanced.png` — renamed `History`, `Hold`, `Updates available`, `Package ID`, `Source`; plain-English `Aggressive package filtering` and `confirmMove`; human app names (`VdpauInfo`) in modals and jobs; natural interval text (`Check every 12 hours`). |
| UI-18 | fixed | `HistoryTab.tsx:10-33` — `error` is separated from `loading`/empty state and renders a red `var(--gpColor-Red, #ec5d5e)` error description with a `Try Again` button. |
| UI-19 | fixed | `SettingsPage.tsx:86-88`, `SettingsPage.tsx:133-135`, `r2-settings2.png` — sliders show `" d"`, `" h"`, `" min"` suffixes and `Minutes` sets `min={5}` when `days === 0 && hours === 0`. |
| UI-20 | fixed | `SettingsPage.tsx:52`, `SettingsPage.tsx:69`, `SettingsPage.tsx:132`, `SettingsPage.tsx:163`, `HistoryTab.tsx:34-37`, `AboutTab.tsx:7-12`, `BrowseTab.tsx:239`, `r2-history.png`, `r2-about.png` — all focusable read-only `<Field>` rows include `highlightOnFocus`. |
| UI-21 | fixed | `ManagerPage.tsx:13`, `index.tsx:3`, `index.tsx:15`, `index.tsx:22`, `r2-settings1.png` — uses `var(--basicui-header-height, 40px)` and `FaCubes` (distinct from Storage Cleaner's `FaBoxOpen`). |

# New findings

### UI-22 — Focused queued action buttons lose focus highlight and drop icon contrast to 1.36:1
- **Severity:** medium
- **File and line:** `BrowseTab.tsx:142-149`
- **Evidence:** When `active` is true, inline `style.background` (`color-mix(in srgb, ${accent} 35%, var(--gpBackground-DarkHard, #171d25))`) overrides Steam's white `:focus` fill on `<DialogButton>`, while Steam's `:focus` rule still switches the icon color from light grey to dark charcoal. In `r2-queued.png`, focus is on `VdpauInfo (User)`'s queued Uninstall button (confirmed by the footer `A CANCEL UNINSTALL`), yet the icon renders as `rgb(35,38,46)` on `rgb(93,38,46)` (1.36:1 contrast ratio) and appears dimmer than the unfocused yellow Hold button directly beneath it (`rgb(220,222,223)` on `rgb(118,105,67)`).
- **Effect:** Controller users cannot tell which queued row button has focus without reading the footer prompt, and the icon on a focused queued Uninstall button is nearly invisible.
- **Exact smallest fix:** Move the active `background` tint out of inline `style` into a stylesheet rule in `BrowseTab` that yields to `:focus`/`.gpfocus` while keeping `border` inline: add `<style>{`button.DialogButton.af-queued:not(:focus):not(.gpfocus) { background: color-mix(in srgb, var(--af-accent) 35%, var(--gpBackground-DarkHard, #171d25)); }`}</style>`, set `className={active ? "af-queued" : undefined}`, and pass `"--af-accent": accent` in `style` instead of `background` at `BrowseTab.tsx:142-148`.

### UI-23 — `.af-line` blue focus outline in `Lines` modals does not render
- **Severity:** low
- **File and line:** `SettingsPage.tsx:46-52`
- **Evidence:** `Lines` injects `.af-line:focus, .af-line:focus-within { outline: 2px solid var(--gpColor-Blue, #1a9fff); outline-offset: -2px; }`, but `r2-updatesmodal.png`, `r2-refusedmodal.png`, and `r2-removeconfirm.png` contain 0 blue outline pixels on the focused row (Steam's dialog CSS overrides `outline` on focused `Field` rows). The focused row renders only at `rgb(56,58,65)`, almost indistinguishable from the unfocused `Apply`/`Cancel`/`Close`/`Dismiss` buttons (`rgb(50,55,61)`).
- **Effect:** In short or single-item dialogs (such as `r2-removeconfirm.png`), users cannot tell at a glance that focus is on the item row rather than a button until they press D-pad Down.
- **Exact smallest fix:** Replace `outline` in `SettingsPage.tsx:46` with an inset `box-shadow` that also matches Steam's gamepad focus classes: `.af-line.gpfocus, .af-line.gpfocuswithin, .af-line:focus, .af-line:focus-within { box-shadow: inset 0 0 0 2px var(--gpColor-Blue, #1a9fff); }`.

### UI-24 — `BrowseTab` error-state `Try Again` button unmounts during retry and drops focus
- **Severity:** low
- **File and line:** `BrowseTab.tsx:231-233`
- **Evidence:** `{!settings || !packages ? (!busy && <Field ...><DialogButton onClick={!settings ? store.loadSettings : store.refresh}>Try Again</DialogButton></Field>) : ...}` unmounts the focused `Try Again` button the instant `busy` becomes non-empty, while `Refresh` and `Apply (0)` are disabled, with no `useLayoutEffect` restoring focus when the retry finishes (unlike `SettingsPage.tsx:96-111`).
- **Effect:** If loading settings or the package catalog fails and the user presses **Try Again** with a controller, focus drops to `document.body`.
- **Exact smallest fix:** Keep the error `<Field>` mounted while retrying (replace `!busy &&` with `disabled={!!busy}` and label `{busy ? "Loading…" : "Try Again"}` on the `<DialogButton>`) and restore focus via `useLayoutEffect` to the first enabled button or package row when `busy` clears and `activeElement === body`.

# Verdict

Open items across both tables (including `partly fixed`):
- **Critical:** 0
- **High:** 0
- **Medium:** 2 (UI-11, UI-22)
- **Low:** 2 (UI-23, UI-24)
