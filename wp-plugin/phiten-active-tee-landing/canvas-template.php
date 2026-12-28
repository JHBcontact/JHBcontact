<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
phiten_at_enqueue_assets();
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<title><?php echo esc_html( get_the_title() ); ?> — Phiten Active Tee</title>
	<link rel="icon" type="image/png" href="<?php echo esc_url( PHITEN_AT_URL . 'assets/icon-blue.png' ); ?>" />
	<link rel="shortcut icon" type="image/png" href="<?php echo esc_url( PHITEN_AT_URL . 'assets/icon-blue.png' ); ?>" />
	<link rel="apple-touch-icon" href="<?php echo esc_url( PHITEN_AT_URL . 'assets/icon-blue.png' ); ?>" />
	<script>
		if ( 'scrollRestoration' in window.history ) {
			window.history.scrollRestoration = 'manual';
		}
		window.scrollTo(0, 0);
	</script>
	<?php wp_head(); ?>
</head>
<body <?php body_class( 'phiten-at-canvas-body' ); ?>>
	<?php echo phiten_at_render_markup(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	<?php wp_footer(); ?>
</body>
</html>
