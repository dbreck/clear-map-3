/**
 * Built-in basemap theme bundles. `light` is a light-touch readability pass over
 * the default light-v11; `dark` is tuned for a near-black basemap. Static data —
 * safe to share across every map instance on the page.
 */
const CM3_THEME_PRESETS = {
  light: {
    labelColor: "#3a3a3a",
    haloColor: "#ffffff",
    haloWidth: 1.2,
    waterColor: "#d4e4f7",
    landColor: "#f5f3ef",
    roadColor: "#ffffff",
  },
  dark: {
    labelColor: "#e0e0e0",
    haloColor: "#0a0a0a",
    haloWidth: 2,
    waterColor: "#121644",
    landColor: "#0a0a0a",
    roadColor: "#323232",
  },
}

/**
 * POI marker shapes. Each entry draws itself into a small logical-pixel box
 * (scaled up for devicePixelRatio by the caller) and declares the icon-anchor
 * that makes it sit correctly on its coordinate: "bottom" for shapes with a
 * visual base/tip (pin, flag), "center" for everything else, including custom
 * icons.
 */
const CM3_SHAPES = {
  circle: {
    box: [20, 20],
    anchor: "center",
    draw(ctx, w, h, color) {
      const cx = w / 2
      const cy = h / 2
      ctx.beginPath()
      ctx.arc(cx, cy, 9, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = "#fff"
      ctx.stroke()
    },
  },
  pin: {
    box: [26, 34],
    anchor: "bottom",
    draw(ctx, w, h, color) {
      const cx = w / 2
      const r = (w - 4) / 2
      const cy = r + 2
      ctx.beginPath()
      ctx.arc(cx, cy, r, Math.PI, 0, false)
      ctx.quadraticCurveTo(cx + r, cy + r * 1.3, cx, h - 2)
      ctx.quadraticCurveTo(cx - r, cy + r * 1.3, cx - r, cy)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = "#fff"
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.35, 0, Math.PI * 2)
      ctx.fillStyle = "#fff"
      ctx.fill()
    },
  },
  building: {
    box: [22, 26],
    anchor: "center",
    draw(ctx, w, h, color) {
      const bw = w - 8
      const bh = h - 6
      const bx = (w - bw) / 2
      const by = (h - bh) / 2

      ctx.fillStyle = color
      ctx.fillRect(bx, by, bw, bh)
      ctx.lineWidth = 2
      ctx.strokeStyle = "#fff"
      ctx.strokeRect(bx, by, bw, bh)

      ctx.fillStyle = "#fff"
      const cols = 2
      const rows = 3
      const padX = 3
      const padY = 3
      const cellW = (bw - padX * (cols + 1)) / cols
      const cellH = (bh - padY * (rows + 1)) / rows
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = bx + padX + c * (cellW + padX)
          const y = by + padY + r * (cellH + padY)
          ctx.fillRect(x, y, cellW, cellH)
        }
      }
    },
  },
  house: {
    box: [24, 24],
    anchor: "center",
    draw(ctx, w, h, color) {
      const margin = 3
      const baseY = h - margin
      const roofTipY = margin
      const leftX = margin + 2
      const rightX = w - margin - 2
      const midX = w / 2
      const wallTopY = margin + (h - margin * 2) * 0.4

      ctx.fillStyle = color
      ctx.strokeStyle = "#fff"
      ctx.lineWidth = 2
      ctx.lineJoin = "round"

      ctx.beginPath()
      ctx.moveTo(leftX, baseY)
      ctx.lineTo(leftX, wallTopY)
      ctx.lineTo(midX, roofTipY)
      ctx.lineTo(rightX, wallTopY)
      ctx.lineTo(rightX, baseY)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = "#fff"
      const doorW = (rightX - leftX) * 0.28
      const doorH = (baseY - wallTopY) * 0.65
      ctx.fillRect(midX - doorW / 2, baseY - doorH, doorW, doorH)
    },
  },
  star: {
    box: [24, 24],
    anchor: "center",
    draw(ctx, w, h, color) {
      const cx = w / 2
      const cy = h / 2
      const spikes = 5
      const outerR = w / 2 - 2
      const innerR = outerR * 0.45
      let rot = (Math.PI / 2) * 3
      const step = Math.PI / spikes

      ctx.beginPath()
      ctx.moveTo(cx, cy - outerR)
      for (let i = 0; i < spikes; i++) {
        let x = cx + Math.cos(rot) * outerR
        let y = cy + Math.sin(rot) * outerR
        ctx.lineTo(x, y)
        rot += step
        x = cx + Math.cos(rot) * innerR
        y = cy + Math.sin(rot) * innerR
        ctx.lineTo(x, y)
        rot += step
      }
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = "#fff"
      ctx.stroke()
    },
  },
  flag: {
    box: [24, 30],
    anchor: "bottom",
    draw(ctx, w, h, color) {
      const poleX = 5
      const poleTopY = 3
      const poleBottomY = h - 2

      ctx.strokeStyle = "#fff"
      ctx.lineWidth = 2.5
      ctx.lineCap = "round"
      ctx.beginPath()
      ctx.moveTo(poleX, poleTopY)
      ctx.lineTo(poleX, poleBottomY)
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(poleX, poleTopY)
      ctx.lineTo(w - 3, poleTopY + h * 0.22)
      ctx.lineTo(poleX, poleTopY + h * 0.44)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.lineJoin = "round"
      ctx.lineWidth = 1.5
      ctx.strokeStyle = "#fff"
      ctx.stroke()
    },
  },
  golfball: {
    box: [24, 32],
    anchor: "bottom",
    draw(ctx, w, h, color) {
      const cx = w / 2
      const r = 8
      const ballCy = r + 2
      const teeTopY = ballCy + r - 2 // cup tucks under the ball
      const teeBottomY = h - 2

      // Tee (category color, white outline like the other shapes)
      ctx.beginPath()
      ctx.moveTo(cx - 6, teeTopY)
      ctx.lineTo(cx + 6, teeTopY)
      ctx.lineTo(cx + 2.5, teeTopY + 5)
      ctx.lineTo(cx + 2, teeBottomY)
      ctx.lineTo(cx - 2, teeBottomY)
      ctx.lineTo(cx - 2.5, teeTopY + 5)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.lineJoin = "round"
      ctx.lineWidth = 1.5
      ctx.strokeStyle = "#fff"
      ctx.stroke()

      // Ball (white, soft outline so it reads on light basemaps)
      ctx.beginPath()
      ctx.arc(cx, ballCy, r, 0, Math.PI * 2)
      ctx.fillStyle = "#fff"
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = "rgba(0, 0, 0, 0.35)"
      ctx.stroke()

      // Dimples
      ctx.fillStyle = "rgba(0, 0, 0, 0.22)"
      ;[[-3, -2], [0, -4], [3, -2], [-2, 2], [2, 2], [0, 0]].forEach(([dx, dy]) => {
        ctx.beginPath()
        ctx.arc(cx + dx, ballCy + dy, 0.9, 0, Math.PI * 2)
        ctx.fill()
      })
    },
  },
}

/**
 * Layers this plugin owns. Basemap theming must never touch them — they carry
 * their own category colours and are themed at creation time instead.
 */
const CM3_PLUGIN_LAYER_IDS = new Set([
  "cm3-satellite-layer",
  "boundary-fills",
  "boundary-lines",
  "clusters",
  "cluster-count",
  "unclustered-point",
  "poi-labels",
  "cm3-home-poi",
  "cm3-home-poi-label",
  "subway-lines",
  "subway-lines-labels",
])

class ClearMap3 {
  constructor(containerId, data) {
    this.containerId = containerId
    this.data = data
    this.map = null
    this.clusterSource = null
    this.activeCategories = new Set(Object.keys(data.categories || {}))
    this.activePois = new Set()
    this._customIconNames = new Map() // poiId -> registered addImage() name
    this._failedIcons = new Set()
    this.filteredCategory = null // Track which category is currently filtered

    // Carousel / lightbox state for the POI detail panel
    this.carouselImages = []
    this.carouselIndex = 0
    this.lightboxOpen = false
    this._mobileDrawerInitialized = false

    // XO-style hover card state (filter-panel POI row hover)
    this._hoverCardTimer = null
    this._hoverCardPoiId = null
    this._hoverCardCoords = null

    // Basemap theming: warn at most once if the style hides its base layers
    this._themeWarned = false

    this.init()
  }

  init() {
    if (!this.data.mapboxToken) {
      console.error("Mapbox token required")
      return
    }

    mapboxgl.accessToken = this.data.mapboxToken

    this.createMap()
    this.setupFilters()
    this.applyRowMarkerIcons()
    this.setupDetailPanel()
    this.setupHoverCard()
    this.setupMobileDrawer()
  }

