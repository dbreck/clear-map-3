<?php
/**
 * Import from Clear Map (v2) tool.
 *
 * Copies the original Clear Map plugin's stored options into this fork's
 * clear_map3_* equivalents so Clear Map 3 can run side-by-side with, and
 * inherit data from, the original plugin. Read-only with respect to the
 * source `clear_map_*` options — they are never modified or deleted.
 *
 * Self-contained: registers its own hooks in the constructor.
 *
 * @package Clear_Map3
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Clear_Map3_Importer {

	/**
	 * Map of source (Clear Map v2) option names to destination (Clear Map 3)
	 * option names.
	 *
	 * @var array
	 */
	private static $option_map = array(
		'clear_map_pois'                  => 'clear_map3_pois',
		'clear_map_categories'            => 'clear_map3_categories',
		'clear_map_shapes'                => 'clear_map3_shapes',
		'clear_map_mapbox_token'          => 'clear_map3_mapbox_token',
		'clear_map_mapbox_style'          => 'clear_map3_mapbox_style',
		'clear_map_stadia_key'            => 'clear_map3_stadia_key',
		'clear_map_google_api_key'        => 'clear_map3_google_api_key',
		'clear_map_building_address'      => 'clear_map3_building_address',
		'clear_map_building_lat'          => 'clear_map3_building_lat',
		'clear_map_building_lng'          => 'clear_map3_building_lng',
		'clear_map_building_phone'        => 'clear_map3_building_phone',
		'clear_map_building_email'        => 'clear_map3_building_email',
		'clear_map_building_description'  => 'clear_map3_building_description',
		'clear_map_building_icon_width'   => 'clear_map3_building_icon_width',
		'clear_map_building_icon_svg'     => 'clear_map3_building_icon_svg',
		'clear_map_building_icon_png'     => 'clear_map3_building_icon_png',
		'clear_map_building_show_tooltip' => 'clear_map3_building_show_tooltip',
		'clear_map_show_subway_lines'     => 'clear_map3_show_subway_lines',
		'clear_map_cluster_distance'      => 'clear_map3_cluster_distance',
		'clear_map_cluster_min_points'    => 'clear_map3_cluster_min_points',
		'clear_map_zoom_threshold'        => 'clear_map3_zoom_threshold',
	);

	/**
	 * Nonce action used to guard the import AJAX endpoint.
	 *
	 * @var string
	 */
	const NONCE_ACTION = 'clear_map3_import_from_v2';

	public function __construct() {
		add_action( 'clear_map3_settings_after', array( $this, 'render_settings_card' ) );
		add_action( 'wp_ajax_clear_map3_import_from_v2', array( $this, 'ajax_import' ) );
	}

	/**
	 * Whether the original Clear Map plugin's POI data is present on this site.
	 *
	 * @return bool
	 */
	private function v2_data_present() {
		return false !== get_option( 'clear_map_pois' );
	}

	/**
	 * Count POIs across all categories in a `clear_map_pois`-shaped option value.
	 *
	 * @param mixed $pois_by_category Option value (category key => array of POIs).
	 * @return int
	 */
	private function count_pois( $pois_by_category ) {
		$total = 0;
		if ( is_array( $pois_by_category ) ) {
			foreach ( $pois_by_category as $category_pois ) {
				$total += is_array( $category_pois ) ? count( $category_pois ) : 0;
			}
		}
		return $total;
	}

	/**
	 * Render the "Import from Clear Map" settings card. Only shown when the
	 * original Clear Map plugin's data is present.
	 */
	public function render_settings_card() {
		if ( ! $this->v2_data_present() ) {
			return;
		}

		$v2_categories = get_option( 'clear_map_categories', array() );
		$v2_pois       = get_option( 'clear_map_pois', array() );
		$v2_shapes     = get_option( 'clear_map_shapes', array() );

		$category_count = is_array( $v2_categories ) ? count( $v2_categories ) : 0;
		$poi_count       = $this->count_pois( $v2_pois );
		$shape_count     = is_array( $v2_shapes ) ? count( $v2_shapes ) : 0;

		$cm3_poi_count = $this->count_pois( get_option( 'clear_map3_pois', array() ) );
		$has_existing  = $cm3_poi_count > 0;

		$nonce = wp_create_nonce( self::NONCE_ACTION );
		?>
		<div class="settings-grid" style="margin-top: 20px;">
			<div class="settings-card" id="clear-map3-import-v2-card">
				<div class="settings-card-header">
					<h2>
						<span class="dashicons dashicons-migrate"></span>
						Import from Clear Map
					</h2>
				</div>
				<div class="settings-card-body">
					<p class="field-description">
						The original Clear Map plugin's data was found on this site. Copy its categories, POIs, boundary shapes, and settings into Clear Map 3.
					</p>
					<ul class="cm3-import-counts" style="margin: 0 0 16px; padding-left: 18px;">
						<li><strong><?php echo esc_html( $category_count ); ?></strong> categories</li>
						<li><strong><?php echo esc_html( $poi_count ); ?></strong> POIs</li>
						<li><strong><?php echo esc_html( $shape_count ); ?></strong> boundary shapes</li>
					</ul>
					<p class="field-description" style="color: #b32d2e;">
						<strong>Warning:</strong> Importing will replace any existing Clear Map 3 categories, POIs, boundary shapes, and API/building settings. This never modifies the original Clear Map plugin's data.
					</p>
					<button type="button" class="button button-secondary" id="cm3-import-v2-btn"
						data-nonce="<?php echo esc_attr( $nonce ); ?>"
						data-confirm="<?php echo esc_attr( $has_existing ? '1' : '0' ); ?>">
						<span class="dashicons dashicons-download"></span>
						Import Now
					</button>
					<span class="spinner" id="cm3-import-v2-spinner"></span>
					<div id="cm3-import-v2-result" style="margin-top: 12px;"></div>
				</div>
			</div>
		</div>
		<script>
		( function ( $ ) {
			$( document ).on( 'click', '#cm3-import-v2-btn', function ( e ) {
				e.preventDefault();

				var $btn     = $( this );
				var $spinner = $( '#cm3-import-v2-spinner' );
				var $result  = $( '#cm3-import-v2-result' );

				if ( '1' === $btn.data( 'confirm' ) && ! window.confirm( 'Clear Map 3 already has POI data. Importing from Clear Map will overwrite your existing Clear Map 3 categories, POIs, boundary shapes, and settings. Continue?' ) ) {
					return;
				}

				$btn.prop( 'disabled', true );
				$spinner.addClass( 'is-active' );
				$result.html( '' );

				$.post( ajaxurl, {
					action: 'clear_map3_import_from_v2',
					nonce: $btn.data( 'nonce' )
				} ).done( function ( response ) {
					if ( response.success ) {
						var c = response.data.counts;
						$result.html( '<p style="color:#00a32a;">Imported ' + c.categories + ' categories, ' + c.pois + ' POIs, ' + c.shapes + ' shapes, ' + c.settings + ' settings. Reload this page to see updated fields.</p>' );
					} else {
						$result.html( '<p style="color:#d63638;">' + ( response.data || 'Import failed.' ) + '</p>' );
					}
				} ).fail( function () {
					$result.html( '<p style="color:#d63638;">Import request failed.</p>' );
				} ).always( function () {
					$btn.prop( 'disabled', false );
					$spinner.removeClass( 'is-active' );
				} );
			} );
		} )( jQuery );
		</script>
		<?php
	}

	/**
	 * AJAX: Copy `clear_map_*` options to `clear_map3_*`.
	 */
	public function ajax_import() {
		check_ajax_referer( self::NONCE_ACTION, 'nonce' );

		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'Unauthorized' );
		}

		if ( ! $this->v2_data_present() ) {
			wp_send_json_error( 'No Clear Map data found to import.' );
		}

		$counts = array(
			'categories' => 0,
			'pois'       => 0,
			'shapes'     => 0,
			'settings'   => 0,
		);

		// Sentinel so we can tell "source option doesn't exist" apart from a
		// legitimately falsey stored value (empty string, 0, empty array).
		$missing = "\0clear_map3_missing\0";

		foreach ( self::$option_map as $source => $destination ) {
			$value = get_option( $source, $missing );

			if ( $missing === $value ) {
				// Source option doesn't exist — don't create an empty target.
				continue;
			}

			update_option( $destination, $value );

			if ( 'clear_map_categories' === $source ) {
				$counts['categories'] = is_array( $value ) ? count( $value ) : 0;
			} elseif ( 'clear_map_pois' === $source ) {
				$counts['pois'] = $this->count_pois( $value );
			} elseif ( 'clear_map_shapes' === $source ) {
				$counts['shapes'] = is_array( $value ) ? count( $value ) : 0;
			} else {
				$counts['settings']++;
			}
		}

		$this->log_import_activity( $counts );

		wp_send_json_success(
			array(
				'message' => 'Import from Clear Map complete.',
				'counts'  => $counts,
			)
		);
	}

	/**
	 * Append an entry to the Clear Map 3 activity log, mirroring the format
	 * used by ClearMap3::log_activity() in the main plugin file.
	 *
	 * @param array $counts Import counts.
	 */
	private function log_import_activity( $counts ) {
		$activities = get_option( 'clear_map3_activity', array() );

		array_unshift(
			$activities,
			array(
				'time'   => current_time( 'M j, Y g:i A' ),
				'action' => sprintf(
					'Imported from Clear Map: %d categories, %d POIs, %d shapes, %d settings',
					$counts['categories'],
					$counts['pois'],
					$counts['shapes'],
					$counts['settings']
				),
			)
		);

		$activities = array_slice( $activities, 0, 20 );

		update_option( 'clear_map3_activity', $activities );
	}
}
