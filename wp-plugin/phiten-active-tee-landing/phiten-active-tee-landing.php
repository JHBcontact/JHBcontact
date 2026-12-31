<?php
/**
 * Plugin Name: Phiten Active Tee Landing Page
 * Description: Landing page Phiten Active Tee Spring 2027 (5 sắc màu - 5 cá tính), kèm trang Admin chỉnh sửa nội dung text và xuất file tổng hợp đơn hàng CSV.
 * Version: 2.6.0
 * Author: Phiten Vietnam
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'PHITEN_AT_VERSION', '2.6.0' );
define( 'PHITEN_AT_DIR', plugin_dir_path( __FILE__ ) );
define( 'PHITEN_AT_URL', plugin_dir_url( __FILE__ ) );
define( 'PHITEN_AT_OPT_CONTENT', 'phiten_at_content_v2' );

/**
 * Cache-busting asset version based on file modification timestamp.
 */
function phiten_at_asset_ver( $rel_path ) {
	$full = PHITEN_AT_DIR . ltrim( $rel_path, '/' );
	return file_exists( $full ) ? (string) filemtime( $full ) : PHITEN_AT_VERSION;
}

/**
 * Register Custom Post Type for orders.
 */
function phiten_at_register_order_cpt() {
	register_post_type(
		'phiten_order',
		array(
			'labels'       => array(
				'name'          => 'Đơn Áo Phiten',
				'singular_name' => 'Đơn Áo Phiten',
			),
			'public'       => false,
			'show_ui'      => false,
			'supports'     => array( 'title', 'editor' ),
		)
	);
}
add_action( 'init', 'phiten_at_register_order_cpt' );

/**
 * Read saved content overrides from wp_options.
 */
function phiten_at_get_saved_content() {
	$raw = get_option( PHITEN_AT_OPT_CONTENT, '' );
	if ( empty( $raw ) ) {
		return null;
	}
	$decoded = is_array( $raw ) ? $raw : json_decode( (string) $raw, true );
	if ( ! is_array( $decoded ) ) {
		return null;
	}
	$map = array(
		'Pre-order Ngay' => 'Đặt Hàng Ngay',
		'Pre-order ngay — từ 499.000đ' => 'Đặt hàng ngay — từ 499.000đ',
		'Pre-order • Spring 2027' => 'Có Sẵn • Đặt Hàng Ngay',
		'Đặt Hàng Ngay • Spring 2027' => 'Có Sẵn • Đặt Hàng Ngay',
		'Phiên bản giới hạn, sản xuất theo đơn đặt hàng' => 'Áo thun thể thao chính hãng — Có sẵn giao ngay',
		'Hỗ Trợ Pre-Order & Đồng Phục CLB' => 'Hỗ Trợ Đặt Hàng & Đồng Phục CLB',
		'Phù hợp cả khách lẻ đặt trước lẫn các câu lạc bộ Pickleball, cầu lông, chạy bộ cần đồng phục 5 sắc màu đồng bộ.' => 'Phù hợp cả khách lẻ đặt hàng ngay lẫn các câu lạc bộ Pickleball, cầu lông, chạy bộ cần đồng phục 5 sắc màu đồng bộ.',
		'ĐẶT TRƯỚC TRỰC TIẾP TỪ HÃNG' => 'ĐẶT HÀNG TRỰC TIẾP TỪ HÃNG',
		'Thông Tin Đặt Áo (Pre-Order)' => 'Thông Tin Đặt Hàng Ngay',
		'Xác Nhận Pre-Order Ngay' => 'Xác Nhận Đặt Hàng Ngay',
		'Ưu đãi CLB & đặt trước' => 'Đồng phục CLB & đặt theo nhóm',
		'SÀN TMĐT' => 'WEBSITE PHITEN',
	);
	array_walk_recursive(
		$decoded,
		function ( &$val, $key ) use ( $map ) {
			if ( ! is_string( $val ) ) {
				return;
			}
			if ( isset( $map[ $val ] ) ) {
				$val = $map[ $val ];
			} elseif ( 'subtitle' === $key && ( false !== stripos( $val, 'pre-order' ) || false !== stripos( $val, 'giảm ngay 10%' ) || false !== stripos( $val, 'từ 3 áo' ) ) ) {
				$val = 'Chọn màu áo, size và số lượng bên dưới để đặt hàng ngay Phiten Active Tee Spring 2027.';
			}
		}
	);
	return $decoded;
}

function phiten_at_get_color_keys( ?array $saved = null ) {
	$keys = array();
	if ( is_array( $saved ) && ! empty( $saved['colors'] ) && is_array( $saved['colors'] ) ) {
		foreach ( $saved['colors'] as $c ) {
			if ( is_array( $c ) && ! empty( $c['key'] ) ) {
				$k = trim( (string) $c['key'] );
				if ( '' !== $k && ! in_array( $k, $keys, true ) ) {
					$keys[] = $k;
				}
			}
		}
	}
	return ! empty( $keys ) ? $keys : array( 'navy', 'aqua', 'green', 'pink', 'orange' );
}

function phiten_at_get_color_names( ?array $saved = null ) {
	$map = array(
		'navy'   => 'Deep Navy',
		'aqua'   => 'Aqua Splash',
		'green'  => 'Pistachio Green',
		'pink'   => 'Pop Pink',
		'orange' => 'Energy Orange',
		'combo5' => 'Combo 5 Màu',
	);
	if ( is_array( $saved ) && ! empty( $saved['colors'] ) && is_array( $saved['colors'] ) ) {
		foreach ( $saved['colors'] as $c ) {
			if ( is_array( $c ) && ! empty( $c['key'] ) && isset( $c['name'] ) ) {
				$map[ (string) $c['key'] ] = (string) $c['name'];
			}
		}
	}
	if ( is_array( $saved ) && ! empty( $saved['pricing']['comboLabel'] ) ) {
		$map['combo5'] = (string) $saved['pricing']['comboLabel'];
	}
	return $map;
}

