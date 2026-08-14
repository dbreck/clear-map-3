<?php
/**
 * POI List Table
 *
 * Extends WP_List_Table to display POIs in a familiar WordPress admin interface.
 *
 * @package Clear_Map
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Load WP_List_Table if not already loaded.
if ( ! class_exists( 'WP_List_Table' ) ) {
	require_once ABSPATH . 'wp-admin/includes/class-wp-list-table.php';
}

/**
 * Clear_Map3_POI_List_Table class.
 */
class Clear_Map3_POI_List_Table extends WP_List_Table {

	/**
	 * Categories data.
	 *
	 * @var array
	 */
	private $categories = array();

	/**
	 * Constructor.
	 */
	public function __construct() {
		parent::__construct(
			array(
				'singular' => 'poi',
				'plural'   => 'pois',
				'ajax'     => true,
			)
		);

		$this->categories = get_option( 'clear_map3_categories', array() );
	}

	/**
	 * Get columns.
	 *
	 * @return array
	 */
	/**
	 * Whether drag-and-drop reordering is available: the list must be filtered
	 * to a single category, unsearched and unsorted, so the visible row order
	 * maps 1:1 onto the stored clear_map3_pois[category] array order.
	 *
	 * @return bool
	 */
	public static function is_reorder_mode() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- read-only display state.
		$category = isset( $_REQUEST['category_filter'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['category_filter'] ) ) : '';
		$search   = isset( $_REQUEST['s'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['s'] ) ) : '';
		$orderby  = isset( $_REQUEST['orderby'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['orderby'] ) ) : '';
		// phpcs:enable
		return '' !== $category && '' === $search && '' === $orderby;
	}

	public function get_columns() {
		return array(
			'cb'       => '<input type="checkbox" />',
			'reorder'  => '<span class="dashicons dashicons-move" title="' . esc_attr__( 'Drag to reorder', 'clear-map-3' ) . '"></span>',
			'photo'    => __( 'Photo', 'clear-map-3' ),
			'logo'     => __( 'Logo', 'clear-map-3' ),
			'name'     => __( 'Name', 'clear-map-3' ),
			'category' => __( 'Category', 'clear-map-3' ),
			'address'  => __( 'Address', 'clear-map-3' ),
			'status'   => __( 'Status', 'clear-map-3' ),
		);
	}

	/**
	 * Get sortable columns.
	 *
	 * @return array
	 */
	public function get_sortable_columns() {
		return array(
			'name'     => array( 'name', false ),
			'category' => array( 'category', false ),
			'address'  => array( 'address', false ),
		);
	}

	/**
	 * Get bulk actions.
	 *
	 * @return array
	 */
	public function get_bulk_actions() {
		$actions = array(
			'delete' => __( 'Delete', 'clear-map-3' ),
		);

		// Add category change options.
		if ( ! empty( $this->categories ) ) {
			foreach ( $this->categories as $key => $category ) {
				$actions[ 'move_to_' . $key ] = sprintf(
					/* translators: %s: category name */
					__( 'Move to: %s', 'clear-map-3' ),
					$category['name']
				);
			}
		}

		return $actions;
	}

	/**
	 * Prepare items for display.
	 */
	public function prepare_items() {
		$columns  = $this->get_columns();
		$hidden   = array();
		$sortable = $this->get_sortable_columns();

		$this->_column_headers = array( $columns, $hidden, $sortable );

		// Get POIs.
		$pois = $this->get_pois_flat();

		// Handle search.
		$search = isset( $_REQUEST['s'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['s'] ) ) : '';
		if ( ! empty( $search ) ) {
			$pois = array_filter(
				$pois,
				function( $poi ) use ( $search ) {
					$search_lower = strtolower( $search );
					return (
						stripos( $poi['name'], $search_lower ) !== false ||
						stripos( $poi['address'], $search_lower ) !== false ||
						stripos( $poi['description'], $search_lower ) !== false
					);
				}
			);
		}

		// Handle category filter.
		$category_filter = isset( $_REQUEST['category_filter'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['category_filter'] ) ) : '';
		if ( ! empty( $category_filter ) ) {
			$pois = array_filter(
				$pois,
				function( $poi ) use ( $category_filter ) {
					return $poi['category_key'] === $category_filter;
				}
			);
		}

		// Handle sorting. No orderby means stored order — the order POIs render
		// in on the frontend, and the order drag-and-drop reordering edits.
		$orderby = isset( $_REQUEST['orderby'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['orderby'] ) ) : '';
		$order   = isset( $_REQUEST['order'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['order'] ) ) : 'asc';

		if ( '' !== $orderby ) {
			usort(
				$pois,
				function( $a, $b ) use ( $orderby, $order ) {
					$result = 0;

					switch ( $orderby ) {
						case 'name':
							$result = strcasecmp( $a['name'], $b['name'] );
							break;
						case 'category':
							$result = strcasecmp( $a['category_name'], $b['category_name'] );
							break;
						case 'address':
							$result = strcasecmp( $a['address'], $b['address'] );
							break;
					}

					return ( 'asc' === $order ) ? $result : -$result;
				}
			);
		}

		// Pagination. In reorder mode the whole category must be on one page,
		// or a drag couldn't express the full order.
		$per_page     = self::is_reorder_mode()
			? max( 1, count( $pois ) )
			: $this->get_items_per_page( 'clear_map3_pois_per_page', 20 );
		$current_page = $this->get_pagenum();
		$total_items  = count( $pois );

		$this->set_pagination_args(
			array(
				'total_items' => $total_items,
				'per_page'    => $per_page,
				'total_pages' => ceil( $total_items / $per_page ),
			)
		);

		// Slice for current page.
		$pois = array_slice( $pois, ( $current_page - 1 ) * $per_page, $per_page );

		$this->items = $pois;
	}

	/**
	 * Get POIs as flat array with category info.
	 *
	 * @return array
	 */
	private function get_pois_flat() {
		$pois       = get_option( 'clear_map3_pois', array() );
		$flat_pois  = array();

		foreach ( $pois as $category_key => $category_pois ) {
			$category_name  = isset( $this->categories[ $category_key ]['name'] )
				? $this->categories[ $category_key ]['name']
				: ( '_uncategorized' === $category_key ? __( 'No category', 'clear-map-3' ) : $category_key );
			$category_color = isset( $this->categories[ $category_key ]['color'] )
				? $this->categories[ $category_key ]['color']
				: '#999999';

			foreach ( $category_pois as $index => $poi ) {
				$flat_pois[] = array_merge(
					$poi,
					array(
						'category_key'   => $category_key,
						'category_name'  => $category_name,
						'category_color' => $category_color,
						'poi_index'      => $index,
						'unique_id'      => $category_key . '|' . $index,
					)
				);
			}
		}

		return $flat_pois;
	}

	/**
	 * Checkbox column.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_cb( $item ) {
		return sprintf(
			'<input type="checkbox" name="poi_ids[]" value="%s" />',
			esc_attr( $item['unique_id'] )
		);
	}

	/**
	 * Reorder (drag handle) column. Live only in reorder mode; otherwise a
	 * dimmed handle with a tooltip explaining how to enable it.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_reorder( $item ) {
		if ( self::is_reorder_mode() ) {
			return '<span class="poi-drag-handle is-sortable dashicons dashicons-move" title="' . esc_attr__( 'Drag to reorder', 'clear-map-3' ) . '"></span>';
		}

		return '<span class="poi-drag-handle is-disabled dashicons dashicons-move" title="' . esc_attr__( 'To reorder, choose a category in the filter dropdown above and click Filter.', 'clear-map-3' ) . '"></span>';
	}

	/**
	 * Photo column.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_photo( $item ) {
		if ( ! empty( $item['photo'] ) ) {
			return sprintf(
				'<img src="%s" alt="" class="poi-thumbnail" />',
				esc_url( $item['photo'] )
			);
		}

		return '<span class="poi-no-image dashicons dashicons-format-image"></span>';
	}

	/**
	 * Logo column.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_logo( $item ) {
		$logo = isset( $item['logo'] ) ? $item['logo'] : '';

		if ( ! empty( $logo ) ) {
			return sprintf(
				'<img src="%s" alt="" class="poi-thumbnail poi-logo-thumb" />',
				esc_url( $logo )
			);
		}

		return '<span class="poi-no-image dashicons dashicons-store"></span>';
	}

	/**
	 * Name column.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_name( $item ) {
		$actions = array(
			'edit'   => sprintf(
				'<a href="#" class="poi-edit-link" data-poi-id="%s">%s</a>',
				esc_attr( $item['unique_id'] ),
				__( 'Edit', 'clear-map-3' )
			),
			'delete' => sprintf(
				'<a href="#" class="poi-delete-link" data-poi-id="%s">%s</a>',
				esc_attr( $item['unique_id'] ),
				__( 'Delete', 'clear-map-3' )
			),
		);

		return sprintf(
			'<strong><a href="#" class="poi-edit-link row-title" data-poi-id="%s">%s</a></strong>%s',
			esc_attr( $item['unique_id'] ),
			esc_html( $item['name'] ),
			$this->row_actions( $actions )
		);
	}

	/**
	 * Category column.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_category( $item ) {
		return sprintf(
			'<span class="category-badge" style="background-color: %s;">%s</span>',
			esc_attr( $item['category_color'] ),
			esc_html( $item['category_name'] )
		);
	}

	/**
	 * Address column.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_address( $item ) {
		$address = ! empty( $item['address'] ) ? $item['address'] : '—';

		// Truncate long addresses.
		if ( strlen( $address ) > 50 ) {
			$address = substr( $address, 0, 47 ) . '...';
		}

		return esc_html( $address );
	}

	/**
	 * Status column.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	public function column_status( $item ) {
		$icons = array();

		// Has coordinates.
		$has_coords = ! empty( $item['lat'] ) && ! empty( $item['lng'] );
		$icons[]    = sprintf(
			'<span class="status-icon %s" title="%s"><span class="dashicons dashicons-location"></span></span>',
			$has_coords ? 'status-ok' : 'status-missing',
			$has_coords ? __( 'Has coordinates', 'clear-map-3' ) : __( 'Missing coordinates', 'clear-map-3' )
		);

		// Has photo.
		$has_photo = ! empty( $item['photo'] );
		$icons[]   = sprintf(
			'<span class="status-icon %s" title="%s"><span class="dashicons dashicons-format-image"></span></span>',
			$has_photo ? 'status-ok' : 'status-missing',
			$has_photo ? __( 'Has photo', 'clear-map-3' ) : __( 'No photo', 'clear-map-3' )
		);

		// Has logo.
		$has_logo = ! empty( $item['logo'] );
		$icons[]  = sprintf(
			'<span class="status-icon %s" title="%s"><span class="dashicons dashicons-store"></span></span>',
			$has_logo ? 'status-ok' : 'status-missing',
			$has_logo ? __( 'Has logo', 'clear-map-3' ) : __( 'No logo', 'clear-map-3' )
		);

		return '<div class="status-icons">' . implode( '', $icons ) . '</div>';
	}

	/**
	 * Default column handler.
	 *
	 * @param array  $item        POI data.
	 * @param string $column_name Column name.
	 * @return string
	 */
	public function column_default( $item, $column_name ) {
		return isset( $item[ $column_name ] ) ? esc_html( $item[ $column_name ] ) : '';
	}

	/**
	 * Message when no items found.
	 */
	public function no_items() {
		esc_html_e( 'No POIs found.', 'clear-map-3' );
	}

	/**
	 * Extra table navigation.
	 *
	 * @param string $which Top or bottom.
	 */
	protected function extra_tablenav( $which ) {
		if ( 'top' !== $which ) {
			return;
		}
		?>
		<div class="alignleft actions">
			<select name="category_filter" id="filter-by-category">
				<option value=""><?php esc_html_e( 'All Categories', 'clear-map-3' ); ?></option>
				<?php foreach ( $this->categories as $key => $category ) : ?>
					<option value="<?php echo esc_attr( $key ); ?>" <?php selected( isset( $_REQUEST['category_filter'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['category_filter'] ) ) : '', $key ); ?>>
						<?php echo esc_html( $category['name'] ); ?>
					</option>
				<?php endforeach; ?>
				<?php
				// The reserved uncategorized bucket isn't a real category but its
				// POIs still need to be filterable (and thus drag-reorderable).
				$all_pois = get_option( 'clear_map3_pois', array() );
				if ( ! empty( $all_pois['_uncategorized'] ) ) :
					?>
					<option value="_uncategorized" <?php selected( isset( $_REQUEST['category_filter'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['category_filter'] ) ) : '', '_uncategorized' ); ?>>
						<?php esc_html_e( 'No category', 'clear-map-3' ); ?>
					</option>
				<?php endif; ?>
			</select>
			<?php submit_button( __( 'Filter', 'clear-map-3' ), '', 'filter_action', false ); ?>
		</div>
		<div class="alignleft actions">
			<button type="button" class="button" id="export-pois-btn">
				<span class="dashicons dashicons-download" style="vertical-align: middle;"></span>
				<?php esc_html_e( 'Export', 'clear-map-3' ); ?>
			</button>
		</div>
		<div class="alignleft poi-reorder-hint">
			<?php if ( self::is_reorder_mode() ) : ?>
				<span class="description"><?php esc_html_e( 'Drag rows to reorder — the order is saved automatically and drives the map filter panel.', 'clear-map-3' ); ?></span>
			<?php else : ?>
				<span class="description"><?php esc_html_e( 'To reorder POIs, filter to a single category.', 'clear-map-3' ); ?></span>
			<?php endif; ?>
		</div>
		<?php
	}

	/**
	 * Generate row class.
	 *
	 * @param array $item POI data.
	 * @return string
	 */
	protected function get_row_class( $item ) {
		$classes = array();

		if ( empty( $item['lat'] ) || empty( $item['lng'] ) ) {
			$classes[] = 'poi-missing-coords';
		}

		return implode( ' ', $classes );
	}

	/**
	 * Generate single row.
	 *
	 * @param array $item POI data.
	 */
	public function single_row( $item ) {
		$class = $this->get_row_class( $item );
		echo '<tr class="' . esc_attr( $class ) . '" data-poi-id="' . esc_attr( $item['unique_id'] ) . '">';
		$this->single_row_columns( $item );
		echo '</tr>';
	}
}
