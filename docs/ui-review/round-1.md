# UI review

### UI-01 — Queued actions are invisible on package rows
- **Severity:** critical
- **File and line:** `BrowseTab.tsx:72-80`
- **Evidence:** `button()` marks an active queued action solely via `boxShadow: active ? \`inset 0 -4px var(--gpColor-${color})\` : undefined` with no color fallback, background/border change, or icon/text cue. In `queued.png`, `Apply (1)` confirms one queued action (`Hold VdpauInfo (System)`, confirmed by `refusedmodal.png`), yet there are 0 colored pixels in the list area (`y=250..740`) and the bottom pixels of `VdpauInfo (System)`'s eye button (`rgb(50,55,61)`) are visually identical to `VdpauInfo (User)`'s unqueued eye button (`rgb(49,54,60)`).
- **Effect on the user:** Users cannot see which packages or actions are queued before pressing **Apply** (especially dangerous when mixing updates, holds, and uninstalls) and cannot tell whether pressing **A** queued or dequeued an action.

### UI-02 — Filters modal silently hides the `Sort` control below the fold
- **Severity:** critical
- **File and line:** `BrowseTab.tsx:11-33`, `BrowseTab.tsx:111-113`
- **Evidence:** `options()` opens `<ConfirmModal bAlertDialog strTitle="Filters">` without `bAllowFullSize`, and `Options` constrains its `<Focusable>` to `maxHeight: "55vh", overflowY: "auto"`. In `filters.png` (1280×800), only `SEARCH`, `Type`, `Status`, and `Mask` are visible above `Close`; `Sort` is completely hidden below the fold with no scrollbar or scroll indicator.
- **Effect on the user:** Controller and touch users cannot discover the `Sort` option unless they blindly push D-pad Down past `Mask`.

### UI-03 — Main-thread freezes and DOM/spatial-navigation degradation with ~19,000 rows
- **Severity:** critical
- **File and line:** `model.ts:69-86`, `BrowseTab.tsx:20-27`, `BrowseTab.tsx:35-53`, `BrowseTab.tsx:67-95`, `BrowseTab.tsx:107-110`, `BrowseTab.tsx:130-131`
- **Evidence:** Four bottlenecks compound on the ~19,000-package Flathub catalog:
  1. `browse()` (`model.ts:82-83`) calls `a.name.localeCompare(b.name)` inside `.sort()` (~270,000 ICU collator lookups per sort) instead of reusing a cached `Intl.Collator`.
  2. `Options` (`BrowseTab.tsx:20-27`) invokes `change(next)` synchronously on every `Search` keystroke, filtering 19,000 items (allocating a 4-element array and 4 `.toLowerCase()` strings per row) and sorting on the main thread while typing on the SteamOS virtual keyboard.
  3. `PagedList` (`BrowseTab.tsx:35-53`) is append-only (`rows.slice(0, limit)` never unmounts scrolled-off rows), accumulating thousands of DOM nodes and 4–5 Steam spatial-navigation focus targets per row.
  4. `PackageRow` (`BrowseTab.tsx:67-95`) is not `React.memo`-wrapped and receives a brand-new `queued: Set<string>` plus a fresh inline `render` closure on every queue toggle, re-rendering every mounted row when a single button is clicked.
- **Effect on the user:** Typing in Search stutters or stalls the virtual keyboard; scrolling deep into `Not installed` or `All` slows D-pad focus movement and makes every queue toggle sluggish.

### UI-04 — Misaligned action columns break vertical D-pad navigation across rows
- **Severity:** high
- **File and line:** `BrowseTab.tsx:81-94`
- **Evidence:** `PackageRow` only renders the middle `update` button when `p.updateable` is true, letting the `flex: 1` package card widen into the missing slot. In `browse1.png` and `queued.png`, updateable rows (`ProtonUp-Qt`) span `x=99..956` with buttons at `x=969`, `1044`, `1119`, whereas non-updateable rows (`VdpauInfo`) span `x=99..1031` with the eye button shifted 75 px right to `x=1044`.
- **Effect on the user:** Pressing D-pad Down from a Hold (eye) button on an updateable row lands on the next row's package card instead of its Hold button, breaking column-wise gamepad scanning.

### UI-05 — Row action icon buttons are below minimum touch target height
- **Severity:** high
- **File and line:** `BrowseTab.tsx:76-79`
- **Evidence:** `style={{ minWidth: 42, width: 42, padding: 0 }}` removes `DialogButton`'s vertical padding. In `browse1.png` and `queued.png`, each row icon button renders at **63 × 30 screen px (42 × 20 CSS px)**, compared to 60 screen px toolbar buttons and 87 screen px package cards.
- **Effect on the user:** On the Steam Deck's 7" touchscreen (~215 PPI), a 30 px (~3.5 mm) tall button is difficult to tap accurately and makes mis-tapping adjacent rows or the uninstall trash icon likely.

