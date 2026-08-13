# Clear Map 3 — Context for Claude Code

## Project Overview

**Clear Map 3** is a fork of **Clear Map** (v2.7.0) — an XO-style evolution built to run **side-by-side** with the
original plugin on the same WordPress install. Everything that could collide (options, AJAX actions, PHP classes,
nonces, JS globals, CSS namespace) was renamed so both plugins can be active at once without conflict.

**GitHub Repo**: https://github.com/dbreck/clear-map-3
**Plugin Location**: `/wp-content/plugins/clear-map-3/`

Compared to Clear Map v2.7.0, Clear Map 3 adds:
- **3D pitch by default** — the map loads tilted; users can toggle it back to flat via the Map Options control.
- **Satellite toggle** — a corner "Map Options" control switches between the base style and satellite imagery, and
  toggles 3D on/off.
- **Chip-grid filter panel** — category filters render as a chip grid instead of the v2 list/pills styles.
- **Right-side POI detail panel** — clicking a POI opens a detail panel (with an image gallery) docked to the side,
  replacing the v2 popup-card pattern.
- **Full identity rename for side-by-side safety** — see below.

### Identity rename (side-by-side safety)

| Concern | Clear Map (v2) | Clear Map 3 |
|---|---|---|
| Options | `clear_map_*` | `clear_map3_*` |
| PHP classes | `Clear_Map_*` | `Clear_Map3_*` |
| AJAX actions | `clear_map_*` | `clear_map3_*` |
| Manage-POI nonce | `clear_map_manage_pois` | `clear_map3_manage_pois` |
| Admin JS global | — | `clearMap3Admin` |
| CSS prefix | `clear-map-*` | `cm3-*` (plus `clear-map-3-admin` wrap class) |

The two plugins' stored data never overlaps. Clear Map 3 can read Clear Map's `clear_map_*` options (see
**Import from Clear Map**, below) but never writes to them.

---

## Plugin Architecture

Same file layout as the parent plugin, renamed:

- **`clear-map-3.php`** — Main plugin file. Wires up all `wp_ajax_clear_map3_*` handlers, loads includes,
  initializes components. Defines `CLEAR_MAP3_VERSION`.
- **`includes/class-admin.php`** — `Clear_Map3_Admin`. WordPress admin interface: Dashboard, Settings, Import POIs,
  Categories & POIs (manage) pages. The settings page fires `do_action('clear_map3_settings_after')` right after
  the settings `</form>`, inside `.wrap` — use this hook to add extra settings-page cards without editing this file.
- **`includes/class-poi-list-table.php`** — `WP_List_Table` for the POI list.
- **`includes/class-frontend.php`** — `Clear_Map3_Frontend`. Shortcode registration.
- **`includes/class-map-renderer.php`** — Renders map HTML, enqueues assets, builds POI/shape GeoJSON for the
  frontend.
- **`includes/class-api-handler.php`** — Geocoding (forward & reverse) via Mapbox/Google APIs.
- **`includes/class-kml-parser.php`** — Parses KML/KMZ files; extracts POIs and boundary shapes.
- **`includes/class-assets.php`** — Asset enqueue management.
- **`includes/class-wpbakery.php`** — `Clear_Map3_WPBakery`. All WPBakery Page Builder element settings (3D/
  satellite/Map Options/POI panel groups live here).
- **`includes/class-importer.php`** — `Clear_Map3_Importer`. Import-from-Clear-Map tool (see below).
- **`includes/class-github-updater.php`** — `Clear_Map3_GitHub_Updater`. GitHub-release-based auto-updates.

### Frontend Assets

- **`assets/js/map.js`** — Map init, POI rendering, clustering, filters, 3D/satellite control, POI detail panel
  (class `ClearMap3`).
- **`assets/css/map.css`** — Map and UI styles (`cm3-*` classes).
- **`assets/js/admin.js`** — Admin page JS (AJAX handlers, modals, bulk actions). Uses `clearMap3Admin.ajaxUrl` /
  `clearMap3Admin.nonce` (localized object) for its requests.
- **`assets/css/admin.css`** — Admin page styles.

### Frontend UI conventions (map.js / map.css)

**Map Options control (`MapOptionsControl`, bottom of `map.js`)** — a custom Mapbox `IControl` in the `top-right`
stack, added *before* `NavigationControl` so it sits at the top of the column.

- It **opens on load** (`this.open()` at the end of `onAdd()`). Only the button and Esc close it — there is
  deliberately **no click-outside dismiss** (it would fire on the first map pan and hide a panel that's meant to be
  visible by default).
