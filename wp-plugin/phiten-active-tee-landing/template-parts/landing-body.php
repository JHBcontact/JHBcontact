<?php if ( ! defined( 'ABSPATH' ) ) { exit; }
$esc_media = function( $u ) {
	$s = (string) $u;
	return 0 === strpos( $s, 'data:image/' ) ? esc_attr( $s ) : esc_url( $s );
};
$img_logo_color = isset( $slot_src ) ? $slot_src( 'logoColor', 'logo-color.png' ) : ( $assets_url . 'logo-color.png' );
$img_logo_white = isset( $slot_src ) ? $slot_src( 'logoWhite', 'logo-white.png' ) : ( $assets_url . 'logo-white.png' );
$img_banner1    = isset( $slot_src ) ? $slot_src( 'banner1', 'banner-1-wide.jpg' ) : ( $assets_url . 'banner-1-wide.jpg' );
$img_banner15   = isset( $slot_src ) ? $slot_src( 'banner15', 'banner-1-5.jpg' ) : ( $assets_url . 'banner-1-5.jpg' );
$img_banner2    = isset( $slot_src ) ? $slot_src( 'banner2', 'banner-2.jpg' ) : ( $assets_url . 'banner-2.jpg' );
$img_arrow_down = isset( $slot_src ) ? $slot_src( 'arrowDown', 'arrow-down.png' ) : ( $assets_url . 'arrow-down.png' );
$img_icon_blue  = isset( $slot_src ) ? $slot_src( 'iconBlue', 'icon-blue.png' ) : ( $assets_url . 'icon-blue.png' );
$img_icon_white = isset( $slot_src ) ? $slot_src( 'iconWhite', 'icon-white.png' ) : ( $assets_url . 'icon-white.png' );
$img_icon_zalo  = isset( $slot_src ) ? $slot_src( 'iconZalo', 'icon-zalo.png' ) : ( $assets_url . 'icon-zalo.png' );
$img_logo_bct   = $assets_url . 'logo-bct.png';
$img_first_tee       = isset( $first_shirt ) ? $first_shirt : ( $assets_url . 'shirt-navy-front.png' );
$img_first_order_tee = isset( $first_order_shirt ) ? $first_order_shirt : ( $assets_url . 'shirt-navy-3d.png' );
?>
<div class="phiten-lp-root" id="top">
  <!-- Floating Quick Navigation (appears only after scrolling past Banner 1) -->
  <header class="floating-nav-wrap" aria-label="Thanh điều hướng nhanh">
    <div class="container floating-nav-inner">
      <a href="#top" class="floating-brand" aria-label="Phiten Active Tee">
        <img src="<?php echo $esc_media( $img_logo_color ); ?>" alt="Logo Phiten chính hãng" data-img-slot="logoColor"<?php echo '' === $img_logo_color ? ' hidden' : ''; ?> />
      </a>
      <nav class="floating-links" aria-label="Điều hướng nhanh">
        <a href="#configurator" data-text="banner.navColors">5 Màu Áo</a>
        <a href="#size-guide" data-text="banner.navSize">Bảng Size</a>
        <a href="#lookbook" data-text="banner.navLookbook">Hình Thực Tế</a>
      </nav>
      <a href="#order-section" class="btn btn-navy btn-sm" data-text="banner.navOrder">Đặt Hàng Ngay</a>
    </div>
  </header>

  <main>
    <!-- Section 1 & 2: Visual Showcase Banners (Banner 1 + Scroll Cue + Banner 2) -->
    <section class="visual-intro-section" aria-label="Giới thiệu bộ sưu tập 5 sắc màu">
      <div class="first-screen-hero">
        <div class="banner-stage banner-1-stage"<?php echo '' === $img_banner1 ? ' hidden' : ''; ?>>
          <div class="banner-1-canvas">
            <img src="<?php echo $esc_media( $img_banner1 ); ?>" alt="Phiten Active Tee - Your Color. Your Energy. 5 Sắc Màu - 5 Cá Tính" class="banner-img no-lazy skip-lazy" id="hero-banner-img" data-img-slot="banner1" loading="eager" decoding="sync" fetchpriority="high" data-no-lazy="1" draggable="false"<?php echo '' === $img_banner1 ? ' hidden' : ''; ?> />
            <a href="#order-section" class="banner-preorder-hotspot" id="banner-preorder-hotspot" aria-label="Đặt hàng ngay" draggable="false"></a>
          </div>
        </div>

        <div class="scroll-cue-wrap">
          <a href="#banner-1-5" class="scroll-cue-btn" id="scroll-down-cue" draggable="false">
            <span class="scroll-cue-text" data-text="banner.scrollCue">Lướt xuống để nhận thêm thông tin</span>
            <img src="<?php echo $esc_media( $img_arrow_down ); ?>" alt="" class="scroll-arrow-img" data-img-slot="arrowDown" draggable="false" aria-hidden="true"<?php echo '' === $img_arrow_down ? ' hidden' : ''; ?> />
          </a>
        </div>
      </div>

      <div class="banner-stage banner-15-stage" id="banner-1-5"<?php echo '' === $img_banner15 ? ' hidden' : ''; ?>>
        <img src="<?php echo $esc_media( $img_banner15 ); ?>" alt="Pickleball Connect - Phiten Active Tee Spring Collection 2027 - Five Colors. Five Energies" class="banner-img banner-15-img no-lazy skip-lazy" id="banner-1-5-img" data-img-slot="banner15" data-no-lazy="1" draggable="false" loading="eager"<?php echo '' === $img_banner15 ? ' hidden' : ''; ?> />
      </div>

      <div class="banner-stage banner-2-stage" id="banner-2"<?php echo '' === $img_banner2 ? ' hidden' : ''; ?>>
        <img src="<?php echo $esc_media( $img_banner2 ); ?>" alt="Phiten Active Tee The Energy of Life - 5 màu áo và thiết kế mặt sau - Coming Soon Spring 2027" class="banner-img banner-2-img no-lazy skip-lazy" id="banner-2-img" data-img-slot="banner2" data-no-lazy="1" draggable="false" loading="eager"<?php echo '' === $img_banner2 ? ' hidden' : ''; ?> />
      </div>
    </section>

    <!-- Section 3: Interactive 5-Color & Front/Back Product Configurator -->
    <section class="section configurator-section" id="configurator" data-active-color="navy">
      <div class="container">
        <div class="configurator-shell">
          <div class="configurator-grid">
            <!-- Left Info Column -->
            <div class="hero-copy">
              <div class="hero-brand-pill">
                <img src="<?php echo $esc_media( $img_logo_color ); ?>" alt="Phiten" class="pill-logo-color" data-img-slot="logoColor"<?php echo '' === $img_logo_color ? ' hidden' : ''; ?> />
                <span class="pill-divider" aria-hidden="true"></span>
                <span class="pill-text" data-text="hero.badge">Áo thun thể thao chính hãng — Có sẵn giao ngay</span>
              </div>

              <h1 class="hero-title">
                <span data-text="hero.titleLine1">Áo Thun Thể Thao Phiten</span><br />
                <span class="hero-highlight" data-text="hero.titleHighlight">Thoáng Khí Vượt Trội, Bứt Phá Mọi Sân Đấu</span>
              </h1>

              <p class="hero-desc" data-text="hero.desc">
                Thiết kế chuyên biệt cho vận động cường độ cao như Pickleball, cầu lông, chạy bộ và tập luyện hằng ngày. Phom dáng raglan thể thao hiện đại với 5 phối màu cá tính, nhẹ tênh và nhanh khô.
              </p>

              <ul class="hero-highlights">
                <li>
                  <span class="check-icon" aria-hidden="true">✓</span>
                  <span data-text="hero.bullet1">Vải lưới thể thao siêu nhẹ, thoáng khí &amp; thoát ẩm tức thì</span>
                </li>
                <li>
                  <span class="check-icon" aria-hidden="true">✓</span>
                  <span data-text="hero.bullet2">Tay raglan co giãn thoải mái theo từng cú đánh &amp; bứt tốc</span>
                </li>
                <li>
                  <span class="check-icon" aria-hidden="true">✓</span>
                  <span data-text="hero.bullet3">In logo Phiten sắc nét ngực, hai bên tay &amp; dọc lưng sau</span>
                </li>
              </ul>

              <div class="hero-actions">
                <a href="#order-section" class="btn btn-navy btn-lg" id="hero-order-btn" data-text="hero.ctaPrimary">Đặt hàng ngay — từ 499.000đ</a>
                <a href="#lookbook" class="btn btn-outline-navy btn-lg" data-text="hero.ctaSecondary">Xem Ảnh Thực Tế</a>
              </div>

              <div class="hero-trust-row">
                <div class="trust-item">
                  <strong data-text="hero.stat1Title">5 Sắc Màu</strong>
                  <span data-text="hero.stat1Sub">Navy • Aqua • Green • Pink • Orange</span>
                </div>
                <div class="trust-item">
                  <strong data-text="hero.stat2Title">Đủ Size</strong>
                  <span data-text="hero.stat2Sub">XS – S – M – L – XL – 2XL – 3XL</span>
                </div>
                <div class="trust-item">
                  <strong data-text="hero.stat3Title">Combo Đội Nhóm</strong>
                  <span data-text="hero.stat3Sub">Đồng phục CLB &amp; đặt theo nhóm</span>
                </div>
              </div>
            </div>

            <!-- Right Interactive Shirt Card (Front/Back + 5 Color Circles) -->
            <div class="showcase-col">
              <div class="showcase-card">
                <div class="showcase-card-top">
                  <div class="showcase-title-group">
                    <h2 class="showcase-color-name" id="hero-color-name">Deep Navy</h2>
                    <span class="showcase-energy-tag" id="hero-color-energy">STRENGTH</span>
                  </div>
                  <span class="showcase-stock-pill" data-text="hero.stockLabel">Có Sẵn • Đặt Hàng Ngay</span>
                </div>

                <div class="showcase-stage" id="showcase-stage">
                  <img src="<?php echo $esc_media( $img_first_tee ); ?>" alt="Áo thể thao Phiten Deep Navy mặt trước" id="hero-shirt-img"<?php echo '' === $img_first_tee ? ' hidden' : ''; ?> />
                </div>

                <!-- Front / Back Toggle -->
                <div class="view-toggle" role="group" aria-label="Chọn góc nhìn mặt trước hoặc mặt sau">
                  <button type="button" class="view-btn active" data-side="front" aria-pressed="true" data-text="hero.frontLabel">Mặt trước</button>
                  <button type="button" class="view-btn" data-side="back" aria-pressed="false" data-text="hero.backLabel">Mặt sau</button>
                </div>

                <!-- 5 Color Swatch Circles -->
                <div class="showcase-swatches">
                  <div class="swatches-header">
                    <span class="swatches-label" data-text="hero.swatchLabel">CHỌN NHANH MÀU ÁO:</span>
                    <span class="swatches-active-desc" id="hero-color-desc">Tông xanh navy trầm mạnh mẽ, tôn dáng vững chãi trên mọi sân đấu.</span>
                  </div>
                  <div class="swatch-dots-row" id="hero-swatch-row" role="group" aria-label="Chọn 1 trong 5 màu áo"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 4: Bảng Size Áo & Liên Hệ (Styled faithfully to banner size.png) -->
    <section class="section size-section" id="size-guide">
      <div class="container">
        <div class="size-header-block">
          <p class="size-eyebrow" data-text="sizeGuide.eyebrow">PHITEN ACTIVE TEE | SPRING 2027</p>
          <h2 class="size-display-title" data-text="sizeGuide.title">Bảng Size Áo</h2>
        </div>

        <div class="size-table-card">
          <div class="table-scroll">
            <table class="phiten-size-table">
              <colgroup>
                <col class="size-col" />
                <col class="size-col" />
                <col class="size-col" />
                <col class="size-col" />
                <col class="size-col" />
              </colgroup>
              <thead>
                <tr>
                  <th>SIZE</th>
                  <th>
                    <span class="th-icon" aria-hidden="true">
                      <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4l3 2h6l3-2 4 3-2 5-3-1v9H9v-9l-3 1-2-5 4-3z"/><path d="M25 5v14M23 7l2-2 2 2M23 17l2 2 2-2"/></svg>
                    </span>
                    <span>DÀI ÁO (CM)</span>
                  </th>
                  <th>
                    <span class="th-icon" aria-hidden="true">
                      <svg viewBox="0 0 36 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h28M9 3L4 8l5 5M27 3l5 5-5 5"/></svg>
                    </span>
                    <span>NGANG NGỰC (CM)</span>
                  </th>
                  <th>CÂN NẶNG<br />NAM (KG)</th>
                  <th>CÂN NẶNG<br />NỮ (KG)</th>
                </tr>
              </thead>
              <tbody id="size-table-body"></tbody>
            </table>
          </div>
        </div>

        <div class="size-guide-bar">
          <span class="guide-badge" data-text="sizeGuide.guideBadge">HƯỚNG DẪN CHỌN SIZE</span>
          <span class="guide-text" data-text="sizeGuide.guideText">Nếu số đo nằm giữa 2 size, bạn có thể chọn size lớn hơn, để thoải mái hơn khi vận động</span>
        </div>

        <!-- Compact Quick Size Helper -->
        <div class="quick-size-helper">
          <span class="helper-title">Gợi ý size nhanh:</span>
          <div class="helper-controls">
            <select id="calc-gender" aria-label="Giới tính">
              <option value="men">Nam</option>
              <option value="women">Nữ</option>
            </select>
            <label class="helper-weight-label helper-height-label">
              <span>Chiều cao (cm):</span>
              <input type="number" id="calc-height" min="135" max="210" value="170" />
            </label>
            <label class="helper-weight-label">
              <span>Cân nặng (kg):</span>
              <input type="number" id="calc-weight" min="35" max="110" value="65" />
            </label>
            <span class="helper-result">Gợi ý: <strong id="suggested-size">M</strong></span>
            <button type="button" class="btn btn-navy btn-sm" id="apply-suggested-size">Áp dụng vào Đặt hàng</button>
          </div>
        </div>

        <!-- Contact Strip matching banner size.png -->
        <div class="contact-divider">
          <span data-text="contact.heading">Liên hệ</span>
        </div>

        <div class="contact-strip">
          <div class="contact-cell contact-cell-social">
            <div class="contact-icon-row">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-1.56 19.88v-6.96H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.1 0 2.24.2 2.24.2v2.46H15.2c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.92h-2.34v6.96A10 10 0 0 0 12 2z"/></svg>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>
            </div>
            <strong data-text="contact.socialTitle">SOCIAL MEDIA</strong>
            <div class="contact-social-links">
              <a href="https://web.facebook.com/official.phitenvietnam" target="_blank" rel="noopener" class="contact-social-btn" id="contact-social-link">
                <span data-text="contact.socialLine1">Phiten Vietnam</span>
              </a>
              <a href="https://web.facebook.com/phiten.pickleball.vn" target="_blank" rel="noopener" class="contact-social-btn" id="contact-social-link-2">
                <span data-text="contact.socialLine2">Phiten Pickleball</span>
              </a>
            </div>
          </div>

          <a href="https://phiten.vn" target="_blank" rel="noopener" class="contact-cell" id="contact-ecom-link">
            <div class="contact-icon-row">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 8h12l1 12H5L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>
            </div>
            <strong data-text="contact.ecomTitle">WEBSITE PHITEN</strong>
            <span data-text="contact.ecomLine1">Gian hàng Phiten Vietnam</span>
          </a>

          <a href="tel:0353300088" class="contact-cell" id="contact-hotline-link">
            <div class="contact-icon-row">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.86 19.86 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.86 19.86 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            </div>
            <strong data-text="contact.hotlineTitle">HOTLINE</strong>
            <span class="contact-hotline-num" data-text="contact.hotlineNumber">0353 300 088</span>
          </a>

          <a href="https://oa.zalo.me/phitenvietnam" target="_blank" rel="noopener" class="contact-cell" id="contact-zalo-link">
            <div class="contact-icon-row">
              <img src="<?php echo $esc_media( $img_icon_zalo ); ?>" alt="Zalo OA" class="contact-zalo-icon" data-img-slot="iconZalo" aria-hidden="true"<?php echo '' === $img_icon_zalo ? ' hidden' : ''; ?> />
            </div>
            <strong data-text="contact.zaloTitle">ZALO OA</strong>
            <span data-text="contact.zaloName">Phiten Vietnam</span>
          </a>
        </div>
      </div>
    </section>

    <!-- Section 5: Tiêu Chuẩn Sản Xuất -->
    <section class="section specs-section" id="specs">
      <div class="container">
        <div class="specs-banner">
          <div class="specs-header">
            <div>
              <span class="eyebrow" data-text="specs.eyebrow">TIÊU CHUẨN SẢN XUẤT</span>
              <h2 data-text="specs.title">Thiết Kế Chuyên Biệt Cho Vận Động</h2>
            </div>
            <div class="specs-mono-stamp">
              <img src="<?php echo $esc_media( $img_logo_color ); ?>" alt="Logo Phiten chính hãng" class="logo-color-stamp" data-img-slot="logoColor"<?php echo '' === $img_logo_color ? ' hidden' : ''; ?> />
              <span data-text="specs.stampSub">QUALITY SPEC • SPRING 2027</span>
            </div>
          </div>

          <div class="features-grid" id="specs-grid"></div>
        </div>
      </div>
    </section>

    <!-- Section 6: Hình Ảnh Thực Tế Trên Người Mặc (5 màu mới) -->
    <section class="section lookbook-section" id="lookbook">
      <div class="container">
        <div class="section-heading">
          <div class="eyebrow-with-icon">
            <img src="<?php echo $esc_media( $img_icon_blue ); ?>" alt="" class="eyebrow-icon" data-img-slot="iconBlue" aria-hidden="true"<?php echo '' === $img_icon_blue ? ' hidden' : ''; ?> />
            <span class="eyebrow" data-text="lookbook.eyebrow">HÌNH ẢNH THỰC TẾ TRÊN NGƯỜI MẶC</span>
          </div>
          <h2 data-text="lookbook.title">Lên Dáng Tự Nhiên Trong Mọi Khoảnh Khắc</h2>
          <p data-text="lookbook.subtitle">Từ sân Pickleball, cung đường đạp xe đến phong cách thường ngày, bấm vào ảnh để phóng to xem chi tiết.</p>
        </div>

        <div class="lookbook-grid" id="lookbook-grid"></div>

        <!-- Mobile-only Quick CTA right below Model Showcase Photos -->
        <div class="mobile-order-jump-wrap">
          <a href="#order-section" class="btn btn-accent btn-lg btn-block mobile-order-jump-btn" id="mobile-size-order-btn">
            <span>Đặt hàng ngay ↓</span>
          </a>
        </div>
      </div>
    </section>

    <!-- Section 7: Form Đặt Hàng Ngay -->
    <section class="section order-section" id="order-section">
      <div class="container order-grid">
        <div class="order-summary-panel">
          <div class="order-brand-row">
            <span class="brand-icon-badge" aria-hidden="true">
              <img src="<?php echo $esc_media( $img_icon_white ); ?>" alt="" data-img-slot="iconWhite"<?php echo '' === $img_icon_white ? ' hidden' : ''; ?> />
            </span>
            <span class="eyebrow" data-text="order.eyebrow">ĐẶT HÀNG TRỰC TIẾP TỪ HÃNG</span>
          </div>

          <h2 data-text="order.title">Đặt Nhanh Trong 30 Giây</h2>
          <p data-text="order.subtitle">Chọn màu áo, size và số lượng bên dưới để đặt hàng ngay Phiten Active Tee Spring 2027.</p>

          <div class="selected-preview-card">
            <div class="selected-preview-thumb" id="order-preview-thumb">
              <img src="<?php echo $esc_media( $img_first_order_tee ); ?>" alt="Xem trước áo đang chọn" id="order-preview-img"<?php echo '' === $img_first_order_tee ? ' hidden' : ''; ?> />
            </div>
            <div class="selected-preview-info">
              <span class="preview-label">Sản phẩm đang chọn</span>
              <h3 id="order-preview-name">Phiten Active Tee — Deep Navy</h3>
              <p id="order-preview-meta">Size: L • Số lượng: 1 áo</p>
              <div class="preview-total">
                <span>Tạm tính:</span>
                <strong id="order-total-price">499.000đ</strong>
              </div>
              <small class="preview-shipping-note" id="order-shipping-note" data-text="order.shippingNote">* Có tính phí ship riêng</small>
              <small id="order-discount-note" hidden></small>
            </div>
          </div>

          <div class="order-guarantees">
            <div>✓ <span data-text="order.guarantee1">Kiểm tra hàng trước khi thanh toán</span></div>
            <div>✓ <span data-text="order.guarantee2">Đổi size miễn phí trong 7 ngày nếu chưa qua sử dụng</span></div>
            <div>✓ <span data-text="order.guarantee3">Hỗ trợ tư vấn size &amp; đặt theo đội nhóm / CLB</span></div>
          </div>

          <div class="qr-customer-review-card" id="qr-customer-review-card" hidden>
            <div class="qr-review-head">
              <span class="preview-label">Thông tin khách hàng đã cung cấp</span>
              <span class="qr-review-hint">Kiểm tra lại trước khi chuyển khoản</span>
            </div>
            <dl class="qr-review-list">
              <div class="qr-review-row">
                <dt>Họ và tên</dt>
                <dd id="qr-review-name">—</dd>
              </div>
              <div class="qr-review-row">
                <dt>Số điện thoại</dt>
                <dd id="qr-review-phone">—</dd>
              </div>
              <div class="qr-review-row">
                <dt>Email</dt>
                <dd id="qr-review-email">—</dd>
              </div>
              <div class="qr-review-row">
                <dt>Địa chỉ nhận</dt>
                <dd id="qr-review-address">—</dd>
              </div>
              <div class="qr-review-row" id="qr-review-note-row" hidden>
                <dt>Ghi chú</dt>
                <dd id="qr-review-note"></dd>
              </div>
            </dl>
          </div>
        </div>

        <div class="order-form-card" id="order-card-box">
          <form id="phiten-order-form" novalidate>
          <h3 data-text="order.formTitle">Thông Tin Đặt Hàng Ngay</h3>
          <input type="hidden" id="order-size" name="shirt_size" value="L" />

          <div class="form-group">
            <label for="order-qty">1. Số lượng (áo / bộ)</label>
            <div class="total-qty-stepper total-qty-stepper-wide">
              <button type="button" class="total-qty-btn" id="total-qty-minus" aria-label="Giảm tổng số lượng" disabled>−</button>
              <input type="number" id="order-qty" name="quantity" min="1" max="500" value="1" inputmode="numeric" />
              <button type="button" class="total-qty-btn" id="total-qty-plus" aria-label="Tăng tổng số lượng">+</button>
            </div>
          </div>

          <div class="form-group">
            <div class="color-label-row">
              <label id="form-color-label">2. Chọn màu &amp; size áo</label>
              <span class="color-mode-hint" id="color-mode-hint">Chọn màu &amp; size (1 áo)</span>
            </div>
            <div class="form-color-options variant-rows-container" id="form-color-options"></div>
            <div class="variant-actions-row" id="variant-actions-row" hidden>
              <button type="button" class="btn-add-variant" id="btn-add-variant">+ Thêm màu / size khác</button>
            </div>
            <div class="variant-duplicate-warn" id="variant-duplicate-warn" role="alert" hidden></div>
            <div class="multi-color-status" id="color-allocation-status" hidden></div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label for="customer-name">Họ và tên *</label>
              <input type="text" id="customer-name" name="customer_name" placeholder="Ví dụ: Nguyễn Minh Anh" required />
            </div>
            <div class="form-group">
              <label for="customer-phone">Số điện thoại / Zalo *</label>
              <input type="tel" id="customer-phone" name="customer_phone" placeholder="Ví dụ: 0902******72" required />
            </div>
          </div>

          <div class="form-group">
            <label for="customer-email">Email *</label>
            <input type="email" id="customer-email" name="customer_email" placeholder="Ví dụ: nguyenminhanh@gmail.com" autocomplete="email" required />
          </div>

          <div class="form-group">
            <label for="customer-address">Địa chỉ nhận hàng *</label>
            <input type="text" id="customer-address" name="customer_address" placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành" required />
          </div>

          <div class="form-group">
            <label for="customer-note">Ghi chú thêm (nếu đặt nhiều màu / nhiều size)</label>
            <textarea id="customer-note" name="customer_note" rows="2" placeholder="Ví dụ: 1 Deep Navy size L, 1 Pop Pink size M..."></textarea>
          </div>

          <div class="form-group">
            <label id="payment-method-label">3. Phương thức thanh toán *</label>
            <div class="payment-method-grid" id="payment-method-grid" role="radiogroup" aria-labelledby="payment-method-label">
              <label class="payment-option-btn is-selected">
                <input type="radio" name="payment_method" value="cod" checked />
                <span class="payment-option-main">
                  <span class="payment-option-title">Thanh toán khi nhận hàng (COD)</span>
                  <span class="payment-option-sub">Kiểm tra hàng trước khi thanh toán</span>
                </span>
              </label>
              <label class="payment-option-btn">
                <input type="radio" name="payment_method" value="qr_transfer" />
                <span class="payment-option-main">
                  <span class="payment-option-title">Chuyển khoản QR</span>
                  <span class="payment-option-sub">Quét mã VietQR • Hiện mã ngay sau khi đặt</span>
                </span>
              </label>
            </div>
          </div>

          <div class="hp-field" aria-hidden="true">
            <label for="order-hp">Không điền vào ô này</label>
            <input type="text" id="order-hp" name="hp_order_ref" tabindex="-1" autocomplete="nope" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" />
          </div>

          <button type="submit" class="btn btn-accent btn-lg btn-block" id="order-submit-btn" data-text="order.submitText">Xác Nhận Đặt Hàng Ngay</button>
          <p class="form-disclaimer" data-text="order.disclaimer">Đội ngũ Phiten Vietnam sẽ liên hệ xác nhận<br />màu áo, size và lịch giao hàng qua SĐT/Zalo 0353&nbsp;300&nbsp;088.</p>

          <div class="form-feedback" id="form-feedback" hidden></div>
          </form>

          <div class="qr-payment-panel" id="qr-payment-panel" hidden>
            <div class="qr-panel-header">
              <span class="qr-status-pill" id="qr-status-pill">Đã ghi nhận đơn hàng <strong id="qr-order-code"></strong> &bull; Chờ chuyển khoản</span>
              <div class="qr-bank-tagline">THÔNG TIN CHUYỂN KHOẢN</div>
              <div class="qr-bank-info-card">
                <div class="qr-bank-company">CÔNG TY TNHH JAPAN HEALTH BEAUTY</div>
                <div class="qr-bank-account">Số TK: <strong>11 36 39 60 6789</strong></div>
                <div class="qr-bank-branch">Tại Vietinbank - CN11 - TP.HCM</div>
              </div>
            </div>
            <div class="qr-image-frame">
              <img src="<?php echo esc_url( $assets_url . 'qr-ck-jhb.png' ); ?>" alt="Mã QR chuyển khoản CÔNG TY TNHH JAPAN HEALTH BEAUTY" id="order-qr-image" draggable="false" />
            </div>
            <div class="qr-amount-highlight">
              <span class="qr-amount-label">Số tiền cần chuyển khoản</span>
              <strong class="qr-amount-value" id="qr-order-amount">499.000đ</strong>
              <small class="qr-amount-breakdown" id="qr-order-shipping-note" data-text="order.shippingNote">* Có tính phí ship riêng</small>
            </div>
            <p class="qr-panel-note">
              Vui lòng quét mã QR trên hoặc tải hình ảnh QR về máy để thanh toán qua ứng dụng ngân hàng. Sau khi chuyển khoản xong, bấm nút <strong>Đã hoàn tất chuyển khoản</strong> bên dưới.
            </p>
            <div class="qr-panel-actions">
              <button type="button" class="btn btn-outline qr-action-btn" id="btn-download-qr">&#11015; Tải hình ảnh QR về</button>
              <button type="button" class="btn btn-accent qr-action-btn" id="btn-qr-done">&#10003; Đã hoàn tất chuyển khoản</button>
            </div>
            <button type="button" class="qr-back-btn" id="btn-qr-back">&larr; Quay về</button>
            <div class="form-feedback" id="qr-panel-feedback" hidden></div>
          </div>
        </div>
      </div>
    </section>
  </main>

  <!-- Footer -->
  <footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <img src="<?php echo $esc_media( $img_logo_white ); ?>" alt="Logo Phiten trắng" class="footer-logo-white" data-img-slot="logoWhite"<?php echo '' === $img_logo_white ? ' hidden' : ''; ?> />
        <p data-text="footer.desc">Phiten Active Tee Spring 2027 — 5 Sắc Màu, 5 Cá Tính. Thiết kế chuyên biệt cho vận động viên và phong cách sống năng động.</p>
        <div class="footer-legal-box" id="footer-legal-box">
          <p class="footer-legal-title"><strong data-text="legal.companyName">CÔNG TY TNHH JAPAN HEALTH BEAUTY</strong></p>
          <p class="footer-legal-role" data-text="legal.companyRole">Nhà Phân Phối Độc Quyền Phiten tại Việt Nam</p>
          <p class="footer-legal-line" data-text="legal.businessLicense">MST: 4201615064 — Ngày cấp: 24/09/2014 — Sở Kế Hoạch &amp; Đầu Tư TP.HCM</p>
          <p class="footer-legal-line" data-text="legal.representative" hidden></p>
          <p class="footer-legal-line" data-text="legal.showroomAddress">Showroom: TTTM Takashimaya, tầng 3 - số 92-94 Nam Kỳ Khởi Nghĩa, Phường Sài Gòn, TP.HCM</p>
          <p class="footer-legal-line" data-text="legal.officeAddress">Văn phòng: 53/10 Trần Khánh Dư, Phường Tân Định, TP.HCM</p>
        </div>
      </div>

      <div class="footer-links">
        <h4>Liên Kết Nhanh</h4>
        <a href="#configurator">Bộ sưu tập 5 màu</a>
        <a href="#size-guide">Bảng size áo</a>
        <a href="#lookbook">Hình ảnh thực tế</a>
        <a href="#order-section">Đặt hàng ngay</a>
      </div>

      <div class="footer-policies">
        <h4 data-text="legal.policiesTitle">Chính Sách &amp; Quy Định</h4>
        <a href="#chinh-sach-bao-mat" class="footer-policy-link" data-policy="privacy">Chính sách bảo mật thông tin</a>
        <a href="#chinh-sach-thanh-toan" class="footer-policy-link" data-policy="payment">Chính sách thanh toán</a>
        <a href="#chinh-sach-giao-hang" class="footer-policy-link" data-policy="shipping">Chính sách giao hàng &amp; kiểm hàng</a>
        <a href="#chinh-sach-doi-tra" class="footer-policy-link" data-policy="returns">Chính sách đổi trả &amp; hoàn tiền</a>
        <a href="#dieu-khoan-giao-dich" class="footer-policy-link" data-policy="terms">Điều khoản &amp; điều kiện giao dịch</a>
      </div>

      <div class="footer-contact">
        <h4 data-text="footer.contactHeading">Thông Tin Liên Hệ</h4>
        <p>Hotline: <a href="tel:0353300088" id="footer-hotline-link"><span data-text="contact.hotlineNumber">0353 300 088</span></a></p>
        <p>Showroom: <a href="tel:0865899088" id="footer-showroom-link"><span data-text="legal.showroomHotline">08658 99088</span></a></p>
        <p>Email: <a href="mailto:contact@japanhealthbeauty.vn" id="footer-email-link"><span data-text="legal.email">contact@japanhealthbeauty.vn</span></a></p>
        <p class="footer-zalo-row">
          <img src="<?php echo $esc_media( $img_icon_zalo ); ?>" alt="" class="footer-zalo-icon" data-img-slot="iconZalo" aria-hidden="true"<?php echo '' === $img_icon_zalo ? ' hidden' : ''; ?> />
          <span>Zalo OA: <a href="https://oa.zalo.me/phitenvietnam" target="_blank" rel="noopener" id="footer-zalo-link"><span data-text="contact.zaloName">Phiten Vietnam</span></a></span>
        </p>
        <p>Website: <a href="https://phiten.vn" target="_blank" rel="noopener" id="footer-site-link"><span data-text="footer.websiteLabel">phiten.vn</span> ↗</a></p>
        <div class="footer-bct-wrap" id="footer-bct-wrap">
          <a href="https://online.gov.vn/nen-tang/2be2e663-5fbe-4353-9dab-08fec0d61fe0" target="_blank" rel="noopener noreferrer" id="footer-bct-link" class="footer-bct-badge" title="Đã xác nhận với Bộ Công Thương" aria-label="Đã xác nhận với Bộ Công Thương">
            <img src="<?php echo esc_url( $img_logo_bct ); ?>" alt="Đã xác nhận với Bộ Công Thương" class="footer-bct-img" />
          </a>
        </div>
      </div>
    </div>

    <div class="container footer-bottom">
      <span class="footer-copy-brand">
        <img src="<?php echo $esc_media( $img_icon_white ); ?>" alt="" class="footer-copy-icon" data-img-slot="iconWhite" aria-hidden="true"<?php echo '' === $img_icon_white ? ' hidden' : ''; ?> />
        <span data-text="footer.copyright">© 2026–2027 Phiten Vietnam — Active Tee Spring 2027.</span>
      </span>
      <a href="#top">Lên đầu trang ↑</a>
    </div>
  </footer>

  <!-- Floating Back to Top Button -->
  <button type="button" class="back-to-top-btn" id="back-to-top-btn" aria-label="Quay về đầu trang" title="Quay về đầu trang">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M18 15l-6-6-6 6" />
    </svg>
  </button>

  <!-- Mobile Sticky Bar -->
  <div class="mobile-sticky-bar">
    <div class="mobile-bar-brand">
      <img src="<?php echo $esc_media( $img_icon_blue ); ?>" alt="Phiten" class="mobile-bar-icon" data-img-slot="iconBlue"<?php echo '' === $img_icon_blue ? ' hidden' : ''; ?> />
      <div>
        <strong id="mobile-bar-color">Deep Navy</strong>
        <span id="mobile-bar-price">Đặt hàng ngay 499.000đ</span>
      </div>
    </div>
    <a href="#order-section" class="btn btn-accent">Đặt Hàng Ngay</a>
  </div>

  <!-- Lightbox Modal -->
  <div class="lightbox" id="lightbox" hidden aria-modal="true" role="dialog" aria-label="Xem ảnh phóng to">
    <button type="button" class="lightbox-close" id="lightbox-close" aria-label="Đóng ảnh">&times;</button>
    <img src="" alt="" id="lightbox-img" />
    <p id="lightbox-caption"></p>
    <button type="button" class="btn btn-accent btn-sm lightbox-pick-btn" id="lightbox-pick-btn" hidden>Chọn màu này để Đặt hàng ngay</button>
  </div>

  <!-- Policy & Legal Modal (BCT Compliance) -->
  <div class="policy-modal" id="policy-modal" hidden aria-modal="true" role="dialog" aria-labelledby="policy-modal-title">
    <div class="policy-modal-dialog">
      <div class="policy-modal-head">
        <div>
          <span class="policy-modal-kicker" id="policy-modal-kicker">CÔNG TY TNHH JAPAN HEALTH BEAUTY • PHITEN VIETNAM</span>
          <h3 id="policy-modal-title">Chính Sách &amp; Quy Định</h3>
        </div>
        <button type="button" class="policy-modal-close" id="policy-modal-close" aria-label="Đóng cửa sổ">&times;</button>
      </div>
      <div class="policy-modal-tabs" role="tablist" aria-label="Danh mục chính sách">
        <button type="button" class="policy-tab-btn" role="tab" data-policy-tab="privacy">Bảo mật</button>
        <button type="button" class="policy-tab-btn" role="tab" data-policy-tab="payment">Thanh toán</button>
        <button type="button" class="policy-tab-btn" role="tab" data-policy-tab="shipping">Giao hàng &amp; Kiểm hàng</button>
        <button type="button" class="policy-tab-btn" role="tab" data-policy-tab="returns">Đổi trả &amp; Hoàn tiền</button>
        <button type="button" class="policy-tab-btn" role="tab" data-policy-tab="terms">Điều khoản giao dịch</button>
      </div>
      <div class="policy-modal-body" id="policy-modal-body"></div>
      <div class="policy-modal-foot">
        <span class="policy-modal-foot-note">Hỗ trợ nhanh: <a href="tel:0353300088" id="policy-modal-hotline">0353 300 088</a></span>
        <button type="button" class="btn btn-accent btn-sm" id="policy-modal-done">Đóng</button>
      </div>
    </div>
  </div>
</div>