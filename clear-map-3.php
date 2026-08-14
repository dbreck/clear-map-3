<?php
/**
 * Plugin Name: Clear Map 3
 * Description: Interactive 3D/satellite map with POI filtering, category management, and a detail panel. Import locations and boundary shapes via KML/KMZ, geocode addresses, and display on customizable Mapbox maps.
 * Version: 3.4.2
 * Author: Danny Breckenridge
 * Plugin URI: https://github.com/dbreck/clear-map-3
 * License: GPL v2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: clear-map-3
 */

// Prevent direct access
if (!defined('ABSPATH')) {
    exit;
}

// Define plugin constants
define('CLEAR_MAP3_VERSION', '3.4.2');
define('CLEAR_MAP3_PLUGIN_URL', plugin_dir_url(__FILE__));
define('CLEAR_MAP3_PLUGIN_PATH', plugin_dir_path(__FILE__));

// Load GitHub updater for automatic updates
require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-github-updater.php';

// Initialize GitHub updater
if (is_admin()) {
    new Clear_Map3_GitHub_Updater(__FILE__);
}

class ClearMap3 {

    public function __construct() {
        add_action('plugins_loaded', array($this, 'init'));
        add_action('wp_ajax_clear_map3_geocode_cache', array($this, 'clear_geocode_cache'));
        add_action('wp_ajax_clear_map3_clear_all_pois', array($this, 'clear_all_pois'));
        add_action('wp_ajax_clear_map3_import_kml_pois', array($this, 'handle_kml_import'));
        add_action('wp_ajax_clear_map3_save_imported_pois', array($this, 'save_imported_pois'));
        add_action('wp_ajax_clear_map3_run_geocoding', array($this, 'run_manual_geocoding'));

        // POI management AJAX endpoints.
        add_action('wp_ajax_clear_map3_get_poi', array($this, 'ajax_get_poi'));
        add_action('wp_ajax_clear_map3_save_poi', array($this, 'ajax_save_poi'));
        add_action('wp_ajax_clear_map3_delete_poi', array($this, 'ajax_delete_poi'));
        add_action('wp_ajax_clear_map3_geocode_poi', array($this, 'ajax_geocode_poi'));
        add_action('wp_ajax_clear_map3_bulk_action', array($this, 'ajax_bulk_action'));
        add_action('wp_ajax_clear_map3_reorder_pois', array($this, 'ajax_reorder_pois'));
        add_action('wp_ajax_clear_map3_export_pois', array($this, 'ajax_export_pois'));

        // Category management AJAX endpoints.
        add_action('wp_ajax_clear_map3_save_category', array($this, 'ajax_save_category'));
        add_action('wp_ajax_clear_map3_delete_category', array($this, 'ajax_delete_category'));
        add_action('wp_ajax_clear_map3_reorder_categories', array($this, 'ajax_reorder_categories'));

        // Shape (boundary) management AJAX endpoints.
        add_action('wp_ajax_clear_map3_save_shape', array($this, 'ajax_save_shape'));
        add_action('wp_ajax_clear_map3_save_drawn_shape', array($this, 'ajax_save_drawn_shape'));
        add_action('wp_ajax_clear_map3_delete_shape', array($this, 'ajax_delete_shape'));

        register_activation_hook(__FILE__, array($this, 'activate'));
        register_deactivation_hook(__FILE__, array($this, 'deactivate'));
    }

    public function init() {
        $this->load_dependencies();
        $this->init_components();
    }

    private function load_dependencies() {
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-admin.php';
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-frontend.php';
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-map-renderer.php';
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-api-handler.php';
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-assets.php';
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-kml-parser.php';
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-wpbakery.php';
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-importer.php';
    }

    private function init_components() {
        new Clear_Map3_Admin();
        new Clear_Map3_Frontend();
        new Clear_Map3_Assets();
        new Clear_Map3_WPBakery();
        new Clear_Map3_Importer();
    }
    
    public function clear_geocode_cache() {
        check_ajax_referer('clear_map3_geocode_cache', 'nonce');
        
        if (!current_user_can('manage_options')) {
            wp_die('Unauthorized');
        }
        
        $api_handler = new Clear_Map3_API_Handler();
        $api_handler->clear_geocode_cache();
        
        // Log activity
        $this->log_activity('Geocode cache cleared');
        
        wp_send_json_success('Cache cleared');
    }
    
    public function handle_kml_import() {
        check_ajax_referer('clear_map3_import_kml_pois', 'nonce');
        
        if (!current_user_can('manage_options')) {
            wp_send_json_error('Unauthorized');
        }
        
        if (!isset($_FILES['kml_file'])) {
            wp_send_json_error('No file uploaded');
        }
        
        $file = $_FILES['kml_file'];
        
        if ($file['error'] !== UPLOAD_ERR_OK) {
            wp_send_json_error('File upload error: ' . $file['error']);
        }
        
        $kml_parser = new Clear_Map3_KML_Parser();
        $parsed_data = $kml_parser->parse($file['tmp_name'], $file['name']);

        if (is_wp_error($parsed_data)) {
            wp_send_json_error($parsed_data->get_error_message());
        }

        // Store the parsed data temporarily
        set_transient('clear_map3_import_data', $parsed_data, HOUR_IN_SECONDS);
        
        $categories_text = '';
        if (isset($parsed_data['categories']) && !empty($parsed_data['categories'])) {
            $categories_text = ' in ' . count($parsed_data['categories']) . ' categories';
        }

        $shapes_text = '';
        if (!empty($parsed_data['shapes'])) {
            $shapes_text = ', ' . count($parsed_data['shapes']) . ' shapes';
        }

        $this->log_activity('KML file parsed: ' . $parsed_data['total'] . ' POIs found' . $categories_text . $shapes_text);
        
        wp_send_json_success($parsed_data);
    }
    
    public function clear_all_pois() {
        check_ajax_referer('clear_map3_clear_all_pois', 'nonce');
        
        if (!current_user_can('manage_options')) {
            wp_send_json_error('Unauthorized');
        }
        
        // Get current data for logging
        $current_pois = get_option('clear_map3_pois', array());
        $current_categories = get_option('clear_map3_categories', array());
        
        $total_pois = 0;
        foreach ($current_pois as $category_pois) {
            $total_pois += count($category_pois);
        }
        
        // Clear all POIs and categories
        update_option('clear_map3_pois', array());
        update_option('clear_map3_categories', array());
        
        // Clear geocode cache as well
        $api_handler = new Clear_Map3_API_Handler();
        $api_handler->clear_geocode_cache();
        
        $this->log_activity("All POIs cleared: Removed $total_pois POIs across " . count($current_categories) . " categories");
        
        wp_send_json_success(array(
            'message' => "Successfully cleared $total_pois POIs and " . count($current_categories) . " categories.",
            'cleared_pois' => $total_pois,
            'cleared_categories' => count($current_categories)
        ));
    }
    