- The popover opens to the **left** of its button (`right: calc(100% + 8px); top: 0`), not below it, so it can't
  overlap the zoom/fullscreen groups. `.cm3-map-options-ctl` carries `z-index: 5` for the same reason.
- `NavigationControl` is constructed with `{ showCompass: false }` — no compass / reset-to-north button.

**Surroundings-aware filter panel** — the panel adapts to what shows through it:

- `ClearMap3.updateSurfaceContrast()` toggles **`cm3-on-dark`** on the filter panel when satellite imagery is on
  (`this.satelliteOn`) **and** `isPanelSeeThrough()` reports the panel's *computed* `background-color` alpha is
  `< 0.85`. A solid-background panel never flips, because nothing behind it is visible. Called from
  `addSatelliteLayer()`, `toggleSatellite()`, and `applyResponsiveStyles()` (transparency can differ per
  breakpoint).
- Under `cm3-on-dark`, chips/POI rows become dark translucent glass with light text; **active chips keep their
  category-colour fill**, which reads on either surface.
- **Specificity gotcha**: `.cm3-filter-panel.cm3-chips-frosted .cm3-chip` (3 classes) outranks `.cm3-chip.active`
  (2 classes). Any new active/hover/selected chip state must be restated inside a `.cm3-chips-frosted`-scoped rule
  or the frosted background silently wins and white label text lands on transparent glass.
- The `frosted_glass` = `buttons` setting styles **both** category chips *and* POI rows — POI rows are buttons too.

**Map Options open state** — the popover auto-opens on load only when `map_options_open_default` = yes (WPBakery,
dependent on `show_map_options=yes`; JS `mapOptionsOpenDefault`). `wp_localize_script` string-casts top-level
scalars (`true`→`"1"`, `false`→`""`) — JS boolean flags from `$map_data` must be truthiness-checked, never `=== true`.

**Filter Panel Position (`filter_panel_position`: `overlay` | `above`)** — `above` renders the panel as a full-width
bar in normal flow above the map at EVERY breakpoint (`cm3-pos-above` container class, flex-column container, panel
emitted before `.cm3-stage` via the `$panel_html` nested output buffer in the renderer). The body drops absolutely
over the map (`top:100%`, `background: inherit`), starts collapsed (server-side `collapsed` + `aria-expanded=false`),
and collapses on POI click via a gated hook at the top of `openDetailPanel()`. Above mode bypasses the mobile drawer
machinery and disables `cm3-on-dark` entirely; `filter_panel_width` is ignored. JS: `isAboveMode()`,
`setFilterCollapsed()`; `getFilterPanelPadding()` has an above branch (top inset, capped at 40% of map height).

**Mobile bottom sheet containment** — `.cm3-map-region` carries `overflow: clip` at ≤768 and the drawer's
`max-height` is `min(70vh, calc(100% - 20px))`, so the translate-based sheet can never paint over page content
below the map. Don't remove the clip or revert the max-height.

**Mobile chip columns** — the renderer inlines BOTH `--cm3-chip-cols` and `--cm3-chip-cols-mobile`
(= `min(filter_columns, 2)`); the ≤480 rules use the mobile property for both `.cm3-chip-grid` and
`.cm3-chips-full`. CSS `repeat()` cannot take `min()` as a count — the clamp must stay in PHP.

**POI detail sheet is modal on mobile** — `openDetailPanel()` shows `.cm3-detail-backdrop` (z 1190) and locks page
scroll via `html.cm3-scroll-lock`; `closeDetailPanel()` always undoes both. **The backdrop MUST remain a sibling of
`.cm3-detail-panel` (inserted before it), never a `<body>` child** — Salient's `.container-wrap` (z:11) creates a
stacking context that traps the sheet's z-index, so a root-level backdrop would paint over the sheet and block its
own close button. The site header intentionally stays above the backdrop. The carousel expand button lives at the
image's **bottom-right** (close X owns top-right, count badge bottom-left).

**Uncategorized POIs (`_uncategorized` bucket)** — POIs saved with no category live under the reserved
`clear_map3_pois['_uncategorized']` key (generated category keys can never start with an underscore). They never
appear in the filter panel and can't be toggled; whether they render on the map is per-instance via the WPBakery
`show_uncategorized` setting (Map Display group, default `yes`; JS `showUncategorized`, truthiness-checked). The
"Center On" Home POI always renders regardless of this setting — including in `getAllPoiCoords()` fit-all bounds,
which otherwise skips hidden uncategorized POIs. Gotcha fixed in v3.1.1+: the Home POI is excluded from the
clustered `pois` source, so `setupPoisSource()`'s zero-features early-return must still call `addHomePoiLayer()` +
`setupMapInteractions()` — otherwise a map whose only POI is the Home POI renders nothing.