  createMap() {
    // Use WPBakery center settings; the Home POI marker (if configured) is
    // rendered separately, as a plugin-owned layer (see addHomePoiLayer()).
    const centerLng = this.data.centerLng
    const centerLat = this.data.centerLat
    const initialPitch = this.data.enable3d ? (parseFloat(this.data.pitchAngle) || 50) : 0

    const mapOptions = {
      container: this.containerId,
      style: this.getMapStyle(),
      projection: "mercator", // keep flat map (GL JS v3 defaults to globe)
      center: [centerLng, centerLat],
      zoom: this.data.zoom === "fit" ? 14 : this.data.zoom,
      pitch: initialPitch,
      minZoom: 2,
      maxZoom: 20,
      attributionControl: false,
      scrollZoom: false, // disables scroll zoom on map creation (for Mapbox GL >=2.0.0)
      // On phones a one-finger drag must scroll the PAGE, not pan the map
      // (the desktop counterpart is the scrollZoom:false above). Cooperative
      // gestures keep the map pannable with two fingers and show Mapbox's
      // built-in "use two fingers" hint on a one-finger drag.
      cooperativeGestures: this.getBreakpoint() === "mobile",
    }

    // Initial Zoom Level = "Show All POIs": start on the bounds of every POI
    // (including the Home POI and uncategorized ones) instead of a fixed
    // center/zoom. `bounds` overrides center/zoom in the constructor; the
    // center/zoom above remain the fallback when there are no/one POI(s).
    if (this.data.zoom === "fit") {
      const coords = this.getAllPoiCoords()
      if (coords.length > 1) {
        const bounds = coords.reduce((b, c) => b.extend(c), new mapboxgl.LngLatBounds(coords[0], coords[0]))
        // First approximation only — the container may not have its final
        // (responsive) height yet, and the constructor's bounds-fit resets
        // pitch to 0. applyFitAllCamera() redoes the fit precisely on "load".
        this._fitAllBounds = bounds
        mapOptions.bounds = bounds
        mapOptions.fitBoundsOptions = { padding: 80 }
      } else if (coords.length === 1) {
        mapOptions.center = coords[0]
      }
    }

    this.map = new mapboxgl.Map({
      ...mapOptions,
      // Stadia Maps (watercolor/toner/terrain) authenticates every tile/glyph/TileJSON
      // request. If a Stadia key is set, append it to all stadiamaps.com requests.
      // (Leave the key blank to use Stadia domain-based auth instead.)
      transformRequest: (url) => {
        if (this.data.stadiaKey && url.indexOf("stadiamaps.com") !== -1 && url.indexOf("api_key=") === -1) {
          return { url: url + (url.indexOf("?") === -1 ? "?" : "&") + "api_key=" + this.data.stadiaKey }
        }
        return { url: url }
      },
    })

    // Snapshot the starting camera so flyHome()/the Home button can return to
    // it. Read from the map (not the raw settings) so the "Show All POIs"
    // auto-fit camera is captured too — the constructor resolves bounds
    // synchronously.
    this.homeCamera = { center: this.map.getCenter(), zoom: this.map.getZoom(), pitch: initialPitch, bearing: 0 }

    // For Mapbox GL <2.0.0, also call:
    if (this.map.scrollZoom) this.map.scrollZoom.disable()

    this.map.addControl(new mapboxgl.AttributionControl(), "bottom-left")
    if (this.data.showMapOptions) {
      this.map.addControl(new MapOptionsControl(this), "top-right")
    }
    const homePosition = this.data.homeButtonPosition || "top-right"
    if (this.data.showHomeButton && homePosition === "top-right") {
      // Insert between MapOptionsControl and NavigationControl so the top-right
      // stack reads Options → Home → Zoom → Fullscreen.
      this.map.addControl(new HomeControl(this), "top-right")
    }
    this.map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right")
    if (mapboxgl.FullscreenControl) {
      this.map.addControl(new mapboxgl.FullscreenControl(), "top-right")
    }
    if (this.data.showHomeButton && homePosition !== "top-right") {
      this.map.addControl(new HomeControl(this), homePosition)
    }

    // Fires on the initial style parse and again after any future setStyle()
    this.map.on("style.load", () => {
      this.applyMapTheme()
      this.addLowZoomBuildings()
      // Runtime images (addImage) don't survive setStyle() — rebake them so
      // POIs don't silently vanish after a future style swap. Skipped on the
      // very first style.load, which fires before "load" (marker images
      // aren't baked yet); that first bake happens in the "load" handler below.
      if (this._markerImagesReady) this.prepareMarkerImages()
    })

    this.map.on("load", async () => {
      // Redo the "Show All POIs" fit now that the container has its final
      // size, restoring the configured 3D pitch the constructor fit dropped.
      this.applyFitAllCamera()

      // Ordering matters: addSatelliteLayer() looks up the first symbol layer
      // in the style to insert itself below labels — that lookup must run
      // before any cm3- layers exist, so keep this call first.
      this.addSatelliteLayer()
      this.addBoundaryLayers() // before POI layers so pins render on top
      await this.prepareMarkerImages() // bake shape/icon images before any layer references them
      this.setupPoisSource()
      this.loadSubwayLines()
      this.animateMapLoad()
      this.openInitialPoi()
    })

    this.map.on("zoom", () => {
      this.updateNameVisibility()
      this.updateSubwayLabelsVisibility()
    })

    // Coordinate helper (coord_helper setting): after every pan/zoom, log the
    // current view as ready-to-paste WPBakery element attributes. Dev aid
    // only — the setting ships off by default.
    if (this.data.coordHelper) {
      this.map.on("moveend", () => {
        const c = this.map.getCenter()
        const zoom = Math.round(this.map.getZoom() * 10) / 10
        console.log(
          `Clear Map coords: center_lat="${c.lat.toFixed(6)}" center_lng="${c.lng.toFixed(6)}" zoom="${zoom}"` +
            ` (pitch ${Math.round(this.map.getPitch())}°)`
        )
      })
    }

    // Backstop: a POI can never silently vanish because its icon image isn't
    // registered yet (e.g. a race on a future setStyle(), or a shape name the
    // regex below doesn't recognize). Bake the matching shape — or the gray
    // fallback — synchronously under the exact id GL is asking for.
    this.map.on("styleimagemissing", (e) => {
      const id = e.id
      if (!id || id.indexOf("cm3-") !== 0 || this.map.hasImage(id)) return

      const match = id.match(/^cm3-shape-([a-z]+)-([0-9a-f]{6})$/i)
      if (match) {
        const [, shapeName, hex] = match
        const { imageData, pixelRatio } = this.bakeShapeImage(shapeName, "#" + hex)
        this.map.addImage(id, imageData, { pixelRatio })
        return
      }

      const { imageData, pixelRatio } = this.bakeShapeImage(this.data.poiMarker || "circle", "#888888")
      this.map.addImage(id, imageData, { pixelRatio })
    })

    // Allow filter panel to scroll with mouse wheel
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (filtersEl) {
      filtersEl.addEventListener(
        "wheel",
        (e) => {
          e.stopPropagation() // Prevent map from zooming when scrolling filters
        },
        { passive: false }
      )
    }
  }

  getMapStyle() {
    // If a Map Style is configured, use it. Accepts either:
    //   - a Stamen artistic keyword (watercolor/toner/toner-lite/terrain), served by
    //     Stadia Maps and authed via the transformRequest below, or
    //   - any Mapbox/style-JSON URL (e.g. a Mapbox Studio design).
    // Otherwise fall back to the default vector style. Vector (not raster) is required
    // so labels stay upright and legible when the map is pitched into 3D.
    const custom = (this.data.mapStyle || "").trim()
    if (!custom) {
      return "mapbox://styles/mapbox/light-v11"
    }
    const stadia = {
      watercolor: "https://tiles.stadiamaps.com/styles/stamen_watercolor.json",
      toner: "https://tiles.stadiamaps.com/styles/stamen_toner.json",
      "toner-lite": "https://tiles.stadiamaps.com/styles/stamen_toner_lite.json",
      terrain: "https://tiles.stadiamaps.com/styles/stamen_terrain.json",
    }
    return stadia[custom.toLowerCase()] || custom
  }

  /**
   * Resolve the configured basemap theme into a flat bundle of overrides.
   * Presets bundle colours only; poiLabels rides along independently. Returns
   * null when there's nothing to do at all. A key missing from the returned
   * object means "leave that property alone".
   */
  resolveTheme() {
    const theme = this.data.theme
    if (!theme) return null

    let resolved = {}
    if (theme.preset === "light" || theme.preset === "dark") {
      resolved = Object.assign({}, CM3_THEME_PRESETS[theme.preset])
    } else if (theme.preset === "custom") {
      ;["labelColor", "haloColor", "haloWidth", "waterColor", "landColor", "roadColor"].forEach((key) => {
        const value = theme[key]
        if (value !== undefined && value !== null && value !== "") resolved[key] = value
      })
    }

    // POI label visibility is an independent setting, honoured with any preset
    // (including "none") — the admin exposes it outside the custom overrides.
    if (theme.poiLabels === "hide") resolved.poiLabels = "hide"

    return Object.keys(resolved).length ? resolved : null
  }

  /** True for layers this plugin adds itself, which basemap theming must skip. */
  isPluginLayer(layerId) {
    return layerId.indexOf("cm3-") === 0 || CM3_PLUGIN_LAYER_IDS.has(layerId)
  }

  /**
   * Re-paint the base style's own layers to match the configured theme. Only
   * touches layers the base style already declares — Mapbox Standard-based
   * styles keep theirs inside an import, where they're invisible to
   * getStyle().layers and can throw on access; that case degrades to a no-op.
   */
  applyMapTheme() {
    const theme = this.resolveTheme()
    if (!theme) return

    const labelColor = theme.labelColor
    const haloColor = theme.haloColor
    const haloWidth = parseFloat(theme.haloWidth)
    const hideBasePoiLabels = theme.poiLabels === "hide"

    try {
      const layers = this.map.getStyle().layers || []

      layers.forEach((layer) => {
        if (this.isPluginLayer(layer.id)) return

        const sourceLayer = layer["source-layer"]

        if (layer.type === "symbol") {
          if (layer.layout && layer.layout["text-field"]) {
            if (labelColor) this.map.setPaintProperty(layer.id, "text-color", labelColor)
            if (haloColor) this.map.setPaintProperty(layer.id, "text-halo-color", haloColor)
            if (!isNaN(haloWidth)) this.map.setPaintProperty(layer.id, "text-halo-width", haloWidth)
          }
          if (hideBasePoiLabels && sourceLayer === "poi_label") {
            this.map.setLayoutProperty(layer.id, "visibility", "none")
          }
          return
        }

        if (layer.type === "background" && theme.landColor) {
          this.map.setPaintProperty(layer.id, "background-color", theme.landColor)
          return
        }

        if (layer.type === "fill" && sourceLayer === "water" && theme.waterColor) {
          this.map.setPaintProperty(layer.id, "fill-color", theme.waterColor)
          return
        }

        if (layer.type === "line" && sourceLayer === "road" && theme.roadColor) {
          this.map.setPaintProperty(layer.id, "line-color", theme.roadColor)
        }
      })
    } catch (e) {
      if (this._themeWarned) return
      this._themeWarned = true
      console.warn("Clear Map: base-style theming skipped — this style doesn't expose its base layers (likely a Mapbox Standard-based style).", e)
    }
  }

  addSatelliteLayer() {
    this.satelliteOn = !!this.data.satelliteDefault
    this.updateSurfaceContrast()

    this.map.addSource("cm3-satellite", {
      type: "raster",
      url: "mapbox://mapbox.satellite",
      tileSize: 256,
    })

    // Insert below the first symbol layer (if any) so place/road labels stay
    // readable over the imagery. Raster override styles have no symbol layer;
    // in that case it lands on top of the base raster but still below the
    // boundary/POI/subway layers added afterwards. This lookup must run
    // before any cm3- POI/boundary layers are added (see the "load" handler
    // ordering comment in createMap()) — otherwise it could find one of our
    // own symbol layers and insert satellite imagery on top of it.
    const firstSymbolId = this.map.getStyle().layers.find((l) => l.type === "symbol")?.id

    this.map.addLayer(
      {
        id: "cm3-satellite-layer",
        type: "raster",
        source: "cm3-satellite",
        layout: { visibility: this.data.satelliteDefault ? "visible" : "none" },
        paint: {},
      },
      firstSymbolId
    )
  }

  /**
   * Low-zoom 3D buildings from a site-provided GeoJSON (buildings_3d_geojson
   * setting). Mapbox's composite tiles carry almost no building footprints
   * below z15, so a style with a native `building-3d` extrusion layer still
   * looks flat at z14 — this second extrusion source fills z12.5–15 and
   * hands off to the style's own layer at 15+. Called from style.load so it
   * self-heals after any future setStyle() (runtime sources/layers don't
   * survive a style swap). No-op unless both enable3d and the URL are set.
   */
  addLowZoomBuildings() {
    const url = this.data.buildings3dGeojson
    if (!url || !this.data.enable3d) return

    if (!this.map.getSource("cm3-buildings-lowzoom")) {
      this.map.addSource("cm3-buildings-lowzoom", { type: "geojson", data: url })
    }
    if (this.map.getLayer("cm3-buildings-lowzoom")) return

    // Insert directly above the style's native building-3d layer when it
    // exists (same slot in the stack, so the z15 handoff has no draw-order
    // jump); otherwise below the first symbol layer so labels stay on top.
    // Standard-based styles hide their layers from getStyle() — degrade to
    // "on top" rather than failing.
    let beforeId
    try {
      const layers = this.map.getStyle().layers || []
      const nativeIdx = layers.findIndex((l) => l.id === "building-3d")
      beforeId = nativeIdx !== -1 ? layers[nativeIdx + 1]?.id : layers.find((l) => l.type === "symbol")?.id
    } catch (e) {
      beforeId = undefined
    }

    this.map.addLayer(
      {
        id: "cm3-buildings-lowzoom",
        type: "fill-extrusion",
        source: "cm3-buildings-lowzoom",
        minzoom: 12.5,
        maxzoom: 15, // native building-3d takes over at 15+
        paint: {
          "fill-extrusion-color": "#e8e4dc",
          // Heights exaggerated at low zoom (untagged OSM buildings default to
          // ~4.5m, invisible at z13-14 camera distance), tapering to true height by
          // z15 so the handoff to the style's native building-3d has no size jump.
          "fill-extrusion-height": [
            "interpolate",
            ["linear"],
            ["zoom"],
            12.5,
            0,
            13.2,
            ["*", ["get", "height"], 2.6],
            15,
            ["get", "height"],
          ],
          "fill-extrusion-opacity": 0.85,
        },
      },
      beforeId
    )
  }

  toggleSatellite(visible) {
    if (!this.map.getLayer("cm3-satellite-layer")) return
    this.map.setLayoutProperty("cm3-satellite-layer", "visibility", visible ? "visible" : "none")
    this.satelliteOn = !!visible
    this.updateSurfaceContrast()
  }

