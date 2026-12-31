(function () {
  if ("scrollRestoration" in window.history) {
    window.history.scrollRestoration = "manual";
  }

  function bootPhitenLanding() {
  const CONTENT_STORAGE_KEY = "phiten_lp_content_v2";
  const ORDERS_STORAGE_KEY = "phiten_lp_orders_v2";
  const PENDING_QR_STORAGE_KEY = "phiten_pending_qr_order_v1";
  const PENDING_QR_TTL_MS = 24 * 60 * 60 * 1000;
  const WP_CFG = window.PHITEN_LP_DATA || null;
  const ASSETS_BASE = WP_CFG && WP_CFG.assetsUrl ? WP_CFG.assetsUrl : "assets/";
  const EMPTY_ALLOWED_KEYS = new Set([
    "banner1",
    "banner15",
    "banner2",
    "arrowDown",
    "logoColor",
    "logoWhite",
    "iconBlue",
    "iconWhite",
    "iconZalo",
    "frontImg",
    "backImg",
    "orderImg",
    "img"
  ]);
  const LEGACY_TEXT_MAP = {
    "Pre-order Ngay": "Đặt Hàng Ngay",
    "Pre-order ngay — từ 499.000đ": "Đặt hàng ngay — từ 499.000đ",
    "Pre-order • Spring 2027": "Có Sẵn • Đặt Hàng Ngay",
    "Đặt Hàng Ngay • Spring 2027": "Có Sẵn • Đặt Hàng Ngay",
    "Phiên bản giới hạn, sản xuất theo đơn đặt hàng": "Áo thun thể thao chính hãng — Có sẵn giao ngay",
    "Hỗ Trợ Pre-Order & Đồng Phục CLB": "Hỗ Trợ Đặt Hàng & Đồng Phục CLB",
    "Phù hợp cả khách lẻ đặt trước lẫn các câu lạc bộ Pickleball, cầu lông, chạy bộ cần đồng phục 5 sắc màu đồng bộ.": "Phù hợp cả khách lẻ đặt hàng ngay lẫn các câu lạc bộ Pickleball, cầu lông, chạy bộ cần đồng phục 5 sắc màu đồng bộ.",
    "ĐẶT TRƯỚC TRỰC TIẾP TỪ HÃNG": "ĐẶT HÀNG TRỰC TIẾP TỪ HÃNG",
    "Thông Tin Đặt Áo (Pre-Order)": "Thông Tin Đặt Hàng Ngay",
    "Xác Nhận Pre-Order Ngay": "Xác Nhận Đặt Hàng Ngay",
    "Ưu đãi CLB & đặt trước": "Đồng phục CLB & đặt theo nhóm",
    "SÀN TMĐT": "WEBSITE PHITEN"
  };

  function migrateLegacyStrings(obj, parentKey) {
    if (!obj || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) {
      return obj.map((item) => migrateLegacyStrings(item, parentKey));
    }
    const out = Object.assign({}, obj);
    Object.keys(out).forEach((k) => {
      const v = out[k];
      if (typeof v === "string") {
        if (Object.prototype.hasOwnProperty.call(LEGACY_TEXT_MAP, v)) {
          out[k] = LEGACY_TEXT_MAP[v];
        } else if (k === "subtitle" && (/pre-order|giảm ngay 10%|từ 3 áo/i.test(v))) {
          out[k] = "Chọn màu áo, size và số lượng bên dưới để đặt hàng ngay Phiten Active Tee Spring 2027.";
        } else if (k === "description" && /Đặt trước \(Pre-order\)/i.test(v)) {
          out[k] = "Đặt hàng ngay Áo thun thể thao Phiten Active Tee Spring 2027 với 5 sắc màu năng lượng: Deep Navy, Aqua Splash, Pistachio Green, Pop Pink, Energy Orange.";
        }
      } else if (v && typeof v === "object") {
        out[k] = migrateLegacyStrings(v, k);
      }
    });
    return out;
  }

  let content = deepMerge(
    cloneObj(window.PHITEN_DEFAULT_CONTENT || {}),
    loadLocalContent()
  );
  if (WP_CFG && WP_CFG.content && typeof WP_CFG.content === "object") {
    content = deepMerge(content, migrateLegacyStrings(WP_CFG.content));
  }

  let activeColorKey = "navy";
  let activeSide = "front";
  let lightboxColorKey = null;
  let flipToken = 0;
  let flipTimer = null;

  // Multi-variant order state: each row = { id, colorKey, size, qty }
  // Same color with DIFFERENT sizes (e.g. green-XL & green-3XL) is explicitly supported.
  let variantRows = [];
  let variantRowSeq = 1;
  let defaultSize = "L";
  let lastTotalQty = 1;
  let duplicateWarnMsg = "";
  let duplicateWarnTimer = null;

  function getValidSizes() {
    const rows = (content.sizeGuide && content.sizeGuide.rows) || [];
    const sizes = rows
      .map((r) => String((r && r.size) || "").trim())
      .filter(Boolean);
    return sizes.length > 0 ? sizes : ["XS", "S", "M", "L", "XL", "2XL", "3XL"];
  }

  function getColorDisplayName(colorKey) {
    if (colorKey === "combo5") {
      return (content.pricing && content.pricing.comboLabel) || "Combo 5 Màu";
    }
    const obj = getColorObj(colorKey);
    return obj ? obj.name : colorKey;
  }

  function getAllColorOptions() {
    const comboLabel = (content.pricing && content.pricing.comboLabel) || "Combo 5 Màu";
    return [
      ...getValidColors().map((c) => Object.assign({}, c, { isCombo: false })),
      { key: "combo5", name: comboLabel, hex: "", isCombo: true }
    ];
  }

  function getVariantPairKey(colorKey, size) {
    return String(colorKey || "").trim() + "__" + String(size || "").trim().toUpperCase();
  }

  function isAutoDeductEnabled() {
    return !(content.stockSettings && content.stockSettings.autoDeduct === false);
  }

  function getRawCellStock(colorKey, size) {
    const ck = String(colorKey || "").trim();
    const sz = String(size || "").trim().toUpperCase();
    if (!ck || !sz || ck === "combo5") return 0;
    const inv = (content && content.inventory) || {};
    const colorMap = inv[ck];
    let raw;
    if (colorMap && typeof colorMap === "object") {
      if (colorMap[sz] !== undefined && colorMap[sz] !== null) {
        raw = colorMap[sz];
      } else {
        const matchKey = Object.keys(colorMap).find((k) => k.toUpperCase() === sz);
        if (matchKey) raw = colorMap[matchKey];
      }
    }
    if (raw === undefined || raw === null) {
      const defInv = (window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.inventory) || {};
      if (defInv[ck] && defInv[ck][sz] !== undefined) raw = defInv[ck][sz];
      else raw = 20;
    }
    const n = Math.floor(Number(raw));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function getVariantStock(colorKey, size) {
    const ck = String(colorKey || "").trim();
    const sz = String(size || "").trim().toUpperCase();
    if (!ck || !sz) return 0;
    if (ck === "combo5") {
      const keys = getValidColorKeys();
      if (keys.length === 0) return 0;
      return keys.reduce((min, k) => Math.min(min, getRawCellStock(k, sz)), Infinity);
    }
    return getRawCellStock(ck, sz);
  }

  function getColorTotalStock(colorKey) {
    const sizes = getValidSizes();
    return sizes.reduce((sum, sz) => sum + getVariantStock(colorKey, sz), 0);
  }

  function getTotalSystemStock() {
    const keys = getValidColorKeys();
    const sizes = getValidSizes();
    let sum = 0;
    keys.forEach((ck) => {
      sizes.forEach((sz) => {
        sum += getRawCellStock(ck, sz);
      });
    });
    return sum;
  }

  function computeAllocatedByPhysicalCell(excludeRowId) {
    const used = {};
    const validKeys = getValidColorKeys();
    (variantRows || []).forEach((row) => {
      if (!row || (excludeRowId && row.id === excludeRowId)) return;
      const ck = String(row.colorKey || "").trim();
      const sz = String(row.size || "").trim().toUpperCase();
      const q = Math.max(0, Math.floor(Number(row.qty) || 0));
      if (!ck || !sz || q <= 0) return;
      if (ck === "combo5") {
        validKeys.forEach((k) => {
          const pk = getVariantPairKey(k, sz);
          used[pk] = (used[pk] || 0) + q;
        });
      } else if (validKeys.includes(ck)) {
        const pk = getVariantPairKey(ck, sz);
        used[pk] = (used[pk] || 0) + q;
      }
    });
    return used;
  }

  function getRemainingStockForRow(colorKey, size, excludeRowId) {
    const ck = String(colorKey || "").trim();
    const sz = String(size || "").trim().toUpperCase();
    if (!ck || !sz) return 0;
    const used = computeAllocatedByPhysicalCell(excludeRowId);
    if (ck === "combo5") {
      const validKeys = getValidColorKeys();
      if (validKeys.length === 0) return 0;
      return Math.max(
        0,
        validKeys.reduce((min, k) => {
          const rem = getRawCellStock(k, sz) - (used[getVariantPairKey(k, sz)] || 0);
          return Math.min(min, rem);
        }, Infinity)
      );
    }
    return Math.max(0, getRawCellStock(ck, sz) - (used[getVariantPairKey(ck, sz)] || 0));
  }

  function findFirstAvailableColor(preferredColor) {
    const validKeys = getValidColorKeys();
    if (preferredColor && validKeys.includes(preferredColor) && getColorTotalStock(preferredColor) > 0) {
      return preferredColor;
    }
    const found = validKeys.find((ck) => getColorTotalStock(ck) > 0);
    return found || (validKeys.includes(preferredColor) ? preferredColor : validKeys[0] || "navy");
  }

  function findBestAvailableSize(colorKey, preferredSize) {
    const validSizes = getValidSizes();
    if (preferredSize && validSizes.includes(preferredSize) && getVariantStock(colorKey, preferredSize) > 0) {
      return preferredSize;
    }
    const found = validSizes.find((sz) => getVariantStock(colorKey, sz) > 0);
    return found || (validSizes.includes(preferredSize) ? preferredSize : validSizes[0] || "L");
  }

  function applyLocalInventoryDelta(items, sign) {
    if (!isAutoDeductEnabled() || !Array.isArray(items) || items.length === 0) return;
    if (!content.inventory || typeof content.inventory !== "object") {
      content.inventory = cloneObj((window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.inventory) || {});
    }
    const validKeys = getValidColorKeys();
    items.forEach((it) => {
      if (!it) return;
      const ck = String(it.colorKey || "").trim();
      const sz = String(it.size || "").trim().toUpperCase();
      const q = Math.max(0, Math.floor(Number(it.qty) || 0));
      if (!ck || !sz || q <= 0) return;
      const targets = ck === "combo5" ? validKeys : validKeys.includes(ck) ? [ck] : [];
      targets.forEach((tk) => {
        const cur = getRawCellStock(tk, sz);
        if (!content.inventory[tk] || typeof content.inventory[tk] !== "object") {
          content.inventory[tk] = {};
        }
        content.inventory[tk][sz] = Math.max(0, cur + sign * q);
      });
    });
    if (!WP_CFG) {
      try {
        localStorage.setItem(CONTENT_STORAGE_KEY, JSON.stringify(content));
      } catch (e) {}
    }
  }

  function createVariantRow(colorKey, size, qty) {
    return {
      id: "vr_" + (++variantRowSeq),
      colorKey: colorKey,
      size: size,
      qty: qty
    };
  }

  function setDuplicateWarning(msg) {
    if (duplicateWarnTimer) {
      clearTimeout(duplicateWarnTimer);
      duplicateWarnTimer = null;
    }
    duplicateWarnMsg = msg || "";
    if (duplicateWarnMsg) {
      duplicateWarnTimer = setTimeout(() => {
        duplicateWarnMsg = "";
        const warnEl = document.getElementById("variant-duplicate-warn");
        if (warnEl) {
          warnEl.textContent = "";
          warnEl.hidden = true;
        }
      }, 5000);
    }
  }

  function ensureVariantRows() {
    const validKeys = getValidColorKeys();
    const validSizes = getValidSizes();
    if (!validSizes.includes(defaultSize)) {
      defaultSize = validSizes.includes("L") ? "L" : validSizes[0] || "L";
    }

    if (!Array.isArray(variantRows) || variantRows.length === 0) {
      const starterColor = findFirstAvailableColor(validKeys.includes(activeColorKey) ? activeColorKey : validKeys[0] || "navy");
      const starterSize = findBestAvailableSize(starterColor, defaultSize);
      activeColorKey = starterColor;
      defaultSize = starterSize;
      variantRows = [createVariantRow(starterColor, starterSize, 1)];
    } else {
      variantRows.forEach((row) => {
        if (!row.id) row.id = "vr_" + (++variantRowSeq);
        if (row.colorKey === undefined || row.colorKey === null) {
          row.colorKey = validKeys[0] || "navy";
        } else if (row.colorKey !== "" && row.colorKey !== "combo5" && !validKeys.includes(row.colorKey)) {
          row.colorKey = validKeys[0] || "navy";
        }
        if (row.size === undefined || row.size === null) {
          row.size = defaultSize;
        } else if (row.size !== "" && !validSizes.includes(row.size)) {
          row.size = defaultSize;
        }
        const q = Number(row.qty);
        row.qty = Number.isInteger(q) ? q : 1;
      });
    }

    if (variantRows.length === 1 && variantRows[0] && variantRows[0].qty === 1 && getTotalSystemStock() > 0) {
      const r0 = variantRows[0];
      if (getVariantStock(r0.colorKey, r0.size) <= 0) {
        if (r0.colorKey !== "combo5" && getColorTotalStock(r0.colorKey) <= 0) {
          r0.colorKey = findFirstAvailableColor(r0.colorKey);
        }
        r0.size = findBestAvailableSize(r0.colorKey, r0.size);
        if (r0.colorKey !== "combo5") {
          activeColorKey = r0.colorKey;
        }
        defaultSize = r0.size;
      }
    }

    const hiddenSizeEl = document.getElementById("order-size");
    if (hiddenSizeEl && variantRows[0]) {
      hiddenSizeEl.value = variantRows[0].size || defaultSize;
    }
    return variantRows;
  }

  function getAllocatedSum() {
    ensureVariantRows();
    return variantRows.reduce((sum, row) => sum + Math.max(0, Number(row.qty) || 0), 0);
  }

  function resetOrderSelectionState(preserveColorKey) {
    const validKeys = getValidColorKeys();
    const validSizes = getValidSizes();
    const fallbackColor = validKeys.includes(preserveColorKey) ? preserveColorKey : validKeys[0] || "navy";
    defaultSize = validSizes.includes("L") ? "L" : validSizes[0] || "L";
    variantRows = [createVariantRow(fallbackColor, defaultSize, 1)];
    lastTotalQty = 1;
    setDuplicateWarning("");
  }

  function resolveAssetSrc(val) {
    if (!val) return "";
    const s = String(val).trim();
    if (!s || /^(javascript|vbscript):/i.test(s)) return "";
    if (s.indexOf("data:") === 0) {
      if (s.indexOf("data:image/svg+xml") === 0) {
        return /<script\b|javascript:|on\w+\s*=/i.test(s) ? "" : s;
      }
      return /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s) ? s : "";
    }
    if (/^(blob:|https?:\/\/|\/\/|\/)/i.test(s)) return s;
    return ASSETS_BASE + s.replace(/^assets\//i, "");
  }

  function safeExternalUrl(url, fallback) {
    const u = String(url || "").trim().replace(/[\r\n\0]/g, "");
    if (!u || /^(javascript|vbscript|data):/i.test(u)) return fallback || "#";
    if (/^(https?:\/\/|mailto:|tel:|#|\/)/i.test(u) || u.indexOf(":") === -1) return u;
    return fallback || "#";
  }

  function cloneObj(obj) {
    return JSON.parse(JSON.stringify(obj || {}));
  }

  function deepMerge(target, source) {
    if (!source || typeof source !== "object") return target;
    const out = Array.isArray(target) ? target.slice() : Object.assign({}, target);
    Object.keys(source).forEach((key) => {
      const sVal = source[key];
      const tVal = out[key];
      if (Array.isArray(sVal)) {
        out[key] = sVal.slice();
      } else if (sVal && typeof sVal === "object" && tVal && typeof tVal === "object" && !Array.isArray(tVal)) {
        out[key] = deepMerge(tVal, sVal);
      } else if (sVal !== undefined && sVal !== null) {
        out[key] = sVal;
      }
    });
    return out;
  }

  function loadLocalContent() {
    if (WP_CFG) return {};
    try {
      const raw = localStorage.getItem(CONTENT_STORAGE_KEY);
      return raw ? migrateLegacyStrings(JSON.parse(raw)) : {};
    } catch (e) {
      return {};
    }
  }

  function getByPath(obj, path) {
    return path.split(".").reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }

  function formatVND(amount) {
    return Number(amount || 0).toLocaleString("vi-VN") + "đ";
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getValidColors() {
    return Array.isArray(content.colors) ? content.colors : [];
  }

  function getValidColorKeys() {
    return getValidColors().map((c) => c.key);
  }

  function getColorObj(key) {
    return getValidColors().find((c) => c.key === key) || getValidColors()[0];
  }

  function preloadShirtImages() {
    getValidColors().forEach((c) => {
      [c.frontImg, c.backImg, c.orderImg].forEach((file) => {
        const src = resolveAssetSrc(file);
        if (src) {
          const im = new Image();
          im.src = src;
        }
      });
    });
  }

  const BANNER_STAGE_MAP = {
    banner1: ".banner-1-stage",
    banner15: "#banner-1-5",
    banner2: "#banner-2"
  };

  function applyImageSlots() {
    const imgs = (content && content.images) || {};
    document.querySelectorAll("[data-img-slot]").forEach((el) => {
      const slot = el.getAttribute("data-img-slot");
      if (!slot || !Object.prototype.hasOwnProperty.call(imgs, slot)) return;
      const src = resolveAssetSrc(imgs[slot]);
      const stageSel = BANNER_STAGE_MAP[slot];
      const stageEl = stageSel ? document.querySelector(stageSel) : null;
      if (!src) {
        el.hidden = true;
        if (stageEl) stageEl.hidden = true;
        return;
      }
      el.hidden = false;
      if (stageEl) stageEl.hidden = false;
      if (el.getAttribute("src") !== src) {
        el.src = src;
      }
    });

    if (Object.prototype.hasOwnProperty.call(imgs, "iconBlue")) {
      const iconSrc = resolveAssetSrc(imgs.iconBlue);
      if (iconSrc) {
        document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]').forEach((lnk) => {
          lnk.href = iconSrc;
        });
      }
    }
  }

  function adjustLayoutForEmptyBlocks() {
    const heroWrap = document.querySelector(".first-screen-hero");
    const cueWrap = document.querySelector(".scroll-cue-wrap");
    const cueText = document.querySelector(".scroll-cue-text");
    const arrowImg = document.querySelector(".scroll-arrow-img");
    if (cueWrap) {
      const noCueText = !cueText || cueText.hidden;
      const noArrow = !arrowImg || arrowImg.hidden;
      const hideCue = noCueText && noArrow;
      cueWrap.hidden = hideCue;
      if (heroWrap) heroWrap.classList.toggle("no-scroll-cue", hideCue);
    }

    const navLinksWrap = document.querySelector(".floating-links");
    if (navLinksWrap) {
      const visNav = Array.from(navLinksWrap.querySelectorAll("a")).some((a) => !a.hidden);
      navLinksWrap.hidden = !visNav;
    }

    // Configurator left column wrappers
    const brandPill = document.querySelector(".hero-brand-pill");
    if (brandPill) {
      const pillLogo = brandPill.querySelector(".pill-logo-color");
      const pillText = brandPill.querySelector(".pill-text");
      const pillDivider = brandPill.querySelector(".pill-divider");
      const hasLogo = !!pillLogo && !pillLogo.hidden;
      const hasText = !!pillText && !pillText.hidden;
      if (pillDivider) pillDivider.hidden = !(hasLogo && hasText);
      brandPill.hidden = !(hasLogo || hasText);
    }

    const heroTitle = document.querySelector(".hero-title");
    if (heroTitle) {
      const line1 = heroTitle.querySelector('[data-text="hero.titleLine1"]');
      const line2 = heroTitle.querySelector('[data-text="hero.titleHighlight"]');
      const br = heroTitle.querySelector("br");
      const has1 = !!line1 && !line1.hidden;
      const has2 = !!line2 && !line2.hidden;
      if (br) br.hidden = !(has1 && has2);
      heroTitle.hidden = !(has1 || has2);
    }

    const bulletsList = document.querySelector(".hero-highlights");
    if (bulletsList) {
      let visBullets = 0;
      bulletsList.querySelectorAll("li").forEach((li) => {
        const sp = li.querySelector("[data-text]");
        const hideLi = !!sp && sp.hidden;
        li.hidden = hideLi;
        if (!hideLi) visBullets++;
      });
      bulletsList.hidden = visBullets === 0;
    }

    const heroActions = document.querySelector(".hero-actions");
    if (heroActions) {
      const visBtns = Array.from(heroActions.querySelectorAll("a, button")).some((b) => !b.hidden);
      heroActions.hidden = !visBtns;
    }

    const trustRow = document.querySelector(".hero-trust-row");
    if (trustRow) {
      let visTrust = 0;
      trustRow.querySelectorAll(".trust-item").forEach((item) => {
        const st = item.querySelector("strong");
        const sp = item.querySelector("span");
        const hasSt = !!st && !st.hidden;
        const hasSp = !!sp && !sp.hidden;
        item.hidden = !(hasSt || hasSp);
        if (!item.hidden) visTrust++;
      });
      trustRow.hidden = visTrust === 0;
      if (visTrust > 0) trustRow.setAttribute("data-cols", String(Math.min(3, visTrust)));
    }

    const swHeader = document.querySelector(".showcase-swatches .swatches-header");
    if (swHeader) {
      const swLbl = swHeader.querySelector(".swatches-label");
      const swDesc = swHeader.querySelector(".swatches-active-desc");
      const hasLbl = !!swLbl && !swLbl.hidden && swLbl.textContent.trim() !== "";
      const hasDesc = !!swDesc && !swDesc.hidden && swDesc.textContent.trim() !== "";
      swHeader.hidden = !(hasLbl || hasDesc);
    }

    // Size header, guide bar, and Contact Strip
    const sizeHeader = document.querySelector(".size-header-block");
    if (sizeHeader) {
      const se = sizeHeader.querySelector(".size-eyebrow");
      const st = sizeHeader.querySelector(".size-display-title");
      sizeHeader.hidden = (!se || se.hidden) && (!st || st.hidden);
    }

    const sizeBar = document.querySelector(".size-guide-bar");
    if (sizeBar) {
      const gb = sizeBar.querySelector(".guide-badge");
      const gt = sizeBar.querySelector(".guide-text");
      sizeBar.hidden = (!gb || gb.hidden) && (!gt || gt.hidden);
    }

    const contactDiv = document.querySelector(".contact-divider");
    if (contactDiv) {
      const cdSpan = contactDiv.querySelector("[data-text]");
      contactDiv.hidden = !!cdSpan && cdSpan.hidden;
    }

    const contactStrip = document.querySelector(".contact-strip");
    if (contactStrip) {
      const socialCell = contactStrip.querySelector(".contact-cell-social");
      if (socialCell) {
        const sTitle = socialCell.querySelector('[data-text="contact.socialTitle"]');
        const sBtn1 = socialCell.querySelector("#contact-social-link");
        const sBtn2 = socialCell.querySelector("#contact-social-link-2");
        const sSp1 = sBtn1 ? sBtn1.querySelector("[data-text]") : null;
        const sSp2 = sBtn2 ? sBtn2.querySelector("[data-text]") : null;
        if (sBtn1 && sSp1) sBtn1.hidden = sSp1.hidden;
        if (sBtn2 && sSp2) sBtn2.hidden = sSp2.hidden;
        const hasAnySocialBtn = (!!sBtn1 && !sBtn1.hidden) || (!!sBtn2 && !sBtn2.hidden);
        const linksBox = socialCell.querySelector(".contact-social-links");
        if (linksBox) linksBox.hidden = !hasAnySocialBtn;
        socialCell.hidden = (!sTitle || sTitle.hidden) && !hasAnySocialBtn;
      }

      const checkLinkCell = (id) => {
        const cell = contactStrip.querySelector(id);
        if (!cell) return;
        const hasText = Array.from(cell.querySelectorAll("[data-text]")).some((el) => !el.hidden);
        cell.hidden = !hasText;
      };
      checkLinkCell("#contact-ecom-link");
      checkLinkCell("#contact-hotline-link");
      checkLinkCell("#contact-zalo-link");

      const visibleCells = Array.from(contactStrip.querySelectorAll(":scope > .contact-cell")).filter((c) => !c.hidden);
      contactStrip.querySelectorAll(":scope > .contact-cell").forEach((c) => c.classList.remove("is-last-visible"));
      if (visibleCells.length > 0) {
        visibleCells[visibleCells.length - 1].classList.add("is-last-visible");
        contactStrip.setAttribute("data-cols", String(Math.min(4, visibleCells.length)));
        contactStrip.hidden = false;
      } else {
        contactStrip.hidden = true;
      }
    }

    // Specs Section
    const specsSection = document.getElementById("specs");
    const specsHeader = document.querySelector(".specs-header");
    if (specsHeader) {
      const eyebrowEl = specsHeader.querySelector('[data-text="specs.eyebrow"]');
      const titleEl = specsHeader.querySelector('[data-text="specs.title"]');
      const leftBox = titleEl ? titleEl.parentElement : null;
      const hasLeft = (!!eyebrowEl && !eyebrowEl.hidden) || (!!titleEl && !titleEl.hidden);
      if (leftBox && leftBox !== specsHeader) leftBox.hidden = !hasLeft;

      const stamp = specsHeader.querySelector(".specs-mono-stamp");
      let hasRight = false;
      if (stamp) {
        const sLogo = stamp.querySelector("[data-img-slot]");
        const sSub = stamp.querySelector('[data-text="specs.stampSub"]');
        hasRight = (!!sLogo && !sLogo.hidden) || (!!sSub && !sSub.hidden);
        stamp.hidden = !hasRight;
      }
      specsHeader.hidden = !(hasLeft || hasRight);
    }
    const specsGrid = document.getElementById("specs-grid");
    if (specsSection && specsHeader && specsGrid) {
      specsSection.hidden = specsHeader.hidden && specsGrid.hidden;
    }

    // Lookbook Section Heading
    const lookHeading = document.querySelector(".lookbook-section .section-heading");
    if (lookHeading) {
      const ebWrap = lookHeading.querySelector(".eyebrow-with-icon");
      const ebTxt = lookHeading.querySelector('[data-text="lookbook.eyebrow"]');
      const lbTitle = lookHeading.querySelector('[data-text="lookbook.title"]');
      const lbSub = lookHeading.querySelector('[data-text="lookbook.subtitle"]');
      const hasEb = !!ebTxt && !ebTxt.hidden;
      const hasTitle = !!lbTitle && !lbTitle.hidden;
      const hasSub = !!lbSub && !lbSub.hidden;
      if (ebWrap) ebWrap.hidden = !hasEb;
      lookHeading.classList.toggle("is-compact", !hasSub);
      lookHeading.hidden = !(hasEb || hasTitle || hasSub);
    }

    // Order Section
    const orderBrandRow = document.querySelector(".order-brand-row");
    if (orderBrandRow) {
      const oe = orderBrandRow.querySelector('[data-text="order.eyebrow"]');
      orderBrandRow.hidden = !!oe && oe.hidden;
    }

    const guaranteesWrap = document.querySelector(".order-guarantees");
    if (guaranteesWrap) {
      let visG = 0;
      guaranteesWrap.querySelectorAll("div").forEach((row) => {
        const sp = row.querySelector("[data-text]");
        const hideRow = !!sp && sp.hidden;
        row.hidden = hideRow;
        if (!hideRow) visG++;
      });
      guaranteesWrap.hidden = visG === 0;
    }

    // Footer empty links & rows
    const footerContact = document.querySelector(".footer-contact");
    if (footerContact) {
      const fHot = footerContact.querySelector('[data-text="contact.hotlineNumber"]');
      const fShow = footerContact.querySelector('[data-text="legal.showroomHotline"]');
      const fEmail = footerContact.querySelector('[data-text="legal.email"]');
      const fZalo = footerContact.querySelector('[data-text="contact.zaloName"]');
      const fSite = footerContact.querySelector('[data-text="footer.websiteLabel"]');
      if (fHot && fHot.closest("p")) fHot.closest("p").hidden = fHot.hidden;
      if (fShow && fShow.closest("p")) fShow.closest("p").hidden = fShow.hidden;
      if (fEmail && fEmail.closest("p")) fEmail.closest("p").hidden = fEmail.hidden;
      if (fZalo && fZalo.closest("p")) fZalo.closest("p").hidden = fZalo.hidden;
      if (fSite && fSite.closest("p")) fSite.closest("p").hidden = fSite.hidden;
    }
    const footerBrand = document.querySelector(".footer-brand");
    const legalBox = document.getElementById("footer-legal-box");
    if (legalBox) {
      const cnEl = legalBox.querySelector('[data-text="legal.companyName"]');
      const titleP = legalBox.querySelector(".footer-legal-title");
      if (titleP && cnEl) titleP.hidden = cnEl.hidden;
      const anyLegalVisible = Array.from(legalBox.querySelectorAll("p")).some((p) => !p.hidden);
      legalBox.hidden = !anyLegalVisible;
    }
    if (footerBrand) {
      const fLogo = footerBrand.querySelector("[data-img-slot]");
      const fDesc = footerBrand.querySelector('[data-text="footer.desc"]');
      const hasLegal = legalBox && !legalBox.hidden;
      footerBrand.hidden = (!fLogo || fLogo.hidden) && (!fDesc || fDesc.hidden) && !hasLegal;
    }
    const footerCopy = document.querySelector(".footer-copy-brand");
    if (footerCopy) {
      const fIcon = footerCopy.querySelector("[data-img-slot]");
      const fTxt = footerCopy.querySelector('[data-text="footer.copyright"]');
      footerCopy.hidden = (!fIcon || fIcon.hidden) && (!fTxt || fTxt.hidden);
    }
  }

  function renderAllContent() {
    if (content.meta && content.meta.title) {
      document.title = content.meta.title;
    }

    document.querySelectorAll("[data-text]").forEach((el) => {
      const val = getByPath(content, el.getAttribute("data-text"));
      if (val !== undefined && val !== null) {
        const str = String(val);
        el.textContent = str;
        el.hidden = str.trim() === "";
      }
    });

    const telDigits = String((content.contact && content.contact.hotlineNumber) || "0353300088").replace(/[\s.]+/g, "");
    const hotlineLink = document.getElementById("contact-hotline-link");
    const footerHotline = document.getElementById("footer-hotline-link");
    const modalHotline = document.getElementById("policy-modal-hotline");
    if (hotlineLink) hotlineLink.href = "tel:" + telDigits;
    if (footerHotline) footerHotline.href = "tel:" + telDigits;
    if (modalHotline) {
      modalHotline.href = "tel:" + telDigits;
      modalHotline.textContent = String((content.contact && content.contact.hotlineNumber) || "0353 300 088");
    }

    const showroomRaw = String((content.legal && content.legal.showroomHotline) || "08658 99088");
    const showroomDigits = showroomRaw.replace(/[\s.]+/g, "");
    const footerShowroomLink = document.getElementById("footer-showroom-link");
    if (footerShowroomLink) footerShowroomLink.href = "tel:" + showroomDigits;

    const legalEmail = String((content.legal && content.legal.email) || "contact@japanhealthbeauty.vn").trim();
    const footerEmailLink = document.getElementById("footer-email-link");
    if (footerEmailLink) footerEmailLink.href = legalEmail ? "mailto:" + legalEmail : "#";

    const bctWrap = document.getElementById("footer-bct-wrap");
    const bctLink = document.getElementById("footer-bct-link");
    if (bctWrap && bctLink) {
      const rawBct = String((content.legal && content.legal.bctUrl) || "").trim();
      const safeBct = rawBct ? safeExternalUrl(rawBct, "#") : "#";
      const showBct = rawBct !== "" && safeBct !== "#";
      bctWrap.hidden = !showBct;
      if (showBct) bctLink.href = safeBct;
    }

    const socialLink = document.getElementById("contact-social-link");
    if (socialLink && content.contact && content.contact.socialUrl) socialLink.href = safeExternalUrl(content.contact.socialUrl, "#");

    const socialLink2 = document.getElementById("contact-social-link-2");
    if (socialLink2 && content.contact && content.contact.socialUrl2) socialLink2.href = safeExternalUrl(content.contact.socialUrl2, "#");

    const ecomLink = document.getElementById("contact-ecom-link");
    if (ecomLink && content.contact && content.contact.ecomUrl) ecomLink.href = safeExternalUrl(content.contact.ecomUrl, "#");

    const zaloLink = document.getElementById("contact-zalo-link");
    if (zaloLink && content.contact && content.contact.zaloUrl) zaloLink.href = safeExternalUrl(content.contact.zaloUrl, "#");

    const footerZaloLink = document.getElementById("footer-zalo-link");
    if (footerZaloLink && content.contact && content.contact.zaloUrl) footerZaloLink.href = safeExternalUrl(content.contact.zaloUrl, "#");

    const footerSite = document.getElementById("footer-site-link");
    if (footerSite && content.footer && content.footer.websiteUrl) footerSite.href = safeExternalUrl(content.footer.websiteUrl, "#");

    if (getColorTotalStock(activeColorKey) <= 0) {
      activeColorKey = findFirstAvailableColor(activeColorKey);
    }

    applyImageSlots();
    renderHeroSwatches();
    renderSizeTable();
    renderSpecsGrid();
    renderLookbookGrid();
    renderFormOptions();

    updateHeroShowcase(true);
    syncOrderStateAndUI();
    updateSuggestedSize();
    adjustLayoutForEmptyBlocks();
    preloadShirtImages();
  }

  function renderHeroSwatches() {
    const row = document.getElementById("hero-swatch-row");
    if (!row) return;
    row.innerHTML = getValidColors()
      .map((c) => {
        const isOut = getColorTotalStock(c.key) <= 0;
        const isActive = c.key === activeColorKey;
        return `
          <button type="button" class="swatch-circle-btn${isActive ? " active" : ""}${isOut ? " is-out-of-stock" : ""}" data-color="${escapeHtml(c.key)}" aria-pressed="${isActive}" ${isOut ? "disabled" : ""}>
            <span class="swatch-dot" style="background:${escapeHtml(c.hex)}"></span>
            <span class="swatch-dot-name">${escapeHtml(c.name)}</span>
            ${isOut ? '<span class="swatch-soldout-tag">Hết hàng</span>' : ""}
          </button>
        `;
      })
      .join("");

    row.querySelectorAll(".swatch-circle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        const chosenColor = btn.dataset.color;
        syncSingleColorSelection(chosenColor, false);
      });
    });
  }

  function renderSizeTable() {
    const tbody = document.getElementById("size-table-body");
    if (!tbody) return;
    const rows = (content.sizeGuide && content.sizeGuide.rows) || [];
    tbody.innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td>${escapeHtml(r.size)}</td>
          <td>${escapeHtml(r.length)}</td>
          <td>${escapeHtml(r.chest)}</td>
          <td>${escapeHtml(r.men)}</td>
          <td>${escapeHtml(r.women)}</td>
        </tr>
      `
      )
      .join("");
  }

  function renderSpecsGrid() {
    const grid = document.getElementById("specs-grid");
    if (!grid) return;
    const rawCards = (content.specs && content.specs.cards) || [];
    const cards = rawCards.filter(
      (c) => c && (String(c.title || "").trim() !== "" || String(c.desc || "").trim() !== "")
    );
    grid.hidden = cards.length === 0;
    grid.setAttribute("data-cols", String(Math.min(4, Math.max(1, cards.length))));
    grid.innerHTML = cards
      .map((c) => {
        const num = String(c.num || "").trim();
        const title = String(c.title || "").trim();
        const desc = String(c.desc || "").trim();
        return `
        <div class="feature-card">
          ${num ? `<div class="feature-num">${escapeHtml(num)}</div>` : ""}
          ${title ? `<h3>${escapeHtml(title)}</h3>` : ""}
          ${desc ? `<p>${escapeHtml(desc)}</p>` : ""}
        </div>
      `;
      })
      .join("");
  }

  function renderLookbookGrid() {
    const grid = document.getElementById("lookbook-grid");
    if (!grid) return;
    const items = (content.lookbook && content.lookbook.items) || [];
    const visibleItems = items.filter((item) => item && resolveAssetSrc(item.img));
    grid.hidden = visibleItems.length === 0;
    grid.setAttribute("data-count", String(visibleItems.length));
    grid.innerHTML = visibleItems
      .map((item) => {
        const colorObj = getColorObj(item.key);
        const tagText =
          item.tag !== undefined && item.tag !== null
            ? String(item.tag).trim()
            : colorObj
            ? colorObj.name
            : item.key;
        const capText = String(item.caption || "").trim();
        const imgPath = resolveAssetSrc(item.img);
        const fullCap = [tagText, capText].filter(Boolean).join(" — ");
        const hasOverlay = tagText !== "" || capText !== "";
        return `
          <figure class="lookbook-item" data-lightbox="${escapeHtml(imgPath)}" data-color-key="${escapeHtml(item.key)}" data-caption="${escapeHtml(fullCap)}">
            <img src="${escapeHtml(imgPath)}" alt="${escapeHtml(tagText || (colorObj ? colorObj.name : "Phiten Active Tee"))}" loading="lazy" />
            ${
              hasOverlay
                ? `<figcaption>
                    ${tagText ? `<span class="tag-pill tag-${escapeHtml(item.key)}">${escapeHtml(tagText)}</span>` : ""}
                    ${capText ? `<p>${escapeHtml(capText)}</p>` : ""}
                  </figcaption>`
                : ""
            }
          </figure>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-lightbox]").forEach((el) => {
      el.addEventListener("click", () => openLightbox(el.dataset.lightbox, el.dataset.caption, el.dataset.colorKey));
    });
  }

  function renderFormOptions() {
    ensureVariantRows();
    const hiddenSizeEl = document.getElementById("order-size");
    if (hiddenSizeEl) {
      hiddenSizeEl.value = (variantRows[0] && variantRows[0].size) || defaultSize;
    }
    renderOrderColorControls();
  }

  function syncSingleColorSelection(colorKey, fromLightbox) {
    const validKeys = getValidColorKeys();
    if (!validKeys.includes(colorKey)) return;
    if (getColorTotalStock(colorKey) <= 0) return;

    activeColorKey = colorKey;
    updateHeroShowcase();

    ensureVariantRows();
    const { totalQty, isIntQty } = getRawOrderInputs();
    const effectiveTotal = isIntQty ? totalQty : lastTotalQty;

    if (effectiveTotal <= 1) {
      const curSize = (variantRows[0] && variantRows[0].size) || defaultSize;
      const pickedSize = findBestAvailableSize(colorKey, curSize);
      const candidate = variantRows[0]
        ? Object.assign({}, variantRows[0], { colorKey, qty: 1, size: pickedSize })
        : createVariantRow(colorKey, pickedSize, 1);
      variantRows = [candidate];
    } else if (fromLightbox) {
      const allocatedSum = getAllocatedSum();
      const targetSize = findBestAvailableSize(colorKey, defaultSize || "L");
      const match = variantRows.find((r) => r.colorKey === colorKey && r.size === targetSize);
      const rem = getRemainingStockForRow(colorKey, targetSize, match ? match.id : null);
      if (allocatedSum < effectiveTotal) {
        if (match && match.qty < rem) {
          match.qty += 1;
        } else if (!match && rem > 0) {
          variantRows.push(createVariantRow(colorKey, targetSize, 1));
        }
      } else if (!match && variantRows.length === 1 && variantRows[0].qty === 1 && getVariantStock(colorKey, targetSize) >= 1) {
        variantRows[0].colorKey = colorKey;
        variantRows[0].size = targetSize;
      }
    }

    syncOrderStateAndUI();
  }

  // 3D Flip Animation on Hero Shirt Image
  function updateHeroShowcase(skipAnimation) {
    const color = getColorObj(activeColorKey);
    if (!color) return;

    const section = document.getElementById("configurator");
    const nameEl = document.getElementById("hero-color-name");
    const energyEl = document.getElementById("hero-color-energy");
    const descEl = document.getElementById("hero-color-desc");
    const imgEl = document.getElementById("hero-shirt-img");

    if (section) {
      section.style.setProperty("--shirt-tint", color.tint || "#edf2fb");
      section.style.setProperty("--shirt-accent", color.hex || "#15327b");
    }
    if (nameEl) nameEl.textContent = color.name;
    if (energyEl) energyEl.textContent = color.energy;
    if (descEl) descEl.textContent = color.desc;

    const stockPill = document.querySelector(".showcase-stock-pill");
    if (stockPill) {
      const colorStock = getColorTotalStock(color.key);
      const sysStock = getTotalSystemStock();
      const isSoldOut = sysStock <= 0 || colorStock <= 0;
      stockPill.classList.toggle("is-out-of-stock", isSoldOut);
      if (isSoldOut) {
        stockPill.textContent = "Hết hàng";
      } else {
        const label =
          content.hero && content.hero.stockLabel !== undefined
            ? String(content.hero.stockLabel).trim()
            : "Có Sẵn • Đặt Hàng Ngay";
        stockPill.textContent = label || "Có Sẵn • Đặt Hàng Ngay";
        stockPill.hidden = !label;
      }
    }

    if (imgEl) {
      const preferredFile = activeSide === "back" ? color.backImg || color.frontImg : color.frontImg || color.backImg;
      const targetSrc = resolveAssetSrc(preferredFile);
      const targetAlt = `Áo thể thao Phiten ${color.name} (${activeSide === "back" ? "Mặt sau" : "Mặt trước"})`;

      if (!targetSrc) {
        imgEl.hidden = true;
      } else if (skipAnimation || !imgEl.dataset.currentSrc) {
        imgEl.hidden = false;
        imgEl.dataset.currentSrc = targetSrc;
        imgEl.src = targetSrc;
        imgEl.alt = targetAlt;
      } else if (imgEl.dataset.currentSrc !== targetSrc) {
        imgEl.hidden = false;
        const token = ++flipToken;
        if (flipTimer) clearTimeout(flipTimer);

        imgEl.classList.remove("flip-prep", "flip-in");
        imgEl.classList.add("flip-out");

        flipTimer = setTimeout(() => {
          if (token !== flipToken) return;
          imgEl.dataset.currentSrc = targetSrc;
          imgEl.src = targetSrc;
          imgEl.alt = targetAlt;
          imgEl.classList.remove("flip-out");
          imgEl.classList.add("flip-prep");

          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              if (token !== flipToken) return;
              imgEl.classList.remove("flip-prep");
              imgEl.classList.add("flip-in");
            });
          });
        }, 170);
      }
    }

    document.querySelectorAll("#hero-swatch-row .swatch-circle-btn").forEach((btn) => {
      const match = btn.dataset.color === activeColorKey;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-pressed", String(match));
    });

    document.querySelectorAll(".view-btn").forEach((btn) => {
      const match = btn.dataset.side === activeSide;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-pressed", String(match));
    });
  }

  // ==============================
  // Variant (Color + Size + Qty) Order Logic & Anti-Duplicate Guards
  // ==============================
  function getRawOrderInputs() {
    const sizeSelect = document.getElementById("order-size");
    const qtyInput = document.getElementById("order-qty");
    const rawQtyStr = qtyInput ? String(qtyInput.value).trim() : "1";
    const parsedQty = Number(rawQtyStr);
    const isIntQty = /^[1-9]\d*$/.test(rawQtyStr) && Number.isInteger(parsedQty) && parsedQty >= 1 && parsedQty <= 500;
    const totalQty = isIntQty
      ? parsedQty
      : rawQtyStr === ""
      ? lastTotalQty
      : Math.max(1, Math.min(500, parseInt(rawQtyStr, 10) || lastTotalQty || 1));
    const size = sizeSelect && sizeSelect.value ? sizeSelect.value : defaultSize;
    return { totalQty, isIntQty, size, rawQtyStr };
  }

  function clampVariantsToTotal(maxTotal) {
    ensureVariantRows();
    const sum = getAllocatedSum();
    if (sum <= maxTotal) return;

    let excess = sum - maxTotal;
    // Deduct excess starting from the last added variant rows
    for (let i = variantRows.length - 1; i >= 0 && excess > 0; i--) {
      const cur = Math.max(0, Number(variantRows[i].qty) || 0);
      if (cur <= 0) continue;
      const take = Math.min(cur, excess);
      variantRows[i].qty = cur - take;
      excess -= take;
    }

    variantRows = variantRows.filter((row) => row.qty > 0);
    if (variantRows.length === 0) {
      const firstKey = getValidColorKeys()[0] || "navy";
      variantRows = [createVariantRow(firstKey, defaultSize, Math.max(1, maxTotal))];
    }

    const leadColor = variantRows[0].colorKey;
    if (leadColor && leadColor !== "combo5" && getValidColorKeys().includes(leadColor)) {
      activeColorKey = leadColor;
      updateHeroShowcase();
    }
    setDuplicateWarning(`Số lượng tổng giảm còn ${maxTotal} — đã tự động điều chỉnh lại các dòng phân bổ cho khớp.`);
  }

  function reconcileStateWithTotalQty() {
    const { totalQty, isIntQty } = getRawOrderInputs();
    if (!isIntQty) return;

    ensureVariantRows();

    if (totalQty === 1) {
      const first = variantRows[0] || createVariantRow(activeColorKey, defaultSize, 1);
      first.qty = 1;
      if (!first.size) first.size = defaultSize;
      if (!first.colorKey) first.colorKey = getValidColorKeys()[0] || "navy";
      variantRows = [first];
      defaultSize = first.size;
      if (first.colorKey !== "combo5" && getValidColorKeys().includes(first.colorKey) && activeColorKey !== first.colorKey) {
        activeColorKey = first.colorKey;
        updateHeroShowcase();
      }
      if (lastTotalQty >= 2) {
        setDuplicateWarning("");
      }
    } else if (totalQty >= 2) {
      if (lastTotalQty === 1 && variantRows.length >= 1) {
        variantRows[0].qty = 1;
        variantRows = [variantRows[0]];
      } else {
        clampVariantsToTotal(totalQty);
      }
    }

    lastTotalQty = totalQty;
  }

  function validateOrderState() {
    const { totalQty, isIntQty } = getRawOrderInputs();
    const validKeys = getValidColorKeys();
    const validSizes = getValidSizes();
    ensureVariantRows();

    const fallbackSize = (variantRows[0] && variantRows[0].size) || defaultSize;

    if (!isIntQty) {
      return {
        ok: false,
        reason: "Số lượng áo phải là số nguyên từ 1 đến 500.",
        sum: getAllocatedSum(),
        totalQty,
        colorKey: "multi",
        size: fallbackSize,
        items: [],
        colorQuantities: {}
      };
    }

    let sum = 0;
    const cleanItems = [];
    const positiveColorMap = {};
    const seenPairs = new Set();
    let hasMissing = false;
    let hasNonPositive = false;
    let hasDuplicatePair = false;

    variantRows.forEach((row) => {
      const ck = String(row.colorKey || "").trim();
      const sz = String(row.size || "").trim();
      const q = Number(row.qty);

      if (!ck || !sz || (ck !== "combo5" && !validKeys.includes(ck)) || !validSizes.includes(sz)) {
        hasMissing = true;
        return;
      }
      if (!Number.isInteger(q) || q <= 0) {
        hasNonPositive = true;
        return;
      }

      const pairKey = getVariantPairKey(ck, sz);
      if (seenPairs.has(pairKey)) {
        hasDuplicatePair = true;
        return;
      }
      seenPairs.add(pairKey);

      sum += q;
      positiveColorMap[ck] = (positiveColorMap[ck] || 0) + q;
      cleanItems.push({
        id: row.id,
        colorKey: ck,
        colorName: getColorDisplayName(ck),
        size: sz,
        qty: q
      });
    });

    const uniqueSizes = [];
    cleanItems.forEach((it) => {
      if (!uniqueSizes.includes(it.size)) uniqueSizes.push(it.size);
    });
    const summarySize = uniqueSizes.length === 1 ? uniqueSizes[0] : uniqueSizes.length > 1 ? uniqueSizes.join(", ") : fallbackSize;

    const uniqueColorKeys = [];
    cleanItems.forEach((it) => {
      if (!uniqueColorKeys.includes(it.colorKey)) uniqueColorKeys.push(it.colorKey);
    });
    const leadColorKey =
      uniqueColorKeys.length === 1 ? uniqueColorKeys[0] : uniqueColorKeys.length > 1 ? "multi" : activeColorKey;

    if (hasMissing) {
      return {
        ok: false,
        reason: "Vui lòng chọn đầy đủ Màu áo và Size cho tất cả các dòng.",
        sum,
        totalQty,
        colorKey: leadColorKey,
        size: summarySize,
        items: cleanItems,
        colorQuantities: positiveColorMap
      };
    }

    if (hasNonPositive || cleanItems.length === 0) {
      return {
        ok: false,
        reason: "Số lượng của mỗi dòng phân bổ phải lớn hơn 0.",
        sum,
        totalQty,
        colorKey: leadColorKey,
        size: summarySize,
        items: cleanItems,
        colorQuantities: positiveColorMap
      };
    }

    if (hasDuplicatePair) {
      return {
        ok: false,
        reason: "Phát hiện 2 dòng trùng cả Màu và Size. Vui lòng gộp lại hoặc chọn Size khác.",
        sum,
        totalQty,
        colorKey: leadColorKey,
        size: summarySize,
        items: cleanItems,
        colorQuantities: positiveColorMap
      };
    }

    if (getTotalSystemStock() <= 0) {
      return {
        ok: false,
        stockError: true,
        reason: "Sản phẩm hiện đang hết hàng toàn bộ. Vui lòng quay lại sau hoặc liên hệ Hotline.",
        sum,
        totalQty,
        colorKey: leadColorKey,
        size: summarySize,
        items: cleanItems,
        colorQuantities: positiveColorMap
      };
    }

    // Check physical stock across all demanded (color, size) pairs (including combo5)
    const physicalDemand = {};
    cleanItems.forEach((it) => {
      const targets = it.colorKey === "combo5" ? validKeys : [it.colorKey];
      targets.forEach((tk) => {
        const pk = getVariantPairKey(tk, it.size);
        if (!physicalDemand[pk]) {
          physicalDemand[pk] = { colorKey: tk, size: it.size, qty: 0 };
        }
        physicalDemand[pk].qty += it.qty;
      });
    });

    const overStockEntry = Object.values(physicalDemand).find(
      (d) => d.qty > getRawCellStock(d.colorKey, d.size)
    );
    if (overStockEntry) {
      const avail = getRawCellStock(overStockEntry.colorKey, overStockEntry.size);
      const cName = getColorDisplayName(overStockEntry.colorKey);
      const stockReason =
        avail <= 0
          ? `${cName} — Size ${overStockEntry.size} đã hết hàng, vui lòng chọn màu hoặc size khác.`
          : `${cName} — Size ${overStockEntry.size} chỉ còn ${avail} áo trong kho (bạn đang chọn ${overStockEntry.qty} áo).`;
      return {
        ok: false,
        stockError: true,
        reason: stockReason,
        sum,
        totalQty,
        colorKey: leadColorKey,
        size: summarySize,
        items: cleanItems,
        colorQuantities: positiveColorMap
      };
    }

    if (totalQty === 1) {
      if (variantRows.length !== 1 || sum !== 1) {
        return {
          ok: false,
          reason: "Khi đặt 1 áo, tổng phân bổ phải đúng bằng 1.",
          sum,
          totalQty: 1,
          colorKey: leadColorKey,
          size: summarySize,
          items: cleanItems,
          colorQuantities: positiveColorMap
        };
      }
      return {
        ok: true,
        reason: "",
        sum: 1,
        diff: 0,
        totalQty: 1,
        colorKey: leadColorKey,
        size: summarySize,
        items: cleanItems,
        colorQuantities: positiveColorMap
      };
    }

    if (sum !== totalQty) {
      const diff = totalQty - sum;
      const msg =
        diff > 0
          ? `Đã phân bổ ${sum}/${totalQty} áo — còn thiếu ${diff} áo`
          : `Đã phân bổ ${sum}/${totalQty} áo — đang dư ${Math.abs(diff)} áo (vui lòng giảm bớt)`;
      return {
        ok: false,
        reason: msg,
        sum,
        diff,
        totalQty,
        colorKey: leadColorKey,
        size: summarySize,
        items: cleanItems,
        colorQuantities: positiveColorMap
      };
    }

    return {
      ok: true,
      reason: `Đã phân bổ đủ: ${sum}/${totalQty} áo ✓`,
      sum,
      diff: 0,
      totalQty,
      colorKey: leadColorKey,
      size: summarySize,
      items: cleanItems,
      colorQuantities: positiveColorMap
    };
  }

  function findNextUnusedVariantPair() {
    const validKeys = getValidColorKeys();
    const validSizes = getValidSizes();
    const used = new Set(variantRows.map((r) => getVariantPairKey(r.colorKey, r.size)));

    // 1. Prefer unused in-stock color at defaultSize (e.g. Aqua / L after Navy / L)
    for (let i = 0; i < validKeys.length; i++) {
      if (!used.has(getVariantPairKey(validKeys[i], defaultSize)) && getRemainingStockForRow(validKeys[i], defaultSize, null) > 0) {
        return { colorKey: validKeys[i], size: defaultSize };
      }
    }
    // 2. Otherwise prefer next in-stock size for the first row's color (same color, different size!)
    const baseColor =
      variantRows[0] && validKeys.includes(variantRows[0].colorKey) ? variantRows[0].colorKey : validKeys[0] || "navy";
    for (let j = 0; j < validSizes.length; j++) {
      if (!used.has(getVariantPairKey(baseColor, validSizes[j])) && getRemainingStockForRow(baseColor, validSizes[j], null) > 0) {
        return { colorKey: baseColor, size: validSizes[j] };
      }
    }
    // 3. Fallback scan of all in-stock combinations
    const allColorKeys = [...validKeys, "combo5"];
    for (let i = 0; i < allColorKeys.length; i++) {
      for (let j = 0; j < validSizes.length; j++) {
        if (!used.has(getVariantPairKey(allColorKeys[i], validSizes[j])) && getRemainingStockForRow(allColorKeys[i], validSizes[j], null) > 0) {
          return { colorKey: allColorKeys[i], size: validSizes[j] };
        }
      }
    }
    return null;
  }

  function updateVariantRowField(rowId, field, value) {
    ensureVariantRows();
    const rowIdx = variantRows.findIndex((r) => r.id === rowId);
    if (rowIdx === -1) return;

    const targetRow = variantRows[rowIdx];
    const nextColor = field === "colorKey" ? value : targetRow.colorKey;
    let nextSize = field === "size" ? value : targetRow.size;

    const hasOtherRowWithPair = (ck, sz) =>
      Boolean(
        ck &&
          sz &&
          variantRows.some((r) => r.id !== rowId && getVariantPairKey(r.colorKey, r.size) === getVariantPairKey(ck, sz))
      );

    if (field === "colorKey" && nextColor && nextSize) {
      const pairOutOfStock = getRemainingStockForRow(nextColor, nextSize, rowId) <= 0;
      if ((hasOtherRowWithPair(nextColor, nextSize) || pairOutOfStock) && getColorTotalStock(nextColor) > 0) {
        const freeSize = getValidSizes().find(
          (sz) => !hasOtherRowWithPair(nextColor, sz) && getRemainingStockForRow(nextColor, sz, rowId) > 0
        );
        if (freeSize) {
          nextSize = freeSize;
        }
      }
    }

    const duplicateRow =
      nextColor && nextSize
        ? variantRows.find((r) => r.id !== rowId && getVariantPairKey(r.colorKey, r.size) === getVariantPairKey(nextColor, nextSize))
        : null;

    if (duplicateRow) {
      const rawMerge = (Number(duplicateRow.qty) || 0) + (Number(targetRow.qty) || 0);
      const cellRem = getRemainingStockForRow(nextColor, nextSize, duplicateRow.id);
      const mergedQty = cellRem > 0 ? Math.min(rawMerge, cellRem) : rawMerge;
      duplicateRow.qty = mergedQty;
      variantRows.splice(rowIdx, 1);
      setDuplicateWarning(
        mergedQty < rawMerge
          ? `Đã gộp dòng trùng (${getColorDisplayName(nextColor)} — Size ${nextSize}) tối đa ${mergedQty} áo theo tồn kho hiện còn.`
          : `Đã gộp dòng trùng (${getColorDisplayName(nextColor)} — Size ${nextSize}) thành ${mergedQty} áo để tránh tách dòng.`
      );
      if (nextColor !== "combo5" && getValidColorKeys().includes(nextColor)) {
        activeColorKey = nextColor;
        updateHeroShowcase();
      }
      syncOrderStateAndUI();
      return;
    }

    targetRow.colorKey = nextColor;
    targetRow.size = nextSize;
    setDuplicateWarning("");

    if (field === "size" && rowIdx === 0 && nextSize) {
      defaultSize = nextSize;
    }
    if (field === "colorKey" && value !== "combo5" && getValidColorKeys().includes(value)) {
      activeColorKey = value;
      updateHeroShowcase();
    }

    syncOrderStateAndUI();
  }

  function stepVariantQuantity(rowId, delta) {
    const { totalQty, isIntQty } = getRawOrderInputs();
    const effectiveTotal = isIntQty ? totalQty : lastTotalQty;
    const currentSum = getAllocatedSum();
    const row = variantRows.find((r) => r.id === rowId);
    if (!row) return;

    if (delta > 0) {
      const rem = (row.colorKey && row.size) ? getRemainingStockForRow(row.colorKey, row.size, row.id) : 0;
      if (currentSum < effectiveTotal && row.qty < rem) {
        row.qty = (Number(row.qty) || 0) + 1;
      }
    } else if (delta < 0) {
      if (row.qty > 1) {
        row.qty = row.qty - 1;
      }
    }

    setDuplicateWarning("");
    syncOrderStateAndUI();
  }

  function removeVariantRow(rowId) {
    ensureVariantRows();
    if (variantRows.length <= 1) return;
    variantRows = variantRows.filter((r) => r.id !== rowId);
    setDuplicateWarning("");
    syncOrderStateAndUI();
  }

  function addVariantRow() {
    const { totalQty, isIntQty } = getRawOrderInputs();
    const effectiveTotal = isIntQty ? totalQty : lastTotalQty;
    if (effectiveTotal < 2) return;

    ensureVariantRows();
    const currentSum = getAllocatedSum();
    if (currentSum >= effectiveTotal) return;

    const nextPair = findNextUnusedVariantPair();
    if (!nextPair) {
      setDuplicateWarning("Đã dùng hết tất cả tổ hợp Màu + Size khả dụng.");
      renderOrderColorControls();
      return;
    }

    const newRow = createVariantRow(nextPair.colorKey, nextPair.size, 1);
    variantRows.push(newRow);
    setDuplicateWarning("");

    if (nextPair.colorKey !== "combo5" && getValidColorKeys().includes(nextPair.colorKey)) {
      activeColorKey = nextPair.colorKey;
      updateHeroShowcase();
    }

    syncOrderStateAndUI();
  }

  function renderOrderColorControls() {
    const colorWrap = document.getElementById("form-color-options");
    const colorLabel = document.getElementById("form-color-label");
    const modeHint = document.getElementById("color-mode-hint");
    const actionsRow = document.getElementById("variant-actions-row");
    const addBtn = document.getElementById("btn-add-variant");
    const dupWarnEl = document.getElementById("variant-duplicate-warn");
    const statusEl = document.getElementById("color-allocation-status");
    if (!colorWrap) return;

    ensureVariantRows();
    const { totalQty, isIntQty } = getRawOrderInputs();
    const isMultiMode = totalQty >= 2;
    const allColorOptions = getAllColorOptions();
    const validSizes = getValidSizes();
    const allocatedSum = getAllocatedSum();
    const isFull = allocatedSum >= totalQty;
    const hasUnusedPair = !!findNextUnusedVariantPair();

    colorWrap.classList.toggle("is-multi-mode", isMultiMode);

    if (colorLabel) {
      colorLabel.textContent = isMultiMode ? "2. Phân bổ Màu + Size + Số lượng" : "2. Chọn Màu & Size áo";
    }
    if (modeHint) {
      modeHint.textContent = isMultiMode
        ? `Đã phân bổ ${allocatedSum}/${totalQty} áo`
        : "Số lượng: 1";
    }

    const renderSwatchDot = (ck) => {
      if (ck === "combo5") return '<span class="swatch swatch-combo" aria-hidden="true"></span>';
      const cObj = getColorObj(ck);
      const bg = cObj ? cObj.hex : "#cbd5e1";
      return `<span class="swatch" style="background:${escapeHtml(bg)}" aria-hidden="true"></span>`;
    };

    const rowsHtml = variantRows
      .map((row, idx) => {
        const canRemove = isMultiMode && variantRows.length > 1;
        const minusDisabled = row.qty <= 1;
        const rowRem = (row.colorKey && row.size) ? getRemainingStockForRow(row.colorKey, row.size, row.id) : 0;
        const rowOutOrShort = Boolean(row.colorKey && row.size && (rowRem <= 0 || row.qty > rowRem));
        const plusDisabled = isFull || !row.colorKey || !row.size || row.qty >= rowRem;

        const colorOptionsHtml = allColorOptions
          .map((opt) => {
            const optTotal = getColorTotalStock(opt.key);
            const optOut = optTotal <= 0;
            const baseLabel = opt.isCombo ? `${opt.name} (1 bộ = 5 áo)` : opt.name;
            const label = optOut ? `${baseLabel} — Hết hàng` : baseLabel;
            return `<option value="${escapeHtml(opt.key)}" ${row.colorKey === opt.key ? "selected" : ""} ${optOut ? "disabled" : ""}>${escapeHtml(
              label
            )}</option>`;
          })
          .join("");

        const sizeOptionsHtml = validSizes
          .map((sz) => {
            const szStock = row.colorKey ? getVariantStock(row.colorKey, sz) : 1;
            const szOut = Boolean(row.colorKey && szStock <= 0);
            const szLabel = szOut
              ? `Size ${sz} — Hết hàng`
              : row.colorKey && szStock <= 10
              ? `Size ${sz} (Còn ${szStock})`
              : `Size ${sz}`;
            return `<option value="${escapeHtml(sz)}" ${row.size === sz ? "selected" : ""} ${szOut ? "disabled" : ""}>${escapeHtml(
              szLabel
            )}</option>`;
          })
          .join("");

        const rowNoteHtml =
          row.colorKey && row.size && rowRem <= 0
            ? `<div class="variant-row-stock-note">${escapeHtml(getColorDisplayName(row.colorKey))} — Size ${escapeHtml(row.size)} hiện đã hết hàng</div>`
            : row.colorKey && row.size && row.qty > rowRem
            ? `<div class="variant-row-stock-note">${escapeHtml(getColorDisplayName(row.colorKey))} — Size ${escapeHtml(row.size)} chỉ còn ${rowRem} áo</div>`
            : "";

        return `
          <div class="variant-row-card${isMultiMode ? " is-multi-row" : " is-single-row"}${rowOutOrShort ? " is-row-out-of-stock" : ""}" data-row-id="${escapeHtml(
            row.id
          )}" data-row-index="${idx}">
            <div class="variant-select-wrap variant-color-col">
              ${renderSwatchDot(row.colorKey)}
              <select
                class="variant-select variant-color-select"
                id="variant-color-${escapeHtml(row.id)}"
                data-row-id="${escapeHtml(row.id)}"
                data-field="colorKey"
                aria-label="Chọn màu áo dòng ${idx + 1}"
              >
                <option value="" ${!row.colorKey ? "selected" : ""}>-- Chọn màu --</option>
                ${colorOptionsHtml}
              </select>
            </div>
            <div class="variant-select-wrap variant-size-col">
              <select
                class="variant-select variant-size-select"
                id="variant-size-${escapeHtml(row.id)}"
                data-row-id="${escapeHtml(row.id)}"
                data-field="size"
                aria-label="Chọn size áo dòng ${idx + 1}"
              >
                <option value="" ${!row.size ? "selected" : ""}>-- Chọn size --</option>
                ${sizeOptionsHtml}
              </select>
            </div>
            ${
              isMultiMode
                ? `
              <div class="variant-qty-controls">
                <div class="qty-stepper" data-row-id="${escapeHtml(row.id)}">
                  <button
                    type="button"
                    class="qty-step-btn"
                    data-row-id="${escapeHtml(row.id)}"
                    data-step="-1"
                    aria-label="Giảm số lượng dòng ${idx + 1}"
                    ${minusDisabled ? "disabled" : ""}
                  >−</button>
                  <span class="qty-step-val" data-row-id="${escapeHtml(row.id)}">${row.qty}</span>
                  <button
                    type="button"
                    class="qty-step-btn"
                    data-row-id="${escapeHtml(row.id)}"
                    data-step="1"
                    aria-label="Tăng số lượng dòng ${idx + 1}"
                    ${plusDisabled ? "disabled" : ""}
                  >+</button>
                </div>
                ${
                  canRemove
                    ? `<button type="button" class="variant-remove-btn" data-remove-row="${escapeHtml(
                        row.id
                      )}" aria-label="Xóa dòng ${idx + 1}" title="Xóa dòng">🗑️</button>`
                    : ""
                }
              </div>
            `
                : `<div class="variant-single-qty-badge" aria-label="Số lượng cố định 1">SL: <strong>1</strong></div>`
            }
            ${rowNoteHtml}
          </div>
        `;
      })
      .join("");

    colorWrap.innerHTML = rowsHtml;

    colorWrap.querySelectorAll(".variant-select").forEach((sel) => {
      sel.addEventListener("change", () => {
        const rowId = sel.dataset.rowId;
        const field = sel.dataset.field;
        if (rowId && field) {
          updateVariantRowField(rowId, field, sel.value);
        }
      });
    });

    colorWrap.querySelectorAll(".qty-step-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const rowId = btn.dataset.rowId;
        const delta = Number(btn.dataset.step);
        if (rowId && (delta === 1 || delta === -1)) {
          stepVariantQuantity(rowId, delta);
        }
      });
    });

    colorWrap.querySelectorAll(".variant-remove-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const rowId = btn.dataset.removeRow;
        if (rowId) removeVariantRow(rowId);
      });
    });

    if (actionsRow && addBtn) {
      actionsRow.hidden = !isMultiMode;
      addBtn.disabled = !isMultiMode || isFull || !hasUnusedPair;
    }

    if (dupWarnEl) {
      dupWarnEl.textContent = duplicateWarnMsg;
      dupWarnEl.hidden = !duplicateWarnMsg;
    }

    const check = validateOrderState();
    if (statusEl) {
      if (!isMultiMode && check.ok) {
        if (variantRows[0] && variantRows[0].colorKey === "combo5") {
          const comboLabel = (content.pricing && content.pricing.comboLabel) || "Combo 5 Màu";
          statusEl.hidden = false;
          statusEl.className = "multi-color-status is-ok";
          statusEl.textContent = `Đã chọn ${comboLabel} — Size ${variantRows[0].size} (1 bộ = 5 áo) ✓`;
        } else {
          statusEl.hidden = true;
          statusEl.textContent = "";
        }
      } else {
        statusEl.hidden = false;
        if (!isIntQty || check.stockError || allocatedSum > totalQty || check.items.length !== variantRows.length) {
          statusEl.className = "multi-color-status is-error";
        } else if (check.ok) {
          statusEl.className = "multi-color-status is-ok";
        } else {
          statusEl.className = "multi-color-status is-warn";
        }
        statusEl.textContent = check.reason;
      }
    }
  }

  function renderOrderPreviewShirts(colorKeys) {
    const previewThumb = document.getElementById("order-preview-thumb");
    if (!previewThumb) return;
    const previewCard = previewThumb.closest(".selected-preview-card");
    const uniqueKeys = [];
    (colorKeys || []).forEach((k) => {
      if (getColorObj(k) && !uniqueKeys.includes(k)) {
        uniqueKeys.push(k);
      }
    });
    if (uniqueKeys.length === 0) {
      const fallback = getColorObj(activeColorKey) ? activeColorKey : getValidColorKeys()[0];
      if (fallback) uniqueKeys.push(fallback);
    }

    const isStacked = uniqueKeys.length > 1;
    const isWideStack = uniqueKeys.length >= 4;
    previewThumb.classList.toggle("is-stacked", isStacked);
    if (previewCard) {
      previewCard.classList.toggle("is-stacked", isStacked);
      previewCard.classList.toggle("is-stack-wide", isWideStack);
    }

    const count = uniqueKeys.length;
    previewThumb.innerHTML = uniqueKeys
      .map((key, idx) => {
        const c = getColorObj(key);
        if (!c) return "";
        const imgSrc = resolveAssetSrc(c.orderImg || c.frontImg || c.backImg);
        if (!imgSrc) return "";
        // First selected color stays on top; each subsequent layer shifts -40px left underneath
        const z = count - idx;
        const idAttr = idx === 0 ? ' id="order-preview-img"' : "";
        return `<img${idAttr} class="preview-shirt-layer${idx === 0 ? " is-lead" : ""}" src="${escapeHtml(
          imgSrc
        )}" alt="${escapeHtml(c.name)}" data-layer-idx="${idx}" data-color="${escapeHtml(
          c.key
        )}" style="z-index:${z}" draggable="false" />`;
      })
      .join("");
  }

  function syncOrderStateAndUI() {
    reconcileStateWithTotalQty();
    renderOrderColorControls();

    const { totalQty, isIntQty } = getRawOrderInputs();
    const effectiveQty = isIntQty ? totalQty : lastTotalQty;
    const validation = validateOrderState();
    const colorGrid = document.getElementById("form-color-options");
    if (colorGrid && validation.ok) {
      colorGrid.classList.remove("is-invalid");
    }

    const previewName = document.getElementById("order-preview-name");
    const previewMeta = document.getElementById("order-preview-meta");
    const totalEl = document.getElementById("order-total-price");
    const discountNote = document.getElementById("order-discount-note");
    const mobileBarColor = document.getElementById("mobile-bar-color");
    const mobileBarPrice = document.getElementById("mobile-bar-price");
    const submitBtn = document.getElementById("order-submit-btn");
    const hiddenSizeEl = document.getElementById("order-size");

    if (hiddenSizeEl) {
      hiddenSizeEl.value = (variantRows[0] && variantRows[0].size) || defaultSize;
    }

    const pricing = content.pricing || {};
    const unitPrice = Number(pricing.unitPrice) || 499000;

    if (discountNote) {
      discountNote.textContent = "";
      discountNote.hidden = true;
    }

    // Collect visual shirt color layers from variantRows (-40px stack for multiple colors)
    const previewColors = [];
    let hasCombo = false;
    let total = 0;
    let totalPhysicalShirts = 0;
    variantRows.forEach((row) => {
      if (row.colorKey === "combo5") {
        hasCombo = true;
        total += 5 * unitPrice * Math.max(0, Number(row.qty) || 0);
        totalPhysicalShirts += 5 * Math.max(0, Number(row.qty) || 0);
      } else if (getColorObj(row.colorKey)) {
        if (!previewColors.includes(row.colorKey)) previewColors.push(row.colorKey);
        total += unitPrice * Math.max(0, Number(row.qty) || 0);
        totalPhysicalShirts += Math.max(0, Number(row.qty) || 0);
      }
    });
    if (hasCombo) {
      getValidColorKeys().forEach((k) => {
        if (!previewColors.includes(k)) previewColors.push(k);
      });
    }
    if (previewColors.length === 0) {
      previewColors.push(activeColorKey);
    }
    renderOrderPreviewShirts(previewColors);

    const activeParts = validation.items.map((it) => `${it.colorName} - Size ${it.size}: ${it.qty}`);
    const displayTitle =
      validation.items.length === 1 && effectiveQty === 1
        ? `Phiten Active Tee — ${validation.items[0].colorName} (Size ${validation.items[0].size})`
        : activeParts.length > 0
        ? `Phiten Active Tee — ${activeParts.join(" • ")}`
        : `Phiten Active Tee — Chưa phân bổ đủ (${effectiveQty} áo)`;

    const metaText = hasCombo
      ? `Phân bổ: ${validation.sum}/${effectiveQty} đơn vị (${totalPhysicalShirts} áo thực tế)`
      : effectiveQty === 1 && validation.items[0]
      ? `Size: ${validation.items[0].size} • Số lượng: 1 áo`
      : `Size: ${validation.size} • Tổng phân bổ: ${validation.sum}/${effectiveQty} áo`;

    const totalVal = total || unitPrice * effectiveQty;
    if (previewName) previewName.textContent = displayTitle;
    if (previewMeta) previewMeta.textContent = metaText;
    if (totalEl) totalEl.textContent = formatVND(totalVal);
    if (mobileBarColor) {
      mobileBarColor.textContent =
        validation.items.length === 1
          ? `${validation.items[0].colorName} (${validation.items[0].size})`
          : `${validation.items.length} biến thể (${validation.sum}/${effectiveQty})`;
    }
    if (mobileBarPrice) mobileBarPrice.textContent = "Đặt hàng ngay " + formatVND(unitPrice);

    // Lock submit button whenever validation fails
    if (submitBtn) {
      submitBtn.disabled = !validation.ok;
    }

    // Sync +/- total quantity buttons bounds
    const totalMinusBtn = document.getElementById("total-qty-minus");
    const totalPlusBtn = document.getElementById("total-qty-plus");
    if (totalMinusBtn) totalMinusBtn.disabled = effectiveQty <= 1;
    if (totalPlusBtn) totalPlusBtn.disabled = effectiveQty >= 500;
  }

  // Front / Back view toggle
  document.querySelectorAll(".view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSide = btn.dataset.side === "back" ? "back" : "front";
      updateHeroShowcase();
    });
  });

  // Order inputs & Add Variant button
  const addVariantBtn = document.getElementById("btn-add-variant");
  if (addVariantBtn) {
    addVariantBtn.addEventListener("click", addVariantRow);
  }
  const orderQtyEl = document.getElementById("order-qty");
  const totalQtyMinusBtn = document.getElementById("total-qty-minus");
  const totalQtyPlusBtn = document.getElementById("total-qty-plus");
  if (totalQtyMinusBtn && orderQtyEl) {
    totalQtyMinusBtn.addEventListener("click", () => {
      const { totalQty, isIntQty } = getRawOrderInputs();
      const cur = isIntQty ? totalQty : lastTotalQty || 1;
      const next = Math.max(1, cur - 1);
      orderQtyEl.value = String(next);
      syncOrderStateAndUI();
    });
  }
  if (totalQtyPlusBtn && orderQtyEl) {
    totalQtyPlusBtn.addEventListener("click", () => {
      const { totalQty, isIntQty } = getRawOrderInputs();
      const cur = isIntQty ? totalQty : lastTotalQty || 1;
      const next = Math.min(500, cur + 1);
      orderQtyEl.value = String(next);
      syncOrderStateAndUI();
    });
  }
  if (orderQtyEl) {
    orderQtyEl.addEventListener("input", () => {
      if (orderQtyEl.value !== "") {
        let v = parseInt(orderQtyEl.value, 10);
        if (!isNaN(v) && v > 500) orderQtyEl.value = "500";
      }
      syncOrderStateAndUI();
    });
    orderQtyEl.addEventListener("change", () => {
      let v = parseInt(orderQtyEl.value, 10);
      if (isNaN(v) || v < 1) v = 1;
      if (v > 500) v = 500;
      orderQtyEl.value = String(v);
      syncOrderStateAndUI();
    });
  }

  // Quick size finder (Gender + Height + Weight)
  const calcGender = document.getElementById("calc-gender");
  const calcHeight = document.getElementById("calc-height");
  const calcWeight = document.getElementById("calc-weight");
  const suggestedSizeEl = document.getElementById("suggested-size");
  const applySizeBtn = document.getElementById("apply-suggested-size");

  const SIZE_SCALE = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

  function getSizeIdxByWeight(gender, w) {
    if (gender === "men") {
      if (w <= 45) return 0;
      if (w <= 55) return 1;
      if (w <= 65) return 2;
      if (w <= 70) return 3;
      if (w <= 75) return 4;
      if (w <= 80) return 5;
      return 6;
    }
    if (w <= 50) return 0;
    if (w <= 55) return 1;
    if (w <= 60) return 2;
    if (w <= 65) return 3;
    if (w <= 70) return 4;
    if (w <= 75) return 5;
    return 6;
  }

  function getSizeIdxByHeight(gender, h) {
    if (gender === "men") {
      if (h <= 157) return 0;
      if (h <= 164) return 1;
      if (h <= 171) return 2;
      if (h <= 176) return 3;
      if (h <= 181) return 4;
      if (h <= 186) return 5;
      return 6;
    }
    if (h <= 153) return 0;
    if (h <= 159) return 1;
    if (h <= 164) return 2;
    if (h <= 169) return 3;
    if (h <= 174) return 4;
    if (h <= 179) return 5;
    return 6;
  }

  function updateSuggestedSize() {
    if (!CalcReady()) return;
    const gender = calcGender ? calcGender.value : "men";
    const w = parseFloat(calcWeight ? calcWeight.value : "") || 65;
    const h = parseFloat(calcHeight ? calcHeight.value : "") || 170;
    const idx = Math.max(getSizeIdxByWeight(gender, w), getSizeIdxByHeight(gender, h));
    suggestedSizeEl.textContent = SIZE_SCALE[idx] || "L";
  }

  function CalcReady() {
    return !!(suggestedSizeEl && (calcWeight || calcHeight));
  }

  if (calcGender) calcGender.addEventListener("change", updateSuggestedSize);
  if (calcHeight) calcHeight.addEventListener("input", updateSuggestedSize);
  if (calcWeight) calcWeight.addEventListener("input", updateSuggestedSize);
  if (applySizeBtn) {
    applySizeBtn.addEventListener("click", () => {
      if (suggestedSizeEl) {
        const pickedSize = suggestedSizeEl.textContent.trim();
        defaultSize = pickedSize;
        const hiddenSizeEl = document.getElementById("order-size");
        if (hiddenSizeEl) hiddenSizeEl.value = pickedSize;
        ensureVariantRows();
        if (variantRows.length === 1 && variantRows[0]) {
          variantRows[0].size = pickedSize;
        }
        syncOrderStateAndUI();
        const target = document.getElementById("order-section");
        if (target) smoothScrollToElement(target);
      }
    });
  }

  // Lightbox
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCap = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");
  const lightboxPickBtn = document.getElementById("lightbox-pick-btn");

  function openLightbox(src, caption, colorKey) {
    if (!lightbox) return;
    lightboxImg.src = src;
    lightboxImg.alt = caption || "";
    lightboxCap.textContent = caption || "";
    lightboxColorKey = colorKey || null;
    if (lightboxPickBtn) {
      lightboxPickBtn.hidden = !lightboxColorKey;
      if (lightboxColorKey) {
        const isColorOut = getColorTotalStock(lightboxColorKey) <= 0;
        lightboxPickBtn.disabled = isColorOut;
        lightboxPickBtn.textContent = isColorOut
          ? "Màu này đã hết hàng"
          : "Chọn màu này để Đặt hàng ngay";
      }
    }
    lightbox.hidden = false;
  }

  if (lightboxClose) {
    lightboxClose.addEventListener("click", () => {
      lightbox.hidden = true;
    });
  }
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) lightbox.hidden = true;
    });
  }
  if (lightboxPickBtn) {
    lightboxPickBtn.addEventListener("click", () => {
      if (lightboxColorKey) {
        syncSingleColorSelection(lightboxColorKey, true);
      }
      lightbox.hidden = true;
      const target = document.getElementById("order-section");
      if (target) smoothScrollToElement(target);
    });
  }

  // Policy & Legal Reader Modal (aligned with phiten.vn & BCT requirements)
  const policyModal = document.getElementById("policy-modal");
  const policyModalTitle = document.getElementById("policy-modal-title");
  const policyModalKicker = document.getElementById("policy-modal-kicker");
  const policyModalBody = document.getElementById("policy-modal-body");
  const policyModalClose = document.getElementById("policy-modal-close");
  const policyModalDone = document.getElementById("policy-modal-done");
  const policyTabBtns = Array.from(document.querySelectorAll("[data-policy-tab]"));
  const POLICY_HASH_MAP = {
    "#chinh-sach-bao-mat": "privacy",
    "#chinh-sach-thanh-toan": "payment",
    "#chinh-sach-giao-hang": "shipping",
    "#chinh-sach-doi-tra": "returns",
    "#dieu-khoan-giao-dich": "terms"
  };

  function getPolicyDocs() {
    const lg = content.legal || {};
    const ct = content.contact || {};
    const company = escapeHtml(lg.companyName || "CÔNG TY TNHH JAPAN HEALTH BEAUTY");
    const license = escapeHtml(lg.businessLicense || "MST: 4201615064 — Ngày cấp: 24/09/2014 — Sở Kế Hoạch & Đầu Tư TP.HCM");
    const office = escapeHtml(lg.officeAddress || "Văn phòng: 53/10 Trần Khánh Dư, Phường Tân Định, TP.HCM");
    const showroom = escapeHtml(lg.showroomAddress || "Showroom: TTTM Takashimaya, tầng 3 - số 92-94 Nam Kỳ Khởi Nghĩa, Phường Sài Gòn, TP.HCM");
    const hotline = escapeHtml(ct.hotlineNumber || "0353 300 088");
    const showroomHotline = escapeHtml(lg.showroomHotline || "08658 99088");
    const email = escapeHtml(lg.email || "contact@japanhealthbeauty.vn");
    const rawHost = String(window.location.hostname || "").replace(/^www\./i, "");
    const siteHost = escapeHtml(rawHost && !/^(localhost|127\.0\.0\.1)$/i.test(rawHost) ? rawHost : "phiten.vn");

    return {
      privacy: {
        title: "Chính Sách Bảo Mật Thông Tin Cá Nhân",
        html: `
          <div class="policy-doc-block">
            <h4>1. Mục đích và phạm vi thu thập thông tin</h4>
            <p>Khi quý khách đặt hàng trên website <strong>${siteHost}</strong>, chúng tôi chỉ thu thập các thông tin cần thiết để xác nhận và giao đơn hàng gồm: <strong>Họ và tên, Số điện thoại / Zalo, Email, Địa chỉ nhận hàng, Ghi chú đơn hàng</strong> cùng thông tin sản phẩm (màu áo, size, số lượng, phương thức thanh toán).</p>
          </div>
          <div class="policy-doc-block">
            <h4>2. Phạm vi sử dụng thông tin</h4>
            <ul>
              <li>Liên hệ xác nhận đơn hàng, tư vấn chọn size Phiten Active Tee và thông báo lịch giao nhận qua SĐT/Zalo <strong>${hotline}</strong>.</li>
              <li>Thực hiện giao hàng, đổi size, hỗ trợ sau bán hàng và xử lý khiếu nại (nếu phát sinh).</li>
              <li>Lưu giữ hồ sơ giao dịch phục vụ công tác kế toán, đối soát thanh toán và nghĩa vụ pháp lý liên quan.</li>
            </ul>
          </div>
          <div class="policy-doc-block">
            <h4>3. Thời gian lưu trữ thông tin</h4>
            <p>Dữ liệu cá nhân của khách hàng được lưu giữ bảo mật trong hệ thống tối thiểu <strong>01 năm</strong> kể từ lần giao dịch gần nhất (hoặc theo thời hạn pháp luật quy định), hoặc sẽ được hủy/xóa ngay khi khách hàng gửi yêu cầu qua email <strong>${email}</strong>.</p>
          </div>
          <div class="policy-doc-block">
            <h4>4. Những người hoặc tổ chức có thể tiếp cận thông tin</h4>
            <ul>
              <li>Nhân sự phụ trách xử lý đơn hàng, kế toán và CSKH của <strong>${company}</strong>.</li>
              <li>Đơn vị vận chuyển thực hiện giao hàng (Grab, Giao Hàng Nhanh, Bồ Câu Express, Viettel Post) trong phạm vi thông tin cần để giao nhận.</li>
              <li>Cơ quan quản lý nhà nước có thẩm quyền khi có yêu cầu hợp pháp bằng văn bản.</li>
            </ul>
            <p><strong>${company}</strong> cam kết không chia sẻ, mua bán hoặc cho thuê thông tin cá nhân của khách hàng cho bên thứ ba vì mục đích thương mại trái phép.</p>
          </div>
          <div class="policy-doc-block">
            <h4>5. Đơn vị thu thập, quản lý &amp; phương thức chỉnh sửa/xóa dữ liệu</h4>
            <p><strong>${company}</strong> (${license})</p>
            <p>${office} • ${showroom}</p>
            <p>Khách hàng có quyền yêu cầu kiểm tra, cập nhật, chỉnh sửa hoặc xóa bỏ thông tin cá nhân bất cứ lúc nào qua Hotline <strong>${hotline}</strong> (hoặc Showroom <strong>${showroomHotline}</strong>) và Email <strong>${email}</strong>.</p>
          </div>
        `
      },
      payment: {
        title: "Chính Sách Thanh Toán",
        html: `
          <div class="policy-doc-block">
            <h4>1. Các hình thức thanh toán áp dụng trực tuyến</h4>
            <ul>
              <li><strong>Thanh toán khi nhận hàng (COD):</strong> Khách hàng kiểm tra đúng mẫu, màu áo, size và số lượng rồi thanh toán trực tiếp cho nhân viên giao hàng.</li>
              <li><strong>Chuyển khoản ngân hàng / Quét mã QR:</strong> Chuyển khoản trực tiếp vào tài khoản chính thức của doanh nghiệp:
                <br />— Chủ tài khoản: <strong>${company}</strong>
                <br />— Số tài khoản: <strong>11 36 39 60 6789</strong> tại <strong>Vietinbank — Chi nhánh 11 — TP.HCM</strong>
                <br />— Đơn hàng chuyển khoản được xác nhận sau khi bộ phận kế toán đối soát giao dịch thành công.
              </li>
            </ul>
          </div>
          <div class="policy-doc-block">
            <h4>2. Quy định về giá bán &amp; xuất hóa đơn GTGT (VAT)</h4>
            <p>Giá sản phẩm niêm yết trên website là giá đã bao gồm thuế GTGT (VAT), chưa bao gồm phí vận chuyển riêng (nếu có). Quý khách có nhu cầu xuất hóa đơn VAT vui lòng điền <em>Tên công ty, Mã số thuế, Email nhận hóa đơn</em> vào ô Ghi chú khi đặt hàng và xác nhận với nhân viên qua điện thoại/Zalo.</p>
          </div>
          <div class="policy-doc-block">
            <h4>3. Bảo mật thông tin thanh toán</h4>
            <p>Website không trực tiếp thu thập hay lưu trữ số thẻ thanh toán, mã CVV hoặc mật khẩu ngân hàng của khách hàng. Mọi hỗ trợ đối soát thanh toán xin liên hệ <strong>${hotline}</strong> hoặc <strong>${office}</strong>.</p>
          </div>
        `
      },
      shipping: {
        title: "Chính Sách Giao Hàng & Kiểm Hàng",
        html: `
          <div class="policy-doc-block">
            <h4>1. Đơn vị vận chuyển &amp; Thời gian giao hàng dự kiến</h4>
            <p>Đơn hàng được vận chuyển qua <strong>Grab</strong> (nội thành TP.HCM) và <strong>Giao Hàng Nhanh, Bồ Câu Express, Viettel Post</strong> (toàn quốc). Thời gian giao dự kiến tính từ lúc nhân viên Phiten Vietnam xác nhận đơn thành công:</p>
            <ul>
              <li>Nội thành TP.HCM: <strong>Trong ngày hoặc 1–2 ngày</strong></li>
              <li>Khu vực Miền Nam: <strong>2 ngày</strong></li>
              <li>Khu vực Miền Trung: <strong>2–3 ngày</strong></li>
              <li>Khu vực Miền Bắc: <strong>3–4 ngày</strong></li>
            </ul>
            <p><em>Lưu ý: Thời gian thực tế có thể thay đổi theo điều kiện thời tiết/vận chuyển. Trường hợp chưa liên lạc được với người nhận, đơn vị giao nhận hỗ trợ phát lại tối đa 3 lần trong vòng 3 ngày trước khi hoàn kho để tư vấn viên liên hệ hẹn giao lại.</em></p>
          </div>
          <div class="policy-doc-block">
            <h4>2. Phí vận chuyển</h4>
            <ul>
              <li><strong>Miễn phí giao hàng toàn quốc</strong> cho đơn hàng có tổng giá trị từ <strong>1.000.000đ</strong> trở lên và thanh toán chuyển khoản trước.</li>
              <li>Với các đơn hàng còn lại: phí giao hàng tính theo biểu phí của đơn vị vận chuyển theo khu vực nhận hàng và sẽ được tư vấn viên <strong>thông báo rõ cho quý khách qua SĐT/Zalo ${hotline}</strong> trước khi gửi hàng.</li>
            </ul>
          </div>
          <div class="policy-doc-block">
            <h4>3. Chính sách kiểm hàng</h4>
            <p>Khách hàng được quyền <strong>kiểm tra ngoại quan gói hàng, mẫu áo, màu sắc, size và đủ số lượng trước khi thanh toán</strong> (chưa sử dụng hoặc cắt tem mác trước khi thanh toán).</p>
            <p>Nếu phát hiện giao sai màu/size, rách lỗi hoặc thiếu hàng: vui lòng <strong>chụp ảnh / quay video quá trình mở gói hàng</strong> và gọi ngay Hotline <strong>${hotline}</strong> để được hỗ trợ đổi/bổ sung kịp thời.</p>
          </div>
        `
      },
      returns: {
        title: "Chính Sách Đổi Trả & Hoàn Tiền",
        html: `
          <div class="policy-doc-block">
            <h4>1. Quy định đổi size &amp; đổi hàng</h4>
            <ul>
              <li><strong>Đổi size miễn phí trong vòng 7 ngày</strong> kể từ ngày nhận hàng đối với sản phẩm <strong>Phiten Active Tee Spring 2027</strong>, với điều kiện áo còn nguyên vẹn như ban đầu, chưa qua sử dụng, chưa giặt tẩy, còn nguyên tem mác và kèm hóa đơn/mã đơn đặt hàng.</li>
              <li>Với đơn hàng mua theo <strong>Combo</strong>, các sản phẩm đổi/trả cần giữ nguyên vẹn theo quy cách combo.</li>
              <li><em>(Ghi chú đồng bộ hệ thống Phiten Việt Nam: chính sách đổi tiêu chuẩn là trong 2 ngày kể từ ngày nhận hàng, riêng sản phẩm Phiten Active Tee hỗ trợ đổi size trong 7 ngày; hồ sơ sản phẩm lỗi/hư hỏng tiếp nhận trong 7 ngày).</em></li>
            </ul>
          </div>
          <div class="policy-doc-block">
            <h4>2. Trường hợp sản phẩm lỗi sản xuất hoặc hư hỏng do vận chuyển</h4>
            <p>Quý khách vui lòng chụp ảnh/quay video tình trạng lỗi kèm mã đơn hàng gửi về email <strong>${email}</strong> hoặc Hotline <strong>${hotline}</strong> trong vòng <strong>7 ngày</strong> kể từ ngày nhận hàng.</p>
            <p>Sau khi kiểm tra xác thực, <strong>${company}</strong> hỗ trợ <strong>đổi mới 1-1 (chúng tôi chịu chi phí vận chuyển)</strong> hoặc <strong>hoàn tiền</strong> về tài khoản ngân hàng quý khách đã dùng thanh toán.</p>
          </div>
          <div class="policy-doc-block">
            <h4>3. Trường hợp không áp dụng &amp; Địa chỉ tiếp nhận</h4>
            <p>Không áp dụng đổi trả nếu sản phẩm đã qua sử dụng, hư hỏng do lỗi bảo quản/tác động từ người dùng hoặc quá thời hạn quy định.</p>
            <p>Địa chỉ tiếp nhận đổi trả: <strong>${office}</strong> — Hotline: <strong>${hotline}</strong>.</p>
          </div>
        `
      },
      terms: {
        title: "Điều Khoản & Điều Kiện Giao Dịch Chung",
        html: `
          <div class="policy-doc-block">
            <h4>1. Thông tin thương nhân vận hành website</h4>
            <p>Website thương mại điện tử bán hàng <strong>${siteHost}</strong> thuộc sở hữu và vận hành bởi <strong>${company}</strong> (${license}).</p>
          </div>
          <div class="policy-doc-block">
            <h4>2. Điều kiện thực hiện giao dịch</h4>
            <p>Khách hàng đặt mua phải từ đủ <strong>18 tuổi</strong> trở lên hoặc giao dịch dưới sự giám sát của cha mẹ/người giám hộ hợp pháp theo pháp luật Việt Nam.</p>
          </div>
          <div class="policy-doc-block">
            <h4>3. Quy trình đặt hàng &amp; giao kết trực tuyến</h4>
            <ul>
              <li>Bước 1: Khách hàng chọn màu áo, size áo và số lượng tại khu vực sản phẩm / form đặt hàng.</li>
              <li>Bước 2: Điền đầy đủ thông tin nhận hàng (<em>Họ tên, Số điện thoại, Email, Địa chỉ</em>), chọn phương thức thanh toán (<em>COD</em> hoặc <em>Chuyển khoản QR</em>) và rà soát tạm tính đơn hàng.</li>
              <li>Bước 3: Bấm <strong>Xác Nhận Đặt Hàng Ngay</strong> để ghi nhận đơn và nhận mã đơn hàng.</li>
              <li>Bước 4: Đội ngũ Phiten Vietnam liên hệ qua SĐT/Zalo <strong>${hotline}</strong> xác nhận màu sắc, size, phí vận chuyển (nếu có) và lịch giao hàng trước khi xuất kho.</li>
            </ul>
          </div>
          <div class="policy-doc-block">
            <h4>4. Hủy đơn hàng &amp; Giá trị đơn lớn</h4>
            <p>Đối với đơn hàng giá trị cao từ <strong>30.000.000đ</strong> trở lên, áp dụng thanh toán trước theo quy định của hệ thống Phiten Việt Nam. Quý khách có nhu cầu điều chỉnh hoặc hủy đơn hàng vui lòng liên hệ sớm qua Hotline <strong>${hotline}</strong> hoặc email <strong>${email}</strong> trước khi hàng bàn giao cho đơn vị vận chuyển.</p>
          </div>
          <div class="policy-doc-block">
            <h4>5. Giải quyết tranh chấp</h4>
            <p>Mọi vướng mắc hoặc khiếu nại được ưu tiên giải quyết bằng thương lượng, hòa giải trên tinh thần bảo vệ quyền lợi người tiêu dùng theo pháp luật Việt Nam.</p>
          </div>
        `
      }
    };
  }

  function renderPolicyDoc(policyKey) {
    const docs = getPolicyDocs();
    const key = Object.prototype.hasOwnProperty.call(docs, policyKey) ? policyKey : "privacy";
    if (policyModalTitle) policyModalTitle.textContent = docs[key].title;
    if (policyModalKicker) {
      const cname = (content.legal && content.legal.companyName) || "CÔNG TY TNHH JAPAN HEALTH BEAUTY";
      policyModalKicker.textContent = cname + " • PHITEN VIETNAM";
    }
    if (policyModalBody) policyModalBody.innerHTML = docs[key].html;
    policyTabBtns.forEach((btn) => {
      const active = btn.dataset.policyTab === key;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function openPolicyModal(policyKey) {
    if (!policyModal) return;
    renderPolicyDoc(policyKey);
    policyModal.hidden = false;
    if (policyModalBody) policyModalBody.scrollTop = 0;
  }

  function closePolicyModal() {
    if (!policyModal) return;
    policyModal.hidden = true;
  }

  document.querySelectorAll("[data-policy]").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      openPolicyModal(link.dataset.policy);
    });
  });

  policyTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => openPolicyModal(btn.dataset.policyTab));
  });

  if (policyModalClose) policyModalClose.addEventListener("click", closePolicyModal);
  if (policyModalDone) policyModalDone.addEventListener("click", closePolicyModal);
  if (policyModal) {
    policyModal.addEventListener("click", (e) => {
      if (e.target === policyModal) closePolicyModal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (policyModal && !policyModal.hidden) closePolicyModal();
    if (lightbox && !lightbox.hidden) lightbox.hidden = true;
  });

  if (POLICY_HASH_MAP[window.location.hash]) {
    setTimeout(() => openPolicyModal(POLICY_HASH_MAP[window.location.hash]), 120);
  }
  window.addEventListener("hashchange", () => {
    if (POLICY_HASH_MAP[window.location.hash]) {
      openPolicyModal(POLICY_HASH_MAP[window.location.hash]);
    }
  });

  // Submit Order Form with Strict Anti-Tamper Validation + COD / QR Payment Flow
  const orderCardBox = document.getElementById("order-card-box");
  const orderForm = document.getElementById("phiten-order-form");
  const feedbackEl = document.getElementById("form-feedback");
  const qrPaymentPanel = document.getElementById("qr-payment-panel");
  const btnDownloadQr = document.getElementById("btn-download-qr");
  const btnQrDone = document.getElementById("btn-qr-done");
  const btnQrBack = document.getElementById("btn-qr-back");
  const qrPanelFeedbackEl = document.getElementById("qr-panel-feedback");
  const paymentRadios = Array.from(document.querySelectorAll('input[name="payment_method"]'));

  function getSelectedPaymentMethod() {
    const checked = paymentRadios.find((r) => r.checked);
    return checked && checked.value === "qr_transfer" ? "qr_transfer" : "cod";
  }

  function getPaymentMethodLabel(method) {
    return method === "qr_transfer" ? "Chuyển khoản QR" : "COD (Thanh toán khi nhận hàng)";
  }

  function syncPaymentMethodCards() {
    paymentRadios.forEach((radio) => {
      const card = radio.closest(".payment-option-btn");
      if (card) card.classList.toggle("is-selected", !!radio.checked);
    });
  }

  function setSelectedPaymentMethod(method) {
    const targetVal = method === "qr_transfer" ? "qr_transfer" : "cod";
    paymentRadios.forEach((radio) => {
      radio.checked = radio.value === targetVal;
    });
    syncPaymentMethodCards();
  }

  paymentRadios.forEach((radio) => {
    radio.addEventListener("change", syncPaymentMethodCards);
  });
  syncPaymentMethodCards();

  let lastSubmittedQrOrder = null;
  let hasRestoredPendingQr = false;

  function createClientCancelToken() {
    try {
      if (window.crypto && typeof window.crypto.getRandomValues === "function") {
        const buf = new Uint8Array(16);
        window.crypto.getRandomValues(buf);
        return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (e) {}
    return "qct_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }

  function savePendingQrState(payload) {
    try {
      const record = Object.assign({ savedAt: Date.now() }, payload || {});
      localStorage.setItem(PENDING_QR_STORAGE_KEY, JSON.stringify(record));
    } catch (e) {}
  }

  function loadPendingQrState() {
    try {
      const raw = localStorage.getItem(PENDING_QR_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.orderMeta || !parsed.orderMeta.orderId) return null;
      const age = Date.now() - (Number(parsed.savedAt) || 0);
      if (age < 0 || age > PENDING_QR_TTL_MS) {
        localStorage.removeItem(PENDING_QR_STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function clearPendingQrState() {
    try {
      localStorage.removeItem(PENDING_QR_STORAGE_KEY);
    } catch (e) {}
  }

  function captureOrderFormSnapshot() {
    const getVal = (id) => {
      const el = document.getElementById(id);
      return el ? el.value : "";
    };
    const qtyEl = document.getElementById("order-qty");
    return {
      qty: qtyEl ? Math.max(1, Number(qtyEl.value) || 1) : 1,
      defaultSize: defaultSize,
      activeColorKey: activeColorKey,
      variantRows: variantRows.map((r) => ({ colorKey: r.colorKey, size: r.size, qty: r.qty })),
      name: getVal("customer-name"),
      phone: getVal("customer-phone"),
      email: getVal("customer-email"),
      address: getVal("customer-address"),
      note: getVal("customer-note")
    };
  }

  function restoreOrderFormSnapshot(snap) {
    if (!snap || typeof snap !== "object") return;
    const validKeys = getValidColorKeys();
    const validSizes = getValidSizes();
    if (snap.activeColorKey && validKeys.includes(snap.activeColorKey)) {
      activeColorKey = snap.activeColorKey;
    }
    if (snap.defaultSize && validSizes.includes(snap.defaultSize)) {
      defaultSize = snap.defaultSize;
    }
    const qtyEl = document.getElementById("order-qty");
    const restoredQty = Math.max(1, Math.min(500, Number(snap.qty) || 1));
    if (qtyEl) qtyEl.value = String(restoredQty);
    lastTotalQty = restoredQty;

    if (Array.isArray(snap.variantRows) && snap.variantRows.length > 0) {
      const rebuilt = snap.variantRows
        .filter((r) => r && (r.colorKey === "combo5" || validKeys.includes(r.colorKey)))
        .map((r) =>
          createVariantRow(
            r.colorKey,
            validSizes.includes(r.size) ? r.size : defaultSize,
            Math.max(0, Number(r.qty) || 0)
          )
        );
      if (rebuilt.length > 0) {
        variantRows = rebuilt;
      }
    }

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && v !== undefined && v !== null) el.value = String(v);
    };
    setVal("customer-name", snap.name);
    setVal("customer-phone", snap.phone);
    setVal("customer-email", snap.email);
    setVal("customer-address", snap.address);
    setVal("customer-note", snap.note);

    updateHeroShowcase(true);
    syncOrderStateAndUI();
  }

  function isStackedOrderViewport() {
    return window.matchMedia
      ? window.matchMedia("(max-width: 960px)").matches
      : window.innerWidth <= 960;
  }

  function getQrViewScrollTarget() {
    if (isStackedOrderViewport()) {
      return (
        document.querySelector("#order-section .selected-preview-card") ||
        document.getElementById("qr-customer-review-card") ||
        orderCardBox
      );
    }
    return orderCardBox;
  }

  function showQrPaymentView(orderMeta, options) {
    if (!qrPaymentPanel || !orderForm) return;
    const opts = options || {};
    lastSubmittedQrOrder = orderMeta || null;
    const codeEl = document.getElementById("qr-order-code");
    const amtEl = document.getElementById("qr-order-amount");
    const qrImgEl = document.getElementById("order-qr-image");
    const reviewCard = document.getElementById("qr-customer-review-card");

    if (codeEl) codeEl.textContent = orderMeta.orderId || "";
    if (amtEl) amtEl.textContent = orderMeta.totalDisplay || "";
    if (qrPanelFeedbackEl) {
      qrPanelFeedbackEl.hidden = true;
      qrPanelFeedbackEl.textContent = "";
    }
    if (qrImgEl) {
      const resolvedQr = resolveAssetSrc("qr-ck-jhb.png");
      if (resolvedQr) {
        qrImgEl.src = resolvedQr;
        qrImgEl.hidden = false;
      }
    }

    if (reviewCard) {
      const cust = orderMeta.customer || captureOrderFormSnapshot() || {};
      const setRev = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v ? String(v) : "—";
      };
      setRev("qr-review-name", cust.name);
      setRev("qr-review-phone", cust.phone);
      setRev("qr-review-email", cust.email);
      setRev("qr-review-address", cust.address);
      const noteRow = document.getElementById("qr-review-note-row");
      const noteEl = document.getElementById("qr-review-note");
      const noteStr = cust.note ? String(cust.note).trim() : "";
      if (noteRow && noteEl) {
        noteEl.textContent = noteStr;
        noteRow.hidden = noteStr === "";
      }
      reviewCard.hidden = false;
    }

    orderForm.hidden = true;
    qrPaymentPanel.hidden = false;
    const qrScrollTarget = getQrViewScrollTarget();
    if (!opts.skipScroll && qrScrollTarget) {
      const rect = qrScrollTarget.getBoundingClientRect();
      const shouldScroll = isStackedOrderViewport()
        ? rect.top < 64 || rect.top > 130
        : rect.top < 60 || rect.top > window.innerHeight * 0.6;
      if (shouldScroll) {
        smoothScrollToElement(qrScrollTarget);
      }
    }
  }

  function restorePendingQrIfActive() {
    const pending = loadPendingQrState();
    if (!pending) return false;
    if (pending.formSnapshot) {
      restoreOrderFormSnapshot(pending.formSnapshot);
    }
    const meta = Object.assign({}, pending.orderMeta || {}, {
      cancelToken: pending.cancelToken || (pending.orderMeta && pending.orderMeta.cancelToken) || "",
      customer: (pending.orderMeta && pending.orderMeta.customer) || pending.formSnapshot || null
    });
    showQrPaymentView(meta, { skipScroll: true });
    hasRestoredPendingQr = true;
    return true;
  }

  function removeLocalOrderIfPending(orderId) {
    try {
      const existing = JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) || "[]");
      const filtered = existing.filter(
        (o) =>
          !(
            o &&
            o.id === orderId &&
            String(o.paymentMethod || "").toLowerCase() === "qr_transfer" &&
            o.status === "Khách chuyển khoản - Chờ kế toán xác nhận"
          )
      );
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(filtered));
    } catch (e) {}
  }

  function restoreInitialOrderFormView(options) {
    const opts = options || {};
    const doneMeta = lastSubmittedQrOrder;
    lastSubmittedQrOrder = null;

    if (qrPaymentPanel) qrPaymentPanel.hidden = true;
    const reviewCardReset = document.getElementById("qr-customer-review-card");
    if (reviewCardReset) reviewCardReset.hidden = true;
    if (orderForm) {
      orderForm.hidden = false;
      orderForm.reset();
    }
    clearAllOrderFieldErrors();
    setSelectedPaymentMethod("cod");
    resetOrderSelectionState(activeColorKey);
    syncOrderStateAndUI();

    if (feedbackEl) {
      if (opts.showDoneMessage) {
        const orderCfg = (content && content.order) || {};
        const hasCustom = Object.prototype.hasOwnProperty.call(orderCfg, "qrDoneMessage");
        const rawMsg = hasCustom
          ? String(orderCfg.qrDoneMessage || "").trim()
          : "Khách hàng đã đặt đơn thành công! Chờ Đội ngũ Phiten Vietnam liên hệ xác nhận.";
        if (rawMsg) {
          const formattedMsg = escapeHtml(rawMsg).replace(/\n/g, "<br/>");
          const codeHtml =
            doneMeta && doneMeta.orderId
              ? `<div style="margin-bottom:4px;">Mã đơn: <code>${escapeHtml(doneMeta.orderId)}</code>${doneMeta.totalDisplay ? ` &bull; Số tiền: <strong>${escapeHtml(doneMeta.totalDisplay)}</strong>` : ""}</div>`
              : "";
          feedbackEl.hidden = false;
          feedbackEl.className = "form-feedback success";
          feedbackEl.innerHTML = `${codeHtml}<strong>${formattedMsg}</strong>`;
        } else {
          feedbackEl.hidden = true;
          feedbackEl.innerHTML = "";
        }
      } else {
        feedbackEl.hidden = true;
        feedbackEl.innerHTML = "";
      }
    }
  }

  if (btnDownloadQr) {
    btnDownloadQr.addEventListener("click", async () => {
      const qrImgEl = document.getElementById("order-qr-image");
      const src = (qrImgEl && qrImgEl.getAttribute("src")) || resolveAssetSrc("qr-ck-jhb.png");
      if (!src) return;
      const filename = "qr-chuyen-khoan-phiten-jhb.png";
      const origLabel = btnDownloadQr.textContent;
      btnDownloadQr.disabled = true;
      try {
        if (src.indexOf("data:") === 0) {
          const a = document.createElement("a");
          a.href = src;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          return;
        }
        const res = await fetch(src, { cache: "no-store" });
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      } catch (e) {
        const a = document.createElement("a");
        a.href = src;
        a.download = filename;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } finally {
        btnDownloadQr.disabled = false;
        btnDownloadQr.textContent = origLabel;
      }
    });
  }

  if (btnQrDone) {
    btnQrDone.addEventListener("click", () => {
      clearPendingQrState();
      hasRestoredPendingQr = false;
      restoreInitialOrderFormView({ showDoneMessage: true });
    });
  }

  if (btnQrBack) {
    btnQrBack.addEventListener("click", async () => {
      const pending = loadPendingQrState();
      const targetOrderId =
        (pending && pending.orderMeta && pending.orderMeta.orderId) ||
        (lastSubmittedQrOrder && lastSubmittedQrOrder.orderId) ||
        "";
      const cancelToken =
        (pending && pending.cancelToken) ||
        (lastSubmittedQrOrder && lastSubmittedQrOrder.cancelToken) ||
        "";
      const snap = (pending && pending.formSnapshot) || null;

      const origText = btnQrBack.textContent;
      btnQrBack.disabled = true;
      btnQrBack.textContent = "Đang quay lại...";
      if (qrPanelFeedbackEl) {
        qrPanelFeedbackEl.hidden = true;
        qrPanelFeedbackEl.textContent = "";
      }

      try {
        if (targetOrderId && cancelToken) {
          if (WP_CFG && WP_CFG.ajaxUrl) {
            const body = new URLSearchParams({
              action: "phiten_cancel_pending_qr",
              nonce: WP_CFG.nonce || "",
              order_id: targetOrderId,
              cancel_token: cancelToken
            });
            const res = await fetch(WP_CFG.ajaxUrl, {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
              body: body.toString()
            });
            const json = await res.json().catch(() => null);
            if (json && json.success && json.data && json.data.inventory) {
              content.inventory = json.data.inventory;
              renderHeroSwatches();
              updateHeroShowcase(true);
            }
            if (json && !json.success && json.data && json.data.alreadyConfirmed) {
              if (qrPanelFeedbackEl) {
                qrPanelFeedbackEl.hidden = false;
                qrPanelFeedbackEl.className = "form-feedback error";
                qrPanelFeedbackEl.textContent = json.data.message || "Đơn hàng đã được kế toán xác nhận, không thể quay lại.";
              }
              return;
            }
          } else if (window.location.protocol === "http:" || window.location.protocol === "https:") {
            try {
              const phpRes = await fetch("api.php?action=cancel_pending_qr_order", {
                method: "POST",
                headers: { "Content-Type": "application/json; charset=UTF-8" },
                body: JSON.stringify({ id: targetOrderId, cancelToken: cancelToken })
              });
              const ct = (phpRes.headers.get("content-type") || "").toLowerCase();
              if (ct.indexOf("json") >= 0) {
                const phpJson = await phpRes.json();
                if (phpRes.ok && phpJson && phpJson.success && phpJson.inventory) {
                  content.inventory = phpJson.inventory;
                  renderHeroSwatches();
                  updateHeroShowcase(true);
                }
                if (phpRes.status === 409 && phpJson && phpJson.alreadyConfirmed) {
                  if (qrPanelFeedbackEl) {
                    qrPanelFeedbackEl.hidden = false;
                    qrPanelFeedbackEl.className = "form-feedback error";
                    qrPanelFeedbackEl.textContent = phpJson.message || "Đơn hàng đã được kế toán xác nhận, không thể quay lại.";
                  }
                  return;
                }
              }
            } catch (e) {}
          } else {
            const pendingRow = loadLocalOrders().find((o) => o && o.id === targetOrderId);
            if (pendingRow && Array.isArray(pendingRow.items)) {
              applyLocalInventoryDelta(pendingRow.items, 1);
              renderHeroSwatches();
              updateHeroShowcase(true);
            }
          }
          removeLocalOrderIfPending(targetOrderId);
          syncOrderStateAndUI();
        }

        clearPendingQrState();
        hasRestoredPendingQr = false;
        lastSubmittedQrOrder = null;
        if (qrPaymentPanel) qrPaymentPanel.hidden = true;
        const reviewCardBack = document.getElementById("qr-customer-review-card");
        if (reviewCardBack) reviewCardBack.hidden = true;
        if (orderForm) orderForm.hidden = false;
        if (snap) {
          restoreOrderFormSnapshot(snap);
        }
        clearAllOrderFieldErrors();
        setSelectedPaymentMethod("cod");
        if (feedbackEl) {
          feedbackEl.hidden = false;
          feedbackEl.className = "form-feedback info";
          feedbackEl.textContent = "Đã quay lại thông tin đặt hàng. Bạn có thể chọn phương thức thanh toán khác rồi bấm Xác Nhận Đặt Hàng Ngay.";
        }
        const pmGrid = document.getElementById("payment-method-grid");
        if (pmGrid) {
          smoothScrollToElement(pmGrid);
        }
      } finally {
        btnQrBack.disabled = false;
        btnQrBack.textContent = origText;
      }
    });
  }

  function saveOrderLocally(orderRecord) {
    try {
      const existing = JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) || "[]");
      existing.unshift(orderRecord);
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(existing));
    } catch (e) {
      // ignore storage errors
    }
  }

  if (orderForm) {
    function setOrderFieldError(el, msg) {
      if (!el) return;
      el.classList.add("is-invalid");
      el.setAttribute("aria-invalid", "true");
      const group = el.closest(".form-group") || el.parentNode;
      if (!group) return;
      let errEl = group.querySelector("[data-field-error]");
      if (!errEl) {
        errEl = document.createElement("span");
        errEl.className = "field-error-text";
        errEl.setAttribute("data-field-error", el.id || "field");
        group.appendChild(errEl);
      }
      errEl.textContent = msg;
      errEl.hidden = false;
    }

    function clearOrderFieldError(el) {
      if (!el) return;
      el.classList.remove("is-invalid");
      el.removeAttribute("aria-invalid");
      const group = el.closest(".form-group") || el.parentNode;
      if (!group) return;
      const errEl = group.querySelector("[data-field-error]");
      if (errEl) {
        errEl.textContent = "";
        errEl.hidden = true;
      }
    }

    function clearAllOrderFieldErrors() {
      ["customer-name", "customer-phone", "customer-email", "customer-address"].forEach((id) => {
        clearOrderFieldError(document.getElementById(id));
      });
      const colorGrid = document.getElementById("form-color-options");
      if (colorGrid) colorGrid.classList.remove("is-invalid");
    }

    function validateOrderField(el, { allowEmpty = false } = {}) {
      if (!el) return "";
      const id = el.id;
      const val = String(el.value || "").trim();
      if (!val) {
        if (allowEmpty) return "";
        if (id === "customer-name") return "Vui lòng nhập họ và tên.";
        if (id === "customer-phone") return "Vui lòng nhập số điện thoại / Zalo.";
        if (id === "customer-email") return "Vui lòng nhập địa chỉ email.";
        if (id === "customer-address") return "Vui lòng nhập địa chỉ nhận hàng.";
        return "Vui lòng nhập thông tin này.";
      }
      if (id === "customer-phone") {
        const digits = val.replace(/\D/g, "");
        if (!/^[0-9+\s().-]+$/.test(val) || digits.length < 9 || digits.length > 15) {
          return "Số điện thoại chưa đúng định dạng (cần 9–15 chữ số).";
        }
      }
      if (id === "customer-email") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
          return "Email chưa đúng định dạng (ví dụ: ten@gmail.com).";
        }
      }
      return "";
    }

    ["customer-name", "customer-phone", "customer-email", "customer-address"].forEach((id) => {
      const fieldEl = document.getElementById(id);
      if (!fieldEl || fieldEl.dataset.valBound) return;
      fieldEl.dataset.valBound = "1";
      fieldEl.addEventListener("input", () => {
        if (!fieldEl.classList.contains("is-invalid")) return;
        const msg = validateOrderField(fieldEl, { allowEmpty: false });
        if (!msg) {
          clearOrderFieldError(fieldEl);
        } else {
          setOrderFieldError(fieldEl, msg);
        }
      });
      fieldEl.addEventListener("blur", () => {
        const wasInvalid = fieldEl.classList.contains("is-invalid");
        const msg = validateOrderField(fieldEl, { allowEmpty: !wasInvalid });
        if (msg) {
          setOrderFieldError(fieldEl, msg);
        } else {
          clearOrderFieldError(fieldEl);
        }
      });
    });

    orderForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nameEl = document.getElementById("customer-name");
      const phoneEl = document.getElementById("customer-phone");
      const emailEl = document.getElementById("customer-email");
      const addressEl = document.getElementById("customer-address");
      const noteEl = document.getElementById("customer-note");

      const name = nameEl ? nameEl.value.trim() : "";
      const phone = phoneEl ? phoneEl.value.trim() : "";
      const email = emailEl ? emailEl.value.trim() : "";
      const address = addressEl ? addressEl.value.trim() : "";
      const note = noteEl ? noteEl.value.trim() : "";

      const requiredFields = [nameEl, phoneEl, emailEl, addressEl];
      let firstInvalid = null;
      const fieldErrors = [];
      requiredFields.forEach((fieldEl) => {
        if (!fieldEl) return;
        const msg = validateOrderField(fieldEl, { allowEmpty: false });
        if (msg) {
          setOrderFieldError(fieldEl, msg);
          fieldErrors.push(msg);
          if (!firstInvalid) firstInvalid = fieldEl;
        } else {
          clearOrderFieldError(fieldEl);
        }
      });

      if (fieldErrors.length > 0) {
        feedbackEl.hidden = false;
        feedbackEl.className = "form-feedback error";
        feedbackEl.innerHTML =
          fieldErrors.length === 1
            ? escapeHtml(fieldErrors[0])
            : "Vui lòng nhập đầy đủ và đúng định dạng các ô được <strong>viền đỏ</strong> bên trên.";
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      // Double-check validation against anti-tamper & anti-mismatch rules
      const check = validateOrderState();
      if (!check.ok) {
        const colorGrid = document.getElementById("form-color-options");
        if (colorGrid) colorGrid.classList.add("is-invalid");
        feedbackEl.hidden = false;
        feedbackEl.className = "form-feedback error";
        feedbackEl.textContent = check.reason || "Số lượng phân bổ màu áo không khớp với tổng số lượng đặt.";
        syncOrderStateAndUI();
        return;
      }

      // Final mathematical guard on items sum, valid (color, size) uniqueness, & positive quantities
      const validKeys = getValidColorKeys();
      const validSizes = getValidSizes();
      const sumCheck = check.items.reduce((acc, item) => acc + item.qty, 0);
      const uniquePairs = new Set(check.items.map((item) => getVariantPairKey(item.colorKey, item.size)));
      const hasInvalidItem = check.items.some(
        (i) =>
          (i.colorKey !== "combo5" && !validKeys.includes(i.colorKey)) ||
          !validSizes.includes(i.size) ||
          !Number.isInteger(i.qty) ||
          i.qty <= 0
      );
      if (sumCheck !== check.totalQty || uniquePairs.size !== check.items.length || hasInvalidItem) {
        feedbackEl.hidden = false;
        feedbackEl.className = "form-feedback error";
        feedbackEl.textContent = "Dữ liệu phân bổ Màu & Size không hợp lệ. Vui lòng kiểm tra lại.";
        return;
      }

      const pricing = content.pricing || {};
      const unitPrice = Number(pricing.unitPrice) || 499000;

      const totalNumeric = check.items.reduce((acc, it) => {
        const mult = it.colorKey === "combo5" ? 5 : 1;
        return acc + mult * unitPrice * it.qty;
      }, 0);

      const totalDisplay = formatVND(totalNumeric);
      const shippingNoteText =
        content.order && Object.prototype.hasOwnProperty.call(content.order, "shippingNote")
          ? String(content.order.shippingNote || "").trim()
          : "* Có tính phí ship riêng";

      const displayColorSummary = check.items
        .map((it) => `${it.colorName} - Size ${it.size}: ${it.qty}`)
        .join(" | ");

      const uniqueColorsInItems = [];
      check.items.forEach((i) => {
        if (!uniqueColorsInItems.includes(i.colorKey)) uniqueColorsInItems.push(i.colorKey);
      });
      const payloadColorKey = uniqueColorsInItems.length === 1 ? uniqueColorsInItems[0] : "multi";

      const orderId =
        "PT-" +
        new Date().toISOString().slice(0, 10).replace(/-/g, "") +
        "-" +
        String(Math.floor(1000 + Math.random() * 9000));

      const hpOrderEl = document.getElementById("order-hp");
      const honeypotVal = hpOrderEl ? hpOrderEl.value.trim() : "";
      if (honeypotVal !== "") {
        feedbackEl.hidden = false;
        feedbackEl.className = "form-feedback error";
        feedbackEl.textContent = "Yêu cầu không hợp lệ.";
        return;
      }

      const paymentMethod = getSelectedPaymentMethod();
      const paymentMethodLabel = getPaymentMethodLabel(paymentMethod);
      const initialStatus =
        paymentMethod === "qr_transfer"
          ? "Khách chuyển khoản - Chờ kế toán xác nhận"
          : "Mới";
      const qrCancelToken = paymentMethod === "qr_transfer" ? createClientCancelToken() : "";
      const formSnapshotForPending = paymentMethod === "qr_transfer" ? captureOrderFormSnapshot() : null;

      if (
        paymentMethod === "qr_transfer" &&
        document.activeElement &&
        orderForm.contains(document.activeElement) &&
        typeof document.activeElement.blur === "function"
      ) {
        document.activeElement.blur();
      }

      const orderRecord = {
        id: orderId,
        createdAt: new Date().toISOString(),
        colorKey: payloadColorKey,
        colorName: displayColorSummary,
        items: check.items,
        colorQuantities: check.colorQuantities,
        size: check.size,
        qty: check.totalQty,
        totalNumeric: totalNumeric,
        totalText: totalDisplay,
        paymentMethod: paymentMethod,
        paymentMethodLabel: paymentMethodLabel,
        cancelToken: qrCancelToken,
        name: name,
        phone: phone,
        email: email,
        address: address,
        note: note,
        website_url: honeypotVal,
        status: initialStatus
      };

      const submitBtn = document.getElementById("order-submit-btn");
      const origBtnText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "Đang gửi đơn...";

      try {
        if (WP_CFG && WP_CFG.ajaxUrl) {
          const body = new URLSearchParams({
            action: "phiten_submit_order",
            nonce: WP_CFG.nonce || "",
            order_id: orderId,
            color_key: payloadColorKey,
            color: displayColorSummary,
            items_json: JSON.stringify(check.items),
            color_quantities_json: JSON.stringify(check.colorQuantities),
            size: check.size,
            qty: String(check.totalQty),
            total_numeric: String(totalNumeric),
            total: totalDisplay,
            payment_method: paymentMethod,
            payment_method_label: paymentMethodLabel,
            cancel_token: qrCancelToken,
            name: name,
            phone: phone,
            email: email,
            address: address,
            note: note,
            website_url: honeypotVal
          });
          const res = await fetch(WP_CFG.ajaxUrl, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
            body: body.toString()
          });
          const json = await res.json();
          if (json && json.data && json.data.inventory) {
            content.inventory = json.data.inventory;
            renderHeroSwatches();
            updateHeroShowcase(true);
          }
          if (json && json.success) {
            if (paymentMethod === "qr_transfer" && qrPaymentPanel) {
              clearAllOrderFieldErrors();
              if (feedbackEl) feedbackEl.hidden = true;
              const qrMeta = {
                orderId: orderId,
                totalDisplay: totalDisplay,
                cancelToken: qrCancelToken,
                customer: { name, phone, email, address, note }
              };
              savePendingQrState({
                orderMeta: qrMeta,
                cancelToken: qrCancelToken,
                formSnapshot: formSnapshotForPending
              });
              showQrPaymentView(qrMeta);
            } else {
              feedbackEl.hidden = false;
              feedbackEl.className = "form-feedback success";
              feedbackEl.innerHTML = `<strong>${escapeHtml(json.data.message || "Đặt hàng thành công!")}</strong>`;
              clearAllOrderFieldErrors();
              orderForm.reset();
              setSelectedPaymentMethod("cod");
              resetOrderSelectionState(activeColorKey);
              syncOrderStateAndUI();
            }
          } else {
            feedbackEl.hidden = false;
            feedbackEl.className = "form-feedback error";
            feedbackEl.textContent = (json && json.data && json.data.message) || "Không thể gửi đơn, vui lòng thử lại.";
            syncOrderStateAndUI();
          }
          return;
        }

        let savedToPhp = false;
        if (window.location.protocol === "http:" || window.location.protocol === "https:") {
          try {
            const phpRes = await fetch("api.php?action=submit_order", {
              method: "POST",
              headers: { "Content-Type": "application/json; charset=UTF-8" },
              body: JSON.stringify(orderRecord)
            });
            const ct = (phpRes.headers.get("content-type") || "").toLowerCase();
            if (ct.indexOf("json") >= 0) {
              const phpJson = await phpRes.json();
              if (phpJson && phpJson.inventory) {
                content.inventory = phpJson.inventory;
                renderHeroSwatches();
                updateHeroShowcase(true);
              }
              if (phpRes.ok && phpJson && phpJson.success) {
                savedToPhp = true;
              } else if (phpRes.status >= 400 && phpRes.status !== 404) {
                feedbackEl.hidden = false;
                feedbackEl.className = "form-feedback error";
                feedbackEl.textContent = (phpJson && phpJson.message) || "Không thể gửi đơn hàng lúc này.";
                syncOrderStateAndUI();
                return;
              }
            }
          } catch (err) {
            // Static server fallback
          }
        }

        if (!savedToPhp) {
          applyLocalInventoryDelta(check.items, -1);
          renderHeroSwatches();
          updateHeroShowcase(true);
          saveOrderLocally(orderRecord);
        }

        if (paymentMethod === "qr_transfer" && qrPaymentPanel) {
          clearAllOrderFieldErrors();
          if (feedbackEl) feedbackEl.hidden = true;
          const qrMeta = {
            orderId: orderId,
            totalDisplay: totalDisplay,
            cancelToken: qrCancelToken,
            customer: { name, phone, email, address, note }
          };
          savePendingQrState({
            orderMeta: qrMeta,
            cancelToken: qrCancelToken,
            formSnapshot: formSnapshotForPending
          });
          showQrPaymentView(qrMeta);
          return;
        }

        const feedbackLinesHtml = check.items
          .map((it) => `<li><strong>${escapeHtml(it.colorName)}</strong> — Size ${escapeHtml(it.size)}: <strong>${it.qty}</strong></li>`)
          .join("");
        feedbackEl.hidden = false;
        feedbackEl.className = "form-feedback success";
        feedbackEl.innerHTML = `
          <strong>Ghi nhận đơn hàng thành công!</strong> (Mã đơn: <code>${escapeHtml(orderId)}</code>)<br/>
          Khách hàng: <strong>${escapeHtml(name)}</strong> — ${escapeHtml(phone)}${email ? ` — ${escapeHtml(email)}` : ""}<br/>
          Thanh toán: <strong>${escapeHtml(paymentMethodLabel)}</strong><br/>
          Chi tiết sản phẩm (Tổng SL: ${check.totalQty}):
          <ul style="margin:6px 0 6px 18px;padding:0;">${feedbackLinesHtml}</ul>
          Tổng tạm tính: <strong style="font-size:17px;color:#003893;">${escapeHtml(totalDisplay)}</strong>${shippingNoteText ? `<br/><small style="color:#64748b;">${escapeHtml(shippingNoteText)}</small>` : ""}
        `;
        clearAllOrderFieldErrors();
        orderForm.reset();
        setSelectedPaymentMethod("cod");
        resetOrderSelectionState(activeColorKey);
        syncOrderStateAndUI();
      } finally {
        submitBtn.textContent = origBtnText;
        syncOrderStateAndUI();
      }
    });
  }

  // ==============================
  // Cross-Theme Smooth Scroll & WordPress Header Offset Engine
  // ==============================
  let activeScrollRaf = null;
  let activeScrollTimer = null;
  let scrollAnimId = 0;

  function getScrollTop() {
    const winY = window.pageYOffset || 0;
    const docElY = document.documentElement ? document.documentElement.scrollTop || 0 : 0;
    const bodyY = document.body ? document.body.scrollTop || 0 : 0;
    const scrollElY = document.scrollingElement ? document.scrollingElement.scrollTop || 0 : 0;
    return Math.max(winY, docElY, bodyY, scrollElY);
  }

  function findOverflowScrollParent(startEl) {
    let el = startEl ? startEl.parentElement : null;
    while (el && el !== document.body && el !== document.documentElement) {
      const cs = window.getComputedStyle(el);
      if (
        (cs.overflowY === "auto" || cs.overflowY === "scroll") &&
        el.scrollHeight > el.clientHeight + 4
      ) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function getFixedHeaderOffset(targetEl) {
    let offset = 12;
    const wpAdminBar = document.getElementById("wpadminbar");
    if (wpAdminBar) {
      const barRect = wpAdminBar.getBoundingClientRect();
      if (barRect.height > 0 && barRect.top >= 0 && barRect.top < 20) {
        offset += barRect.height;
      }
    }

    const candidates = document.querySelectorAll(
      ".floating-nav-wrap, header.site-header, #masthead, .sticky-header, .is-sticky, .elementor-location-header"
    );
    let maxHeaderH = 0;
    const targetWillShowFloatingNav = Boolean(
      targetEl &&
      (["configurator", "size-guide", "lookbook", "specs", "order-section", "order-card-box", "qr-customer-review-card"].includes(targetEl.id) ||
        (typeof targetEl.closest === "function" && targetEl.closest("#order-section, #configurator, #size-guide, #lookbook, #specs")))
    );
    candidates.forEach((el) => {
      if (
        el.classList.contains("floating-nav-wrap") &&
        !el.classList.contains("is-visible") &&
        !targetWillShowFloatingNav
      ) {
        return;
      }
      const cs = window.getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return;
      if (!targetWillShowFloatingNav && cs.opacity === "0") return;
      if (cs.position === "fixed" || cs.position === "sticky") {
        const rect = el.getBoundingClientRect();
        if (rect.height > 0 && rect.height < 160 && (targetWillShowFloatingNav || (rect.top >= -4 && rect.top <= 60))) {
          maxHeaderH = Math.max(maxHeaderH, rect.height);
        }
      }
    });

    return Math.round(offset + maxHeaderH);
  }

  function cancelActiveScroll() {
    scrollAnimId += 1;
    if (activeScrollRaf) {
      cancelAnimationFrame(activeScrollRaf);
      activeScrollRaf = null;
    }
    if (activeScrollTimer) {
      clearTimeout(activeScrollTimer);
      activeScrollTimer = null;
    }
  }

  window.addEventListener("wheel", cancelActiveScroll, { passive: true });
  window.addEventListener("touchstart", cancelActiveScroll, { passive: true });

  function smoothScrollToY(targetY, durationMs, scrollContainer) {
    cancelActiveScroll();
    const myAnimId = scrollAnimId;

    const isElemScroll = Boolean(scrollContainer);
    const startY = isElemScroll ? scrollContainer.scrollTop : getScrollTop();
    const maxY = isElemScroll
      ? Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight)
      : Math.max(
          0,
          Math.max(
            document.body ? document.body.scrollHeight : 0,
            document.documentElement ? document.documentElement.scrollHeight : 0
          ) - window.innerHeight
        );
    const destY = Math.max(0, Math.min(Math.round(targetY), maxY));
    const diff = destY - startY;

    if (Math.abs(diff) < 2) {
      if (isElemScroll) scrollContainer.scrollTop = destY;
      else window.scrollTo(0, destY);
      updateScrollWidgets();
      return;
    }

    const startTime = performance.now();
    const ms = durationMs || Math.min(880, Math.max(520, Math.round(Math.abs(diff) * 0.48)));
    const htmlEl = document.documentElement;
    const prevInlineScrollBehavior = htmlEl ? htmlEl.style.getPropertyValue("scroll-behavior") : "";
    const prevInlinePriority = htmlEl ? htmlEl.style.getPropertyPriority("scroll-behavior") : "";
    if (htmlEl) htmlEl.style.setProperty("scroll-behavior", "auto", "important");

    function tick() {
      if (myAnimId !== scrollAnimId) return;
      if (activeScrollRaf) {
        cancelAnimationFrame(activeScrollRaf);
        activeScrollRaf = null;
      }
      if (activeScrollTimer) {
        clearTimeout(activeScrollTimer);
        activeScrollTimer = null;
      }

      const elapsed = Math.max(0, performance.now() - startTime);
      const progress = Math.min(1, elapsed / ms);
      const eased =
        progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      const nextY = Math.round(startY + diff * eased);

      if (isElemScroll) {
        scrollContainer.scrollTop = nextY;
      } else {
        window.scrollTo(0, nextY);
        if (document.documentElement && Math.abs(getScrollTop() - nextY) > 2) {
          document.documentElement.scrollTop = nextY;
        }
        if (document.body && Math.abs(getScrollTop() - nextY) > 2) {
          document.body.scrollTop = nextY;
        }
      }
      updateScrollWidgets();

      if (progress < 1) {
        activeScrollRaf = requestAnimationFrame(tick);
        activeScrollTimer = setTimeout(tick, 18);
      } else {
        if (htmlEl) {
          if (prevInlineScrollBehavior) {
            htmlEl.style.setProperty("scroll-behavior", prevInlineScrollBehavior, prevInlinePriority);
          } else {
            htmlEl.style.removeProperty("scroll-behavior");
          }
        }
        updateScrollWidgets();
      }
    }

    activeScrollRaf = requestAnimationFrame(tick);
    activeScrollTimer = setTimeout(tick, 18);
  }

  function smoothScrollToElement(targetEl) {
    if (!targetEl) return;
    const container = findOverflowScrollParent(targetEl);
    if (container && window.pageYOffset === 0 && container.scrollTop > 0) {
      const cRect = container.getBoundingClientRect();
      const tRect = targetEl.getBoundingClientRect();
      const destY = container.scrollTop + (tRect.top - cRect.top) - 16;
      smoothScrollToY(destY, null, container);
      return;
    }
    const headerOffset = getFixedHeaderOffset(targetEl);
    const targetY = targetEl.getBoundingClientRect().top + getScrollTop() - headerOffset;
    smoothScrollToY(targetY);
  }

  // Back to Top floating button + floating nav visibility
  const floatingNav = document.querySelector(".floating-nav-wrap");
  const backToTopBtn = document.getElementById("back-to-top-btn");

  function updateScrollWidgets() {
    const scrollTop = getScrollTop();
    const pastBanner = scrollTop > 220;
    if (floatingNav) floatingNav.classList.toggle("is-visible", pastBanner);
    if (backToTopBtn) backToTopBtn.classList.toggle("is-visible", pastBanner);
    bannerRevealChecks.forEach((fn) => fn());
    if (typeof checkScrollRevealInView === "function") checkScrollRevealInView();
  }

  window.addEventListener("scroll", updateScrollWidgets, { passive: true });
  document.addEventListener("scroll", updateScrollWidgets, { passive: true, capture: true });
  window.addEventListener("resize", updateScrollWidgets, { passive: true });

  // Delegated Smooth Scroll Handlers (immune to WP DOM wrappers/re-renders)
  document.addEventListener("click", (e) => {
    const cueBtn = e.target.closest("#scroll-down-cue, a[href='#banner-1-5'], a[href='#banner-2']");
    if (cueBtn) {
      e.preventDefault();
      const b15 = document.getElementById("banner-1-5");
      const b2 = document.getElementById("banner-2");
      const dest = b15 && !b15.hidden ? b15 : b2;
      if (dest) smoothScrollToElement(dest);
      return;
    }

    const topBtn = e.target.closest("#back-to-top-btn, a[href='#top']");
    if (topBtn) {
      e.preventDefault();
      const lpRoot = document.querySelector(".phiten-lp-root");
      const container = findOverflowScrollParent(lpRoot || document.body);
      if (container && container.scrollTop > 0) {
        smoothScrollToY(0, 620, container);
      } else {
        smoothScrollToY(0, 620);
      }
      return;
    }

    const sectionLink = e.target.closest(
      'a[href="#configurator"], a[href="#size-guide"], a[href="#lookbook"], a[href="#order-section"]'
    );
    if (sectionLink) {
      const id = sectionLink.getAttribute("href").slice(1);
      const sectionEl = document.getElementById(id);
      if (sectionEl) {
        e.preventDefault();
        smoothScrollToElement(sectionEl);
      }
    }
  });

  // Force top position on reload / bfcache restore
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      window.scrollTo(0, 0);
      updateScrollWidgets();
    }
  });
  window.addEventListener("beforeunload", () => {
    window.scrollTo(0, 0);
  });

  // Disable right-click context menu & image dragging across the landing page
  document.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("dragstart", (e) => {
    if (e.target && e.target.tagName === "IMG") e.preventDefault();
  });

  // Banner 1 CSS @keyframes fadeInIntro controller + non-blocking failsafe visibility guard
  function initBannerIntro() {
    document.documentElement.classList.remove("intro-locked");
    document.body.classList.remove("intro-locked");

    const heroWrap = document.querySelector(".first-screen-hero");
    const bannerImg = document.getElementById("hero-banner-img");
    const cueBtn = document.getElementById("scroll-down-cue");
    if (!heroWrap && !bannerImg) return;

    function markRevealed() {
      if (heroWrap) heroWrap.classList.add("is-revealed");
    }

    function guaranteeVisibleFallback() {
      markRevealed();
      if (bannerImg) {
        bannerImg.classList.add("is-intro-done");
        bannerImg.style.opacity = "1";
        bannerImg.style.visibility = "visible";
      }
      if (cueBtn) {
        cueBtn.classList.add("is-intro-done");
        cueBtn.style.opacity = "1";
        cueBtn.style.visibility = "visible";
      }
    }

    function syncBannerAspectRatio() {
      const bannerImg = document.getElementById("hero-banner-img");
      if (!bannerImg || !bannerImg.naturalWidth || !bannerImg.naturalHeight) return;
      const ratio = bannerImg.naturalWidth / bannerImg.naturalHeight;
      if (Number.isFinite(ratio) && ratio > 0.3 && ratio < 6) {
        document.documentElement.style.setProperty("--banner1-ratio", String(ratio));
      }
    }

    if (bannerImg && !bannerImg.complete) {
      bannerImg.addEventListener("load", () => {
        syncBannerAspectRatio();
        markRevealed();
      }, { once: true });
      bannerImg.addEventListener("error", guaranteeVisibleFallback, { once: true });
    } else {
      syncBannerAspectRatio();
      markRevealed();
    }

    window.addEventListener("load", markRevealed, { once: true });
    // Unconditional failsafe so Banner 1 can NEVER get stuck at opacity: 0 on any theme
    setTimeout(guaranteeVisibleFallback, 1350);

    // Ensure scroll-down arrow continues bouncing smoothly even if external theme overrides CSS keyframes
    const arrowImg = document.querySelector("#scroll-down-cue .scroll-arrow-img");
    if (arrowImg) {
      arrowImg.style.setProperty("animation", "phitenScrollBounce 1.4s ease-in-out infinite", "important");
      setTimeout(() => {
        try {
          const cs = window.getComputedStyle(arrowImg);
          const dur = parseFloat(cs.animationDuration || "0");
          if ((!cs.animationName || cs.animationName === "none" || dur === 0) && typeof arrowImg.animate === "function") {
            arrowImg.animate(
              [
                { transform: "translateY(0px)" },
                { transform: "translateY(9px)" },
                { transform: "translateY(0px)" }
              ],
              { duration: 1400, easing: "ease-in-out", iterations: Infinity }
            );
          }
        } catch (e) {}
      }, 250);
    }
  }

  // Below-hero Banner CSS @keyframes fadeInIntro controllers (reveal on view / scroll + failsafe)
  const bannerRevealChecks = [];
  let checkScrollRevealInView = null;
  let scrollRevealObserver = null;
  const pendingSrMap = new Map();

  function revealScrollItem(el, delayMs) {
    if (!el || el.dataset.srDone === "1") return;
    const meta = pendingSrMap.get(el) || { isHeader: false };
    pendingSrMap.delete(el);
    el.dataset.srDone = "1";
    if (scrollRevealObserver) {
      try {
        scrollRevealObserver.unobserve(el);
      } catch (e) {}
    }

    if (!el.classList.contains("sr-pending")) {
      return;
    }

    const d = Math.max(0, Math.min(340, Math.round(delayMs || 0)));
    el.style.setProperty("--sr-delay", `${d}ms`);
    el.classList.remove("sr-pending");
    el.classList.add("sr-in");

    const dur = meta.isHeader ? 460 : 560;
    setTimeout(() => {
      el.classList.remove("sr-item", "sr-header", "sr-in");
      el.style.removeProperty("--sr-delay");
    }, d + dur + 120);
  }

  function revealScrollBatch(items) {
    if (!items || !items.length) return;
    const groups = new Map();
    items.forEach((el) => {
      const meta = pendingSrMap.get(el);
      if (!meta) return;
      const gKey = meta.groupId || "single";
      if (!groups.has(gKey)) groups.set(gKey, []);
      groups.get(gKey).push({ el, meta });
    });

    groups.forEach((arr) => {
      arr.sort((a, b) => a.meta.order - b.meta.order);
      arr.forEach((entry, idx) => {
        const delay = entry.meta.fixedDelay !== null
          ? entry.meta.fixedDelay
          : (entry.meta.baseDelay + idx * entry.meta.staggerMs);
        revealScrollItem(entry.el, delay);
      });
    });
  }

  function initScrollReveal() {
    let groupSeq = 0;
    const registerGroup = (nodeList, opts) => {
      const cfg = opts || {};
      const gid = "grp_" + (++groupSeq);
      const staggerMs = cfg.staggerMs || 0;
      const baseDelay = cfg.baseDelay || 0;
      const isHeader = Boolean(cfg.isHeader);
      const fixedDelays = Array.isArray(cfg.fixedDelays) ? cfg.fixedDelays : null;

      Array.from(nodeList || []).forEach((el, idx) => {
        if (!el || el.hidden || el.closest("[hidden]") || el.dataset.srDone === "1") return;
        const fixedDelay = fixedDelays ? (fixedDelays[idx] ?? baseDelay) : null;
        pendingSrMap.set(el, {
          groupId: gid,
          isHeader: isHeader,
          staggerMs: staggerMs,
          baseDelay: baseDelay,
          fixedDelay: fixedDelay,
          order: idx
        });
      });
    };

    const qAll = (sel) => document.querySelectorAll(sel);

    // Group registrations mirrored from Duole Pickleball animation choreography:
    // 1) Crisp headers (~440ms subtle overshoot), 2) Grouped body/visual columns (~540ms ease-out), 3) Staggered cards (75-80ms/card, once: true)
    registerGroup(
      [
        document.querySelector("#configurator .hero-brand-pill"),
        document.querySelector("#configurator .hero-title")
      ],
      { isHeader: true, fixedDelays: [0, 45] }
    );
    registerGroup(
      [
        document.querySelector("#configurator .hero-desc"),
        document.querySelector("#configurator .hero-highlights"),
        document.querySelector("#configurator .hero-actions"),
        document.querySelector("#configurator .hero-trust-row"),
        document.querySelector("#configurator .showcase-col")
      ],
      { fixedDelays: [70, 110, 155, 195, 105] }
    );

    registerGroup(qAll("#size-guide .size-header-block"), { isHeader: true });
    registerGroup(
      [
        document.querySelector("#size-guide .size-table-card"),
        document.querySelector("#size-guide .size-guide-bar"),
        document.querySelector("#size-guide .quick-size-helper")
      ],
      { staggerMs: 65 }
    );
    registerGroup(qAll("#size-guide .contact-divider"), { isHeader: true });
    registerGroup(qAll("#size-guide .contact-cell"), { staggerMs: 75 });

    registerGroup(qAll("#specs .specs-header"), { isHeader: true });
    registerGroup(qAll("#specs-grid .feature-card"), { staggerMs: 80 });

    registerGroup(qAll("#lookbook .section-heading"), { isHeader: true });
    registerGroup(qAll("#lookbook-grid .lookbook-item"), { staggerMs: 75 });
    registerGroup(qAll("#lookbook .mobile-order-jump-wrap"), { baseDelay: 40 });

    registerGroup(
      [
        document.querySelector("#order-section .order-brand-row"),
        document.querySelector("#order-section .order-summary-panel > h2"),
        document.querySelector("#order-section .order-summary-panel > p")
      ],
      { isHeader: true, staggerMs: 50 }
    );
    registerGroup(
      [
        document.querySelector("#order-section .selected-preview-card"),
        document.querySelector("#order-section .order-guarantees"),
        document.querySelector("#order-section .order-form-card")
      ],
      { fixedDelays: [70, 125, 110] }
    );
    registerGroup(qAll(".site-footer .footer-grid > div"), { staggerMs: 75 });

    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const armList = [];
    Array.from(pendingSrMap.keys()).forEach((el) => {
      const rect = el.getBoundingClientRect();
      // Reveal immediately if already inside or above initial viewport (or on QR restore reload)
      if (rect.top <= vh * 0.94 || hasRestoredPendingQr) {
        pendingSrMap.delete(el);
        el.dataset.srDone = "1";
        return;
      }
      const meta = pendingSrMap.get(el);
      el.classList.add("sr-item", "sr-pending");
      if (meta && meta.isHeader) {
        el.classList.add("sr-header");
      }
      armList.push(el);
    });

    checkScrollRevealInView = function () {
      if (pendingSrMap.size === 0) return;
      const curVh = window.innerHeight || document.documentElement.clientHeight || 800;
      const ready = [];
      pendingSrMap.forEach((_, el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= curVh * 0.94) {
          ready.push(el);
        }
      });
      if (ready.length > 0) {
        revealScrollBatch(ready);
      }
    };

    if (!armList.length) return;

    if ("IntersectionObserver" in window) {
      scrollRevealObserver = new IntersectionObserver(
        (entries) => {
          const hit = [];
          entries.forEach((entry) => {
            if (entry.isIntersecting && pendingSrMap.has(entry.target)) {
              hit.push(entry.target);
            }
          });
          if (hit.length > 0) {
            revealScrollBatch(hit);
          }
        },
        { threshold: 0.05, rootMargin: "0px 0px -6% 0px" }
      );
      armList.forEach((el) => scrollRevealObserver.observe(el));
    } else {
      armList.forEach((el) => {
        pendingSrMap.delete(el);
        el.classList.remove("sr-item", "sr-header", "sr-pending");
        el.dataset.srDone = "1";
      });
    }
  }
  function initBannerStageReveal(stageId, imgSelector) {
    const stage = document.getElementById(stageId);
    const img = stage ? stage.querySelector(imgSelector) : null;
    if (!stage || !img || stage.hidden) return;

    let revealed = false;
    let observer = null;

    function triggerReveal() {
      if (revealed) return;
      revealed = true;
      stage.classList.remove("is-b2-pending");
      stage.classList.add("is-b2-revealed");
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      setTimeout(() => {
        stage.classList.add("is-intro-done");
        img.style.opacity = "1";
        img.style.visibility = "visible";
      }, 1250);
    }

    function isNearViewport() {
      const rect = stage.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      return rect.top <= vh * 0.92;
    }

    bannerRevealChecks.push(() => {
      if (!revealed && isNearViewport()) {
        triggerReveal();
      }
    });

    if (isNearViewport()) {
      // Already visible at initial load (e.g. mobile short screens) -> stagger right behind Banner 1
      stage.classList.add("is-b2-pending");
      setTimeout(triggerReveal, 240);
    } else {
      stage.classList.add("is-b2-pending");
      if ("IntersectionObserver" in window) {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              triggerReveal();
            }
          },
          { threshold: 0.06 }
        );
        observer.observe(stage);
      }
    }
  }

  function syncBannerRatioFromDom() {
    const bImg = document.getElementById("hero-banner-img");
    if (!bImg || !bImg.naturalWidth || !bImg.naturalHeight) return;
    const ratio = bImg.naturalWidth / bImg.naturalHeight;
    if (Number.isFinite(ratio) && ratio > 0.3 && ratio < 6) {
      document.documentElement.style.setProperty("--banner1-ratio", String(ratio));
    }
  }

  function finishReveal() {
    if (window.__phitenHydrateTimer) {
      clearTimeout(window.__phitenHydrateTimer);
      window.__phitenHydrateTimer = null;
    }
    syncBannerRatioFromDom();
    document.documentElement.classList.remove("phiten-hydrating");
    initBannerIntro();
    initBannerStageReveal("banner-1-5", ".banner-15-img");
    initBannerStageReveal("banner-2", ".banner-2-img");
    initScrollReveal();
    updateScrollWidgets();
    const pendingQrTarget = getQrViewScrollTarget();
    if (hasRestoredPendingQr && pendingQrTarget) {
      setTimeout(() => {
        smoothScrollToElement(pendingQrTarget);
      }, 120);
    }
  }

  function waitForCriticalImagesAndReveal() {
    const candidates = [];
    const b1 = document.getElementById("hero-banner-img");
    if (b1 && !b1.hidden && b1.getAttribute("src")) candidates.push(b1);
    const shirtImg = document.getElementById("hero-shirt-img");
    if (shirtImg && !shirtImg.hidden && shirtImg.getAttribute("src")) candidates.push(shirtImg);
    document.querySelectorAll(".pill-logo-color, .floating-brand img, .banner-15-img, .banner-2-img").forEach((im) => {
      if (im && !im.hidden && im.getAttribute("src")) candidates.push(im);
    });

    const pending = candidates.map((img) => {
      const waitLoad = img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            const done = () => resolve();
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
          });
      return waitLoad.then(() => {
        if (typeof img.decode === "function") {
          return img.decode().catch(() => {});
        }
      });
    });

    if (!pending.length) {
      finishReveal();
      return;
    }

    Promise.race([
      Promise.all(pending),
      new Promise((resolve) => setTimeout(resolve, 1400))
    ]).then(finishReveal);
  }

  async function hydrateAndBoot() {
    if (!WP_CFG && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
      try {
        const p =
          window.__phitenContentPromise ||
          fetch("api.php?action=get_content", { cache: "no-store" }).then((r) => {
            if (!r.ok) return null;
            const ct = (r.headers.get("content-type") || "").toLowerCase();
            return ct.indexOf("json") >= 0 ? r.json() : null;
          });
        const json = await Promise.race([
          p,
          new Promise((resolve) => setTimeout(() => resolve(null), 1400))
        ]);
        if (json && json.success && json.data && typeof json.data === "object") {
          content = deepMerge(content, migrateLegacyStrings(json.data));
        }
      } catch (e) {}
    }

    renderAllContent();
    restorePendingQrIfActive();
    waitForCriticalImagesAndReveal();
  }

  hydrateAndBoot();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootPhitenLanding, { once: true });
  } else {
    bootPhitenLanding();
  }
})();
