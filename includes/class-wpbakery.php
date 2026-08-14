<?php
/**
 * WPBakery Page Builder Integration
 *
 * Registers Clear Map as a WPBakery element for easy page building.
 *
 * @package Clear_Map
 * @since   1.3.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class Clear_Map3_WPBakery
 *
 * Integrates Clear Map with WPBakery Page Builder.
 *
 * @since 1.3.0
 */
class Clear_Map3_WPBakery {

	/**
	 * Constructor.
	 *
	 * @since 1.3.0
	 */
	public function __construct() {
		add_action( 'vc_before_init', array( $this, 'register_element' ) );
		add_action( 'vc_before_init', array( $this, 'register_custom_params' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_admin_assets' ) );
	}

	/**
	 * Enqueue admin assets for WPBakery custom params.
	 *
	 * @since 1.7.0
	 *
	 * @param string $hook The current admin page.
	 * @return void
	 */
	public function enqueue_admin_assets( $hook ) {
		// Only load on post edit screens where WPBakery might be active.
		if ( ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) ) {
			return;
		}

		wp_enqueue_style(
			'clear-map-3-wpbakery',
			CLEAR_MAP3_PLUGIN_URL . 'assets/css/wpbakery-admin.css',
			array(),
			CLEAR_MAP3_VERSION
		);

		wp_enqueue_script(
			'clear-map-3-wpbakery',
			CLEAR_MAP3_PLUGIN_URL . 'assets/js/wpbakery-admin.js',
			array( 'jquery' ),
			CLEAR_MAP3_VERSION,
			true
		);
	}

	/**
	 * Register custom WPBakery param types.
	 *
	 * @since 1.7.0
	 *
	 * @return void
	 */
	public function register_custom_params() {
		if ( ! function_exists( 'vc_add_shortcode_param' ) ) {
			return;
		}

		vc_add_shortcode_param( 'cm3_responsive_textfield', array( $this, 'responsive_textfield_param' ) );
		vc_add_shortcode_param( 'cm3_responsive_dropdown', array( $this, 'responsive_dropdown_param' ) );
	}

	/**
	 * Render responsive textfield param.
	 *
	 * @since 1.7.0
	 *
	 * @param array  $settings Param settings.
	 * @param string $value    Current value (pipe-separated: desktop|tablet|mobile).
	 * @return string HTML output.
	 */
	public function responsive_textfield_param( $settings, $value ) {
		$values  = explode( '|', $value );
		$desktop = isset( $values[0] ) ? $values[0] : '';
		$tablet  = isset( $values[1] ) ? $values[1] : '';
		$mobile  = isset( $values[2] ) ? $values[2] : '';

		$output = '<div class="cm3-responsive-field" data-param-name="' . esc_attr( $settings['param_name'] ) . '">';
		$output .= '<div class="device-toggles">';
		$output .= '<button type="button" class="device-btn active" data-device="desktop" title="' . esc_attr__( 'Desktop', 'clear-map-3' ) . '">';
		$output .= '<span class="dashicons dashicons-desktop"></span>';
		$output .= '</button>';
		$output .= '<button type="button" class="device-btn" data-device="tablet" title="' . esc_attr__( 'Tablet', 'clear-map-3' ) . '">';
		$output .= '<span class="dashicons dashicons-tablet"></span>';
		$output .= '</button>';
		$output .= '<button type="button" class="device-btn" data-device="mobile" title="' . esc_attr__( 'Mobile', 'clear-map-3' ) . '">';
		$output .= '<span class="dashicons dashicons-smartphone"></span>';
		$output .= '</button>';
		$output .= '</div>';

		$output .= '<input type="text" class="wpb_vc_param_value device-input" data-device="desktop" value="' . esc_attr( $desktop ) . '" />';
		$output .= '<input type="text" class="device-input" data-device="tablet" value="' . esc_attr( $tablet ) . '" style="display:none;" />';
		$output .= '<input type="text" class="device-input" data-device="mobile" value="' . esc_attr( $mobile ) . '" style="display:none;" />';
		$output .= '<input type="hidden" name="' . esc_attr( $settings['param_name'] ) . '" class="responsive-combined-value wpb_vc_param_value ' . esc_attr( $settings['param_name'] ) . ' ' . esc_attr( $settings['type'] ) . '" value="' . esc_attr( $value ) . '" />';

		$output .= '</div>';

		return $output;
	}

	/**
	 * Render responsive dropdown param.
	 *
	 * @since 1.7.0
	 *
	 * @param array  $settings Param settings.
	 * @param string $value    Current value (pipe-separated: desktop|tablet|mobile).
	 * @return string HTML output.
	 */
	public function responsive_dropdown_param( $settings, $value ) {
		$values  = explode( '|', $value );
		$desktop = isset( $values[0] ) ? $values[0] : '';
		$tablet  = isset( $values[1] ) ? $values[1] : '';
		$mobile  = isset( $values[2] ) ? $values[2] : '';

		$options = isset( $settings['value'] ) ? $settings['value'] : array();

		$output = '<div class="cm3-responsive-field" data-param-name="' . esc_attr( $settings['param_name'] ) . '">';
		$output .= '<div class="device-toggles">';
		$output .= '<button type="button" class="device-btn active" data-device="desktop" title="' . esc_attr__( 'Desktop', 'clear-map-3' ) . '">';
		$output .= '<span class="dashicons dashicons-desktop"></span>';
		$output .= '</button>';
		$output .= '<button type="button" class="device-btn" data-device="tablet" title="' . esc_attr__( 'Tablet', 'clear-map-3' ) . '">';
		$output .= '<span class="dashicons dashicons-tablet"></span>';
		$output .= '</button>';
		$output .= '<button type="button" class="device-btn" data-device="mobile" title="' . esc_attr__( 'Mobile', 'clear-map-3' ) . '">';
		$output .= '<span class="dashicons dashicons-smartphone"></span>';
		$output .= '</button>';
		$output .= '</div>';

		// Desktop select.
		$output .= '<select class="device-input" data-device="desktop">';
		foreach ( $options as $label => $opt_value ) {
			$selected = ( $opt_value === $desktop ) ? ' selected="selected"' : '';
			$output .= '<option value="' . esc_attr( $opt_value ) . '"' . $selected . '>' . esc_html( $label ) . '</option>';
		}
		$output .= '</select>';

		// Tablet select.
		$output .= '<select class="device-input" data-device="tablet" style="display:none;">';
		foreach ( $options as $label => $opt_value ) {
			$selected = ( $opt_value === $tablet ) ? ' selected="selected"' : '';
			$output .= '<option value="' . esc_attr( $opt_value ) . '"' . $selected . '>' . esc_html( $label ) . '</option>';
		}
		$output .= '</select>';

		// Mobile select.
		$output .= '<select class="device-input" data-device="mobile" style="display:none;">';
		foreach ( $options as $label => $opt_value ) {
			$selected = ( $opt_value === $mobile ) ? ' selected="selected"' : '';
			$output .= '<option value="' . esc_attr( $opt_value ) . '"' . $selected . '>' . esc_html( $label ) . '</option>';
		}
		$output .= '</select>';

		$output .= '<input type="hidden" name="' . esc_attr( $settings['param_name'] ) . '" class="responsive-combined-value wpb_vc_param_value ' . esc_attr( $settings['param_name'] ) . ' ' . esc_attr( $settings['type'] ) . '" value="' . esc_attr( $value ) . '" />';

		$output .= '</div>';

		return $output;
	}

	/**
	 * Get POI options for the "Center On" dropdown.
	 *
	 * @since 2.0.0
	 *
	 * @return array Options array with label => value format, sorted alphabetically.
	 */
	private function get_center_on_options() {
		$categories = get_option( 'clear_map3_categories', array() );
		$pois       = get_option( 'clear_map3_pois', array() );

		// Build POI options.
		$poi_options = array();
		foreach ( $pois as $category_key => $category_pois ) {
			$category_name = isset( $categories[ $category_key ]['name'] )
				? $categories[ $category_key ]['name']
				: ( '_uncategorized' === $category_key ? __( 'No category', 'clear-map-3' ) : $category_key );

			foreach ( $category_pois as $index => $poi ) {
				// Only include POIs that have coordinates.
				if ( empty( $poi['lat'] ) || empty( $poi['lng'] ) ) {
					continue;
				}

				$label = $poi['name'] . ' (' . $category_name . ')';
				$value = $category_key . '|' . $index;

				$poi_options[ $label ] = $value;
			}
		}

		// Sort alphabetically by label (key).
		ksort( $poi_options, SORT_NATURAL | SORT_FLAG_CASE );

		// Prepend "Custom Coordinates" option.
		$options = array(
			__( 'Custom Coordinates', 'clear-map-3' ) => '',
		);

		return array_merge( $options, $poi_options );
	}

	/**
	 * Register the Clear Map element with WPBakery.
	 *
	 * @since 1.3.0
	 *
	 * @return void
	 */
	public function register_element() {
		// Check if vc_map function exists (WPBakery is active).
		if ( ! function_exists( 'vc_map' ) ) {
			return;
		}

		vc_map(
			array(
				'name'        => __( 'Clear Map 3', 'clear-map-3' ),
				'base'        => 'clear_map3',
				'description' => __( 'Interactive map with POI filtering', 'clear-map-3' ),
				'category'    => __( 'Content', 'clear-map-3' ),
				'icon'        => 'icon-wpb-map-pin',
				'params'      => array(
					// =====================
					// General Group
					// =====================
					array(
						'type'        => 'cm3_responsive_textfield',
						'heading'     => __( 'Map Height', 'clear-map-3' ),
						'param_name'  => 'height',
						'value'       => '',
						'description' => __( 'Height of the map container (e.g., 60vh, 500px, 100%). Use device icons to set per breakpoint.', 'clear-map-3' ),
						'admin_label' => true,
						'group'       => __( 'General', 'clear-map-3' ),
					),
					array(
						'type'        => 'el_id',
						'heading'     => __( 'Element ID', 'clear-map-3' ),
						'param_name'  => 'el_id',
						'description' => __( 'Unique identifier for this element (optional).', 'clear-map-3' ),
						'group'       => __( 'General', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Extra CSS Class', 'clear-map-3' ),
						'param_name'  => 'el_class',
						'description' => __( 'Add custom CSS class(es) to the map container.', 'clear-map-3' ),
						'group'       => __( 'General', 'clear-map-3' ),
					),

					// =====================
					// Map Home Group
					// =====================
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Home POI', 'clear-map-3' ),
						'param_name'  => 'center_on',
						'value'       => $this->get_center_on_options(),
						'std'         => '',
						'description' => __( 'The POI the map opens on and returns to; it is always visible on the map and hidden from the filter list.', 'clear-map-3' ),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Center Latitude', 'clear-map-3' ),
						'param_name'  => 'center_lat',
						'value'       => '',
						'description' => __( 'Latitude for the initial map center. Leave blank for default (40.7451).', 'clear-map-3' ),
						'dependency'  => array(
							'element'  => 'center_on',
							'is_empty' => true,
						),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Center Longitude', 'clear-map-3' ),
						'param_name'  => 'center_lng',
						'value'       => '',
						'description' => __( 'Longitude for the initial map center. Leave blank for default (-74.0011).', 'clear-map-3' ),
						'dependency'  => array(
							'element'  => 'center_on',
							'is_empty' => true,
						),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Open POI on Load', 'clear-map-3' ),
						'param_name'  => 'open_poi',
						'value'       => $this->get_center_on_options(),
						'std'         => '',
						'description' => __( 'Automatically open this POI\'s info panel when the map loads.', 'clear-map-3' ),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Initial Zoom Level', 'clear-map-3' ),
						'param_name'  => 'zoom',
						'value'       => array(
							__( 'Show All POIs (auto-fit)', 'clear-map-3' ) => 'fit',
							__( 'Street Level (18)', 'clear-map-3' )  => '18',
							__( 'Block Level (17)', 'clear-map-3' )   => '17',
							__( 'Buildings (16)', 'clear-map-3' )     => '16',
							__( 'Neighborhood (15)', 'clear-map-3' )  => '15',
							__( 'District (14)', 'clear-map-3' )      => '14',
							__( 'City Area (13)', 'clear-map-3' )     => '13',
							__( 'City (12)', 'clear-map-3' )          => '12',
							__( 'Metro Area (11)', 'clear-map-3' )    => '11',
							__( 'Region (10)', 'clear-map-3' )        => '10',
							__( 'State (9)', 'clear-map-3' )          => '9',
							__( 'Wide State (8)', 'clear-map-3' )     => '8',
							__( 'Multi-State (7)', 'clear-map-3' )    => '7',
							__( 'Country Region (6)', 'clear-map-3' ) => '6',
							__( 'Country (5)', 'clear-map-3' )        => '5',
							__( 'Continent (4)', 'clear-map-3' )      => '4',
							__( 'Wide View (3)', 'clear-map-3' )      => '3',
						),
						'std'         => '14',
						'description' => __( 'How zoomed in the map should be initially.', 'clear-map-3' ),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Coordinate Helper', 'clear-map-3' ),
						'param_name'  => 'coord_helper',
						'value'       => array(
							__( 'Off', 'clear-map-3' ) => 'no',
							__( 'On', 'clear-map-3' )  => 'yes',
						),
						'std'         => 'no',
						'description' => __( 'Dev aid: whenever you stop panning/zooming the map, log ready-to-paste center_lat / center_lng / zoom values to the browser console. Turn off for production.', 'clear-map-3' ),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Show Home Button', 'clear-map-3' ),
						'param_name'  => 'show_home_button',
						'value'       => array(
							__( 'No', 'clear-map-3' )  => 'no',
							__( 'Yes', 'clear-map-3' ) => 'yes',
						),
						'std'         => 'no',
						'description' => __( 'Adds a Home button that resets the map to the Map Home position, clears filters, and closes the POI panel.', 'clear-map-3' ),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Home Button Position', 'clear-map-3' ),
						'param_name'  => 'home_button_position',
						'value'       => array(
							__( 'With map controls (top right)', 'clear-map-3' ) => 'top-right',
							__( 'Top Left', 'clear-map-3' )     => 'top-left',
							__( 'Bottom Right', 'clear-map-3' ) => 'bottom-right',
							__( 'Bottom Left', 'clear-map-3' )  => 'bottom-left',
						),
						'std'         => 'top-right',
						'dependency'  => array(
							'element' => 'show_home_button',
							'value'   => array( 'yes' ),
						),
						'group'       => __( 'Map Home', 'clear-map-3' ),
					),

					// =====================
					// Map Display Group
					// =====================
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Cluster Distance', 'clear-map-3' ),
						'param_name'  => 'cluster_distance',
						'value'       => '',
						'description' => __( 'Distance in pixels for clustering POIs. Leave blank for global setting (default: 50).', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Cluster Minimum Points', 'clear-map-3' ),
						'param_name'  => 'cluster_min_points',
						'value'       => '',
						'description' => __( 'Minimum POIs needed to form a cluster. Leave blank for global setting (default: 3).', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Zoom Threshold', 'clear-map-3' ),
						'param_name'  => 'zoom_threshold',
						'value'       => '',
						'description' => __( 'Zoom level at which clusters expand. Leave blank for global setting (default: 15).', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Show Subway Lines', 'clear-map-3' ),
						'param_name'  => 'show_subway_lines',
						'value'       => array(
							__( 'No', 'clear-map-3' )  => '0',
							__( 'Yes', 'clear-map-3' ) => '1',
						),
						'std'         => '0',
						'description' => __( 'Display NYC subway lines on the map.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Show Boundary Shapes', 'clear-map-3' ),
						'param_name'  => 'show_boundaries',
						'value'       => array(
							__( 'Yes', 'clear-map-3' ) => '1',
							__( 'No', 'clear-map-3' )  => '0',
						),
						'std'         => '1',
						'description' => __( 'Display imported boundary shapes (polygons) on this map. Manage shapes under Clear Map → Categories & POIs → Shapes.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Show Uncategorized POIs', 'clear-map-3' ),
						'param_name'  => 'show_uncategorized',
						'value'       => array(
							__( 'Yes', 'clear-map-3' ) => 'yes',
							__( 'No', 'clear-map-3' )  => 'no',
						),
						'std'         => 'yes',
						'description' => __( 'Display POIs that have no category. The "Center On" POI always shows regardless.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( '3D Map View', 'clear-map-3' ),
						'param_name'  => 'enable_3d',
						'value'       => array(
							__( 'Yes', 'clear-map-3' ) => 'yes',
							__( 'No', 'clear-map-3' )  => 'no',
						),
						'std'         => 'yes',
						'description' => __( 'Start the map tilted in 3D perspective. Users can toggle it off in Map Options.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( '3D Pitch Angle', 'clear-map-3' ),
						'param_name'  => 'pitch_angle',
						'value'       => '',
						'std'         => '50',
						'description' => __( 'Tilt angle in degrees (0-85) when 3D view is on.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Low-Zoom 3D Buildings GeoJSON URL', 'clear-map-3' ),
						'param_name'  => 'buildings_3d_geojson',
						'value'       => '',
						'dependency'  => array(
							'element' => 'enable_3d',
							'value'   => array( 'yes' ),
						),
						'description' => __( 'URL of a building-footprints GeoJSON (features with a "height" property, meters). Mapbox tiles have almost no building data below zoom 15, so this fills zooms ~12.5-15 with extruded buildings and hands off to the style\'s own building-3d layer at 15+. Leave empty to disable.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Satellite View by Default', 'clear-map-3' ),
						'param_name'  => 'satellite_default',
						'value'       => array(
							__( 'Yes', 'clear-map-3' ) => 'yes',
							__( 'No', 'clear-map-3' )  => 'no',
						),
						'std'         => 'no',
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Show Map Options Control', 'clear-map-3' ),
						'param_name'  => 'show_map_options',
						'value'       => array(
							__( 'Yes', 'clear-map-3' ) => 'yes',
							__( 'No', 'clear-map-3' )  => 'no',
						),
						'std'         => 'yes',
						'description' => __( 'Corner button with 3D and Satellite toggles.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Map Options Open by Default', 'clear-map-3' ),
						'param_name'  => 'map_options_open_default',
						'value'       => array(
							__( 'Yes', 'clear-map-3' ) => 'yes',
							__( 'No', 'clear-map-3' )  => 'no',
						),
						'std'         => 'yes',
						'dependency'  => array(
							'element' => 'show_map_options',
							'value'   => array( 'yes' ),
						),
						'description' => __( 'Whether the Map Options popover starts open when the map loads.', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'POI Marker Shape', 'clear-map-3' ),
						'param_name'  => 'poi_marker',
						'value'       => array(
							__( 'Circle', 'clear-map-3' )   => 'circle',
							__( 'Map Pin', 'clear-map-3' )  => 'pin',
							__( 'Building', 'clear-map-3' ) => 'building',
							__( 'House', 'clear-map-3' )    => 'house',
							__( 'Star', 'clear-map-3' )     => 'star',
							__( 'Flag', 'clear-map-3' )     => 'flag',
							__( 'Golf Ball on Tee', 'clear-map-3' ) => 'golfball',
						),
						'std'         => 'circle',
						'description' => __( 'Marker shape for all POIs (POIs with a custom icon use that instead).', 'clear-map-3' ),
						'group'       => __( 'Map Display', 'clear-map-3' ),
					),

					// =====================
					// Filter Panel Group
					// =====================
					array(
						'type'        => 'cm3_responsive_dropdown',
						'heading'     => __( 'Show Filter Panel', 'clear-map-3' ),
						'param_name'  => 'show_filters',
						'value'       => array(
							__( 'Yes', 'clear-map-3' ) => '1',
							__( 'No', 'clear-map-3' )  => '0',
						),
						'std'         => '1',
						'description' => __( 'Show or hide the filter panel. Use device icons to set per breakpoint.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Show Home POI in Panel', 'clear-map-3' ),
						'param_name'  => 'show_home_in_filters',
						'value'       => array(
							__( 'No', 'clear-map-3' )  => 'no',
							__( 'Yes', 'clear-map-3' ) => 'yes',
						),
						'std'         => 'no',
						'description' => __( 'List the "Center On" POI as an always-visible row at the top of the filter panel.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Show All POIs by Default', 'clear-map-3' ),
						'param_name'  => 'expand_categories_default',
						'value'       => array(
							__( 'No', 'clear-map-3' )  => 'no',
							__( 'Yes', 'clear-map-3' ) => 'yes',
						),
						'std'         => 'no',
						'description' => __( 'Start with every category expanded so all POIs are listed when the map loads. Selecting a category collapses the others.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'POI List Icon', 'clear-map-3' ),
						'param_name'  => 'poi_row_icon',
						'value'       => array(
							__( 'Photo (circle)', 'clear-map-3' )  => 'photo',
							__( 'Map marker icon', 'clear-map-3' ) => 'marker',
						),
						'std'         => 'photo',
						'description' => __( 'What each POI row in the filter panel shows: the POI photo in a circle (default), or the same marker icon the POI uses on the map (custom icon or shape in the category color).', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'POI Hover Preview', 'clear-map-3' ),
						'param_name'  => 'poi_hover_card',
						'value'       => array(
							__( 'Photo card + pan', 'clear-map-3' )   => 'card',
							__( 'Pan only (no card)', 'clear-map-3' ) => 'pan',
							__( 'Off', 'clear-map-3' )                => 'none',
						),
						'std'         => 'card',
						'description' => __( 'What hovering a POI row in the filter panel does: slide the map to the POI and show a photo popover, slide without the popover (great for "walking" a route of POIs), or nothing.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'colorpicker',
						'heading'     => __( 'Background Color', 'clear-map-3' ),
						'param_name'  => 'filters_bg_color',
						'value'       => '',
						'description' => __( 'Background color for the filter panel. Leave blank for global setting.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'cm3_responsive_dropdown',
						'heading'     => __( 'Frosted Glass Effect', 'clear-map-3' ),
						'param_name'  => 'frosted_glass',
						'value'       => array(
							__( 'None', 'clear-map-3' )            => 'none',
							__( 'Panel Only', 'clear-map-3' )      => 'panel',
							__( 'Buttons Only', 'clear-map-3' )    => 'buttons',
							__( 'Panel & Buttons', 'clear-map-3' ) => 'both',
						),
						'std'         => 'none',
						'description' => __( 'Apply frosted glass (blur) effect to the filter panel and/or buttons.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Filter Panel Position', 'clear-map-3' ),
						'param_name'  => 'filter_panel_position',
						'value'       => array(
							__( 'Overlay on map', 'clear-map-3' ) => 'overlay',
							__( 'Bar above map', 'clear-map-3' )  => 'above',
						),
						'std'         => 'overlay',
						'description' => __( 'Overlay floats the panel on top of the map (default). Bar above map runs a full-width header above the map at every breakpoint (bypassing the mobile drawer); its dropped-down body ignores the Panel Width setting and never switches to the dark satellite theme.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Mobile Filter Display', 'clear-map-3' ),
						'param_name'  => 'mobile_filters',
						'value'       => array(
							__( 'Bottom Drawer', 'clear-map-3' ) => 'drawer',
							__( 'Hidden', 'clear-map-3' )        => 'hidden',
						),
						'std'         => 'drawer',
						'description' => __( 'How the filter panel appears on mobile devices (768px and below).', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Panel Title', 'clear-map-3' ),
						'param_name'  => 'filter_title',
						'std'         => '',
						'description' => __( 'Heading shown at the top of the filter panel. Default: "The Area".', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Panel Title Tag', 'clear-map-3' ),
						'param_name'  => 'filter_title_tag',
						'value'       => array(
							__( 'H2 (default)', 'clear-map-3' ) => 'h2',
							__( 'H1', 'clear-map-3' )           => 'h1',
							__( 'H3', 'clear-map-3' )           => 'h3',
							__( 'H4', 'clear-map-3' )           => 'h4',
							__( 'H5', 'clear-map-3' )           => 'h5',
							__( 'H6', 'clear-map-3' )           => 'h6',
							__( 'Paragraph', 'clear-map-3' )    => 'p',
							__( 'Div (no heading)', 'clear-map-3' ) => 'div',
						),
						'std'         => 'h2',
						'description' => __( 'HTML tag used for the panel title, for heading-hierarchy control.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'textfield',
						'heading'     => __( 'Panel Width', 'clear-map-3' ),
						'param_name'  => 'filter_panel_width',
						'std'         => '',
						'description' => __( 'Optional fixed width for the filter panel, any CSS length (e.g. 380px, 25%, 30vw). Empty = automatic (fit to content, 340–560px). Ignored on mobile.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Button Width', 'clear-map-3' ),
						'param_name'  => 'filter_button_width',
						'value'       => array(
							__( 'Fit to text', 'clear-map-3' ) => 'fit',
							__( 'Full width (100%)', 'clear-map-3' ) => 'full',
						),
						'std'         => 'fit',
						'description' => __( 'Category buttons hug their label, or stretch to fill their column. The category icon/dot always stays to the left of the label.', 'clear-map-3' ),
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Filter Columns', 'clear-map-3' ),
						'param_name'  => 'filter_columns',
						'value'       => array(
							__( '1 Column', 'clear-map-3' )  => '1',
							__( '2 Columns', 'clear-map-3' ) => '2',
							__( '3 Columns', 'clear-map-3' ) => '3',
							__( '4 Columns', 'clear-map-3' ) => '4',
						),
						'std'         => '2',
						'group'       => __( 'Filter Panel', 'clear-map-3' ),
					),

					// =====================
					// POI Panel Group
					// =====================
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'Detail Panel Mode', 'clear-map-3' ),
						'param_name'  => 'poi_panel_mode',
						'value'       => array(
							__( 'Overlay', 'clear-map-3' ) => 'overlay',
							__( 'Push', 'clear-map-3' )    => 'push',
						),
						'std'         => 'overlay',
						'group'       => __( 'POI Panel', 'clear-map-3' ),
					),
					array(
						'type'        => 'dropdown',
						'heading'     => __( 'POI Zoom Level', 'clear-map-3' ),
						'param_name'  => 'poi_zoom',
						'value'       => array(
							__( 'Street Level (18)', 'clear-map-3' )     => '18',
							__( 'Block Level (17)', 'clear-map-3' )      => '17',
							__( 'Buildings (16)', 'clear-map-3' )        => '16',
							__( 'Neighborhood (15)', 'clear-map-3' )     => '15',
							__( 'District (14)', 'clear-map-3' )         => '14',
							__( 'City Area (13)', 'clear-map-3' )        => '13',
							__( 'Don\'t zoom in', 'clear-map-3' )        => '0',
						),
						'std'         => '15',
						'description' => __( 'How far the map zooms when a POI is opened. Never zooms out if you\'re already closer.', 'clear-map-3' ),
						'group'       => __( 'POI Panel', 'clear-map-3' ),
					),

					// =====================
					// Design Options Group
					// =====================
					array(
						'type'       => 'css_editor',
						'heading'    => __( 'CSS', 'clear-map-3' ),
						'param_name' => 'css',
						'group'      => __( 'Design Options', 'clear-map-3' ),
					),
				),
			)
		);
	}
}