  /**
   * Make the filter panel aware of what's behind it. Satellite imagery is a
   * dark, busy surface, so a see-through panel flips to a light-on-dark
   * treatment (`cm3-on-dark`). A panel with a solid background colour keeps
   * its own look — nothing shows through it, so the basemap is irrelevant.
   */
  updateSurfaceContrast() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    // The above-position bar sits over the page background, not the map, so
    // satellite contrast flipping doesn't apply — force it off (not a bare
    // return) so a satellite-default-on init can't leave a stale class.
    if (this.isAboveMode()) {
      filtersEl.classList.remove("cm3-on-dark")
      return
    }

    const isDarkBasemap = !!this.satelliteOn
    filtersEl.classList.toggle("cm3-on-dark", isDarkBasemap && this.isPanelSeeThrough(filtersEl))
  }

  /** True when the panel's own background is transparent enough for the map to read through it. */
  isPanelSeeThrough(el) {
    const bg = window.getComputedStyle(el).backgroundColor || ""
    if (bg === "transparent") return true
    const parts = bg.match(/rgba?\(([^)]+)\)/)
    if (!parts) return false
    const alpha = parseFloat(parts[1].split(",")[3])
    return isNaN(alpha) ? false : alpha < 0.85
  }

  toggle3d(visible) {
    this.map.easeTo({
      pitch: visible ? (parseFloat(this.data.pitchAngle) || 50) : 0,
      duration: 800,
    })
  }

  // ---- Marker/icon image baking --------------------------------------------

  /**
   * Bake a marker shape to a data URL (2x for crisp rendering) — used by the
   * filter panel's "Map marker icon" row-thumb mode, not by the map itself.
   */
  shapeDataUrl(shapeName, colorHex) {
    const shapeDef = CM3_SHAPES[shapeName] || CM3_SHAPES.circle
    const [w, h] = shapeDef.box
    const scale = 2
    const canvas = document.createElement("canvas")
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext("2d")
    ctx.scale(scale, scale)
    shapeDef.draw(ctx, w, h, colorHex || "#888888")
    return canvas.toDataURL()
  }

  /**
   * poi_row_icon = "marker": replace each filter-panel row's photo-circle
   * thumb with the POI's map marker — its custom icon image if it has one,
   * else its shape (per-POI marker or the instance setting) baked in the
   * category color. Pure DOM + canvas; runs before the map is ready.
   */
  applyRowMarkerIcons() {
    if (this.data.poiRowIcon !== "marker") return
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    filtersEl.querySelectorAll(".cm3-poi-row").forEach((row) => {
      const poiId = row.dataset.poi
      if (!poiId) return
      const [catKey, idxStr] = poiId.split("-")
      const poi = this.data.pois?.[catKey]?.[parseInt(idxStr, 10)]
      const thumb = row.querySelector(".cm3-poi-thumb")
      if (!poi || !thumb) return

      const categoryColor = this.data.categories?.[catKey]?.color || "#888888"
      const shapeName = poi.marker && CM3_SHAPES[poi.marker] ? poi.marker : this.data.poiMarker || "circle"
      const src = poi.icon || this.shapeDataUrl(shapeName, categoryColor)

      thumb.classList.add("cm3-thumb-marker")
      thumb.classList.remove("cm3-poi-thumb--empty")
      thumb.innerHTML = `<img src="${this.escapeHtml(src)}" alt="" loading="lazy" />`
    })
  }

  /** Deterministic addImage() name for a (shape × category color) pair. */
  shapeImageName(shapeName, colorHex) {
    const safeColor = (colorHex || "888888").replace("#", "").toLowerCase()
    return `cm3-shape-${CM3_SHAPES[shapeName] ? shapeName : "circle"}-${safeColor}`
  }

  /**
   * Bake one shape into a canvas at devicePixelRatio (capped at 2). Plain
   * canvas raster, not SDF — a canvas shape flagged sdf:true gives aliased
   * edges/broken halos, and SDF is monochrome anyway (custom icons need a
   * raster path regardless), so every marker image uses this same approach.
   */
  bakeShapeImage(shapeName, colorHex) {
    const shapeDef = CM3_SHAPES[shapeName] || CM3_SHAPES.circle
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const [w, h] = shapeDef.box

    const canvas = document.createElement("canvas")
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    const ctx = canvas.getContext("2d")
    ctx.scale(dpr, dpr)
    shapeDef.draw(ctx, w, h, colorHex || "#888888")

    return { imageData: ctx.getImageData(0, 0, canvas.width, canvas.height), pixelRatio: dpr }
  }

  /** Register a shape image with the map style if it isn't already there. */
  registerShapeImage(shapeName, colorHex) {
    const imageName = this.shapeImageName(shapeName, colorHex)
    if (this.map.hasImage(imageName)) return imageName
    const { imageData, pixelRatio } = this.bakeShapeImage(shapeName, colorHex)
    this.map.addImage(imageName, imageData, { pixelRatio })
    return imageName
  }

  /**
   * Rasterize a custom per-POI icon (any format — SVG/PNG/WebP) into a
   * baked-at-display-size image, named for that exact POI. Never uses
   * map.loadImage(), which can't decode SVG: instead Image()+decode() into an
   * offscreen canvas, same as the shape bake above. Baking at display size
   * (icon_width × dpr) makes icon-size:1 universal — no per-feature scaling.
   * Failures (broken URL, CORS-tainted canvas) are recorded so the POI falls
   * back to its shape image instead of vanishing.
   */
  async rasterizeIconUrl(poiId, url, widthPx) {
    const imageName = `cm3-icon-${poiId}`
    try {
      // Same-host URLs stored with the "other" scheme (http URL on an https
      // page) would count as cross-origin and get blocked — rewrite them to
      // the page's scheme so they stay same-origin.
      let src = url
      try {
        const u = new URL(url, window.location.href)
        if (u.host === window.location.host && u.protocol !== window.location.protocol) {
          u.protocol = window.location.protocol
          src = u.toString()
        }
      } catch (e) {
        /* leave the URL as-is */
      }

      const img = new Image()
      img.crossOrigin = "anonymous"
      img.src = src
      // Wait via load/error events, NOT img.decode() — Chromium can defer a
      // detached raster image's decode() promise indefinitely (PNG/JPEG/WebP;
      // SVG is unaffected), which would hang prepareMarkerImages() and block
      // every map layer. drawImage() below decodes synchronously instead.
      await new Promise((resolve, reject) => {
        const fail = () => reject(new Error("icon failed to load: " + url))
        if (img.complete) {
          if (img.naturalWidth) resolve()
          else fail()
          return
        }
        img.addEventListener("load", resolve, { once: true })
        img.addEventListener("error", fail, { once: true })
      })

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const displayW = widthPx || 32
      let displayH = displayW
      if (img.naturalWidth && img.naturalHeight) {
        displayH = Math.round((img.naturalHeight / img.naturalWidth) * displayW)
      }

      const canvas = document.createElement("canvas")
      canvas.width = Math.round(displayW * dpr)
      canvas.height = Math.round(displayH * dpr)
      const ctx = canvas.getContext("2d")
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

      if (this.map.hasImage(imageName)) this.map.removeImage(imageName)
      this.map.addImage(imageName, imageData, { pixelRatio: dpr })
      this._customIconNames.set(poiId, imageName)
    } catch (e) {
      console.warn(`Clear Map: failed to load custom icon for POI ${poiId}`, e)
      this._failedIcons.add(poiId)
    }
  }

  /**
   * Bake every marker image this page instance needs before any POI layer is
   * added: one shape image per (shape × category color) in use, plus a gray
   * fallback, plus one rasterized image per POI with a custom icon. Awaited
   * in the "load" handler between addBoundaryLayers() and setupPoisSource().
   */
  async prepareMarkerImages() {
    this._customIconNames = new Map() // poiId -> addImage() name
    this._failedIcons = new Set()

    const poiMarker = this.data.poiMarker || "circle"
    const shapeKeys = new Set([`${poiMarker}|#888888`])
    const iconTasks = []

    Object.keys(this.data.pois || {}).forEach((catKey) => {
      const categoryPois = this.data.pois[catKey]
      if (!Array.isArray(categoryPois)) return
      const categoryColor = this.data.categories?.[catKey]?.color || "#888888"
      shapeKeys.add(`${poiMarker}|${categoryColor}`)

      categoryPois.forEach((poi, idx) => {
        if (!poi) return
        // Per-POI marker shape override (poi.marker) needs its own baked image
        if (poi.marker && CM3_SHAPES[poi.marker]) shapeKeys.add(`${poi.marker}|${categoryColor}`)
        if (!poi.icon) return
        const poiId = `${catKey}-${idx}`
        // Race each icon against a timeout: a hung fetch must never block
        // setupPoisSource() — the POI just falls back to its shape image.
        iconTasks.push(
          Promise.race([
            this.rasterizeIconUrl(poiId, poi.icon, parseInt(poi.icon_width, 10) || 32),
            new Promise((resolve) => setTimeout(resolve, 8000)),
          ])
        )
      })
    })

    shapeKeys.forEach((key) => {
      const [shapeName, color] = key.split("|")
      this.registerShapeImage(shapeName, color)
    })

    if (iconTasks.length) await Promise.allSettled(iconTasks)

    this._markerImagesReady = true
  }

  addBoundaryLayers() {
    if (!this.data.showBoundaries) return

    const shapes = this.data.shapes
    if (!shapes || !shapes.features || shapes.features.length === 0) return

    this.map.addSource("clear-map-3-boundaries", {
      type: "geojson",
      data: shapes,
    })

    // Translucent fill (fillOpacity is pre-resolved server-side; 0 = outline only)
    this.map.addLayer({
      id: "boundary-fills",
      type: "fill",
      source: "clear-map-3-boundaries",
      paint: {
        "fill-color": ["get", "color"],
        "fill-opacity": ["get", "fillOpacity"],
      },
    })

    // Outline
    this.map.addLayer({
      id: "boundary-lines",
      type: "line",
      source: "clear-map-3-boundaries",
      layout: {
        "line-join": "round",
        "line-cap": "round",
      },
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["get", "lineWidth"],
      },
    })

    console.log(`Clear Map: Added ${shapes.features.length} boundary shapes`)
  }

  setupPoisSource() {
    const geojsonData = this.poisToGeoJSON()

    // The Home POI is excluded from this clustered source (it has its own
    // layer), so "no features" can still mean "one Home POI to draw" — a map
    // whose only POI is the center_on POI must not bail before rendering it.
    if (!geojsonData.features || geojsonData.features.length === 0) {
      console.log("Clear Map: No clusterable POIs to display")
      this.addHomePoiLayer()
      this.setupMapInteractions()
      return
    }

    console.log(`Clear Map: Setting up ${geojsonData.features.length} POI markers`)

    this.map.addSource("pois", {
      type: "geojson",
      data: geojsonData,
      cluster: true,
      clusterMaxZoom: 14,
      clusterRadius: parseInt(this.data.clusterDistance, 10),
      clusterMinPoints: parseInt(this.data.clusterMinPoints, 10),
    })

    const onSourceLoaded = () => {
      if (this.map.isSourceLoaded("pois")) {
        this.map.off("sourcedata", onSourceLoaded) // Prevent multiple executions
        this.addClusteringLayers()
        this.addHomePoiLayer()
        this.setupMapInteractions()
      }
    }

    this.map.on("sourcedata", onSourceLoaded)
  }

  /** Data-driven text-offset: bottom-anchored shapes (pin/flag) need less vertical gap than center-anchored ones. */
  poiLabelTextOffset() {
    return ["match", ["get", "iconAnchor"], "bottom", ["literal", [0, 0.4]], ["literal", [0, 1.5]]]
  }

  /**
   * Shared symbol-layer definition for a POI layer (main "unclustered-point"
   * layer and the "cm3-home-poi" layer both use this). icon-allow-overlap +
   * icon-ignore-placement are mandatory — without them, symbol collision
   * culling would silently hide markers whenever they're close together.
   */
  buildPoiLayerDef(id, source, filter) {
    const def = {
      id: id,
      type: "symbol",
      source: source,
      layout: {
        "icon-image": ["get", "iconImage"],
        "icon-size": 1,
        "icon-anchor": ["get", "iconAnchor"],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    }
    if (filter) def.filter = filter
    return def
  }

  addClusteringLayers() {
    // These layers are created after the style.load theming pass, so they pick
    // up the theme's label treatment here instead. Colours/opacity of the pins
    // themselves stay category-driven.
    const theme = this.resolveTheme() || {}
    const themeHaloWidth = parseFloat(theme.haloWidth)

    // Cluster circles
    this.map.addLayer({
      id: "clusters",
      type: "circle",
      source: "pois",
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#D4A574",
        "circle-radius": ["step", ["get", "point_count"], 20, 100, 30, 750, 40],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff",
      },
    })

    // Cluster labels
    this.map.addLayer({
      id: "cluster-count",
      type: "symbol",
      source: "pois",
      filter: ["has", "point_count"],
      layout: {
        "text-field": "{point_count_abbreviated}",
        "text-font": ["Open Sans Semibold", "Arial Unicode MS Bold"],
        "text-size": 12,
      },
      paint: {
        "text-color": theme.labelColor || "#fff",
      },
    })

    // Individual POI points — symbol layer with a pre-baked raster image,
    // same layer id as the old circle layer so every handler binding below
    // keeps working unchanged.
    this.map.addLayer(this.buildPoiLayerDef("unclustered-point", "pois", ["!", ["has", "point_count"]]))

    // POI labels (shown at zoom threshold)
    this.map.addLayer({
      id: "poi-labels",
      type: "symbol",
      source: "pois",
      filter: ["!", ["has", "point_count"]],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Open Sans Semibold", "Arial Unicode MS Bold"],
        "text-size": 11,
        "text-offset": this.poiLabelTextOffset(),
        "text-anchor": "top",
      },
      paint: {
        "text-color": theme.labelColor || "#333",
        "text-halo-color": theme.haloColor || "#fff",
        "text-halo-width": isNaN(themeHaloWidth) ? 1 : themeHaloWidth,
      },
    })

    this.updateNameVisibility()
  }

  /**
   * The Home POI: a separate, non-clustered source/layer pair so it's always
   * visible on the map (never folds into a cluster) and never filtered by
   * category/POI selection. Rendered after addClusteringLayers() so it draws
   * on top. Skipped entirely when no Home POI is configured or it has no
   * valid coordinates.
   */
  addHomePoiLayer() {
    const homePoiId = this.data.homePoiId
    if (!homePoiId) return

    const [catKey, idxStr] = homePoiId.split("-")
    const idx = parseInt(idxStr, 10)
    const poi = this.data.pois?.[catKey]?.[idx]
    if (!poi) return

    const feature = this.buildPoiFeature(poi, catKey, idx)
    if (!feature) return

    this.map.addSource("cm3-home-poi", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [feature] },
    })

    this.map.addLayer(this.buildPoiLayerDef("cm3-home-poi", "cm3-home-poi", null))

    // Themed at creation, same pattern as poi-labels/cluster-count.
    const theme = this.resolveTheme() || {}
    const themeHaloWidth = parseFloat(theme.haloWidth)

    this.map.addLayer({
      id: "cm3-home-poi-label",
      type: "symbol",
      source: "cm3-home-poi",
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Open Sans Semibold", "Arial Unicode MS Bold"],
        "text-size": 11,
        "text-offset": this.poiLabelTextOffset(),
        "text-anchor": "top",
      },
      paint: {
        "text-color": theme.labelColor || "#333",
        "text-halo-color": theme.haloColor || "#fff",
        "text-halo-width": isNaN(themeHaloWidth) ? 1 : themeHaloWidth,
      },
    })
  }

  /**
   * Build one GeoJSON feature for a POI, including the resolved marker image
   * (custom icon if loaded, else the shape image for this instance's marker
   * shape/category color) and the matching icon-anchor. Returns null for
   * invalid/non-numeric coordinates. Reused by poisToGeoJSON() and the Home
   * POI's own single-feature source.
   */
  buildPoiFeature(poi, category, index) {
    const lat = parseFloat(poi.lat)
    const lng = parseFloat(poi.lng)
    if (isNaN(lat) || isNaN(lng)) return null

    const poiId = `${category}-${index}`
    const categoryColor = this.data.categories?.[category]?.color || "#888888"
    // Per-POI marker shape (poi.marker) beats the instance-wide setting; a
    // custom icon image still beats both.
    const poiMarker = poi.marker && CM3_SHAPES[poi.marker] ? poi.marker : this.data.poiMarker || "circle"

    const customIconName = this._customIconNames?.get(poiId)
    const hasCustomIcon = !!customIconName && !this._failedIcons?.has(poiId)
    const shapeDef = CM3_SHAPES[poiMarker] || CM3_SHAPES.circle

    return {
      type: "Feature",
      properties: {
        id: poiId,
        name: poi.name || "Unnamed POI",
        address: poi.address || "",
        description: poi.description || "",
        photo: poi.photo || "",
        logo: poi.logo || "",
        website: poi.website || "",
        category: category,
        color: categoryColor,
        iconImage: hasCustomIcon ? customIconName : this.shapeImageName(poiMarker, categoryColor),
        iconAnchor: hasCustomIcon ? "center" : shapeDef.anchor,
      },
      geometry: {
        type: "Point",
        coordinates: [lng, lat],
      },
    }
  }

  poisToGeoJSON() {
    const features = []
    const skippedPois = []

    // Safely check if we have POIs and categories
    if (!this.data.pois || !this.data.categories) {
      return {
        type: "FeatureCollection",
        features: [],
      }
    }

    Object.keys(this.data.pois).forEach((category) => {
      // Uncategorized POIs (the reserved "_uncategorized" bucket) have no
      // chip, so they can never be toggled — they render whenever the
      // instance's show_uncategorized setting allows, regardless of the
      // active category/POI selection. (showUncategorized arrives via
      // wp_localize_script, so it's "1"/"" — truthiness check only.)
      const isUncategorized = category === "_uncategorized"
      if (isUncategorized && !this.data.showUncategorized) return
      if (!isUncategorized && !this.activeCategories.has(category)) return

      const categoryPois = this.data.pois[category]
      if (!Array.isArray(categoryPois)) return

      categoryPois.forEach((poi, index) => {
        const poiId = `${category}-${index}`

        // The Home POI renders through its own dedicated source/layer — it
        // never clusters and is never affected by category/POI filtering.
        if (this.data.homePoiId && poiId === this.data.homePoiId) return

        // Validate coordinates exist and are numbers
        // Skip POIs with false, null, undefined, or invalid coordinates
        if (!poi || poi.lat === false || poi.lng === false || !poi.lat || !poi.lng) {
          if (poi?.name) {
            skippedPois.push({
              name: poi.name,
              reason: poi.coordinate_source || 'unknown',
              error: poi.geocoding_error || 'none'
            })
          }
          return
        }

        if (!isUncategorized && !this.activePois.has(poiId) && this.activePois.size > 0) return

        const feature = this.buildPoiFeature(poi, category, index)
        if (!feature) {
          skippedPois.push({
            name: poi?.name || 'Unknown POI',
            reason: 'invalid_values',
            coords: {lat: poi?.lat, lng: poi?.lng}
          })
          return
        }

        features.push(feature)
      })
    })

    // Log summary of skipped POIs
    if (skippedPois.length > 0) {
      console.warn(`Clear Map: Skipped ${skippedPois.length} POI(s) without valid coordinates:`)
      skippedPois.forEach(poi => {
        console.log(`  - ${poi.name} (${poi.reason}${poi.error && poi.error !== 'none' ? ': ' + poi.error : ''})`)
      })
    }

    return {
      type: "FeatureCollection",
      features: features,
    }
  }

  updateNameVisibility() {
    const currentZoom = this.map.getZoom()
    const visible = currentZoom >= this.data.zoomThreshold ? "visible" : "none"

    if (this.map.getLayer("poi-labels")) {
      this.map.setLayoutProperty("poi-labels", "visibility", visible)
    }
    if (this.map.getLayer("cm3-home-poi-label")) {
      this.map.setLayoutProperty("cm3-home-poi-label", "visibility", visible)
    }
  }

  setupMapInteractions() {
    // Two layers can carry POIs: the regular clustered "unclustered-point"
    // layer, and (if a Home POI is configured) "cm3-home-poi". Both get the
    // same hover/click bindings.
    const interactiveLayers = ["unclustered-point", "cm3-home-poi"].filter((id) => this.map.getLayer(id))
    if (!interactiveLayers.length) return

    interactiveLayers.forEach((layerId) => {
      // Hover effects
      this.map.on("mouseenter", layerId, (e) => {
        this.map.getCanvas().style.cursor = "pointer"
        this.showPoiTooltip(e, layerId)
      })

      this.map.on("mouseleave", layerId, () => {
        this.map.getCanvas().style.cursor = ""
        this.hidePoiTooltip()
      })

      // Click flies to the POI (respecting the configured poi_zoom, never
      // zooming out) then opens the detail panel once the camera settles.
      this.map.on("click", layerId, (e) => {
        const poi = e.features[0].properties

        this.hidePoiTooltip()
        this.flyToPoi(poi.id)

        this.map.once("moveend", () => {
          this.openDetailPanel(poi.id)
        })
      })
    })

    // Cluster click to zoom
    if (this.map.getLayer("clusters")) {
      this.map.on("click", "clusters", (e) => {
        const features = this.map.queryRenderedFeatures(e.point, { layers: ["clusters"] })
        const clusterId = features[0].properties.cluster_id

        this.map.getSource("pois").getClusterExpansionZoom(clusterId, (err, zoom) => {
          if (err) return

          this.map.easeTo({
            center: features[0].geometry.coordinates,
            zoom: zoom,
          })
        })
      })
    }

    // Clicking empty map area closes the detail panel
    this.map.on("click", (e) => {
      const layers = [...interactiveLayers, "clusters"].filter((id) => this.map.getLayer(id))
      const features = layers.length ? this.map.queryRenderedFeatures(e.point, { layers }) : []
      if (features.length === 0) {
        this.closeDetailPanel()
        this.hideHoverCard()
      }
    })
  }

  loadSubwayLines() {
    if (!this.data.showSubwayLines || !this.data.subwayDataUrl) {
      console.log("Clear Map: Subway lines disabled or no data URL provided")
      return
    }

    console.log("Clear Map: Loading subway lines from", this.data.subwayDataUrl)

    fetch(this.data.subwayDataUrl)
      .then(response => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`)
        }
        return response.json()
      })
      .then(data => {
        console.log("Clear Map: Subway data loaded successfully", data)
        this.addSubwayLayers(data)
      })
      .catch(error => {
        console.error("Clear Map: Failed to load subway lines", error)
      })
  }

  addSubwayLayers(geojsonData) {
    if (!geojsonData.features || geojsonData.features.length === 0) {
      console.log("Clear Map: No subway line features found")
      return
    }

    // Add subway lines source
    this.map.addSource("subway-lines", {
      type: "geojson",
      data: geojsonData
    })

    // Determine where to insert subway layers - before POI clusters if they exist
    const beforeLayer = this.map.getLayer("clusters") ? "clusters" : undefined

    // Add subway lines layer with MTA styling
    this.map.addLayer({
      id: "subway-lines",
      type: "line",
      source: "subway-lines",
      layout: {
        "line-join": "round",
        "line-cap": "round"
      },
      paint: {
        "line-color": ["get", "color"],
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          10, 2,
          15, 3,
          18, 4
        ],
        "line-opacity": 0.8
      }
    }, beforeLayer)

    // Add subway lines labels for higher zoom levels
    this.map.addLayer({
      id: "subway-lines-labels",
      type: "symbol",
      source: "subway-lines",
      layout: {
        "text-field": ["get", "line"],
        "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
        "text-size": 10,
        "symbol-placement": "line",
        "text-rotation-alignment": "map"
      },
      paint: {
        "text-color": "#ffffff",
        "text-halo-color": ["get", "color"],
        "text-halo-width": 2
      }
    }, beforeLayer)

    // Show labels only at higher zoom levels
    this.updateSubwayLabelsVisibility()

    console.log(`Clear Map: Added ${geojsonData.features.length} subway lines to map`)
  }

  updateSubwayLabelsVisibility() {
    if (!this.map.getLayer("subway-lines-labels")) return

    const currentZoom = this.map.getZoom()
    const visible = currentZoom >= 14 ? "visible" : "none"

    this.map.setLayoutProperty("subway-lines-labels", "visibility", visible)
  }

  toggleSubwayLines(visible) {
    if (!this.map.getLayer("subway-lines")) return

    const visibility = visible ? "visible" : "none"
    this.map.setLayoutProperty("subway-lines", "visibility", visibility)
    
    if (this.map.getLayer("subway-lines-labels")) {
      this.map.setLayoutProperty("subway-lines-labels", "visibility", 
        visible && this.map.getZoom() >= 14 ? "visible" : "none")
    }
  }

  showPoiTooltip(e, layerId) {
    this.hidePoiTooltip() // clear any previous tooltip + its mousemove listener first

    const poi = e.features[0].properties

    const tooltip = document.createElement("div")
    tooltip.className = "clear-map-3-tooltip"
    tooltip.innerHTML = `
            <div class="tooltip-name">${poi.name}</div>
            <div class="tooltip-address">${poi.address}</div>
        `

    document.body.appendChild(tooltip)

    const moveTooltip = (moveEvt) => {
      tooltip.style.left = moveEvt.pageX + 10 + "px"
      tooltip.style.top = moveEvt.pageY - 10 + "px"
    }

    this.map.on("mousemove", layerId, moveTooltip)
    this._activeTooltip = { layerId, moveTooltip }
    moveTooltip(e.originalEvent)
  }

  hidePoiTooltip() {
    const tooltip = document.querySelector(".clear-map-3-tooltip")
    if (tooltip) tooltip.remove()

    if (this._activeTooltip) {
      this.map.off("mousemove", this._activeTooltip.layerId, this._activeTooltip.moveTooltip)
      this._activeTooltip = null
    }
  }

  /**
   * Cheap hover feedback on a filter-panel POI row: bump the matching pin's
   * radius via a data-driven paint expression (no feature-state plumbing needed).
   */
  highlightPoi(poiId) {
    const expr = ["case", ["==", ["get", "id"], poiId], 1.375, 1] // 11/8 = the old circle-radius hover ratio
    ;["unclustered-point", "cm3-home-poi"].forEach((layerId) => {
      if (this.map.getLayer(layerId)) this.map.setLayoutProperty(layerId, "icon-size", expr)
    })
  }

  unhighlightPoi() {
    ;["unclustered-point", "cm3-home-poi"].forEach((layerId) => {
      if (this.map.getLayer(layerId)) this.map.setLayoutProperty(layerId, "icon-size", 1)
    })
  }

  // ---- XO-style hover card (filter-panel POI row hover) --------------------

  /**
   * Register the persistent map listeners that keep the hover card tracking
   * the pin while it's open, and hide it the moment the user starts driving
   * the map themselves (our own hover-card easeTo doesn't fire dragstart/
   * zoomstart, so this doesn't self-cancel).
   */
  setupHoverCard() {
    if (!this.map) return

    this.map.on("move", () => {
      if (this._hoverCardPoiId && this._hoverCardCoords) this.positionHoverCard(this._hoverCardCoords)
    })
    this.map.on("dragstart", () => this.hideHoverCard())
    this.map.on("zoomstart", () => this.hideHoverCard())
  }

  /**
   * Debounce hover intent (~150ms) so scrolling the POI list doesn't
   * machine-gun map.easeTo calls. Desktop + hover-capable pointers only.
   */
  scheduleHoverCard(poiId) {
    clearTimeout(this._hoverCardTimer)

    if (this.getBreakpoint() === "mobile") return
    if (!window.matchMedia || !window.matchMedia("(hover: hover)").matches) return

    this._hoverCardTimer = setTimeout(() => {
      this.showHoverCard(poiId)
    }, 150)
  }

  cancelHoverCard() {
    clearTimeout(this._hoverCardTimer)
    this.hideHoverCard()
  }

  showHoverCard(poiId) {
    // poi_hover_card setting: "card" (pan + photo popover), "pan" (slide the
    // map but never show the popover — e.g. hovering down a golf course's
    // tees/greens to "walk" it), "none" (hover does nothing camera-wise).
    const hoverMode = this.data.hoverCardMode || "card"
    if (hoverMode === "none") return

    const [catKey, idx] = poiId.split("-")
    const poi = this.data.pois?.[catKey]?.[parseInt(idx, 10)]
    if (!poi || !poi.lng || !poi.lat) return

    const coordinates = [poi.lng, poi.lat]
    this._hoverCardPoiId = poiId
    this._hoverCardCoords = coordinates

    // Slide the map to the pin — no pitch change. A per-POI heading rotates
    // the camera and a per-POI zoom reframes it (both '' = leave alone), so
    // hover-pan mode reproduces exactly the camera the POI was authored with.
    const heading = parseFloat(poi.heading)
    const exactZoom = parseFloat(poi.zoom)
    this.map.easeTo({
      center: coordinates,
      duration: 700,
      ...(isNaN(heading) ? {} : { bearing: heading }),
      ...(isNaN(exactZoom) ? {} : { zoom: exactZoom }),
    })

    if (hoverMode === "pan") return

    const cardEl = this.getHoverCardEl()
    const image = poi.photo || poi.logo || ""

    cardEl.innerHTML = `
      ${image ? `<div class="cm3-hover-card-img"><img src="${this.escapeHtml(image)}" alt="" loading="lazy" /></div>` : ""}
      <div class="cm3-hover-card-body">
        <div class="cm3-hover-card-name">${this.escapeHtml(poi.name || "")}</div>
        ${poi.address ? `<div class="cm3-hover-card-address">${this.escapeHtml(poi.address)}</div>` : ""}
      </div>
    `
    cardEl.classList.add("open")
    this.positionHoverCard(coordinates)
  }

  hideHoverCard() {
    this._hoverCardPoiId = null
    this._hoverCardCoords = null
    const cardEl = document.querySelector(`[data-map-id="${this.containerId}"] .cm3-hover-card`)
    if (cardEl) cardEl.classList.remove("open")
  }

  getHoverCardEl() {
    const mapRegion = document.querySelector(`[data-map-id="${this.containerId}"] .cm3-map-region`)
    if (!mapRegion) return null

    let cardEl = mapRegion.querySelector(".cm3-hover-card")
    if (!cardEl) {
      cardEl = document.createElement("div")
      cardEl.className = "cm3-hover-card"
      mapRegion.appendChild(cardEl)
    }
    return cardEl
  }

  /**
   * Project the pin to container coordinates and place the card beside it,
   * flipping to the other side (and clamping vertically) near the edges.
   */
  positionHoverCard(coordinates) {
    const cardEl = this.getHoverCardEl()
    const mapRegion = document.querySelector(`[data-map-id="${this.containerId}"] .cm3-map-region`)
    if (!cardEl || !mapRegion || !cardEl.classList.contains("open")) return

    const point = this.map.project(coordinates)
    const regionRect = mapRegion.getBoundingClientRect()
    const cardRect = cardEl.getBoundingClientRect()
    const cardWidth = cardRect.width || 200
    const cardHeight = cardRect.height || 170
    const margin = 14
    const gap = 16

    const flip = point.x + gap + cardWidth > regionRect.width - margin
    let left = flip ? point.x - gap - cardWidth : point.x + gap
    left = Math.max(margin, Math.min(left, regionRect.width - cardWidth - margin))

    let top = point.y - cardHeight / 2
    top = Math.max(margin, Math.min(top, regionRect.height - cardHeight - margin))

    cardEl.style.left = `${left}px`
    cardEl.style.top = `${top}px`
    cardEl.classList.toggle("cm3-hover-card--flip", flip)
  }

  /**
   * Get the current/target width of the POI detail panel in px, used to pad
   * the map viewport so a POI stays visually centered when the overlay panel opens.
   */
  getDetailPanelWidth() {
    const stage = document.querySelector(`[data-map-id="${this.containerId}"] .cm3-stage`)
    const width = stage ? stage.getBoundingClientRect().width : 800
    return Math.min(480, Math.max(320, width * 0.4))
  }

  // ---- Home camera / POI camera behavior ------------------------------------

  /**
   * Precise "Show All POIs" fit, run on "load" once the container has its
   * final responsive size: 60px padding (the constructor pass uses a looser
   * 80 against a possibly-wrong canvas size) and the configured 3D pitch,
   * which the constructor's bounds-fit resets to 0. Also re-snapshots the
   * home camera so the Home button / deselect return to this exact view.
   */
  applyFitAllCamera() {
    if (!this._fitAllBounds) return

    const pitch = this.homeCamera ? this.homeCamera.pitch : 0
    let cam
    try {
      // GL JS v3.5+ accounts for pitch when fitting; older builds ignore it.
      cam = this.map.cameraForBounds(this._fitAllBounds, { padding: 60, pitch, bearing: 0 })
    } catch (e) {
      cam = this.map.cameraForBounds(this._fitAllBounds, { padding: 60 })
    }
    if (!cam) return

    this.map.jumpTo({ center: cam.center, zoom: cam.zoom, pitch, bearing: 0 })
    this.homeCamera = { center: this.map.getCenter(), zoom: this.map.getZoom(), pitch, bearing: 0 }
  }

  /** [lng, lat] pairs for every POI with valid coordinates, across all buckets. */
  getAllPoiCoords() {
    const coords = []
    Object.keys(this.data.pois || {}).forEach((catKey) => {
      const pois = this.data.pois[catKey]
      if (!Array.isArray(pois)) return
      const hiddenBucket = catKey === "_uncategorized" && !this.data.showUncategorized
      pois.forEach((poi, idx) => {
        // Hidden uncategorized POIs shouldn't stretch the fit-all camera —
        // but the Home POI always renders, so it always counts.
        if (hiddenBucket && `${catKey}-${idx}` !== this.data.homePoiId) return
        if (!poi || poi.lat === false || poi.lng === false || !poi.lat || !poi.lng) return
        const lat = parseFloat(poi.lat)
        const lng = parseFloat(poi.lng)
        if (isNaN(lat) || isNaN(lng)) return
        coords.push([lng, lat])
      })
    })
    return coords
  }

  /** Resolve data.poiZoom to an int; 15 if absent/invalid, 0 means "don't zoom in". */
  resolvePoiZoom() {
    const raw = this.data.poiZoom
    if (raw === undefined || raw === null || raw === "") return 15
    const zoom = parseInt(raw, 10)
    return isNaN(zoom) ? 15 : zoom
  }

  /** Animate the camera back to the map's starting position (center/zoom/pitch/bearing). */
  flyHome() {
    if (!this.map || !this.homeCamera) return
    this.map.flyTo({
      center: this.homeCamera.center,
      zoom: this.homeCamera.zoom,
      pitch: this.homeCamera.pitch,
      bearing: this.homeCamera.bearing,
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
    })
  }

  /**
   * Fly the camera to a single POI, respecting the configured poi_zoom
   * (0 = don't zoom in, and it never zooms OUT from the current view). Used
   * by both the list-row click and the map-marker click, with the same
   * overlay padding so the detail panel never covers the pin.
   */
  flyToPoi(poiId) {
    const [catKey, idxStr] = poiId.split("-")
    const poi = this.data.pois?.[catKey]?.[parseInt(idxStr, 10)]
    if (!poi || !poi.lng || !poi.lat) return

    const coordinates = [poi.lng, poi.lat]
    // A per-POI zoom (poi.zoom) is exact — in or out, that's the framing the
    // POI was authored with. Otherwise the instance poi_zoom setting applies
    // (0 = don't zoom, and never zoom OUT from the current view).
    const poiExactZoom = parseFloat(poi.zoom)
    const poiZoom = this.resolvePoiZoom()
    const targetZoom = !isNaN(poiExactZoom)
      ? poiExactZoom
      : poiZoom === 0
        ? this.map.getZoom()
        : Math.max(this.map.getZoom(), poiZoom)
    const isOverlay = this.data.poiPanelMode !== "push" && this.getBreakpoint() !== "mobile"

    // Per-POI heading rotates the camera on arrival ('' = keep current bearing).
    const heading = parseFloat(poi.heading)

    this.map.flyTo({
      center: coordinates,
      zoom: targetZoom,
      padding: isOverlay ? { top: 0, bottom: 0, left: 0, right: this.getDetailPanelWidth() } : { top: 0, bottom: 0, left: 0, right: 0 },
      ...(isNaN(heading) ? {} : { bearing: heading }),
    })
  }

  /**
   * Camera padding that keeps the map's usable viewport clear of the filter
   * panel: a left inset on desktop/tablet (the panel floats top-left), a
   * bottom inset on the mobile bottom-sheet.
   */
  getFilterPanelPadding() {
    const base = { top: 60, bottom: 60, left: 60, right: 60 }
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl || filtersEl.style.display === "none") return base

    const rect = filtersEl.getBoundingClientRect()
    const mapEl = this.map.getContainer()

    if (this.isAboveMode()) {
      // Collapsed: the bar sits above the map and doesn't occlude it, so the
      // default padding applies. Expanded: the body drops down over the top
      // of the map, so pad the top by its height (capped, same guard as the
      // mobile bottom sheet, so fitBounds never gets padding taller than the
      // map).
      if (filtersEl.classList.contains("collapsed")) return base

      const bodyEl = filtersEl.querySelector(".cm3-filter-body")
      const bodyHeight = bodyEl ? bodyEl.getBoundingClientRect().height : 0
      const maxTop = Math.round((mapEl?.clientHeight || 400) * 0.4)
      return { top: Math.min(bodyHeight + 40, maxTop), bottom: 60, left: 40, right: 40 }
    }

    if (this.getBreakpoint() === "mobile") {
      // The bottom sheet can be up to 70% of the map tall; padding that
      // exceeds the map height makes Mapbox refuse the fitBounds move
      // entirely, so cap the inset at 40% of the map height.
      const maxBottom = Math.round((mapEl?.clientHeight || 400) * 0.4)
      return { top: 60, bottom: Math.min((rect.height || 80) + 40, maxBottom), left: 40, right: 40 }
    }

    // Same guard horizontally: a wide panel on a narrow map must not eat the
    // whole viewport.
    const maxLeft = Math.round((mapEl?.clientWidth || 800) * 0.5)
    return { top: 60, bottom: 60, left: Math.min((rect.width || 0) + 40, maxLeft), right: 60 }
  }

  /**
   * Camera behavior when a category chip is selected: fit all of that
   * category's POIs in view (or fly to the lone POI). Current pitch is
   * preserved so 3D tilt survives the move; the Home POI is excluded (it
   * isn't part of the category view — it's always visible regardless).
   */
  fitCategoryBounds(catKey) {
    const categoryPois = this.data.pois?.[catKey]
    if (!Array.isArray(categoryPois) || !categoryPois.length) return

    const homePoiId = this.data.homePoiId
    const coords = []

    categoryPois.forEach((poi, idx) => {
      if (!poi || poi.lat === false || poi.lng === false || !poi.lat || !poi.lng) return
      if (homePoiId && `${catKey}-${idx}` === homePoiId) return

      const lat = parseFloat(poi.lat)
      const lng = parseFloat(poi.lng)
      if (isNaN(lat) || isNaN(lng)) return

      coords.push([lng, lat])
    })

    if (!coords.length) return

    const padding = this.getFilterPanelPadding()
    const pitch = this.map.getPitch()
    const poiZoom = this.resolvePoiZoom() || 15

    if (coords.length === 1) {
      this.map.flyTo({ center: coords[0], zoom: poiZoom, pitch, padding })
      return
    }

    const bounds = coords.reduce((b, c) => b.extend(c), new mapboxgl.LngLatBounds(coords[0], coords[0]))
    this.map.fitBounds(bounds, { padding, pitch, maxZoom: poiZoom })
  }

  /**
   * Reset category/POI filtering back to "everything visible". Shared by the
   * chip deselect click and the Home button's full reset — the Home button
   * suppresses the camera move here (flyHome:false) because it also closes
   * the detail panel and wants a single flyHome() at the very end.
   */
  clearCategorySelection(options = {}) {
    const { flyHome = true } = options
    const filtersEl = document.getElementById(this.containerId + "-filters")
    const previousCategory = this.filteredCategory

    this.filteredCategory = null
    this.activeCategories = new Set(Object.keys(this.data.categories || {}))
    this.activePois.clear()
    this.initializeActivePois()

    if (filtersEl) {
      filtersEl.querySelectorAll(".cm3-chip").forEach((c) => c.classList.remove("active"))
      if (previousCategory) {
        const prevListEl = filtersEl.querySelector(`.cm3-poi-list[data-category="${previousCategory}"]`)
        if (prevListEl) this.closePoiList(prevListEl)
      }
    }

    this.updateMap()
    this.closeDetailPanel()
    if (flyHome) this.flyHome()
  }

  /** Home button: full reset — clear any category filter, close the detail panel, fly home. */
  resetToHome() {
    if (this.filteredCategory) {
      this.clearCategorySelection({ flyHome: false })
    }
    this.closeDetailPanel()
    this.flyHome()
  }

  /**
   * Populate and open the POI detail panel. Reads the full POI record from
   * this.data (NOT the GeoJSON feature properties, which Mapbox stringifies).
   */
  openDetailPanel(poiId) {
    if (this.isAboveMode()) this.setFilterCollapsed(true)

    const [catKey, idxStr] = poiId.split("-")
    const poi = this.data.pois?.[catKey]?.[parseInt(idxStr, 10)]
    if (!poi) return

    const panelEl = document.getElementById(this.containerId + "-detail")
    if (!panelEl) return

    this.hideHoverCard()

    panelEl.querySelector(".cm3-detail-name").textContent = poi.name || ""

    const addressEl = panelEl.querySelector(".cm3-detail-address")
    addressEl.textContent = poi.address || ""
    addressEl.style.display = poi.address ? "" : "none"

    const descEl = panelEl.querySelector(".cm3-detail-desc")
    descEl.textContent = poi.description || ""
    descEl.style.display = poi.description ? "" : "none"

    const websiteEl = panelEl.querySelector(".cm3-detail-website")
    if (poi.website) {
      websiteEl.href = poi.website
      websiteEl.style.display = ""
    } else {
      websiteEl.style.display = "none"
    }

    const directionsEl = panelEl.querySelector(".cm3-detail-directions")
    if (poi.lat && poi.lng) {
      directionsEl.href = `https://www.google.com/maps/dir/?api=1&destination=${poi.lat},${poi.lng}`
      directionsEl.style.display = ""
    } else if (poi.address) {
      directionsEl.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(poi.address)}`
      directionsEl.style.display = ""
    } else {
      directionsEl.style.display = "none"
    }

    const hasGallery = poi.gallery && poi.gallery.length
    const hasPhoto = !hasGallery && poi.photo
    const isLogoFallback = !hasGallery && !hasPhoto && !!poi.logo
    const images = hasGallery ? poi.gallery : hasPhoto ? [poi.photo] : isLogoFallback ? [poi.logo] : []
    this.setupCarousel(panelEl, images, poi.name, isLogoFallback)

    panelEl.classList.add("open")
    panelEl.setAttribute("aria-hidden", "false")

    // Mobile: make the sheet modal — backdrop on, page scroll locked.
    if (this.getBreakpoint() === "mobile") {
      if (this.detailBackdropEl) this.detailBackdropEl.classList.add("open")
      document.documentElement.classList.add("cm3-scroll-lock")
    }

    // Mark the matching row active in the filter panel, if present
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (filtersEl) {
      filtersEl.querySelectorAll(".cm3-poi-row").forEach((row) => {
        row.classList.toggle("active", row.dataset.poi === poiId)
      })
    }

    if (this.data.poiPanelMode === "push" && this.getBreakpoint() !== "mobile") {
      this.resizeMapAfterPanelTransition(panelEl)
    }
  }

  closeDetailPanel() {
    const panelEl = document.getElementById(this.containerId + "-detail")
    if (!panelEl || !panelEl.classList.contains("open")) return

    panelEl.classList.remove("open")
    panelEl.setAttribute("aria-hidden", "true")
    this.closeLightbox()

    // Always undo the mobile modal state, regardless of the breakpoint the
    // viewport has moved to since the panel opened.
    if (this.detailBackdropEl) this.detailBackdropEl.classList.remove("open")
    document.documentElement.classList.remove("cm3-scroll-lock")

    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (filtersEl) filtersEl.querySelectorAll(".cm3-poi-row").forEach((row) => row.classList.remove("active"))

    if (this.data.poiPanelMode === "push" && this.getBreakpoint() !== "mobile") {
      this.resizeMapAfterPanelTransition(panelEl)
    } else if (this.map) {
      // Overlay mode: restore any padding applied when the panel opened
      this.map.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 300 })
    }
  }

  resizeMapAfterPanelTransition(panelEl) {
    const onEnd = (e) => {
      if (e.propertyName !== "flex-basis" && e.propertyName !== "width") return
      panelEl.removeEventListener("transitionend", onEnd)
      this.map.resize()
    }
    panelEl.addEventListener("transitionend", onEnd)
    // Fallback in case transitionend doesn't fire (e.g. reduced-motion)
    setTimeout(() => this.map.resize(), 400)
  }

  setupDetailPanel() {
    const panelEl = document.getElementById(this.containerId + "-detail")
    if (!panelEl) return

    // Mobile: the detail sheet is modal — a fixed backdrop under it swallows
    // every tap/drag so neither the map nor the page can move until the sheet
    // is closed. It MUST be a sibling of the panel, not a <body> child: theme
    // wrappers (Salient's .container-wrap etc.) create stacking contexts that
    // trap the panel's z-index, so a root-level backdrop would paint over the
    // sheet and block its own close button. As a sibling it shares the panel's
    // stacking context and its lower z-index keeps it underneath, while
    // position:fixed still covers the full viewport.
    this.detailBackdropEl = document.createElement("div")
    this.detailBackdropEl.className = "cm3-detail-backdrop"
    this.detailBackdropEl.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false })
    panelEl.parentElement.insertBefore(this.detailBackdropEl, panelEl)

    const closeBtn = panelEl.querySelector(".cm3-detail-close")
    const edgeBtn = panelEl.querySelector(".cm3-detail-edge")
    const dragHandle = panelEl.querySelector(".cm3-detail-drag-handle")

    if (closeBtn) closeBtn.addEventListener("click", () => this.closeDetailPanel())
    if (edgeBtn) edgeBtn.addEventListener("click", () => this.closeDetailPanel())
    if (dragHandle) dragHandle.addEventListener("click", () => this.closeDetailPanel())

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return
      if (this.lightboxOpen) return // lightbox has its own Esc handler and takes priority
      if (panelEl.classList.contains("open")) this.closeDetailPanel()
    })
  }

  // ---- Carousel -----------------------------------------------------------

  setupCarousel(panelEl, images, altText, isLogoFallback) {
    const carouselEl = panelEl.querySelector(".cm3-carousel")
    const track = carouselEl.querySelector(".cm3-carousel-track")
    const prevBtn = carouselEl.querySelector(".cm3-carousel-prev")
    const nextBtn = carouselEl.querySelector(".cm3-carousel-next")
    const expandBtn = carouselEl.querySelector(".cm3-carousel-expand")
    const countEl = carouselEl.querySelector(".cm3-carousel-count")

    // Logo fallback images must not be crop-mangled: contain + padding on a
    // neutral background instead of the usual edge-to-edge cover treatment.
    carouselEl.classList.toggle("cm3-carousel--logo", !!isLogoFallback)

    if (!images.length) {
      carouselEl.style.display = "none"
      this.carouselImages = []
      return
    }

    carouselEl.style.display = ""
    this.carouselImages = images
    this.carouselIndex = 0

    track.innerHTML = images
      .map((src) => `<div class="cm3-carousel-slide"><img src="${this.escapeHtml(src)}" alt="${this.escapeHtml(altText || "")}" loading="lazy" /></div>`)
      .join("")

    const hasMultiple = images.length > 1
    prevBtn.style.display = hasMultiple ? "" : "none"
    nextBtn.style.display = hasMultiple ? "" : "none"
    countEl.style.display = hasMultiple ? "" : "none"

    this.updateCarouselPosition(carouselEl)

    prevBtn.onclick = () => this.moveCarousel(carouselEl, -1)
    nextBtn.onclick = () => this.moveCarousel(carouselEl, 1)
    expandBtn.onclick = () => this.openLightbox()

    this.setupCarouselSwipe(carouselEl)
  }

  moveCarousel(carouselEl, dir) {
    if (!this.carouselImages.length) return
    this.carouselIndex = (this.carouselIndex + dir + this.carouselImages.length) % this.carouselImages.length
    this.updateCarouselPosition(carouselEl)
    if (this.lightboxOpen) this.updateLightbox()
  }

  updateCarouselPosition(carouselEl) {
    const track = carouselEl.querySelector(".cm3-carousel-track")
    const countEl = carouselEl.querySelector(".cm3-carousel-count")
    track.style.transform = `translateX(-${this.carouselIndex * 100}%)`
    countEl.textContent = `${this.carouselIndex + 1}/${this.carouselImages.length}`
  }

  setupCarouselSwipe(carouselEl) {
    const track = carouselEl.querySelector(".cm3-carousel-track")
    let startX = null

    track.onpointerdown = (e) => {
      startX = e.clientX
    }
    track.onpointerup = (e) => {
      if (startX === null) return
      const dx = e.clientX - startX
      if (Math.abs(dx) > 40) this.moveCarousel(carouselEl, dx < 0 ? 1 : -1)
      startX = null
    }
  }

  escapeHtml(str) {
    const div = document.createElement("div")
    div.textContent = str
    return div.innerHTML
  }

  // ---- Fullscreen lightbox --------------------------------------------------

  openLightbox() {
    if (!this.carouselImages.length) return
    this.lightboxOpen = true

    let lb = document.querySelector(".cm3-lightbox")
    if (!lb) {
      lb = document.createElement("div")
      lb.className = "cm3-lightbox"
      lb.innerHTML = `
        <button class="cm3-lightbox-close" type="button" aria-label="Close">&times;</button>
        <button class="cm3-lightbox-prev" type="button" aria-label="Previous image">&#8249;</button>
        <img class="cm3-lightbox-img" src="" alt="" />
        <button class="cm3-lightbox-next" type="button" aria-label="Next image">&#8250;</button>
        <div class="cm3-lightbox-count"></div>
      `
      document.body.appendChild(lb)

      lb.querySelector(".cm3-lightbox-close").addEventListener("click", () => this.closeLightbox())
      lb.addEventListener("click", (e) => {
        if (e.target === lb) this.closeLightbox()
      })
      lb.querySelector(".cm3-lightbox-prev").addEventListener("click", () => this.lightboxMove(-1))
      lb.querySelector(".cm3-lightbox-next").addEventListener("click", () => this.lightboxMove(1))

      document.addEventListener("keydown", (e) => {
        if (!this.lightboxOpen) return
        if (e.key === "Escape") this.closeLightbox()
        if (e.key === "ArrowLeft") this.lightboxMove(-1)
        if (e.key === "ArrowRight") this.lightboxMove(1)
      })
    }

    lb.classList.add("open")
    this.updateLightbox()
  }

  lightboxMove(dir) {
    if (!this.carouselImages.length) return
    this.carouselIndex = (this.carouselIndex + dir + this.carouselImages.length) % this.carouselImages.length
    this.updateLightbox()

    const panelEl = document.getElementById(this.containerId + "-detail")
    if (panelEl) this.updateCarouselPosition(panelEl.querySelector(".cm3-carousel"))
  }

  updateLightbox() {
    const lb = document.querySelector(".cm3-lightbox")
    if (!lb || !this.carouselImages.length) return

    lb.querySelector(".cm3-lightbox-img").src = this.carouselImages[this.carouselIndex]
    lb.querySelector(".cm3-lightbox-count").textContent = `${this.carouselIndex + 1}/${this.carouselImages.length}`

    const multi = this.carouselImages.length > 1
    lb.querySelector(".cm3-lightbox-prev").style.display = multi ? "" : "none"
    lb.querySelector(".cm3-lightbox-next").style.display = multi ? "" : "none"
  }

  closeLightbox() {
    this.lightboxOpen = false
    const lb = document.querySelector(".cm3-lightbox")
    if (lb) lb.classList.remove("open")
  }

  setupFilters() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    // Initialize all POIs as active
    this.initializeActivePois()

    const toggleBtn = filtersEl.querySelector(".cm3-filter-toggle")
    const headerEl = filtersEl.querySelector(".cm3-filter-header")
    const dragHandle = filtersEl.querySelector(".cm3-drag-handle")

    const toggleCollapsed = () => this.setFilterCollapsed(!filtersEl.classList.contains("collapsed"))

    if (toggleBtn) toggleBtn.addEventListener("click", toggleCollapsed)
    if (dragHandle) dragHandle.addEventListener("click", toggleCollapsed)
    if (headerEl) {
      headerEl.addEventListener("click", (e) => {
        if (this.getBreakpoint() !== "mobile" && !this.isAboveMode()) return
        if (e.target.closest(".cm3-filter-toggle")) return // avoid double-firing with the chevron button
        toggleCollapsed()
      })
    }

    // A category icon that fails to load (broken URL, SVG served with no
    // intrinsic size, blocked mixed-content request) would leave a blank gap
    // where the icon should be — swap it for the category-colored dot instead
    // so the chip always has its visual marker.
    filtersEl.querySelectorAll(".cm3-chip-icon").forEach((img) => {
      const swapToDot = () => {
        const dot = document.createElement("span")
        dot.className = "cm3-chip-dot"
        img.replaceWith(dot)
      }
      if (img.complete && img.naturalWidth === 0) swapToDot()
      else img.addEventListener("error", swapToDot)
    })

    // Category chips: click selects/deselects a category and opens/closes its
    // POI list. Selecting fits the camera to that category's POIs; deselecting
    // flies back to the home camera (symmetric behavior).
    filtersEl.querySelectorAll(".cm3-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        this.cancelHoverCard()

        const catKey = chip.dataset.category
        const isCurrentlyFiltered = this.filteredCategory === catKey

        if (isCurrentlyFiltered) {
          this.clearCategorySelection()
          return
        }

        // Select: close every other open list — with "Show All POIs by
        // Default" several lists can start open at once, so this can't just
        // close the previously-filtered category's list.
        filtersEl.querySelectorAll(".cm3-poi-list.open").forEach((el) => {
          if (el.dataset.category !== catKey) this.closePoiList(el)
        })

        this.filteredCategory = catKey
        this.activeCategories = new Set([catKey])
        this.activePois.clear()
        if (this.data.pois[catKey]) {
          this.data.pois[catKey].forEach((poi, idx) => {
            this.activePois.add(`${catKey}-${idx}`)
          })
        }

        filtersEl.querySelectorAll(".cm3-chip").forEach((c) => c.classList.toggle("active", c === chip))
        const listEl = filtersEl.querySelector(`.cm3-poi-list[data-category="${catKey}"]`)
        if (listEl) this.openPoiList(listEl)

        this.updateMap()
        this.fitCategoryBounds(catKey)
      })
    })

    // POI rows: hover highlights the pin + shows the XO-style hover card
    // (which also slides the map to it), click flies to it and opens the
    // detail panel
    filtersEl.querySelectorAll(".cm3-poi-row").forEach((row) => {
      row.addEventListener("mouseenter", () => {
        this.highlightPoi(row.dataset.poi)
        this.scheduleHoverCard(row.dataset.poi)
      })
      row.addEventListener("mouseleave", () => {
        this.unhighlightPoi()
        this.cancelHoverCard()
      })

      row.addEventListener("click", () => {
        this.cancelHoverCard()

        const poiId = row.dataset.poi
        this.flyToPoi(poiId)

        this.map.once("moveend", () => {
          this.openDetailPanel(poiId)
        })
      })
    })

    // Subway lines toggle
    const subwayToggle = filtersEl.querySelector(".subway-toggle-checkbox")
    if (subwayToggle) {
      subwayToggle.addEventListener("change", (e) => {
        const isVisible = e.target.checked
        this.toggleSubwayLines(isVisible)
      })
    }
  }

  /**
   * Open/close a .cm3-poi-list accordion. GSAP animates height 0<->auto;
   * without GSAP we fall back to an instant toggle.
   */
  openPoiList(el) {
    if (el.classList.contains("open")) return // already open (e.g. expand-all default) — animating from 0 would flash
    el.classList.add("open")
    if (typeof gsap !== "undefined") {
      gsap.killTweensOf(el)
      gsap.fromTo(el, { height: 0 }, { height: "auto", duration: 0.3, ease: "power2.out" })
    } else {
      el.style.height = "auto"
    }
  }

  closePoiList(el) {
    el.classList.remove("open")
    if (typeof gsap !== "undefined") {
      gsap.killTweensOf(el)
      gsap.to(el, { height: 0, duration: 0.25, ease: "power2.inOut" })
    } else {
      el.style.height = "0"
    }
  }

  initializeActivePois() {
    if (!this.data.pois) return

    Object.keys(this.data.pois).forEach((category) => {
      const categoryPois = this.data.pois[category]
      if (Array.isArray(categoryPois)) {
        categoryPois.forEach((poi, index) => {
          this.activePois.add(`${category}-${index}`)
        })
      }
    })
  }

  toggleCategory(category, categoryEl) {
    if (this.activeCategories.has(category)) {
      this.activeCategories.delete(category)
      categoryEl.classList.add("inactive")
    } else {
      this.activeCategories.add(category)
      categoryEl.classList.remove("inactive")
    }

    this.updateMap()
  }

  togglePoi(poiId, poiEl) {
    if (this.activePois.has(poiId)) {
      this.activePois.delete(poiId)
      poiEl.classList.add("inactive")
    } else {
      this.activePois.add(poiId)
      poiEl.classList.remove("inactive")
    }

    this.updateMap()
  }

  updateMap() {
    if (this.map.getSource("pois")) {
      this.map.getSource("pois").setData(this.poisToGeoJSON())
    }
  }

  /**
   * Get current breakpoint based on viewport width.
   * @returns {string} 'desktop', 'tablet', or 'mobile'
   */
  getBreakpoint() {
    const width = window.innerWidth
    if (width <= 768) return "mobile"
    if (width <= 1024) return "tablet"
    return "desktop"
  }

  /**
   * Whether Filter Panel Position is "above" — a full-width bar in normal
   * flow above the map, active at every breakpoint (bypasses the mobile
   * drawer entirely).
   * @returns {boolean}
   */
  isAboveMode() {
    return this.data.filterPosition === "above"
  }

  /**
   * Get responsive value for current breakpoint with inheritance.
   * @param {object} values - Object with desktop/tablet/mobile keys
   * @param {string} defaultValue - Default if no value set
   * @returns {string} The value for current breakpoint
   */
  getResponsiveValue(values, defaultValue = "") {
    if (!values || typeof values !== "object") return values || defaultValue

    const breakpoint = this.getBreakpoint()
    const desktop = values.desktop || defaultValue
    const tablet = values.tablet || desktop // Inherit from desktop
    const mobile = values.mobile || tablet // Inherit from tablet

    if (breakpoint === "mobile") return mobile
    if (breakpoint === "tablet") return tablet
    return desktop
  }

  /**
   * Apply responsive height to the container. The map element, filter panel,
   * and detail panel are all nested inside .cm3-stage/.cm3-map-region, which
   * are height:100% — so the container itself needs a real height at every
   * breakpoint (unlike the old stacked mobile layout, which let it go auto).
   */
  applyResponsiveContainerHeight() {
    const containerEl = document.querySelector(`[data-map-id="${this.containerId}"]`)
    if (!containerEl) return

    const breakpoint = this.getBreakpoint()
    const mapHeight = this.data.mapHeight || {}

    const desktop = mapHeight.desktop || "60vh"
    const tablet = mapHeight.tablet || desktop
    const mobile = mapHeight.mobile || "50vh"

    const height = breakpoint === "mobile" ? mobile : breakpoint === "tablet" ? tablet : desktop
    containerEl.style.height = height

    if (this.map) {
      setTimeout(() => {
        this.map.resize()
      }, 50)
    }
  }

  /**
   * Apply responsive styles to the filter panel: visibility and frosted glass.
   * (Width/height/list-style/header/items toggles were pills-era WPBakery
   * params and no longer exist — the panel is a fixed-design floating card.)
   */
  applyResponsiveStyles() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    const showFilters = this.getResponsiveValue(this.data.showFilters, "1")

    if (showFilters === "0" || showFilters === 0) {
      filtersEl.style.display = "none"
      return
    }
    filtersEl.style.display = ""

    const frostedGlass = this.getResponsiveValue(this.data.frostedGlass, "none")
    filtersEl.classList.remove("cm3-panel-frosted", "cm3-chips-frosted")
    if (frostedGlass === "panel" || frostedGlass === "both") {
      filtersEl.classList.add("cm3-panel-frosted")
    }
    if (frostedGlass === "buttons" || frostedGlass === "both") {
      filtersEl.classList.add("cm3-chips-frosted")
    }

    // Panel transparency can differ per breakpoint — re-check what's behind it.
    this.updateSurfaceContrast()
  }

  setupMobileDrawer() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    const containerEl = document.querySelector(`[data-map-id="${this.containerId}"]`)
    if (!containerEl) return

    // Apply responsive container height (always)
    this.applyResponsiveContainerHeight()

    // Apply filter styles if filter panel exists
    if (filtersEl) {
      this.applyResponsiveStyles()
      this.updateMobileMode()
    }

    // Add resize listener for responsive updates
    let resizeTimeout
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimeout)
      resizeTimeout = setTimeout(() => {
        this.applyResponsiveContainerHeight()
        if (filtersEl) {
          this.applyResponsiveStyles()
          this.updateMobileMode()
        }
      }, 150)
    })
  }

  /**
   * Update mobile display mode based on current breakpoint.
   * mobileFilters is either "drawer" (bottom sheet, peeking header by default)
   * or "hidden". The drawer reuses the same .collapsed class/toggle as the
   * desktop chevron — CSS just interprets it as a translateY sheet instead
   * of a height collapse at this breakpoint.
   */
  updateMobileMode() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    // "above" position bypasses the mobile drawer entirely at every
    // breakpoint — it's a full-width bar, not a bottom sheet.
    if (this.isAboveMode()) {
      filtersEl.classList.remove("cm3-mobile-drawer")
      filtersEl.classList.toggle("cm3-mobile-hidden",
        this.getBreakpoint() === "mobile" && this.data.mobileFilters === "hidden")
      return
    }

    const breakpoint = this.getBreakpoint()

    filtersEl.classList.remove("cm3-mobile-hidden", "cm3-mobile-drawer")

    if (breakpoint !== "mobile") {
      this._mobileDrawerInitialized = false
      return
    }

    const mobileMode = this.data.mobileFilters || "drawer"

    if (mobileMode === "hidden") {
      filtersEl.classList.add("cm3-mobile-hidden")
      return
    }

    filtersEl.classList.add("cm3-mobile-drawer")

    // Start peeked (collapsed) the first time we land on mobile in drawer mode
    if (!this._mobileDrawerInitialized) {
      filtersEl.classList.add("collapsed")
      const toggleBtn = filtersEl.querySelector(".cm3-filter-toggle")
      if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false")
      this._mobileDrawerInitialized = true
    }
  }

  animateMapLoad() {
    if (typeof gsap !== "undefined") {
      gsap.fromTo(this.map.getContainer(), { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.8, ease: "power2.out" })
    }
  }

  openInitialPoi() {
    if (!this.data.openPoi || !this.data.openPoi.includes('|')) return

    const [catKey, idx] = this.data.openPoi.split('|')
    const poiIndex = parseInt(idx, 10)
    const poi = this.data.pois?.[catKey]?.[poiIndex]

    if (!poi || !poi.lat || !poi.lng) return

    // Only open once the map is visible in the viewport to avoid page scroll jumps
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        observer.disconnect()
        setTimeout(() => {
          this.openDetailPanel(`${catKey}-${poiIndex}`)
        }, 300)
      }
    }, { threshold: 0.3 })
    observer.observe(this.map.getContainer())
  }

  /**
   * Collapse or expand the filter panel, syncing the toggle button's
   * aria-expanded state. No-op if the panel is already in the requested
   * state.
   * @param {boolean} collapsed
   */
  setFilterCollapsed(collapsed) {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    const isCollapsed = filtersEl.classList.contains("collapsed")
    if (isCollapsed === collapsed) return

    filtersEl.classList.toggle("collapsed", collapsed)
    const toggleBtn = filtersEl.querySelector(".cm3-filter-toggle")
    if (toggleBtn) toggleBtn.setAttribute("aria-expanded", String(!collapsed))
    this.animateFiltersToggle(filtersEl)
  }

  /**
   * Collapse/expand the filter panel body. On mobile (and not in "above"
   * position mode) the sheet position is driven purely by CSS transform off
   * the .collapsed class, so GSAP only needs to run the desktop/tablet/above
   * height+opacity animation.
   */
  animateFiltersToggle(filtersEl) {
    if (this.getBreakpoint() === "mobile" && !this.isAboveMode()) return

    if (typeof gsap !== "undefined") {
      const body = filtersEl.querySelector(".cm3-filter-body")
      const isCollapsed = filtersEl.classList.contains("collapsed")

      gsap.to(body, {
        height: isCollapsed ? 0 : "auto",
        opacity: isCollapsed ? 0 : 1,
        duration: 0.3,
        ease: "power2.inOut",
      })
    }
  }
}

/**
 * Custom Mapbox IControl: a "Map options" button (top-right) that opens a
 * popover with toggles for 3D pitch and satellite imagery.
 */
class MapOptionsControl {
  constructor(clearMap) {
    this.clearMap = clearMap
    this.isOpen = false
    this._onKeydown = this._onKeydown.bind(this)
  }

  onAdd(map) {
    this.map = map

    this.container = document.createElement("div")
    this.container.className = "mapboxgl-ctrl mapboxgl-ctrl-group cm3-map-options-ctl"

    this.button = document.createElement("button")
    this.button.type = "button"
    this.button.setAttribute("aria-label", "Map options")
    this.button.setAttribute("aria-expanded", "false")
    this.button.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 2L2 7l10 5 10-5-10-5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M2 12l10 5 10-5" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M2 17l10 5 10-5" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>
    `
    this.button.addEventListener("click", (e) => {
      e.stopPropagation()
      this.isOpen ? this.close() : this.open()
    })

    this.popover = document.createElement("div")
    this.popover.className = "cm3-map-options-pop"
    this.popover.appendChild(this._buildRow("3d", "3D Map View", !!this.clearMap.data.enable3d, (checked) => {
      this.clearMap.toggle3d(checked)
    }))
    this.popover.appendChild(this._buildRow("satellite", "Satellite View", !!this.clearMap.data.satelliteDefault, (checked) => {
      this.clearMap.toggleSatellite(checked)
    }))

    this.container.appendChild(this.button)
    this.container.appendChild(this.popover)

    // Options are visible on load only when the "Open by Default" setting is on;
    // the button always collapses/expands them regardless.
    if (this.clearMap.data.mapOptionsOpenDefault) this.open()

    return this.container
  }

  onRemove() {
    this.close()
    if (this.container.parentNode) this.container.parentNode.removeChild(this.container)
    this.map = undefined
  }

  _buildRow(key, label, checked, onChange) {
    const row = document.createElement("label")
    row.className = "cm3-map-options-row"

    const text = document.createElement("span")
    text.className = "cm3-map-options-row-label"
    text.textContent = label

    const checkbox = document.createElement("input")
    checkbox.type = "checkbox"
    checkbox.className = "cm3-toggle-checkbox"
    checkbox.checked = checked
    checkbox.addEventListener("change", (e) => onChange(e.target.checked))

    const switchEl = document.createElement("span")
    switchEl.className = "cm3-toggle-switch"

    row.appendChild(text)
    row.appendChild(checkbox)
    row.appendChild(switchEl)
    return row
  }

  open() {
    this.isOpen = true
    this.popover.classList.add("open")
    this.button.setAttribute("aria-expanded", "true")
    document.addEventListener("keydown", this._onKeydown)
  }

  close() {
    this.isOpen = false
    this.popover.classList.remove("open")
    this.button.setAttribute("aria-expanded", "false")
    document.removeEventListener("keydown", this._onKeydown)
  }

  _onKeydown(e) {
    if (e.key === "Escape") this.close()
  }
}

