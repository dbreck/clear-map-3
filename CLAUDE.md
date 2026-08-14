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

**POI ordering** — POIs are NOT posts (they live in the `clear_map3_pois` option, category key → ordered array),
so post-order plugins (Simple Custom Post Order etc.) can never sort them. The stored array order IS the frontend
filter-panel order — the renderer deliberately does NOT alphabetize (an old alphabetical usort was removed in
favor of manual ordering). Reorder via drag-and-drop on Categories & POIs → POIs, which only activates when the
list is filtered to a single category with no search and no column sort (`Clear_Map3_POI_List_Table::is_reorder_mode()`)
— that's the only state where DOM row order maps 1:1 to the stored array. In that mode pagination is disabled
(whole category on one page). AJAX `clear_map3_reorder_pois` rebuilds the category array from the submitted list
of current indexes; admin.js then renumbers every row's `data-poi-id`/checkbox value in DOM order so edits and
further drags stay index-correct without a reload. Gotcha (pre-existing): reordering shifts POI indexes, so
WPBakery `center_on`/`open_poi` references ("cat|index") to reordered POIs can go stale — same as deleting or
moving a POI always has.

**Show All POIs by Default (`expand_categories_default`, Filter Panel group, default `no`)** — server-renders every
`.cm3-poi-list` with class `open` + inline `height:auto`, so all category accordions start expanded (no JS flag
needed). The chip-click handler closes ALL other `.open` lists (not just the previously-filtered one) precisely
because several can start open; `openPoiList()` early-returns if the list is already open so GSAP doesn't flash
it from height 0.

**Per-POI marker shape (`poi['marker']`)** — Edit POI modal has a "Marker Shape" dropdown of the global shapes
(`circle/pin/building/house/star/flag/golfball`, '' = use the map's `poi_marker` setting). Precedence on the map:
custom icon image > `poi.marker` > instance `poi_marker`. The shape whitelist lives in three places that must stay
in sync: `CM3_SHAPES` in `map.js`, `$allowed_markers` in `class-map-renderer.php` AND in `ajax_save_poi()`
(`clear-map-3.php`), plus the dropdowns in `class-admin.php` (POI modal) and `class-wpbakery.php` (`poi_marker`).
`golfball` (golf ball on tee, bottom-anchored) was added for SPCC.

**POI list icon (`poi_row_icon`, Filter Panel group, default `photo`)** — `marker` swaps each row's photo-circle
thumb for the POI's actual map marker: custom icon image if set, else the resolved shape (per-POI `marker` or the
instance `poi_marker`) baked to a data URL in the category color via `shapeDataUrl()`/`applyRowMarkerIcons()` in
`map.js` (pure DOM + canvas, runs in `init()` right after `setupFilters()`, before the map is ready). The
`.cm3-thumb-marker` class kills the circle mask/color fill and contains the image.

**Boundary drawing/editing in the picker (Mapbox GL Draw)** — the "Add POIs on Map" picker also carries
`@mapbox/mapbox-gl-draw` v1.4.3 (CDN, manage page only; global `MapboxDraw`, `displayControlsDefault:false`).
"Draw Boundary" → `draw_polygon` mode → on `draw.create` a name bar appears in the toolbar; saving posts to
`wp_ajax_clear_map3_save_drawn_shape`, which creates a `clear_map3_shapes` record with the KML importer's default
styling (restyle on the Shapes tab). Existing shapes load into Draw as editable features
(`clearMap3Admin.pickerShapes`; `pickerState.drawShapeMap` maps draw-feature id → shape id); vertex edits
(`draw.update`) debounce 800ms and save geometry-only to the same endpoint. The endpoint whitelists
Polygon/MultiPolygon and recursively validates/clamps coordinates (`sanitize_shape_geometry()`). **GL Draw's
layers do not survive `setStyle()`** — the picker's satellite toggle snapshots `draw.getAll()`, removes the
control, and re-adds control + features on `style.load`; any future setStyle in the picker must do the same.

