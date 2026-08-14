<?php
// Prevent direct access
if (!defined('ABSPATH')) {
    exit;
}

class Clear_Map3_Admin
{

    public function __construct()
    {
        add_action('admin_menu', array($this, 'add_admin_menu'));
        add_action('admin_init', array($this, 'register_settings'));
        add_action('admin_enqueue_scripts', array($this, 'enqueue_admin_scripts'));
        add_action('wp_ajax_clear_map3_import_kml_pois', array($this, 'handle_kml_import'));

        // Add screen options for POI list.
        add_filter('set-screen-option', array($this, 'set_screen_option'), 10, 3);
    }

    /**
     * Set screen option value.
     */
    public function set_screen_option($status, $option, $value)
    {
        if ('clear_map3_pois_per_page' === $option) {
            return $value;
        }
        return $status;
    }

    public function add_admin_menu()
    {
        // Main menu item
        add_menu_page(
            'Clear Map 3',
            'Clear Map 3',
            'manage_options',
            'clear-map-3',
            array($this, 'dashboard_page'),
            'dashicons-location-alt',
            30
        );

        // Dashboard submenu (default)
        add_submenu_page(
            'clear-map-3',
            'Dashboard',
            'Dashboard',
            'manage_options',
            'clear-map-3',
            array($this, 'dashboard_page')
        );

        // Settings submenu
        add_submenu_page(
            'clear-map-3',
            'Settings',
            'Settings',
            'manage_options',
            'clear-map-3-settings',
            array($this, 'settings_page')
        );

        // Map Theme submenu
        add_submenu_page(
            'clear-map-3',
            'Map Theme',
            'Map Theme',
            'manage_options',
            'clear-map-3-theme',
            array($this, 'theme_page')
        );

        // Import POIs submenu
        add_submenu_page(
            'clear-map-3',
            'Import POIs',
            'Import POIs',
            'manage_options',
            'clear-map-3-import',
            array($this, 'import_page')
        );

        // Categories & POIs submenu - use hook for screen options.
        $manage_hook = add_submenu_page(
            'clear-map-3',
            'Categories & POIs',
            'Categories & POIs',
            'manage_options',
            'clear-map-3-manage',
            array($this, 'manage_page')
        );

        // Add screen options for POI list.
        add_action("load-$manage_hook", array($this, 'add_manage_screen_options'));
    }

    /**
     * Add screen options for manage page.
     */
    public function add_manage_screen_options()
    {
        $option = 'per_page';
        $args   = array(
            'label'   => 'POIs per page',
            'default' => 20,
            'option'  => 'clear_map3_pois_per_page',
        );
        add_screen_option($option, $args);

        // Load WP_List_Table class.
        require_once CLEAR_MAP3_PLUGIN_PATH . 'includes/class-poi-list-table.php';
    }