**Home POI in the filter panel (`show_home_in_filters`, Filter Panel group, default `no`)** — when yes, the
renderer emits the Center On POI as a pinned `.cm3-poi-row.cm3-home-row` above the chip grid: always visible,
never inside a category accordion (so it never duplicates), works for uncategorized Home POIs. It needs no JS
flag — the generic `.cm3-poi-row` hover/click bindings in `setupFilterListeners()` pick it up, and `.cm3-poi-row`
CSS (incl. frosted/on-dark variants) is deliberately not scoped under `.cm3-poi-list`.

**Low-zoom 3D buildings (`buildings_3d_geojson`, Map Display group, dependent on `enable_3d`)** — Mapbox
composite tiles carry almost no building footprints below z15, so 3D maps look flat at z13–14 even when the style
has a native `building-3d` fill-extrusion layer. The setting takes a URL to a site-provided GeoJSON of building
footprints (each feature: a `height` property in meters); `addLowZoomBuildings()` in `map.js` injects it as the
`cm3-buildings-lowzoom` source + fill-extrusion layer (minzoom 12.5, maxzoom 15 — the style's own `building-3d`
takes over at 15+), inserted directly above `building-3d` when present, else below the first symbol layer. It's
called from the **`style.load`** handler so it self-heals after any future `setStyle()`. The `cm3-` layer id keeps
the theme engine from repainting it. SPCC's data file (OSM footprints for St Pete, built in the
`clear-map-3-style-lab` folder — read-only reference) is served from that site's
`wp-content/uploads/clear-map/buildings-spcc.geojson`.

**Coordinate Helper (`coord_helper`, Map Home group, default `no`)** — dev aid for dialing in a map's camera:
when on, a `moveend` listener logs the current view to the console as ready-to-paste element attributes
(`center_lat="…" center_lng="…" zoom="…"` + pitch). No listener is attached when off. Meant to be toggled on
while editing, then off for production.

**Mobile map gestures** — the map is constructed with `cooperativeGestures: <mobile breakpoint>` (one finger
scrolls the page, two pan the map), the touch counterpart of the always-on `scrollZoom: false`.

**Map theme engine (`applyMapTheme()` / `resolveTheme()` in `map.js`)** — global "Map Theme" settings
(`clear_map3_theme_*` options, dedicated **Map Theme** admin page using its own `clear_map3_theme` settings
group — they must never be re-registered into `clear_map3_settings`, or saving the Settings page would null
them out via options.php) re-paint the *base style's* layers at runtime:

