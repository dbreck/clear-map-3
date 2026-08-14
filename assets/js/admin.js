jQuery(document).ready(function ($) {
  // Initialize color pickers
  $(".color-picker").wpColorPicker()

  // Map Theme: the custom overrides only apply to the "custom" preset
  const $themePreset = $("#clear_map3_theme_preset")
  if ($themePreset.length) {
    const $themeCustomFields = $("#cm3-theme-custom-fields")
    const syncThemeCustomFields = function () {
      $themeCustomFields.toggleClass("hidden", $themePreset.val() !== "custom")
    }

    $themePreset.on("change", syncThemeCustomFields)
    syncThemeCustomFields()
  }

  // Copy to clipboard functionality
  $(".copy-shortcode").on("click", function () {
    const button = $(this)
    const shortcode = button.data("shortcode")

    if (navigator.clipboard) {
      navigator.clipboard.writeText(shortcode).then(function () {
        button.text("Copied!").addClass("copied")
        setTimeout(() => {
          button.text("Copy").removeClass("copied")
        }, 2000)
      })
    } else {
      // Fallback for older browsers
      const textarea = $("<textarea>").val(shortcode).appendTo("body").select()
      document.execCommand("copy")
      textarea.remove()
      button.text("Copied!").addClass("copied")
      setTimeout(() => {
        button.text("Copy").removeClass("copied")
      }, 2000)
    }
  })

  // Clear geocode cache
  $("#clear-geocode-cache").on("click", function () {
    if (confirm("Clear all cached geocoding data? This will force fresh API calls for all addresses.")) {
      const button = $(this)
      const originalText = button.text()
      button.prop("disabled", true).text("Clearing...")

      $.post(
        clearMap3Admin.ajaxurl,
        {
          action: "clear_map3_geocode_cache",
          nonce: clearMap3Admin.clearCacheNonce,
        },
        function (response) {
          if (response.success) {
            alert("Geocode cache cleared successfully!")
          } else {
            alert("Error clearing cache. Please try again.")
          }
          button.prop("disabled", false).text(originalText)
        }
      ).fail(function () {
        alert("Error clearing cache. Please try again.")
        button.prop("disabled", false).text(originalText)
      })
    }
  })

  // Clear all POIs functionality
  $("#clear-all-pois-btn").on("click", function () {
    const confirmMessage = "Are you sure you want to clear ALL POIs and categories?\n\n" +
      "This will permanently delete all existing POIs and categories. " +
      "This action cannot be undone.\n\n" +
      "Type 'DELETE' to confirm:"
    
    const userInput = prompt(confirmMessage)
    
    if (userInput === "DELETE") {
      const button = $(this)
      const originalText = button.text()
      button.prop("disabled", true).text("Clearing...")

      $.post(
        clearMap3Admin.ajaxurl,
        {
          action: "clear_map3_clear_all_pois",
          nonce: clearMap3Admin.clearAllPoisNonce,
        },
        function (response) {
          if (response.success) {
            alert("Successfully cleared " + response.data.cleared_pois + " POIs and " + response.data.cleared_categories + " categories!")
            // Refresh the page to show updated stats
            window.location.reload()
          } else {
            alert("Error clearing POIs: " + (response.data || "Unknown error"))
          }
          button.prop("disabled", false).text(originalText)
        }
      ).fail(function () {
        alert("Error clearing POIs. Please try again.")
        button.prop("disabled", false).text(originalText)
      })
    } else if (userInput !== null) {
      alert("Clear operation cancelled. You must type 'DELETE' to confirm.")
    }
  })

  // KML Import functionality
  $("#kml-import-form").on("submit", function (e) {
    e.preventDefault()

    const form = this
    const formData = new FormData(form)
    formData.append("action", "clear_map3_import_kml_pois")
    formData.append("nonce", clearMap3Admin.importKmlNonce)

    const importBtn = $("#import-btn")
    const spinner = $(".spinner")
    const results = $("#import-results")

    importBtn.prop("disabled", true).text("Importing...")
    spinner.addClass("is-active")
    results.hide()

    $.ajax({
      url: clearMap3Admin.ajaxurl,
      type: "POST",
      data: formData,
      processData: false,
      contentType: false,
      success: function (response) {
        if (response.success) {
          displayImportResults(response.data)
        } else {
          alert("Import failed: " + response.data)
        }
      },
      error: function () {
        alert("Import failed: Network error")
      },
      complete: function () {
        importBtn.prop("disabled", false).text("Upload & Preview")
        spinner.removeClass("is-active")
      },
    })
  })

  function displayImportResults(data) {
    const results = $("#import-results")
    const summary = $("#import-summary")

    let categoriesText = ""
    if (data.category_names && Object.keys(data.category_names).length > 0) {
      const categoryList = Object.values(data.category_names).join(", ")
      categoriesText = `<p>Detected categories: <strong>${categoryList}</strong></p>`
    }

    // Count POIs with coordinates vs without and analyze coordinate sources
    let poisWithCoords = 0
    let poisWithoutCoords = 0
    let coordinateSources = {
      kml: 0,
      geocoding_needed: 0,
      none: 0
    }

    if (data.pois) {
      data.pois.forEach((poi) => {
        if (poi.lat && poi.lng) {
          poisWithCoords++
        } else {
          poisWithoutCoords++
        }
        
        // Track coordinate sources
        const source = poi.coordinate_source || 'none'
        if (coordinateSources[source] !== undefined) {
          coordinateSources[source]++
        } else {
          coordinateSources[source] = 1
        }
      })
    }

    let coordinateStatus = ""
    if (poisWithoutCoords > 0) {
      coordinateStatus = `<div class="notice notice-warning"><p><strong>Warning:</strong> ${poisWithoutCoords} POIs are missing coordinates and will need geocoding.</p></div>`
    }
    
    // Add coordinate source breakdown
    let sourceBreakdown = ""
    if (coordinateSources.kml > 0 || coordinateSources.geocoding_needed > 0) {
      const sourceDetails = []
      if (coordinateSources.kml > 0) {
        sourceDetails.push(`${coordinateSources.kml} from KML coordinates`)
      }
      if (coordinateSources.geocoding_needed > 0) {
        sourceDetails.push(`${coordinateSources.geocoding_needed} will be geocoded`)
      }
      if (coordinateSources.none > 0) {
        sourceDetails.push(`${coordinateSources.none} without coordinates`)
      }
      sourceBreakdown = `<p><small>Coordinate sources: ${sourceDetails.join(', ')}</small></p>`
    }

    const shapesCount = data.shapes ? data.shapes.length : 0
    const shapesText = shapesCount > 0 ? `<p>Boundary shapes found: <strong>${shapesCount}</strong></p>` : ""

    summary.html(`
            <div class="notice notice-success">
                <p><strong>File parsed!</strong> Found ${data.total} POIs${shapesCount > 0 ? ` and ${shapesCount} boundary shapes` : ""}.</p>
                ${data.total > 0 ? `<p>POIs with coordinates: <strong>${poisWithCoords}</strong></p>` : ""}
                ${poisWithoutCoords > 0 ? `<p>POIs needing geocoding: <strong>${poisWithoutCoords}</strong></p>` : ""}
                ${categoriesText}
                ${shapesText}
                ${sourceBreakdown}
            </div>
            ${coordinateStatus}
        `)

    // Add debug information if available
    if (data.debug_log && data.debug_log.length > 0) {
      summary.append(`
                <div class="import-debug" style="margin-top: 15px;">
                    <h4 style="cursor: pointer;" onclick="jQuery('.debug-log').toggle();">
                        Debug Information (click to toggle)
                    </h4>
                    <div class="debug-log" style="display: none; background: #f9f9f9; padding: 10px; border: 1px solid #ddd; max-height: 200px; overflow-y: scroll;">
                        <pre style="font-size: 11px; margin: 0;">${data.debug_log.join("\n")}</pre>
                    </div>
                </div>
            `)
    }

    results.show()

    // Show the selection preview so the user chooses what gets imported.
    const hasCategorizedPois = data.pois_by_category && Object.keys(data.pois_by_category).length > 0
    const hasShapes = data.shapes && data.shapes.length > 0

    if (hasCategorizedPois || hasShapes) {
      showImportPreview(data)
    } else if (data.pois && data.pois.length > 0) {
      // Fall back to manual assignment (uncategorized POIs)
      showCategoryAssignment(data)
    } else {
      summary.append(`
            <div class="notice notice-warning">
                <p>Nothing importable was found in this file (no pins and no polygons).</p>
            </div>
        `)
    }
  }

  function escHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    })
  }

  function buildPreviewGroup(groupKey, groupLabel, items) {
    let html = `
            <div class="import-preview-group" data-group="${escHtml(groupKey)}">
                <label class="import-preview-group-header">
                    <input type="checkbox" class="import-group-cb" checked />
                    <strong>${escHtml(groupLabel)}</strong>
                    <span class="import-preview-count">${items.length}</span>
                </label>
                <div class="import-preview-items">
        `

    items.forEach((item) => {
      html += `
                <label class="import-preview-item">
                    <input type="checkbox" class="import-item-cb" data-group="${escHtml(groupKey)}" value="${item.value}" checked />
                    <span class="import-preview-item-name">${escHtml(item.label)}</span>
                    ${item.meta ? `<small class="import-preview-item-meta">${escHtml(item.meta)}</small>` : ""}
                </label>
            `
    })

    html += `
                </div>
            </div>
        `
    return html
  }

  function showImportPreview(data) {
    const preview = $("#import-preview")
    const list = $("#import-preview-list")
    let html = ""

    if (data.shapes && data.shapes.length > 0) {
      html += buildPreviewGroup(
        "shapes",
        "Boundary Shapes",
        data.shapes.map((shape, i) => ({
          value: i,
          label: shape.name,
          meta: shape.geometry && shape.geometry.type === "MultiPolygon" ? `${shape.polygon_count} polygons` : "polygon",
        }))
      )
    }

    if (data.pois_by_category) {
      const catNames = data.category_names || {}
      Object.entries(data.pois_by_category).forEach(([catKey, pois]) => {
        html += buildPreviewGroup(
          "poi:" + catKey,
          (catNames[catKey] || catKey) + " (POIs)",
          pois.map((poi, i) => ({
            value: i,
            label: poi.name,
            meta: poi.lat && poi.lng ? "" : "needs geocoding",
          }))
        )
      })
    }

    list.html(html)
    $("#category-assignment").hide()
    preview.show()
    $("html, body").animate({ scrollTop: preview.offset().top - 80 }, 300)
  }

  // Group checkbox toggles all items in its group
  $(document).on("change", ".import-group-cb", function () {
    const group = $(this).closest(".import-preview-group")
    group.find(".import-item-cb").prop("checked", $(this).is(":checked"))
  })

  // Item checkbox updates its group checkbox state
  $(document).on("change", ".import-item-cb", function () {
    const group = $(this).closest(".import-preview-group")
    const total = group.find(".import-item-cb").length
    const checked = group.find(".import-item-cb:checked").length
    group
      .find(".import-group-cb")
      .prop("checked", checked === total)
      .prop("indeterminate", checked > 0 && checked < total)
  })

  // Cancel the preview (nothing was saved server-side yet)
  $("#import-cancel-btn").on("click", function () {
    $("#import-preview").hide()
    $("#import-results").hide()
    $("#import-preview-list").empty()
  })

  // Import only the selected items
  $("#import-selected-btn").on("click", function () {
    const button = $(this)
    const spinner = $("#import-preview .spinner")

    const selectedShapes = []
    $('.import-item-cb[data-group="shapes"]:checked').each(function () {
      selectedShapes.push(parseInt($(this).val(), 10))
    })

    const selectedPois = {}
    $(".import-item-cb:checked").each(function () {
      const group = $(this).data("group")
      if (typeof group === "string" && group.indexOf("poi:") === 0) {
        const catKey = group.slice(4)
        if (!selectedPois[catKey]) {
          selectedPois[catKey] = []
        }
        selectedPois[catKey].push(parseInt($(this).val(), 10))
      }
    })

    const totalSelected = selectedShapes.length + Object.values(selectedPois).reduce((sum, arr) => sum + arr.length, 0)
    if (totalSelected === 0) {
      alert("Please select at least one item to import.")
      return
    }

    const replaceExisting = $("#replace-existing").is(":checked")

    button.prop("disabled", true).text("Importing...")
    spinner.addClass("is-active")

    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_save_imported_pois",
        nonce: clearMap3Admin.importKmlNonce,
        selected_pois: JSON.stringify(selectedPois),
        selected_shapes: JSON.stringify(selectedShapes),
        category_assignments: {},
        replace_existing: replaceExisting,
      },
      function (response) {
        if (response.success) {
          $("#import-preview").hide()
          $("#import-summary").html(`
                    <div class="notice notice-success">
                        <p><strong>Import Complete!</strong> ${escHtml(response.data.message)}</p>
                    </div>
                    <div class="import-actions" style="margin-top: 15px;">
                        <a href="admin.php?page=clear-map-3" class="button button-primary">View Dashboard</a>
                        <a href="admin.php?page=clear-map-3-manage" class="button button-secondary">Manage POIs</a>
                        ${response.data.shapes_imported > 0 ? '<a href="admin.php?page=clear-map-3-manage&tab=shapes" class="button button-secondary">Manage Shapes</a>' : ""}
                    </div>
                `)
          $("#import-results").show()
          $("html, body").animate({ scrollTop: $("#import-results").offset().top - 80 }, 300)
        } else {
          alert("Import failed: " + (response.data || "Unknown error"))
        }
      }
    )
      .fail(function () {
        alert("Import failed: Network error")
      })
      .always(function () {
        button.prop("disabled", false).text("Import Selected")
        spinner.removeClass("is-active")
      })
  })

  function showCategoryAssignment(data) {
    const assignment = $("#category-assignment")
    const poiList = $("#poi-category-list")

    // Get available categories
    const availableCategories = ["restaurants", "shopping", "arts_culture", "fitness", "services", "general"]

    const categoryNames = {
      restaurants: "Restaurants",
      shopping: "Shopping",
      arts_culture: "Arts + Culture",
      fitness: "Fitness",
      services: "Services",
      general: "General",
    }

    let html = '<div class="poi-assignment-grid">'

    data.pois.forEach((poi, index) => {
      // Try to auto-assign category based on detected category
      let detectedCategory = "general"
      if (data.categories && data.categories.length > 0) {
        // Simple category mapping
        const catName = data.categories[0].toLowerCase()
        if (catName.includes("restaurant") || catName.includes("food")) {
          detectedCategory = "restaurants"
        } else if (catName.includes("shop") || catName.includes("store")) {
          detectedCategory = "shopping"
        } else if (catName.includes("art") || catName.includes("culture") || catName.includes("museum")) {
          detectedCategory = "arts_culture"
        } else if (catName.includes("fitness") || catName.includes("gym")) {
          detectedCategory = "fitness"
        } else if (catName.includes("service") || catName.includes("bank")) {
          detectedCategory = "services"
        }
      }

      const coordinateStatus = poi.lat && poi.lng ? "✓ Has coordinates" : "⚠️ Needs geocoding"
      const coordinateSource = poi.coordinate_source ? ` (${poi.coordinate_source})` : ""

      html += `
                <div class="poi-assignment-row">
                    <div class="poi-info">
                        <strong>${poi.name}</strong>
                        <br><small>${poi.address || "No address"}</small>
                        <br><small style="color: ${poi.lat && poi.lng ? "green" : "orange"};">${coordinateStatus}${coordinateSource}</small>
                    </div>
                    <div class="category-select">
                        <select name="category_assignments[${index}]" data-poi-index="${index}">
            `

      availableCategories.forEach((catKey) => {
        const selected = catKey === detectedCategory ? "selected" : ""
        html += `<option value="${catKey}" ${selected}>${categoryNames[catKey]}</option>`
      })

      html += `
                        </select>
                    </div>
                </div>
            `
    })

    html += "</div>"
    poiList.html(html)
    assignment.show()
  }

  // Save category assignments
  $("#save-assignments").on("click", function () {
    const button = $(this)
    const originalText = button.text()

    // Collect category assignments
    const assignments = {}
    $('select[name^="category_assignments"]').each(function () {
      const index = $(this).data("poi-index")
      assignments[index] = $(this).val()
    })

    const replaceExisting = $("#replace-existing").is(":checked")

    button.prop("disabled", true).text("Saving...")

    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_save_imported_pois",
        nonce: clearMap3Admin.importKmlNonce,
        category_assignments: assignments,
        replace_existing: replaceExisting,
      },
      function (response) {
        if (response.success) {
          alert(`Successfully imported ${response.data.imported} POIs!`)
          window.location.href = "admin.php?page=clear-map-3"
        } else {
          alert("Save failed: " + response.data)
        }
      }
    )
      .fail(function () {
        alert("Save failed: Network error")
      })
      .always(function () {
        button.prop("disabled", false).text(originalText)
      })
  })

  // Form validation
  $("form").on("submit", function (e) {
    const form = $(this)

    // Skip validation for KML import form
    if (form.attr("id") === "kml-import-form") {
      return
    }

    // Only validate on the settings page
    if (!form.find('input[name="clear_map3_mapbox_token"]').length) {
      return
    }

    let hasErrors = false

    // Check required API keys on settings page
    const mapboxToken = $('input[name="clear_map3_mapbox_token"]').val()
    const googleApiKey = $('input[name="clear_map3_google_api_key"]').val()

    if (!mapboxToken.trim()) {
      alert("Mapbox access token is required.")
      hasErrors = true
    }

    if (!googleApiKey.trim()) {
      alert("Google Geocoding API key is required.")
      hasErrors = true
    }

    if (hasErrors) {
      e.preventDefault()
    }
  })

  // Auto-save functionality (optional)
  let saveTimeout
  $("input, textarea, select").on("input change", function () {
    clearTimeout(saveTimeout)
    saveTimeout = setTimeout(function () {
      // Could add auto-save AJAX here if desired
    }, 2000)
  })

  // Help tooltips
  $(".form-table th").each(function () {
    const th = $(this)
    const description = th.next("td").find(".description")

    if (description.length) {
      th.append(' <span class="help-tip" title="' + description.text() + '">?</span>')
    }
  })

  // Initialize tooltips if available
  if ($.fn.tooltip) {
    $(".help-tip").tooltip()
  }

  // Dashboard stats animation (optional)
  if ($(".stat-number").length) {
    $(".stat-number").each(function () {
      const $this = $(this)
      const finalNumber = $this.text()

      if ($.isNumeric(finalNumber)) {
        $this.text("0")
        $({ value: 0 }).animate(
          { value: finalNumber },
          {
            duration: 1000,
            step: function () {
              $this.text(Math.floor(this.value))
            },
            complete: function () {
              $this.text(finalNumber)
            },
          }
        )
      }
    })
  }

  // Manual Geocoding Button
  $("#run-geocoding-btn").on("click", function () {
    if (!confirm("This will geocode all POIs that have coordinates but no addresses.\n\nThis may take a few minutes for large datasets. Continue?")) {
      return
    }

    const button = $(this)
    const originalHtml = button.html()
    const spinner = $("#geocoding-spinner")
    const statusDiv = $("#geocoding-status")

    // Show immediate visual feedback
    button.prop("disabled", true).html('<span class="dashicons dashicons-update-alt" style="margin-top: 3px; animation: rotation 2s infinite linear;"></span> Geocoding...')
    spinner.css('visibility', 'visible').addClass('is-active')
    statusDiv.html('<div class="notice notice-info inline"><p><strong>Running geocoding...</strong> Please wait, this may take a minute.</p></div>')

    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_run_geocoding",
        nonce: clearMap3Admin.runGeocodingNonce,
      },
      function (response) {
        spinner.css('visibility', 'hidden').removeClass('is-active')

        if (response.success) {
          const stats = response.data.stats
          let statsHtml = `<div class="notice notice-success inline"><p><strong>✓ Reverse Geocoding Complete!</strong></p><ul style="margin: 10px 0;">`
          statsHtml += `<li><strong>Total POIs:</strong> ${stats.total_processed}</li>`
          statsHtml += `<li><strong>Already had addresses:</strong> ${stats.already_had_addresses}</li>`
          statsHtml += `<li><strong>Successfully reverse geocoded:</strong> ${stats.successfully_reverse_geocoded}</li>`
          if (stats.failed_reverse_geocoding > 0) {
            statsHtml += `<li style="color: #d63638;"><strong>Failed:</strong> ${stats.failed_reverse_geocoding}</li>`
          }
          statsHtml += `</ul><p><em>Page will refresh in 20 seconds...</em></p></div>`
          statusDiv.html(statsHtml)

          // Refresh the page after 20 seconds
          setTimeout(() => {
            window.location.reload()
          }, 20000)
        } else {
          statusDiv.html(`<div class="notice notice-error inline"><p><strong>Error:</strong> ${response.data || "Unknown error"}</p></div>`)
          button.prop("disabled", false).html(originalHtml)
        }
      }
    ).fail(function (jqXHR, textStatus, errorThrown) {
      spinner.css('visibility', 'hidden').removeClass('is-active')
      statusDiv.html(`<div class="notice notice-error inline"><p><strong>Network error:</strong> ${textStatus}. Please try again.</p></div>`)
      button.prop("disabled", false).html(originalHtml)
    })
  })

  // Responsive dashboard handling
  function handleResponsive() {
    if ($(window).width() < 768) {
      $(".dashboard-card").removeClass("large-card")
    }
  }

  $(window).on("resize", handleResponsive)
  handleResponsive()

  // ========================================
  // FILTER PANEL APPEARANCE SETTINGS
  // ========================================

  // Handle radio option visual selection state
  $(".radio-option input[type='radio']").on("change", function () {
    const $radioGroup = $(this).closest(".radio-group")
    $radioGroup.find(".radio-option").removeClass("selected")
    $(this).closest(".radio-option").addClass("selected")
  })

  // Initialize radio option selection state on page load
  $(".radio-option input[type='radio']:checked").each(function () {
    $(this).closest(".radio-option").addClass("selected")
  })

  // ========================================
  // MANAGE PAGE - POI & CATEGORY MANAGEMENT
  // ========================================

  // Only initialize on manage page
  if ($(".clear-map-3-manage-page").length) {
    initManagePage()
  }

  function initManagePage() {
    // POI Modal handlers
    initPoiModal()

    // Category Modal handlers
    initCategoryModal()

    // Shape Modal handlers
    initShapeModal()

    // Export Modal handlers
    initExportModal()

    // Category sorting (drag & drop)
    initCategorySorting()
    initPoiSorting()
    initMapPicker()

    // Bulk actions
    initBulkActions()
  }

  // ========================================
  // POI MODAL
  // ========================================

  function initPoiModal() {
    const $modal = $("#poi-modal")
    const $form = $("#poi-edit-form")

    // Open modal for new POI
    $("#add-new-poi-btn").on("click", function (e) {
      e.preventDefault()
      openPoiModal(null)
    })

    // Open modal for editing from table
    $(document).on("click", ".poi-edit-link", function (e) {
      e.preventDefault()
      const poiId = $(this).data("poi-id")
      openPoiModal(poiId)
    })

    // Delete POI from table
    $(document).on("click", ".poi-delete-link", function (e) {
      e.preventDefault()
      const poiId = $(this).data("poi-id")
      if (confirm(clearMap3Admin.strings.confirmDelete)) {
        deletePoi(poiId)
      }
    })

    // Close modal handlers
    $modal.on("click", ".modal-close, .modal-backdrop, #poi-cancel-btn", function () {
      closePoiModal()
    })

    // Save POI
    $("#poi-save-btn").on("click", function () {
      savePoi()
    })

    // Re-geocode POI address
    $("#poi-geocode-btn").on("click", function () {
      geocodePoiAddress()
    })

    // Override Address toggle — unlock/lock manual coordinate entry
    $("#poi-address-override").on("change", function () {
      applyAddressOverride($(this).is(":checked"))
    })

    // Delete POI from modal
    $("#poi-delete-btn").on("click", function () {
      const poiId = $("#poi-id").val()
      if (confirm(clearMap3Admin.strings.confirmDelete)) {
        deletePoi(poiId)
      }
    })

    // Section toggle
    $modal.on("click", ".section-toggle", function () {
      const $section = $(this).closest(".modal-section")
      const $content = $section.find(".section-content")
      const $icon = $(this).find(".dashicons")

      $content.slideToggle(200)
      $section.toggleClass("modal-section-collapsed")
      $icon.toggleClass("dashicons-arrow-down-alt2 dashicons-arrow-up-alt2")
    })

    // Media upload buttons
    $modal.on("click", ".media-upload-btn", function (e) {
      e.preventDefault()
      const targetId = $(this).data("target")
      openMediaUploader(targetId)
    })

    // Media remove buttons
    $modal.on("click", ".media-remove-btn", function (e) {
      e.preventDefault()
      const targetId = $(this).data("target")
      removeMedia(targetId)
    })

    // Gallery: open media library for multi-image selection
    $("#poi-gallery-add-btn").on("click", function (e) {
      e.preventDefault()
      openGalleryUploader()
    })

    // Gallery: remove a single thumbnail
    $modal.on("click", ".cm3-gallery-thumb-remove", function (e) {
      e.preventDefault()
      const index = $(this).data("index")
      const urls = getGalleryUrls()
      urls.splice(index, 1)
      setGalleryUrls(urls)
    })

    // Close on escape key
    $(document).on("keydown", function (e) {
      if (e.key === "Escape" && $modal.is(":visible")) {
        closePoiModal()
      }
    })
  }

  function openPoiModal(poiId) {
    const $modal = $("#poi-modal")
    const isNew = !poiId

    // Reset form
    $("#poi-edit-form")[0].reset()
    resetMediaPreviews()

    if (isNew) {
      $("#poi-modal-title").text("Add New POI")
      $("#poi-id").val("")
      $("#poi-is-new").val("true")
      $("#poi-delete-btn").hide()

      // Set defaults
      $("#poi-lat, #poi-lng, #poi-coordinate-source").val("")

      // Reset override state — locked fields, collapsed section.
      $("#poi-address-override").prop("checked", false)
      applyAddressOverride(false)
      setLocationSectionExpanded(false)

      $modal.fadeIn(200)
      $("#poi-name").focus()
    } else {
      $("#poi-modal-title").text("Edit POI")
      $("#poi-id").val(poiId)
      $("#poi-is-new").val("false")
      $("#poi-delete-btn").show()

      // Load POI data
      $.post(
        clearMap3Admin.ajaxurl,
        {
          action: "clear_map3_get_poi",
          nonce: clearMap3Admin.managePoisNonce,
          poi_id: poiId,
        },
        function (response) {
          if (response.success) {
            populatePoiForm(response.data)
            $modal.fadeIn(200)
            $("#poi-name").focus()
          } else {
            alert("Error loading POI: " + (response.data || "Unknown error"))
          }
        }
      ).fail(function () {
        alert("Network error loading POI")
      })
    }
  }

  function populatePoiForm(poi) {
    $("#poi-name").val(poi.name || "")
    $("#poi-category").val(poi.category || "")
    $("#poi-address").val(poi.address || "")
    $("#poi-description").val(poi.description || "")
    $("#poi-website").val(poi.website || "")
    $("#poi-lat").val(poi.lat || "")
    $("#poi-lng").val(poi.lng || "")
    $("#poi-heading").val(poi.heading === 0 || poi.heading ? poi.heading : "")
    $("#poi-zoom").val(poi.zoom === 0 || poi.zoom ? poi.zoom : "")
    $("#poi-coordinate-source").val(poi.coordinate_source || "")
    $("#poi-needs-geocoding").val(poi.needs_geocoding || "")
    $("#poi-reverse-geocoded").val(poi.reverse_geocoded || "")
    $("#poi-geocoded-address").val(poi.geocoded_address || "")
    $("#poi-geocoding-precision").val(poi.geocoding_precision || "")

    // Address override — unlock coords and reveal the section if it's on.
    const addressOverride =
      poi.address_override === "1" || poi.address_override === 1 || poi.address_override === true
    $("#poi-address-override").prop("checked", addressOverride)
    applyAddressOverride(addressOverride)
    setLocationSectionExpanded(addressOverride)

    // Set media previews
    if (poi.photo) {
      $("#poi-photo").val(poi.photo)
      $("#poi-photo-preview").html('<img src="' + poi.photo + '" alt="" />')
      $(".media-remove-btn[data-target='poi-photo']").show()
    }

    if (poi.logo) {
      $("#poi-logo").val(poi.logo)
      $("#poi-logo-preview").html('<img src="' + poi.logo + '" alt="" />')
      $(".media-remove-btn[data-target='poi-logo']").show()
    }

    if (poi.icon) {
      $("#poi-icon").val(poi.icon)
      $("#poi-icon-preview").html('<img src="' + poi.icon + '" alt="" />')
      $(".media-remove-btn[data-target='poi-icon']").show()
    }
    $("#poi-icon-width").val(poi.icon_width || "")
    $("#poi-marker-shape").val(poi.marker || "")

    setGalleryUrls(Array.isArray(poi.gallery) ? poi.gallery : [])
  }

  function resetMediaPreviews() {
    $("#poi-photo").val("")
    $("#poi-logo").val("")
    $("#poi-icon").val("")
    $("#poi-icon-width").val("")
    $("#poi-photo-preview").html('<span class="dashicons dashicons-format-image no-media"></span>')
    $("#poi-logo-preview").html('<span class="dashicons dashicons-store no-media"></span>')
    $("#poi-icon-preview").html('<span class="dashicons dashicons-location no-media"></span>')
    $(".media-remove-btn").hide()
    setGalleryUrls([])
  }

  // ----------------------------------------
  // POI gallery helpers
  // ----------------------------------------

  function getGalleryUrls() {
    try {
      const parsed = JSON.parse($("#poi-gallery").val() || "[]")
      return Array.isArray(parsed) ? parsed : []
    } catch (e) {
      return []
    }
  }

  function setGalleryUrls(urls) {
    $("#poi-gallery").val(JSON.stringify(urls))
    renderGalleryStrip(urls)
  }

  function renderGalleryStrip(urls) {
    const $strip = $("#poi-gallery-strip")
    $strip.empty()

    urls.forEach(function (url, index) {
      $strip.append(
        $("<div>")
          .addClass("cm3-gallery-thumb")
          .append($("<img>").attr("src", url).attr("alt", ""))
          .append(
            $("<button>")
              .attr("type", "button")
              .addClass("cm3-gallery-thumb-remove")
              .attr("data-index", index)
              .attr("title", "Remove")
              .html("&times;")
          )
      )
    })
  }

  function openGalleryUploader() {
    const frame = wp.media({
      title: "Select Gallery Images",
      button: { text: "Add to Gallery" },
      multiple: "add",
      library: { type: "image" },
    })

    frame.on("select", function () {
      const selection = frame.state().get("selection").toJSON()
      const urls = getGalleryUrls()

      selection.forEach(function (attachment) {
        const url = attachment.sizes && attachment.sizes.large ? attachment.sizes.large.url : attachment.url
        urls.push(url)
      })

      setGalleryUrls(urls)
    })

    frame.open()
  }

  function closePoiModal() {
    $("#poi-modal").fadeOut(200)
  }

  // Unlock (or re-lock) the manual latitude/longitude fields.
  function applyAddressOverride(enabled) {
    const $coords = $("#poi-lat, #poi-lng")
    const $geocodeBtn = $("#poi-geocode-btn")

    if (enabled) {
      $coords.prop("readonly", false).removeClass("readonly-field")
      // Geocoding would clobber the manual coordinates, so lock it out.
      $geocodeBtn.prop("disabled", true).attr("title", "Disabled while Override Address is on")
    } else {
      $coords.prop("readonly", true).addClass("readonly-field")
      $geocodeBtn.prop("disabled", false).attr("title", "Re-geocode this address")
    }
  }

  // Expand or collapse the Location Data section deterministically.
  function setLocationSectionExpanded(expanded) {
    const $section = $("#poi-lat").closest(".modal-section")
    const $content = $section.find(".section-content")
    const $icon = $section.find(".section-toggle .dashicons")

    if (expanded) {
      $content.show()
      $section.removeClass("modal-section-collapsed")
      $icon.removeClass("dashicons-arrow-down-alt2").addClass("dashicons-arrow-up-alt2")
    } else {
      $content.hide()
      $section.addClass("modal-section-collapsed")
      $icon.removeClass("dashicons-arrow-up-alt2").addClass("dashicons-arrow-down-alt2")
    }
  }

  function savePoi() {
    const $saveBtn = $("#poi-save-btn")
    const originalText = $saveBtn.text()

    // Basic validation
    const name = $("#poi-name").val().trim()
    if (!name) {
      alert("POI name is required")
      $("#poi-name").focus()
      return
    }

    $saveBtn.prop("disabled", true).text(clearMap3Admin.strings.saving)

    const formData = {
      action: "clear_map3_save_poi",
      nonce: clearMap3Admin.managePoisNonce,
      poi_id: $("#poi-id").val(),
      is_new: $("#poi-is-new").val(),
      name: name,
      category: $("#poi-category").val(),
      address: $("#poi-address").val(),
      description: $("#poi-description").val(),
      website: $("#poi-website").val(),
      photo: $("#poi-photo").val(),
      logo: $("#poi-logo").val(),
      icon: $("#poi-icon").val(),
      icon_width: $("#poi-icon-width").val(),
      marker: $("#poi-marker-shape").val(),
      gallery: $("#poi-gallery").val(),
      lat: $("#poi-lat").val(),
      lng: $("#poi-lng").val(),
      heading: $("#poi-heading").val(),
      zoom: $("#poi-zoom").val(),
      coordinate_source: $("#poi-coordinate-source").val(),
      needs_geocoding: $("#poi-needs-geocoding").val(),
      reverse_geocoded: $("#poi-reverse-geocoded").val(),
      geocoded_address: $("#poi-geocoded-address").val(),
      geocoding_precision: $("#poi-geocoding-precision").val(),
      address_override: $("#poi-address-override").is(":checked") ? "1" : "",
    }

    $.post(clearMap3Admin.ajaxurl, formData, function (response) {
      if (response.success) {
        closePoiModal()
        if (pickerState.active) {
          // Map picker session: stay on the positioned map for the next drop.
          // The stale list table refreshes when the picker is closed.
          pickerState.dirty = true
          pickerState.lastCategory = formData.category
          addPickerMarker(formData.lat, formData.lng, formData.category)
        } else {
          // Refresh the page to show updated data
          window.location.reload()
        }
      } else {
        alert("Error saving POI: " + (response.data || "Unknown error"))
      }
    })
      .fail(function () {
        alert("Network error saving POI")
      })
      .always(function () {
        $saveBtn.prop("disabled", false).text(originalText)
      })
  }

  function deletePoi(poiId) {
    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_delete_poi",
        nonce: clearMap3Admin.managePoisNonce,
        poi_id: poiId,
      },
      function (response) {
        if (response.success) {
          closePoiModal()
          window.location.reload()
        } else {
          alert("Error deleting POI: " + (response.data || "Unknown error"))
        }
      }
    ).fail(function () {
      alert("Network error deleting POI")
    })
  }

  function geocodePoiAddress() {
    const address = $("#poi-address").val().trim()
    const name = $("#poi-name").val().trim()
    const $btn = $("#poi-geocode-btn")

    if (!address) {
      alert("Enter an address first")
      $("#poi-address").focus()
      return
    }

    $btn.prop("disabled", true)
    $btn.find(".dashicons").removeClass("dashicons-location").addClass("dashicons-update spin")

    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_geocode_poi",
        nonce: clearMap3Admin.managePoisNonce,
        address: address,
        name: name,
      },
      function (response) {
        if (response.success) {
          $("#poi-lat").val(response.data.lat)
          $("#poi-lng").val(response.data.lng)
          $("#poi-coordinate-source").val("geocoded")
          $("#poi-geocoded-address").val(response.data.formatted_address || "")
          $("#poi-geocoding-precision").val(response.data.precision || "")
          $btn.find(".dashicons").removeClass("dashicons-update spin").addClass("dashicons-yes-alt")
          setTimeout(function () {
            $btn.find(".dashicons").removeClass("dashicons-yes-alt").addClass("dashicons-location")
          }, 2000)
        } else {
          alert("Geocoding failed: " + (response.data || "Unknown error"))
          $btn.find(".dashicons").removeClass("dashicons-update spin").addClass("dashicons-location")
        }
      }
    )
      .fail(function () {
        alert("Network error during geocoding")
        $btn.find(".dashicons").removeClass("dashicons-update spin").addClass("dashicons-location")
      })
      .always(function () {
        $btn.prop("disabled", false)
      })
  }

  // Titles and fallback dashicons for the generic single-image media fields
  // (POI photo/logo, category icon). Keyed by the field's target id.
  const MEDIA_FIELD_META = {
    "poi-photo": { title: "Select POI Photo", icon: "dashicons-format-image" },
    "poi-logo": { title: "Select POI Logo", icon: "dashicons-store" },
    "poi-icon": { title: "Select Map Icon", icon: "dashicons-location" },
    "category-icon": { title: "Select Category Icon", icon: "dashicons-tag" },
  }

  function openMediaUploader(targetId) {
    const meta = MEDIA_FIELD_META[targetId] || { title: "Select Image" }

    const frame = wp.media({
      title: meta.title,
      button: { text: "Use this image" },
      multiple: false,
      library: { type: "image" },
    })

    frame.on("select", function () {
      const attachment = frame.state().get("selection").first().toJSON()
      const thumbnailUrl =
        attachment.sizes && attachment.sizes.thumbnail
          ? attachment.sizes.thumbnail.url
          : attachment.url

      $("#" + targetId).val(attachment.url)
      $("#" + targetId + "-preview").html('<img src="' + thumbnailUrl + '" alt="" />')
      $(".media-remove-btn[data-target='" + targetId + "']").show()
    })

    frame.open()
  }

  function removeMedia(targetId) {
    const meta = MEDIA_FIELD_META[targetId] || { icon: "dashicons-format-image" }
    $("#" + targetId).val("")
    $("#" + targetId + "-preview").html('<span class="dashicons ' + meta.icon + ' no-media"></span>')
    $(".media-remove-btn[data-target='" + targetId + "']").hide()
  }

  // ========================================
  // CATEGORY MODAL
  // ========================================

  function initCategoryModal() {
    const $modal = $("#category-modal")

    // Open modal for new category
    $("#add-new-category-btn, #add-first-category").on("click", function (e) {
      e.preventDefault()
      openCategoryModal(null)
    })

    // Open modal for editing
    $(document).on("click", ".category-edit-btn", function () {
      const categoryKey = $(this).data("category-key")
      openCategoryModal(categoryKey)
    })

    // Delete category
    $(document).on("click", ".category-delete-btn", function () {
      const categoryKey = $(this).data("category-key")
      if (confirm(clearMap3Admin.strings.confirmCatDelete)) {
        deleteCategory(categoryKey)
      }
    })

    // Close modal handlers
    $modal.on("click", ".modal-close, .modal-backdrop, #category-cancel-btn", function () {
      closeCategoryModal()
    })

    // Save category
    $("#category-save-btn").on("click", function () {
      saveCategory()
    })

    // Icon media upload/remove buttons
    $modal.on("click", ".media-upload-btn", function (e) {
      e.preventDefault()
      const targetId = $(this).data("target")
      openMediaUploader(targetId)
    })

    $modal.on("click", ".media-remove-btn", function (e) {
      e.preventDefault()
      const targetId = $(this).data("target")
      removeMedia(targetId)
    })

    // Initialize color picker when modal opens
    $(document).on("modalOpen", "#category-modal", function () {
      if (!$("#category-color").data("wpColorPicker")) {
        $("#category-color").wpColorPicker()
      }
    })

    // Close on escape key
    $(document).on("keydown", function (e) {
      if (e.key === "Escape" && $modal.is(":visible")) {
        closeCategoryModal()
      }
    })
  }

  function openCategoryModal(categoryKey) {
    const $modal = $("#category-modal")
    const isNew = !categoryKey

    // Reset form
    $("#category-edit-form")[0].reset()

    // Initialize color picker if not already
    if (!$("#category-color").data("wpColorPicker")) {
      $("#category-color").wpColorPicker()
    }

    if (isNew) {
      $("#category-modal-title").text("Add New Category")
      $("#category-key").val("")
      $("#category-is-new").val("true")
      $("#category-name").val("")
      $("#category-color").wpColorPicker("color", "#D4A574")
      removeMedia("category-icon")

      $modal.fadeIn(200)
      $modal.trigger("modalOpen")
      setTimeout(() => $("#category-name").focus(), 100)
    } else {
      $("#category-modal-title").text("Edit Category")
      $("#category-key").val(categoryKey)
      $("#category-is-new").val("false")

      // Get category data from the page
      const $card = $('.category-card[data-category-key="' + categoryKey + '"]')
      const name = $card.find(".category-name").text()
      const color = $card.find(".category-color-swatch").css("background-color")
      const icon = $card.data("icon") || ""

      $("#category-name").val(name)

      // Convert RGB to hex if needed
      const hexColor = rgbToHex(color) || "#D4A574"
      $("#category-color").wpColorPicker("color", hexColor)

      if (icon) {
        $("#category-icon").val(icon)
        $("#category-icon-preview").html('<img src="' + icon + '" alt="" />')
        $(".media-remove-btn[data-target='category-icon']").show()
      } else {
        removeMedia("category-icon")
      }

      $modal.fadeIn(200)
      $modal.trigger("modalOpen")
      setTimeout(() => $("#category-name").focus(), 100)
    }
  }

  function rgbToHex(rgb) {
    if (!rgb || rgb.indexOf("rgb") === -1) return rgb

    const matches = rgb.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/)
    if (!matches) return rgb

    function hex(x) {
      return ("0" + parseInt(x).toString(16)).slice(-2)
    }

    return "#" + hex(matches[1]) + hex(matches[2]) + hex(matches[3])
  }

  function closeCategoryModal() {
    $("#category-modal").fadeOut(200)
  }

  function saveCategory() {
    const $saveBtn = $("#category-save-btn")
    const originalText = $saveBtn.text()

    const name = $("#category-name").val().trim()
    if (!name) {
      alert("Category name is required")
      $("#category-name").focus()
      return
    }

    $saveBtn.prop("disabled", true).text(clearMap3Admin.strings.saving)

    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_save_category",
        nonce: clearMap3Admin.managePoisNonce,
        category_key: $("#category-key").val(),
        is_new: $("#category-is-new").val(),
        name: name,
        color: $("#category-color").wpColorPicker("color"),
        icon: $("#category-icon").val(),
      },
      function (response) {
        if (response.success) {
          closeCategoryModal()
          window.location.reload()
        } else {
          alert("Error saving category: " + (response.data || "Unknown error"))
        }
      }
    )
      .fail(function () {
        alert("Network error saving category")
      })
      .always(function () {
        $saveBtn.prop("disabled", false).text(originalText)
      })
  }

  function deleteCategory(categoryKey) {
    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_delete_category",
        nonce: clearMap3Admin.managePoisNonce,
        category_key: categoryKey,
      },
      function (response) {
        if (response.success) {
          window.location.reload()
        } else {
          alert("Error deleting category: " + (response.data || "Unknown error"))
        }
      }
    ).fail(function () {
      alert("Network error deleting category")
    })
  }

  // ========================================
  // SHAPE MODAL
  // ========================================

  function initShapeModal() {
    const $modal = $("#shape-modal")

    // Open modal for editing
    $(document).on("click", ".shape-edit-btn", function () {
      openShapeModal($(this).data("shape-id"))
    })

    // Delete shape
    $(document).on("click", ".shape-delete-btn", function () {
      const shapeId = $(this).data("shape-id")
      const shapeName = $('.shape-card[data-shape-id="' + shapeId + '"]').data("name") || "this shape"
      if (confirm('Are you sure you want to delete "' + shapeName + '"? This cannot be undone.')) {
        deleteShape(shapeId)
      }
    })

    // Close modal handlers
    $modal.on("click", ".modal-close, .modal-backdrop, #shape-cancel-btn", function () {
      closeShapeModal()
    })

    // Save shape
    $("#shape-save-btn").on("click", function () {
      saveShape()
    })

    // Fill checkbox toggles the opacity field
    $("#shape-fill").on("change", function () {
      $("#shape-fill-opacity-field").toggle($(this).is(":checked"))
    })

    // Close on escape key
    $(document).on("keydown", function (e) {
      if (e.key === "Escape" && $modal.is(":visible")) {
        closeShapeModal()
      }
    })
  }

  function openShapeModal(shapeId) {
    const $modal = $("#shape-modal")
    const $card = $('.shape-card[data-shape-id="' + shapeId + '"]')

    if (!$card.length) return

    $("#shape-edit-form")[0].reset()

    if (!$("#shape-color").data("wpColorPicker")) {
      $("#shape-color").wpColorPicker()
    }

    $("#shape-id").val(shapeId)
    $("#shape-name").val($card.data("name"))
    $("#shape-color").wpColorPicker("color", $card.data("color") || "#E14A13")
    $("#shape-line-width").val($card.data("line-width") || 2.5)

    const fillOn = String($card.data("fill")) === "1"
    $("#shape-fill").prop("checked", fillOn)
    $("#shape-fill-opacity").val(Math.round(parseFloat($card.data("fill-opacity") || 0.12) * 100))
    $("#shape-fill-opacity-field").toggle(fillOn)

    $("#shape-visible").prop("checked", String($card.data("visible")) === "1")

    $modal.fadeIn(200)
    setTimeout(() => $("#shape-name").focus(), 100)
  }

  function closeShapeModal() {
    $("#shape-modal").fadeOut(200)
  }

  function saveShape() {
    const $saveBtn = $("#shape-save-btn")
    const originalText = $saveBtn.text()

    const name = $("#shape-name").val().trim()
    if (!name) {
      alert("Shape name is required")
      $("#shape-name").focus()
      return
    }

    $saveBtn.prop("disabled", true).text(clearMap3Admin.strings.saving)

    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_save_shape",
        nonce: clearMap3Admin.managePoisNonce,
        shape_id: $("#shape-id").val(),
        name: name,
        color: $("#shape-color").wpColorPicker("color"),
        line_width: $("#shape-line-width").val(),
        fill: $("#shape-fill").is(":checked") ? "1" : "",
        fill_opacity: (parseFloat($("#shape-fill-opacity").val()) || 0) / 100,
        visible: $("#shape-visible").is(":checked") ? "1" : "",
      },
      function (response) {
        if (response.success) {
          closeShapeModal()
          window.location.reload()
        } else {
          alert("Error saving shape: " + (response.data || "Unknown error"))
        }
      }
    )
      .fail(function () {
        alert("Network error saving shape")
      })
      .always(function () {
        $saveBtn.prop("disabled", false).text(originalText)
      })
  }

  function deleteShape(shapeId) {
    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_delete_shape",
        nonce: clearMap3Admin.managePoisNonce,
        shape_id: shapeId,
      },
      function (response) {
        if (response.success) {
          window.location.reload()
        } else {
          alert("Error deleting shape: " + (response.data || "Unknown error"))
        }
      }
    ).fail(function () {
      alert("Network error deleting shape")
    })
  }

  // ========================================
  // CATEGORY SORTING
  // ========================================

  function initCategorySorting() {
    if ($.fn.sortable && $("#categories-sortable").length) {
      $("#categories-sortable").sortable({
        handle: ".category-drag-handle",
        placeholder: "category-card-placeholder",
        tolerance: "pointer",
        update: function () {
          const order = []
          $(".category-card").each(function () {
            order.push($(this).data("category-key"))
          })

          $.post(clearMap3Admin.ajaxurl, {
            action: "clear_map3_reorder_categories",
            nonce: clearMap3Admin.managePoisNonce,
            order: order,
          })
        },
      })
    }
  }

  // ========================================
  // POI SORTING (single-category filter only)
  // ========================================

  // POIs live in the clear_map3_pois option (keyed category -> ordered array),
  // not in a post type, so post-order plugins can't sort them. Drag handles are
  // rendered server-side only when the list is filtered to one category with no
  // search/column-sort, so DOM row order maps 1:1 onto the stored array order.
  function initPoiSorting() {
    const $list = $("#pois-filter-form #the-list")
    if (!$.fn.sortable || !$list.length || !$list.find(".poi-drag-handle.is-sortable").length) return

    const category = new URLSearchParams(window.location.search).get("category_filter")
    if (!category) return

    $list.sortable({
      handle: ".poi-drag-handle",
      axis: "y",
      helper: function (e, $row) {
        // Keep cell widths while dragging (a detached <tr> collapses otherwise)
        const $orig = $row.children()
        const $helper = $row.clone()
        $helper.children().each(function (i) {
          $(this).width($orig.eq(i).width())
        })
        return $helper
      },
      update: function () {
        const order = []
        $list.children("tr").each(function () {
          const id = $(this).attr("data-poi-id") || ""
          const idx = parseInt(id.split("|")[1], 10)
          if (!isNaN(idx)) order.push(idx)
        })

        $.post(clearMap3Admin.ajaxurl, {
          action: "clear_map3_reorder_pois",
          nonce: clearMap3Admin.managePoisNonce,
          category: category,
          order: order,
        })
          .done(function (response) {
            if (!response || !response.success) {
              alert("Error saving POI order" + (response && response.data ? ": " + response.data : ""))
              window.location.reload()
              return
            }
            // The stored array was rebuilt in DOM order, so renumber every
            // row's POI id to its new index — edit/delete links and further
            // drags keep targeting the right POI without a reload.
            $list.children("tr").each(function (position) {
              const newId = category + "|" + position
              $(this).attr("data-poi-id", newId)
              $(this).find("[data-poi-id]").attr("data-poi-id", newId)
              $(this).find('input[name="poi_ids[]"]').val(newId)
            })
          })
          .fail(function () {
            alert("Network error saving POI order")
            window.location.reload()
          })
      },
    })
  }

  // ========================================
  // MAP PICKER (Add POIs on Map)
  // ========================================

  // Position the map exactly (pan/zoom/rotate), arm Drop POI, click the map:
  // the Add POI modal opens on top prefilled with the clicked coords plus the
  // camera's heading and zoom (with Override Address on, so saving never
  // geocodes over them). Saving returns to the still-positioned map for the
  // next drop; closing the picker reloads the page if anything was saved.
  const pickerState = {
    map: null,
    active: false,
    armed: false,
    dirty: false,
    satellite: false,
    draw: null, // MapboxDraw instance (boundary drawing/editing); pickerState is exposed as window.cm3Picker for console debugging
    drawShapeMap: {}, // draw feature id -> saved shape id
    pendingFeatureId: null, // freshly drawn polygon awaiting a name
    geomTimers: {}, // debounce timers for vertex-edit saves
  }
  window.cm3Picker = pickerState
  const PICKER_SATELLITE_STYLE = "mapbox://styles/mapbox/satellite-streets-v12"

  function pickerBaseStyle() {
    return clearMap3Admin.mapStyle || "mapbox://styles/mapbox/streets-v12"
  }

  function initMapPicker() {
    const $modal = $("#poi-map-picker-modal")
    if (!$modal.length) return

    $("#add-poi-on-map-btn").on("click", function (e) {
      e.preventDefault()
      openMapPicker()
    })

    $modal.find(".modal-close").on("click", closeMapPicker)

    $("#picker-drop-btn").on("click", function () {
      setPickerArmed(!pickerState.armed)
    })

    // Satellite toggle: swap the whole style. The camera, dropped markers
    // (DOM-based), controls and event bindings all survive setStyle() — but
    // GL Draw's internal layers do NOT, so its features are snapshotted and
    // the control re-added once the new style loads.
    $("#picker-satellite-btn").on("click", function () {
      const map = pickerState.map
      if (!map) return
      pickerState.satellite = !pickerState.satellite

      const draw = pickerState.draw
      let snapshot = null
      if (draw) {
        snapshot = draw.getAll()
        map.removeControl(draw)
      }

      map.setStyle(pickerState.satellite ? PICKER_SATELLITE_STYLE : pickerBaseStyle())

      if (draw) {
        map.once("style.load", function () {
          map.addControl(draw)
          draw.set(snapshot)
        })
      }

      $(this).toggleClass("picker-on", pickerState.satellite).attr("aria-pressed", String(pickerState.satellite))
    })

    // Draw Boundary: polygon drawing mode (click vertices, double-click to
    // finish), then a name bar appears; saving creates a clear_map3_shapes
    // record. Existing shapes load as editable features — click one, drag
    // its vertices, edits save automatically.
    $("#picker-draw-btn").on("click", function () {
      if (!pickerState.draw) {
        alert("The drawing library did not load (network/CDN issue). Reload the page and try again.")
        return
      }
      setPickerArmed(false) // drawing and dropping are mutually exclusive
      cancelPendingShape()
      pickerState.draw.changeMode("draw_polygon")
      if (pickerState.map) pickerState.map.getCanvas().style.cursor = "crosshair"
      $(this).addClass("picker-armed")
      $("#picker-hint").text("Click to outline the boundary — double-click to finish").show()
    })

    $("#picker-shape-save-btn").on("click", savePendingShape)
    $("#picker-shape-name").on("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault()
        savePendingShape()
      }
    })
    $("#picker-shape-cancel-btn").on("click", cancelPendingShape)

    // Expand: modal fills the browser window; contract restores the framed
    // size. The class goes on the modal CONTAINER (already fixed full-viewport)
    // and the content stretches to fill it via CSS.
    $("#picker-expand-btn").on("click", function () {
      const fullscreen = !$modal.hasClass("picker-fullscreen")
      $modal.toggleClass("picker-fullscreen", fullscreen)
      $(this)
        .toggleClass("picker-on", fullscreen)
        .attr("aria-pressed", String(fullscreen))
        .attr("title", fullscreen ? "Exit full window" : "Fill the browser window")
        .find(".dashicons")
        .toggleClass("dashicons-fullscreen-alt", !fullscreen)
        .toggleClass("dashicons-fullscreen-exit-alt", fullscreen)
      if (pickerState.map) pickerState.map.resize()
    })
  }

  function openMapPicker() {
    if (typeof mapboxgl === "undefined" || !clearMap3Admin.mapboxToken) {
      alert("A Mapbox token is required — set it under Clear Map 3 → Settings.")
      return
    }

    pickerState.active = true
    $("#poi-map-picker-modal").fadeIn(150, function () {
      if (!pickerState.map) createPickerMap()
      else pickerState.map.resize()
    })
  }

  function createPickerMap() {
    mapboxgl.accessToken = clearMap3Admin.mapboxToken

    const map = new mapboxgl.Map({
      container: "poi-picker-map",
      style: pickerBaseStyle(),
      center: [-98.5795, 39.8283],
      zoom: 3,
    })
    pickerState.map = map

    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "top-right")

    initPickerDraw(map)

    // Existing POIs for context, and a bounds fit so the map opens on them
    const bounds = new mapboxgl.LngLatBounds()
    ;(clearMap3Admin.pickerPois || []).forEach(function (poi) {
      const lat = parseFloat(poi.lat)
      const lng = parseFloat(poi.lng)
      if (isNaN(lat) || isNaN(lng)) return
      new mapboxgl.Marker({ color: poi.color || "#888888", scale: 0.7 })
        .setLngLat([lng, lat])
        .setPopup(new mapboxgl.Popup({ closeButton: false, offset: 24 }).setText(poi.name || ""))
        .addTo(map)
      bounds.extend([lng, lat])
    })
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 80, maxZoom: 17, duration: 0 })

    // Live readout of exactly what a drop will record
    const updateReadout = function () {
      $("#picker-readout").text(
        "Zoom " + map.getZoom().toFixed(2) + " · Heading " + (Math.round((map.getBearing() + 360) % 360) % 360) + "°"
      )
    }
    map.on("move", updateReadout)
    updateReadout()

    map.on("click", function (e) {
      if (!pickerState.armed) return
      setPickerArmed(false)

      const heading = Math.round((map.getBearing() + 360) % 360) % 360
      openPoiModalFromPicker(e.lngLat.lat, e.lngLat.lng, heading, map.getZoom())
    })
  }

  function setPickerArmed(armed) {
    pickerState.armed = armed
    $("#picker-drop-btn").toggleClass("picker-armed", armed)
    $("#picker-drop-label").text(armed ? "Click the map…" : "Drop POI")
    if (armed) {
      // Dropping and drawing are mutually exclusive
      if (pickerState.draw) pickerState.draw.changeMode("simple_select")
      $("#picker-draw-btn").removeClass("picker-armed")
      $("#picker-hint").text("Click the map where the POI should go").show()
    } else {
      $("#picker-hint").hide()
    }
    if (pickerState.map) pickerState.map.getCanvas().style.cursor = armed ? "crosshair" : ""
  }

  // ---- Boundary drawing / editing (Mapbox GL Draw) ----

  function initPickerDraw(map) {
    if (typeof MapboxDraw === "undefined") return

    const draw = new MapboxDraw({ displayControlsDefault: false })
    pickerState.draw = draw
    map.addControl(draw)

    // Existing shapes load as editable features (click to select, drag vertices)
    ;(clearMap3Admin.pickerShapes || []).forEach(function (s) {
      if (!s.geometry) return
      try {
        const ids = draw.add({ type: "Feature", properties: { name: s.name }, geometry: s.geometry })
        ids.forEach(function (fid) {
          pickerState.drawShapeMap[fid] = s.id
        })
      } catch (e) {
        // A malformed stored geometry must not break the whole picker
      }
    })

    // Freshly drawn polygon: ask for a name before saving
    map.on("draw.create", function (e) {
      pickerState.pendingFeatureId = e.features[0].id
      map.getCanvas().style.cursor = ""
      $("#picker-draw-btn").removeClass("picker-armed")
      $("#picker-hint").hide()
      $("#picker-shape-namebar").show()
      $("#picker-shape-name").val("").focus()
    })

    // Vertex edits on saved shapes: debounce, then persist geometry
    map.on("draw.update", function (e) {
      e.features.forEach(function (f) {
        const shapeId = pickerState.drawShapeMap[f.id]
        if (!shapeId) return // the pending unnamed polygon saves via the name bar
        clearTimeout(pickerState.geomTimers[f.id])
        pickerState.geomTimers[f.id] = setTimeout(function () {
          saveDrawnShape(shapeId, null, f.geometry)
        }, 800)
      })
    })
  }

  function savePendingShape() {
    const fid = pickerState.pendingFeatureId
    if (!fid || !pickerState.draw) return

    const name = $("#picker-shape-name").val().trim()
    if (!name) {
      alert("Please name the boundary")
      $("#picker-shape-name").focus()
      return
    }

    const feature = pickerState.draw.get(fid)
    if (!feature) return

    saveDrawnShape("", name, feature.geometry, function (data) {
      pickerState.drawShapeMap[fid] = data.shape_id
      pickerState.pendingFeatureId = null
      $("#picker-shape-namebar").hide()
    })
  }

  function cancelPendingShape() {
    if (pickerState.pendingFeatureId && pickerState.draw) {
      pickerState.draw.delete(pickerState.pendingFeatureId)
    }
    if (pickerState.draw && pickerState.draw.getMode() === "draw_polygon") {
      pickerState.draw.changeMode("simple_select") // abandon a half-drawn polygon
    }
    pickerState.pendingFeatureId = null
    if (pickerState.map && !pickerState.armed) pickerState.map.getCanvas().style.cursor = ""
    $("#picker-draw-btn").removeClass("picker-armed")
    $("#picker-shape-namebar").hide()
  }

  function saveDrawnShape(shapeId, name, geometry, onSuccess) {
    $.post(clearMap3Admin.ajaxurl, {
      action: "clear_map3_save_drawn_shape",
      nonce: clearMap3Admin.managePoisNonce,
      shape_id: shapeId,
      name: name || "",
      geometry: JSON.stringify(geometry),
    })
      .done(function (response) {
        if (!response || !response.success) {
          alert("Error saving boundary" + (response && response.data ? ": " + response.data : ""))
          return
        }
        pickerState.dirty = true // Shapes tab is stale; reload on picker close
        if (onSuccess) onSuccess(response.data)
      })
      .fail(function () {
        alert("Network error saving boundary")
      })
  }

  function openPoiModalFromPicker(lat, lng, heading, zoom) {
    openPoiModal(null)

    // Prefill the drop's location + camera. Override Address keeps the
    // coordinates authoritative (no geocoding on save).
    $("#poi-lat").val(lat.toFixed(6))
    $("#poi-lng").val(lng.toFixed(6))
    $("#poi-heading").val(heading)
    $("#poi-zoom").val(zoom.toFixed(2))
    if (pickerState.lastCategory) $("#poi-category").val(pickerState.lastCategory)
    $("#poi-coordinate-source").val("manual")
    $("#poi-address-override").prop("checked", true)
    applyAddressOverride(true)
    setLocationSectionExpanded(true)
  }

  function addPickerMarker(lat, lng, categoryKey) {
    if (!pickerState.map) return
    const latNum = parseFloat(lat)
    const lngNum = parseFloat(lng)
    if (isNaN(latNum) || isNaN(lngNum)) return

    const category = clearMap3Admin.categories && clearMap3Admin.categories[categoryKey]
    new mapboxgl.Marker({ color: (category && category.color) || "#2271b1", scale: 0.7 })
      .setLngLat([lngNum, latNum])
      .addTo(pickerState.map)
  }

  function closeMapPicker() {
    setPickerArmed(false)
    cancelPendingShape()
    pickerState.active = false
    $("#poi-map-picker-modal").fadeOut(150)
    if (pickerState.dirty) window.location.reload()
  }

  // ========================================
  // BULK ACTIONS
  // ========================================

  function initBulkActions() {
    // Handle bulk action form submission
    $("#pois-filter-form").on("submit", function (e) {
      const action = $("#bulk-action-selector-top").val()
      if (action === "-1") return true // Normal form submit for filters

      e.preventDefault()

      const selectedPois = []
      $('input[name="poi_ids[]"]:checked').each(function () {
        selectedPois.push($(this).val())
      })

      if (selectedPois.length === 0) {
        alert(clearMap3Admin.strings.noSelection)
        return
      }

      if (action === "delete") {
        if (!confirm(clearMap3Admin.strings.confirmBulkDelete)) {
          return
        }
      }

      executeBulkAction(action, selectedPois)
    })

    // Also handle the Apply button click
    $(document).on("click", "#doaction, #doaction2", function (e) {
      const actionSelector =
        $(this).attr("id") === "doaction"
          ? "#bulk-action-selector-top"
          : "#bulk-action-selector-bottom"
      const action = $(actionSelector).val()

      if (action === "-1") return

      e.preventDefault()

      const selectedPois = []
      $('input[name="poi_ids[]"]:checked').each(function () {
        selectedPois.push($(this).val())
      })

      if (selectedPois.length === 0) {
        alert(clearMap3Admin.strings.noSelection)
        return
      }

      if (action === "delete") {
        if (!confirm(clearMap3Admin.strings.confirmBulkDelete)) {
          return
        }
      }

      executeBulkAction(action, selectedPois)
    })
  }

  function executeBulkAction(action, poiIds) {
    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_bulk_action",
        nonce: clearMap3Admin.managePoisNonce,
        bulk_action: action,
        poi_ids: poiIds,
      },
      function (response) {
        if (response.success) {
          window.location.reload()
        } else {
          alert("Error: " + (response.data || "Unknown error"))
        }
      }
    ).fail(function () {
      alert("Network error")
    })
  }

  // ========================================
  // EXPORT MODAL
  // ========================================

  function initExportModal() {
    const $modal = $("#export-modal")

    // Open export modal
    $(document).on("click", "#export-pois-btn", function () {
      openExportModal()
    })

    // Close modal handlers
    $modal.on("click", ".modal-close, .modal-backdrop, #export-cancel-btn", function () {
      closeExportModal()
    })

    // Confirm export
    $("#export-confirm-btn").on("click", function () {
      executeExport()
    })

    // Close on escape key
    $(document).on("keydown", function (e) {
      if (e.key === "Escape" && $modal.is(":visible")) {
        closeExportModal()
      }
    })
  }

  function openExportModal() {
    const selectedCount = $('input[name="poi_ids[]"]:checked').length

    if (selectedCount > 0) {
      $("#export-selection-count").text(selectedCount + " selected POI(s) will be exported.")
    } else {
      $("#export-selection-count").text("All POIs will be exported.")
    }

    $("#export-modal").fadeIn(200)
  }

  function closeExportModal() {
    $("#export-modal").fadeOut(200)
  }

  function executeExport() {
    const format = $('input[name="export_format"]:checked').val()
    const selectedPois = []

    $('input[name="poi_ids[]"]:checked').each(function () {
      selectedPois.push($(this).val())
    })

    const $btn = $("#export-confirm-btn")
    const originalHtml = $btn.html()
    $btn.prop("disabled", true).html('<span class="dashicons dashicons-update spin"></span> Exporting...')

    $.post(
      clearMap3Admin.ajaxurl,
      {
        action: "clear_map3_export_pois",
        nonce: clearMap3Admin.managePoisNonce,
        format: format,
        poi_ids: selectedPois,
      },
      function (response) {
        if (response.success) {
          downloadFile(response.data.data, response.data.filename, response.data.format)
          closeExportModal()
        } else {
          alert("Export error: " + (response.data || "Unknown error"))
        }
      }
    )
      .fail(function () {
        alert("Network error during export")
      })
      .always(function () {
        $btn.prop("disabled", false).html(originalHtml)
      })
  }

  function downloadFile(data, filename, format) {
    let blob
    if (format === "json") {
      blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    } else {
      blob = new Blob([data], { type: "text/csv" })
    }

    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  // Handle conditional field visibility based on data attributes
  function updateConditionalFields() {
    $(".conditional-field[data-show-when]").each(function () {
      const $field = $(this)
      const watchInput = $field.data("show-when")
      const showValue = $field.data("show-value")
      const $input = $('input[name="' + watchInput + '"]:checked')

      if ($input.length && $input.val() === showValue) {
        $field.removeClass("hidden").slideDown(200)
      } else {
        $field.addClass("hidden").slideUp(200)
      }
    })
  }

  // Initialize on page load
  updateConditionalFields()

  // Listen for changes on any input that has conditional fields watching it
  $('input[type="radio"], input[type="checkbox"]').on("change", function () {
    updateConditionalFields()
  })

  // Handle transparent checkbox - disable color picker when transparent is checked
  $('input[name="clear_map3_filters_bg_transparent"]').on("change", function () {
    const $colorPicker = $('input[name="clear_map3_filters_bg_color"]')
    const $colorPickerContainer = $colorPicker.closest(".wp-picker-container")

    if ($(this).is(":checked")) {
      $colorPickerContainer.addClass("disabled").css("opacity", "0.5")
      $colorPicker.prop("disabled", true)
    } else {
      $colorPickerContainer.removeClass("disabled").css("opacity", "1")
      $colorPicker.prop("disabled", false)
    }
  })

  // Initialize transparent state on page load
  if ($('input[name="clear_map3_filters_bg_transparent"]').is(":checked")) {
    const $colorPicker = $('input[name="clear_map3_filters_bg_color"]')
    const $colorPickerContainer = $colorPicker.closest(".wp-picker-container")
    $colorPickerContainer.addClass("disabled").css("opacity", "0.5")
    $colorPicker.prop("disabled", true)
  }

  // Initialize color pickers for filter panel settings
  $(".color-picker-field").wpColorPicker()
})