    public function save_imported_pois() {
        check_ajax_referer('clear_map3_import_kml_pois', 'nonce');
        
        if (!current_user_can('manage_options')) {
            wp_send_json_error('Unauthorized');
        }
        
        $import_data = get_transient('clear_map3_import_data');
        if (!$import_data) {
            wp_send_json_error('Import data not found. Please try importing again.');
        }
        
        $category_assignments = $_POST['category_assignments'] ?? array();
        $replace_existing = ($_POST['replace_existing'] ?? 'false') === 'true';

        // Optional selections from the import preview. When present, only the
        // checked items are imported. Absent = import everything (back-compat).
        $selected_pois = null;
        if (isset($_POST['selected_pois'])) {
            $decoded = json_decode(wp_unslash($_POST['selected_pois']), true);
            if (is_array($decoded)) {
                $selected_pois = array();
                foreach ($decoded as $cat => $indices) {
                    $selected_pois[$cat] = array_map('intval', (array) $indices);
                }
            }
        }
        $selected_shapes = null;
        if (isset($_POST['selected_shapes'])) {
            $decoded = json_decode(wp_unslash($_POST['selected_shapes']), true);
            if (is_array($decoded)) {
                $selected_shapes = array_map('intval', $decoded);
            }
        }

        $existing_categories = get_option('clear_map3_categories', array());
        $new_categories = $existing_categories;

        // Organize POIs by category
        $new_pois = array();
        $processed_count = 0;
        $import_stats = array(
            'total_processed' => 0,
            'with_kml_coordinates' => 0,
            'needs_geocoding' => 0,
            'coordinate_sources' => array()
        );
        
        // Use the organized POI data if available (auto-categorized)
        if (isset($import_data['pois_by_category']) && !empty($import_data['pois_by_category'])) {
            // POIs are already organized by category from KML folders
            foreach ($import_data['pois_by_category'] as $category => $pois) {
                foreach ($pois as $poi_index => $poi) {
                    // Skip POIs the user unchecked in the import preview.
                    if (is_array($selected_pois) &&
                        (!isset($selected_pois[$category]) || !in_array($poi_index, $selected_pois[$category], true))) {
                        continue;
                    }
                    if (!isset($new_pois[$category])) {
                        $new_pois[$category] = array();
                    }
                    $new_pois[$category][] = $poi;
                    $processed_count++;
                    $import_stats['total_processed']++;
                    
                    // Track coordinate sources
                    $source = $poi['coordinate_source'] ?? 'unknown';
                    if (!isset($import_stats['coordinate_sources'][$source])) {
                        $import_stats['coordinate_sources'][$source] = 0;
                    }
                    $import_stats['coordinate_sources'][$source]++;
                    
                    if ($poi['lat'] && $poi['lng']) {
                        $import_stats['with_kml_coordinates']++;
                    } else {
                        $import_stats['needs_geocoding']++;
                    }
                }
            }
        } else {
            // Fall back to manual assignment (legacy behavior)
            foreach ($import_data['pois'] as $index => $poi) {
                $category = $category_assignments[$index] ?? 'general';
                
                // Ensure category exists
                if (!isset($new_categories[$category])) {
                    $category = 'general';
                }
                
                if (!isset($new_pois[$category])) {
                    $new_pois[$category] = array();
                }
                
                $new_pois[$category][] = $poi;
                $processed_count++;
                $import_stats['total_processed']++;
                
                // Track coordinate sources
                $source = $poi['coordinate_source'] ?? 'unknown';
                if (!isset($import_stats['coordinate_sources'][$source])) {
                    $import_stats['coordinate_sources'][$source] = 0;
                }
                $import_stats['coordinate_sources'][$source]++;
                
                if ($poi['lat'] && $poi['lng']) {
                    $import_stats['with_kml_coordinates']++;
                } else {
                    $import_stats['needs_geocoding']++;
                }
            }
        }
        
        // Create categories only for categories that actually received POIs,
        // so unchecked preview groups don't leave empty categories behind.
        if (isset($import_data['category_names'])) {
            foreach ($import_data['category_names'] as $key => $name) {
                if (isset($new_pois[$key]) && !isset($new_categories[$key])) {
                    $new_categories[$key] = array(
                        'name' => $name,
                        'color' => $this->generate_category_color($key)
                    );
                }
            }
        }
        update_option('clear_map3_categories', $new_categories);

        $action = 'added';

        // Only touch POI storage when POIs were actually imported — a
        // shapes-only import must not wipe or modify existing POIs.
        if ($processed_count > 0) {
            // Check if POIs need forward geocoding (address → coordinates) or reverse geocoding (coordinates → address)
            $needs_forward_geocoding = false;
            $needs_reverse_geocoding = false;

            foreach ($new_pois as $category => $pois) {
                foreach ($pois as $poi) {
                    // Need forward geocoding if we have address but no coordinates
                    if (!empty($poi['address']) && (empty($poi['lat']) || empty($poi['lng']))) {
                        $needs_forward_geocoding = true;
                    }
                    // Need reverse geocoding if we have coordinates but no address
                    if (!empty($poi['lat']) && !empty($poi['lng']) && empty($poi['address'])) {
                        $needs_reverse_geocoding = true;
                    }
                }
            }

            $api_handler = new Clear_Map3_API_Handler();

            // Run forward geocoding if needed
            if ($needs_forward_geocoding) {
                $geocoding_result = $api_handler->geocode_pois($new_pois);
                if (isset($geocoding_result['pois'])) {
                    $new_pois = $geocoding_result['pois'];
                    $import_stats['forward_geocoding_stats'] = $geocoding_result['stats'];
                }
            }

            // Run reverse geocoding if needed
            if ($needs_reverse_geocoding) {
                $reverse_result = $api_handler->reverse_geocode_pois($new_pois);
                if (isset($reverse_result['pois'])) {
                    $new_pois = $reverse_result['pois'];
                    $import_stats['reverse_geocoding_stats'] = $reverse_result['stats'];
                }
            }

            // Save POIs
            if ($replace_existing) {
                update_option('clear_map3_pois', $new_pois);
                $action = 'replaced all POIs with';
            } else {
                $existing_pois = get_option('clear_map3_pois', array());
                foreach ($new_pois as $category => $pois) {
                    if (!isset($existing_pois[$category])) {
                        $existing_pois[$category] = array();
                    }
                    $existing_pois[$category] = array_merge($existing_pois[$category], $pois);
                }
                update_option('clear_map3_pois', $existing_pois);
                $action = 'added';
            }
        }

        // Save imported shapes (boundaries). Shapes merge by name: re-importing
        // a boundary updates its geometry but keeps its styling.
        $shapes_imported = 0;
        if (!empty($import_data['shapes'])) {
            $existing_shapes = get_option('clear_map3_shapes', array());
            $palette = array('#E14A13', '#335439', '#2E6F8E', '#8E4A2E', '#5B3A6B', '#B0722A', '#2E8E5B', '#8E2E4A');
            $palette_index = count($existing_shapes);

            foreach ($import_data['shapes'] as $shape_index => $shape) {
                if (is_array($selected_shapes) && !in_array($shape_index, $selected_shapes, true)) {
                    continue;
                }

                $existing_id = null;
                foreach ($existing_shapes as $id => $existing) {
                    if (strcasecmp($existing['name'], $shape['name']) === 0) {
                        $existing_id = $id;
                        break;
                    }
                }

                if ($existing_id) {
                    $existing_shapes[$existing_id]['geometry'] = $shape['geometry'];
                } else {
                    $base_id = sanitize_key(str_replace(' ', '_', strtolower($shape['name'])));
                    if ('' === $base_id) {
                        $base_id = 'shape';
                    }
                    $id = $base_id;
                    $counter = 1;
                    while (isset($existing_shapes[$id])) {
                        $id = $base_id . '_' . $counter;
                        $counter++;
                    }

                    $existing_shapes[$id] = array(
                        'name'         => $shape['name'],
                        'geometry'     => $shape['geometry'],
                        'color'        => $palette[$palette_index % count($palette)],
                        'line_width'   => 2.5,
                        'fill'         => '1',
                        'fill_opacity' => 0.12,
                        'visible'      => '1',
                    );
                    $palette_index++;
                }
                $shapes_imported++;
            }

            if ($shapes_imported > 0) {
                update_option('clear_map3_shapes', $existing_shapes);
            }
        }

        // Clear the temporary data
        delete_transient('clear_map3_import_data');

        // Create detailed log message
        $log_message = "Import: $action $processed_count POIs across " . count($new_pois) . " categories";
        if ($shapes_imported > 0) {
            $log_message .= ", $shapes_imported shapes";
        }
        if (!empty($import_stats['coordinate_sources'])) {
            $source_details = array();
            foreach ($import_stats['coordinate_sources'] as $source => $count) {
                $source_details[] = "$count from $source";
            }
            $log_message .= ' (' . implode(', ', $source_details) . ')';
        }

        $this->log_activity($log_message);

        $message_parts = array();
        if ($processed_count > 0) {
            $message_parts[] = "$action $processed_count POIs across " . count($new_pois) . " categories";
        }
        if ($shapes_imported > 0) {
            $message_parts[] = "imported $shapes_imported boundary shape" . (1 === $shapes_imported ? '' : 's');
        }
        if (empty($message_parts)) {
            $message_parts[] = 'nothing selected — no changes made';
        }

        wp_send_json_success(array(
            'imported' => $processed_count,
            'shapes_imported' => $shapes_imported,
            'categories' => array_keys($new_pois),
            'action' => $action,
            'message' => 'Successfully ' . implode(' and ', $message_parts) . '!',
            'import_stats' => $import_stats
        ));
    }
    