### UI-06 — Focus loss and jarring scroll resets after state changes
- **Severity:** high
- **File and line:** `SettingsPage.tsx:66`, `BrowseTab.tsx:38-41`, `BrowseTab.tsx:108-110`, `BrowseTab.tsx:129`, `HistoryTab.tsx:11-27`
- **Evidence:**
  1. `SettingsPage.tsx:66`: clicking `Retry loading settings` sets `busy`, immediately unmounting `{!settings && !busy && <DialogButton ...>}` while all other buttons are disabled, dropping focus to `document.body` (unlike `decky-storage-cleaner-rust/src/index.tsx:168-186`, which restores focus on list/button replacement).
  2. `BrowseTab.tsx:38-41`: `PagedList`'s `useEffect([rows])` resets `limit` to 100 and calls `scrollTo(0, 0)` on any `rows` array identity change. Under `Status: Queued`, dequeuing a row unmounts the focused row and jumps to the top; after `Apply`, `reload()` replaces `packages` and yanks a deep-scrolled user back to row 1.
  3. `HistoryTab.tsx:13-22`: whenever `completed` increments (including background scheduled updates), `setStatus("Loading")` unmounts `<PagedList>` for an unfocusable `<SteamSpinner />`, wiping scroll position and focus.
- **Effect on the user:** Controller users lose focus or get snapped back to the top of long lists mid-task, requiring extra navigation to recover their place.

### UI-07 — `Lines` modals have missing/faint focus visibility, silent overflow clipping, and tedious D-pad traversal
- **Severity:** high
- **File and line:** `SettingsPage.tsx:29-33`, `SettingsPage.tsx:45-51`, `BrowseTab.tsx:55-65`, `BrowseTab.tsx:118-119`, `AdvancedTab.tsx:7-17`
- **Evidence:**
  1. In `updatesmodal.png`, `Available updates` holds 25 items (`settings1.png` shows `View (25)`), yet `Lines`'s `maxHeight: "45vh"` clips cleanly after 5 rows with no scrollbar and no item count—and **no element shows visible focus** (all 5 rows are `rgb(35,38,46)`, `Close` is `rgb(50,55,61)`).
  2. Each line is rendered as a separate `<Field focusable />` without `highlightOnFocus`, producing only a faint grey shift when focused (`refusedmodal.png`: `rgb(56,58,65)` vs `rgb(35,38,46)`) and forcing controller users to press D-pad Down through every line (25 presses in `Available updates`, 7–10 in `details()`, or blank lines from `text.split("\n")` in `AdvancedTab.tsx:8`) to reach the modal's bottom button.
  3. `details()` (`BrowseTab.tsx:64`) and the removal confirmation modal (`BrowseTab.tsx:118-119`) omit `bAllowFullSize`.
- **Effect on the user:** Users cannot tell a list modal has more items below the fold, cannot see where focus is, and have to tap D-pad Down dozens of times to reach **Remove packages** / **Apply** / **Close**.

### UI-08 — Failed batch changes are masked by normal status text, cannot be dismissed, and misreport outcomes
- **Severity:** high
- **File and line:** `SettingsPage.tsx:35-43`, `store.ts:120-121`
- **Evidence:**
  1. In `refused.png`, immediately after `Hold VdpauInfo (System)` fails, `<Status />` still prints `"25 updates available"` in normal white text beside a neutral `View errors (1)` button because `store.ts` puts batch errors in `failures` while leaving `error` empty.
  2. `SettingsPage.tsx:38` uses `color: "var(--gpColor-Red)"` without a fallback (compare `decky-storage-cleaner-rust/src/index.tsx:78`: `var(--gpColor-Red, #ec5d5e)`).
  3. `store.ts` provides no action to clear `failures`, so `View errors (1)` lingers across Settings, Browse, and Advanced (`tab-advanced.png`) until another batch job runs.
  4. `store.ts:121` toasts `"0/1 packages modified"` even when all actions failed or when running holds or app-data migrations.
- **Effect on the user:** Users can miss that their change failed, get confused by stale error buttons on unrelated tabs, and see misleading toast text (`"0/1 packages modified"`) after a refused hold or migration.

