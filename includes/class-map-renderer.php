<?php
/**
 * Map Renderer
 *
 * Renders the map HTML and passes data to JavaScript.
 *
 * @package Clear_Map
 * @since   1.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class Clear_Map3_Renderer
 *
 * Handles map HTML output and JavaScript data localization.
 *
 * @since 1.0.0
 */
class Clear_Map3_Renderer {

	/**
	 * Get setting value with shortcode override.
	 *
	 * Returns shortcode attribute if set, otherwise falls back to global option.
	 *
	 * @since 1.6.0
	 *
	 * @param array  $atts         Shortcode attributes.
	 * @param string $attr_name    Shortcode attribute name.
	 * @param string $option_name  WordPress option name.
	 * @param mixed  $default      Default value if neither is set.
	 * @return mixed The setting value.
	 */
	private function get_setting( $atts, $attr_name, $option_name, $default = '' ) {
		// If shortcode attribute is set and not empty, use it.
		if ( isset( $atts[ $attr_name ] ) && '' !== $atts[ $attr_name ] ) {
			return $atts[ $attr_name ];
		}
		// If no global option name provided (WPBakery-only settings), use default.
		if ( empty( $option_name ) ) {
			return $default;
		}
		// Otherwise fall back to global option.
		return get_option( $option_name, $default );
	}

	/**
	 * Parse responsive value from pipe-separated string.
	 *
	 * WPBakery responsive fields store values as "desktop|tablet|mobile".
	 * This method parses that into an array with inheritance fallback.
	 *
	 * @since 1.7.0
	 *
	 * @param string $value   The pipe-separated responsive value.
	 * @param mixed  $default Default value if parsing fails.
	 * @return array Array with 'desktop', 'tablet', 'mobile' keys.
	 */
	private function parse_responsive_value( $value, $default = '' ) {
		// If empty or not a string with pipes, return default for all.
		if ( empty( $value ) || ! is_string( $value ) || strpos( $value, '|' ) === false ) {
			return array(
				'desktop' => $value ? $value : $default,
				'tablet'  => '',
				'mobile'  => '',
			);
		}

		$parts   = explode( '|', $value );
		$desktop = isset( $parts[0] ) ? $parts[0] : $default;
		$tablet  = isset( $parts[1] ) ? $parts[1] : '';
		$mobile  = isset( $parts[2] ) ? $parts[2] : '';

		return array(
			'desktop' => $desktop,
			'tablet'  => $tablet,
			'mobile'  => $mobile,
		);
	}

	/**
	 * Build a GeoJSON FeatureCollection of visible boundary shapes.
	 *
	 * Fill opacity is pre-resolved per shape (0 when fill is off) so the JS
	 * layer can use simple data-driven paint expressions.
	 *
	 * @since 2.7.0
	 *
	 * @return array GeoJSON FeatureCollection.
	 */
	/**
	 * Rewrite same-site media URLs to the scheme the page is being served
	 * over. Media URLs are stored with the scheme active at upload time, so a
	 * site browsed over https can hold http URLs (and vice versa) — the
	 * mismatch triggers mixed-content warnings, and makes the canvas-based
	 * marker-icon loader treat them as cross-origin (blocked, no CORS
	 * headers). External URLs are left untouched.
	 */
	private function normalize_media_scheme( $data ) {
		if ( ! is_array( $data ) ) {
			return $data;
		}
		$home_host = wp_parse_url( home_url(), PHP_URL_HOST );
		array_walk_recursive(
			$data,
			function ( &$value ) use ( $home_host ) {
				if ( is_string( $value ) && preg_match( '#^https?://#i', $value ) && wp_parse_url( $value, PHP_URL_HOST ) === $home_host ) {
					$value = set_url_scheme( $value );
				}
			}
		);
		return $data;
	}