    private function generate_category_color($category_key) {
        // Generate consistent colors for categories
        $colors = array(
            'parks' => '#4CAF50',
            'restaurants' => '#D4A574', 
            'transportation' => '#2196F3',
            'education' => '#9C27B0',
            'shopping' => '#A68B5B',
            'arts_culture' => '#8B7355',
            'fitness' => '#6B5B73',
            'services' => '#9B8B6B',
            'entertainment' => '#E91E63',
            'healthcare' => '#FF5722'
        );
        
        if (isset($colors[$category_key])) {
            return $colors[$category_key];
        }
        
        // Generate a color based on the category name
        $hash = md5($category_key);
        $r = hexdec(substr($hash, 0, 2));
        $g = hexdec(substr($hash, 2, 2));
        $b = hexdec(substr($hash, 4, 2));
        
        // Ensure the color is not too light or too dark
        $r = max(80, min(200, $r));
        $g = max(80, min(200, $g));
        $b = max(80, min(200, $b));
        
        return sprintf('#%02x%02x%02x', $r, $g, $b);
    }
    
    public function activate() {
        $this->create_default_data();
        flush_rewrite_rules();
    }
    
    public function deactivate() {
        flush_rewrite_rules();
    }

    private function create_default_data() {
        // Set default options
        add_option('clear_map3_mapbox_token', '');
        add_option('clear_map3_google_api_key', '');
        add_option('clear_map3_cluster_distance', 50);
        add_option('clear_map3_cluster_min_points', 3);
        add_option('clear_map3_zoom_threshold', 15);
        add_option('clear_map3_show_subway_lines', 0);
        add_option('clear_map3_activity', array());

        // Start with empty categories - will be created during KML import
        add_option('clear_map3_categories', array());

        // Start with empty POIs - to be imported from KML
        add_option('clear_map3_pois', array());

        $this->log_activity('Plugin activated');
    }
    
    private function log_activity($action) {
        $activities = get_option('clear_map3_activity', array());

        // Add new activity
        array_unshift($activities, array(
            'time' => current_time('M j, Y g:i A'),
            'action' => $action
        ));

        // Keep only last 20 activities
        $activities = array_slice($activities, 0, 20);

        update_option('clear_map3_activity', $activities);
    }

    public function run_manual_geocoding() {
        check_ajax_referer('clear_map3_run_geocoding', 'nonce');

        if (!current_user_can('manage_options')) {
            wp_send_json_error('Unauthorized');
        }

        // Get all POIs
        $pois = get_option('clear_map3_pois', array());

        if (empty($pois)) {
            wp_send_json_error('No POIs found to geocode');
        }

        // Run reverse geocoding on POIs that have coordinates but no addresses
        $api_handler = new Clear_Map3_API_Handler();
        $result = $api_handler->reverse_geocode_pois($pois);

        if (isset($result['pois'])) {
            // Save reverse geocoded POIs
            update_option('clear_map3_pois', $result['pois']);

            $stats = $result['stats'];
            $message = sprintf(
                'Reverse geocoding complete: %d total POIs, %d already had addresses, %d successfully reverse geocoded, %d failed',
                $stats['total_processed'],
                $stats['already_had_addresses'],
                $stats['successfully_reverse_geocoded'],
                $stats['failed_reverse_geocoding']
            );

            $this->log_activity($message);

            wp_send_json_success(array(
                'message' => $message,
                'stats' => $stats
            ));
        } else {
            wp_send_json_error('Reverse geocoding failed');
        }
    }

    /**
     * AJAX: Get single POI data.
     */
    public function ajax_get_poi() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $poi_id = isset( $_POST['poi_id'] ) ? sanitize_text_field( wp_unslash( $_POST['poi_id'] ) ) : '';