### UI-09 — Footer advertises `X APPLY QUEUE` when disabled and keeps OK hints on disabled row buttons
- **Severity:** high
- **File and line:** `BrowseTab.tsx:76`, `BrowseTab.tsx:121-122`
- **Evidence:** `BrowseTab` unconditionally sets `onSecondaryButton={apply}` and `onSecondaryActionDescription="Apply queue"`. In `browse1.png` and `refused.png`, the footer displays `X APPLY QUEUE` even while `Apply (0)` is disabled and `apply()` is a no-op (contrast `decky-storage-cleaner-rust/src/index.tsx:261-262`, which omits the secondary handler/description when empty or busy and includes the count). Likewise, `BrowseTab.tsx:76` keeps `onOKActionDescription={hint}` even when `disabled || blocked` is true.
- **Effect on the user:** The controller footer promises actions that silently do nothing when pressed, making the UI feel broken or unresponsive.

### UI-10 — Screen reader labels on row action buttons omit package name, toggle state, and proper button attachment
- **Severity:** high
- **File and line:** `BrowseTab.tsx:72-80`
- **Evidence:** Screenshots show SteamOS's screen reader active (`SCREEN READER ENABLED`), yet `aria-label={hint}` is placed on a child `<span>` rather than on `<DialogButton>`, omits `p.name`, omits `aria-pressed={active}`, does not set `aria-hidden` on the SVG icon (contrast `decky-storage-cleaner-rust/src/index.tsx:268-280`, `index.tsx:333`), and uses programmer wording (`"Queue hold"` / `"Dequeue hold"`).
- **Effect on the user:** Screen reader users moving across package rows cannot tell which app an icon button acts on or whether the action is currently queued.

### UI-11 — Long operations show no spinner or progress bar
- **Severity:** medium
- **File and line:** `SettingsPage.tsx:35-43`, `SettingsPage.tsx:67-72`, `store.ts:105-124`, `AdvancedTab.tsx:56-74`
- **Evidence:** During multi-minute operations (`Update All`, `Apply`, `Migrate`, `Repair`), `<Status />` renders only static plain text (`busy`), with no `<SteamSpinner>` or `<ProgressBar>`, and triggering buttons stay statically labeled (contrast `decky-storage-cleaner-rust/src/index.tsx:253` which switches `"Clear"` to `"Clearing…"`). Although `store.ts` iterates `i + 1` of `jobs.length`, it does not expose numeric progress to render a progress bar.
- **Effect on the user:** Long Flatpak downloads, repairs, and app-data migrations look frozen, encouraging users to put the device to sleep or force-close Steam mid-operation.

### UI-12 — Package row metadata truncates off on long package names
- **Severity:** medium
- **File and line:** `BrowseTab.tsx:84-88`
- **Evidence:** `p.name`, `size(packageSize(p))`, the `User`/`System` badge, `Held`/`Held by parent`, and `Update available` all sit inside a single `whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"` div. Contrast `decky-storage-cleaner-rust/src/index.tsx:282-290`, which applies `ellipsis` only to the name (`flex: 1, minWidth: 0`) and keeps metadata non-shrinking.
- **Effect on the user:** Packages with long names (common for Flatpak runtimes and extensions) push size, `User`/`System` scope, `Held`, and `Update available` off the right edge.

### UI-13 — Browse tab hides active filters/result counts and misreports load failures as `"No matching packages."`
- **Severity:** medium
- **File and line:** `BrowseTab.tsx:98-105`, `BrowseTab.tsx:123-129`
- **Evidence:**
  1. When `!settings && !busy` (settings failed to load) or when `store.refresh()` fails (`packages === null`), `!packages && busy` is false and `rows.length === 0`, so `BrowseTab` renders `"No matching packages."`; if `!settings`, `Refresh` is also disabled with no retry button.
  2. In `browse1.png`, the toolbar (`Refresh`, `Filters`, `Apply (0)`) shows neither how many packages matched nor that the default filter (`Type: App, Status: Installed`) is hiding uninstalled Flathub apps.
- **Effect on the user:** New users opening **Manage Packages** see only installed apps with no cue that a filter is active or how to browse Flathub, and users hitting a load error are falsely told no packages match with no recovery path when settings failed to load.

### UI-14 — Nested scroll containers and unseparated list-to-status boundary in `ManagerPage` / `BrowseTab`
- **Severity:** medium
- **File and line:** `ManagerPage.tsx:12-19`, `BrowseTab.tsx:45`, `BrowseTab.tsx:128-131`, `HistoryTab.tsx:23-24`
- **Evidence:** `ManagerPage` wraps every tab in `<div style={{ height: "100%", overflowY: "auto", padding: "0 4vw 16px" }}>` even though `BrowseTab` and `HistoryTab` scroll inside `PagedList` (`overflowY: "auto"`) and `AdvancedTab`/`AboutTab` render `<DialogBody>`. This creates nested scroll containers, costs an extra 24 px of bottom dead space on `Browse` and `Logger` (clipping at `y=716` in `browse1.png` and `tab-logger.png` vs `y=740` in `tab-advanced.png`), and in `queued.png` the scrolled `ProtonPlus` row and its icon buttons clip directly against the bottom of `<Status />` with no margin or divider.
- **Effect on the user:** Touch scrolling can get trapped by the wrong container, vertical space is wasted in the package list, and scrolled rows appear jammed underneath the status bar.