/**
 * Custom Mapbox IControl: a single "Home" button that resets the map — clears
 * any active category filter, closes the POI detail panel, and flies back to
 * the starting camera. Only added when data.showHomeButton is truthy.
 */
class HomeControl {
  constructor(clearMap) {
    this.clearMap = clearMap
  }

  onAdd(map) {
    this.map = map

    this.container = document.createElement("div")
    this.container.className = "mapboxgl-ctrl mapboxgl-ctrl-group cm3-home-ctl"

    this.button = document.createElement("button")
    this.button.type = "button"
    this.button.setAttribute("aria-label", "Reset map view")
    this.button.title = "Back to start"
    this.button.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 11l9-8 9 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>
    `
    this.button.addEventListener("click", (e) => {
      e.stopPropagation()
      this.clearMap.resetToHome()
    })

    this.container.appendChild(this.button)
    return this.container
  }

  onRemove() {
    if (this.container.parentNode) this.container.parentNode.removeChild(this.container)
    this.map = undefined
  }
}

// Initialize maps when DOM is ready
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll(".clear-map-3-container").forEach((container) => {
    const mapId = container.dataset.mapId
    const jsVarName = container.dataset.jsVar
    const dataVar = "clearMap3Data_" + jsVarName

    if (window[dataVar]) {
      // Keep a handle per map for debugging/inspection (multiple maps per page supported).
      window.clearMap3Instances = window.clearMap3Instances || {}
      window.clearMap3Instances[mapId] = new ClearMap3(mapId, window[dataVar])
    } else {
      console.error("Clear Map: Data not found for", dataVar)
    }
  })
})
