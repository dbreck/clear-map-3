<?php
/**
 * Frontend Display Handler
 *
 * Registers shortcodes and handles frontend map rendering.
 *
 * @package Clear_Map
 * @since   1.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class Clear_Map3_Frontend
 *
 * Handles shortcode registration and frontend display.
 *
 * @since 1.0.0
 */
class Clear_Map3_Frontend {

	/**
	 * Constructor.
	 *
	 * @since 1.0.0
	 */
	public function __construct() {
		add_shortcode( 'clear_map3', array( $this, 'render_map_shortcode' ) );
	}

	/**
	 * Render the map shortcode.
	 *
	 * @since 1.0.0
	 *
	 * @param array $atts Shortcode attributes.
	 * @return string Rendered map HTML.
	 */
	public function render_map_shortcode( $atts ) {
		$atts = shortcode_atts(
			array(
				// General.
				'height'                    => '',
				'el_id'                     => '',
				'el_class'                  => '',
				'css'                       => '',
				// Map Position.
				'center_on'                 => '',
				'open_poi'                  => '',
				'center_lat'                => '',
				'center_lng'                => '',
				'zoom'                      => '',
				// Map Display.
				'cluster_distance'          => '',
				'cluster_min_points'        => '',
				'zoom_threshold'            => '',
				'show_subway_lines'         => '',
				'show_boundaries'           => '',
				// Filter Panel.
				'show_filters'              => '',
				'filters_width'             => '',
				'filters_height'            => '',
				'filters_bg_color'          => '',
				'filters_bg_transparent'    => '',
				'frosted_glass'             => '',
				'filters_show_header'       => '',
				'filters_style'             => '',
				'filters_pill_border'       => '',
				'filters_pill_border_color' => '',
				'filters_pill_bg'           => '',
				'filters_pill_bg_color'     => '',
				'filters_show_items'        => '',
				'mobile_filters'            => '',
				'mobile_filters_style'      => '',
			),
			$atts
		);

		// Check if required API keys are set.
		if ( empty( get_option( 'clear_map3_mapbox_token' ) ) ) {
			return '<p>' . esc_html__( 'Map configuration required. Please set Mapbox token in admin.', 'clear-map-3' ) . '</p>';
		}

		// Mapbox GL JS v3+ is required to render styles built on the Mapbox Standard
		// basemap (e.g. custom Mapbox Studio styles). v2 renders such styles blank.
		wp_enqueue_script( 'mapbox-gl', 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.js', array(), '3.9.0', true );
		wp_enqueue_style( 'mapbox-gl', 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.css', array(), '3.9.0' );

		$renderer = new Clear_Map3_Renderer();
		return $renderer->render( $atts );
	}
}