	private function get_shapes_geojson() {
		$shapes   = get_option( 'clear_map3_shapes', array() );
		$features = array();

		foreach ( $shapes as $id => $shape ) {
			if ( empty( $shape['visible'] ) ) {
				continue;
			}
			if ( empty( $shape['geometry']['type'] ) || empty( $shape['geometry']['coordinates'] ) ) {
				continue;
			}

			$fill_on = ! empty( $shape['fill'] );

			$features[] = array(
				'type'       => 'Feature',
				'properties' => array(
					'id'          => $id,
					'name'        => isset( $shape['name'] ) ? $shape['name'] : '',
					'color'       => ! empty( $shape['color'] ) ? $shape['color'] : '#E14A13',
					'lineWidth'   => isset( $shape['line_width'] ) ? floatval( $shape['line_width'] ) : 2.5,
					'fillOpacity' => $fill_on && isset( $shape['fill_opacity'] ) ? floatval( $shape['fill_opacity'] ) : ( $fill_on ? 0.12 : 0 ),
				),
				'geometry'   => array(
					'type'        => $shape['geometry']['type'],
					'coordinates' => $shape['geometry']['coordinates'],
				),
			);
		}

		return array(
			'type'     => 'FeatureCollection',
			'features' => $features,
		);
	}

	/**
	 * Render the map.
	 *
	 * @since 1.0.0
	 *
	 * @param array $atts Shortcode attributes.
	 * @return string Rendered map HTML.
	 */
	public function render( $atts ) {
		$map_id      = 'clear-map-3-' . uniqid();
		$js_var_name = str_replace( '-', '_', $map_id ); // Sanitize for JavaScript.

		// Get all data.
		$categories = $this->normalize_media_scheme( get_option( 'clear_map3_categories', array() ) );
		$pois       = $this->normalize_media_scheme( get_option( 'clear_map3_pois', array() ) );

		// Get settings with shortcode overrides.
		$height_raw          = $this->get_setting( $atts, 'height', '', '60vh' );
		$height              = $this->parse_responsive_value( $height_raw, '60vh' );

		// Handle "Center On" POI option.
		$center_on   = $this->get_setting( $atts, 'center_on', '', '' );
		$home_poi_id = null;
		if ( ! empty( $center_on ) && strpos( $center_on, '|' ) !== false ) {
			// Format: category_key|index.
			$center_parts = explode( '|', $center_on );
			if ( count( $center_parts ) === 2 ) {
				$cat_key   = $center_parts[0];
				$poi_index = intval( $center_parts[1] );

				if ( isset( $pois[ $cat_key ][ $poi_index ] ) ) {
					$center_poi = $pois[ $cat_key ][ $poi_index ];
					$center_lat = ! empty( $center_poi['lat'] ) ? $center_poi['lat'] : 40.7451;
					$center_lng = ! empty( $center_poi['lng'] ) ? $center_poi['lng'] : -74.0011;
					$home_poi_id = $cat_key . '-' . $poi_index;
				} else {
					// POI not found, fall back to manual coordinates.
					$center_lat = $this->get_setting( $atts, 'center_lat', '', 40.7451 );
					$center_lng = $this->get_setting( $atts, 'center_lng', '', -74.0011 );
				}
			} else {
				$center_lat = $this->get_setting( $atts, 'center_lat', '', 40.7451 );
				$center_lng = $this->get_setting( $atts, 'center_lng', '', -74.0011 );
			}
		} else {
			// Use manual coordinates.
			$center_lat = $this->get_setting( $atts, 'center_lat', '', 40.7451 );
			$center_lng = $this->get_setting( $atts, 'center_lng', '', -74.0011 );
		}

		$open_poi            = $this->get_setting( $atts, 'open_poi', '', '' );
		$coord_helper        = 'yes' === $this->get_setting( $atts, 'coord_helper', '', 'no' );
		$zoom                = $this->get_setting( $atts, 'zoom', '', 14 );
		// Display settings (WPBakery only, no global fallback).
		$cluster_distance    = $this->get_setting( $atts, 'cluster_distance', '', 50 );
		$cluster_min_points  = $this->get_setting( $atts, 'cluster_min_points', '', 3 );
		$zoom_threshold      = $this->get_setting( $atts, 'zoom_threshold', '', 15 );
		$show_subway_lines   = $this->get_setting( $atts, 'show_subway_lines', '', 0 );
		$show_boundaries     = $this->get_setting( $atts, 'show_boundaries', '', 1 );
		$show_uncategorized  = $this->get_setting( $atts, 'show_uncategorized', '', 'yes' );
		$enable_3d           = $this->get_setting( $atts, 'enable_3d', '', 'yes' );
		$pitch_angle         = $this->get_setting( $atts, 'pitch_angle', '', 50 );
		$buildings_3d_geojson = esc_url_raw( $this->get_setting( $atts, 'buildings_3d_geojson', '', '' ) );
		$satellite_default   = $this->get_setting( $atts, 'satellite_default', '', 'no' );
		$show_map_options    = $this->get_setting( $atts, 'show_map_options', '', 'yes' );
		$map_options_open_default = $this->get_setting( $atts, 'map_options_open_default', '', 'yes' );
		$poi_marker_raw      = $this->get_setting( $atts, 'poi_marker', '', 'circle' );

		// Filter panel appearance settings (responsive values from WPBakery).
		$filters_bg_color  = $this->get_setting( $atts, 'filters_bg_color', '', '#FBF8F1' );
		$show_filters_raw  = $this->get_setting( $atts, 'show_filters', '', 1 );
		$frosted_glass_raw = $this->get_setting( $atts, 'frosted_glass', '', 'none' );
		$filter_columns_raw = $this->get_setting( $atts, 'filter_columns', '', 2 );

		// Parse responsive values.
		$show_filters  = $this->parse_responsive_value( $show_filters_raw, '1' );
		$frosted_glass = $this->parse_responsive_value( $frosted_glass_raw, 'none' );

		// Mobile settings (WPBakery only, no global fallback).
		$mobile_filters = $this->get_setting( $atts, 'mobile_filters', '', 'drawer' );

		// Filter panel position (WPBakery only, no global fallback).
		$filter_panel_position_raw = $this->get_setting( $atts, 'filter_panel_position', '', 'overlay' );

		// Pinned Home POI row in the filter panel (WPBakery only).
		$show_home_in_filters = 'yes' === $this->get_setting( $atts, 'show_home_in_filters', '', 'no' );

		// Start with every category accordion expanded (WPBakery only).
		$expand_categories_default = 'yes' === $this->get_setting( $atts, 'expand_categories_default', '', 'no' );

		// POI row hover behavior: card (pan + photo popover), pan (no popover), none.
		$poi_hover_card_raw = $this->get_setting( $atts, 'poi_hover_card', '', 'card' );
		$poi_hover_card     = in_array( $poi_hover_card_raw, array( 'card', 'pan', 'none' ), true ) ? $poi_hover_card_raw : 'card';

		// POI row thumb: photo-in-circle (default) or the POI's map marker icon.
		$poi_row_icon_raw = $this->get_setting( $atts, 'poi_row_icon', '', 'photo' );
		$poi_row_icon     = in_array( $poi_row_icon_raw, array( 'photo', 'marker' ), true ) ? $poi_row_icon_raw : 'photo';

		// Filter panel title / sizing (WPBakery only).
		$filter_title         = $this->get_setting( $atts, 'filter_title', '', '' );
		$filter_title_tag_raw = $this->get_setting( $atts, 'filter_title_tag', '', 'h2' );
		$filter_panel_width_raw  = $this->get_setting( $atts, 'filter_panel_width', '', '' );
		$filter_button_width_raw = $this->get_setting( $atts, 'filter_button_width', '', 'fit' );

		$allowed_title_tags = array( 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div' );
		$filter_title_tag   = in_array( $filter_title_tag_raw, $allowed_title_tags, true ) ? $filter_title_tag_raw : 'h2';
		if ( '' === trim( $filter_title ) ) {
			$filter_title = __( 'The Area', 'clear-map-3' );
		}
		// Any single CSS length (px/%/vw/vh/em/rem); anything else is discarded.
		$filter_panel_width  = preg_match( '/^\d+(\.\d+)?(px|%|vw|vh|em|rem)$/', trim( $filter_panel_width_raw ) ) ? trim( $filter_panel_width_raw ) : '';
		$filter_button_width = 'full' === $filter_button_width_raw ? 'full' : 'fit';

		// POI panel settings (WPBakery only, no global fallback).
		$poi_panel_mode        = $this->get_setting( $atts, 'poi_panel_mode', '', 'overlay' );
		$poi_zoom_raw          = $this->get_setting( $atts, 'poi_zoom', '', 15 );
		$show_home_button_raw  = $this->get_setting( $atts, 'show_home_button', '', 'no' );
		$home_button_position_raw = $this->get_setting( $atts, 'home_button_position', '', 'top-right' );

		// Coerce/whitelist the new Map Home + marker + panel settings.
		$poi_zoom       = max( 0, min( 20, intval( $poi_zoom_raw ) ) );
		$filter_columns = max( 1, min( 4, intval( $filter_columns_raw ) ) );
		$filter_columns_mobile = min( $filter_columns, 2 );
		$allowed_markers = array( 'circle', 'pin', 'building', 'house', 'star', 'flag', 'golfball' );
		$poi_marker     = in_array( $poi_marker_raw, $allowed_markers, true ) ? $poi_marker_raw : 'circle';
		$show_home_button = 'yes' === $show_home_button_raw;
		$allowed_positions = array( 'top-right', 'top-left', 'bottom-right', 'bottom-left' );
		$home_button_position = in_array( $home_button_position_raw, $allowed_positions, true ) ? $home_button_position_raw : 'top-right';
		$allowed_filter_positions = array( 'overlay', 'above' );
		$filter_panel_position = in_array( $filter_panel_position_raw, $allowed_filter_positions, true ) ? $filter_panel_position_raw : 'overlay';
		$is_above = 'above' === $filter_panel_position;

		// Convert string values to proper types for boolean comparisons (desktop values for backward compat).
		$show_subway_lines    = 1 === (int) $show_subway_lines;
		$show_boundaries      = 1 === (int) $show_boundaries;
		$show_uncategorized   = 'yes' === $show_uncategorized;
		$enable_3d            = 'yes' === $enable_3d;
		$pitch_angle          = max( 0, min( 85, floatval( $pitch_angle ) ) );
		$satellite_default    = 'yes' === $satellite_default;
		$show_map_options     = 'yes' === $show_map_options;
		$map_options_open_default = 'yes' === $map_options_open_default;
		$show_filters_desktop = 1 === (int) $show_filters['desktop'];
		// Render filter panel if ANY breakpoint shows it (JS will handle show/hide dynamically).
		$show_filters_any_breakpoint = $show_filters_desktop
			|| 1 === (int) $show_filters['tablet']
			|| 1 === (int) $show_filters['mobile'];

		// Prepare data for JS.
		$map_data = array(
			'mapboxToken'         => get_option( 'clear_map3_mapbox_token' ),
			'mapStyle'            => get_option( 'clear_map3_mapbox_style', '' ),
			'stadiaKey'           => get_option( 'clear_map3_stadia_key', '' ),
			'centerLat'           => floatval( $center_lat ),
			'centerLng'           => floatval( $center_lng ),
			'zoom'                => ( 'fit' === $zoom ) ? 'fit' : intval( $zoom ),
			'openPoi'             => $open_poi,
			'coordHelper'         => $coord_helper,
			'homePoiId'           => $home_poi_id,
			'categories'          => $categories,
			'pois'                => $pois,
			'clusterDistance'     => intval( $cluster_distance ),
			'clusterMinPoints'    => intval( $cluster_min_points ),
			'zoomThreshold'       => intval( $zoom_threshold ),
			'showSubwayLines'     => $show_subway_lines,
			'subwayDataUrl'       => CLEAR_MAP3_PLUGIN_URL . 'assets/data/nyc-subway-lines.geojson',
			'showBoundaries'      => $show_boundaries,
			'showUncategorized'   => $show_uncategorized,
			'shapes'              => $show_boundaries ? $this->get_shapes_geojson() : null,
			// 3D / satellite / map options settings for JS.
			'enable3d'            => $enable_3d,
			'pitchAngle'          => $pitch_angle,
			'buildings3dGeojson'  => $buildings_3d_geojson,
			'satelliteDefault'    => $satellite_default,
			'showMapOptions'      => $show_map_options,
			'mapOptionsOpenDefault' => $map_options_open_default,
			'poiMarker'           => $poi_marker,
			// Filter panel settings for JS (responsive).
			'hoverCardMode'       => $poi_hover_card,
			'poiRowIcon'          => $poi_row_icon,
			'showFilters'         => $show_filters,
			'filterColumns'       => $filter_columns,
			'filterPosition'      => $filter_panel_position,
			// Mobile settings for JS.
			'mobileFilters'       => $mobile_filters,
			// POI detail panel settings for JS.
			'poiPanelMode'        => $poi_panel_mode,
			'poiZoom'             => $poi_zoom,
			// Home button settings for JS.
			'showHomeButton'      => $show_home_button,
			'homeButtonPosition'  => $home_button_position,
			// Map height (responsive).
			'mapHeight'           => $height,
			// Frosted glass (responsive).
			'frostedGlass'        => $frosted_glass,
			// Map theme (global settings only — no shortcode/WPBakery override).
			'theme'               => array(
				'preset'     => get_option( 'clear_map3_theme_preset', 'none' ),
				'labelColor' => get_option( 'clear_map3_theme_label_color', '' ),
				'haloColor'  => get_option( 'clear_map3_theme_halo_color', '' ),
				'haloWidth'  => get_option( 'clear_map3_theme_halo_width', '' ),
				'waterColor' => get_option( 'clear_map3_theme_water_color', '' ),
				'landColor'  => get_option( 'clear_map3_theme_land_color', '' ),
				'roadColor'  => get_option( 'clear_map3_theme_road_color', '' ),
				'poiLabels'  => get_option( 'clear_map3_theme_poi_labels', 'show' ),
			),
		);

		// Enqueue assets.
		wp_enqueue_script(
			'clear-map-3-frontend',
			CLEAR_MAP3_PLUGIN_URL . 'assets/js/map.js',
			array( 'jquery', 'mapbox-gl' ),
			CLEAR_MAP3_VERSION,
			true
		);

		wp_localize_script( 'clear-map-3-frontend', 'clearMap3Data_' . $js_var_name, $map_data );

		wp_enqueue_style(
			'clear-map-3-frontend',
			CLEAR_MAP3_PLUGIN_URL . 'assets/css/map.css',
			array( 'mapbox-gl' ),
			CLEAR_MAP3_VERSION
		);

		// Build wrapper classes.
		$wrapper_classes = array( 'clear-map-3-container' );

		// Above-map bar mode: turns the container into a flex column so the
		// filter panel sits in normal flow above the map stage.
		if ( $is_above ) {
			$wrapper_classes[] = 'cm3-pos-above';
		}

		// Add WPBakery custom class.
		if ( ! empty( $atts['el_class'] ) ) {
			$wrapper_classes[] = sanitize_html_class( $atts['el_class'] );
		}

		// Add WPBakery CSS editor class.
		if ( ! empty( $atts['css'] ) && function_exists( 'vc_shortcode_custom_css_class' ) ) {
			$wrapper_classes[] = vc_shortcode_custom_css_class( $atts['css'], ' ' );
		}

		$wrapper_class = implode( ' ', array_filter( $wrapper_classes ) );

		// Build wrapper ID.
		$wrapper_id = '';
		if ( ! empty( $atts['el_id'] ) ) {
			$wrapper_id = ' id="' . esc_attr( $atts['el_id'] ) . '"';
		}

		// Build filter panel classes (use desktop values for initial render).
		$filter_classes = array( 'cm3-filter-panel' );

		// Add frosted glass classes based on setting.
		$frosted_desktop = $frosted_glass['desktop'];
		if ( 'panel' === $frosted_desktop || 'both' === $frosted_desktop ) {
			$filter_classes[] = 'cm3-panel-frosted';
		}
		if ( 'buttons' === $frosted_desktop || 'both' === $frosted_desktop ) {
			$filter_classes[] = 'cm3-chips-frosted';
		}
		if ( $is_above ) {
			// Above mode always starts collapsed (no FOUC) and ignores Panel Width
			// (the bar is always full width).
			$filter_classes[] = 'collapsed';
		} elseif ( $filter_panel_width ) {
			$filter_classes[] = 'cm3-panel-custom-width';
		}

		$filter_class = implode( ' ', $filter_classes );

		// Build filter panel inline styles (desktop values for initial render).
		$filter_inline_style = '';

		// Background color.
		if ( $filters_bg_color ) {
			$filter_inline_style .= 'background-color: ' . esc_attr( $filters_bg_color ) . ';';
		}

		// Custom panel width (desktop/tablet only; the mobile bottom sheet ignores it;
		// the above-map bar ignores it too, since it's always full width).
		if ( $filter_panel_width && ! $is_above ) {
			$filter_inline_style .= '--cm3-panel-width: ' . esc_attr( $filter_panel_width ) . ';';
		}

		// Container gets a data attribute (not a class) for the POI panel mode so CSS/JS
		// can branch on it without needing another class-name toggle in JS.
		$container_data_attrs  = ' data-panel-mode="' . esc_attr( $poi_panel_mode ) . '"';
		$container_data_attrs .= ' data-mobile-filters="' . esc_attr( $mobile_filters ) . '"';
		$container_data_attrs .= ' data-filter-position="' . esc_attr( $filter_panel_position ) . '"';

		// Capture the filter panel markup separately so it can be positioned either
		// inside .cm3-map-region (overlay mode) or as the container's first child
		// (above mode) without duplicating the template. All locals above stay in scope.
		$panel_html = '';
		if ( $show_filters_any_breakpoint ) {
			ob_start();
			?>
			<div class="<?php echo esc_attr( $filter_class ); ?>" id="<?php echo esc_attr( $map_id ); ?>-filters" style="<?php echo esc_attr( $filter_inline_style ); ?>">
				<div class="cm3-filter-header">
					<<?php echo $filter_title_tag; // phpcs:ignore WordPress.Security.EscapeOutput -- whitelisted above. ?> class="cm3-filter-title"><?php echo esc_html( $filter_title ); ?></<?php echo $filter_title_tag; // phpcs:ignore WordPress.Security.EscapeOutput ?>>
					<button class="cm3-filter-toggle" type="button" aria-expanded="<?php echo $is_above ? 'false' : 'true'; ?>">
						<span class="screen-reader-text"><?php esc_html_e( 'Toggle Filters', 'clear-map-3' ); ?></span>
						<svg width="20" height="20" viewBox="0 0 20 20">
							<path d="M15 7L10 12L5 7" stroke="currentColor" stroke-width="2" fill="none" />
						</svg>
					</button>
				</div>

				<div class="cm3-filter-body">
					<div class="cm3-drag-handle"></div>

					<?php if ( $show_subway_lines ) : ?>
						<div class="subway-toggle-section">
							<div class="subway-toggle-header">
								<label class="subway-toggle-label">
									<input type="checkbox" class="subway-toggle-checkbox" checked />
									<span class="subway-toggle-switch"></span>
									<span class="subway-toggle-text"><?php esc_html_e( 'Show Subway Lines', 'clear-map-3' ); ?></span>
								</label>
							</div>
						</div>
					<?php endif; ?>

					<?php
					// Pinned Home POI row: lists the "Center On" POI as an always-visible
					// row above the category chips. The Home POI stays out of the
					// per-category accordion lists either way, so it never duplicates.
					if ( $show_home_in_filters && $home_poi_id ) :
						list( $home_cat_key, $home_poi_index ) = explode( '|', $center_on );
						$home_poi_index = intval( $home_poi_index );
						$home_poi       = isset( $pois[ $home_cat_key ][ $home_poi_index ] ) ? $pois[ $home_cat_key ][ $home_poi_index ] : null;
						if ( $home_poi ) :
							$home_color       = isset( $categories[ $home_cat_key ]['color'] ) ? $categories[ $home_cat_key ]['color'] : '#888888';
							$home_thumb       = ! empty( $home_poi['photo'] ) ? $home_poi['photo'] : ( ! empty( $home_poi['logo'] ) ? $home_poi['logo'] : '' );
							$home_thumb_class = 'cm3-poi-thumb' . ( $home_thumb ? '' : ' cm3-poi-thumb--empty' );
							?>
							<button class="cm3-poi-row cm3-home-row" type="button" data-poi="<?php echo esc_attr( $home_poi_id ); ?>">
								<span class="<?php echo esc_attr( $home_thumb_class ); ?>" style="--thumb-color: <?php echo esc_attr( $home_color ); ?>;">
									<?php if ( $home_thumb ) : ?>
										<img src="<?php echo esc_url( $home_thumb ); ?>" alt="" loading="lazy" />
									<?php endif; ?>
								</span>
								<span class="cm3-poi-text">
									<span class="cm3-poi-name"><?php echo esc_html( $home_poi['name'] ); ?></span>
									<?php if ( ! empty( $home_poi['address'] ) ) : ?>
										<span class="cm3-poi-address"><?php echo esc_html( $home_poi['address'] ); ?></span>
									<?php endif; ?>
								</span>
							</button>
						<?php endif; ?>
					<?php endif; ?>

					<?php
					// Determine which categories still have at least one non-home POI, so
					// a category whose only POI is the Home POI gets its chip hidden too.
					$category_has_visible_pois = array();
					foreach ( $categories as $cat_key => $category ) {
						$has_visible = false;
						if ( isset( $pois[ $cat_key ] ) ) {
							foreach ( $pois[ $cat_key ] as $index => $poi ) {
								if ( $cat_key . '-' . $index !== $home_poi_id ) {
									$has_visible = true;
									break;
								}
							}
						}
						$category_has_visible_pois[ $cat_key ] = $has_visible;
					}
					?>

					<div class="cm3-chip-grid<?php echo 'full' === $filter_button_width ? ' cm3-chips-full' : ''; ?>" style="--cm3-chip-cols: <?php echo esc_attr( $filter_columns ); ?>; --cm3-chip-cols-mobile: <?php echo esc_attr( $filter_columns_mobile ); ?>">
						<?php foreach ( $categories as $cat_key => $category ) : ?>
							<?php if ( ! $category_has_visible_pois[ $cat_key ] ) : ?>
								<?php continue; ?>
							<?php endif; ?>
							<button class="cm3-chip" type="button" data-category="<?php echo esc_attr( $cat_key ); ?>" title="<?php echo esc_attr( $category['name'] ); ?>" style="--chip-color: <?php echo esc_attr( $category['color'] ); ?>;">
								<?php if ( ! empty( $category['icon'] ) ) : ?>
									<img class="cm3-chip-icon" src="<?php echo esc_url( $category['icon'] ); ?>" alt="" loading="lazy" />
								<?php else : ?>
									<span class="cm3-chip-dot"></span>
								<?php endif; ?>
								<span class="cm3-chip-label"><?php echo esc_html( $category['name'] ); ?></span>
							</button>
						<?php endforeach; ?>
					</div>

					<?php foreach ( $categories as $cat_key => $category ) : ?>
						<div class="cm3-poi-list<?php echo $expand_categories_default ? ' open' : ''; ?>" data-category="<?php echo esc_attr( $cat_key ); ?>"<?php echo $expand_categories_default ? ' style="height:auto"' : ''; ?>>
							<?php
							if ( isset( $pois[ $cat_key ] ) ) :
								// POIs list in their stored order — reorder them by
								// drag-and-drop under Categories & POIs (single-category filter).
								foreach ( $pois[ $cat_key ] as $index => $poi ) :
									// The Home POI is always visible on the map; exclude it from the filter list.
									if ( $cat_key . '-' . $index === $home_poi_id ) {
										continue;
									}
									$thumb    = ! empty( $poi['photo'] ) ? $poi['photo'] : ( ! empty( $poi['logo'] ) ? $poi['logo'] : '' );
									$thumb_class = 'cm3-poi-thumb' . ( $thumb ? '' : ' cm3-poi-thumb--empty' );
									?>
									<button class="cm3-poi-row" type="button" data-poi="<?php echo esc_attr( $cat_key . '-' . $index ); ?>">
										<span class="<?php echo esc_attr( $thumb_class ); ?>" style="--thumb-color: <?php echo esc_attr( $category['color'] ); ?>;">
											<?php if ( $thumb ) : ?>
												<img src="<?php echo esc_url( $thumb ); ?>" alt="" loading="lazy" />
											<?php endif; ?>
										</span>
										<span class="cm3-poi-text">
											<span class="cm3-poi-name"><?php echo esc_html( $poi['name'] ); ?></span>
											<?php if ( ! empty( $poi['address'] ) ) : ?>
												<span class="cm3-poi-address"><?php echo esc_html( $poi['address'] ); ?></span>
											<?php endif; ?>
										</span>
									</button>
								<?php endforeach; ?>
							<?php endif; ?>
						</div>
					<?php endforeach; ?>
				</div>
			</div>
			<?php
			$panel_html = ob_get_clean();
		}

		ob_start();
		?>
		<div<?php echo $wrapper_id; ?> class="<?php echo esc_attr( $wrapper_class ); ?>" data-map-id="<?php echo esc_attr( $map_id ); ?>" data-js-var="<?php echo esc_attr( $js_var_name ); ?>"<?php echo $container_data_attrs; ?>>
			<?php if ( $is_above ) : ?>
				<?php echo $panel_html; // phpcs:ignore WordPress.Security.EscapeOutput -- pre-escaped in the nested buffer above. ?>
			<?php endif; ?>
			<div class="cm3-stage">
				<div class="cm3-map-region">
					<div id="<?php echo esc_attr( $map_id ); ?>" class="clear-map-3"></div>

					<?php if ( ! $is_above ) : ?>
						<?php echo $panel_html; // phpcs:ignore WordPress.Security.EscapeOutput -- pre-escaped in the nested buffer above. ?>
					<?php endif; ?>
				</div>

				<div class="cm3-detail-panel" id="<?php echo esc_attr( $map_id ); ?>-detail" aria-hidden="true">
					<div class="cm3-detail-drag-handle"></div>
					<button class="cm3-detail-close" type="button">
						<span class="screen-reader-text"><?php esc_html_e( 'Close', 'clear-map-3' ); ?></span>
						<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
							<path d="M2 2L14 14M14 2L2 14" stroke="currentColor" stroke-width="2" fill="none" />
						</svg>
					</button>
					<button class="cm3-detail-edge" type="button">
						<span class="screen-reader-text"><?php esc_html_e( 'Close panel', 'clear-map-3' ); ?></span>
						<svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true" focusable="false">
							<path d="M9 2L3 10L9 18" stroke="currentColor" stroke-width="2" fill="none" />
						</svg>
					</button>

					<div class="cm3-carousel">
						<div class="cm3-carousel-track"></div>
						<div class="cm3-carousel-count"></div>
						<button class="cm3-carousel-prev" type="button" aria-label="<?php esc_attr_e( 'Previous image', 'clear-map-3' ); ?>">
							<svg width="10" height="16" viewBox="0 0 10 16"><path d="M8 2L2 8L8 14" stroke="currentColor" stroke-width="2" fill="none" /></svg>
						</button>
						<button class="cm3-carousel-next" type="button" aria-label="<?php esc_attr_e( 'Next image', 'clear-map-3' ); ?>">
							<svg width="10" height="16" viewBox="0 0 10 16"><path d="M2 2L8 8L2 14" stroke="currentColor" stroke-width="2" fill="none" /></svg>
						</button>
						<button class="cm3-carousel-expand" type="button" aria-label="<?php esc_attr_e( 'View fullscreen', 'clear-map-3' ); ?>">
							<svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 6V2H6M10 2H14V6M14 10V14H10M6 14H2V10" stroke="currentColor" stroke-width="1.5" fill="none" /></svg>
						</button>
					</div>

					<div class="cm3-detail-content">
						<h3 class="cm3-detail-name"></h3>
						<div class="cm3-detail-address"></div>
						<div class="cm3-detail-desc"></div>
						<a class="cm3-detail-website" href="#" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Visit Website', 'clear-map-3' ); ?></a>
						<a class="cm3-detail-directions" href="#" target="_blank" rel="noopener noreferrer">
							<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 1L15 8L8 15M15 8H1" stroke="currentColor" stroke-width="1.5" fill="none" /></svg>
							<?php esc_html_e( 'Driving Directions', 'clear-map-3' ); ?>
						</a>
					</div>
				</div>
			</div>
		</div>
		<?php
		return ob_get_clean();
	}
}
