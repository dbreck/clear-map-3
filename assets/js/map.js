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
  "subway-lines",
  "subway-lines-labels",
])

class ClearMap3 {
  constructor(containerId, data) {
    this.containerId = containerId
    this.data = data
    this.map = null
    this.markers = {}
    this.clusterSource = null
    this.activeCategories = new Set(Object.keys(data.categories || {}))
    this.activePois = new Set()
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
    this.setupDetailPanel()
    this.setupHoverCard()
    this.addBuildingMarker()
    this.setupMobileDrawer()
  }

  createMap() {
    // Use WPBakery center settings; building marker is placed independently
    const centerLng = this.data.centerLng
    const centerLat = this.data.centerLat

    this.map = new mapboxgl.Map({
      container: this.containerId,
      style: this.getMapStyle(),
      projection: "mercator", // keep flat map (GL JS v3 defaults to globe)
      center: [centerLng, centerLat],
      zoom: this.data.zoom,
      pitch: this.data.enable3d ? (parseFloat(this.data.pitchAngle) || 50) : 0,
      minZoom: 2,
      maxZoom: 20,
      attributionControl: false,
      scrollZoom: false, // disables scroll zoom on map creation (for Mapbox GL >=2.0.0)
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

    // For Mapbox GL <2.0.0, also call:
    if (this.map.scrollZoom) this.map.scrollZoom.disable()

    this.map.addControl(new mapboxgl.AttributionControl(), "bottom-left")
    if (this.data.showMapOptions) {
      this.map.addControl(new MapOptionsControl(this), "top-right")
    }
    this.map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right")
    if (mapboxgl.FullscreenControl) {
      this.map.addControl(new mapboxgl.FullscreenControl(), "top-right")
    }

    // Fires on the initial style parse and again after any future setStyle()
    this.map.on("style.load", () => this.applyMapTheme())

    this.map.on("load", () => {
      this.addSatelliteLayer() // first, so it sits below all custom layers/labels
      this.addBoundaryLayers() // before POI layers so pins render on top
      this.setupPoisSource()
      this.loadSubwayLines()
      this.animateMapLoad()
      this.openInitialPoi()
    })

    this.map.on("zoom", () => {
      this.updateNameVisibility()
      this.updateSubwayLabelsVisibility()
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
    // boundary/POI/subway layers added afterwards.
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

    // Check if we have any POIs to display
    if (!geojsonData.features || geojsonData.features.length === 0) {
      console.log("Clear Map: No POIs to display")
      console.log("POI data:", this.data.pois)
      console.log("Categories:", this.data.categories)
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
        this.setupMapInteractions()
      }
    }

    this.map.on("sourcedata", onSourceLoaded)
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

    // Individual POI points
    this.map.addLayer({
      id: "unclustered-point",
      type: "circle",
      source: "pois",
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": ["get", "color"],
        "circle-radius": 8,
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff",
      },
    })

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
        "text-offset": [0, 1.5],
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
      if (!this.activeCategories.has(category)) return

      const categoryPois = this.data.pois[category]
      if (!Array.isArray(categoryPois)) return

      categoryPois.forEach((poi, index) => {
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

        const lat = parseFloat(poi.lat)
        const lng = parseFloat(poi.lng)

        if (isNaN(lat) || isNaN(lng)) {
          skippedPois.push({
            name: poi?.name || 'Unknown POI',
            reason: 'invalid_values',
            coords: {lat: poi?.lat, lng: poi?.lng}
          })
          return
        }

        const poiId = `${category}-${index}`
        if (!this.activePois.has(poiId) && this.activePois.size > 0) return

        // Safely get category color
        const categoryColor = this.data.categories[category]?.color || "#888888"

        features.push({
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
          },
          geometry: {
            type: "Point",
            coordinates: [lng, lat],
          },
        })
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
    if (!this.map.getLayer("poi-labels")) return

    const currentZoom = this.map.getZoom()
    const visible = currentZoom >= this.data.zoomThreshold ? "visible" : "none"

    this.map.setLayoutProperty("poi-labels", "visibility", visible)
  }

  setupMapInteractions() {
    // Only setup interactions if we have POI layers
    if (!this.map.getLayer("unclustered-point")) return

    // Hover effects
    this.map.on("mouseenter", "unclustered-point", (e) => {
      this.map.getCanvas().style.cursor = "pointer"
      this.showPoiTooltip(e)
    })

    this.map.on("mouseleave", "unclustered-point", () => {
      this.map.getCanvas().style.cursor = ""
      this.hidePoiTooltip()
    })

    // Click to open the detail panel
    this.map.on("click", "unclustered-point", (e) => {
      const poi = e.features[0].properties

      // Hide the hover tooltip when opening the panel
      this.hidePoiTooltip()

      this.openDetailPanel(poi.id)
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
      const layers = ["unclustered-point", "clusters"].filter((id) => this.map.getLayer(id))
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

  showPoiTooltip(e) {
    const poi = e.features[0].properties

    const tooltip = document.createElement("div")
    tooltip.className = "clear-map-3-tooltip"
    tooltip.innerHTML = `
            <div class="tooltip-name">${poi.name}</div>
            <div class="tooltip-address">${poi.address}</div>
        `

    document.body.appendChild(tooltip)

    const moveTooltip = (e) => {
      tooltip.style.left = e.pageX + 10 + "px"
      tooltip.style.top = e.pageY - 10 + "px"
    }

    this.map.on("mousemove", "unclustered-point", moveTooltip)
    moveTooltip(e.originalEvent)
  }

  hidePoiTooltip() {
    const tooltip = document.querySelector(".clear-map-3-tooltip")
    if (tooltip) tooltip.remove()
  }

  /**
   * Cheap hover feedback on a filter-panel POI row: bump the matching pin's
   * radius via a data-driven paint expression (no feature-state plumbing needed).
   */
  highlightPoi(poiId) {
    if (!this.map.getLayer("unclustered-point")) return
    this.map.setPaintProperty("unclustered-point", "circle-radius", ["case", ["==", ["get", "id"], poiId], 11, 8])
  }

  unhighlightPoi() {
    if (!this.map.getLayer("unclustered-point")) return
    this.map.setPaintProperty("unclustered-point", "circle-radius", 8)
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
    const [catKey, idx] = poiId.split("-")
    const poi = this.data.pois?.[catKey]?.[parseInt(idx, 10)]
    if (!poi || !poi.lng || !poi.lat) return

    const coordinates = [poi.lng, poi.lat]
    this._hoverCardPoiId = poiId
    this._hoverCardCoords = coordinates

    // Slide the map to the pin — no zoom/pitch change.
    this.map.easeTo({ center: coordinates, duration: 700 })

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

  /**
   * Populate and open the POI detail panel. Reads the full POI record from
   * this.data (NOT the GeoJSON feature properties, which Mapbox stringifies).
   */
  openDetailPanel(poiId) {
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

  addBuildingMarker() {
    if (!this.data.buildingCoords) return

    const el = document.createElement("div")
    el.className = "building-marker"
    // Use custom PNG or SVG if provided, else fallback
    if (this.data.buildingIconPNG) {
      el.innerHTML = `<img src="${this.data.buildingIconPNG}" style="width:${this.data.buildingIconWidth};height:auto;display:block;" alt="Building Icon" />`
    } else if (this.data.buildingIconSVG) {
      el.innerHTML = `<img src="${this.data.buildingIconSVG}" style="width:${this.data.buildingIconWidth};height:auto;display:block;" alt="Building Icon" />`
    } else {
      el.innerHTML = this.getBuildingIconSVG()
    }

    new mapboxgl.Marker(el).setLngLat([this.data.buildingCoords.lng, this.data.buildingCoords.lat]).addTo(this.map)

    // The hover tooltip is optional (Settings > Show Building Tooltip). The
    // building icon itself always shows regardless of this toggle.
    if (this.data.buildingShowTooltip === false) return

    const address = this.data.buildingAddress || ""
    const hasDetails = this.data.buildingDescription || this.data.buildingPhone || this.data.buildingEmail

    // Polished popup matching the POI popup styling (centered, name/divider/details).
    let info = `<div class="building-popup"><div class="building-popup-content">`
    if (address) info += `<div class="building-popup-name">${address}</div>`
    if (address && hasDetails) info += `<div class="building-popup-divider"></div>`
    if (this.data.buildingDescription) info += `<div class="building-popup-description">${this.data.buildingDescription}</div>`
    if (this.data.buildingPhone) info += `<div class="building-popup-contact"><a href="tel:${this.data.buildingPhone}">${this.data.buildingPhone}</a></div>`
    if (this.data.buildingEmail) info += `<div class="building-popup-contact"><a href="mailto:${this.data.buildingEmail}">${this.data.buildingEmail}</a></div>`
    info += `</div></div>`

    const coords = [this.data.buildingCoords.lng, this.data.buildingCoords.lat]
    const popup = new mapboxgl.Popup({ offset: 24, closeButton: false }).setHTML(info)
    el.addEventListener("mouseenter", () => popup.addTo(this.map).setLngLat(coords))
    el.addEventListener("mouseleave", () => popup.remove())
    el.addEventListener("click", () => popup.addTo(this.map).setLngLat(coords))
  }

  getBuildingIconSVG() {
    const width = this.data.buildingIconWidth
    return `
            <svg width="${width}" height="${width}" viewBox="0 0 40 40" class="building-icon">
                <circle cx="20" cy="20" r="18" fill="#D4A574" stroke="#fff" stroke-width="3"/>
                <circle cx="20" cy="20" r="8" fill="#fff"/>
            </svg>
        `
  }

  setupFilters() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    // Initialize all POIs as active
    this.initializeActivePois()

    const toggleBtn = filtersEl.querySelector(".cm3-filter-toggle")
    const headerEl = filtersEl.querySelector(".cm3-filter-header")
    const dragHandle = filtersEl.querySelector(".cm3-drag-handle")

    const toggleCollapsed = () => {
      const isCollapsed = filtersEl.classList.toggle("collapsed")
      if (toggleBtn) toggleBtn.setAttribute("aria-expanded", String(!isCollapsed))
      this.animateFiltersToggle(filtersEl)
    }

    if (toggleBtn) toggleBtn.addEventListener("click", toggleCollapsed)
    if (dragHandle) dragHandle.addEventListener("click", toggleCollapsed)
    if (headerEl) {
      headerEl.addEventListener("click", (e) => {
        if (this.getBreakpoint() !== "mobile") return
        if (e.target.closest(".cm3-filter-toggle")) return // avoid double-firing with the chevron button
        toggleCollapsed()
      })
    }

    // Category chips: click selects/deselects a category and opens/closes its POI list
    filtersEl.querySelectorAll(".cm3-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        this.cancelHoverCard()

        const catKey = chip.dataset.category
        const isCurrentlyFiltered = this.filteredCategory === catKey
        const listEl = filtersEl.querySelector(`.cm3-poi-list[data-category="${catKey}"]`)

        if (isCurrentlyFiltered) {
          // Deselect - show all categories, collapse the list
          this.filteredCategory = null
          this.activeCategories = new Set(Object.keys(this.data.categories || {}))
          this.activePois.clear()
          this.initializeActivePois()

          filtersEl.querySelectorAll(".cm3-chip").forEach((c) => c.classList.remove("active"))
          if (listEl) this.closePoiList(listEl)
        } else {
          // Select (switching from another category closes its list first)
          const previousCategory = this.filteredCategory
          if (previousCategory) {
            const prevListEl = filtersEl.querySelector(`.cm3-poi-list[data-category="${previousCategory}"]`)
            if (prevListEl) this.closePoiList(prevListEl)
          }

          this.filteredCategory = catKey
          this.activeCategories = new Set([catKey])
          this.activePois.clear()
          if (this.data.pois[catKey]) {
            this.data.pois[catKey].forEach((poi, idx) => {
              this.activePois.add(`${catKey}-${idx}`)
            })
          }

          filtersEl.querySelectorAll(".cm3-chip").forEach((c) => c.classList.toggle("active", c === chip))
          if (listEl) this.openPoiList(listEl)
        }

        this.updateMap()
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
        const [catKey, idx] = poiId.split("-")
        const poi = this.data.pois[catKey]?.[parseInt(idx, 10)]
        if (!poi || !poi.lng || !poi.lat) return

        const coordinates = [poi.lng, poi.lat]
        const isOverlay = this.data.poiPanelMode !== "push" && this.getBreakpoint() !== "mobile"

        this.map.flyTo({
          center: coordinates,
          zoom: Math.max(this.data.zoom, 16),
          padding: isOverlay ? { top: 0, bottom: 0, left: 0, right: this.getDetailPanelWidth() } : { top: 0, bottom: 0, left: 0, right: 0 },
        })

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
   * Collapse/expand the filter panel body. On mobile the sheet position is
   * driven purely by CSS transform off the .collapsed class, so GSAP only
   * needs to run the desktop/tablet height+opacity animation.
   */
  animateFiltersToggle(filtersEl) {
    if (this.getBreakpoint() === "mobile") return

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

    // Options are visible on load; the button collapses/expands them.
    this.open()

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

// Initialize maps when DOM is ready
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll(".clear-map-3-container").forEach((container) => {
    const mapId = container.dataset.mapId
    const jsVarName = container.dataset.jsVar
    const dataVar = "clearMap3Data_" + jsVarName

    if (window[dataVar]) {
      new ClearMap3(mapId, window[dataVar])
    } else {
      console.error("Clear Map: Data not found for", dataVar)
    }
  })
})