- `resolveTheme()` merges the preset (`none`/`light`/`dark` bundles in `CM3_THEME_PRESETS`, or the `custom`
  fields) into a flat overrides object; a missing key means "don't touch that property". **Presets bundle colours
  only** — `poiLabels` (hide the basemap's own POI labels) is independent and honoured with *any* preset,
  including `none`. Preset `none` with POI labels `show` must remain a byte-for-byte no-op.
- `applyMapTheme()` runs on **`style.load`** (fires before `load`, and again after any future `setStyle()`). It
  iterates `getStyle().layers` matching by `type`/`source-layer` — never hardcoded basemap layer ids — and skips
  plugin-owned layers (`CM3_PLUGIN_LAYER_IDS` + any `cm3-` prefix). Mapbox-Standard-based styles hide their layers
  from `getStyle()`; the try/catch degrades that to a single console.warn, no error.
- Plugin layers `poi-labels` / `cluster-count` are created later (in `addClusteringLayers()`, on `load`), so they
  take the theme's label/halo values **at creation time** with the original hardcoded values as fallbacks. Any new
  plugin layer with text should follow that pattern and be added to `CM3_PLUGIN_LAYER_IDS`.
- The renderer passes the settings as `$map_data['theme']` (camelCase keys); the theme sanitizers in
  `class-admin.php` are deliberately real (whitelists, `sanitize_hex_color`, clamped float) — don't copy the older
  bare `register_setting()` calls for new settings.

---

## Import from Clear Map (`includes/class-importer.php`)

`Clear_Map3_Importer` is a self-contained, one-way, read-only-of-source import tool for sites that already run the
original Clear Map plugin and want to seed Clear Map 3 from it.

- **Where it shows up**: a "Import from Clear Map" card on the Clear Map 3 → Settings page, hooked onto
  `clear_map3_settings_after`. It only renders when `get_option('clear_map_pois') !== false` — i.e. only when the
  original plugin's data is actually present on the site.
- **What it copies**: a straight `get_option($source) → update_option($destination)` copy across the full
  `clear_map_*` → `clear_map3_*` option map (POIs, categories, shapes, API keys, building info, cluster/zoom
  settings, subway toggle). It skips any source option that doesn't exist — it never creates an empty Clear Map 3
  option for something the original plugin never had.
- **AJAX**: `wp_ajax_clear_map3_import_from_v2`, nonce action `clear_map3_import_from_v2`,
  `current_user_can('manage_options')` gated. The button asks for JS confirmation before running if Clear Map 3
  already has POI data (it warns the import will overwrite it). Returns
  `{categories, pois, shapes, settings}` counts.
- **Safety**: this class never writes to a `clear_map_*` (no "3") option — only reads. It's safe to run repeatedly;
  each run fully replaces the Clear Map 3 side with whatever is currently in Clear Map v2.

---

## GitHub Updater (`includes/class-github-updater.php`)

Standard GitHub-releases-based updater, configured for `dbreck/clear-map-3`:

- Compares `CLEAR_MAP3_VERSION` (plugin header `Version`, currently `3.1.0`) against the latest GitHub release
  tag via `version_compare()`. PHP's `version_compare()` treats a `-dev` suffix as a pre-release, so
  `version_compare('3.0.0', '3.0.0-dev', '>')` is `true` — a real `3.0.0` release correctly outranks the dev build.
  This is expected and fine; no special-casing needed.
- Looks for a release asset literally named **`clear-map-3.zip`** (`get_download_url()`); falls back to the GitHub
  zipball URL if no matching asset is attached (that fallback extracts to the wrong folder name, so always attach
  the asset — see Release SOP below).
- `fix_source_dir()` re-roots the extracted zip to `clear-map-3/` regardless of what GitHub named the folder.
- `get_repo_release_info()` treats anything other than an HTTP 200 (including the 404 you'll get before any
  releases exist) as "no update info available" and bails out cleanly — no PHP warnings/fatals. It also validates
  the decoded JSON is an object with a `tag_name` before trusting it, guarding against a 200 response with an
  unexpected body.

---

## Release SOP

1. Bump the version in **`clear-map-3.php`** in two places: the `Version:` doc-block header and the
   `CLEAR_MAP3_VERSION` constant.
2. Commit the version bump.
3. Tag and push:
   ```bash
   git tag vX.X.X
   git push origin main
   git push origin vX.X.X
   ```
4. Build the release zip from the **parent directory** (one level above `clear-map-3/`), with `clear-map-3/` at the
   zip root, excluding dev artifacts:
   ```bash
   cd "/Users/dannybreckenridge/Documents/Clear ph/Clear pH Custom WP Plugins"
   rm -f clear-map-3.zip
   zip -r clear-map-3.zip clear-map-3 \
     -x "clear-map-3/.git/*" -x "clear-map-3/.claude/*" -x "clear-map-3/.gitignore" \
     -x "clear-map-3/CLAUDE.md" -x "clear-map-3/*.zip" -x "*.DS_Store"
   ```
5. Create the release with the zip attached:
   ```bash
   cd clear-map-3
   gh release create vX.X.X --title "vX.X.X - Title" --notes "Release notes..." "../clear-map-3.zip"
   ```

**IMPORTANT**: the attached asset must be named **exactly `clear-map-3.zip`** — `get_download_url()` in
`class-github-updater.php` matches on that exact filename. Never rely on GitHub's auto-generated source archives
(they use a version-numbered top-level folder, which breaks `fix_source_dir()`'s assumption of a flat
`clear-map-3/` folder).

---

## End of Context

**Current Version**: 3.3.0
**Current Status**: Released (v3.3.0, 2026-08-13). Live on BTI Partners (mobile filter panel hidden via
`mobile_filters=hidden` pending a dedicated mobile filter UX round). Also deployed on SPCC local
(st-petersburg-country-club.local, plugin symlinked from this repo, contact page): single uncategorized Home POI
(crest SVG icon), custom Studio style with `building-3d`, low-zoom buildings geojson in that site's
`uploads/clear-map/`, `coord_helper` currently ON there — turn off before launch.