function phiten_at_get_sizes( ?array $saved = null ) {
	$sizes = array();
	if ( is_array( $saved ) && ! empty( $saved['sizeGuide']['rows'] ) && is_array( $saved['sizeGuide']['rows'] ) ) {
		foreach ( $saved['sizeGuide']['rows'] as $row ) {
			if ( is_array( $row ) && ! empty( $row['size'] ) ) {
				$sz = strtoupper( trim( (string) $row['size'] ) );
				if ( '' !== $sz && ! in_array( $sz, $sizes, true ) ) {
					$sizes[] = $sz;
				}
			}
		}
	}
	return ! empty( $sizes ) ? $sizes : array( 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL' );
}

function phiten_at_normalize_inventory( ?array $saved = null ) {
	$colors    = phiten_at_get_color_keys( $saved );
	$sizes     = phiten_at_get_sizes( $saved );
	$saved_inv = ( is_array( $saved ) && isset( $saved['inventory'] ) && is_array( $saved['inventory'] ) ) ? $saved['inventory'] : array();
	$out       = array();
	foreach ( $colors as $ck ) {
		$out[ $ck ]  = array();
		$saved_color = ( isset( $saved_inv[ $ck ] ) && is_array( $saved_inv[ $ck ] ) ) ? $saved_inv[ $ck ] : array();
		foreach ( $sizes as $sz ) {
			$raw_val = null;
			if ( array_key_exists( $sz, $saved_color ) ) {
				$raw_val = $saved_color[ $sz ];
			} else {
				foreach ( $saved_color as $sk => $sv ) {
					if ( strtoupper( (string) $sk ) === $sz ) {
						$raw_val = $sv;
						break;
					}
				}
			}
			$out[ $ck ][ $sz ] = ( null === $raw_val ) ? 20 : max( 0, min( 99999, (int) $raw_val ) );
		}
	}
	return $out;
}

function phiten_at_is_auto_deduct( ?array $saved = null ) {
	if ( is_array( $saved ) && isset( $saved['stockSettings'] ) && is_array( $saved['stockSettings'] ) && array_key_exists( 'autoDeduct', $saved['stockSettings'] ) ) {
		return (bool) $saved['stockSettings']['autoDeduct'];
	}
	return true;
}

function phiten_at_build_stock_demand( array $items, array $valid_colors ) {
	$demand = array();
	foreach ( $items as $it ) {
		if ( ! is_array( $it ) ) {
			continue;
		}
		$ck = trim( (string) ( $it['colorKey'] ?? '' ) );
		$sz = strtoupper( trim( (string) ( $it['size'] ?? 'L' ) ) );
		$q  = max( 0, (int) ( $it['qty'] ?? 0 ) );
		if ( '' === $ck || '' === $sz || $q <= 0 ) {
			continue;
		}
		$targets = ( 'combo5' === $ck ) ? $valid_colors : ( in_array( $ck, $valid_colors, true ) ? array( $ck ) : array() );
		foreach ( $targets as $tk ) {
			if ( ! isset( $demand[ $tk ] ) ) {
				$demand[ $tk ] = array();
			}
			$demand[ $tk ][ $sz ] = ( $demand[ $tk ][ $sz ] ?? 0 ) + $q;
		}
	}
	return $demand;
}

function phiten_at_check_stock_sufficiency( array $inventory, array $demand, ?array $saved = null ) {
	$names = phiten_at_get_color_names( $saved );
	foreach ( $demand as $ck => $size_map ) {
		foreach ( $size_map as $sz => $needed ) {
			if ( $needed <= 0 ) {
				continue;
			}
			$avail = (int) ( $inventory[ $ck ][ $sz ] ?? 0 );
			if ( $needed > $avail ) {
				$c_name = $names[ $ck ] ?? $ck;
				if ( $avail <= 0 ) {
					return sprintf( '%s — Size %s đã hết hàng, không thể đặt.', $c_name, $sz );
				}
				return sprintf( '%s — Size %s chỉ còn %d áo trong kho (yêu cầu %d áo).', $c_name, $sz, $avail, $needed );
			}
		}
	}
	return null;
}

function phiten_at_apply_inventory_delta( array $items, int $sign ) {
	$saved = phiten_at_get_saved_content();
	if ( ! is_array( $saved ) ) {
		$saved = array();
	}
	$inventory    = phiten_at_normalize_inventory( $saved );
	$valid_colors = phiten_at_get_color_keys( $saved );
	$demand       = phiten_at_build_stock_demand( $items, $valid_colors );
	if ( $sign < 0 ) {
		$err = phiten_at_check_stock_sufficiency( $inventory, $demand, $saved );
		if ( null !== $err ) {
			return array(
				'ok'        => false,
				'message'   => $err,
				'inventory' => $inventory,
			);
		}
	}
	foreach ( $demand as $ck => $size_map ) {
		if ( ! isset( $inventory[ $ck ] ) ) {
			$inventory[ $ck ] = array();
		}
		foreach ( $size_map as $sz => $q ) {
			$cur                   = (int) ( $inventory[ $ck ][ $sz ] ?? 0 );
			$inventory[ $ck ][ $sz ] = max( 0, $cur + ( $sign * $q ) );
		}
	}
	$saved['inventory'] = $inventory;
	update_option( PHITEN_AT_OPT_CONTENT, wp_json_encode( $saved, JSON_UNESCAPED_UNICODE ) );
	phiten_at_purge_site_caches();
	return array(
		'ok'        => true,
		'inventory' => $inventory,
	);
}

/**
 * Enqueue landing page styles and scripts (idempotent + cache-busted).
 */
function phiten_at_enqueue_assets() {
	static $enqueued = false;
	if ( $enqueued ) {
		return;
	}
	$enqueued = true;

	wp_enqueue_style(
		'phiten-at-fonts',
		'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap',
		array(),
		null
	);
	wp_enqueue_style(
		'phiten-at-styles',
		PHITEN_AT_URL . 'styles.css',
		array(),
		phiten_at_asset_ver( 'styles.css' )
	);
	wp_enqueue_script(
		'phiten-at-defaults',
		PHITEN_AT_URL . 'data/default-content.js',
		array(),
		phiten_at_asset_ver( 'data/default-content.js' ),
		true
	);
	wp_enqueue_script(
		'phiten-at-script',
		PHITEN_AT_URL . 'app.js',
		array( 'phiten-at-defaults' ),
		phiten_at_asset_ver( 'app.js' ),
		true
	);

	wp_localize_script(
		'phiten-at-script',
		'PHITEN_LP_DATA',
		array(
			'assetsUrl' => PHITEN_AT_URL . 'assets/',
			'ajaxUrl'   => admin_url( 'admin-ajax.php' ),
			'nonce'     => wp_create_nonce( 'phiten_at_order_nonce' ),
			'content'   => phiten_at_get_saved_content(),
		)
	);
}

function phiten_at_is_landing_page() {
	if ( ! is_singular() ) {
		return false;
	}
	$post_id  = get_queried_object_id();
	$template = get_page_template_slug( $post_id );
	$post     = get_post( $post_id );
	$has_sc   = $post && ( has_shortcode( $post->post_content, 'phiten_active_tee_landing' ) || has_shortcode( $post->post_content, 'phiten_shirt_landing' ) );
	return ( 'phiten-active-tee-canvas' === $template || $has_sc );
}

/**
 * Enqueue styles in <head> early when page uses canvas template or shortcodes.
 */
function phiten_at_maybe_enqueue_early() {
	if ( phiten_at_is_landing_page() ) {
		phiten_at_enqueue_assets();
	}
}
add_action( 'wp_enqueue_scripts', 'phiten_at_maybe_enqueue_early' );

function phiten_at_default_head_scripts() {
	return "<script async src=\"https://www.googletagmanager.com/gtm.js?id=GTM-5VCFQR2Z\"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('js', new Date());\n</script>";
}

function phiten_at_sanitize_head_scripts( $raw ) {
	$clean = str_replace( "\0", '', (string) $raw );
	$clean = preg_replace( '/<\?(?:php|=)?[\s\S]*?(?:\?>|$)/i', '', $clean );
	return trim( (string) $clean );
}

function phiten_at_is_valid_head_scripts( $snippet ) {
	if ( '' === $snippet ) {
		return true;
	}
	if ( preg_match( '/<\/?(?:html|head|body)\b/i', $snippet ) ) {
		return false;
	}
	return (bool) preg_match( '/^\s*(?:<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<noscript\b[^>]*>[\s\S]*?<\/noscript>|<meta\b[^>]*\/?>|<link\b[^>]*\/?>|\s)+\s*$/i', $snippet );
}

function phiten_at_get_head_scripts() {
	$opt = get_option( 'phiten_at_head_scripts', null );
	if ( null === $opt ) {
		return phiten_at_default_head_scripts();
	}
	return phiten_at_sanitize_head_scripts( $opt );
}

/**
 * Output Admin-configured tracking scripts (defaults to GTM-5VCFQR2Z) in <head> on landing pages.
 */
function phiten_at_output_gtm_head() {
	static $printed = false;
	if ( $printed || ! phiten_at_is_landing_page() ) {
		return;
	}
	$scripts = phiten_at_get_head_scripts();
	if ( '' !== $scripts ) {
		$printed = true;
		echo $scripts . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	}
}
add_action( 'wp_head', 'phiten_at_output_gtm_head', 2 );

function phiten_at_extract_gsc_token( $raw ) {
	$trimmed = trim( str_replace( array( "\r", "\n", "\0" ), '', (string) $raw ) );
	if ( '' === $trimmed ) {
		return '';
	}
	if ( preg_match( '/\bcontent\s*=\s*["\']([^"\']+)["\']/i', $trimmed, $m ) ) {
		$trimmed = trim( $m[1] );
	}
	return preg_match( '/^[A-Za-z0-9._-]{8,128}$/', $trimmed ) ? $trimmed : '';
}

function phiten_at_get_gsc_token() {
	$opt = get_option( 'phiten_at_gsc_verification', null );
	if ( null === $opt ) {
		return 'Dyh2c-QY6TzD2Fo-MuEfUprxcQqKK4H6FKuckectQok';
	}
	return phiten_at_extract_gsc_token( $opt );
}

/**
 * Output Google Search Console verification meta tag in <head>.
 */
function phiten_at_output_gsc_meta() {
	static $printed = false;
	if ( $printed ) {
		return;
	}
	$token = phiten_at_get_gsc_token();
	if ( '' !== $token ) {
		$printed = true;
		echo '<meta name="google-site-verification" content="' . esc_attr( $token ) . '" />' . "\n";
	}
}
add_action( 'wp_head', 'phiten_at_output_gsc_meta', 1 );

function phiten_at_resolve_media_url( $val, $assets_url ) {
	$s = trim( (string) $val );
	if ( '' === $s ) {
		return '';
	}
	if ( preg_match( '#^(data:|blob:|https?://|//|/)#i', $s ) ) {
		return $s;
	}
	return $assets_url . ltrim( preg_replace( '#^assets/#i', '', $s ), '/' );
}

/**
 * Render landing page HTML body (with saved custom images hydrated server-side to avoid default flash).
 */
function phiten_at_render_markup() {
	$assets_url = PHITEN_AT_URL . 'assets/';
	$saved      = phiten_at_get_saved_content();
	$saved_imgs = ( is_array( $saved ) && isset( $saved['images'] ) && is_array( $saved['images'] ) ) ? $saved['images'] : array();
	$slot_src   = function( $slot, $default_file ) use ( $saved_imgs, $assets_url ) {
		if ( array_key_exists( $slot, $saved_imgs ) ) {
			return phiten_at_resolve_media_url( $saved_imgs[ $slot ], $assets_url );
		}
		return $assets_url . $default_file;
	};
	$saved_colors      = ( is_array( $saved ) && isset( $saved['colors'] ) && is_array( $saved['colors'] ) ) ? $saved['colors'] : array();
	$first_color       = ( isset( $saved_colors[0] ) && is_array( $saved_colors[0] ) ) ? $saved_colors[0] : null;
	$first_shirt       = $assets_url . 'shirt-navy-front.png';
	$first_order_shirt = $assets_url . 'shirt-navy-3d.png';
	if ( $first_color && array_key_exists( 'frontImg', $first_color ) ) {
		$first_shirt = phiten_at_resolve_media_url( $first_color['frontImg'], $assets_url );
	}
	if ( $first_color && array_key_exists( 'orderImg', $first_color ) ) {
		$resolved_order = phiten_at_resolve_media_url( $first_color['orderImg'], $assets_url );
		$first_order_shirt = '' !== $resolved_order ? $resolved_order : $first_shirt;
	} elseif ( $first_color && array_key_exists( 'frontImg', $first_color ) ) {
		$first_order_shirt = $first_shirt;
	}
	ob_start();
	include PHITEN_AT_DIR . 'template-parts/landing-body.php';
	return ob_get_clean();
}

/**
 * Shortcode [phiten_active_tee_landing] (also keeps [phiten_shirt_landing] alias).
 */
function phiten_at_shortcode() {
	phiten_at_enqueue_assets();
	return phiten_at_render_markup();
}
add_shortcode( 'phiten_active_tee_landing', 'phiten_at_shortcode' );
add_shortcode( 'phiten_shirt_landing', 'phiten_at_shortcode' );

/**
 * Add standalone full-width Page Template.
 */
function phiten_at_add_page_template( $templates ) {
	$templates['phiten-active-tee-canvas'] = 'Phiten Active Tee (Toàn màn hình)';
	return $templates;
}
add_filter( 'theme_page_templates', 'phiten_at_add_page_template' );

function phiten_at_load_canvas_template( $template ) {
	if ( is_page() ) {
		$selected = get_page_template_slug( get_queried_object_id() );
		if ( 'phiten-active-tee-canvas' === $selected ) {
			return PHITEN_AT_DIR . 'canvas-template.php';
		}
	}
	return $template;
}
add_filter( 'template_include', 'phiten_at_load_canvas_template', 99 );

/**
 * AJAX submit order handler.
 */
function phiten_at_handle_order() {
	check_ajax_referer( 'phiten_at_order_nonce', 'nonce' );

	$hp_val = isset( $_POST['website_url'] ) ? trim( (string) wp_unslash( $_POST['website_url'] ) ) : '';
	if ( '' !== $hp_val ) {
		wp_send_json_error( array( 'message' => 'Yêu cầu không hợp lệ.' ) );
	}

	$ip_key = 'phiten_order_rl_' . md5( (string) ( $_SERVER['REMOTE_ADDR'] ?? 'unknown' ) );
	$hits   = (int) get_transient( $ip_key );
	if ( $hits >= 20 ) {
		wp_send_json_error( array( 'message' => 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.' ) );
	}
	set_transient( $ip_key, $hits + 1, 600 );

	$order_id      = isset( $_POST['order_id'] ) ? sanitize_text_field( wp_unslash( $_POST['order_id'] ) ) : ( 'PT-' . gmdate( 'Ymd-His' ) );
	$name          = isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '';
	$phone         = isset( $_POST['phone'] ) ? sanitize_text_field( wp_unslash( $_POST['phone'] ) ) : '';
	$email         = isset( $_POST['email'] ) ? sanitize_email( wp_unslash( $_POST['email'] ) ) : '';
	$address       = isset( $_POST['address'] ) ? sanitize_text_field( wp_unslash( $_POST['address'] ) ) : '';
	$color_key     = isset( $_POST['color_key'] ) ? sanitize_text_field( wp_unslash( $_POST['color_key'] ) ) : 'navy';
	$color         = isset( $_POST['color'] ) ? sanitize_text_field( wp_unslash( $_POST['color'] ) ) : '';
	$items_raw     = isset( $_POST['items_json'] ) ? wp_unslash( $_POST['items_json'] ) : '';
	$size          = isset( $_POST['size'] ) ? sanitize_text_field( wp_unslash( $_POST['size'] ) ) : '';
	$qty           = isset( $_POST['qty'] ) ? absint( $_POST['qty'] ) : 0;
	$total_numeric = isset( $_POST['total_numeric'] ) ? absint( $_POST['total_numeric'] ) : 0;
	$total         = isset( $_POST['total'] ) ? sanitize_text_field( wp_unslash( $_POST['total'] ) ) : '';
	$raw_pm        = isset( $_POST['payment_method'] ) ? strtolower( trim( sanitize_text_field( wp_unslash( $_POST['payment_method'] ) ) ) ) : 'cod';
	$payment_method = ( 'qr_transfer' === $raw_pm || 'qr' === $raw_pm ) ? 'qr_transfer' : 'cod';
	$payment_label  = 'qr_transfer' === $payment_method ? 'Chuyển khoản QR' : 'COD (Thanh toán khi nhận hàng)';
	$initial_status = 'qr_transfer' === $payment_method ? 'Khách chuyển khoản - Chờ kế toán xác nhận' : 'Mới';
	$note          = isset( $_POST['note'] ) ? sanitize_textarea_field( wp_unslash( $_POST['note'] ) ) : '';

	if ( empty( $name ) || empty( $phone ) || empty( $email ) || empty( $address ) ) {
		wp_send_json_error( array( 'message' => 'Vui lòng nhập đầy đủ Họ tên, Số điện thoại, Email và Địa chỉ nhận hàng.' ) );
	}
	$phone_digits = preg_replace( '/\D+/', '', $phone );
	if ( strlen( $phone_digits ) < 9 || strlen( $phone_digits ) > 15 ) {
		wp_send_json_error( array( 'message' => 'Vui lòng nhập đúng Số điện thoại.' ) );
	}
	if ( ! is_email( $email ) ) {
		wp_send_json_error( array( 'message' => 'Định dạng Email không hợp lệ.' ) );
	}

	if ( $qty < 1 || $qty > 500 ) {
		wp_send_json_error( array( 'message' => 'Số lượng đặt hàng không hợp lệ.' ) );
	}

	$valid_colors = array( 'navy', 'aqua', 'green', 'pink', 'orange' );
	$default_sz   = strtoupper( trim( (string) $size ) ) ?: 'L';
	$clean_items  = array();
	if ( ! empty( $items_raw ) ) {
		$decoded_items = json_decode( (string) $items_raw, true );
		if ( ! is_array( $decoded_items ) ) {
			wp_send_json_error( array( 'message' => 'Dữ liệu phân bổ Màu & Size không hợp lệ.' ) );
		}
		$seen      = array();
		$sum_items = 0;
		foreach ( $decoded_items as $it ) {
			if ( ! is_array( $it ) ) {
				continue;
			}
			$ck = isset( $it['colorKey'] ) ? sanitize_text_field( $it['colorKey'] ) : '';
			$sz = isset( $it['size'] ) ? strtoupper( trim( sanitize_text_field( $it['size'] ) ) ) : $default_sz;
			$iq = isset( $it['qty'] ) ? absint( $it['qty'] ) : 0;
			if ( '' === $sz || strlen( $sz ) > 16 ) {
				wp_send_json_error( array( 'message' => 'Size của biến thể không hợp lệ.' ) );
			}
			$pair_key = $ck . '__' . $sz;
			if ( 'combo5' !== $ck ) {
				if ( ! in_array( $ck, $valid_colors, true ) || isset( $seen[ $pair_key ] ) || $iq <= 0 ) {
					wp_send_json_error( array( 'message' => 'Phân bổ Màu & Size không hợp lệ hoặc bị trùng.' ) );
				}
			} elseif ( isset( $seen[ $pair_key ] ) || $iq <= 0 ) {
				wp_send_json_error( array( 'message' => 'Phân bổ Combo & Size không hợp lệ hoặc bị trùng.' ) );
			}
			$seen[ $pair_key ] = true;
			$sum_items        += $iq;
			$clean_items[]     = array(
				'colorKey'  => $ck,
				'colorName' => isset( $it['colorName'] ) ? sanitize_text_field( $it['colorName'] ) : $ck,
				'size'      => $sz,
				'qty'       => $iq,
			);
		}
		if ( $sum_items !== $qty ) {
			wp_send_json_error( array( 'message' => 'Tổng phân bổ các dòng không khớp với tổng số lượng đặt.' ) );
		}
	}

	$saved_content = phiten_at_get_saved_content();
	if ( ! is_array( $saved_content ) ) {
		$saved_content = array();
	}
	$inventory     = phiten_at_normalize_inventory( $saved_content );
	$inv_colors    = phiten_at_get_color_keys( $saved_content );
	$stock_items   = ! empty( $clean_items ) ? $clean_items : ( ( '' !== $color_key && 'multi' !== $color_key ) ? array( array( 'colorKey' => $color_key, 'size' => $default_sz, 'qty' => $qty ) ) : array() );
	$demand        = phiten_at_build_stock_demand( $stock_items, $inv_colors );
	$stock_err     = phiten_at_check_stock_sufficiency( $inventory, $demand, $saved_content );
	if ( null !== $stock_err ) {
		wp_send_json_error(
			array(
				'outOfStock' => true,
				'inventory'  => $inventory,
				'message'    => $stock_err,
			)
		);
	}

	$stock_deducted = false;
	if ( phiten_at_is_auto_deduct( $saved_content ) && ! empty( $demand ) ) {
		foreach ( $demand as $ck => $size_map ) {
			foreach ( $size_map as $sz => $needed ) {
				$inventory[ $ck ][ $sz ] = max( 0, (int) ( $inventory[ $ck ][ $sz ] ?? 0 ) - $needed );
			}
		}
		$saved_content['inventory'] = $inventory;
		update_option( PHITEN_AT_OPT_CONTENT, wp_json_encode( $saved_content, JSON_UNESCAPED_UNICODE ) );
		phiten_at_purge_site_caches();
		$stock_deducted = true;
	}

	$summary = sprintf(
		"Mã đơn: %s\nThanh toán: %s\nTrạng thái: %s\nKhách hàng: %s\nSĐT: %s\nEmail: %s\nĐịa chỉ: %s\nMàu áo: %s\nSize: %s\nSố lượng: %d\nTạm tính: %s\nGhi chú: %s",
		$order_id,
		$payment_label,
		$initial_status,
		$name,
		$phone,
		$email,
		$address,
		$color,
		$size,
		$qty,
		$total,
		$note
	);

	$post_id = wp_insert_post(
		array(
			'post_type'    => 'phiten_order',
			'post_status'  => 'publish',
			'post_title'   => sprintf( '[%s] %s - %s (%s)', $order_id, $name, $phone, $color ),
			'post_content' => $summary,
		)
	);

	if ( is_wp_error( $post_id ) ) {
		wp_send_json_error( array( 'message' => 'Không thể lưu đơn hàng lúc này.' ) );
	}

	$meta = array(
		'_phiten_order_id'      => $order_id,
		'_phiten_name'          => $name,
		'_phiten_phone'         => $phone,
		'_phiten_email'         => $email,
		'_phiten_address'       => $address,
		'_phiten_color_key'     => $color_key,
		'_phiten_color_name'    => $color,
		'_phiten_items_json'    => wp_json_encode( $clean_items, JSON_UNESCAPED_UNICODE ),
		'_phiten_size'           => $size,
		'_phiten_qty'            => $qty,
		'_phiten_total_numeric'  => $total_numeric,
		'_phiten_total_text'     => $total,
		'_phiten_payment_method'  => $payment_method,
		'_phiten_payment_label'   => $payment_label,
		'_phiten_qr_cancel_hash'  => ( 'qr_transfer' === $payment_method && isset( $_POST['cancel_token'] ) && strlen( trim( (string) wp_unslash( $_POST['cancel_token'] ) ) ) >= 16 )
			? hash( 'sha256', trim( (string) wp_unslash( $_POST['cancel_token'] ) ) )
			: '',
		'_phiten_stock_deducted'  => $stock_deducted ? '1' : '0',
		'_phiten_note'            => $note,
		'_phiten_status'          => $initial_status,
	);
	foreach ( $meta as $k => $v ) {
		update_post_meta( $post_id, $k, $v );
	}

	phiten_at_send_order_notification(
		array(
			'id'                 => isset( $meta['_phiten_order_id'] ) ? $meta['_phiten_order_id'] : $order_id,
			'name'               => isset( $meta['_phiten_name'] ) ? $meta['_phiten_name'] : '',
			'phone'              => isset( $meta['_phiten_phone'] ) ? $meta['_phiten_phone'] : $phone,
			'email'              => isset( $meta['_phiten_email'] ) ? $meta['_phiten_email'] : '',
			'address'            => isset( $meta['_phiten_address'] ) ? $meta['_phiten_address'] : '',
			'colorName'          => isset( $meta['_phiten_color_name'] ) ? $meta['_phiten_color_name'] : '',
			'items'              => $clean_items,
			'size'               => isset( $meta['_phiten_size'] ) ? $meta['_phiten_size'] : '',
			'qty'                => isset( $meta['_phiten_qty'] ) ? $meta['_phiten_qty'] : 1,
			'totalText'          => isset( $meta['_phiten_total_text'] ) ? $meta['_phiten_total_text'] : '',
			'paymentMethod'      => $payment_method,
			'paymentMethodLabel' => $payment_label,
			'status'             => $initial_status,
			'note'               => isset( $meta['_phiten_note'] ) ? $meta['_phiten_note'] : '',
		),
		false
	);

	wp_send_json_success(
		array(
			'message'   => sprintf( 'Đặt hàng thành công (%s)! Phiten Vietnam sẽ liên hệ xác nhận qua SĐT %s.', $order_id, $phone ),
			'inventory' => $inventory,
		)
	);
}
add_action( 'wp_ajax_phiten_submit_order', 'phiten_at_handle_order' );
add_action( 'wp_ajax_nopriv_phiten_submit_order', 'phiten_at_handle_order' );

/**
 * Cancel an unconfirmed pending QR transfer order when customer goes back to change payment method.
 */
function phiten_at_cancel_pending_qr() {
	check_ajax_referer( 'phiten_at_order_nonce', 'nonce' );

	$order_id     = isset( $_POST['order_id'] ) ? sanitize_text_field( wp_unslash( $_POST['order_id'] ) ) : '';
	$cancel_token = isset( $_POST['cancel_token'] ) ? trim( (string) wp_unslash( $_POST['cancel_token'] ) ) : '';
	if ( '' === $order_id || strlen( $cancel_token ) < 16 ) {
		wp_send_json_error( array( 'message' => 'Yêu cầu không hợp lệ.' ) );
	}

	$sent_hash = hash( 'sha256', $cancel_token );
	$posts     = get_posts(
		array(
			'post_type'      => 'phiten_order',
			'post_status'    => 'publish',
			'posts_per_page' => 1,
			'meta_key'       => '_phiten_order_id',
			'meta_value'     => $order_id,
		)
	);
	$updated_inv = null;
	if ( ! empty( $posts ) ) {
		$p           = $posts[0];
		$stored_hash = (string) get_post_meta( $p->ID, '_phiten_qr_cancel_hash', true );
		if ( '' === $stored_hash || ! hash_equals( $stored_hash, $sent_hash ) ) {
			wp_send_json_error( array( 'message' => 'Không có quyền hủy đơn tạm này.' ) );
		}
		$status = (string) get_post_meta( $p->ID, '_phiten_status', true );
		if ( 'Khách chuyển khoản - Chờ kế toán xác nhận' !== $status ) {
			wp_send_json_error(
				array(
					'alreadyConfirmed' => true,
					'message'          => 'Đơn hàng này đã được xử lý hoặc kế toán đã xác nhận, không thể quay lại đổi phương thức.',
				)
			);
		}
		if ( '1' === (string) get_post_meta( $p->ID, '_phiten_stock_deducted', true ) ) {
			$items_raw_c = get_post_meta( $p->ID, '_phiten_items_json', true );
			$items_arr_c = $items_raw_c ? json_decode( (string) $items_raw_c, true ) : array();
			if ( empty( $items_arr_c ) || ! is_array( $items_arr_c ) ) {
				$ck_c = (string) get_post_meta( $p->ID, '_phiten_color_key', true );
				$sz_c = (string) get_post_meta( $p->ID, '_phiten_size', true ) ?: 'L';
				$q_c  = (int) get_post_meta( $p->ID, '_phiten_qty', true );
				if ( '' !== $ck_c && 'multi' !== $ck_c && $q_c > 0 ) {
					$items_arr_c = array( array( 'colorKey' => $ck_c, 'size' => $sz_c, 'qty' => $q_c ) );
				} else {
					$items_arr_c = array();
				}
			}
			$delta_res   = phiten_at_apply_inventory_delta( $items_arr_c, 1 );
			$updated_inv = $delta_res['inventory'] ?? null;
		}
		wp_delete_post( $p->ID, true );
	}
	wp_send_json_success(
		array(
			'cancelled' => true,
			'inventory' => $updated_inv,
		)
	);
}
add_action( 'wp_ajax_phiten_cancel_pending_qr', 'phiten_at_cancel_pending_qr' );
add_action( 'wp_ajax_nopriv_phiten_cancel_pending_qr', 'phiten_at_cancel_pending_qr' );

/**
 * Add Admin Menu: Phiten Active Tee (Orders Export + Text Editor).
 */
function phiten_at_register_admin_menu() {
	add_menu_page(
		'Phiten Active Tee',
		'Phiten Active Tee',
		'manage_options',
		'phiten-active-tee',
		'phiten_at_render_admin_page',
		'dashicons-products',
		26
	);
}
add_action( 'admin_menu', 'phiten_at_register_admin_menu' );

/**
 * Send HTML notification email to designated Gmail(s) with link to WP Admin Orders.
 */
function phiten_at_send_order_notification( array $order, bool $is_test = false ) {
	$cfg = get_option( 'phiten_at_notify_settings', array() );
	if ( ! $is_test && is_array( $cfg ) && array_key_exists( 'enabled', $cfg ) && ! $cfg['enabled'] ) {
		return false;
	}

	$raw_emails = ( is_array( $cfg ) && ! empty( $cfg['emails'] ) ) ? (string) $cfg['emails'] : (string) get_option( 'admin_email' );
	$recipients = array();
	foreach ( preg_split( '/[\s,;]+/', $raw_emails, -1, PREG_SPLIT_NO_EMPTY ) as $candidate ) {
		$clean = sanitize_email( $candidate );
		if ( $clean && is_email( $clean ) ) {
			$recipients[ strtolower( $clean ) ] = $clean;
		}
	}
	if ( empty( $recipients ) ) {
		return false;
	}

	$admin_url  = admin_url( 'admin.php?page=phiten-active-tee&tab=orders' );
	$order_id   = (string) ( $order['id'] ?? 'WP-ORDER' );
	$name       = (string) ( $order['name'] ?? '' );
	$phone      = (string) ( $order['phone'] ?? '' );
	$email      = (string) ( $order['email'] ?? '' );
	$address    = (string) ( $order['address'] ?? '' );
	$color_name  = (string) ( $order['colorName'] ?? '' );
	$size        = (string) ( $order['size'] ?? '' );
	$qty         = (int) ( $order['qty'] ?? 1 );
	$subtotal_num = (int) ( $order['subtotalNumeric'] ?? 0 );
	$ship_fee     = (int) ( $order['shippingFee'] ?? 0 );
	$total_text   = (string) ( $order['totalText'] ?? '' );
	$wp_price_sub = ( $ship_fee > 0 && $subtotal_num > 0 )
		? '<div style="margin-top:3px;font-size:12px;color:#64748b;">(Tiền áo: ' . esc_html( number_format( $subtotal_num, 0, ',', '.' ) . 'đ' ) . ' + Phí ship: ' . esc_html( number_format( $ship_fee, 0, ',', '.' ) . 'đ' ) . ')</div>'
		: '<div style="margin-top:3px;font-size:12px;color:#64748b;">(Có tính phí ship riêng)</div>';
	$pm_key      = strtolower( trim( (string) ( $order['paymentMethod'] ?? 'cod' ) ) );
	$is_qr       = ( 'qr_transfer' === $pm_key || 'qr' === $pm_key );
	$pm_label    = (string) ( $order['paymentMethodLabel'] ?? ( $is_qr ? 'Chuyển khoản QR' : 'COD (Thanh toán khi nhận hàng)' ) );
	$pm_short    = $is_qr ? 'Chuyển khoản QR' : 'COD';
	$order_status = (string) ( $order['status'] ?? ( $is_qr ? 'Khách chuyển khoản - Chờ kế toán xác nhận' : 'Mới' ) );
	$note        = (string) ( $order['note'] ?? '' );
	$order_items = ( ! empty( $order['items'] ) && is_array( $order['items'] ) ) ? $order['items'] : array();
	$product_html = '<strong>' . esc_html( $color_name ) . '</strong> • Size ' . esc_html( $size ) . ' • SL: ' . esc_html( (string) $qty );
	if ( ! empty( $order_items ) ) {
		$lines = array();
		foreach ( $order_items as $it ) {
			if ( ! is_array( $it ) ) {
				continue;
			}
			$cn = (string) ( $it['colorName'] ?? ( $it['colorKey'] ?? '' ) );
			$sz = (string) ( $it['size'] ?? $size ?: 'L' );
			$iq = (int) ( $it['qty'] ?? 1 );
			$lines[] = '<div>&bull; <strong>' . esc_html( $cn ) . '</strong> - Size <strong>' . esc_html( $sz ) . '</strong>: <strong>' . esc_html( (string) $iq ) . '</strong></div>';
		}
		if ( ! empty( $lines ) ) {
			$product_html = implode( '', $lines ) . '<div style="margin-top:4px;font-size:12px;color:#475569;">Tổng SL: <strong>' . esc_html( (string) $qty ) . '</strong></div>';
		}
	}

	$subject = $is_test
		? '[Phiten Active Tee] Email kiểm tra thông báo đơn hàng thành công'
		: sprintf( '[Phiten Active Tee] Đơn hàng mới %s — %s (%d áo) [%s]', $order_id, $name, $qty, $pm_short );

	$heading = $is_test ? 'Kết Nối Thông Báo Gmail Thành Công' : ( 'Đơn Hàng Mới #' . $order_id );
	$lead    = $is_test
		? 'Đây là email kiểm tra từ WordPress Admin Phiten Active Tee.'
		: ( $is_qr
			? 'Khách hàng vừa đặt đơn và chọn CHUYỂN KHOẢN QR (chờ kế toán xác nhận). Bấm nút bên dưới để mở trang Quản trị WordPress và xác nhận khi tiền về.'
			: 'Khách hàng vừa đặt hàng mới (COD - Thanh toán khi nhận hàng) trên Landing Page. Bấm nút bên dưới để mở trang Quản trị WordPress.' );

	$pm_badge_html = $is_qr
		? '<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#eef4ff;color:#003da5;border:1px solid #bfd3f8;font-weight:700;">Chuyển khoản QR</span>'
		: '<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;font-weight:700;">COD (Thanh toán khi nhận hàng)</span>';

	$note_row = $note !== ''
		? '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Ghi chú</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . nl2br( esc_html( $note ) ) . '</td></tr>'
		: '';

	$body = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #d5e0ef;border-radius:14px;overflow:hidden;background:#ffffff;">'
		. '<div style="background:#003da5;color:#ffffff;padding:22px 24px;">'
		. '<h2 style="margin:0;color:#ffffff;font-size:20px;">' . esc_html( $heading ) . '</h2>'
		. '<div style="font-size:13px;opacity:0.9;margin-top:4px;">Thời gian: ' . esc_html( wp_date( 'd/m/Y H:i:s' ) ) . '</div>'
		. '</div>'
		. '<div style="padding:22px 24px;color:#0f172a;font-size:14px;">'
		. '<p style="margin:0 0 18px;">' . esc_html( $lead ) . '</p>'
		. '<p style="text-align:center;margin:0 0 20px;"><a href="' . esc_url( $admin_url ) . '" style="display:inline-block;background:#003da5;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:8px;">Mở Trang Quản Trị Admin &rarr;</a></p>'
		. '<table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;">'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Mã đơn hàng</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#003da5;">' . esc_html( $order_id ) . '</td></tr>'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Thanh toán</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . $pm_badge_html . '</td></tr>'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Trạng thái</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:' . ( $is_qr ? '#c2410c' : '#0f172a' ) . ';">' . esc_html( $order_status ) . '</td></tr>'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Khách hàng</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;"><strong>' . esc_html( $name ) . '</strong> — ' . esc_html( $phone ) . '</td></tr>'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Email khách</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . esc_html( $email ) . '</td></tr>'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Địa chỉ</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . esc_html( $address ) . '</td></tr>'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Sản phẩm</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;line-height:1.5;">' . $product_html . '</td></tr>'
		. '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Tổng tạm tính</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;"><strong style="font-size:18px;color:#003da5;">' . esc_html( $total_text ) . '</strong>' . $wp_price_sub . '</td></tr>'
		. $note_row
		. '</table>'
		. '<p style="margin:18px 0 0;font-size:12px;color:#475569;">Link Admin: <a href="' . esc_url( $admin_url ) . '">' . esc_html( $admin_url ) . '</a></p>'
		. '</div></div>';

	$headers = array( 'Content-Type: text/html; charset=UTF-8' );
	if ( ! $is_test && is_email( $email ) ) {
		$headers[] = 'Reply-To: ' . $email;
	}

	return wp_mail( array_values( $recipients ), $subject, $body, $headers );
}

function phiten_at_enqueue_admin_media( $hook ) {
	if ( 'toplevel_page_phiten-active-tee' === $hook ) {
		wp_enqueue_media();
	}
}
add_action( 'admin_enqueue_scripts', 'phiten_at_enqueue_admin_media' );

/**
 * Collect WP orders as array.
 */
function phiten_at_get_wp_orders() {
	$posts = get_posts(
		array(
			'post_type'      => 'phiten_order',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'orderby'        => 'date',
			'order'          => 'DESC',
		)
	);

	$list = array();
	foreach ( $posts as $p ) {
		$items_raw     = get_post_meta( $p->ID, '_phiten_items_json', true );
		$decoded_items = json_decode( (string) $items_raw, true );
		$pm_key_val = get_post_meta( $p->ID, '_phiten_payment_method', true ) ?: 'cod';
		$pm_lbl_val = get_post_meta( $p->ID, '_phiten_payment_label', true ) ?: ( 'qr_transfer' === $pm_key_val ? 'Chuyển khoản QR' : 'COD (Thanh toán khi nhận hàng)' );
		$list[] = array(
			'postId'             => $p->ID,
			'id'                 => get_post_meta( $p->ID, '_phiten_order_id', true ) ?: ( 'WP-' . $p->ID ),
			'createdAt'          => $p->post_date,
			'name'               => get_post_meta( $p->ID, '_phiten_name', true ),
			'phone'              => get_post_meta( $p->ID, '_phiten_phone', true ),
			'email'              => get_post_meta( $p->ID, '_phiten_email', true ),
			'address'            => get_post_meta( $p->ID, '_phiten_address', true ),
			'colorKey'           => get_post_meta( $p->ID, '_phiten_color_key', true ),
			'colorName'          => get_post_meta( $p->ID, '_phiten_color_name', true ),
			'items'              => is_array( $decoded_items ) ? $decoded_items : array(),
			'size'               => get_post_meta( $p->ID, '_phiten_size', true ),
			'qty'                => (int) ( get_post_meta( $p->ID, '_phiten_qty', true ) ?: 1 ),
			'totalNumeric'       => (int) get_post_meta( $p->ID, '_phiten_total_numeric', true ),
			'totalText'          => get_post_meta( $p->ID, '_phiten_total_text', true ),
			'paymentMethod'      => $pm_key_val,
			'paymentMethodLabel' => $pm_lbl_val,
			'note'               => get_post_meta( $p->ID, '_phiten_note', true ),
			'status'             => get_post_meta( $p->ID, '_phiten_status', true ) ?: 'Mới',
		);
	}
	return $list;
}

/**
 * Handle WP Admin form saves (Save Content, Reset Content, Update Status, Delete Order).
 */
function phiten_at_admin_post_actions() {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'Không có quyền thực hiện.' );
	}
	check_admin_referer( 'phiten_at_admin_action' );

	$act = isset( $_POST['phiten_action'] ) ? sanitize_text_field( wp_unslash( $_POST['phiten_action'] ) ) : '';
	if ( 'save_notify_settings' === $act || 'test_notify_email' === $act ) {
		$prev_cfg = get_option( 'phiten_at_notify_settings', array() );
		$enabled  = isset( $_POST['notify_enabled'] ) && '1' === (string) wp_unslash( $_POST['notify_enabled'] );
		$raw_list = isset( $_POST['notify_emails'] ) ? sanitize_text_field( wp_unslash( $_POST['notify_emails'] ) ) : '';
		$emails   = array();
		foreach ( preg_split( '/[\s,;]+/', $raw_list, -1, PREG_SPLIT_NO_EMPTY ) as $candidate ) {
			$clean = sanitize_email( $candidate );
			if ( $clean && is_email( $clean ) ) {
				$emails[ strtolower( $clean ) ] = $clean;
			}
		}
		if ( empty( $emails ) && 'test_notify_email' === $act && ! empty( $prev_cfg['emails'] ) ) {
			foreach ( preg_split( '/[\s,;]+/', (string) $prev_cfg['emails'], -1, PREG_SPLIT_NO_EMPTY ) as $candidate ) {
				$clean = sanitize_email( $candidate );
				if ( $clean && is_email( $clean ) ) {
					$emails[ strtolower( $clean ) ] = $clean;
				}
			}
		}
		$new_cfg = array(
			'enabled' => 'test_notify_email' === $act && ! isset( $_POST['notify_emails'] )
				? ( ! isset( $prev_cfg['enabled'] ) || (bool) $prev_cfg['enabled'] )
				: $enabled,
			'emails'  => implode( ', ', array_values( $emails ) ),
		);
		update_option( 'phiten_at_notify_settings', $new_cfg );

		if ( 'test_notify_email' === $act ) {
			$ok = phiten_at_send_order_notification(
				array(
					'id'        => 'WP-TEST-' . wp_date( 'His' ),
					'name'      => 'Nguyễn Văn Test',
					'phone'     => '0353300088',
					'email'     => reset( $emails ) ?: get_option( 'admin_email' ),
					'address'   => 'TP. Hồ Chí Minh',
					'colorName' => 'Deep Navy',
					'size'      => 'L',
					'qty'       => 1,
					'totalText' => '499.000đ',
					'note'      => 'Email kiểm tra từ WordPress Admin Phiten Active Tee.',
				),
				true
			);
			$flag = $ok ? 'notify_tested=1' : 'notify_error=1';
			wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=orders&' . $flag ) );
			exit;
		}

		wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=orders&notify_saved=1' ) );
		exit;
	}

	if ( 'save_head_scripts' === $act ) {
		$raw_scripts = isset( $_POST['head_scripts'] ) ? wp_unslash( $_POST['head_scripts'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		$clean       = phiten_at_sanitize_head_scripts( $raw_scripts );
		if ( ! phiten_at_is_valid_head_scripts( $clean ) ) {
			wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=orders&head_scripts_error=1' ) );
			exit;
		}
		update_option( 'phiten_at_head_scripts', $clean );
		phiten_at_purge_site_caches();
		wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=orders&head_scripts_saved=1' ) );
		exit;
	}

	$return_tab = ( isset( $_POST['return_tab'] ) && 'images' === $_POST['return_tab'] ) ? 'images' : 'content';
	if ( 'save_content_json' === $act && isset( $_POST['content_json'] ) ) {
		$raw = wp_unslash( $_POST['content_json'] );
		$decoded = json_decode( $raw, true );
		if ( is_array( $decoded ) ) {
			update_option( PHITEN_AT_OPT_CONTENT, wp_json_encode( $decoded, JSON_UNESCAPED_UNICODE ) );
			phiten_at_purge_site_caches();
		}
		wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=' . $return_tab . '&saved=1' ) );
		exit;
	}

	if ( 'reset_content' === $act ) {
		delete_option( PHITEN_AT_OPT_CONTENT );
		phiten_at_purge_site_caches();
		wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=' . $return_tab . '&reset=1' ) );
		exit;
	}

	if ( 'save_inventory' === $act ) {
		$saved_content = phiten_at_get_saved_content();
		if ( ! is_array( $saved_content ) ) {
			$saved_content = array();
		}
		$posted_inv  = isset( $_POST['inv'] ) && is_array( $_POST['inv'] ) ? wp_unslash( $_POST['inv'] ) : array();
		$auto_deduct = isset( $_POST['auto_deduct'] ) && '1' === (string) wp_unslash( $_POST['auto_deduct'] );
		$colors      = phiten_at_get_color_keys( $saved_content );
		$sizes       = phiten_at_get_sizes( $saved_content );
		$clean_inv   = array();
		foreach ( $colors as $ck ) {
			$clean_inv[ $ck ] = array();
			foreach ( $sizes as $sz ) {
				$raw_v                   = $posted_inv[ $ck ][ $sz ] ?? 0;
				$clean_inv[ $ck ][ $sz ] = max( 0, min( 99999, absint( $raw_v ) ) );
			}
		}
		$saved_content['inventory']     = $clean_inv;
		$saved_content['stockSettings'] = array( 'autoDeduct' => $auto_deduct );
		update_option( PHITEN_AT_OPT_CONTENT, wp_json_encode( $saved_content, JSON_UNESCAPED_UNICODE ) );
		phiten_at_purge_site_caches();
		wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=inventory&inv_saved=1' ) );
		exit;
	}

	if ( 'update_status' === $act && isset( $_POST['post_id'], $_POST['status'] ) ) {
		$pid        = absint( $_POST['post_id'] );
		$new_status = sanitize_text_field( wp_unslash( $_POST['status'] ) );
		$old_status = (string) get_post_meta( $pid, '_phiten_status', true );
		$deducted   = '1' === (string) get_post_meta( $pid, '_phiten_stock_deducted', true );
		$restored   = '1' === (string) get_post_meta( $pid, '_phiten_stock_restored', true );

		$items_raw_u = get_post_meta( $pid, '_phiten_items_json', true );
		$items_arr_u = $items_raw_u ? json_decode( (string) $items_raw_u, true ) : array();
		if ( empty( $items_arr_u ) || ! is_array( $items_arr_u ) ) {
			$ck_u = (string) get_post_meta( $pid, '_phiten_color_key', true );
			$sz_u = (string) get_post_meta( $pid, '_phiten_size', true ) ?: 'L';
			$q_u  = (int) get_post_meta( $pid, '_phiten_qty', true );
			$items_arr_u = ( '' !== $ck_u && 'multi' !== $ck_u && $q_u > 0 ) ? array( array( 'colorKey' => $ck_u, 'size' => $sz_u, 'qty' => $q_u ) ) : array();
		}

		if ( 'Hủy' !== $old_status && 'Hủy' === $new_status && $deducted && ! empty( $items_arr_u ) ) {
			phiten_at_apply_inventory_delta( $items_arr_u, 1 );
			update_post_meta( $pid, '_phiten_stock_deducted', '0' );
			update_post_meta( $pid, '_phiten_stock_restored', '1' );
		} elseif ( 'Hủy' === $old_status && 'Hủy' !== $new_status && $restored && ! empty( $items_arr_u ) ) {
			$saved_c = phiten_at_get_saved_content();
			if ( phiten_at_is_auto_deduct( is_array( $saved_c ) ? $saved_c : null ) ) {
				$re_res = phiten_at_apply_inventory_delta( $items_arr_u, -1 );
				if ( empty( $re_res['ok'] ) ) {
					wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=orders&inv_error=1' ) );
					exit;
				}
				update_post_meta( $pid, '_phiten_stock_deducted', '1' );
				update_post_meta( $pid, '_phiten_stock_restored', '0' );
			}
		}

		update_post_meta( $pid, '_phiten_status', $new_status );
		wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=orders' ) );
		exit;
	}

	if ( 'delete_order' === $act && isset( $_POST['post_id'] ) ) {
		$pid = absint( $_POST['post_id'] );
		$st  = (string) get_post_meta( $pid, '_phiten_status', true );
		if ( '1' === (string) get_post_meta( $pid, '_phiten_stock_deducted', true ) && in_array( $st, array( 'Mới', 'Khách chuyển khoản - Chờ kế toán xác nhận' ), true ) ) {
			$items_raw_d = get_post_meta( $pid, '_phiten_items_json', true );
			$items_arr_d = $items_raw_d ? json_decode( (string) $items_raw_d, true ) : array();
			if ( empty( $items_arr_d ) || ! is_array( $items_arr_d ) ) {
				$ck_d = (string) get_post_meta( $pid, '_phiten_color_key', true );
				$sz_d = (string) get_post_meta( $pid, '_phiten_size', true ) ?: 'L';
				$q_d  = (int) get_post_meta( $pid, '_phiten_qty', true );
				$items_arr_d = ( '' !== $ck_d && 'multi' !== $ck_d && $q_d > 0 ) ? array( array( 'colorKey' => $ck_d, 'size' => $sz_d, 'qty' => $q_d ) ) : array();
			}
			if ( ! empty( $items_arr_d ) ) {
				phiten_at_apply_inventory_delta( $items_arr_d, 1 );
			}
		}
		wp_delete_post( $pid, true );
		wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee&tab=orders' ) );
		exit;
	}

	wp_safe_redirect( admin_url( 'admin.php?page=phiten-active-tee' ) );
	exit;
}
add_action( 'admin_post_phiten_at_admin_save', 'phiten_at_admin_post_actions' );

/**
 * Purge popular WordPress / Hostinger LiteSpeed page caches when landing content or images change.
 */
function phiten_at_purge_site_caches() {
	if ( function_exists( 'wp_cache_clear_cache' ) ) {
		wp_cache_clear_cache();
	}
	if ( function_exists( 'rocket_clean_domain' ) ) {
		rocket_clean_domain();
	}
	if ( function_exists( 'w3tc_flush_all' ) ) {
		w3tc_flush_all();
	}
	if ( function_exists( 'has_action' ) && has_action( 'litespeed_purge_all' ) ) {
		do_action( 'litespeed_purge_all' );
	}
	if ( function_exists( 'wpfc_clear_all_cache' ) ) {
		wpfc_clear_all_cache( true );
	}
	if ( function_exists( 'sg_cachepress_purge_cache' ) ) {
		sg_cachepress_purge_cache();
	}
}

/**
 * Server-side Export Orders Summary CSV (UTF-8 BOM for Vietnamese Excel).
 */
function phiten_at_export_csv() {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'Không có quyền thực hiện.' );
	}
	check_admin_referer( 'phiten_at_export_csv' );

	$orders = phiten_at_get_wp_orders();
	$filename = 'tong-hop-don-ao-phiten-' . gmdate( 'Y-m-d' ) . '.csv';

	header( 'Content-Type: text/csv; charset=UTF-8' );
	header( 'Content-Disposition: attachment; filename="' . $filename . '"' );
	echo "\xEF\xBB\xBF";

	$out = fopen( 'php://output', 'w' );
	fputcsv( $out, array( 'BÁO CÁO TỔNG HỢP ĐƠN ĐẶT ÁO — PHITEN ACTIVE TEE SPRING 2027' ) );
	fputcsv( $out, array( 'Ngày xuất', current_time( 'Y-m-d H:i' ) ) );
	fputcsv( $out, array() );
	fputcsv( $out, array( 'STT', 'Mã đơn', 'Thời gian đặt', 'Họ và tên', 'Số điện thoại', 'Email', 'Địa chỉ', 'Màu áo / Combo', 'Size', 'Số lượng', 'Tổng tiền (VNĐ)', 'Thanh toán', 'Ghi chú', 'Trạng thái' ) );

	$sum_qty = 0;
	$sum_rev = 0;
	$idx = 1;
	foreach ( $orders as $o ) {
		if ( 'Hủy' !== $o['status'] ) {
			if ( ! empty( $o['items'] ) ) {
				foreach ( $o['items'] as $it ) {
					$iq = (int) ( $it['qty'] ?? 0 );
					$sum_qty += ( isset( $it['colorKey'] ) && 'combo5' === $it['colorKey'] ) ? ( $iq * 5 ) : $iq;
				}
			} else {
				$sum_qty += ( 'combo5' === $o['colorKey'] ) ? ( $o['qty'] * 5 ) : $o['qty'];
			}
			$sum_rev += $o['totalNumeric'];
		}
		$detail_str = $o['colorName'];
		if ( ! empty( $o['items'] ) ) {
			$parts = array();
			foreach ( $o['items'] as $it ) {
				$parts[] = ( $it['colorName'] ?? ( $it['colorKey'] ?? '' ) ) . ' - Size ' . ( $it['size'] ?? $o['size'] ) . ': ' . (int) ( $it['qty'] ?? 1 );
			}
			$detail_str = implode( ' | ', $parts );
		}
		fputcsv(
			$out,
			array(
				$idx++,
				$o['id'],
				$o['createdAt'],
				$o['name'],
				"'" . $o['phone'],
				$o['email'],
				$o['address'],
				$detail_str,
				$o['size'],
				$o['qty'],
				$o['totalNumeric'],
				$o['paymentMethodLabel'] ?? 'COD (Thanh toán khi nhận hàng)',
				$o['note'],
				$o['status'],
			)
		);
	}
	fputcsv( $out, array() );
	fputcsv( $out, array( '', '', '', '', '', '', '', 'TỔNG HỢP (không tính đơn Hủy)', '', $sum_qty . ' áo', $sum_rev, '', '', '' ) );
	fclose( $out );
	exit;
}
add_action( 'admin_post_phiten_at_export_csv', 'phiten_at_export_csv' );

/**
 * Render WordPress Admin Page.
 */
function phiten_at_render_admin_page() {
	$tab = isset( $_GET['tab'] ) ? sanitize_text_field( wp_unslash( $_GET['tab'] ) ) : 'orders';
	$orders = phiten_at_get_wp_orders();
	$saved_content = phiten_at_get_saved_content();
	$export_url = wp_nonce_url( admin_url( 'admin-post.php?action=phiten_at_export_csv' ), 'phiten_at_export_csv' );

	$total_shirts = 0;
	$total_rev = 0;
	foreach ( $orders as $o ) {
		if ( 'Hủy' !== $o['status'] ) {
			if ( ! empty( $o['items'] ) ) {
				foreach ( $o['items'] as $it ) {
					$iq = (int) ( $it['qty'] ?? 0 );
					$total_shirts += ( isset( $it['colorKey'] ) && 'combo5' === $it['colorKey'] ) ? ( $iq * 5 ) : $iq;
				}
			} else {
				$total_shirts += ( 'combo5' === $o['colorKey'] ) ? ( $o['qty'] * 5 ) : $o['qty'];
			}
			$total_rev += $o['totalNumeric'];
		}
	}
	?>
	<div class="wrap">
		<h1>Phiten Active Tee Spring 2027 — Quản Trị &amp; Tổng Hợp Đơn</h1>
		<p>Dùng shortcode <code>[phiten_active_tee_landing]</code> hoặc chọn Page Template <strong>Phiten Active Tee (Toàn màn hình)</strong> trên bất kỳ trang nào.</p>

		<h2 class="nav-tab-wrapper">
			<a href="?page=phiten-active-tee&amp;tab=orders" class="nav-tab <?php echo 'orders' === $tab ? 'nav-tab-active' : ''; ?>">Tổng Hợp Đơn Hàng (<?php echo count( $orders ); ?>)</a>
			<a href="?page=phiten-active-tee&amp;tab=inventory" class="nav-tab <?php echo 'inventory' === $tab ? 'nav-tab-active' : ''; ?>">Quản Lý Tồn Kho Áo</a>
			<a href="?page=phiten-active-tee&amp;tab=content" class="nav-tab <?php echo 'content' === $tab ? 'nav-tab-active' : ''; ?>">Chỉnh Sửa Nội Dung Text</a>
			<a href="?page=phiten-active-tee&amp;tab=images" class="nav-tab <?php echo 'images' === $tab ? 'nav-tab-active' : ''; ?>">Quản Lý Hình Ảnh</a>
		</h2>

		<?php if ( 'orders' === $tab ) : ?>
			<?php
			$notify_cfg     = get_option( 'phiten_at_notify_settings', array() );
			$notify_enabled = ! is_array( $notify_cfg ) || ! array_key_exists( 'enabled', $notify_cfg ) || (bool) $notify_cfg['enabled'];
			$notify_emails  = ( is_array( $notify_cfg ) && ! empty( $notify_cfg['emails'] ) ) ? (string) $notify_cfg['emails'] : (string) get_option( 'admin_email' );
			$head_scripts   = phiten_at_get_head_scripts();
			?>
			<?php if ( isset( $_GET['notify_saved'] ) ) : ?>
				<div class="notice notice-success is-dismissible"><p>Đã lưu cấu hình Gmail nhận thông báo đơn hàng!</p></div>
			<?php elseif ( isset( $_GET['inv_error'] ) ) : ?>
				<div class="notice notice-error is-dismissible"><p>Không thể khôi phục đơn từ trạng thái Hủy vì tồn kho hiện tại không đủ.</p></div>
			<?php elseif ( isset( $_GET['head_scripts_saved'] ) ) : ?>
				<div class="notice notice-success is-dismissible"><p>Đã lưu đoạn mã Script theo dõi vào thẻ <code>&lt;head&gt;</code>!</p></div>
			<?php elseif ( isset( $_GET['head_scripts_error'] ) ) : ?>
				<div class="notice notice-error is-dismissible"><p>Đoạn mã Script không hợp lệ: vui lòng dán đầy đủ cặp thẻ <code>&lt;script&gt;...&lt;/script&gt;</code> (hoặc <code>&lt;meta&gt;</code> / <code>&lt;link&gt;</code>) đúng chuẩn.</p></div>
			<?php elseif ( isset( $_GET['notify_tested'] ) ) : ?>
				<div class="notice notice-success is-dismissible"><p>Đã gửi email kiểm tra qua WordPress (<code>wp_mail</code>)! Hãy kiểm tra hộp thư Gmail của bạn.</p></div>
			<?php elseif ( isset( $_GET['notify_error'] ) ) : ?>
				<div class="notice notice-error is-dismissible"><p><code>wp_mail()</code> chưa gửi được email kiểm tra. Hãy cài thêm plugin SMTP (như WP Mail SMTP) nếu máy chủ chặn mail PHP.</p></div>
			<?php endif; ?>

			<div style="margin: 18px 0; background:#fff; padding:16px 20px; border:1px solid #ccd0d4; border-radius:8px;">
				<h3 style="margin-top:0;">Thông Báo Đơn Hàng Mới Qua Gmail (Kèm Link Trang Admin)</h3>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
					<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
					<input type="hidden" name="action" value="phiten_at_admin_save" />
					<label style="display:inline-flex; align-items:center; gap:6px; font-weight:600;">
						<input type="checkbox" name="notify_enabled" value="1" <?php checked( $notify_enabled ); ?> />
						Bật gửi Gmail khi có đơn mới
					</label>
					<input type="text" name="notify_emails" class="regular-text" value="<?php echo esc_attr( $notify_emails ); ?>" placeholder="tenban@gmail.com (nhiều mail ngăn bởi dấu phẩy)" />
					<button type="submit" name="phiten_action" value="save_notify_settings" class="button button-primary">Lưu Cài Đặt Gmail</button>
					<button type="submit" name="phiten_action" value="test_notify_email" class="button">Gửi Email Kiểm Tra</button>
				</form>
				<p class="description" style="margin-bottom:0;">Link truy cập trang quản trị được đính kèm trong email: <code><?php echo esc_html( admin_url( 'admin.php?page=phiten-active-tee&tab=orders' ) ); ?></code></p>
			</div>

			<div style="margin: 18px 0; background:#fff; padding:16px 20px; border:1px solid #ccd0d4; border-radius:8px;">
				<h3 style="margin-top:0;">Gắn Script Theo Dõi Traffic (&lt;head&gt; — Google Tag / Analytics)</h3>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
					<input type="hidden" name="action" value="phiten_at_admin_save" />
					<textarea name="head_scripts" rows="6" class="large-text code" placeholder="<script async src=&quot;https://www.googletagmanager.com/gtm.js?id=...&quot;></script>"><?php echo esc_textarea( $head_scripts ); ?></textarea>
					<p class="submit" style="margin:10px 0 0;padding:0;">
						<button type="submit" name="phiten_action" value="save_head_scripts" class="button button-primary">Lưu &amp; Gắn Script Vào &lt;head&gt;</button>
					</p>
				</form>
				<p class="description" style="margin-bottom:0;">Thẻ xác minh Google Search Console (<code>google-site-verification</code>) vẫn được tự động giữ trong <code>&lt;head&gt;</code>.</p>
			</div>

			<div style="margin: 18px 0; display:flex; gap:16px; align-items:center; flex-wrap:wrap; background:#fff; padding:16px; border:1px solid #ccd0d4; border-radius:8px;">
				<div><strong>Tổng đơn:</strong> <?php echo count( $orders ); ?></div>
				<div><strong>Tổng áo sản xuất:</strong> <?php echo esc_html( $total_shirts ); ?> áo</div>
				<div><strong>Doanh thu tạm tính:</strong> <?php echo esc_html( number_format( $total_rev, 0, ',', '.' ) . 'đ' ); ?></div>
				<a href="<?php echo esc_url( $export_url ); ?>" class="button button-primary" style="margin-left:auto;">Xuất File Tổng Hợp (.CSV cho Excel)</a>
			</div>

			<table class="widefat fixed striped">
				<thead>
					<tr>
						<th>Mã đơn &amp; Thời gian</th>
						<th>Khách hàng &amp; Địa chỉ</th>
						<th>Màu áo &amp; Size</th>
						<th>SL</th>
						<th>Tạm tính</th>
						<th>Thanh toán</th>
						<th>Ghi chú</th>
						<th>Trạng thái</th>
						<th>Thao tác</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $orders ) ) : ?>
						<tr><td colspan="9">Chưa có đơn hàng nào được gửi từ Landing Page.</td></tr>
					<?php else : ?>
						<?php foreach ( $orders as $o ) : ?>
							<?php $is_qr_row = ( isset( $o['paymentMethod'] ) && 'qr_transfer' === $o['paymentMethod'] ); ?>
							<tr>
								<td><strong><?php echo esc_html( $o['id'] ); ?></strong><br/><small><?php echo esc_html( $o['createdAt'] ); ?></small></td>
								<td><strong><?php echo esc_html( $o['name'] ); ?></strong> — <?php echo esc_html( $o['phone'] ); ?><?php echo ! empty( $o['email'] ) ? '<br/><small>' . esc_html( $o['email'] ) . '</small>' : ''; ?><br/><small><?php echo esc_html( $o['address'] ); ?></small></td>
								<td>
									<?php if ( ! empty( $o['items'] ) ) : ?>
										<?php foreach ( $o['items'] as $it ) : ?>
											<div><strong><?php echo esc_html( ( $it['colorName'] ?? ( $it['colorKey'] ?? '' ) ) . ' - Size ' . ( $it['size'] ?? $o['size'] ) . ': ' . (int) ( $it['qty'] ?? 1 ) ); ?></strong></div>
										<?php endforeach; ?>
									<?php else : ?>
										<strong><?php echo esc_html( $o['colorName'] ); ?></strong><br/>Size: <?php echo esc_html( $o['size'] ); ?>
									<?php endif; ?>
								</td>
								<td><?php echo esc_html( $o['qty'] ); ?></td>
								<td><?php echo esc_html( $o['totalText'] ); ?></td>
								<td>
									<span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:700;<?php echo $is_qr_row ? 'background:#eef4ff;color:#003da5;border:1px solid #bfd3f8;' : 'background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;'; ?>">
										<?php echo $is_qr_row ? 'Chuyển khoản QR' : 'COD'; ?>
									</span>
								</td>
								<td><?php echo esc_html( $o['note'] ?: '—' ); ?></td>
								<td>
									<?php $st_is_pending_qr = ( 'Khách chuyển khoản - Chờ kế toán xác nhận' === $o['status'] ); ?>
									<div style="min-width:190px;max-width:240px;display:flex;flex-direction:column;gap:6px;">
										<div style="padding:5px 9px;border-radius:7px;font-size:12px;font-weight:700;line-height:1.35;white-space:normal;word-break:break-word;<?php echo $st_is_pending_qr ? 'background:#fff7ed;color:#c2410c;border:1px solid #fdba74;' : 'background:#f8fafc;color:#1e293b;border:1px solid #cbd5e1;'; ?>">
											<?php echo esc_html( $o['status'] ); ?>
										</div>
										<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:flex; gap:4px; margin:0;">
											<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
											<input type="hidden" name="action" value="phiten_at_admin_save" />
											<input type="hidden" name="phiten_action" value="update_status" />
											<input type="hidden" name="post_id" value="<?php echo esc_attr( $o['postId'] ); ?>" />
											<select name="status" onchange="this.form.submit()" style="width:100%;max-width:100%;">
												<?php foreach ( array( 'Mới', 'Khách chuyển khoản - Chờ kế toán xác nhận', 'Đã xác nhận', 'Đang giao', 'Hoàn thành', 'Hủy' ) as $st ) : ?>
													<option value="<?php echo esc_attr( $st ); ?>" <?php selected( $o['status'], $st ); ?>><?php echo esc_html( $st ); ?></option>
												<?php endforeach; ?>
											</select>
										</form>
									</div>
								</td>
								<td>
									<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
									<?php if ( 'Mới' === $o['status'] || 'Khách chuyển khoản - Chờ kế toán xác nhận' === $o['status'] ) : ?>
										<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="margin:0;">
											<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
											<input type="hidden" name="action" value="phiten_at_admin_save" />
											<input type="hidden" name="phiten_action" value="update_status" />
											<input type="hidden" name="post_id" value="<?php echo esc_attr( $o['postId'] ); ?>" />
											<input type="hidden" name="status" value="Đã xác nhận" />
											<button type="submit" class="button button-primary button-small">Đã xác nhận</button>
										</form>
									<?php endif; ?>
									<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="margin:0;" onsubmit="return confirm('Xóa đơn này?');">
										<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
										<input type="hidden" name="action" value="phiten_at_admin_save" />
										<input type="hidden" name="phiten_action" value="delete_order" />
										<input type="hidden" name="post_id" value="<?php echo esc_attr( $o['postId'] ); ?>" />
										<button type="submit" class="button button-small">Xóa</button>
									</form>
									</div>
								</td>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>
		<?php elseif ( 'images' === $tab ) : ?>
			<?php if ( isset( $_GET['saved'] ) ) : ?>
				<div class="notice notice-success is-dismissible"><p>Đã lưu thay đổi hình ảnh cho Landing Page!</p></div>
			<?php endif; ?>
			<div style="background:#fff; padding:20px; border:1px solid #ccd0d4; border-radius:8px; margin-top:16px;">
				<p><strong>Quản Lý Hình Ảnh Landing Page:</strong> Bạn có thể dùng Thư viện Media WordPress để tải lên / thay thế ảnh Banner, Logo, 5 Màu áo và Lookbook, hoặc xóa/ẩn từng ảnh bất kỳ.</p>
				<div id="wp-phiten-images-wrap"></div>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" id="wp-images-form" style="margin-top:16px;">
					<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
					<input type="hidden" name="action" value="phiten_at_admin_save" />
					<input type="hidden" name="phiten_action" value="save_content_json" />
					<input type="hidden" name="return_tab" value="images" />
					<input type="hidden" name="content_json" id="wp-images-json-input" value="" />
					<p class="submit">
						<button type="submit" class="button button-primary button-large">Lưu &amp; Áp Dụng Hình Ảnh</button>
					</p>
				</form>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" onsubmit="return confirm('Khôi phục toàn bộ nội dung và hình ảnh về mặc định?');">
					<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
					<input type="hidden" name="action" value="phiten_at_admin_save" />
					<input type="hidden" name="phiten_action" value="reset_content" />
					<input type="hidden" name="return_tab" value="images" />
					<button type="submit" class="button">Khôi phục tất cả mặc định</button>
				</form>
			</div>
			<script src="<?php echo esc_url( PHITEN_AT_URL . 'data/default-content.js' ); ?>"></script>
			<script>
			(function(){
				var assetsBase = <?php echo wp_json_encode( PHITEN_AT_URL . 'assets/' ); ?>;
				var saved = <?php echo wp_json_encode( $saved_content ); ?> || {};
				var emptyKeys = { banner1:1, banner2:1, arrowDown:1, logoColor:1, logoWhite:1, iconBlue:1, iconWhite:1, iconZalo:1, frontImg:1, backImg:1, img:1 };
				function cloneO(o){ return JSON.parse(JSON.stringify(o || {})); }
				function deepMerge(t, s){
					if(!s || typeof s !== 'object') return t;
					var o = Array.isArray(t) ? t.slice() : Object.assign({}, t);
					Object.keys(s).forEach(function(k){
						if(Array.isArray(s[k])) o[k] = s[k].slice();
						else if(s[k] && typeof s[k] === 'object' && o[k] && typeof o[k] === 'object') o[k] = deepMerge(o[k], s[k]);
						else if(s[k] !== undefined && s[k] !== null) o[k] = s[k];
					});
					return o;
				}
				var def = window.PHITEN_DEFAULT_CONTENT || {};
				var merged = deepMerge(cloneO(def), saved);
				if(!merged.images) merged.images = cloneO(def.images || {});
				function resolveSrc(v){
					if(!v) return '';
					var s = String(v).trim();
					if(/^(data:|blob:|https?:\/\/|\/\/|\/)/i.test(s)) return s;
					return assetsBase + s.replace(/^assets\//i, '');
				}
				function pickWpMedia(onSelect){
					if(!window.wp || !wp.media){ alert('Media Uploader chưa sẵn sàng.'); return; }
					var frame = wp.media({ title: 'Chọn hoặc Tải Ảnh Lên', button: { text: 'Sử dụng ảnh này' }, multiple: false });
					frame.on('select', function(){
						var att = frame.state().get('selection').first().toJSON();
						if(att && att.url) onSelect(att.url);
					});
					frame.open();
				}
				var slots = [
					['banner1', 'Banner chính đầu trang'],
					['banner15', 'Banner phụ dưới nút lướt xuống (Banner 1.5)'],
					['banner2', 'Banner thứ 2'],
					['arrowDown', 'Icon mũi tên lướt xuống'],
					['logoColor', 'Logo xanh đen chính hãng'],
					['logoWhite', 'Logo trắng Footer'],
					['iconBlue', 'Icon Phiten xanh'],
					['iconWhite', 'Icon Phiten trắng'],
					['iconZalo', 'Icon Zalo OA']
				];
				var wrap = document.getElementById('wp-phiten-images-wrap');
				function render(){
					var h = '<h3>1. Banner Chính, Logo &amp; Biểu Tượng</h3><table class="form-table">';
					slots.forEach(function(s){
						var k = s[0], label = s[1];
						var val = merged.images[k] !== undefined ? merged.images[k] : (def.images[k] || '');
						var src = resolveSrc(val);
						h += '<tr><th>'+label+'</th><td>';
						h += '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">';
						h += src ? '<img src="'+src+'" style="height:56px;width:auto;max-width:160px;object-fit:contain;border:1px solid #d5e0ef;padding:4px;border-radius:6px;background:#f8fafc" />' : '<span style="color:#94a3b8">Đã xóa / Đang ẩn</span>';
						h += '<input type="text" class="regular-text" data-wp-slot="'+k+'" value="'+String(val).replace(/"/g,'&quot;')+'" />';
						h += '<button type="button" class="button wp-pick-slot" data-k="'+k+'">Upload / Thay thế</button>';
						h += '<button type="button" class="button wp-clear-slot" data-k="'+k+'">Xóa / Ẩn</button>';
						h += '<button type="button" class="button wp-reset-slot" data-k="'+k+'">Mặc định</button>';
						h += '</div></td></tr>';
					});
					h += '</table><h3>2. Hình Ảnh 5 Màu Áo (Mặt Trước, Mặt Sau &amp; Ảnh 3D Đặt Hàng)</h3><table class="form-table">';
					var wpSideLabels = { frontImg: 'Mặt trước', backImg: 'Mặt sau', orderImg: 'Ảnh 3D (Đặt hàng)' };
					(merged.colors || []).forEach(function(c, idx){
						['frontImg','backImg','orderImg'].forEach(function(side){
							var src = resolveSrc(c[side]);
							h += '<tr><th>'+c.name+' ('+(wpSideLabels[side]||side)+')</th><td>';
							h += '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">';
							h += src ? '<img src="'+src+'" style="height:56px;width:auto;border:1px solid #d5e0ef;padding:4px;border-radius:6px" />' : '<span style="color:#94a3b8">Đã xóa</span>';
							h += '<input type="text" class="regular-text" data-wp-c="'+idx+':'+side+'" value="'+String(c[side]||'').replace(/"/g,'&quot;')+'" />';
							h += '<button type="button" class="button wp-pick-color" data-c="'+idx+':'+side+'">Upload / Thay thế</button>';
							h += '<button type="button" class="button wp-clear-color" data-c="'+idx+':'+side+'">Xóa</button>';
							h += '</div></td></tr>';
						});
					});
					h += '</table><h3>3. Ảnh Người Mặc Thực Tế (Lookbook) <button type="button" class="button" id="wp-add-lookbook">+ Thêm ảnh Lookbook</button></h3><table class="form-table">';
					((merged.lookbook && merged.lookbook.items) || []).forEach(function(it, idx){
						var src = resolveSrc(it.img);
						h += '<tr><th>Ảnh #'+(idx+1)+' ('+it.tag+')</th><td>';
						h += '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">';
						h += src ? '<img src="'+src+'" style="height:56px;width:auto;border:1px solid #d5e0ef;padding:4px;border-radius:6px" />' : '';
						h += '<input type="text" class="regular-text" data-wp-l="'+idx+'" value="'+String(it.img||'').replace(/"/g,'&quot;')+'" />';
						h += '<button type="button" class="button wp-pick-look" data-l="'+idx+'">Upload / Thay thế</button>';
						h += '<button type="button" class="button wp-del-look" data-l="'+idx+'">Xóa ảnh này</button>';
						h += '</div></td></tr>';
					});
					h += '</table>';
					wrap.innerHTML = h;
					wrap.querySelectorAll('.wp-pick-slot').forEach(function(b){ b.onclick = function(){ var k=b.dataset.k; pickWpMedia(function(u){ merged.images[k]=u; render(); }); }; });
					wrap.querySelectorAll('.wp-clear-slot').forEach(function(b){ b.onclick = function(){ merged.images[b.dataset.k]=''; render(); }; });
					wrap.querySelectorAll('.wp-reset-slot').forEach(function(b){ b.onclick = function(){ merged.images[b.dataset.k]=(def.images||{})[b.dataset.k]||''; render(); }; });
					wrap.querySelectorAll('.wp-pick-color').forEach(function(b){ b.onclick = function(){ var p=b.dataset.c.split(':'); pickWpMedia(function(u){ merged.colors[Number(p[0])][p[1]]=u; render(); }); }; });
					wrap.querySelectorAll('.wp-clear-color').forEach(function(b){ b.onclick = function(){ var p=b.dataset.c.split(':'); merged.colors[Number(p[0])][p[1]]=''; render(); }; });
					wrap.querySelectorAll('.wp-pick-look').forEach(function(b){ b.onclick = function(){ var i=Number(b.dataset.l); pickWpMedia(function(u){ merged.lookbook.items[i].img=u; render(); }); }; });
					wrap.querySelectorAll('.wp-del-look').forEach(function(b){ b.onclick = function(){ merged.lookbook.items.splice(Number(b.dataset.l),1); render(); }; });
					var addLb = document.getElementById('wp-add-lookbook');
					if(addLb) addLb.onclick = function(){ pickWpMedia(function(u){ merged.lookbook.items.push({ key:'navy', img:u, tag:'Phiten Active Tee', caption:'Hình ảnh thực tế sản phẩm Phiten Active Tee' }); render(); }); };
				}
				render();
				document.getElementById('wp-images-form').addEventListener('submit', function(){
					wrap.querySelectorAll('[data-wp-slot]').forEach(function(el){ merged.images[el.dataset.wpSlot] = el.value.trim(); });
					wrap.querySelectorAll('[data-wp-c]').forEach(function(el){ var p=el.dataset.wpC.split(':'); merged.colors[Number(p[0])][p[1]] = el.value.trim(); });
					wrap.querySelectorAll('[data-wp-l]').forEach(function(el){ merged.lookbook.items[Number(el.dataset.wpL)].img = el.value.trim(); });
					document.getElementById('wp-images-json-input').value = JSON.stringify(merged);
				});
			})();
			</script>
		<?php elseif ( 'inventory' === $tab ) : ?>
			<?php
			$saved_inv_cfg = is_array( $saved_content ) ? $saved_content : array();
			$inv_matrix    = phiten_at_normalize_inventory( $saved_inv_cfg );
			$inv_colors    = phiten_at_get_color_keys( $saved_inv_cfg );
			$inv_names     = phiten_at_get_color_names( $saved_inv_cfg );
			$inv_sizes     = phiten_at_get_sizes( $saved_inv_cfg );
			$auto_deduct   = phiten_at_is_auto_deduct( $saved_inv_cfg );
			$inv_total     = 0;
			$inv_out       = 0;
			foreach ( $inv_matrix as $c_row ) {
				foreach ( $c_row as $qty_cell ) {
					$inv_total += (int) $qty_cell;
					if ( (int) $qty_cell <= 0 ) {
						$inv_out++;
					}
				}
			}
			?>
			<?php if ( isset( $_GET['inv_saved'] ) ) : ?>
				<div class="notice notice-success is-dismissible"><p>Đã lưu số lượng tồn kho mới! Các ô bằng 0 sẽ tự động hiển thị &ldquo;Hết hàng&rdquo; và không thể chọn trên Landing Page.</p></div>
			<?php endif; ?>
			<div style="background:#fff; padding:20px; border:1px solid #ccd0d4; border-radius:8px; margin-top:16px;">
				<h3 style="margin-top:0;">Quản Lý Tồn Kho Áo Theo Màu &amp; Size</h3>
				<p>Tổng tồn kho: <strong><?php echo esc_html( number_format( $inv_total, 0, ',', '.' ) ); ?> áo</strong> &bull; Biến thể đang hết hàng (= 0): <strong style="color:#dc2626;"><?php echo esc_html( (string) $inv_out ); ?></strong></p>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
					<input type="hidden" name="action" value="phiten_at_admin_save" />
					<input type="hidden" name="phiten_action" value="save_inventory" />
					<p>
						<label style="font-weight:600;">
							<input type="checkbox" name="auto_deduct" value="1" <?php checked( $auto_deduct ); ?> />
							Tự động trừ tồn kho khi khách đặt đơn (và tự hoàn kho khi hủy đơn)
						</label>
					</p>
					<div style="margin:12px 0; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
						<span>Đặt nhanh tất cả ô:</span>
						<input type="number" id="wp-inv-bulk-val" min="0" max="99999" value="20" style="width:80px;" />
						<button type="button" class="button" id="wp-inv-bulk-btn">Áp dụng tất cả</button>
					</div>
					<div style="overflow-x:auto;">
						<table class="widefat fixed striped" style="min-width:760px;">
							<thead>
								<tr>
									<th style="width:170px;">Màu áo</th>
									<?php foreach ( $inv_sizes as $sz ) : ?>
										<th style="text-align:center;">Size <?php echo esc_html( $sz ); ?></th>
									<?php endforeach; ?>
									<th style="width:120px;text-align:center;">Thao tác nhanh</th>
								</tr>
							</thead>
							<tbody>
								<?php foreach ( $inv_colors as $ck ) : ?>
									<tr>
										<td><strong><?php echo esc_html( $inv_names[ $ck ] ?? $ck ); ?></strong></td>
										<?php foreach ( $inv_sizes as $sz ) : ?>
											<?php $qty_v = (int) ( $inv_matrix[ $ck ][ $sz ] ?? 20 ); ?>
											<td style="text-align:center;">
												<input
													type="number"
													class="wp-inv-input"
													data-ck="<?php echo esc_attr( $ck ); ?>"
													name="inv[<?php echo esc_attr( $ck ); ?>][<?php echo esc_attr( $sz ); ?>]"
													min="0"
													max="99999"
													value="<?php echo esc_attr( (string) $qty_v ); ?>"
													style="width:72px;text-align:center;<?php echo $qty_v <= 0 ? 'border-color:#dc2626;background:#fef2f2;font-weight:700;' : ''; ?>"
												/>
											</td>
										<?php endforeach; ?>
										<td style="text-align:center;">
											<button type="button" class="button button-small wp-inv-zero-color" data-ck="<?php echo esc_attr( $ck ); ?>">Hết cả màu</button>
										</td>
									</tr>
								<?php endforeach; ?>
							</tbody>
						</table>
					</div>
					<p class="submit">
						<button type="submit" class="button button-primary button-large">Lưu &amp; Áp Dụng Tồn Kho</button>
					</p>
				</form>
				<script>
				(function(){
					var bulkBtn = document.getElementById('wp-inv-bulk-btn');
					if(bulkBtn){
						bulkBtn.addEventListener('click', function(){
							var v = Math.max(0, Math.floor(Number(document.getElementById('wp-inv-bulk-val').value) || 0));
							document.querySelectorAll('.wp-inv-input').forEach(function(inp){ inp.value = String(v); });
						});
					}
					document.querySelectorAll('.wp-inv-zero-color').forEach(function(btn){
						btn.addEventListener('click', function(){
							var ck = btn.dataset.ck;
							document.querySelectorAll('.wp-inv-input[data-ck="'+ck+'"]').forEach(function(inp){ inp.value = '0'; });
						});
					});
				})();
				</script>
			</div>
		<?php else : ?>
			<?php if ( isset( $_GET['saved'] ) ) : ?>
				<div class="notice notice-success is-dismissible"><p>Đã lưu nội dung mới cho Landing Page!</p></div>
			<?php endif; ?>
			<div style="background:#fff; padding:20px; border:1px solid #ccd0d4; border-radius:8px; margin-top:16px;">
				<p><strong>Chỉnh sửa nhanh nội dung Text &amp; Giá bán:</strong> Bạn có thể sửa trực tiếp các trường văn bản bên dưới rồi bấm <em>Lưu Nội Dung</em>. (Mẹo: nếu muốn sửa theo giao diện kéo-thả từng ô trực quan hơn, bạn có thể mở file <code>admin.html</code> trên máy rồi bấm <em>Tải Backup JSON</em> và dán vào đây).</p>
				<div id="wp-phiten-fields"></div>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" id="wp-content-form">
					<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
					<input type="hidden" name="action" value="phiten_at_admin_save" />
					<input type="hidden" name="phiten_action" value="save_content_json" />
					<input type="hidden" name="content_json" id="wp-content-json-input" value="" />
					<p class="submit">
						<button type="submit" class="button button-primary button-large">Lưu Nội Dung Landing Page</button>
					</p>
				</form>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" onsubmit="return confirm('Khôi phục toàn bộ văn bản về mặc định?');">
					<?php wp_nonce_field( 'phiten_at_admin_action' ); ?>
					<input type="hidden" name="action" value="phiten_at_admin_save" />
					<input type="hidden" name="phiten_action" value="reset_content" />
					<button type="submit" class="button">Khôi phục mặc định</button>
				</form>
			</div>
			<script src="<?php echo esc_url( PHITEN_AT_URL . 'data/default-content.js' ); ?>"></script>
			<script>
			(function(){
				var saved = <?php echo wp_json_encode( $saved_content ); ?> || {};
				var merged = Object.assign({}, window.PHITEN_DEFAULT_CONTENT || {});
				function deepMerge(t, s){
					if(!s || typeof s !== 'object') return t;
					var o = Array.isArray(t) ? t.slice() : Object.assign({}, t);
					Object.keys(s).forEach(function(k){
						if(Array.isArray(s[k])) o[k] = s[k].slice();
						else if(s[k] && typeof s[k] === 'object' && o[k] && typeof o[k] === 'object') o[k] = deepMerge(o[k], s[k]);
						else if(s[k] !== undefined && s[k] !== null) o[k] = s[k];
					});
					return o;
				}
				merged = deepMerge(merged, saved);
				var fields = [
					['pricing.unitPrice', 'Đơn giá (VNĐ)', 'number'],
					['pricing.comboLabel', 'Tên gói Combo trong Form', 'text'],
					['banner.scrollCue', 'Chữ gợi ý cuộn dưới Banner 1', 'text'],
					['hero.badge', 'Nhãn Badge cạnh Logo', 'text'],
					['hero.titleLine1', 'Tiêu đề Hero (Dòng 1)', 'text'],
					['hero.titleHighlight', 'Tiêu đề Hero (Dòng 2 nổi bật)', 'text'],
					['hero.desc', 'Mô tả sản phẩm Hero', 'textarea'],
					['hero.ctaPrimary', 'Chữ nút đặt hàng chính', 'text'],
					['sizeGuide.title', 'Tiêu đề Bảng Size', 'text'],
					['sizeGuide.guideText', 'Hướng dẫn chọn size', 'text'],
					['contact.hotlineNumber', 'Số Hotline hiển thị', 'text'],
					['contact.zaloName', 'Tên Zalo OA', 'text'],
					['contact.socialLine1', 'Social Media nút 1', 'text'],
					['contact.socialUrl', 'Link nút 1 (Phiten Vietnam)', 'text'],
					['contact.socialLine2', 'Social Media nút 2', 'text'],
					['contact.socialUrl2', 'Link nút 2 (Phiten Pickleball)', 'text'],
					['order.title', 'Tiêu đề mục Đặt hàng', 'text'],
					['order.subtitle', 'Mô tả mục Đặt hàng', 'text'],
					['order.submitText', 'Chữ nút Xác nhận đặt hàng', 'text'],
					['order.shippingNote', 'Ghi chú phí ship dưới giá (có thể sửa)', 'text'],
					['order.qrDoneMessage', 'Thông báo sau khi bấm Đã chuyển khoản (QR)', 'textarea'],
					['footer.copyright', 'Dòng bản quyền Footer', 'text'],
					['legal.companyName', 'Tên doanh nghiệp (Footer)', 'text'],
					['legal.companyRole', 'Vai trò phân phối (Footer)', 'text'],
					['legal.businessLicense', 'MST / Số GPKD, ngày cấp, nơi cấp', 'text'],
					['legal.representative', 'Người đại diện pháp luật (tùy chọn)', 'text'],
					['legal.showroomAddress', 'Địa chỉ Showroom (Footer)', 'text'],
					['legal.officeAddress', 'Địa chỉ Văn phòng / Đổi trả (Footer)', 'text'],
					['legal.showroomHotline', 'Hotline Showroom', 'text'],
					['legal.email', 'Email tiếp nhận thông tin', 'text'],
					['legal.bctUrl', 'Link Bộ Công Thương (chỉ điền sau khi duyệt)', 'text']
				];
				function getP(o, p){ return p.split('.').reduce(function(a,k){ return a && a[k] !== undefined ? a[k] : ''; }, o); }
				function setP(o, p, v){ var ks = p.split('.'); var c = o; for(var i=0;i<ks.length-1;i++){ c[ks[i]]=c[ks[i]]||{}; c=c[ks[i]]; } c[ks[ks.length-1]]=v; }
				var wrap = document.getElementById('wp-phiten-fields');
				var html = '<table class="form-table">';
				fields.forEach(function(f){
					var val = String(getP(merged, f[0])).replace(/"/g,'&quot;');
					html += '<tr><th><label>' + f[1] + '</label></th><td>';
					if(f[2]==='textarea') html += '<textarea class="large-text" rows="3" data-wp-path="'+f[0]+'">'+String(getP(merged,f[0])).replace(/</g,'&lt;')+'</textarea>';
					else html += '<input type="'+f[2]+'" class="regular-text" data-wp-path="'+f[0]+'" value="'+val+'" />';
					html += '</td></tr>';
				});
				html += '</table>';
				wrap.innerHTML = html;
				document.getElementById('wp-content-form').addEventListener('submit', function(){
					wrap.querySelectorAll('[data-wp-path]').forEach(function(el){
						setP(merged, el.dataset.wpPath, el.type==='number' ? Number(el.value) : el.value);
					});
					document.getElementById('wp-content-json-input').value = JSON.stringify(merged);
				});
			})();
			</script>
		<?php endif; ?>
	</div>
	<?php
}
