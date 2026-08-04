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

    // Filter panel appearance settings
    this.filtersStyle = data.filtersStyle || 'list'
    this.showItems = data.showItems !== false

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
    this.map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "top-right")
    if (mapboxgl.FullscreenControl) {
      this.map.addControl(new mapboxgl.FullscreenControl(), "top-right")
    }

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

  addSatelliteLayer() {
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
        "text-color": "#fff",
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
        "text-color": "#333",
        "text-halo-color": "#fff",
        "text-halo-width": 1,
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

    // Click to show detailed popup
    this.map.on("click", "unclustered-point", (e) => {
      const poi = e.features[0].properties
      const coordinates = e.features[0].geometry.coordinates.slice()

      // Hide the hover tooltip when showing the popup
      this.hidePoiTooltip()

      // Show detailed popup
      this.showPoiPopup(poi, coordinates)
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

  showPoiPopup(poi, coordinates) {
    // Build popup content - Layout: Photo, Name, Underline, Address, Logo, Description
    let popupContent = `<div class="poi-popup">`

    // 1. Photo at top (if available)
    if (poi.photo) {
      popupContent += `<div class="poi-popup-photo"><img src="${poi.photo}" alt="${poi.name}" /></div>`
    }

    // Content section
    popupContent += `<div class="poi-popup-content">`

    // 2. POI Name
    popupContent += `<div class="poi-popup-name">${poi.name}</div>`

    // 3. Underline
    popupContent += `<div class="poi-popup-divider"></div>`

    // 4. Address (if available)
    if (poi.address) {
      popupContent += `<div class="poi-popup-address">${poi.address}</div>`
    }

    // 5. Logo (if available)
    if (poi.logo) {
      popupContent += `<div class="poi-popup-logo"><img src="${poi.logo}" alt="${poi.name} logo" /></div>`
    }

    // 6. Description (if available)
    if (poi.description) {
      popupContent += `<div class="poi-popup-description">${poi.description}</div>`
    }

    // Website (if available)
    if (poi.website) {
      popupContent += `<div class="poi-popup-website"><a href="${poi.website}" target="_blank" rel="noopener noreferrer">Visit Website</a></div>`
    }

    popupContent += `</div></div>`

    // Determine best anchor position based on viewport space
    const point = this.map.project(coordinates)
    const canvas = this.map.getCanvas()
    const canvasRect = canvas.getBoundingClientRect()

    // Calculate distances from edges
    const spaceTop = point.y
    const spaceBottom = canvasRect.height - point.y
    const spaceLeft = point.x
    const spaceRight = canvasRect.width - point.x

    // Determine best anchor (popup appears opposite to anchor)
    // Prioritize horizontal placement (left/right) since maps have more horizontal space
    const popupWidth = 320
    const popupHeight = 300
    let anchor = 'bottom' // fallback: popup appears above pin

    if (spaceRight > popupWidth + 30) {
      anchor = 'left' // popup appears to the right of pin
    } else if (spaceLeft > popupWidth + 30) {
      anchor = 'right' // popup appears to the left of pin
    } else if (spaceTop > popupHeight) {
      anchor = 'bottom' // popup appears above pin
    } else if (spaceBottom > popupHeight) {
      anchor = 'top' // popup appears below pin
    }

    // Create and display the popup with smart positioning
    // We compute the anchor ourselves, so disable Mapbox's auto-pan which can jerk the page
    new mapboxgl.Popup({
      closeButton: true,
      maxWidth: '300px',
      anchor: anchor,
      offset: 15,
      focusAfterOpen: false
    })
      .setLngLat(coordinates)
      .setHTML(popupContent)
      .addTo(this.map)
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

    // Toggle filters panel
    const toggleBtn = filtersEl.querySelector(".toggle-filters")
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        filtersEl.classList.toggle("collapsed")
        this.animateFiltersToggle(filtersEl)
      })
    }

    // Category toggles
    filtersEl.querySelectorAll(".category-header").forEach((header) => {
      const expandBtn = header.querySelector(".category-expand")
      const categoryEl = header.closest(".filter-category")
      const poisEl = categoryEl.querySelector(".category-pois")
      const categoryToggle = header.querySelector(".category-toggle")

      // Expand/collapse POIs (only when showItems is enabled)
      if (this.showItems && expandBtn && poisEl) {
        expandBtn.addEventListener("click", (e) => {
          e.stopPropagation() // Prevent triggering category filter
          const isExpanded = poisEl.style.display !== "none"
          poisEl.style.display = isExpanded ? "none" : "block"
          expandBtn.classList.toggle("expanded", !isExpanded)
          expandBtn.setAttribute("aria-expanded", String(!isExpanded))
          this.animateAccordion(poisEl, !isExpanded)
        })
      }

      // Filter by category on click (toggle)
      if (categoryToggle) {
        categoryToggle.addEventListener("click", (e) => {
          const catKey = categoryEl.dataset.category
          const isCurrentlyFiltered = this.filteredCategory === catKey

          if (isCurrentlyFiltered) {
            // Turn OFF filter - show all categories
            this.filteredCategory = null
            this.activeCategories = new Set(Object.keys(this.data.categories || {}))
            this.activePois.clear()
            Object.keys(this.data.pois).forEach((category) => {
              this.data.pois[category].forEach((poi, idx) => {
                this.activePois.add(`${category}-${idx}`)
              })
            })

            // Update UI: remove inactive and filtered classes
            filtersEl.querySelectorAll(".filter-category").forEach((fc) => {
              fc.classList.remove("inactive")
              fc.classList.remove("filtered")
            })
            filtersEl.querySelectorAll(".poi-item").forEach((poiEl) => poiEl.classList.remove("inactive"))
            this.updateCategoryIcon(catKey, false)

            // Collapse POI list (only if showItems is enabled)
            if (this.showItems && poisEl && expandBtn) {
              poisEl.style.display = "none"
              expandBtn.classList.remove("expanded")
              expandBtn.setAttribute("aria-expanded", "false")
              this.animateAccordion(poisEl, false)
            }
          } else {
            // Turn ON filter or SWITCH to this category
            const previousCategory = this.filteredCategory

            // If switching from another category, collapse and reset its state
            if (previousCategory) {
              const prevCategoryEl = filtersEl.querySelector(`.filter-category[data-category="${previousCategory}"]`)
              if (prevCategoryEl) {
                prevCategoryEl.classList.remove("filtered")
                const prevPoisEl = prevCategoryEl.querySelector(".category-pois")
                const prevExpandBtn = prevCategoryEl.querySelector(".category-expand")
                if (this.showItems && prevPoisEl) {
                  prevPoisEl.style.display = "none"
                  if (prevExpandBtn) prevExpandBtn.classList.remove("expanded")
                  if (prevExpandBtn) prevExpandBtn.setAttribute("aria-expanded", "false")
                  this.animateAccordion(prevPoisEl, false)
                }
                this.updateCategoryIcon(previousCategory, false)
              }
            }

            // Set new filter
            this.filteredCategory = catKey
            this.activeCategories = new Set([catKey])
            this.activePois.clear()
            if (this.data.pois[catKey]) {
              this.data.pois[catKey].forEach((poi, idx) => {
                this.activePois.add(`${catKey}-${idx}`)
              })
            }

            // Update UI: mark other categories inactive, add filtered class to this one
            filtersEl.querySelectorAll(".filter-category").forEach((fc) => {
              fc.classList.toggle("inactive", fc !== categoryEl)
              fc.classList.remove("filtered")
            })
            categoryEl.classList.add("filtered")
            filtersEl.querySelectorAll(".poi-item").forEach((poiEl) => poiEl.classList.remove("inactive"))
            this.updateCategoryIcon(catKey, true)

            // Expand POI list (only if showItems is enabled)
            if (this.showItems && poisEl && expandBtn) {
              poisEl.style.display = "block"
              expandBtn.classList.add("expanded")
              poisEl.setAttribute("aria-expanded", "true")
              this.animateAccordion(poisEl, true)
            }
          }

          this.updateMap()
        })
      }
    })

    // Individual POI toggles: show only that POI and center map
    filtersEl.querySelectorAll(".poi-item").forEach((poiEl) => {
      poiEl.addEventListener("click", (e) => {
        const poiId = poiEl.dataset.poi
        this.activePois = new Set([poiId])
        // Mark UI
        filtersEl.querySelectorAll(".poi-item").forEach((el) => el.classList.toggle("inactive", el !== poiEl))
        this.updateMap()
        // Center map on POI and show popup
        const [catKey, idx] = poiId.split("-")
        const poi = this.data.pois[catKey]?.[parseInt(idx, 10)]
        if (poi && poi.lng && poi.lat) {
          const coordinates = [poi.lng, poi.lat]
          // Offset to position POI in lower third of viewport, giving popup room above
          const mapContainer = this.map.getContainer()
          const offsetY = mapContainer.offsetHeight * 0.2 // Push POI down 20% from center
          this.map.easeTo({
            center: coordinates,
            zoom: Math.max(this.data.zoom, 16),
            offset: [0, -offsetY] // Negative Y shifts the center point up, so POI appears lower
          })
          // Show popup after animation completes
          this.map.once("moveend", () => {
            this.showPoiPopup(poi, coordinates)
          })
        }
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
   * Apply responsive height to the map.
   * On desktop/tablet: applies to container
   * On mobile: applies to .clear-map-3 element (container is flex auto)
   */
  applyResponsiveContainerHeight() {
    const containerEl = document.querySelector(`[data-map-id="${this.containerId}"]`)
    const mapEl = document.getElementById(this.containerId)
    if (!containerEl) return

    const breakpoint = this.getBreakpoint()
    const mapHeight = this.data.mapHeight || {}

    // Get the appropriate height value for current breakpoint
    const desktop = mapHeight.desktop || "60vh"
    const tablet = mapHeight.tablet || desktop
    const mobile = mapHeight.mobile || "50vh" // Default mobile height

    let height
    if (breakpoint === "mobile") {
      height = mobile
    } else if (breakpoint === "tablet") {
      height = tablet
    } else {
      height = desktop
    }

    console.log("Clear Map: Applying height", height, "for breakpoint", breakpoint)

    // On mobile, apply height to the map element (container is flex auto)
    // On desktop/tablet, apply height to the container
    if (breakpoint === "mobile") {
      containerEl.style.height = "" // Let CSS handle container (auto)
      if (mapEl) {
        mapEl.style.height = height
      }
    } else {
      containerEl.style.height = height
      if (mapEl) {
        mapEl.style.height = "" // Let CSS handle (100%)
      }
    }

    // Resize map to fit new dimensions
    if (this.map) {
      setTimeout(() => {
        this.map.resize()
      }, 50)
    }
  }

  /**
   * Apply responsive styles to the filter panel.
   */
  applyResponsiveStyles() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    const containerEl = document.querySelector(`[data-map-id="${this.containerId}"]`)
    if (!filtersEl) return

    const breakpoint = this.getBreakpoint()

    // Get responsive values
    const showFilters = this.getResponsiveValue(this.data.showFilters, "1")
    const width = this.getResponsiveValue(this.data.filtersWidth, "320px")
    const height = this.getResponsiveValue(this.data.filtersHeight, "auto")
    const style = this.getResponsiveValue(this.data.filtersStyle, "list")
    const bgTransparent = this.getResponsiveValue(this.data.filtersBgTransparent, "0")
    const showHeader = this.getResponsiveValue(this.data.filtersShowHeader, "1")
    const showItems = this.getResponsiveValue(this.data.filtersShowItems, "1")

    // Debug log
    console.log("Clear Map applyResponsiveStyles:", {
      breakpoint,
      showFilters,
      width,
      height,
      style,
      showHeader,
      showItems
    })

    // Apply show/hide filter panel
    if (showFilters === "0" || showFilters === 0) {
      filtersEl.style.display = "none"
      return // Don't apply other styles if hidden
    } else {
      filtersEl.style.display = ""
    }

    // Apply width (only on desktop/tablet, mobile is 100%)
    if (breakpoint !== "mobile" && width) {
      filtersEl.style.width = width
    } else {
      filtersEl.style.width = ""
    }

    // Apply height
    if (height && height !== "auto") {
      filtersEl.style.height = height
      filtersEl.style.maxHeight = height
    } else {
      filtersEl.style.height = ""
      filtersEl.style.maxHeight = ""
    }

    // Apply style class
    filtersEl.classList.remove("filter-style-list", "filter-style-pills")
    filtersEl.classList.add("filter-style-" + style)

    // Apply transparent background
    if (bgTransparent === "1" || bgTransparent === 1) {
      filtersEl.classList.add("bg-transparent")
    } else {
      filtersEl.classList.remove("bg-transparent")
    }

    // Apply show/hide header
    if (showHeader === "0" || showHeader === 0) {
      filtersEl.classList.add("no-header")
    } else {
      filtersEl.classList.remove("no-header")
    }

    // Apply show/hide individual items
    if (showItems === "0" || showItems === 0) {
      filtersEl.classList.add("no-items")
    } else {
      filtersEl.classList.remove("no-items")
    }

    // Apply frosted glass effect
    const frostedGlass = this.getResponsiveValue(this.data.frostedGlass, "none")

    // Remove all frosted classes first
    filtersEl.classList.remove("filters-frosted", "pills-frosted")

    // Apply based on setting
    if (frostedGlass === "panel" || frostedGlass === "both") {
      filtersEl.classList.add("filters-frosted")
    }
    if (frostedGlass === "buttons" || frostedGlass === "both") {
      filtersEl.classList.add("pills-frosted")
    }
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
   */
  updateMobileMode() {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    const containerEl = document.querySelector(`[data-map-id="${this.containerId}"]`)
    if (!filtersEl || !containerEl) return

    const breakpoint = this.getBreakpoint()

    // Remove all mobile mode classes first
    filtersEl.classList.remove("mobile-filters-hidden", "mobile-filters-below", "mobile-filters-above", "mobile-drawer")
    containerEl.classList.remove("mobile-drawer-mode")

    // Only apply mobile modes on mobile breakpoint
    if (breakpoint !== "mobile") return

    const mobileMode = this.data.mobileFilters || "below"
    const mobileStyle = this.data.mobileFiltersStyle || "inherit"

    console.log("Clear Map: Mobile mode =", mobileMode)

    // Apply mobile display mode
    if (mobileMode === "hidden") {
      filtersEl.classList.add("mobile-filters-hidden")
    } else if (mobileMode === "drawer") {
      containerEl.classList.add("mobile-drawer-mode")
      filtersEl.classList.add("mobile-drawer")
    } else if (mobileMode === "above") {
      filtersEl.classList.add("mobile-filters-above")
    } else {
      // Default: "below" - filters display below map
      filtersEl.classList.add("mobile-filters-below")
    }

    // Apply mobile filter style override
    if (mobileStyle !== "inherit") {
      filtersEl.classList.remove("filter-style-list", "filter-style-pills")
      filtersEl.classList.add("filter-style-" + mobileStyle)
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
          this.showPoiPopup(poi, [poi.lng, poi.lat])
        }, 300)
      }
    }, { threshold: 0.3 })
    observer.observe(this.map.getContainer())
  }

  animateFiltersToggle(filtersEl) {
    if (typeof gsap !== "undefined") {
      const content = filtersEl.querySelector(".filters-content")
      const isCollapsed = filtersEl.classList.contains("collapsed")

      gsap.to(content, {
        height: isCollapsed ? 0 : "auto",
        opacity: isCollapsed ? 0 : 1,
        duration: 0.3,
        ease: "power2.inOut",
      })
    }
  }

  updateCategoryIcon(categoryKey, isFiltered) {
    const filtersEl = document.getElementById(this.containerId + "-filters")
    if (!filtersEl) return

    const categoryEl = filtersEl.querySelector(`.filter-category[data-category="${categoryKey}"]`)
    if (!categoryEl) return

    const iconEl = categoryEl.querySelector(".category-icon")
    if (!iconEl) return

    if (isFiltered) {
      iconEl.classList.add("filtered")
    } else {
      iconEl.classList.remove("filtered")
    }
  }

  animateAccordion(element, isExpanding) {
    if (typeof gsap !== "undefined" && isExpanding) {
      gsap.fromTo(element, { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: 0.3, ease: "power2.out" })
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
    this._onDocClick = this._onDocClick.bind(this)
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
    document.addEventListener("click", this._onDocClick)
    document.addEventListener("keydown", this._onKeydown)
  }

  close() {
    this.isOpen = false
    this.popover.classList.remove("open")
    this.button.setAttribute("aria-expanded", "false")
    document.removeEventListener("click", this._onDocClick)
    document.removeEventListener("keydown", this._onKeydown)
  }

  _onDocClick(e) {
    if (this.container && !this.container.contains(e.target)) this.close()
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
