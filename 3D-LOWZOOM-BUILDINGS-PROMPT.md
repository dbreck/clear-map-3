# Feature: Low-zoom 3D buildings from a custom GeoJSON source

## Background / why

Clear Map 3 already supports 3D (`enable3d` + `pitchAngle` settings — currently live on the SPCC site with a custom Studio style that contains a `fill-extrusion` layer called `building-3d`). Problem: Mapbox's streets-v8 composite tiles contain almost **no building footprints below zoom 15**, so at the SPCC map's default zoom of 14 the map looks flat. No style change can fix this — the data simply isn't in the tiles at z<15.

Proven fix (working demo in the style lab at
`/Users/dannybreckenridge/Documents/Clear ph/Clear pH Custom WP Plugins/clear-map-3-style-lab/clear-map-spcc-3d-lowzoom.json`):
add a **site-provided GeoJSON of OSM building footprints** as a second extrusion source that renders from zoom ~12.5, and hand off to the style's native `building-3d` layer at z15+.

The style must stay generic (it's uploaded to Mapbox Studio and can't carry a site-specific URL), so **the plugin injects the source + layer at runtime**.

## Data file (ready to use)

`/Users/dannybreckenridge/Documents/Clear ph/Clear pH Custom WP Plugins/clear-map-3-style-lab/buildings-spcc.geojson`

- 21,929 Polygon features covering ~bbox 27.705,-82.70 → 27.76,-82.625 (SPCC + surrounding St Pete)
- Each feature has one property: `height` (meters; from OSM `height`/`building:levels`, default 4.5 for untagged single-story FL residential)
- 5.0 MB raw, ~540 KB gzipped. Coordinates pre-rounded to 5 decimals.
- Source: OpenStreetMap via Overpass (ODbL). The map already shows "© OpenStreetMap" attribution via Mapbox GL, so no extra attribution work needed.

## What to build

1. **New map-element setting** (grouped with the existing 3D settings, only shown/used when `enable3d` is on):
   - `buildings3dGeojson` — URL or attachment for a low-zoom buildings GeoJSON. Follow whatever pattern the plugin already uses for file/URL settings (e.g. `subwayDataUrl` uses a plain URL to a plugin-served geojson — same idea). Media-library upload is fine too, but note WP blocks `.geojson`/`.json` uploads by default; if you go that route, allow the mime type. Simplest acceptable v1: a URL text field, and ship the SPCC file somewhere the site serves it (e.g. `wp-content/uploads/clear-map/buildings-spcc.geojson` or a plugin `assets/data/` dir — your call per existing architecture; copy it from the style-lab path above).

2. **Runtime injection** in the frontend JS: when `enable3d` and `buildings3dGeojson` are set, after the style loads:

```js
map.addSource('clear-map-buildings-lowzoom', {
  type: 'geojson',
  data: settings.buildings3dGeojson
});

map.addLayer({
  id: 'clear-map-buildings-lowzoom',
  type: 'fill-extrusion',
  source: 'clear-map-buildings-lowzoom',
  minzoom: 12.5,
  maxzoom: 15,   // native building-3d layer (in the style) takes over at 15+
  paint: {
    'fill-extrusion-color': '#e8e4dc',
    'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.2, ['get', 'height']],
    'fill-extrusion-opacity': 0.85
  }
}, beforeId);
```

   - `beforeId`: insert directly **above** the style's `building-3d` layer if it exists (`map.getLayer('building-3d')`), otherwise before the first `symbol` layer so labels stay on top. Don't hard-fail if neither exists.
   - Guard against double-adding (source/layer may already exist).
   - **Re-add after any `setStyle()` call** — the satellite toggle / map-options style switches wipe runtime sources+layers. Hook the same place the plugin re-adds its POI/shape layers after a style switch.

3. **Optional polish (nice to have, not required):** make color/opacity filterable or reuse theme settings; skip if it bloats the change.

## Acceptance test

- Site: `https://st-petersburg-country-club.local/contact/` (map element: default zoom 14, pitch 65, style `mapbox://styles/dbreck/cmsruswa201m101s618cw07n8`)
- With the setting pointed at the SPCC geojson: at load (z14, pitch 65) the surrounding neighborhoods render as extruded 3D buildings. Zooming to 15+ transitions seamlessly to Mapbox's native building extrusions (no visible pop/double-render).
- With the setting empty: behavior identical to today (no console errors, no layer added).
- Toggling satellite view and back: low-zoom buildings reappear.
- Known-good reference screenshots: `spcc-3d-lowzoom-z14.png` and `spcc-3d-z15.png` in the style-lab folder.

## Out of scope

- Don't touch the Studio style or the style-lab folder (read-only reference).
- No changes to Overpass fetching/build tooling — the geojson is pre-built; regeneration stays a manual style-lab task.