### UI-15 — Inconsistent native Settings layout, missing `menuLabel`/`childrenContainerWidth="fixed"`, and misleading `"Location unavailable"` loading state
- **Severity:** medium
- **File and line:** `SettingsPage.tsx:10-27`, `SettingsPage.tsx:66`, `SettingsPage.tsx:85-113`, `AdvancedTab.tsx:48-55`, `AdvancedTab.tsx:65-68`, `BrowseTab.tsx:28-31`
- **Evidence:**
  1. All 7 `<Dropdown>`s omit `menuLabel` and their parent `<Field>`s omit `childrenContainerWidth="fixed"`, causing uneven dropdown widths in `settings3.png` (`All users (system)` vs narrow `/home`) and `filters.png` (contrast `decky-syncthing-rust/src/components/SettingDropdown.tsx:55-64` and `decky-syncthing-rust/src/components/settings/pages/SettingsPage.tsx:46`).
  2. `SettingsPage.tsx:66` renders a bare full-width `<DialogButton>` directly inside `<DialogControlsSection>` instead of wrapping it in `<Field>` (contrast `decky-storage-cleaner-rust/src/index.tsx:303-305` and `decky-syncthing-rust/src/components/settings/pages/SettingsPage.tsx:169-172`), and `SettingsPage.tsx:85-113` omits the `Automatic updates`, `Notifications`, and `New apps` sections until `settings` loads, shifting the page.
  3. While `useFolders()` is still loading, `strDefaultLabel="Location unavailable"` (`SettingsPage.tsx:110`, `AdvancedTab.tsx:49`, `AdvancedTab.tsx:53`) displays an error label instead of `"Loading…"`. Also, `SettingsPage.tsx:103-111` does not pass `disabled={locationDisabled}` to either `<Field>` and omits `"Finish the queue before changing locations."` on `Default app data location`.
- **Effect on the user:** Controls look misaligned compared to native Steam Settings, dropdown popups lack headers, the Settings page jumps after load, and drive selectors briefly warn `"Location unavailable"` while loading.

### UI-16 — `AdvancedTab` defaults Source/Destination to the same drive without explanation and places Updates status under `Settings`
- **Severity:** medium
- **File and line:** `AdvancedTab.tsx:23-27`, `AdvancedTab.tsx:40-45`, `AdvancedTab.tsx:56-58`
- **Evidence:**
  1. `source` and `destination` both initialize to `settings?.appDataLocation ?? "home"` (and never sync if `settings` loads after mount). In `tab-advanced.png`, both show `/home` and `Migrate` is disabled with no explanation—even when only one drive is present.
  2. In `tab-advanced.png`, `<Status />` (`25 updates available   View errors (1)`) sits inside the `"Settings"` section directly above `Aggressive package filtering`, unrelated to that section heading.
- **Effect on the user:** Users see a disabled **Migrate** button without knowing whether they need a second drive or just need to pick a different destination, and see an out-of-place updates counter labeled `"Settings"`.

### UI-17 — Technical jargon and raw Flatpak IDs in user-facing labels and modals
- **Severity:** medium
- **File and line:** `ManagerPage.tsx:16`, `BrowseTab.tsx:13-14`, `BrowseTab.tsx:58`, `AdvancedTab.tsx:15`, `AdvancedTab.tsx:31`, `AdvancedTab.tsx:43`, `SettingsPage.tsx:49`, `SettingsPage.tsx:88`, `store.ts:138`
- **Evidence:**
  - `tab-logger.png`: tab is titled `LOGGER` while `HistoryTab.tsx:17` says `"No history yet."`.
  - `filters.png`: filter is labeled `Mask` even though its own options say `Held` / `Not held`, and Status uses `Updateable`.
  - `tab-advanced.png`: `Aggressive package filtering` says `"Hide BaseApp, BaseExtension, Debug, Sources and end-of-life packages."` (contrast `AboutTab.tsx:11`: `"developer and end-of-life packages"`), and `confirmMove` warns `"WARNING: This procedure WILL overwrite on file conflicts ... and symlink the target directory to \"~/.var/app\""` (jargon + redundant ALL-CAPS inside `bDestructiveWarning`).
  - `refusedmodal.png` and `updatesmodal.png` show raw reverse-DNS IDs (`org.freedesktop.Platform.VdpauInfo`, `net.davidotek.pupgui2.Locale`) instead of human app names (`VdpauInfo`, `ProtonUp-Qt`), and `details()` uses `"Reference"` / `"Origin"`.
  - `settings2.png`: `"Check every 0d 12h 0m"` displays zero components in terse shorthand.