        if ( empty( $poi_id ) ) {
            wp_send_json_error( 'POI ID is required' );
        }

        // Parse unique_id format: category_key|index.
        $parts = explode( '|', $poi_id );
        if ( count( $parts ) !== 2 ) {
            wp_send_json_error( 'Invalid POI ID format' );
        }

        $category_key = $parts[0];
        $index        = intval( $parts[1] );

        $pois = get_option( 'clear_map3_pois', array() );

        if ( ! isset( $pois[ $category_key ][ $index ] ) ) {
            wp_send_json_error( 'POI not found' );
        }

        $poi               = $pois[ $category_key ][ $index ];
        $poi['category']   = $category_key;
        $poi['poi_index']  = $index;
        $poi['unique_id']  = $poi_id;

        wp_send_json_success( $poi );
    }

    /**
     * AJAX: Save single POI.
     */
    public function ajax_save_poi() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $poi_id       = isset( $_POST['poi_id'] ) ? sanitize_text_field( wp_unslash( $_POST['poi_id'] ) ) : '';
        $new_category = isset( $_POST['category'] ) ? sanitize_text_field( wp_unslash( $_POST['category'] ) ) : '';
        $is_new       = isset( $_POST['is_new'] ) && 'true' === $_POST['is_new'];

        // Per-POI marker shape: one of the global shape names, or '' for
        // "use the map's POI Marker Shape setting". Must match CM3_SHAPES in
        // assets/js/map.js and $allowed_markers in class-map-renderer.php.
        $allowed_markers = array( 'circle', 'pin', 'building', 'house', 'star', 'flag', 'golfball' );
        $marker_raw      = isset( $_POST['marker'] ) ? sanitize_text_field( wp_unslash( $_POST['marker'] ) ) : '';
        $marker          = in_array( $marker_raw, $allowed_markers, true ) ? $marker_raw : '';

        // Custom map icon: width only means anything when an icon URL is set.
        $icon = isset( $_POST['icon'] ) ? esc_url_raw( wp_unslash( $_POST['icon'] ) ) : '';
        if ( '' !== $icon ) {
            $icon_width_raw = isset( $_POST['icon_width'] ) ? intval( $_POST['icon_width'] ) : 0;
            $icon_width     = $icon_width_raw > 0 ? max( 12, min( 120, $icon_width_raw ) ) : 32;
        } else {
            $icon_width = '';
        }

        // Sanitize POI data.
        $poi_data = array(
            'name'               => isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '',
            'address'            => isset( $_POST['address'] ) ? sanitize_text_field( wp_unslash( $_POST['address'] ) ) : '',
            'description'        => isset( $_POST['description'] ) ? sanitize_textarea_field( wp_unslash( $_POST['description'] ) ) : '',
            'website'            => isset( $_POST['website'] ) ? esc_url_raw( wp_unslash( $_POST['website'] ) ) : '',
            'photo'              => isset( $_POST['photo'] ) ? esc_url_raw( wp_unslash( $_POST['photo'] ) ) : '',
            'logo'               => isset( $_POST['logo'] ) ? esc_url_raw( wp_unslash( $_POST['logo'] ) ) : '',
            'icon'               => $icon,
            'icon_width'         => $icon_width,
            'marker'             => $marker,
            'lat'                => isset( $_POST['lat'] ) ? floatval( $_POST['lat'] ) : '',
            'lng'                => isset( $_POST['lng'] ) ? floatval( $_POST['lng'] ) : '',
            // Camera bearing when flying to this POI; '' = leave rotation alone.
            'heading'            => ( isset( $_POST['heading'] ) && '' !== trim( wp_unslash( $_POST['heading'] ) ) )
                ? (string) max( 0, min( 359.99, floatval( $_POST['heading'] ) ) )
                : '',
            // Exact camera zoom when flying to this POI; '' = use the map's poi_zoom setting.
            'zoom'               => ( isset( $_POST['zoom'] ) && '' !== trim( wp_unslash( $_POST['zoom'] ) ) )
                ? (string) max( 0, min( 22, floatval( $_POST['zoom'] ) ) )
                : '',
            'coordinate_source'  => isset( $_POST['coordinate_source'] ) ? sanitize_text_field( wp_unslash( $_POST['coordinate_source'] ) ) : '',
            'needs_geocoding'    => isset( $_POST['needs_geocoding'] ) ? sanitize_text_field( wp_unslash( $_POST['needs_geocoding'] ) ) : '',
            'reverse_geocoded'   => isset( $_POST['reverse_geocoded'] ) ? sanitize_text_field( wp_unslash( $_POST['reverse_geocoded'] ) ) : '',
            'geocoded_address'   => isset( $_POST['geocoded_address'] ) ? sanitize_text_field( wp_unslash( $_POST['geocoded_address'] ) ) : '',
            'geocoding_precision'=> isset( $_POST['geocoding_precision'] ) ? sanitize_text_field( wp_unslash( $_POST['geocoding_precision'] ) ) : '',
            'address_override'   => isset( $_POST['address_override'] ) && '1' === $_POST['address_override'] ? '1' : '',
            'gallery'            => isset( $_POST['gallery'] ) ? $this->sanitize_gallery_urls( wp_unslash( $_POST['gallery'] ) ) : array(),
        );

        // Validate required fields.
        if ( empty( $poi_data['name'] ) ) {
            wp_send_json_error( 'POI name is required' );
        }

        // A POI may have no category: it's stored under the reserved
        // '_uncategorized' bucket (generated category keys can never start
        // with an underscore, so this can't collide). Uncategorized POIs
        // always render on the map and never appear in the filter panel.
        if ( empty( $new_category ) ) {
            $new_category = '_uncategorized';
        }

        $pois       = get_option( 'clear_map3_pois', array() );
        $categories = get_option( 'clear_map3_categories', array() );

        // Verify category exists (the reserved bucket is always valid).
        if ( '_uncategorized' !== $new_category && ! isset( $categories[ $new_category ] ) ) {
            wp_send_json_error( 'Invalid category' );
        }

        // Ensure category array exists.
        if ( ! isset( $pois[ $new_category ] ) ) {
            $pois[ $new_category ] = array();
        }

        // If the address is overridden, trust the manually-entered coordinates
        // and never geocode this POI on save.
        if ( '1' === $poi_data['address_override'] ) {
            $poi_data['coordinate_source'] = 'manual';
            $poi_data['needs_geocoding']   = '';
        }

        if ( $is_new ) {
            // Geocode new POI if it has an address but no coordinates (unless overridden).
            if ( empty( $poi_data['address_override'] ) && ! empty( $poi_data['address'] ) && ( empty( $poi_data['lat'] ) || empty( $poi_data['lng'] ) ) ) {
                $poi_data = $this->geocode_poi_data( $poi_data );
            }

            // Add new POI.
            $pois[ $new_category ][] = $poi_data;
            $new_index               = count( $pois[ $new_category ] ) - 1;
            $this->log_activity( 'POI added: ' . $poi_data['name'] . ' to ' . ( $categories[ $new_category ]['name'] ?? 'No category' ) );

            update_option( 'clear_map3_pois', $pois );

            wp_send_json_success(
                array(
                    'message'   => 'POI added successfully',
                    'poi_id'    => $new_category . '|' . $new_index,
                    'action'    => 'added',
                )
            );
        } else {
            // Update existing POI.
            $parts = explode( '|', $poi_id );
            if ( count( $parts ) !== 2 ) {
                wp_send_json_error( 'Invalid POI ID format' );
            }

            $old_category = $parts[0];
            $old_index    = intval( $parts[1] );

            if ( ! isset( $pois[ $old_category ][ $old_index ] ) ) {
                wp_send_json_error( 'POI not found' );
            }

            // Re-geocode if address changed.
            $old_address = trim( $pois[ $old_category ][ $old_index ]['address'] ?? '' );
            $new_address = trim( $poi_data['address'] ?? '' );

            if ( empty( $poi_data['address_override'] ) && ! empty( $new_address ) && $new_address !== $old_address ) {
                $poi_data = $this->geocode_poi_data( $poi_data );
            }

            // Check if category changed.
            if ( $old_category !== $new_category ) {
                // Remove from old category.
                array_splice( $pois[ $old_category ], $old_index, 1 );

                // Add to new category.
                $pois[ $new_category ][] = $poi_data;
                $new_index               = count( $pois[ $new_category ] ) - 1;

                $this->log_activity( 'POI moved: ' . $poi_data['name'] . ' from ' . ( $categories[ $old_category ]['name'] ?? 'No category' ) . ' to ' . ( $categories[ $new_category ]['name'] ?? 'No category' ) );

                update_option( 'clear_map3_pois', $pois );

                wp_send_json_success(
                    array(
                        'message'   => 'POI updated and moved successfully',
                        'poi_id'    => $new_category . '|' . $new_index,
                        'action'    => 'moved',
                    )
                );
            } else {
                // Update in place.
                $pois[ $old_category ][ $old_index ] = $poi_data;

                $this->log_activity( 'POI updated: ' . $poi_data['name'] );

                update_option( 'clear_map3_pois', $pois );

                wp_send_json_success(
                    array(
                        'message'   => 'POI updated successfully',
                        'poi_id'    => $poi_id,
                        'action'    => 'updated',
                    )
                );
            }
        }
    }

    /**
     * Decode and sanitize a JSON-encoded array of gallery image URLs.
     *
     * @param string $raw_json Raw (unslashed) JSON string from POST.
     * @return array Sanitized list of image URLs.
     */
    private function sanitize_gallery_urls( $raw_json ) {
        $decoded = json_decode( $raw_json, true );

        if ( ! is_array( $decoded ) ) {
            return array();
        }

        $urls = array();
        foreach ( $decoded as $url ) {
            $url = esc_url_raw( $url );
            if ( ! empty( $url ) ) {
                $urls[] = $url;
            }
        }

        return array_values( $urls );
    }

    /**
     * Forward-geocode a POI's address and update its coordinate fields.
     *
     * @param array $poi_data POI data array.
     * @return array Updated POI data with geocoded coordinates.
     */
    private function geocode_poi_data( $poi_data ) {
        $api_handler = new Clear_Map3_API_Handler();
        $result      = $api_handler->geocode_address( $poi_data['address'], $poi_data['name'] );

        if ( $result && ! isset( $result['error'] ) ) {
            $poi_data['lat']                = $result['lat'];
            $poi_data['lng']                = $result['lng'];
            $poi_data['coordinate_source']  = 'geocoded';
            $poi_data['geocoded_address']    = $result['formatted_address'] ?? '';
            $poi_data['geocoding_precision'] = $result['precision'] ?? '';
            $poi_data['needs_geocoding']     = '';
        } else {
            error_log( 'Clear Map: Failed to geocode on save for ' . $poi_data['name'] . ': ' . ( $result['message'] ?? 'Unknown error' ) );
        }

        return $poi_data;
    }

    /**
     * AJAX: Geocode a single POI address and return coordinates.
     */
    public function ajax_geocode_poi() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $address = isset( $_POST['address'] ) ? sanitize_text_field( wp_unslash( $_POST['address'] ) ) : '';
        $name    = isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '';

        if ( empty( $address ) ) {
            wp_send_json_error( 'Address is required' );
        }

        $api_handler = new Clear_Map3_API_Handler();
        $result      = $api_handler->geocode_address( $address, $name );

        if ( $result && ! isset( $result['error'] ) ) {
            wp_send_json_success(
                array(
                    'lat'               => $result['lat'],
                    'lng'               => $result['lng'],
                    'formatted_address' => $result['formatted_address'] ?? '',
                    'precision'         => $result['precision'] ?? '',
                    'source'            => $result['source'] ?? '',
                )
            );
        } else {
            wp_send_json_error( $result['message'] ?? 'Geocoding failed' );
        }
    }

    /**
     * AJAX: Delete single POI.
     */
    public function ajax_delete_poi() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $poi_id = isset( $_POST['poi_id'] ) ? sanitize_text_field( wp_unslash( $_POST['poi_id'] ) ) : '';

        if ( empty( $poi_id ) ) {
            wp_send_json_error( 'POI ID is required' );
        }

        $parts = explode( '|', $poi_id );
        if ( count( $parts ) !== 2 ) {
            wp_send_json_error( 'Invalid POI ID format' );
        }

        $category_key = $parts[0];
        $index        = intval( $parts[1] );

        $pois = get_option( 'clear_map3_pois', array() );

        if ( ! isset( $pois[ $category_key ][ $index ] ) ) {
            wp_send_json_error( 'POI not found' );
        }

        $poi_name = $pois[ $category_key ][ $index ]['name'];

        // Remove POI.
        array_splice( $pois[ $category_key ], $index, 1 );

        update_option( 'clear_map3_pois', $pois );

        $this->log_activity( 'POI deleted: ' . $poi_name );

        wp_send_json_success(
            array(
                'message' => 'POI deleted successfully',
            )
        );
    }

    /**
     * AJAX: Bulk action on POIs.
     */
    public function ajax_bulk_action() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $action  = isset( $_POST['bulk_action'] ) ? sanitize_text_field( wp_unslash( $_POST['bulk_action'] ) ) : '';
        $poi_ids = isset( $_POST['poi_ids'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['poi_ids'] ) ) : array();

        if ( empty( $action ) ) {
            wp_send_json_error( 'Action is required' );
        }

        if ( empty( $poi_ids ) ) {
            wp_send_json_error( 'No POIs selected' );
        }

        $pois       = get_option( 'clear_map3_pois', array() );
        $categories = get_option( 'clear_map3_categories', array() );
        $count      = 0;

        if ( 'delete' === $action ) {
            // Sort by index descending within each category to avoid index shift issues.
            $grouped = array();
            foreach ( $poi_ids as $poi_id ) {
                $parts = explode( '|', $poi_id );
                if ( count( $parts ) === 2 ) {
                    $cat   = $parts[0];
                    $idx   = intval( $parts[1] );
                    if ( ! isset( $grouped[ $cat ] ) ) {
                        $grouped[ $cat ] = array();
                    }
                    $grouped[ $cat ][] = $idx;
                }
            }

            foreach ( $grouped as $cat => $indices ) {
                rsort( $indices ); // Delete from highest index first.
                foreach ( $indices as $idx ) {
                    if ( isset( $pois[ $cat ][ $idx ] ) ) {
                        array_splice( $pois[ $cat ], $idx, 1 );
                        $count++;
                    }
                }
            }

            update_option( 'clear_map3_pois', $pois );
            $this->log_activity( "Bulk deleted $count POIs" );

            wp_send_json_success(
                array(
                    'message' => sprintf( '%d POI(s) deleted successfully', $count ),
                    'count'   => $count,
                )
            );
        } elseif ( strpos( $action, 'move_to_' ) === 0 ) {
            // Move to category.
            $target_category = str_replace( 'move_to_', '', $action );

            if ( ! isset( $categories[ $target_category ] ) ) {
                wp_send_json_error( 'Invalid target category' );
            }

            if ( ! isset( $pois[ $target_category ] ) ) {
                $pois[ $target_category ] = array();
            }

            // Group by category and sort indices descending.
            $grouped = array();
            foreach ( $poi_ids as $poi_id ) {
                $parts = explode( '|', $poi_id );
                if ( count( $parts ) === 2 ) {
                    $cat   = $parts[0];
                    $idx   = intval( $parts[1] );
                    if ( ! isset( $grouped[ $cat ] ) ) {
                        $grouped[ $cat ] = array();
                    }
                    $grouped[ $cat ][] = $idx;
                }
            }

            foreach ( $grouped as $cat => $indices ) {
                if ( $cat === $target_category ) {
                    continue; // Skip POIs already in target category.
                }

                rsort( $indices );
                foreach ( $indices as $idx ) {
                    if ( isset( $pois[ $cat ][ $idx ] ) ) {
                        $poi_data = $pois[ $cat ][ $idx ];
                        $pois[ $target_category ][] = $poi_data;
                        array_splice( $pois[ $cat ], $idx, 1 );
                        $count++;
                    }
                }
            }

            update_option( 'clear_map3_pois', $pois );
            $this->log_activity( "Bulk moved $count POIs to " . $categories[ $target_category ]['name'] );

            wp_send_json_success(
                array(
                    'message' => sprintf( '%d POI(s) moved to %s', $count, $categories[ $target_category ]['name'] ),
                    'count'   => $count,
                )
            );
        } else {
            wp_send_json_error( 'Unknown action' );
        }
    }

    /**
     * AJAX: Export POIs.
     */
    public function ajax_export_pois() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $format  = isset( $_POST['format'] ) ? sanitize_text_field( wp_unslash( $_POST['format'] ) ) : 'csv';
        $poi_ids = isset( $_POST['poi_ids'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['poi_ids'] ) ) : array();

        $pois       = get_option( 'clear_map3_pois', array() );
        $categories = get_option( 'clear_map3_categories', array() );

        // Flatten POIs.
        $export_data = array();
        foreach ( $pois as $cat_key => $cat_pois ) {
            $cat_name = isset( $categories[ $cat_key ]['name'] ) ? $categories[ $cat_key ]['name'] : $cat_key;

            foreach ( $cat_pois as $idx => $poi ) {
                $unique_id = $cat_key . '|' . $idx;

                // If specific POIs selected, filter.
                if ( ! empty( $poi_ids ) && ! in_array( $unique_id, $poi_ids, true ) ) {
                    continue;
                }

                $export_data[] = array(
                    'name'           => $poi['name'] ?? '',
                    'category'       => $cat_name,
                    'address'        => $poi['address'] ?? '',
                    'description'    => $poi['description'] ?? '',
                    'website'        => $poi['website'] ?? '',
                    'photo'          => $poi['photo'] ?? '',
                    'logo'           => $poi['logo'] ?? '',
                    'lat'            => $poi['lat'] ?? '',
                    'lng'            => $poi['lng'] ?? '',
                );
            }
        }

        if ( 'json' === $format ) {
            wp_send_json_success(
                array(
                    'format' => 'json',
                    'data'   => $export_data,
                    'filename' => 'clear-map-3-pois-' . gmdate( 'Y-m-d' ) . '.json',
                )
            );
        } else {
            // CSV format.
            $csv_lines   = array();
            $csv_lines[] = implode( ',', array( 'Name', 'Category', 'Address', 'Description', 'Website', 'Photo', 'Logo', 'Latitude', 'Longitude' ) );

            foreach ( $export_data as $row ) {
                $csv_lines[] = implode(
                    ',',
                    array(
                        '"' . str_replace( '"', '""', $row['name'] ) . '"',
                        '"' . str_replace( '"', '""', $row['category'] ) . '"',
                        '"' . str_replace( '"', '""', $row['address'] ) . '"',
                        '"' . str_replace( '"', '""', $row['description'] ) . '"',
                        '"' . str_replace( '"', '""', $row['website'] ) . '"',
                        '"' . str_replace( '"', '""', $row['photo'] ) . '"',
                        '"' . str_replace( '"', '""', $row['logo'] ) . '"',
                        $row['lat'],
                        $row['lng'],
                    )
                );
            }

            wp_send_json_success(
                array(
                    'format'   => 'csv',
                    'data'     => implode( "\n", $csv_lines ),
                    'filename' => 'clear-map-3-pois-' . gmdate( 'Y-m-d' ) . '.csv',
                )
            );
        }
    }

    /**
     * AJAX: Save category.
     */
    public function ajax_save_category() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $category_key = isset( $_POST['category_key'] ) ? sanitize_key( wp_unslash( $_POST['category_key'] ) ) : '';
        $name         = isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '';
        $color        = isset( $_POST['color'] ) ? sanitize_hex_color( wp_unslash( $_POST['color'] ) ) : '#999999';
        $is_new       = isset( $_POST['is_new'] ) && 'true' === $_POST['is_new'];

        if ( empty( $name ) ) {
            wp_send_json_error( 'Category name is required' );
        }

        $categories = get_option( 'clear_map3_categories', array() );

        if ( $is_new ) {
            // Generate unique key.
            $base_key = sanitize_key( str_replace( ' ', '_', strtolower( $name ) ) );
            $key      = $base_key;
            $counter  = 1;

            while ( isset( $categories[ $key ] ) ) {
                $key = $base_key . '_' . $counter;
                $counter++;
            }

            $icon = isset( $_POST['icon'] ) ? esc_url_raw( wp_unslash( $_POST['icon'] ) ) : '';

            $categories[ $key ] = array(
                'name'  => $name,
                'color' => $color,
                'icon'  => $icon,
            );

            // Initialize empty POIs array for new category.
            $pois = get_option( 'clear_map3_pois', array() );
            if ( ! isset( $pois[ $key ] ) ) {
                $pois[ $key ] = array();
                update_option( 'clear_map3_pois', $pois );
            }

            update_option( 'clear_map3_categories', $categories );
            $this->log_activity( 'Category added: ' . $name );

            wp_send_json_success(
                array(
                    'message'      => 'Category added successfully',
                    'category_key' => $key,
                    'category'     => $categories[ $key ],
                )
            );
        } else {
            if ( empty( $category_key ) || ! isset( $categories[ $category_key ] ) ) {
                wp_send_json_error( 'Category not found' );
            }

            // Preserve the existing icon if none was posted (back-compat with
            // callers that don't send the field); an explicit empty string
            // posted from the modal's "Remove" button still clears it.
            $icon = isset( $_POST['icon'] )
                ? esc_url_raw( wp_unslash( $_POST['icon'] ) )
                : ( $categories[ $category_key ]['icon'] ?? '' );

            $categories[ $category_key ] = array(
                'name'  => $name,
                'color' => $color,
                'icon'  => $icon,
            );

            update_option( 'clear_map3_categories', $categories );
            $this->log_activity( 'Category updated: ' . $name );

            wp_send_json_success(
                array(
                    'message'      => 'Category updated successfully',
                    'category_key' => $category_key,
                    'category'     => $categories[ $category_key ],
                )
            );
        }
    }

    /**
     * AJAX: Delete category.
     */
    public function ajax_delete_category() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $category_key = isset( $_POST['category_key'] ) ? sanitize_key( wp_unslash( $_POST['category_key'] ) ) : '';

        if ( empty( $category_key ) ) {
            wp_send_json_error( 'Category key is required' );
        }

        $categories = get_option( 'clear_map3_categories', array() );
        $pois       = get_option( 'clear_map3_pois', array() );

        if ( ! isset( $categories[ $category_key ] ) ) {
            wp_send_json_error( 'Category not found' );
        }

        $cat_name  = $categories[ $category_key ]['name'];
        $poi_count = isset( $pois[ $category_key ] ) ? count( $pois[ $category_key ] ) : 0;

        // Remove category.
        unset( $categories[ $category_key ] );
        update_option( 'clear_map3_categories', $categories );

        // Remove POIs in category.
        if ( isset( $pois[ $category_key ] ) ) {
            unset( $pois[ $category_key ] );
            update_option( 'clear_map3_pois', $pois );
        }

        $this->log_activity( "Category deleted: $cat_name ($poi_count POIs removed)" );

        wp_send_json_success(
            array(
                'message'          => sprintf( 'Category "%s" deleted (%d POIs removed)', $cat_name, $poi_count ),
                'pois_removed'     => $poi_count,
            )
        );
    }

    /**
     * Save a shape's (boundary's) settings. Shapes are created via KML import;
     * this endpoint only edits existing ones.
     */
    /**
     * Validate a decoded GeoJSON coordinate array to the given nesting depth.
     * depth 0 = a single [lng, lat] position (extra ordinates are stripped).
     *
     * @param mixed $arr   Candidate coordinate array.
     * @param int   $depth Nesting levels above a position (Polygon 2, MultiPolygon 3).
     * @return array|null Cleaned array of floats, or null if invalid.
     */
    private function sanitize_coord_array( $arr, $depth ) {
        if ( ! is_array( $arr ) || empty( $arr ) ) {
            return null;
        }

        if ( 0 === $depth ) {
            if ( count( $arr ) < 2 || ! is_numeric( $arr[0] ) || ! is_numeric( $arr[1] ) ) {
                return null;
            }
            $lng = floatval( $arr[0] );
            $lat = floatval( $arr[1] );
            if ( $lng < -180 || $lng > 180 || $lat < -90 || $lat > 90 ) {
                return null;
            }
            return array( $lng, $lat );
        }

        $out = array();
        foreach ( $arr as $item ) {
            $clean = $this->sanitize_coord_array( $item, $depth - 1 );
            if ( null === $clean ) {
                return null;
            }
            $out[] = $clean;
        }

        return $out;
    }

    /**
     * Decode + validate a GeoJSON geometry (Polygon/MultiPolygon only) from
     * a raw JSON string. Returns the cleaned geometry array or null.
     *
     * @param string $raw_json Raw (unslashed) JSON.
     * @return array|null
     */
    private function sanitize_shape_geometry( $raw_json ) {
        $g = json_decode( $raw_json, true );
        if ( ! is_array( $g ) || empty( $g['type'] ) || empty( $g['coordinates'] ) ) {
            return null;
        }
        if ( ! in_array( $g['type'], array( 'Polygon', 'MultiPolygon' ), true ) ) {
            return null;
        }
        $coords = $this->sanitize_coord_array( $g['coordinates'], 'Polygon' === $g['type'] ? 2 : 3 );
        if ( null === $coords ) {
            return null;
        }
        return array(
            'type'        => $g['type'],
            'coordinates' => $coords,
        );
    }

    /**
     * AJAX: Save a boundary drawn/edited on the admin map picker (GL Draw).
     *
     * With shape_id: geometry-only update of an existing shape. Without:
     * creates a new shape (name required) with the same defaults the KML
     * importer uses; style it afterwards on the Shapes tab.
     */
    public function ajax_save_drawn_shape() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $shape_id = isset( $_POST['shape_id'] ) ? sanitize_key( wp_unslash( $_POST['shape_id'] ) ) : '';
        $geometry = isset( $_POST['geometry'] ) ? $this->sanitize_shape_geometry( wp_unslash( $_POST['geometry'] ) ) : null;

        if ( ! $geometry ) {
            wp_send_json_error( 'Invalid geometry' );
        }

        $shapes = get_option( 'clear_map3_shapes', array() );

        if ( '' !== $shape_id ) {
            if ( ! isset( $shapes[ $shape_id ] ) ) {
                wp_send_json_error( 'Shape not found' );
            }
            $shapes[ $shape_id ]['geometry'] = $geometry;
            $this->log_activity( 'Shape geometry edited on map: ' . ( $shapes[ $shape_id ]['name'] ?? $shape_id ) );
        } else {
            $name = isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '';
            if ( '' === $name ) {
                wp_send_json_error( 'Shape name is required' );
            }

            $base_id = sanitize_key( str_replace( ' ', '_', strtolower( $name ) ) );
            if ( '' === $base_id ) {
                $base_id = 'shape';
            }
            $shape_id = $base_id;
            $counter  = 1;
            while ( isset( $shapes[ $shape_id ] ) ) {
                $shape_id = $base_id . '_' . $counter;
                $counter++;
            }

            $shapes[ $shape_id ] = array(
                'name'         => $name,
                'geometry'     => $geometry,
                'color'        => '#E14A13',
                'line_width'   => 2.5,
                'fill'         => '1',
                'fill_opacity' => 0.12,
                'visible'      => '1',
            );
            $this->log_activity( 'Boundary drawn on map: ' . $name );
        }

        update_option( 'clear_map3_shapes', $shapes );

        wp_send_json_success(
            array(
                'message'  => 'Boundary saved',
                'shape_id' => $shape_id,
            )
        );
    }

    public function ajax_save_shape() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $shape_id = isset( $_POST['shape_id'] ) ? sanitize_key( wp_unslash( $_POST['shape_id'] ) ) : '';
        $name     = isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '';

        if ( empty( $name ) ) {
            wp_send_json_error( 'Shape name is required' );
        }

        $shapes = get_option( 'clear_map3_shapes', array() );

        if ( empty( $shape_id ) || ! isset( $shapes[ $shape_id ] ) ) {
            wp_send_json_error( 'Shape not found' );
        }

        $color = isset( $_POST['color'] ) ? sanitize_hex_color( wp_unslash( $_POST['color'] ) ) : '';
        if ( empty( $color ) ) {
            $color = '#E14A13';
        }

        $line_width = isset( $_POST['line_width'] ) ? floatval( $_POST['line_width'] ) : 2.5;
        $line_width = max( 0.5, min( 20, $line_width ) );

        $fill_opacity = isset( $_POST['fill_opacity'] ) ? floatval( $_POST['fill_opacity'] ) : 0.12;
        $fill_opacity = max( 0, min( 1, $fill_opacity ) );

        $shapes[ $shape_id ]['name']         = $name;
        $shapes[ $shape_id ]['color']        = $color;
        $shapes[ $shape_id ]['line_width']   = $line_width;
        $shapes[ $shape_id ]['fill']         = ! empty( $_POST['fill'] ) && '1' === $_POST['fill'] ? '1' : '';
        $shapes[ $shape_id ]['fill_opacity'] = $fill_opacity;
        $shapes[ $shape_id ]['visible']      = ! empty( $_POST['visible'] ) && '1' === $_POST['visible'] ? '1' : '';

        update_option( 'clear_map3_shapes', $shapes );

        $this->log_activity( 'Shape updated: ' . $name );

        wp_send_json_success(
            array(
                'message' => 'Shape saved successfully',
                'shape'   => $shapes[ $shape_id ],
            )
        );
    }

    /**
     * Delete a shape (boundary).
     */
    public function ajax_delete_shape() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $shape_id = isset( $_POST['shape_id'] ) ? sanitize_key( wp_unslash( $_POST['shape_id'] ) ) : '';

        if ( empty( $shape_id ) ) {
            wp_send_json_error( 'Shape ID is required' );
        }

        $shapes = get_option( 'clear_map3_shapes', array() );

        if ( ! isset( $shapes[ $shape_id ] ) ) {
            wp_send_json_error( 'Shape not found' );
        }

        $shape_name = $shapes[ $shape_id ]['name'];
        unset( $shapes[ $shape_id ] );
        update_option( 'clear_map3_shapes', $shapes );

        $this->log_activity( 'Shape deleted: ' . $shape_name );

        wp_send_json_success(
            array(
                'message' => sprintf( 'Shape "%s" deleted', $shape_name ),
            )
        );
    }

    /**
     * AJAX: Reorder categories.
     */
    /**
     * AJAX: Reorder POIs within a single category.
     *
     * Receives the category key and the ordered list of *current* array
     * indexes (top to bottom) and rebuilds clear_map3_pois[category] in that
     * order. This array order is what the frontend filter panel renders.
     */
    public function ajax_reorder_pois() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $category = isset( $_POST['category'] ) ? sanitize_text_field( wp_unslash( $_POST['category'] ) ) : '';
        $order    = isset( $_POST['order'] ) && is_array( $_POST['order'] )
            ? array_map( 'intval', wp_unslash( $_POST['order'] ) )
            : array();

        if ( '' === $category || empty( $order ) ) {
            wp_send_json_error( 'Category and order are required' );
        }

        $pois = get_option( 'clear_map3_pois', array() );

        if ( ! isset( $pois[ $category ] ) || ! is_array( $pois[ $category ] ) ) {
            wp_send_json_error( 'Unknown category' );
        }

        $current = $pois[ $category ];
        $new     = array();

        foreach ( $order as $index ) {
            if ( isset( $current[ $index ] ) ) {
                $new[] = $current[ $index ];
                unset( $current[ $index ] );
            }
        }

        // Safety: anything the submitted order didn't cover keeps its relative
        // position at the end instead of being dropped.
        foreach ( $current as $poi ) {
            $new[] = $poi;
        }

        $pois[ $category ] = $new;
        update_option( 'clear_map3_pois', $pois );
        $this->log_activity( 'POIs reordered in category: ' . $category );

        wp_send_json_success(
            array(
                'message' => 'POI order saved',
            )
        );
    }

    public function ajax_reorder_categories() {
        check_ajax_referer( 'clear_map3_manage_pois', 'nonce' );

        if ( ! current_user_can( 'manage_options' ) ) {
            wp_send_json_error( 'Unauthorized' );
        }

        $order = isset( $_POST['order'] ) ? array_map( 'sanitize_key', wp_unslash( $_POST['order'] ) ) : array();

        if ( empty( $order ) ) {
            wp_send_json_error( 'Order is required' );
        }

        $categories     = get_option( 'clear_map3_categories', array() );
        $new_categories = array();

        foreach ( $order as $key ) {
            if ( isset( $categories[ $key ] ) ) {
                $new_categories[ $key ] = $categories[ $key ];
            }
        }

        // Add any categories that weren't in the order (shouldn't happen, but safety).
        foreach ( $categories as $key => $cat ) {
            if ( ! isset( $new_categories[ $key ] ) ) {
                $new_categories[ $key ] = $cat;
            }
        }

        update_option( 'clear_map3_categories', $new_categories );
        $this->log_activity( 'Categories reordered' );

        wp_send_json_success(
            array(
                'message' => 'Categories reordered successfully',
            )
        );
    }
}

// Initialize the plugin
new ClearMap3();