    public function register_settings()
    {
        // API Configuration.
        register_setting('clear_map3_settings', 'clear_map3_mapbox_token');
        register_setting('clear_map3_theme', 'clear_map3_mapbox_style');
        register_setting('clear_map3_settings', 'clear_map3_stadia_key');
        register_setting('clear_map3_settings', 'clear_map3_google_api_key');

        // Map Theme.
        register_setting('clear_map3_theme', 'clear_map3_theme_preset', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_preset'),
            'default'           => 'none',
        ));
        register_setting('clear_map3_theme', 'clear_map3_theme_label_color', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_color'),
            'default'           => '',
        ));
        register_setting('clear_map3_theme', 'clear_map3_theme_halo_color', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_color'),
            'default'           => '',
        ));
        register_setting('clear_map3_theme', 'clear_map3_theme_halo_width', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_halo_width'),
            'default'           => '',
        ));
        register_setting('clear_map3_theme', 'clear_map3_theme_water_color', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_color'),
            'default'           => '',
        ));
        register_setting('clear_map3_theme', 'clear_map3_theme_land_color', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_color'),
            'default'           => '',
        ));
        register_setting('clear_map3_theme', 'clear_map3_theme_road_color', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_color'),
            'default'           => '',
        ));
        register_setting('clear_map3_theme', 'clear_map3_theme_poi_labels', array(
            'type'              => 'string',
            'sanitize_callback' => array($this, 'sanitize_theme_poi_labels'),
            'default'           => 'show',
        ));

        // Categories and POIs.
        register_setting('clear_map3_categories_pois', 'clear_map3_categories');
        register_setting('clear_map3_categories_pois', 'clear_map3_pois');
    }

    /**
     * Sanitize the map theme preset. Anything unrecognized falls back to 'none'.
     */
    public function sanitize_theme_preset($value)
    {
        return in_array($value, array('none', 'light', 'dark', 'custom'), true) ? $value : 'none';
    }

    /**
     * Sanitize the base-map POI label visibility. Anything unrecognized falls back to 'show'.
     */
    public function sanitize_theme_poi_labels($value)
    {
        return in_array($value, array('show', 'hide'), true) ? $value : 'show';
    }

    /**
     * Sanitize a theme color. An empty string means "leave this property alone",
     * so invalid input is normalized to '' rather than null/false.
     */
    public function sanitize_theme_color($value)
    {
        $color = sanitize_hex_color($value);
        return $color ? $color : '';
    }

    /**
     * Sanitize the label halo width. Blank means "leave it alone"; otherwise clamp to 0-10.
     */
    public function sanitize_theme_halo_width($value)
    {
        if ('' === trim((string) $value)) {
            return '';
        }
        return (string) min(10, max(0, floatval($value)));
    }

    public function enqueue_admin_scripts($hook)
    {
        if (strpos($hook, 'clear-map-3') === false) return;

        wp_enqueue_script('wp-color-picker');
        wp_enqueue_style('wp-color-picker');
        wp_enqueue_media();

        // Add jQuery UI for sortable (category reordering) and Mapbox GL for
        // the "Add POIs on Map" picker.
        if (strpos($hook, 'clear-map-3-manage') !== false) {
            wp_enqueue_script('jquery-ui-sortable');
            wp_enqueue_script('mapbox-gl', 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.js', array(), '3.9.0', true);
            wp_enqueue_style('mapbox-gl', 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.css', array(), '3.9.0');
            wp_enqueue_script('mapbox-gl-draw', 'https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-draw/v1.4.3/mapbox-gl-draw.js', array('mapbox-gl'), '1.4.3', true);
            wp_enqueue_style('mapbox-gl-draw', 'https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-draw/v1.4.3/mapbox-gl-draw.css', array(), '1.4.3');
        }

        wp_enqueue_script(
            'clear-map-3-admin',
            CLEAR_MAP3_PLUGIN_URL . 'assets/js/admin.js',
            array('jquery', 'wp-color-picker'),
            CLEAR_MAP3_VERSION,
            true
        );

        // Get categories for the frontend.
        $categories = get_option('clear_map3_categories', array());

        // Lightweight POI list for the map picker (context markers only).
        $picker_pois = array();
        foreach (get_option('clear_map3_pois', array()) as $cat_key => $cat_pois) {
            $cat_color = isset($categories[$cat_key]['color']) ? $categories[$cat_key]['color'] : '#888888';
            foreach ((array) $cat_pois as $poi) {
                if (empty($poi['lat']) || empty($poi['lng'])) {
                    continue;
                }
                $picker_pois[] = array(
                    'name'  => isset($poi['name']) ? $poi['name'] : '',
                    'lat'   => $poi['lat'],
                    'lng'   => $poi['lng'],
                    'color' => $cat_color,
                );
            }
        }

        // Existing boundary shapes for the map picker (drawn/edited via GL Draw).
        $picker_shapes = array();
        foreach (get_option('clear_map3_shapes', array()) as $sid => $shape) {
            if (empty($shape['geometry']['type']) || empty($shape['geometry']['coordinates'])) {
                continue;
            }
            $picker_shapes[] = array(
                'id'       => $sid,
                'name'     => isset($shape['name']) ? $shape['name'] : '',
                'color'    => !empty($shape['color']) ? $shape['color'] : '#E14A13',
                'geometry' => $shape['geometry'],
            );
        }

        // Localize script with AJAX data
        wp_localize_script('clear-map-3-admin', 'clearMap3Admin', array(
            'ajaxurl'            => admin_url('admin-ajax.php'),
            'mapboxToken'        => get_option('clear_map3_mapbox_token', ''),
            'mapStyle'           => get_option('clear_map3_mapbox_style', ''),
            'pickerPois'         => $picker_pois,
            'pickerShapes'       => $picker_shapes,
            'clearCacheNonce'    => wp_create_nonce('clear_map3_geocode_cache'),
            'clearAllPoisNonce'  => wp_create_nonce('clear_map3_clear_all_pois'),
            'importKmlNonce'     => wp_create_nonce('clear_map3_import_kml_pois'),
            'runGeocodingNonce'  => wp_create_nonce('clear_map3_run_geocoding'),
            'managePoisNonce'    => wp_create_nonce('clear_map3_manage_pois'),
            'categories'         => $categories,
            'strings'            => array(
                'confirmDelete'       => __('Are you sure you want to delete this POI?', 'clear-map-3'),
                'confirmBulkDelete'   => __('Are you sure you want to delete the selected POIs?', 'clear-map-3'),
                'confirmCatDelete'    => __('Are you sure you want to delete this category? This will also delete all POIs in this category.', 'clear-map-3'),
                'noSelection'         => __('Please select at least one POI.', 'clear-map-3'),
                'saving'              => __('Saving...', 'clear-map-3'),
                'deleting'            => __('Deleting...', 'clear-map-3'),
                'exportSuccess'       => __('Export successful! Downloading file...', 'clear-map-3'),
            ),
        ));

        wp_enqueue_style(
            'clear-map-3-admin',
            CLEAR_MAP3_PLUGIN_URL . 'assets/css/admin.css',
            array(),
            CLEAR_MAP3_VERSION
        );
    }

    public function dashboard_page()
    {
        $pois = get_option('clear_map3_pois', array());
        $categories = get_option('clear_map3_categories', array());
        $mapbox_token = get_option('clear_map3_mapbox_token');
        $google_key = get_option('clear_map3_google_api_key');

        // Calculate stats
        $total_pois = 0;
        $category_counts = array();
        foreach ($pois as $category => $category_pois) {
            $count = count($category_pois);
            $total_pois += $count;
            if (isset($categories[$category])) {
                $category_counts[$categories[$category]['name']] = $count;
            }
        }

        $is_configured = !empty($mapbox_token) && !empty($google_key);
?>
        <div class="wrap clear-map-3-admin">
            <h1>Clear Map 3 Dashboard</h1>

            <?php if (!$is_configured): ?>
                <div class="notice notice-warning">
                    <p><strong>Setup Required:</strong> Please configure your API keys in <a href="<?php echo admin_url('admin.php?page=clear-map-3-settings'); ?>">Settings</a> to get started.</p>
                </div>
            <?php endif; ?>

            <div class="clear-map-3-dashboard-grid">
                <div class="dashboard-card">
                    <h2>Quick Stats</h2>
                    <div class="stats-grid">
                        <div class="stat-item">
                            <div class="stat-number"><?php echo $total_pois; ?></div>
                            <div class="stat-label">Total POIs</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-number"><?php echo count($categories); ?></div>
                            <div class="stat-label">Categories</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-number"><?php echo $is_configured ? '✓' : '✗'; ?></div>
                            <div class="stat-label">API Status</div>
                        </div>
                    </div>

                    <?php if (!empty($category_counts)): ?>
                        <h4>POIs by Category</h4>
                        <ul class="category-breakdown">
                            <?php foreach ($category_counts as $cat_name => $count): ?>
                                <li><?php echo esc_html($cat_name); ?>: <strong><?php echo $count; ?></strong></li>
                            <?php endforeach; ?>
                        </ul>
                    <?php endif; ?>
                </div>

                <div class="dashboard-card">
                    <h2>Shortcode Usage</h2>
                    <p>Copy and paste these shortcodes into your pages or posts:</p>

                    <div class="shortcode-example">
                        <h4>Basic Map</h4>
                        <code class="shortcode-copy">[clear_map3]</code>
                        <button class="button copy-shortcode" data-shortcode="[clear_map3]">Copy</button>
                    </div>

                    <div class="shortcode-example">
                        <h4>Custom Height</h4>
                        <code class="shortcode-copy">[clear_map3 height="70vh"]</code>
                        <button class="button copy-shortcode" data-shortcode='[clear_map3 height="70vh"]'>Copy</button>
                    </div>

                    <div class="shortcode-example">
                        <h4>Custom Center & Zoom</h4>
                        <code class="shortcode-copy">[clear_map3 center_lat="40.7451" center_lng="-74.0011" zoom="16"]</code>
                        <button class="button copy-shortcode" data-shortcode='[clear_map3 center_lat="40.7451" center_lng="-74.0011" zoom="16"]'>Copy</button>
                    </div>

                    <p class="description">For best results, use the map in a full-width row in your page builder.</p>
                </div>

                <div class="dashboard-card">
                    <h2>Quick Actions</h2>
                    <div class="action-buttons">
                        <a href="<?php echo admin_url('admin.php?page=clear-map-3-settings'); ?>" class="button button-primary">
                            Configure API Keys
                        </a>
                        <a href="<?php echo admin_url('admin.php?page=clear-map-3-import'); ?>" class="button button-secondary">
                            Import POIs from KML
                        </a>
                        <a href="<?php echo admin_url('admin.php?page=clear-map-3-manage'); ?>" class="button button-secondary">
                            Manage POIs
                        </a>
                        <button class="button" id="clear-geocode-cache" data-nonce="<?php echo wp_create_nonce('clear_map3_geocode_cache'); ?>">
                            Clear Geocode Cache
                        </button>
                    </div>

                    <?php if ($is_configured): ?>
                        <div class="api-status">
                            <h4>API Configuration</h4>
                            <p>✓ Mapbox Token: Configured</p>
                            <p>✓ Google Geocoding: Configured</p>
                        </div>
                    <?php endif; ?>
                </div>

                <div class="dashboard-card">
                    <h2>Recent Activity</h2>
                    <div class="activity-log">
                        <?php $this->render_activity_log(); ?>
                    </div>
                </div>
            </div>
        </div>
    <?php
    }

    public function theme_page()
    {
    ?>
        <div class="wrap clear-map-3-admin">
            <h1>Map Theme</h1>
            <p class="settings-subtitle">Re-style the base map at runtime &mdash; curated presets or your own colour overrides</p>

            <form method="post" action="options.php">
                <?php settings_fields('clear_map3_theme'); ?>

                <div class="settings-grid">
                    <!-- Map Theme Card -->
                    <div class="settings-card">
                        <div class="settings-card-header">
                            <h2>
                                <span class="dashicons dashicons-art"></span>
                                Map Theme
                            </h2>
                        </div>
                        <div class="settings-card-body">
                            <div class="settings-field">
                                <label for="clear_map3_mapbox_style">
                                    Base Map Style
                                    <span class="optional-badge">Optional</span>
                                    <span class="help-tip" data-tooltip="A Mapbox style URL (e.g. a custom Mapbox Studio design), OR an artistic style keyword: watercolor, toner, toner-lite, terrain (these use Stadia Maps — set the key in Settings). Leave blank for the default light theme.">?</span>
                                </label>
                                <input type="text" id="clear_map3_mapbox_style" name="clear_map3_mapbox_style"
                                    value="<?php echo esc_attr(get_option('clear_map3_mapbox_style', '')); ?>"
                                    class="widefat" placeholder="watercolor  —or—  mapbox://styles/your-username/style-id" />
                                <p class="field-description">
                                    Enter <code>watercolor</code> (or <code>toner</code>, <code>toner-lite</code>, <code>terrain</code>) for a Stamen artistic map, or paste a <a href="https://studio.mapbox.com/" target="_blank">Mapbox Studio</a> style URL. Blank = default light style. The theme preset below layers on top of whatever style is set here.
                                </p>
                            </div>

                            <div class="settings-field">
                                <label for="clear_map3_theme_preset">
                                    Theme Preset
                                    <span class="help-tip" data-tooltip="Light and Dark are curated colour bundles applied on top of the base map style above. Custom exposes the individual overrides. None applies no colour overrides.">?</span>
                                </label>
                                <?php $theme_preset = get_option('clear_map3_theme_preset', 'none'); ?>
                                <select id="clear_map3_theme_preset" name="clear_map3_theme_preset" class="widefat">
                                    <option value="none" <?php selected($theme_preset, 'none'); ?>>None — use the base style as-is</option>
                                    <option value="light" <?php selected($theme_preset, 'light'); ?>>Light</option>
                                    <option value="dark" <?php selected($theme_preset, 'dark'); ?>>Dark</option>
                                    <option value="custom" <?php selected($theme_preset, 'custom'); ?>>Custom</option>
                                </select>
                                <p class="field-description">
                                    <strong>Light</strong> and <strong>Dark</strong> are curated bundles applied over the Base Map Style above. <strong>Custom</strong> exposes the individual overrides below. <strong>None</strong> applies no colour overrides. Base Map POI Labels applies with any preset.
                                </p>
                            </div>

                            <div id="cm3-theme-custom-fields" class="conditional-field cm3-theme-custom-fields<?php echo 'custom' === $theme_preset ? '' : ' hidden'; ?>">
                                <div class="settings-field">
                                    <label for="clear_map3_theme_label_color">
                                        Label Text Color
                                        <span class="help-tip" data-tooltip="Colour of the base map's place labels (cities, neighbourhoods, streets).">?</span>
                                    </label>
                                    <input type="text" id="clear_map3_theme_label_color" name="clear_map3_theme_label_color"
                                        value="<?php echo esc_attr(get_option('clear_map3_theme_label_color', '')); ?>"
                                        class="color-picker" />
                                </div>

                                <div class="settings-field">
                                    <label for="clear_map3_theme_halo_color">
                                        Label Halo Color
                                        <span class="help-tip" data-tooltip="The halo is the outline drawn behind label text. A contrasting halo keeps labels readable over satellite imagery and busy backgrounds.">?</span>
                                    </label>
                                    <input type="text" id="clear_map3_theme_halo_color" name="clear_map3_theme_halo_color"
                                        value="<?php echo esc_attr(get_option('clear_map3_theme_halo_color', '')); ?>"
                                        class="color-picker" />
                                </div>

                                <div class="settings-field">
                                    <label for="clear_map3_theme_halo_width">
                                        Label Halo Width
                                        <span class="help-tip" data-tooltip="How thick the outline behind label text is, in pixels. 0-10; around 1-2 is enough to keep labels legible over satellite imagery.">?</span>
                                    </label>
                                    <input type="number" id="clear_map3_theme_halo_width" name="clear_map3_theme_halo_width"
                                        value="<?php echo esc_attr(get_option('clear_map3_theme_halo_width', '')); ?>"
                                        class="small-text" step="0.5" min="0" max="10" placeholder="1.5" />
                                    <span class="field-unit">px</span>
                                </div>

                                <div class="settings-field">
                                    <label for="clear_map3_theme_water_color">
                                        Water Color
                                        <span class="help-tip" data-tooltip="Fill colour for oceans, rivers, and lakes.">?</span>
                                    </label>
                                    <input type="text" id="clear_map3_theme_water_color" name="clear_map3_theme_water_color"
                                        value="<?php echo esc_attr(get_option('clear_map3_theme_water_color', '')); ?>"
                                        class="color-picker" />
                                </div>

                                <div class="settings-field">
                                    <label for="clear_map3_theme_land_color">
                                        Land Color
                                        <span class="help-tip" data-tooltip="Background fill colour for land areas.">?</span>
                                    </label>
                                    <input type="text" id="clear_map3_theme_land_color" name="clear_map3_theme_land_color"
                                        value="<?php echo esc_attr(get_option('clear_map3_theme_land_color', '')); ?>"
                                        class="color-picker" />
                                </div>

                                <div class="settings-field">
                                    <label for="clear_map3_theme_road_color">
                                        Road Color
                                        <span class="help-tip" data-tooltip="Colour of the road network drawn on the base map.">?</span>
                                    </label>
                                    <input type="text" id="clear_map3_theme_road_color" name="clear_map3_theme_road_color"
                                        value="<?php echo esc_attr(get_option('clear_map3_theme_road_color', '')); ?>"
                                        class="color-picker" />
                                </div>

                                <p class="field-description">
                                    Leave a field empty to skip it — empty fields are simply not overridden, so the base style's own value shows through.
                                </p>
                            </div>

                            <div class="settings-field">
                                <label for="clear_map3_theme_poi_labels">
                                    Base Map POI Labels
                                    <span class="help-tip" data-tooltip="These are the base map's own points of interest — shops, restaurants, parks — not the POIs you manage in this plugin. Hiding them declutters the map behind your own markers.">?</span>
                                </label>
                                <?php $theme_poi_labels = get_option('clear_map3_theme_poi_labels', 'show'); ?>
                                <select id="clear_map3_theme_poi_labels" name="clear_map3_theme_poi_labels" class="widefat">
                                    <option value="show" <?php selected($theme_poi_labels, 'show'); ?>>Show</option>
                                    <option value="hide" <?php selected($theme_poi_labels, 'hide'); ?>>Hide</option>
                                </select>
                                <p class="field-description">
                                    Controls the base map's built-in points of interest (shops, restaurants, and the like), not the POIs managed by this plugin.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="settings-footer">
                    <?php submit_button('Save Theme', 'primary large', 'submit', false); ?>
                </div>
            </form>
        </div>
    <?php
    }

    public function settings_page()
    {
    ?>
        <div class="wrap clear-map-3-admin">
            <h1>Clear Map 3 Settings</h1>
            <p class="settings-subtitle">Configure API keys, map display options, and clustering behavior</p>

            <form method="post" action="options.php">
                <?php settings_fields('clear_map3_settings'); ?>

                <div class="settings-grid">
                    <!-- API Configuration Card -->
                    <div class="settings-card">
                        <div class="settings-card-header">
                            <h2>
                                <span class="dashicons dashicons-admin-network"></span>
                                API Configuration
                            </h2>
                        </div>
                        <div class="settings-card-body">
                            <div class="settings-field">
                                <label for="clear_map3_mapbox_token">
                                    Mapbox Access Token
                                    <span class="required">*</span>
                                    <span class="help-tip" data-tooltip="Your Mapbox public access token. Required for map display.">?</span>
                                </label>
                                <input type="text" id="clear_map3_mapbox_token" name="clear_map3_mapbox_token"
                                    value="<?php echo esc_attr(get_option('clear_map3_mapbox_token')); ?>"
                                    class="widefat" placeholder="pk.eyJ1..." />
                                <p class="field-description">
                                    <a href="https://account.mapbox.com/access-tokens/" target="_blank">Get your Mapbox token →</a>
                                </p>
                            </div>

                            <div class="settings-field">
                                <label for="clear_map3_stadia_key">
                                    Stadia Maps API Key
                                    <span class="optional-badge">Optional</span>
                                    <span class="help-tip" data-tooltip="Required only for the artistic style keywords (watercolor / toner / terrain), which are served by Stadia Maps. Leave blank if you use domain-based authentication or only Mapbox styles.">?</span>
                                </label>
                                <input type="text" id="clear_map3_stadia_key" name="clear_map3_stadia_key"
                                    value="<?php echo esc_attr(get_option('clear_map3_stadia_key', '')); ?>"
                                    class="widefat" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                                <p class="field-description">
                                    Needed for the <code>watercolor</code>/<code>toner</code>/<code>terrain</code> styles. <a href="https://client.stadiamaps.com/dashboard/" target="_blank">Get a free key from your Stadia dashboard →</a> (or whitelist your domain there and leave this blank).
                                </p>
                            </div>

                            <div class="settings-field">
                                <label for="clear_map3_google_api_key">
                                    Google Geocoding API Key
                                    <span class="optional-badge">Optional</span>
                                    <span class="help-tip" data-tooltip="Fallback for geocoding if Mapbox is unavailable. Mapbox provides 100k free requests/month.">?</span>
                                </label>
                                <input type="text" id="clear_map3_google_api_key" name="clear_map3_google_api_key"
                                    value="<?php echo esc_attr(get_option('clear_map3_google_api_key')); ?>"
                                    class="widefat" placeholder="AIza..." />
                                <p class="field-description">
                                    <a href="https://console.cloud.google.com/" target="_blank">Get Google API key →</a>
                                </p>
                            </div>
                        </div>
                    </div>

                    <!-- Geocoding Tools Card -->
                    <div class="settings-card">
                        <div class="settings-card-header">
                            <h2>
                                <span class="dashicons dashicons-location"></span>
                                Geocoding Tools
                            </h2>
                        </div>
                        <div class="settings-card-body">
                            <div class="settings-field">
                                <label>
                                    Manual Geocoding
                                    <span class="help-tip" data-tooltip="Converts coordinates to addresses for POIs that are missing address information.">?</span>
                                </label>
                                <button type="button" class="button button-secondary geocoding-btn" id="run-geocoding-btn">
                                    <span class="dashicons dashicons-location"></span>
                                    Run Geocoding on All POIs
                                </button>
                                <span class="spinner" id="geocoding-spinner"></span>
                                <p class="field-description">
                                    Adds addresses to POIs that have coordinates but no addresses using reverse geocoding via Mapbox API.
                                </p>
                                <div id="geocoding-status"></div>
                            </div>
                        </div>
                    </div>

                </div>

                <div class="settings-footer">
                    <?php submit_button('Save Settings', 'primary large', 'submit', false); ?>
                </div>
            </form>

            <?php
            /**
             * Fires after the settings form, inside the .wrap container.
             * Lets other components (e.g. the v2 importer) add extra cards
             * to this page without editing this file.
             */
            do_action('clear_map3_settings_after');
            ?>
        </div>
    <?php
    }

    public function import_page()
    {
    ?>
        <div class="wrap clear-map-3-admin">
            <h1>Import from KML</h1>

            <div class="import-instructions">
                <div class="notice notice-info">
                    <h3>How to export KML from Google My Maps:</h3>
                    <ol>
                        <li>Open your <a href="https://www.google.com/maps/d/viewer?ll=40.74610134306383%2C-73.99891800000002&z=16&mid=1voaLAglx182GLweBZjPtln5xd3SRCuE" target="_blank">Google My Maps</a></li>
                        <li>Click the <strong>3-dot menu (⋮)</strong> next to the map title</li>
                        <li>Select <strong>"Export to KML/KMZ"</strong></li>
                        <li>Choose <strong>KML format</strong> and download</li>
                        <li>Upload the KML file below</li>
                    </ol>
                </div>
            </div>
            
            <div class="clear-pois-section">
                <h3>Clear All POIs</h3>
                <p>Use this to clear all existing POIs and categories before importing new data.</p>
                <div class="clear-pois-actions">
                    <button type="button" class="button button-secondary" id="clear-all-pois-btn" data-nonce="<?php echo wp_create_nonce('clear_all_pois'); ?>">
                        Clear All POIs & Categories
                    </button>
                    <p class="description">⚠️ <strong>Warning:</strong> This will permanently delete all POIs and categories. This action cannot be undone.</p>
                </div>
            </div>

            <form id="kml-import-form" enctype="multipart/form-data">
                <table class="form-table">
                    <tr>
                        <th scope="row">KML File</th>
                        <td>
                            <input type="file" id="kml-file" name="kml_file" accept=".kml,.kmz" required />
                            <p class="description">Upload a KML or KMZ file exported from Google My Maps or Google Earth. Pins import as POIs; drawn polygons import as boundary shapes.</p>
                        </td>
                    </tr>

                    <tr>
                        <th scope="row">Import Options</th>
                        <td>
                            <label>
                                <input type="checkbox" id="replace-existing" name="replace_existing" checked />
                                Replace existing POIs
                            </label>
                            <p class="description">Check this to replace all current POIs with the imported data. Alternatively, use the "Clear All POIs" button above to start fresh.</p>
                        </td>
                    </tr>
                </table>

                <div class="import-actions">
                    <button type="submit" class="button button-primary" id="import-btn">
                        Upload &amp; Preview
                    </button>
                    <span class="spinner"></span>
                </div>
            </form>

            <div id="import-results" style="display: none;">
                <h3>Import Results</h3>
                <div id="import-summary"></div>
                <div id="import-details"></div>
            </div>

            <div id="import-preview" style="display: none;">
                <h3>Review &amp; Select Items to Import</h3>
                <p class="description">Uncheck anything you don't want. Nothing is saved until you click "Import Selected".</p>
                <div id="import-preview-list"></div>
                <div class="import-actions">
                    <button type="button" class="button button-primary" id="import-selected-btn">
                        Import Selected
                    </button>
                    <button type="button" class="button" id="import-cancel-btn">
                        Cancel
                    </button>
                    <span class="spinner"></span>
                </div>
            </div>

            <div id="category-assignment" style="display: none;">
                <h3>Assign Categories</h3>
                <p>Assign each imported POI to a category:</p>
                <div id="poi-category-list"></div>
                <button type="button" class="button button-primary" id="save-assignments">
                    Save Category Assignments
                </button>
            </div>
        </div>
    <?php
    }

    public function handle_kml_import()
    {
        check_ajax_referer('clear_map3_import_kml_pois', 'nonce');

        if (!current_user_can('manage_options')) {
            wp_send_json_error('Unauthorized');
        }

        if (!isset($_FILES['kml_file'])) {
            wp_send_json_error('No file uploaded');
        }

        $file = $_FILES['kml_file'];

        if ($file['error'] !== UPLOAD_ERR_OK) {
            wp_send_json_error('File upload error');
        }

        $kml_parser = new Clear_Map3_KML_Parser();
        $parsed_data = $kml_parser->parse($file['tmp_name'], $file['name']);

        if (is_wp_error($parsed_data)) {
            wp_send_json_error($parsed_data->get_error_message());
        }

        wp_send_json_success($parsed_data);
    }

    public function manage_page()
    {
        // Determine active tab.
        $active_tab = isset($_GET['tab']) ? sanitize_text_field(wp_unslash($_GET['tab'])) : 'pois';

        // Get stats.
        $categories = get_option('clear_map3_categories', array());
        $pois       = get_option('clear_map3_pois', array());
        $shapes     = get_option('clear_map3_shapes', array());
        $total_pois = 0;
        foreach ($pois as $cat_pois) {
            $total_pois += count($cat_pois);
        }
        ?>
        <div class="wrap clear-map-3-admin clear-map-3-manage-page">
            <h1 class="wp-heading-inline">Categories & POIs</h1>
            <a href="#" class="page-title-action" id="add-new-poi-btn">Add New POI</a>
            <a href="#" class="page-title-action" id="add-poi-on-map-btn">
                <span class="dashicons dashicons-location-alt" style="vertical-align: text-bottom;"></span>
                Add POIs on Map
            </a>
            <hr class="wp-header-end">

            <!-- Stats summary -->
            <div class="manage-stats">
                <span class="stat-badge"><strong><?php echo esc_html($total_pois); ?></strong> POIs</span>
                <span class="stat-badge"><strong><?php echo count($categories); ?></strong> Categories</span>
                <span class="stat-badge"><strong><?php echo count($shapes); ?></strong> Shapes</span>
            </div>

            <!-- Tabs navigation -->
            <nav class="nav-tab-wrapper wp-clearfix">
                <a href="<?php echo esc_url(admin_url('admin.php?page=clear-map-3-manage&tab=pois')); ?>"
                   class="nav-tab <?php echo 'pois' === $active_tab ? 'nav-tab-active' : ''; ?>">
                    <span class="dashicons dashicons-location" style="vertical-align: text-bottom;"></span>
                    POIs
                </a>
                <a href="<?php echo esc_url(admin_url('admin.php?page=clear-map-3-manage&tab=categories')); ?>"
                   class="nav-tab <?php echo 'categories' === $active_tab ? 'nav-tab-active' : ''; ?>">
                    <span class="dashicons dashicons-category" style="vertical-align: text-bottom;"></span>
                    Categories
                </a>
                <a href="<?php echo esc_url(admin_url('admin.php?page=clear-map-3-manage&tab=shapes')); ?>"
                   class="nav-tab <?php echo 'shapes' === $active_tab ? 'nav-tab-active' : ''; ?>">
                    <span class="dashicons dashicons-admin-site-alt3" style="vertical-align: text-bottom;"></span>
                    Shapes
                </a>
            </nav>

            <div class="tab-content">
                <?php if ('pois' === $active_tab) : ?>
                    <?php $this->render_pois_tab(); ?>
                <?php elseif ('shapes' === $active_tab) : ?>
                    <?php $this->render_shapes_tab(); ?>
                <?php else : ?>
                    <?php $this->render_categories_tab(); ?>
                <?php endif; ?>
            </div>

            <!-- POI Edit Modal -->
            <!-- Map Picker Modal (must render BEFORE the POI modal so the POI
                 modal stacks above it — same z-index, later DOM wins) -->
            <?php $this->render_map_picker_modal(); ?>

            <?php $this->render_poi_modal(); ?>

            <!-- Category Edit Modal -->
            <?php $this->render_category_modal(); ?>

            <!-- Shape Edit Modal -->
            <?php $this->render_shape_modal(); ?>

            <!-- Export Modal -->
            <?php $this->render_export_modal(); ?>
        </div>
        <?php
    }

    /**
     * Render the POIs tab with WP_List_Table.
     */
    private function render_pois_tab()
    {
        // Create and prepare the table.
        $poi_table = new Clear_Map3_POI_List_Table();
        $poi_table->prepare_items();
        ?>
        <form method="get" id="pois-filter-form">
            <input type="hidden" name="page" value="clear-map-3-manage" />
            <input type="hidden" name="tab" value="pois" />
            <?php
            $poi_table->search_box('Search POIs', 'poi-search');
            $poi_table->display();
            ?>
        </form>
        <?php
    }

    /**
     * Render the Categories tab.
     */
    private function render_categories_tab()
    {
        $categories = get_option('clear_map3_categories', array());
        $pois       = get_option('clear_map3_pois', array());
        ?>
        <div class="categories-header">
            <button type="button" class="button button-primary" id="add-new-category-btn">
                <span class="dashicons dashicons-plus-alt2" style="vertical-align: text-bottom;"></span>
                Add New Category
            </button>
            <p class="description">Drag and drop to reorder categories. Changes are saved automatically.</p>
        </div>

        <div class="categories-grid" id="categories-sortable">
            <?php foreach ($categories as $key => $category) :
                $poi_count = isset($pois[$key]) ? count($pois[$key]) : 0;
                ?>
                <div class="category-card" data-category-key="<?php echo esc_attr($key); ?>" data-icon="<?php echo esc_attr($category['icon'] ?? ''); ?>">
                    <div class="category-card-header">
                        <span class="category-drag-handle dashicons dashicons-move"></span>
                        <span class="category-color-swatch" style="background-color: <?php echo esc_attr($category['color']); ?>;"></span>
                        <h3 class="category-name"><?php echo esc_html($category['name']); ?></h3>
                        <span class="category-poi-count" title="POIs in this category"><?php echo esc_html($poi_count); ?></span>
                    </div>
                    <div class="category-card-body">
                        <div class="category-meta">
                            <span class="category-key">Key: <code><?php echo esc_html($key); ?></code></span>
                        </div>
                    </div>
                    <div class="category-card-actions">
                        <button type="button" class="button category-edit-btn" data-category-key="<?php echo esc_attr($key); ?>">
                            <span class="dashicons dashicons-edit" style="vertical-align: text-bottom;"></span> Edit
                        </button>
                        <button type="button" class="button category-delete-btn" data-category-key="<?php echo esc_attr($key); ?>">
                            <span class="dashicons dashicons-trash" style="vertical-align: text-bottom;"></span> Delete
                        </button>
                    </div>
                </div>
            <?php endforeach; ?>

            <?php if (empty($categories)) : ?>
                <div class="no-categories-notice">
                    <p>No categories found. <a href="#" id="add-first-category">Add your first category</a> to get started.</p>
                </div>
            <?php endif; ?>
        </div>
        <?php
    }

    /**
     * Render the Shapes (boundaries) tab.
     */
    private function render_shapes_tab()
    {
        $shapes = get_option('clear_map3_shapes', array());
        ?>
        <div class="categories-header">
            <a href="<?php echo esc_url(admin_url('admin.php?page=clear-map-3-import')); ?>" class="button button-primary">
                <span class="dashicons dashicons-upload" style="vertical-align: text-bottom;"></span>
                Import Shapes from KML/KMZ
            </a>
            <p class="description">Boundary shapes are drawn on every map, beneath the POI pins. Import them from a KML/KMZ file containing polygons.</p>
        </div>

        <div class="shapes-grid">
            <?php foreach ($shapes as $id => $shape) :
                $geometry_type = isset($shape['geometry']['type']) ? $shape['geometry']['type'] : 'Polygon';
                $polygon_count = 'MultiPolygon' === $geometry_type && isset($shape['geometry']['coordinates'])
                    ? count($shape['geometry']['coordinates'])
                    : 1;
                $is_visible   = !empty($shape['visible']);
                $fill_on      = !empty($shape['fill']);
                $line_width   = isset($shape['line_width']) ? floatval($shape['line_width']) : 2.5;
                $fill_opacity = isset($shape['fill_opacity']) ? floatval($shape['fill_opacity']) : 0.12;
                ?>
                <div class="shape-card <?php echo $is_visible ? '' : 'shape-hidden'; ?>"
                     data-shape-id="<?php echo esc_attr($id); ?>"
                     data-name="<?php echo esc_attr($shape['name']); ?>"
                     data-color="<?php echo esc_attr($shape['color']); ?>"
                     data-line-width="<?php echo esc_attr($line_width); ?>"
                     data-fill="<?php echo $fill_on ? '1' : '0'; ?>"
                     data-fill-opacity="<?php echo esc_attr($fill_opacity); ?>"
                     data-visible="<?php echo $is_visible ? '1' : '0'; ?>">
                    <div class="shape-card-header">
                        <span class="shape-color-swatch" style="background-color: <?php echo esc_attr($shape['color']); ?>;"></span>
                        <h3 class="shape-name"><?php echo esc_html($shape['name']); ?></h3>
                    </div>
                    <div class="shape-card-body">
                        <div class="shape-meta">
                            <span><?php echo esc_html($polygon_count); ?> polygon<?php echo 1 === $polygon_count ? '' : 's'; ?></span>
                            <span><?php echo $fill_on ? 'Filled' : 'Outline only'; ?></span>
                            <span><?php echo $is_visible ? 'Visible' : 'Hidden'; ?></span>
                        </div>
                    </div>
                    <div class="shape-card-actions">
                        <button type="button" class="button shape-edit-btn" data-shape-id="<?php echo esc_attr($id); ?>">
                            <span class="dashicons dashicons-edit" style="vertical-align: text-bottom;"></span> Edit
                        </button>
                        <button type="button" class="button shape-delete-btn" data-shape-id="<?php echo esc_attr($id); ?>">
                            <span class="dashicons dashicons-trash" style="vertical-align: text-bottom;"></span> Delete
                        </button>
                    </div>
                </div>
            <?php endforeach; ?>

            <?php if (empty($shapes)) : ?>
                <div class="no-shapes-notice">
                    <p>No boundary shapes yet. <a href="<?php echo esc_url(admin_url('admin.php?page=clear-map-3-import')); ?>">Import a KML/KMZ file</a> containing polygons to add some.</p>
                </div>
            <?php endif; ?>
        </div>
        <?php
    }

    /**
     * Render the Shape edit modal.
     */
    private function render_shape_modal()
    {
        ?>
        <div id="shape-modal" class="clear-map-3-modal" style="display:none;">
            <div class="modal-backdrop"></div>
            <div class="modal-content modal-content-sm">
                <div class="modal-header">
                    <h2 id="shape-modal-title">Edit Shape</h2>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body">
                    <form id="shape-edit-form">
                        <input type="hidden" id="shape-id" name="shape_id" value="" />

                        <div class="modal-field">
                            <label for="shape-name">Name <span class="required">*</span></label>
                            <input type="text" id="shape-name" name="name" required />
                        </div>
                        <div class="modal-field">
                            <label for="shape-color">Color</label>
                            <input type="text" id="shape-color" name="color" class="color-picker" value="#E14A13" />
                        </div>
                        <div class="modal-field">
                            <label for="shape-line-width">Outline Width (px)</label>
                            <input type="number" id="shape-line-width" name="line_width" min="0.5" max="20" step="0.5" value="2.5" />
                        </div>
                        <div class="modal-field">
                            <div class="checkbox-field">
                                <input type="checkbox" id="shape-fill" name="fill" value="1" />
                                <div class="checkbox-field-content">
                                    <label class="checkbox-field-label" for="shape-fill">Fill Shape</label>
                                    <span class="checkbox-field-description">Show a translucent fill inside the boundary. Uncheck for outline only.</span>
                                </div>
                            </div>
                        </div>
                        <div class="modal-field" id="shape-fill-opacity-field">
                            <label for="shape-fill-opacity">Fill Opacity (%)</label>
                            <input type="number" id="shape-fill-opacity" name="fill_opacity" min="0" max="100" step="1" value="12" />
                        </div>
                        <div class="modal-field">
                            <div class="checkbox-field">
                                <input type="checkbox" id="shape-visible" name="visible" value="1" />
                                <div class="checkbox-field-content">
                                    <label class="checkbox-field-label" for="shape-visible">Visible on Map</label>
                                    <span class="checkbox-field-description">Uncheck to hide this shape without deleting it.</span>
                                </div>
                            </div>
                        </div>
                    </form>
                </div>
                <div class="modal-footer">
                    <div class="modal-footer-left"></div>
                    <div class="modal-footer-right">
                        <button type="button" class="button" id="shape-cancel-btn">Cancel</button>
                        <button type="button" class="button button-primary" id="shape-save-btn">Save Shape</button>
                    </div>
                </div>
            </div>
        </div>
        <?php
    }

    /**
     * Render the POI edit modal.
     */
    private function render_poi_modal()
    {
        $categories = get_option('clear_map3_categories', array());
        ?>
        <div id="poi-modal" class="clear-map-3-modal" style="display:none;">
            <div class="modal-backdrop"></div>
            <div class="modal-content">
                <div class="modal-header">
                    <h2 id="poi-modal-title">Edit POI</h2>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body">
                    <form id="poi-edit-form">
                        <input type="hidden" id="poi-id" name="poi_id" value="" />
                        <input type="hidden" id="poi-is-new" name="is_new" value="false" />

                        <!-- Basic Info Section -->
                        <div class="modal-section">
                            <h3>Basic Information</h3>
                            <div class="modal-field">
                                <label for="poi-name">Name <span class="required">*</span></label>
                                <input type="text" id="poi-name" name="name" required />
                            </div>
                            <div class="modal-field">
                                <label for="poi-category">Category</label>
                                <select id="poi-category" name="category">
                                    <option value="_uncategorized"><?php esc_html_e('No category (always shown on map, hidden from filter list)', 'clear-map-3'); ?></option>
                                    <?php foreach ($categories as $key => $cat) : ?>
                                        <option value="<?php echo esc_attr($key); ?>"><?php echo esc_html($cat['name']); ?></option>
                                    <?php endforeach; ?>
                                </select>
                            </div>
                            <div class="modal-field">
                                <label for="poi-address">Address</label>
                                <div class="address-field-wrap">
                                    <input type="text" id="poi-address" name="address" />
                                    <button type="button" class="button button-small" id="poi-geocode-btn" title="Re-geocode this address">
                                        <span class="dashicons dashicons-location"></span>
                                    </button>
                                </div>
                            </div>
                            <div class="modal-field">
                                <label for="poi-description">Description</label>
                                <textarea id="poi-description" name="description" rows="3"></textarea>
                            </div>
                            <div class="modal-field">
                                <label for="poi-website">Website</label>
                                <input type="url" id="poi-website" name="website" placeholder="https://" />
                            </div>
                        </div>

                        <!-- Media Section -->
                        <div class="modal-section">
                            <h3>Media</h3>
                            <div class="modal-field-row">
                                <div class="modal-field modal-field-half">
                                    <label>Photo</label>
                                    <div class="media-upload-field">
                                        <input type="hidden" id="poi-photo" name="photo" value="" />
                                        <div class="media-preview" id="poi-photo-preview">
                                            <span class="dashicons dashicons-format-image no-media"></span>
                                        </div>
                                        <button type="button" class="button media-upload-btn" data-target="poi-photo">Select Photo</button>
                                        <button type="button" class="button media-remove-btn" data-target="poi-photo" style="display:none;">Remove</button>
                                    </div>
                                </div>
                                <div class="modal-field modal-field-half">
                                    <label>Logo</label>
                                    <div class="media-upload-field">
                                        <input type="hidden" id="poi-logo" name="logo" value="" />
                                        <div class="media-preview" id="poi-logo-preview">
                                            <span class="dashicons dashicons-store no-media"></span>
                                        </div>
                                        <button type="button" class="button media-upload-btn" data-target="poi-logo">Select Logo</button>
                                        <button type="button" class="button media-remove-btn" data-target="poi-logo" style="display:none;">Remove</button>
                                    </div>
                                </div>
                            </div>
                            <div class="modal-field">
                                <label>Gallery</label>
                                <input type="hidden" id="poi-gallery" name="gallery" value="[]" />
                                <div class="cm3-gallery-strip" id="poi-gallery-strip"></div>
                                <button type="button" class="button" id="poi-gallery-add-btn">
                                    <span class="dashicons dashicons-images-alt2" style="vertical-align: text-bottom;"></span> Add Images
                                </button>
                            </div>
                            <div class="modal-field">
                                <label for="poi-marker-shape">
                                    Marker Shape
                                    <span class="help-tip" data-tooltip="Overrides the map's default marker shape for this POI. A Custom Map Icon below overrides this too.">?</span>
                                </label>
                                <select id="poi-marker-shape" name="marker">
                                    <option value="">Default (map setting)</option>
                                    <option value="circle">Circle</option>
                                    <option value="pin">Map Pin</option>
                                    <option value="building">Building</option>
                                    <option value="house">House</option>
                                    <option value="star">Star</option>
                                    <option value="flag">Flag</option>
                                    <option value="golfball">Golf Ball on Tee</option>
                                </select>
                            </div>
                            <div class="modal-field-row">
                                <div class="modal-field modal-field-half">
                                    <label>
                                        Custom Map Icon
                                        <span class="help-tip" data-tooltip="Overrides the marker shape for this POI. SVG/PNG/WebP from the media library.">?</span>
                                    </label>
                                    <div class="media-upload-field">
                                        <input type="hidden" id="poi-icon" name="icon" value="" />
                                        <div class="media-preview" id="poi-icon-preview">
                                            <span class="dashicons dashicons-location no-media"></span>
                                        </div>
                                        <button type="button" class="button media-upload-btn" data-target="poi-icon">Select Icon</button>
                                        <button type="button" class="button media-remove-btn" data-target="poi-icon" style="display:none;">Remove</button>
                                    </div>
                                </div>
                                <div class="modal-field modal-field-half">
                                    <label for="poi-icon-width">Icon width (px)</label>
                                    <input type="number" id="poi-icon-width" name="icon_width" min="12" max="120" placeholder="32" />
                                </div>
                            </div>
                        </div>

                        <!-- Location Section -->
                        <div class="modal-section modal-section-collapsed">
                            <h3 class="section-toggle">
                                Location Data
                                <span class="dashicons dashicons-arrow-down-alt2"></span>
                            </h3>
                            <div class="section-content" style="display:none;">
                                <div class="modal-field">
                                    <div class="checkbox-field">
                                        <input type="checkbox" id="poi-address-override" name="address_override" value="1" />
                                        <div class="checkbox-field-content">
                                            <label class="checkbox-field-label" for="poi-address-override">Override Address</label>
                                            <span class="checkbox-field-description">Enter coordinates manually instead of geocoding the address. The map pin will use the latitude and longitude below, and the address will not be geocoded when you save.</span>
                                        </div>
                                    </div>
                                </div>
                                <div class="modal-field-row">
                                    <div class="modal-field modal-field-half">
                                        <label for="poi-lat">Latitude</label>
                                        <input type="text" id="poi-lat" name="lat" readonly class="readonly-field" />
                                    </div>
                                    <div class="modal-field modal-field-half">
                                        <label for="poi-lng">Longitude</label>
                                        <input type="text" id="poi-lng" name="lng" readonly class="readonly-field" />
                                    </div>
                                </div>
                                <div class="modal-field-row">
                                    <div class="modal-field modal-field-half">
                                        <label for="poi-heading">
                                            Heading (degrees)
                                            <span class="help-tip" data-tooltip="Map rotation when flying to this POI: 0 = north, 90 = east, 180 = south, 270 = west. Blank keeps the map's current rotation.">?</span>
                                        </label>
                                        <input type="number" id="poi-heading" name="heading" min="0" max="359" step="1" placeholder="No rotation" />
                                    </div>
                                    <div class="modal-field modal-field-half">
                                        <label for="poi-zoom">
                                            Zoom Level
                                            <span class="help-tip" data-tooltip="Exact zoom when flying to this POI (e.g. 16.75). Blank uses the map's POI Zoom setting.">?</span>
                                        </label>
                                        <input type="number" id="poi-zoom" name="zoom" min="0" max="22" step="0.01" placeholder="Map default" />
                                    </div>
                                </div>
                                <div class="modal-field">
                                    <label for="poi-coordinate-source">Coordinate Source</label>
                                    <input type="text" id="poi-coordinate-source" name="coordinate_source" readonly class="readonly-field" />
                                </div>
                                <!-- Hidden fields for geocoding metadata -->
                                <input type="hidden" id="poi-needs-geocoding" name="needs_geocoding" />
                                <input type="hidden" id="poi-reverse-geocoded" name="reverse_geocoded" />
                                <input type="hidden" id="poi-geocoded-address" name="geocoded_address" />
                                <input type="hidden" id="poi-geocoding-precision" name="geocoding_precision" />
                            </div>
                        </div>
                    </form>
                </div>
                <div class="modal-footer">
                    <div class="modal-footer-left">
                        <button type="button" class="button button-link-delete" id="poi-delete-btn" style="display:none;">
                            Delete POI
                        </button>
                    </div>
                    <div class="modal-footer-right">
                        <button type="button" class="button" id="poi-cancel-btn">Cancel</button>
                        <button type="button" class="button button-primary" id="poi-save-btn">Save POI</button>
                    </div>
                </div>
            </div>
        </div>
        <?php
    }

    /**
     * Render the "Add POIs on Map" picker modal. Position the map (pan/zoom/
     * rotate), arm Drop POI, click the map — the Add POI modal opens on top,
     * prefilled with the clicked coords + the camera's heading and zoom.
     */
    private function render_map_picker_modal()
    {
        ?>
        <div id="poi-map-picker-modal" class="clear-map-3-modal" style="display:none;">
            <div class="modal-backdrop"></div>
            <div class="modal-content modal-content-picker">
                <div class="modal-header">
                    <h2>Add POIs on Map</h2>
                    <div class="picker-toolbar">
                        <span class="picker-readout" id="picker-readout"></span>
                        <button type="button" class="button" id="picker-satellite-btn" aria-pressed="false">
                            <span class="dashicons dashicons-admin-site-alt3" style="vertical-align: text-bottom;"></span>
                            Satellite
                        </button>
                        <button type="button" class="button" id="picker-expand-btn" aria-pressed="false" title="Fill the browser window">
                            <span class="dashicons dashicons-fullscreen-alt" style="vertical-align: text-bottom;"></span>
                        </button>
                        <button type="button" class="button button-primary" id="picker-drop-btn">
                            <span class="dashicons dashicons-location" style="vertical-align: text-bottom;"></span>
                            <span id="picker-drop-label">Drop POI</span>
                        </button>
                        <button type="button" class="button button-primary" id="picker-draw-btn">
                            <span class="dashicons dashicons-admin-customizer" style="vertical-align: text-bottom;"></span>
                            <span id="picker-draw-label">Draw Boundary</span>
                        </button>
                        <span class="picker-shape-namebar" id="picker-shape-namebar" style="display:none;">
                            <input type="text" id="picker-shape-name" placeholder="Boundary name" />
                            <button type="button" class="button button-primary" id="picker-shape-save-btn">Save</button>
                            <button type="button" class="button" id="picker-shape-cancel-btn">Cancel</button>
                        </span>
                    </div>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="picker-map-wrap">
                    <div id="poi-picker-map"></div>
                    <div class="picker-hint" id="picker-hint" style="display:none;">Click the map where the POI should go</div>
                </div>
            </div>
        </div>
        <?php
    }

    /**
     * Render the Category edit modal.
     */
    private function render_category_modal()
    {
        ?>
        <div id="category-modal" class="clear-map-3-modal" style="display:none;">
            <div class="modal-backdrop"></div>
            <div class="modal-content modal-content-sm">
                <div class="modal-header">
                    <h2 id="category-modal-title">Edit Category</h2>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body">
                    <form id="category-edit-form">
                        <input type="hidden" id="category-key" name="category_key" value="" />
                        <input type="hidden" id="category-is-new" name="is_new" value="false" />

                        <div class="modal-field">
                            <label for="category-name">Name <span class="required">*</span></label>
                            <input type="text" id="category-name" name="name" required />
                        </div>
                        <div class="modal-field">
                            <label for="category-color">Color</label>
                            <input type="text" id="category-color" name="color" class="color-picker" value="#D4A574" />
                        </div>
                        <div class="modal-field">
                            <label>Icon (optional)</label>
                            <div class="media-upload-field">
                                <input type="hidden" id="category-icon" name="icon" value="" />
                                <div class="media-preview" id="category-icon-preview">
                                    <span class="dashicons dashicons-tag no-media"></span>
                                </div>
                                <button type="button" class="button media-upload-btn" data-target="category-icon">Select Icon</button>
                                <button type="button" class="button media-remove-btn" data-target="category-icon" style="display:none;">Remove</button>
                            </div>
                        </div>
                    </form>
                </div>
                <div class="modal-footer">
                    <div class="modal-footer-left"></div>
                    <div class="modal-footer-right">
                        <button type="button" class="button" id="category-cancel-btn">Cancel</button>
                        <button type="button" class="button button-primary" id="category-save-btn">Save Category</button>
                    </div>
                </div>
            </div>
        </div>
        <?php
    }

    /**
     * Render the export modal.
     */
    private function render_export_modal()
    {
        ?>
        <div id="export-modal" class="clear-map-3-modal" style="display:none;">
            <div class="modal-backdrop"></div>
            <div class="modal-content modal-content-sm">
                <div class="modal-header">
                    <h2>Export POIs</h2>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body">
                    <p>Choose export format:</p>
                    <div class="export-options">
                        <label class="export-option">
                            <input type="radio" name="export_format" value="csv" checked />
                            <span class="export-option-label">
                                <strong>CSV</strong>
                                <small>Spreadsheet compatible</small>
                            </span>
                        </label>
                        <label class="export-option">
                            <input type="radio" name="export_format" value="json" />
                            <span class="export-option-label">
                                <strong>JSON</strong>
                                <small>Developer friendly</small>
                            </span>
                        </label>
                    </div>
                    <p class="export-note">
                        <span class="dashicons dashicons-info"></span>
                        <span id="export-selection-count">All POIs will be exported.</span>
                    </p>
                </div>
                <div class="modal-footer">
                    <div class="modal-footer-left"></div>
                    <div class="modal-footer-right">
                        <button type="button" class="button" id="export-cancel-btn">Cancel</button>
                        <button type="button" class="button button-primary" id="export-confirm-btn">
                            <span class="dashicons dashicons-download" style="vertical-align: text-bottom;"></span>
                            Export
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <?php
    }

    private function render_activity_log()
    {
        // Simple activity tracking
        $activities = get_option('clear_map3_activity', array());

        if (empty($activities)) {
            echo '<p>No recent activity</p>';
            return;
        }

        echo '<ul class="activity-list">';
        foreach (array_slice($activities, 0, 5) as $activity) {
            echo '<li>';
            echo '<span class="activity-time">' . esc_html($activity['time']) . '</span>';
            echo '<span class="activity-action">' . esc_html($activity['action']) . '</span>';
            echo '</li>';
        }
        echo '</ul>';
    }
}