- **Effect on the user:** Nontechnical Steam Deck users face unfamiliar Flatpak/Linux terminology (`Logger`, `Mask`, `symlink`, `BaseApp`, reverse-DNS IDs) instead of plain English matching the app names they clicked.

### UI-18 — `HistoryTab` error state lacks error styling and a retry button
- **Severity:** medium
- **File and line:** `HistoryTab.tsx:14-22`
- **Evidence:** When `history()` rejects, `setStatus(message(error))` reuses the same `status` string as `"No history yet."` and renders `<Field focusable label={status} />` with no error color and no **Try Again** button.
- **Effect on the user:** If loading history fails, users cannot retry without switching away and back, and the failure looks like an ordinary empty-state message.

### UI-19 — `Minutes` slider silently snaps back from 0 to 5 when `Days=0, Hours=0`, and sliders lack unit suffixes
- **Severity:** low
- **File and line:** `SettingsPage.tsx:53-55`, `SettingsPage.tsx:89-90`, `model.ts:110-112`
- **Evidence:** All three `<SliderField>`s pass `min={0}` without `valueSuffix` (`settings2.png` shows bare `0` and `12`). When `days === 0 && hours === 0`, sliding `Minutes` to `0` is silently clamped back to `5` by `joinInterval()`.
- **Effect on the user:** Pushing D-pad Left on `Minutes` at `5` appears broken because the thumb refuses to reach `0` without explanation.

### UI-20 — Read-only focusable `<Field>` rows omit `highlightOnFocus`
- **Severity:** low
- **File and line:** `SettingsPage.tsx:38`, `SettingsPage.tsx:88`, `SettingsPage.tsx:116`, `HistoryTab.tsx:22`, `HistoryTab.tsx:24`, `AboutTab.tsx:7-12`, `BrowseTab.tsx:129`
- **Evidence:** All focusable read-only `<Field focusable ...>` rows omit `highlightOnFocus` (contrast `decky-storage-cleaner-rust/src/index.tsx:271-272`).
- **Effect on the user:** When scrolling through Help, History, or status rows with the D-pad, the focused card has very low visual contrast against unfocused cards.

### UI-21 — Hardcoded `paddingTop: 40` and duplicate `FaBoxOpen` Settings sidebar icon
- **Severity:** low
- **File and line:** `ManagerPage.tsx:13`, `index.tsx:15`
- **Evidence:** `ManagerPage` hardcodes `paddingTop: 40` instead of Steam's CSS variable `var(--basicui-header-height, 40px)` (compare `decky-syncthing-rust/src/style.css:62`, `style.css:128`). In `settings1.png`, `AutoFlatpaks` uses the exact same `FaBoxOpen` icon as `Storage Cleaner` right above it.
- **Effect on the user:** Top spacing can drift if Steam changes header height, and adjacent plugins in the Settings sidebar are harder to tell apart at a glance.

---

# Fix plan

