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
		$categories       = get_option( 'clear_map3_categories', array() );
		$pois             = get_option( 'clear_map3_pois', array() );
		$building_address = get_option( 'clear_map3_building_address', '' );

		// Get stored building coordinates (geocoded separately via admin).
		$building_lat = get_option( 'clear_map3_building_lat', null );
		$building_lng = get_option( 'clear_map3_building_lng', null );

		$building_coords = null;
		if ( $building_lat && $building_lng ) {
			$building_coords = array(
				'lat' => floatval( $building_lat ),
				'lng' => floatval( $building_lng ),
			);
		}

		// Get settings with shortcode overrides.
		$height_raw          = $this->get_setting( $atts, 'height', '', '60vh' );
		$height              = $this->parse_responsive_value( $height_raw, '60vh' );

		// Handle "Center On" POI option.
		$center_on = $this->get_setting( $atts, 'center_on', '', '' );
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
		$zoom                = $this->get_setting( $atts, 'zoom', '', 14 );
		// Display settings (WPBakery only, no global fallback).
		$cluster_distance    = $this->get_setting( $atts, 'cluster_distance', '', 50 );
		$cluster_min_points  = $this->get_setting( $atts, 'cluster_min_points', '', 3 );
		$zoom_threshold      = $this->get_setting( $atts, 'zoom_threshold', '', 15 );
		$show_subway_lines   = $this->get_setting( $atts, 'show_subway_lines', '', 0 );
		$show_boundaries     = $this->get_setting( $atts, 'show_boundaries', '', 1 );
		$enable_3d           = $this->get_setting( $atts, 'enable_3d', '', 'yes' );
		$pitch_angle         = $this->get_setting( $atts, 'pitch_angle', '', 50 );
		$satellite_default   = $this->get_setting( $atts, 'satellite_default', '', 'no' );
		$show_map_options    = $this->get_setting( $atts, 'show_map_options', '', 'yes' );

		// Filter panel appearance settings (responsive values from WPBakery).
		$filters_bg_color  = $this->get_setting( $atts, 'filters_bg_color', '', '#FBF8F1' );
		$show_filters_raw  = $this->get_setting( $atts, 'show_filters', '', 1 );
		$frosted_glass_raw = $this->get_setting( $atts, 'frosted_glass', '', 'none' );

		// Parse responsive values.
		$show_filters  = $this->parse_responsive_value( $show_filters_raw, '1' );
		$frosted_glass = $this->parse_responsive_value( $frosted_glass_raw, 'none' );

		// Mobile settings (WPBakery only, no global fallback).
		$mobile_filters = $this->get_setting( $atts, 'mobile_filters', '', 'drawer' );

		// POI panel settings (WPBakery only, no global fallback).
		$poi_panel_mode = $this->get_setting( $atts, 'poi_panel_mode', '', 'overlay' );

		// Convert string values to proper types for boolean comparisons (desktop values for backward compat).
		$show_subway_lines    = 1 === (int) $show_subway_lines;
		$show_boundaries      = 1 === (int) $show_boundaries;
		$enable_3d            = 'yes' === $enable_3d;
		$pitch_angle          = max( 0, min( 85, floatval( $pitch_angle ) ) );
		$satellite_default    = 'yes' === $satellite_default;
		$show_map_options     = 'yes' === $show_map_options;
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
			'zoom'                => intval( $zoom ),
			'openPoi'             => $open_poi,
			'buildingCoords'      => $building_coords,
			'buildingAddress'     => get_option( 'clear_map3_building_address', $building_address ),
			'buildingIconWidth'   => get_option( 'clear_map3_building_icon_width', '40px' ),
			'buildingIconSVG'     => get_option( 'clear_map3_building_icon_svg', '' ),
			'buildingIconPNG'     => get_option( 'clear_map3_building_icon_png', '' ),
			'buildingPhone'       => get_option( 'clear_map3_building_phone', '' ),
			'buildingEmail'       => get_option( 'clear_map3_building_email', '' ),
			'buildingDescription' => get_option( 'clear_map3_building_description', '' ),
			'buildingShowTooltip' => '0' !== get_option( 'clear_map3_building_show_tooltip', '1' ),
			'categories'          => $categories,
			'pois'                => $pois,
			'clusterDistance'     => intval( $cluster_distance ),
			'clusterMinPoints'    => intval( $cluster_min_points ),
			'zoomThreshold'       => intval( $zoom_threshold ),
			'showSubwayLines'     => $show_subway_lines,
			'subwayDataUrl'       => CLEAR_MAP3_PLUGIN_URL . 'assets/data/nyc-subway-lines.geojson',
			'showBoundaries'      => $show_boundaries,
			'shapes'              => $show_boundaries ? $this->get_shapes_geojson() : null,
			// 3D / satellite / map options settings for JS.
			'enable3d'            => $enable_3d,
			'pitchAngle'          => $pitch_angle,
			'satelliteDefault'    => $satellite_default,
			'showMapOptions'      => $show_map_options,
			// Filter panel settings for JS (responsive).
			'showFilters'         => $show_filters,
			// Mobile settings for JS.
			'mobileFilters'       => $mobile_filters,
			// POI detail panel settings for JS.
			'poiPanelMode'        => $poi_panel_mode,
			// Map height (responsive).
			'mapHeight'           => $height,
			// Frosted glass (responsive).
			'frostedGlass'        => $frosted_glass,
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
		$filter_classes = array( 'clear-map-3-filters' );

		// Add frosted glass classes based on setting.
		$frosted_desktop = $frosted_glass['desktop'];
		if ( 'panel' === $frosted_desktop || 'both' === $frosted_desktop ) {
			$filter_classes[] = 'filters-frosted';
		}
		if ( 'buttons' === $frosted_desktop || 'both' === $frosted_desktop ) {
			$filter_classes[] = 'pills-frosted';
		}

		$filter_class = implode( ' ', $filter_classes );

		// Build filter panel inline styles (desktop values for initial render).
		$filter_inline_style = '';

		// Background color.
		if ( $filters_bg_color ) {
			$filter_inline_style .= 'background-color: ' . esc_attr( $filters_bg_color ) . ';';
		}

		ob_start();
		?>
		<div<?php echo $wrapper_id; ?> class="<?php echo esc_attr( $wrapper_class ); ?>" data-map-id="<?php echo esc_attr( $map_id ); ?>" data-js-var="<?php echo esc_attr( $js_var_name ); ?>">
			<div id="<?php echo esc_attr( $map_id ); ?>" class="clear-map-3"></div>
			<?php if ( $show_filters_any_breakpoint ) : ?>
			<div class="<?php echo esc_attr( $filter_class ); ?>" id="<?php echo esc_attr( $map_id ); ?>-filters" style="<?php echo esc_attr( $filter_inline_style ); ?>">
				<div class="filters-header">
					<h2 class="filters-title"><?php esc_html_e( 'The Area', 'clear-map-3' ); ?></h2>
					<button class="toggle-filters" type="button">
						<span class="screen-reader-text"><?php esc_html_e( 'Toggle Filters', 'clear-map-3' ); ?></span>
						<svg width="20" height="20" viewBox="0 0 20 20">
							<path d="M15 7L10 12L5 7" stroke="currentColor" stroke-width="2" fill="none" />
						</svg>
					</button>
				</div>

				<div class="filters-content">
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

					<?php foreach ( $categories as $cat_key => $category ) : ?>
						<div class="filter-category" data-category="<?php echo esc_attr( $cat_key ); ?>">
							<div class="category-header">
								<div class="category-toggle">
									<span class="category-icon">
										<span class="category-dot" style="background-color: <?php echo esc_attr( $category['color'] ); ?>"></span>
										<span class="category-x" style="color: <?php echo esc_attr( $category['color'] ); ?>;">✕</span>
									</span>
									<span class="category-name"><?php echo esc_html( $category['name'] ); ?></span>
								</div>
								<button class="category-expand" type="button" aria-expanded="false" aria-controls="clear-map-3-pois-<?php echo esc_attr( $cat_key ); ?>" aria-label="<?php echo esc_attr( sprintf( /* translators: %s: category name */ __( 'Toggle %s locations list', 'clear-map-3' ), $category['name'] ) ); ?>">
									<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
										<path d="M6 4L10 8L6 12" stroke="currentColor" stroke-width="2" fill="none" />
									</svg>
								</button>
							</div>

							<div class="category-pois" id="clear-map-3-pois-<?php echo esc_attr( $cat_key ); ?>" style="display: none;">
								<?php
								if ( isset( $pois[ $cat_key ] ) ) :
									// Sort POIs alphabetically while preserving original index.
									$sorted_pois = array();
									foreach ( $pois[ $cat_key ] as $index => $poi ) {
										$sorted_pois[] = array(
											'index' => $index,
											'poi'   => $poi,
										);
									}
									usort(
										$sorted_pois,
										function ( $a, $b ) {
											return strcasecmp( $a['poi']['name'], $b['poi']['name'] );
										}
									);
									foreach ( $sorted_pois as $item ) :
										$index = $item['index'];
										$poi   = $item['poi'];
										?>
										<div class="poi-item" data-poi="<?php echo esc_attr( $cat_key . '-' . $index ); ?>">
											<span class="poi-dot" style="background-color: <?php echo esc_attr( $category['color'] ); ?>"></span>
											<span class="poi-name"><?php echo esc_html( $poi['name'] ); ?></span>
										</div>
									<?php endforeach; ?>
								<?php endif; ?>
							</div>
						</div>
					<?php endforeach; ?>
				</div>
			</div>
			<?php endif; ?>
		</div>
		<?php
		return ob_get_clean();
	}
}