**Plan-image → shapes pipeline (proven on Laurelton/Governors Park, 2026-08-14)** — a colorized land-plan image
can be converted to georeferenced KML/GeoJSON: OpenCV color segmentation (fixed-palette classification, red
boundary-line re-cut), road-trace similarity fit to OSM centerlines for georeferencing (~18m RMS), vision-read pod
labels, then a +2.5px outward buffer so polygons measure to the red boundary line (validated by comparing computed
polygon acreage to the plan's stated acreage — median 3.2% error). Working scripts + QA in `tmp/laurelton-out/`
(segment.py, assemble.py, fix_pass.py); `tmp/` is scratch, not shipped. The emitted KML imports via the existing
KML shape importer. Vector CAD PDFs are NOT a shortcut (dashes explode to ~450k path fragments) and may be a
different plan iteration than the colored map — never cross-copy labels between them.

**POI hover preview (`poi_hover_card`, Filter Panel group, default `card`)** — what hovering a `.cm3-poi-row` does:
`card` = pan + photo popover (original behavior), `pan` = pan the map with no popover (built for "walking" a route
of POIs, e.g. SPCC's tees/greens), `none` = no camera move at all. JS `hoverCardMode` (a string, so no
localize-cast gotcha); the branch lives at the top of `showHoverCard()` — `none` bails before the easeTo, `pan`
bails after it, before the card renders. Pin highlight on hover happens regardless (it's a separate binding).

**Per-POI heading + zoom (`poi['heading']`, `poi['zoom']`, Location Data section of Edit POI)** — camera bearing in
degrees (0 = north) and exact camera zoom, both stored as strings, '' = "leave alone". Applied via
`...(isNaN(x) ? {} : { bearing/zoom: x })` in both `flyToPoi()` (row/pin click) and `showHoverCard()`'s easeTo (so
hover-pan mode reproduces the authored camera). A per-POI zoom is EXACT (can zoom out, unlike the instance
`poi_zoom` setting which never zooms out). `flyHome()` already restores `bearing: 0`, which is how the map
un-rotates (the NavigationControl compass is disabled).

**Admin map picker ("Add POIs on Map", Categories & POIs page)** — `render_map_picker_modal()` in
`class-admin.php` + the MAP PICKER section in `admin.js` (`pickerState`). Mapbox GL is enqueued on the manage page
only; `clearMap3Admin` gains `mapboxToken`, `mapStyle`, `pickerPois` (light name/lat/lng/color list for context
markers). Flow: position the map (compass control, `visualizePitch`; toolbar has a Satellite toggle — a full
`setStyle()` swap to `satellite-streets-v12` and back, which DOM markers/controls survive — and an Expand button
that toggles `.picker-fullscreen` to fill the viewport + `map.resize()`), arm Drop POI (crosshair cursor + live
zoom/heading readout), click the map → the normal Add POI modal opens on top prefilled with lat/lng/heading/zoom,
`coordinate_source=manual` and Override Address checked so saving never geocodes over the drop. **Saving while
`pickerState.active` skips the usual `window.location.reload()`** — the modal closes back to the still-positioned
picker map and a marker is added; the (now stale) list table reloads when the picker closes (`pickerState.dirty`).
The picker modal must render BEFORE the POI modal in the DOM — same z-index (100100), later-DOM wins, so the POI
modal stacks above the picker.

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

**GOTCHA — every new WPBakery param needs THREE files**: `class-wpbakery.php` (the vc_map param),
`class-map-renderer.php` (get_setting + whitelist + $map_data), AND **the `shortcode_atts()` defaults array in
`class-frontend.php`** — shortcode_atts is a WHITELIST, so a param missing there is silently stripped before the
renderer sees it and the element behaves as if the setting were never saved (this exact bug shipped once:
expand_categories_default / poi_row_icon / poi_hover_card worked in the editor but never reached the frontend).

**Current Version**: 3.4.2
**Current Status**: Released (v3.4.2, 2026-08-14). Live on BTI Partners (mobile filter panel hidden via
`mobile_filters=hidden` pending a dedicated mobile filter UX round). Also deployed on SPCC local
(st-petersburg-country-club.local, plugin symlinked from this repo, contact page): single uncategorized Home POI
(crest SVG icon), custom Studio style with `building-3d`, low-zoom buildings geojson in that site's
`uploads/clear-map/`. SPCC now has golf-course tee/green POIs (golfball markers, per-POI heading/zoom,
hover-pan "walk the course" UX on the Course Overview page).

**Open items**:
- SPCC: `coord_helper="yes"` still ON on the Contact AND Course Overview map elements — turn off before launch.
- Lot-fabric maps (proposed, not built): full-site lot extraction from the Governors Park vector PDF
  (feasibility proven — see plan-image pipeline section; CAD hairline gaps need endpoint snapping), then a
  `lots_geojson` uploaded-layer setting in the plugin (the `buildings_3d_geojson` pattern) with status-driven
  lot coloring — self-hosted Engrain-SightMap-style availability maps.
- Picker: drawing is polygon-only; shape deletion still lives on the Shapes tab.