| ID | Severity | Exact change (component, prop, file) | How to verify |
| --- | --- | --- | --- |
| UI-01 | critical | In `BrowseTab.tsx:72-80` (`PackageRow` `DialogButton`), replace the unfallback `var(--gpColor-${color})` `boxShadow` with an explicit fallback color map (`uninstall: "var(--gpColor-Red, #de3618)"`, `mask/unmask: "var(--gpColor-Yellow, #ffc53d)"`, `install/update: "var(--gpColor-Green, #59bf40)"`) applied as a solid border + tinted background (`border: \`2px solid ${accent}\``, `background: ...`) and show a queued badge text inside the row card (e.g. `· Queued: Hold`) so the state is visible without relying on color alone. | On SteamOS, queue Hold, Update, Install, and Uninstall on visible rows in Browse; verify the active button has a high-contrast colored border/fill and the row shows the queued action text, and both clear immediately on second press. |
| UI-02 | critical | In `BrowseTab.tsx:112`, add `bAllowFullSize` to `<ConfirmModal bAlertDialog bAllowFullSize strTitle="Filters">`; in `BrowseTab.tsx:25`, remove the restrictive `maxHeight: "55vh"` (or raise to `maxHeight: "70vh"`) and set `padding="compact"` on the filter `<Field>`s so all 5 controls (`Search`, `Type`, `Status`, `Mask/Hold`, `Sort`) fit on screen at 1280×800 without scrolling. | Press **Y** on Browse at 1280×800; confirm `Search`, `Type`, `Status`, `Hold`, `Sort`, and `Close` are all simultaneously visible without scrolling. |
| UI-03 | critical | 1) In `model.ts:82-83`, hoist `const collator = new Intl.Collator(undefined, { sensitivity: "base" });` and use `collator.compare(a.name, b.name)` in `browse()`. 2) In `BrowseTab.tsx:18-27`, debounce `change(next)` by ~200 ms for `search` updates (flushing on unmount/close). 3) Wrap `PackageRow` in `React.memo` and pass primitive `queuedMask`/`queuedUpdate`/`queuedInstall` booleans instead of the `Set` and inline `render` closure. 4) Replace append-only `rows.slice(0, limit)` in `PagedList` (`BrowseTab.tsx:35-53`) with a fixed-row-height windowed slice (`start..end` + top/bottom spacer `div`s with overscan ~15 rows) while keeping the focused row mounted. | Set `Type: All`, `Status: All` (~19,000 rows). Type rapidly into Search and verify no keyboard stall; hold D-pad Down past row 500 and verify DOM node count stays bounded (~40–50 rows) and toggling a queue button commits in <16 ms. |
| UI-04 | high | In `BrowseTab.tsx:81-94`, render a non-focusable placeholder `<div style={{ width: 44, flexShrink: 0 }} aria-hidden />` in place of the `update` button when `!p.updateable` (keeping all rows to the same 3-column action grid width so every package card ends at the exact same x-coordinate). | Open Browse with both updateable (`ProtonUp-Qt`) and non-updateable (`VdpauInfo`) rows visible; move focus to `ProtonUp-Qt`'s Hold button and press D-pad Down—confirm focus lands directly on `VdpauInfo`'s Hold button. |
| UI-05 | high | In `BrowseTab.tsx:77`, change icon `DialogButton` style from `minWidth: 42, width: 42, padding: 0` to `minWidth: 44, width: 44, minHeight: 44, height: 44, padding: 0, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0`. | Inspect Browse at 1280×800 and verify row icon buttons render at ≥66×66 screen px (44×44 CSS px) with centered icons and comfortable touch spacing. |
| UI-06 | high | 1) In `SettingsPage.tsx:66`, keep the Retry button mounted while retrying (`disabled={!!busy}`) or restore focus to the section's first focusable control via `useLayoutEffect` (house pattern in `decky-storage-cleaner-rust/src/index.tsx:168-186`). 2) In `BrowseTab.tsx:38-41`, pass a `resetKey` (serialized filter criteria) to `PagedList` so `scrollTo(0, 0)` only fires when filters change—not on queue dequeue or post-apply reload—and restore focus to the adjacent row when a row unmounts under `Status: Queued`. 3) In `HistoryTab.tsx:13-22`, only show `<SteamSpinner />` on initial load (`rows.length === 0`), refreshing silently when `completed` increments. | 1) Trigger settings load failure and click Retry with controller; confirm focus is never lost to `body`. 2) Filter `Status: Queued` with 2 items, dequeue item 1; confirm focus moves to item 2. 3) Scroll past row 100 in Browse, apply 1 change; confirm scroll position is preserved after reload. 4) Stay on History tab while a background check finishes; confirm focus and scroll position stay intact. |
| UI-07 | high | 1) In `SettingsPage.tsx:29-33`, raise `Lines` height to `maxHeight: "60vh"` with `overflowY: "auto"` and render lines as a single scrollable `Focusable` list container (or `highlightOnFocus` on `<Field>` only when interactive) filtering out empty strings (`lines.filter(Boolean)`), so D-pad Down reaches the modal footer button cleanly while D-pad scrolls the box (or add a summary count line like `25 updates · 157 MB total` in `Updates` at `SettingsPage.tsx:45-51`). 2) Add `bAllowFullSize` to `details()` (`BrowseTab.tsx:64`) and removal `ConfirmModal` (`BrowseTab.tsx:118`). | Open `Available updates` (25 items), `Package details`, `Failed changes`, and `Maintenance` report modals with controller only; verify focus is clearly visible immediately on open, the count of items is clear, no blank rows appear, and `Close` / `Apply` / `Remove packages` is reachable without pressing D-pad Down 25 times. |
| UI-08 | high | 1) In `store.ts:247-265`, expose `clearFailures: () => patch({ failures: [] })`. 2) In `SettingsPage.tsx:35-43`, prioritize `failures.length > 0` in `<Status />` label (`\`${failures.length} change${failures.length === 1 ? "" : "s"} failed\``), use `color: "var(--gpColor-Red, #ec5d5e)"` for both `error` and `failures.length > 0`, and call `store.clearFailures()` via `strCancelButtonText="Dismiss"` / `onCancel` or on modal `onOK`. 3) In `store.ts:121`, report failures explicitly in the toast (e.g., `${ok} of ${jobs.length} changes completed (${failures.length} failed)` when `failures.length > 0`). | Queue a Hold on a System package (`VdpauInfo (System)`) and Apply; confirm `<Status />` shows red `"1 change failed"` beside `View errors (1)`, toast states failure clearly, and closing/dismissing the error modal clears the banner across Browse, Advanced, and Settings. |
| UI-09 | high | 1) In `BrowseTab.tsx:121-122`, compute `const canApply = !busy && queue.length > 0;` and pass `onSecondaryButton={canApply ? apply : undefined}` and `onSecondaryActionDescription={canApply ? \`Apply queue (${queue.length})\` : undefined}`. 2) In `BrowseTab.tsx:76`, pass `onOKActionDescription={disabled || blocked ? undefined : hint}`. | Open Browse with an empty queue; confirm `X APPLY QUEUE` is absent from the footer. Queue 1 item; confirm `X APPLY QUEUE (1)` appears and triggers Apply. Focus a disabled/blocked row button; confirm footer shows no misleading `Queue ...` OK prompt. |
| UI-10 | high | In `BrowseTab.tsx:72-80`, move `aria-label` onto `<DialogButton>` with package name and plain wording (`\`${active ? "Cancel" : "Queue"} ${labels[action].toLowerCase()} for ${p.name}\``), add `aria-pressed={active}` on `<DialogButton>`, and render `<span aria-hidden="true">{icon}</span>` (removing `title` and inner `aria-label`). | Enable SteamOS Screen Reader and navigate across package row icon buttons with D-pad; confirm each button announces the action, package name, and pressed/toggled state. |
| UI-11 | medium | 1) In `store.ts:105-124`, add optional `progress: { current: number; total: number } | null` to `State` (updated per job in `process()`, cleared in `finally`). 2) In `SettingsPage.tsx:35-43`, render `<ProgressBar nProgress={...} />` when `progress` is set or a compact `<SteamSpinner />` beside `busy` text when indeterminate. 3) Update button labels while busy in `SettingsPage.tsx:68-71` and `AdvancedTab.tsx:57-73` (e.g. `busy ? "Working…" : ...`). | Trigger `Check for Updates`, `Update All`, and `Apply` on multiple items; confirm an animated spinner or determinate progress bar is visible in `<Status />` for the entire operation. |
| UI-12 | medium | In `BrowseTab.tsx:84-88`, make the title line `display: "flex", alignItems: "center", gap: 6, minWidth: 0`, wrap `<strong>{p.name}</strong>` in `overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", minWidth: 0, flexShrink: 1`, and give size, `User`/`System` badge, `Held`, and `Update available` `whiteSpace: "nowrap", flexShrink: 0`. | Browse `Type: Runtime, Status: All` where long names exist (e.g. `org.freedesktop.Platform.VulkanLayer.*`); verify the name ellipsizes while size, scope badge, `Held`, and `Update available` remain fully readable. |
| UI-13 | medium | 1) In `BrowseTab.tsx:129`, branch on `!settings && !busy` (render `<Field label="Could not load settings"><DialogButton onClick={store.loadSettings}>Try Again</DialogButton></Field>`) and `!packages && !busy` (render `<Field label="Could not load packages"><DialogButton onClick={store.refresh}>Try Again</DialogButton></Field>`) before falling through to `"No matching packages."`. 2) Show the active filter summary and match count in `BrowseTab` (e.g. `Filters` button label or compact subtitle like `7 installed apps · Press Y to filter or browse Flathub`). | Simulate settings/catalog load failure and confirm a `Try Again` row appears instead of `"No matching packages."`. Open Browse normally and confirm the active filter scope and match count are visible without opening Filters. |
| UI-14 | medium | 1) In `ManagerPage.tsx:12-19`, use `overflow: "hidden"` (instead of `overflowY: "auto"`) and `padding: "0 4vw"` on the wrapper for `Browse` and `History` tabs (which scroll inside `PagedList`), and remove the extra outer scroll wrapper around `AdvancedTab`/`AboutTab` `<DialogBody>`. 2) Add `marginTop: 8, borderTop: "1px solid rgba(255,255,255,0.08)"` on `PagedList` in `BrowseTab.tsx:45`. | Scroll Browse, Logger, Advanced, and About via both D-pad and touchscreen drag; verify no double scrollbars/stuck scroll, full vertical utilization above the footer, and clean separation below `<Status />`. |
| UI-15 | medium | 1) Add `childrenContainerWidth="fixed"` on all dropdown `<Field>`s and `menuLabel` on all `<Dropdown>`s in `SettingsPage.tsx:103-111`, `AdvancedTab.tsx:48-68`, and `BrowseTab.tsx:28-31`. 2) Wrap Retry in `<Field label="Could not load settings" description={error}><DialogButton ...>Try Again</DialogButton></Field>` at `SettingsPage.tsx:66` and keep sections mounted (disabled) while `!settings`. 3) Add `loading` boolean to `useFolders()` (`SettingsPage.tsx:10-27`) so `strDefaultLabel={loading ? "Loading…" : "Location unavailable"}`. 4) Pass `disabled={locationDisabled}` to both `New apps` `<Field>`s and show `"Finish the queue before changing locations."` on `Default app data location` when `queue.length > 0`. | Open Settings -> AutoFlatpaks on cold load and check `settings3.png` parity: both dropdowns align at 250 px width, dropdown popups display titles, loading shows `"Loading…"` (not `"Location unavailable"`), and sections do not jump on load. |
| UI-16 | medium | 1) In `AdvancedTab.tsx:23-27`, sync `source` with `settings?.appDataLocation` via `useEffect` (when untouched), default `destination` to the first folder where `data !== source` if one exists, and set `Move all app data`'s `description` to `"Connect another drive to move app data."` when `folders.length < 2` or `"Choose a different source and destination."` when `source === destination`. 2) Render `<Status />` in its own top container (or only when `busy || error || failures.length > 0`) rather than under `"Settings"` (`AdvancedTab.tsx:40-45`). | Open Advanced on a 1-drive device (no SD card) and a 2-drive device; verify `Migrate` explains why it is disabled on 1 drive, pre-selects the other drive on 2 drives, and `"Settings"` no longer contains `"25 updates available"`. |
| UI-17 | medium | 1) Rename `"Logger"` -> `"History"` (`ManagerPage.tsx:16`), `"Mask"` -> `"Hold"` and `"Updateable"` -> `"Updates available"` (`BrowseTab.tsx:13-14`), `"Reference"` -> `"Package ID"` and `"Origin"` -> `"Source"` (`BrowseTab.tsx:58`). 2) Rewrite `Aggressive package filtering` description (`AdvancedTab.tsx:43`) to `"Hide developer, debug, and end-of-life packages."` and `confirmMove` body (`AdvancedTab.tsx:31`) to plain English (`"Existing files with the same name at the destination will be overwritten, and SteamOS will link app data to the new drive. This may take several minutes."`). 3) Use `p.name` in `store.ts:138` (`job.label`), resolve display names from `state.packages` via `matchPackages` in `Updates` (`SettingsPage.tsx:45-51`) and `unused` (`AdvancedTab.tsx:15`) with fallback to `application`. 4) Omit zero units in `SettingsPage.tsx:88` (e.g. `"Check every 12 hours"`). | Inspect Settings, Filters, Available updates modal, Failed changes modal, History tab, and Advanced tab; confirm plain-English labels, human app names when catalog is loaded, and natural interval text. |
| UI-18 | medium | In `HistoryTab.tsx:10-22`, split `error` state from `loading`/`empty`, extract `load()`, and when `error` is set render `<Field label="Could not load history" description={<span style={{ color: "var(--gpColor-Red, #ec5d5e)" }}>{error}</span>}><DialogButton onClick={load}>Try Again</DialogButton></Field>`. | Force `history()` RPC to reject; confirm red error description and a working **Try Again** button appear instead of a plain status row. |
| UI-19 | low | In `SettingsPage.tsx:53-55`, `SettingsPage.tsx:89-90`, pass `min={key === "minutes" && interval.days === 0 && interval.hours === 0 ? 5 : 0}` and `valueSuffix` (`" d"`, `" h"`, `" min"`) to each `<SliderField>`. | Set `Days=0, Hours=0` in Settings -> AutoFlatpaks; verify `Minutes` stops cleanly at `5 min` without snapping back from `0` and all sliders show units. |
| UI-20 | low | Add `highlightOnFocus` to all focusable read-only `<Field>` elements in `SettingsPage.tsx:38`, `SettingsPage.tsx:88`, `SettingsPage.tsx:116`, `HistoryTab.tsx:22-24`, `AboutTab.tsx:7-12`, and `BrowseTab.tsx:129`. | Navigate About, History, and Settings read-only fields with D-pad; confirm each focused row clearly highlights. |
| UI-21 | low | In `ManagerPage.tsx:13`, replace `paddingTop: 40` with `paddingTop: "var(--basicui-header-height, 40px)"`. In `index.tsx:3`, `index.tsx:15`, `index.tsx:22`, replace `FaBoxOpen` with a distinct icon from `react-icons/fa` (e.g. `FaCubes` or `FaLayerGroup`). | Open Steam Settings sidebar alongside Storage Cleaner and open Manage Packages; verify the sidebar icon is visually distinct and the tab bar clears the SteamOS top header cleanly. |
