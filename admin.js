(function () {
  const CONTENT_STORAGE_KEY = "phiten_lp_content_v2";
  const ORDERS_STORAGE_KEY = "phiten_lp_orders_v2";
  const TAB_AUTH_KEY = "phiten_admin_tab_auth_v1";
  const TAB_UNLOADED_KEY = "phiten_admin_tab_unloaded_v1";
  const TAB_INSTANCE_ID = Math.random().toString(36).slice(2) + "_" + Date.now();
  const adminTabChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("phiten_admin_tabs_v1") : null;

  function getNavigationType() {
    try {
      const entries = performance.getEntriesByType ? performance.getEntriesByType("navigation") : [];
      if (entries && entries[0] && entries[0].type) return entries[0].type;
    } catch (e) {}
    return "navigate";
  }

  function hasValidTabSession() {
    try {
      if (sessionStorage.getItem(TAB_AUTH_KEY) !== "1") return false;
      const wasUnloaded = sessionStorage.getItem(TAB_UNLOADED_KEY) === "1";
      const navType = getNavigationType();
      if (wasUnloaded && navType !== "reload") {
        return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function markTabAuthenticated() {
    try {
      sessionStorage.setItem(TAB_AUTH_KEY, "1");
      sessionStorage.removeItem(TAB_UNLOADED_KEY);
    } catch (e) {}
  }

  function clearTabAuthState() {
    try {
      sessionStorage.removeItem(TAB_AUTH_KEY);
      sessionStorage.removeItem(TAB_UNLOADED_KEY);
    } catch (e) {}
  }

  let phpMode = false;
  let isAuthenticated = false;
  let csrfToken = "";
  let content = cloneObj(window.PHITEN_DEFAULT_CONTENT || {});
  let orders = [];
  let serverMedia = { uploads: [], builtins: [] };
  let pickerCallback = null;

  function apiFetch(url, options) {
    const opts = Object.assign({ credentials: "same-origin" }, options || {});
    const headers = Object.assign({}, opts.headers || {});
    const method = String(opts.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD" && csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }
    opts.headers = headers;
    return fetch(url, opts);
  }

  const SYSTEM_IMAGE_SLOTS = [
    { key: "banner1", label: "Banner chính đầu trang", sub: "Ảnh nền trên cùng màn hình đầu tiên", dark: false },
    { key: "banner15", label: "Banner phụ dưới nút lướt xuống (Banner 1.5)", sub: "Hiển thị ngay dưới dòng Lướt xuống để nhận thêm thông tin", dark: false },
    { key: "banner2", label: "Banner thứ 2", sub: "Ảnh 5 màu áo & mặt sau Coming Soon", dark: false },
    { key: "arrowDown", label: "Icon mũi tên lướt xuống", sub: "Hiển thị dưới dòng gợi ý cuộn", dark: false },
    { key: "logoColor", label: "Logo chính hãng (Xanh đen)", sub: "Menu nổi, Pill đầu trang & Tem tiêu chuẩn", dark: false },
    { key: "logoWhite", label: "Logo trắng (Footer)", sub: "Hiển thị trên nền xanh đậm cuối trang", dark: true },
    { key: "iconBlue", label: "Icon Phiten Xanh", sub: "Icon tab trình duyệt, Lookbook & thanh Mobile", dark: false },
    { key: "iconWhite", label: "Icon Phiten Trắng", sub: "Biểu tượng badge Form Đặt hàng & Footer", dark: true },
    { key: "iconZalo", label: "Icon Zalo OA", sub: "Hiển thị tại mục Liên hệ & Footer", dark: false }
  ];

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

  function resolveAdminAssetSrc(val) {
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
    return "assets/" + s.replace(/^assets\//i, "");
  }

  function formatFileSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
    return (n / (1024 * 1024)).toFixed(2) + " MB";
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

  function getByPath(obj, path) {
    return path.split(".").reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }

  function setByPath(obj, path, value) {
    const parts = path.split(".");
    let curr = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!curr[parts[i]] || typeof curr[parts[i]] !== "object") {
        curr[parts[i]] = {};
      }
      curr = curr[parts[i]];
    }
    curr[parts[parts.length - 1]] = value;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatVND(amount) {
    return Number(amount || 0).toLocaleString("vi-VN") + "đ";
  }

  function formatDateTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("vi-VN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function showAdminWorkspace() {
    document.getElementById("admin-auth-gate").hidden = true;
    document.getElementById("admin-header").hidden = false;
    document.getElementById("admin-main").hidden = false;
  }

  function showLoginGate(errorMsg) {
    isAuthenticated = false;
    orders = [];
    const tbody = document.getElementById("orders-tbody");
    if (tbody) tbody.innerHTML = "";
    document.getElementById("admin-header").hidden = true;
    document.getElementById("admin-main").hidden = true;
    document.getElementById("admin-auth-gate").hidden = false;
    const errEl = document.getElementById("admin-login-error");
    if (errEl) {
      if (errorMsg) {
        errEl.textContent = errorMsg;
        errEl.hidden = false;
      } else {
        errEl.hidden = true;
      }
    }
  }

  // Detect PHP server vs Local Browser mode & enforce Authentication Gate
  async function initStorage() {
    const badge = document.getElementById("storage-mode-badge");
    const notice = document.getElementById("mode-notice");
    const phpPassCard = document.getElementById("php-password-card");

    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      try {
        const keepTabAlive = hasValidTabSession();
        const pingUrl = keepTabAlive ? "api.php?action=ping&tab_alive=1" : "api.php?action=ping";
        const res = await apiFetch(pingUrl);
        if (res.ok) {
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (ct.indexOf("json") >= 0) {
            const json = await res.json();
            if (json && json.mode === "php") {
              phpMode = true;
              badge.textContent = "Server PHP (Hostinger / Live)";
              badge.classList.add("php-active");
              notice.innerHTML =
                "<strong>Đã kết nối Server PHP (<code>api.php</code>):</strong> Xác thực bằng biến môi trường <code>.env</code>, session Cookie (<code>HttpOnly; Secure; SameSite=Strict</code>), chống brute-force và tự động đăng xuất khi đóng tab.";

              if (!json.authenticated) {
                clearTabAuthState();
                if (json.configured === false) {
                  showLoginGate("Chưa cấu hình biến môi trường xác thực (.env) trên máy chủ.");
                } else {
                  showLoginGate();
                }
                return;
              }
              if (!keepTabAlive) {
                clearTabAuthState();
                try {
                  await apiFetch("api.php?action=logout", { method: "POST" });
                } catch (e) {}
                showLoginGate();
                return;
              }
              markTabAuthenticated();
              csrfToken = json.csrfToken || "";
              isAuthenticated = true;
              await loadFromPhp();
              showAdminWorkspace();
              return;
            }
          }
        }
      } catch (e) {
        // Backend PHP unavailable
      }
    }

    // Security policy: never authenticate client-side without PHP backend
    phpMode = false;
    isAuthenticated = false;
    csrfToken = "";
    if (phpPassCard) phpPassCard.hidden = true;
    badge.textContent = "Chưa kết nối PHP Backend";
    showLoginGate(
      window.location.protocol === "file:"
        ? "Không thể đăng nhập khi mở qua file://. Vui lòng chạy trên máy chủ PHP và cấu hình biến môi trường (.env)."
        : "Không kết nối được máy chủ xác thực backend (api.php). Vui lòng chạy trên PHP server với cấu hình .env."
    );
  }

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

  function migrateLegacyStrings(obj) {
    if (!obj || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) return obj.map((item) => migrateLegacyStrings(item));
    const out = Object.assign({}, obj);
    Object.keys(out).forEach((k) => {
      const v = out[k];
      if (typeof v === "string") {
        if (Object.prototype.hasOwnProperty.call(LEGACY_TEXT_MAP, v)) {
          out[k] = LEGACY_TEXT_MAP[v];
        } else if (k === "subtitle" && /pre-order|giảm ngay 10%|từ 3 áo/i.test(v)) {
          out[k] = "Chọn màu áo, size và số lượng bên dưới để đặt hàng ngay Phiten Active Tee Spring 2027.";
        } else if (k === "description" && /Đặt trước \(Pre-order\)/i.test(v)) {
          out[k] = "Đặt hàng ngay Áo thun thể thao Phiten Active Tee Spring 2027 với 5 sắc màu năng lượng: Deep Navy, Aqua Splash, Pistachio Green, Pop Pink, Energy Orange.";
        }
      } else if (v && typeof v === "object") {
        out[k] = migrateLegacyStrings(v);
      }
    });
    return out;
  }

  function loadFromLocal() {
    try {
      const savedContent = migrateLegacyStrings(JSON.parse(localStorage.getItem(CONTENT_STORAGE_KEY) || "{}"));
      content = deepMerge(cloneObj(window.PHITEN_DEFAULT_CONTENT || {}), savedContent);
    } catch (e) {
      content = cloneObj(window.PHITEN_DEFAULT_CONTENT || {});
    }
    try {
      orders = JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) || "[]");
    } catch (e) {
      orders = [];
    }
    renderEditor();
    renderImageManager();
    renderOrders();
    renderInventoryManager();
  }

  async function refreshPhpMedia() {
    if (!phpMode) return;
    try {
      const res = await apiFetch("api.php?action=list_media");
      if (res.ok) {
        const j = await res.json();
        if (j && j.success) {
          serverMedia = {
            uploads: Array.isArray(j.uploads) ? j.uploads : [],
            builtins: Array.isArray(j.builtins) ? j.builtins : []
          };
        }
      }
    } catch (e) {}
  }

  async function loadFromPhp() {
    try {
      const [cRes, oRes] = await Promise.all([
        apiFetch("api.php?action=get_content"),
        apiFetch("api.php?action=get_orders")
      ]);
      const cJson = await cRes.json();
      const oJson = await oRes.json();
      if (cJson && cJson.success && cJson.data) {
        content = deepMerge(cloneObj(window.PHITEN_DEFAULT_CONTENT || {}), migrateLegacyStrings(cJson.data));
      }
      if (oJson && oJson.success && Array.isArray(oJson.data)) {
        orders = oJson.data;
      }
      await refreshPhpMedia();
      await refreshNotificationSettings();
      await refreshHeadScripts();
    } catch (e) {
      // ignore
    }
    renderEditor();
    renderImageManager();
    renderOrders();
    renderInventoryManager();
  }

  // Tabs (keep text, image & inventory edits intact when switching tabs)
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const currentPanel = document.querySelector(".tab-panel.active");
      if (currentPanel && currentPanel.id === "tab-content" && btn.dataset.tab !== "tab-content") {
        content = collectEditorContent();
        renderImageManager();
        renderInventoryManager();
      } else if (currentPanel && currentPanel.id === "tab-images" && btn.dataset.tab !== "tab-images") {
        syncImageManagerInputsToContent();
        renderEditor();
      } else if (currentPanel && currentPanel.id === "tab-inventory" && btn.dataset.tab !== "tab-inventory") {
        syncInventoryInputsToContent();
      }
      document.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });

  // Render Dynamic Editor Sections
  function renderEditor() {
    // Simple scalar fields
    document.querySelectorAll("[data-path]").forEach((input) => {
      const val = getByPath(content, input.dataset.path);
      input.value = val !== undefined && val !== null ? String(val) : "";
    });

    // 5 Colors editor
    const colorsWrap = document.getElementById("colors-editor-wrap");
    if (colorsWrap) {
      colorsWrap.innerHTML = (content.colors || [])
        .map(
          (c, idx) => `
          <div class="sub-box">
            <div class="sub-box-title">
              <span class="dot-mini" style="background:${escapeHtml(c.hex)}"></span>
              <span>Màu ${idx + 1} (${escapeHtml(c.key)})</span>
            </div>
            <div class="grid-3">
              <label class="field">
                <span>Tên màu hiển thị</span>
                <input type="text" data-color-idx="${idx}" data-color-field="name" value="${escapeHtml(c.name)}" />
              </label>
              <label class="field">
                <span>Nhãn cá tính (Energy)</span>
                <input type="text" data-color-idx="${idx}" data-color-field="energy" value="${escapeHtml(c.energy)}" />
              </label>
              <label class="field">
                <span>Mô tả ngắn</span>
                <input type="text" data-color-idx="${idx}" data-color-field="desc" value="${escapeHtml(c.desc)}" />
              </label>
            </div>
          </div>
        `
        )
        .join("");
    }

    // Size Table Rows editor
    const sizeTbody = document.getElementById("size-editor-tbody");
    if (sizeTbody) {
      sizeTbody.innerHTML = (content.sizeGuide.rows || [])
        .map(
          (r, idx) => `
          <tr>
            <td><input type="text" data-size-idx="${idx}" data-size-field="size" value="${escapeHtml(r.size)}" /></td>
            <td><input type="text" data-size-idx="${idx}" data-size-field="length" value="${escapeHtml(r.length)}" /></td>
            <td><input type="text" data-size-idx="${idx}" data-size-field="chest" value="${escapeHtml(r.chest)}" /></td>
            <td><input type="text" data-size-idx="${idx}" data-size-field="men" value="${escapeHtml(r.men)}" /></td>
            <td><input type="text" data-size-idx="${idx}" data-size-field="women" value="${escapeHtml(r.women)}" /></td>
          </tr>
        `
        )
        .join("");
    }

    // Specs Cards editor
    const specsWrap = document.getElementById("specs-editor-wrap");
    if (specsWrap) {
      specsWrap.innerHTML = (content.specs.cards || [])
        .map(
          (card, idx) => `
          <div class="sub-box">
            <div class="sub-box-title">Thẻ tiêu chuẩn ${escapeHtml(card.num)}</div>
            <label class="field">
              <span>Tiêu đề</span>
              <input type="text" data-spec-idx="${idx}" data-spec-field="title" value="${escapeHtml(card.title)}" />
            </label>
            <label class="field">
              <span>Nội dung</span>
              <textarea rows="2" data-spec-idx="${idx}" data-spec-field="desc">${escapeHtml(card.desc)}</textarea>
            </label>
          </div>
        `
        )
        .join("");
    }

    // Lookbook editor
    const lookbookWrap = document.getElementById("lookbook-editor-wrap");
    if (lookbookWrap) {
      lookbookWrap.innerHTML = (content.lookbook.items || [])
        .map(
          (item, idx) => `
          <div class="sub-box">
            <div class="sub-box-title">Ảnh người mặc: ${escapeHtml(item.tag)}</div>
            <label class="field">
              <span>Nhãn màu trên ảnh</span>
              <input type="text" data-look-idx="${idx}" data-look-field="tag" value="${escapeHtml(item.tag)}" />
            </label>
            <label class="field">
              <span>Chú thích hiển thị</span>
              <input type="text" data-look-idx="${idx}" data-look-field="caption" value="${escapeHtml(item.caption)}" />
            </label>
          </div>
        `
        )
        .join("");
    }
  }

  function collectEditorContent() {
    const updated = cloneObj(content);

    document.querySelectorAll("[data-path]").forEach((input) => {
      const path = input.dataset.path;
      let val = input.value;
      if (input.type === "number") {
        val = Number(val) || 0;
      }
      setByPath(updated, path, val);
    });

    document.querySelectorAll("[data-color-idx]").forEach((input) => {
      const idx = Number(input.dataset.colorIdx);
      const field = input.dataset.colorField;
      if (updated.colors[idx]) updated.colors[idx][field] = input.value;
    });

    document.querySelectorAll("[data-size-idx]").forEach((input) => {
      const idx = Number(input.dataset.sizeIdx);
      const field = input.dataset.sizeField;
      if (updated.sizeGuide.rows[idx]) updated.sizeGuide.rows[idx][field] = input.value;
    });

    document.querySelectorAll("[data-spec-idx]").forEach((input) => {
      const idx = Number(input.dataset.specIdx);
      const field = input.dataset.specField;
      if (updated.specs.cards[idx]) updated.specs.cards[idx][field] = input.value;
    });

    document.querySelectorAll("[data-look-idx]").forEach((input) => {
      const idx = Number(input.dataset.lookIdx);
      const field = input.dataset.lookField;
      if (updated.lookbook.items[idx]) updated.lookbook.items[idx][field] = input.value;
    });

    return updated;
  }

  function showToast(msg, targetId) {
    const el = document.getElementById(targetId || "content-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    setTimeout(() => {
      el.hidden = true;
    }, 4500);
  }

  async function saveContent(newContent, toastId, customMsg) {
    content = newContent;
    let ok = true;
    if (phpMode) {
      const res = await apiFetch("api.php?action=save_content", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(content)
      });
      const json = await res.json();
      if (json && json.success) {
        showToast(customMsg || "Đã lưu thay đổi lên Server PHP! Khách truy cập Landing Page sẽ thấy nội dung mới ngay.", toastId);
      } else {
        ok = false;
        showToast("Lỗi khi lưu lên Server PHP.", toastId);
      }
    } else {
      try {
        localStorage.setItem(CONTENT_STORAGE_KEY, JSON.stringify(content));
        showToast(customMsg || "Đã lưu thay đổi vào trình duyệt! Hãy mở hoặc tải lại index.html trên cùng máy chủ để xem ngay.", toastId);
      } catch (err) {
        ok = false;
        showToast("Ảnh hoặc dữ liệu quá lớn so với bộ nhớ trình duyệt (localStorage). Hãy dùng ảnh nhẹ hơn hoặc chạy qua Hostinger PHP.", toastId);
      }
    }
    renderEditor();
    renderImageManager();
    renderOrders();
    renderInventoryManager();
    return ok;
  }

  document.getElementById("btn-save-content").addEventListener("click", () => {
    saveContent(collectEditorContent());
  });

  document.getElementById("btn-reset-content").addEventListener("click", () => {
    if (!confirm("Khôi phục toàn bộ nội dung văn bản về mặc định ban đầu?")) return;
    const defaults = cloneObj(window.PHITEN_DEFAULT_CONTENT || {});
    if (!phpMode) localStorage.removeItem(CONTENT_STORAGE_KEY);
    saveContent(defaults);
  });

  document.getElementById("btn-download-js").addEventListener("click", () => {
    const current = collectEditorContent();
    const jsSource = "window.PHITEN_DEFAULT_CONTENT = " + JSON.stringify(current, null, 2) + ";\n";
    triggerDownload("default-content.js", jsSource, "application/javascript;charset=utf-8");
    showToast("Đã tải file default-content.js — hãy chép file này vào thư mục data/ để lưu cố định vào mã nguồn.");
  });

  // =========================================================================
  // TAB 2: IMAGE & MEDIA MANAGER (Upload, Replace, Delete, Restore Defaults)
  // =========================================================================

  function fileToOptimizedDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
      reader.onload = () => {
        const rawUrl = String(reader.result || "");
        if (!/^data:image\/(png|jpeg|jpg|webp)/i.test(rawUrl) || file.size < 180000) {
          resolve(rawUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 1400;
          let w = img.naturalWidth || 800;
          let h = img.naturalHeight || 800;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          const isPng = /image\/png/i.test(file.type);
          const outUrl = isPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.84);
          resolve(outUrl.length < rawUrl.length ? outUrl : rawUrl);
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadImageFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      throw new Error("Vui lòng chọn đúng file hình ảnh (JPG, PNG, WEBP, SVG...).");
    }
    if (phpMode) {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiFetch("api.php?action=upload_image", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json || !json.success || !json.item) {
        throw new Error((json && json.message) || "Upload ảnh thất bại trên server PHP.");
      }
      await refreshPhpMedia();
      await refreshNotificationSettings();
      await refreshHeadScripts();
      return json.item;
    }

    const dataUrl = await fileToOptimizedDataUrl(file);
    if (!Array.isArray(content.uploadedMedia)) content.uploadedMedia = [];
    const item = {
      id: "up-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name: file.name,
      path: dataUrl,
      url: dataUrl,
      size: dataUrl.length,
      createdAt: new Date().toISOString()
    };
    content.uploadedMedia.unshift(item);
    return item;
  }

  async function deleteUploadedMediaItem(mediaPath) {
    if (!confirm("Xóa ảnh này khỏi kho đã tải lên? Nếu có vị trí đang dùng ảnh này, vị trí đó cũng sẽ được gỡ ảnh.")) return;
    if (phpMode && String(mediaPath).indexOf("uploads/") === 0) {
      const res = await apiFetch("api.php?action=delete_media", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({ path: mediaPath })
      });
      const json = await res.json();
      if (!res.ok || !json || !json.success) {
        showToast((json && json.message) || "Không thể xóa file ảnh trên server.", "images-toast");
        return;
      }
      await refreshPhpMedia();
      await refreshNotificationSettings();
      await refreshHeadScripts();
    }

    if (Array.isArray(content.uploadedMedia)) {
      content.uploadedMedia = content.uploadedMedia.filter((m) => m.path !== mediaPath && m.url !== mediaPath && m.id !== mediaPath);
    }

    // Clear references to the deleted uploaded image
    if (content.images) {
      Object.keys(content.images).forEach((k) => {
        if (content.images[k] === mediaPath) content.images[k] = "";
      });
    }
    if (Array.isArray(content.colors)) {
      content.colors.forEach((c) => {
        if (c.frontImg === mediaPath) c.frontImg = "";
        if (c.backImg === mediaPath) c.backImg = "";
      });
    }
    if (content.lookbook && Array.isArray(content.lookbook.items)) {
      content.lookbook.items = content.lookbook.items.filter((it) => it.img !== mediaPath);
    }

    await saveContent(content, "images-toast", "Đã xóa ảnh khỏi kho và cập nhật trang web!");
  }

  function getAllSelectableMedia() {
    const items = [];
    const seen = new Set();
    const uploaded = phpMode ? serverMedia.uploads : (Array.isArray(content.uploadedMedia) ? content.uploadedMedia : []);
    uploaded.forEach((m) => {
      if (m && m.path && !seen.has(m.path)) {
        seen.add(m.path);
        items.push({ name: m.name || "Ảnh tải lên", path: m.path, src: resolveAdminAssetSrc(m.path), group: "Đã tải lên" });
      }
    });

    const builtinNames =
      phpMode && serverMedia.builtins.length
        ? serverMedia.builtins.map((b) => b.path)
        : [
            "banner-1-wide.jpg",
            "banner-2.jpg",
            "arrow-down.png",
            "logo-color.png",
            "logo-white.png",
            "icon-blue.png",
            "icon-white.png",
            "icon-zalo.png",
            "shirt-navy-front.png",
            "shirt-navy-back.png",
            "shirt-aqua-front.png",
            "shirt-aqua-back.png",
            "shirt-green-front.png",
            "shirt-green-back.png",
            "shirt-orange-front.png",
            "shirt-orange-back.png",
            "shirt-pink-front.png",
            "shirt-pink-back.png",
            "model-navy.jpg",
            "model-aqua.jpg",
            "model-green.jpg",
            "model-pink.jpg",
            "model-orange.jpg"
          ];
    builtinNames.forEach((p) => {
      if (p && !seen.has(p)) {
        seen.add(p);
        items.push({ name: p, path: p, src: resolveAdminAssetSrc(p), group: "Ảnh gốc có sẵn" });
      }
    });
    return items;
  }

  function openMediaPicker(targetLabel, onPick) {
    pickerCallback = onPick;
    const modal = document.getElementById("media-picker-modal");
    const labelEl = document.getElementById("media-picker-target-label");
    const grid = document.getElementById("media-picker-grid");
    if (!modal || !grid) return;
    if (labelEl) labelEl.textContent = targetLabel || "Chọn ảnh từ kho";

    const list = getAllSelectableMedia();
    grid.innerHTML = list
      .map(
        (m, idx) => `
        <button type="button" class="picker-tile" data-pick-idx="${idx}">
          <div class="picker-tile-img">
            <img src="${escapeHtml(m.src)}" alt="${escapeHtml(m.name)}" />
          </div>
          <span class="picker-tile-name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</span>
          <small style="color:#64748b;font-size:10.5px">${escapeHtml(m.group)}</small>
        </button>
      `
      )
      .join("");

    grid.querySelectorAll("[data-pick-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = list[Number(btn.dataset.pickIdx)];
        modal.hidden = true;
        if (chosen && pickerCallback) {
          pickerCallback(chosen.path);
        }
        pickerCallback = null;
      });
    });

    modal.hidden = false;
  }

  function syncImageManagerInputsToContent() {
    if (!content.images || typeof content.images !== "object") {
      content.images = cloneObj((window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.images) || {});
    }
    document.querySelectorAll("[data-img-slot-input]").forEach((inp) => {
      const k = inp.dataset.imgSlotInput;
      if (k) content.images[k] = inp.value.trim();
    });
    document.querySelectorAll("[data-color-img-idx]").forEach((inp) => {
      const idx = Number(inp.dataset.colorImgIdx);
      const field = inp.dataset.colorImgField;
      if (content.colors && content.colors[idx] && field) {
        content.colors[idx][field] = inp.value.trim();
      }
    });
    document.querySelectorAll("[data-look-img-idx]").forEach((inp) => {
      const idx = Number(inp.dataset.lookImgIdx);
      const field = inp.dataset.lookImgField;
      if (content.lookbook && content.lookbook.items && content.lookbook.items[idx] && field) {
        content.lookbook.items[idx][field] = inp.value.trim();
      }
    });
  }

  function buildAssignOptionsHtml() {
    let html = '<option value="">-- Gán nhanh vào vị trí --</option>';
    SYSTEM_IMAGE_SLOTS.forEach((s) => {
      html += `<option value="slot:${s.key}">${escapeHtml(s.label)}</option>`;
    });
    (content.colors || []).forEach((c) => {
      html += `<option value="color:${escapeHtml(c.key)}:frontImg">Áo ${escapeHtml(c.name)} (Mặt trước)</option>`;
      html += `<option value="color:${escapeHtml(c.key)}:backImg">Áo ${escapeHtml(c.name)} (Mặt sau)</option>`;
      html += `<option value="color:${escapeHtml(c.key)}:orderImg">Áo ${escapeHtml(c.name)} (Ảnh 3D Đặt hàng)</option>`;
    });
    html += '<option value="lookbook:new">+ Thêm vào Ảnh Thực Tế (Lookbook)</option>';
    return html;
  }

  async function assignMediaPathToTarget(mediaPath, targetSpec) {
    if (!mediaPath || !targetSpec) return;
    if (!content.images) content.images = cloneObj((window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.images) || {});
    if (targetSpec.startsWith("slot:")) {
      const key = targetSpec.slice(5);
      content.images[key] = mediaPath;
    } else if (targetSpec.startsWith("color:")) {
      const parts = targetSpec.split(":");
      const ck = parts[1];
      const field = parts[2];
      const col = (content.colors || []).find((c) => c.key === ck);
      if (col && (field === "frontImg" || field === "backImg" || field === "orderImg")) col[field] = mediaPath;
    } else if (targetSpec === "lookbook:new") {
      if (!content.lookbook) content.lookbook = { items: [] };
      if (!Array.isArray(content.lookbook.items)) content.lookbook.items = [];
      content.lookbook.items.push({
        key: (content.colors && content.colors[0] && content.colors[0].key) || "navy",
        img: mediaPath,
        tag: "Phiten Active Tee",
        caption: "Hình ảnh thực tế sản phẩm Phiten Active Tee"
      });
    }
    await saveContent(content, "images-toast", "Đã áp dụng hình ảnh mới vào Landing Page!");
  }

  function renderImageManager() {
    if (!content.images) {
      content.images = cloneObj((window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.images) || {});
    }

    // 1. Uploaded Media Gallery
    const galleryGrid = document.getElementById("media-gallery-grid");
    if (galleryGrid) {
      const uploaded = phpMode
        ? serverMedia.uploads
        : Array.isArray(content.uploadedMedia)
        ? content.uploadedMedia
        : [];
      if (uploaded.length === 0) {
        galleryGrid.innerHTML =
          '<p class="media-empty-note">Chưa có ảnh mới nào được tải lên. Hãy chọn hoặc kéo thả ảnh vào khung phía trên.</p>';
      } else {
        const assignOpts = buildAssignOptionsHtml();
        galleryGrid.innerHTML = uploaded
          .map((m, idx) => {
            const src = resolveAdminAssetSrc(m.path);
            return `
              <div class="media-item-card">
                <div class="img-thumb-box is-compact">
                  <img src="${escapeHtml(src)}" alt="${escapeHtml(m.name)}" />
                </div>
                <div class="media-item-meta">
                  <div class="img-slot-title" title="${escapeHtml(m.name)}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(m.name)}</div>
                  <div class="img-slot-sub">${formatFileSize(m.size)}</div>
                </div>
                <div class="media-assign-row">
                  <select class="media-quick-assign" data-media-path="${escapeHtml(m.path)}">${assignOpts}</select>
                </div>
                <div class="img-actions-row">
                  <button type="button" class="btn btn-outline btn-xs" data-media-lookbook="${idx}">+ Vào Lookbook</button>
                  <button type="button" class="btn btn-xs btn-danger-outline" data-media-delete="${idx}">Xóa ảnh</button>
                </div>
              </div>
            `;
          })
          .join("");

        galleryGrid.querySelectorAll(".media-quick-assign").forEach((sel) => {
          sel.addEventListener("change", () => {
            if (!sel.value) return;
            assignMediaPathToTarget(sel.dataset.mediaPath, sel.value);
            sel.value = "";
          });
        });

        galleryGrid.querySelectorAll("[data-media-lookbook]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const m = uploaded[Number(btn.dataset.mediaLookbook)];
            if (m) assignMediaPathToTarget(m.path, "lookbook:new");
          });
        });

        galleryGrid.querySelectorAll("[data-media-delete]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const m = uploaded[Number(btn.dataset.mediaDelete)];
            if (m) deleteUploadedMediaItem(m.path);
          });
        });
      }
    }

    // 2. Fixed System Image Slots (Banners, Logos, Icons)
    const slotsGrid = document.getElementById("image-slots-grid");
    if (slotsGrid) {
      const defImages = (window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.images) || {};
      slotsGrid.innerHTML = SYSTEM_IMAGE_SLOTS.map((slot) => {
        const val = content.images[slot.key] !== undefined ? content.images[slot.key] : defImages[slot.key] || "";
        const src = resolveAdminAssetSrc(val);
        return `
          <div class="img-slot-card">
            <div class="img-slot-head">
              <div>
                <div class="img-slot-title">${escapeHtml(slot.label)}</div>
                <div class="img-slot-sub">${escapeHtml(slot.sub)}</div>
              </div>
            </div>
            <div class="img-thumb-box${slot.dark ? " is-dark-preview" : ""}">
              ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(slot.label)}" />` : '<span class="img-thumb-empty">Đã xóa / Đang ẩn</span>'}
            </div>
            <label class="field">
              <span>Đường dẫn / URL ảnh</span>
              <input type="text" data-img-slot-input="${escapeHtml(slot.key)}" value="${escapeHtml(val)}" placeholder="Để trống nếu muốn ẩn..." />
            </label>
            <div class="img-actions-row">
              <label class="btn btn-primary btn-xs file-btn">
                Thay thế (Upload)
                <input type="file" accept="image/*" hidden data-slot-upload="${escapeHtml(slot.key)}" />
              </label>
              <button type="button" class="btn btn-outline btn-xs" data-slot-pick="${escapeHtml(slot.key)}">Chọn từ kho</button>
              <button type="button" class="btn btn-xs btn-danger-outline" data-slot-clear="${escapeHtml(slot.key)}">Xóa ảnh</button>
              <button type="button" class="btn btn-outline btn-xs" data-slot-restore="${escapeHtml(slot.key)}">Mặc định</button>
            </div>
          </div>
        `;
      }).join("");

      slotsGrid.querySelectorAll("[data-slot-upload]").forEach((inp) => {
        inp.addEventListener("change", async () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          try {
            const uploadedItem = await uploadImageFile(f);
            content.images[inp.dataset.slotUpload] = uploadedItem.path;
            await saveContent(content, "images-toast", "Đã tải lên & thay thế ảnh thành công!");
          } catch (err) {
            showToast(err.message || "Lỗi tải ảnh lên.", "images-toast");
          }
          inp.value = "";
        });
      });

      slotsGrid.querySelectorAll("[data-slot-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.dataset.slotPick;
          const slotObj = SYSTEM_IMAGE_SLOTS.find((s) => s.key === key);
          openMediaPicker(`Chọn ảnh cho: ${slotObj ? slotObj.label : key}`, (path) => {
            content.images[key] = path;
            saveContent(content, "images-toast", "Đã cập nhật ảnh từ kho!");
          });
        });
      });

      slotsGrid.querySelectorAll("[data-slot-clear]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.dataset.slotClear;
          content.images[key] = "";
          saveContent(content, "images-toast", "Đã xóa/ẩn ảnh khỏi vị trí này!");
        });
      });

      slotsGrid.querySelectorAll("[data-slot-restore]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.dataset.slotRestore;
          content.images[key] = defImages[key] || "";
          saveContent(content, "images-toast", "Đã khôi phục ảnh mặc định ban đầu!");
        });
      });
    }

    // 3. 5 Shirt Colors Front, Back & 3D Order Preview Images
    const COLOR_IMAGE_SIDES = [
      { field: "frontImg", label: "Mặt trước", altSuffix: "mặt trước" },
      { field: "backImg", label: "Mặt sau", altSuffix: "mặt sau" },
      { field: "orderImg", label: "Ảnh 3D (Đặt hàng)", altSuffix: "ảnh 3D đặt hàng" }
    ];
    const SIDE_LABEL_MAP = {
      frontImg: "Mặt trước",
      backImg: "Mặt sau",
      orderImg: "Ảnh 3D (Đặt hàng)"
    };
    const colorImgGrid = document.getElementById("color-images-grid");
    if (colorImgGrid) {
      const defColors = (window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.colors) || [];
      colorImgGrid.innerHTML = (content.colors || [])
        .map((c, idx) => {
          const sidesHtml = COLOR_IMAGE_SIDES.map((s) => {
            const val = c[s.field] || "";
            const src = resolveAdminAssetSrc(val);
            return `
              <div class="color-side-box">
                <div class="img-slot-title">${escapeHtml(s.label)}</div>
                <div class="img-thumb-box is-compact">
                  ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(c.name)} ${escapeHtml(s.altSuffix)}" />` : '<span class="img-thumb-empty">Đã xóa</span>'}
                </div>
                <input type="text" data-color-img-idx="${idx}" data-color-img-field="${escapeHtml(s.field)}" value="${escapeHtml(val)}" placeholder="Chưa có ảnh..." />
                <div class="img-actions-row">
                  <label class="btn btn-primary btn-xs file-btn">
                    Thay thế
                    <input type="file" accept="image/*" hidden data-color-upload="${idx}:${escapeHtml(s.field)}" />
                  </label>
                  <button type="button" class="btn btn-outline btn-xs" data-color-pick="${idx}:${escapeHtml(s.field)}">Từ kho</button>
                  <button type="button" class="btn btn-xs btn-danger-outline" data-color-clear="${idx}:${escapeHtml(s.field)}">Xóa</button>
                  <button type="button" class="btn btn-outline btn-xs" data-color-restore="${idx}:${escapeHtml(s.field)}">Mặc định</button>
                </div>
              </div>
            `;
          }).join("");
          return `
            <div class="color-img-card">
              <div class="sub-box-title">
                <span class="dot-mini" style="background:${escapeHtml(c.hex)}"></span>
                <span>${escapeHtml(c.name)} (${escapeHtml(c.key)})</span>
              </div>
              <div class="color-img-sides">${sidesHtml}</div>
            </div>
          `;
        })
        .join("");

      colorImgGrid.querySelectorAll("[data-color-upload]").forEach((inp) => {
        inp.addEventListener("change", async () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const [idxStr, field] = inp.dataset.colorUpload.split(":");
          const idx = Number(idxStr);
          try {
            const uploadedItem = await uploadImageFile(f);
            if (content.colors[idx]) content.colors[idx][field] = uploadedItem.path;
            await saveContent(content, "images-toast", "Đã thay ảnh áo thành công!");
          } catch (err) {
            showToast(err.message || "Lỗi tải ảnh áo lên.", "images-toast");
          }
          inp.value = "";
        });
      });

      colorImgGrid.querySelectorAll("[data-color-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const [idxStr, field] = btn.dataset.colorPick.split(":");
          const idx = Number(idxStr);
          const col = content.colors[idx];
          const sideLabel = SIDE_LABEL_MAP[field] || field;
          openMediaPicker(`Chọn ảnh cho áo ${col ? col.name : ""} (${sideLabel})`, (path) => {
            if (content.colors[idx]) content.colors[idx][field] = path;
            saveContent(content, "images-toast", "Đã cập nhật ảnh áo!");
          });
        });
      });

      colorImgGrid.querySelectorAll("[data-color-clear]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const [idxStr, field] = btn.dataset.colorClear.split(":");
          const idx = Number(idxStr);
          if (content.colors[idx]) content.colors[idx][field] = "";
          saveContent(content, "images-toast", "Đã xóa ảnh khỏi góc nhìn này!");
        });
      });

      colorImgGrid.querySelectorAll("[data-color-restore]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const [idxStr, field] = btn.dataset.colorRestore.split(":");
          const idx = Number(idxStr);
          if (content.colors[idx] && defColors[idx]) {
            content.colors[idx][field] = defColors[idx][field] || "";
          }
          saveContent(content, "images-toast", "Đã khôi phục ảnh áo mặc định!");
        });
      });
    }

    // 4. Lookbook Images Manager (Add, Replace, Reorder, Delete)
    const lookGrid = document.getElementById("lookbook-images-grid");
    if (lookGrid) {
      const items = (content.lookbook && content.lookbook.items) || [];
      const colorOptionsHtml = (selectedKey) =>
        (content.colors || [])
          .map((c) => `<option value="${escapeHtml(c.key)}" ${c.key === selectedKey ? "selected" : ""}>${escapeHtml(c.name)}</option>`)
          .join("");

      if (items.length === 0) {
        lookGrid.innerHTML =
          '<p class="media-empty-note">Chưa có ảnh nào trong mục Hình Ảnh Thực Tế. Hãy bấm "+ Tải Lên & Thêm Vào Lookbook" hoặc "Khôi phục 5 ảnh mẫu".</p>';
      } else {
        lookGrid.innerHTML = items
          .map((item, idx) => {
            const src = resolveAdminAssetSrc(item.img);
            return `
              <div class="lookbook-img-card">
                <div class="img-slot-head">
                  <span class="img-slot-title">Ảnh Lookbook #${idx + 1}</span>
                  <div class="img-actions-row">
                    <button type="button" class="btn btn-outline btn-xs" data-look-move="${idx}:-1" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button type="button" class="btn btn-outline btn-xs" data-look-move="${idx}:1" ${idx === items.length - 1 ? "disabled" : ""}>↓</button>
                    <button type="button" class="btn btn-xs btn-danger-outline" data-look-remove="${idx}">Xóa thẻ ảnh</button>
                  </div>
                </div>
                <div class="img-thumb-box is-compact">
                  ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.tag)}" />` : '<span class="img-thumb-empty">Chưa có ảnh</span>'}
                </div>
                <div class="grid-2">
                  <label class="field">
                    <span>Liên kết màu áo</span>
                    <select data-look-img-idx="${idx}" data-look-img-field="key">${colorOptionsHtml(item.key)}</select>
                  </label>
                  <label class="field">
                    <span>Nhãn màu trên ảnh</span>
                    <input type="text" data-look-img-idx="${idx}" data-look-img-field="tag" value="${escapeHtml(item.tag || "")}" />
                  </label>
                </div>
                <label class="field">
                  <span>Chú thích hiển thị</span>
                  <input type="text" data-look-img-idx="${idx}" data-look-img-field="caption" value="${escapeHtml(item.caption || "")}" />
                </label>
                <label class="field">
                  <span>Đường dẫn / URL ảnh</span>
                  <input type="text" data-look-img-idx="${idx}" data-look-img-field="img" value="${escapeHtml(item.img || "")}" />
                </label>
                <div class="img-actions-row">
                  <label class="btn btn-primary btn-xs file-btn">
                    Thay thế (Upload)
                    <input type="file" accept="image/*" hidden data-look-upload="${idx}" />
                  </label>
                  <button type="button" class="btn btn-outline btn-xs" data-look-pick="${idx}">Chọn từ kho</button>
                </div>
              </div>
            `;
          })
          .join("");

        lookGrid.querySelectorAll("[data-look-upload]").forEach((inp) => {
          inp.addEventListener("change", async () => {
            const f = inp.files && inp.files[0];
            if (!f) return;
            const idx = Number(inp.dataset.lookUpload);
            try {
              const uploadedItem = await uploadImageFile(f);
              syncImageManagerInputsToContent();
              if (content.lookbook.items[idx]) content.lookbook.items[idx].img = uploadedItem.path;
              await saveContent(content, "images-toast", "Đã thay ảnh người mặc thành công!");
            } catch (err) {
              showToast(err.message || "Lỗi tải ảnh lên.", "images-toast");
            }
            inp.value = "";
          });
        });

        lookGrid.querySelectorAll("[data-look-pick]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.lookPick);
            openMediaPicker(`Chọn ảnh cho Lookbook #${idx + 1}`, (path) => {
              syncImageManagerInputsToContent();
              if (content.lookbook.items[idx]) content.lookbook.items[idx].img = path;
              saveContent(content, "images-toast", "Đã đổi ảnh Lookbook!");
            });
          });
        });

        lookGrid.querySelectorAll("[data-look-remove]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.lookRemove);
            syncImageManagerInputsToContent();
            content.lookbook.items.splice(idx, 1);
            saveContent(content, "images-toast", "Đã xóa ảnh khỏi Lookbook!");
          });
        });

        lookGrid.querySelectorAll("[data-look-move]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const [idxStr, stepStr] = btn.dataset.lookMove.split(":");
            const idx = Number(idxStr);
            const targetIdx = idx + Number(stepStr);
            syncImageManagerInputsToContent();
            const arr = content.lookbook.items;
            if (targetIdx >= 0 && targetIdx < arr.length) {
              const tmp = arr[idx];
              arr[idx] = arr[targetIdx];
              arr[targetIdx] = tmp;
              saveContent(content, "images-toast", "Đã thay đổi thứ tự ảnh Lookbook!");
            }
          });
        });
      }
    }
  }

  // Bind Image Manager Static Controls
  async function handleMultiMediaUpload(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    let count = 0;
    for (const file of files) {
      try {
        await uploadImageFile(file);
        count++;
      } catch (err) {
        showToast(err.message || "Có ảnh không tải lên được.", "images-toast");
      }
    }
    if (count > 0) {
      await saveContent(content, "images-toast", `Đã tải lên thành công ${count} ảnh vào Kho Ảnh!`);
    }
  }

  const multiUploadInput = document.getElementById("media-multi-upload");
  const dropUploadInput = document.getElementById("media-dropzone-upload");
  const dropZoneEl = document.getElementById("media-upload-dropzone");
  if (multiUploadInput) {
    multiUploadInput.addEventListener("change", () => {
      handleMultiMediaUpload(multiUploadInput.files);
      multiUploadInput.value = "";
    });
  }
  if (dropUploadInput) {
    dropUploadInput.addEventListener("change", () => {
      handleMultiMediaUpload(dropUploadInput.files);
      dropUploadInput.value = "";
    });
  }
  if (dropZoneEl) {
    dropZoneEl.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZoneEl.classList.add("is-dragover");
    });
    dropZoneEl.addEventListener("dragleave", () => dropZoneEl.classList.remove("is-dragover"));
    dropZoneEl.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZoneEl.classList.remove("is-dragover");
      if (e.dataTransfer && e.dataTransfer.files) {
        handleMultiMediaUpload(e.dataTransfer.files);
      }
    });
  }

  const addLookUploadBtn = document.getElementById("input-add-lookbook-upload");
  if (addLookUploadBtn) {
    addLookUploadBtn.addEventListener("change", async () => {
      const f = addLookUploadBtn.files && addLookUploadBtn.files[0];
      if (!f) return;
      try {
        const uploadedItem = await uploadImageFile(f);
        syncImageManagerInputsToContent();
        await assignMediaPathToTarget(uploadedItem.path, "lookbook:new");
      } catch (err) {
        showToast(err.message || "Lỗi thêm ảnh Lookbook.", "images-toast");
      }
      addLookUploadBtn.value = "";
    });
  }

  const resetLookbookBtn = document.getElementById("btn-reset-lookbook-images");
  if (resetLookbookBtn) {
    resetLookbookBtn.addEventListener("click", () => {
      if (!confirm("Khôi phục danh sách ảnh Lookbook về 5 ảnh mặc định?")) return;
      const defItems = (window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.lookbook && window.PHITEN_DEFAULT_CONTENT.lookbook.items) || [];
      if (!content.lookbook) content.lookbook = {};
      content.lookbook.items = cloneObj(defItems);
      saveContent(content, "images-toast", "Đã khôi phục 5 ảnh mẫu Lookbook!");
    });
  }

  const saveImagesBtn = document.getElementById("btn-save-images");
  if (saveImagesBtn) {
    saveImagesBtn.addEventListener("click", () => {
      syncImageManagerInputsToContent();
      saveContent(content, "images-toast", "Đã lưu toàn bộ cấu hình hình ảnh!");
    });
  }

  const resetImagesBtn = document.getElementById("btn-reset-images");
  if (resetImagesBtn) {
    resetImagesBtn.addEventListener("click", () => {
      if (!confirm("Khôi phục toàn bộ Banner, Logo, Ảnh 5 màu áo và Lookbook về mặc định?")) return;
      const def = window.PHITEN_DEFAULT_CONTENT || {};
      content.images = cloneObj(def.images || {});
      (content.colors || []).forEach((c, idx) => {
        if (def.colors && def.colors[idx]) {
          c.frontImg = def.colors[idx].frontImg;
          c.backImg = def.colors[idx].backImg;
          c.orderImg = def.colors[idx].orderImg;
        }
      });
      if (def.lookbook && Array.isArray(def.lookbook.items)) {
        if (!content.lookbook) content.lookbook = {};
        content.lookbook.items = cloneObj(def.lookbook.items);
      }
      saveContent(content, "images-toast", "Đã khôi phục toàn bộ hình ảnh về mặc định!");
    });
  }

  const pickerModalEl = document.getElementById("media-picker-modal");
  const pickerCloseBtn = document.getElementById("media-picker-close");
  if (pickerCloseBtn && pickerModalEl) {
    pickerCloseBtn.addEventListener("click", () => {
      pickerModalEl.hidden = true;
      pickerCallback = null;
    });
    pickerModalEl.addEventListener("click", (e) => {
      if (e.target === pickerModalEl) {
        pickerModalEl.hidden = true;
        pickerCallback = null;
      }
    });
  }

  // Render Orders Summary + Table
  function renderOrders() {
    const countBadge = document.getElementById("orders-tab-count");
    if (countBadge) countBadge.textContent = String(orders.length);

    // KPIs (ignoring 'Hủy' for revenue/shirt production counts)
    const activeOrders = orders.filter((o) => o.status !== "Hủy");
    let totalShirts = 0;
    let totalRev = 0;
    let newCount = 0;

    const colorCounts = {
      navy: 0,
      aqua: 0,
      green: 0,
      pink: 0,
      orange: 0
    };

    orders.forEach((o) => {
      if (o.status === "Mới" || o.status === "Khách chuyển khoản - Chờ kế toán xác nhận") newCount++;
    });

    activeOrders.forEach((o) => {
      const q = Number(o.qty) || 1;
      totalRev += Number(o.totalNumeric) || 0;
      if (Array.isArray(o.items) && o.items.length > 0) {
        o.items.forEach((it) => {
          const iq = Number(it.qty) || 0;
          if (it.colorKey === "combo5") {
            totalShirts += iq * 5;
            Object.keys(colorCounts).forEach((k) => {
              colorCounts[k] += iq;
            });
          } else {
            totalShirts += iq;
            if (colorCounts[it.colorKey] !== undefined) {
              colorCounts[it.colorKey] += iq;
            }
          }
        });
      } else if (o.colorKey === "combo5") {
        totalShirts += q * 5;
        Object.keys(colorCounts).forEach((k) => {
          colorCounts[k] += q;
        });
      } else {
        totalShirts += q;
        if (colorCounts[o.colorKey] !== undefined) {
          colorCounts[o.colorKey] += q;
        }
      }
    });

    document.getElementById("kpi-total-orders").textContent = String(orders.length);
    document.getElementById("kpi-total-shirts").textContent = String(totalShirts) + " áo";
    document.getElementById("kpi-total-revenue").textContent = formatVND(totalRev);
    document.getElementById("kpi-new-orders").textContent = String(newCount);

    const tallyGrid = document.getElementById("color-tally-grid");
    if (tallyGrid) {
      tallyGrid.innerHTML = (content.colors || [])
        .map(
          (c) => `
          <div class="tally-item">
            <span class="tally-left">
              <span class="dot-mini" style="background:${escapeHtml(c.hex)}"></span>
              <span>${escapeHtml(c.name)}</span>
            </span>
            <strong class="tally-count">${colorCounts[c.key] || 0}</strong>
          </div>
        `
        )
        .join("");
    }

    function normalizeOrderPaymentKey(o) {
      const pm = String((o && o.paymentMethod) || "cod").trim().toLowerCase();
      return pm === "qr_transfer" || pm === "qr" ? "qr_transfer" : "cod";
    }

    function getOrderPaymentLabel(o) {
      if (o && o.paymentMethodLabel) return String(o.paymentMethodLabel);
      return normalizeOrderPaymentKey(o) === "qr_transfer"
        ? "Chuyển khoản QR"
        : "COD (Thanh toán khi nhận hàng)";
    }

    const searchQ = (document.getElementById("order-search").value || "").trim().toLowerCase();
    const filterColor = document.getElementById("filter-color").value;
    const filterPaymentEl = document.getElementById("filter-payment");
    const filterPayment = filterPaymentEl ? filterPaymentEl.value : "all";
    const filterStatus = document.getElementById("filter-status").value;

    const filtered = orders.filter((o) => {
      if (filterColor !== "all") {
        const hasInItems = Array.isArray(o.items) && o.items.some((it) => it.colorKey === filterColor);
        if (o.colorKey !== filterColor && !hasInItems) return false;
      }
      if (filterPayment !== "all" && normalizeOrderPaymentKey(o) !== filterPayment) return false;
      if (filterStatus !== "all" && o.status !== filterStatus) return false;
      if (searchQ) {
        const hay = `${o.id} ${o.name} ${o.phone} ${o.email || ""} ${o.address} ${getOrderPaymentLabel(o)}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const tbody = document.getElementById("orders-tbody");
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">Chưa có đơn hàng nào khớp bộ lọc. Khi có khách đặt hàng từ Landing Page, đơn hàng sẽ hiển thị tại đây.</td></tr>`;
      return;
    }

    function formatVariantLines(o) {
      if (Array.isArray(o.items) && o.items.length > 0) {
        return o.items.map((it) => {
          const cname = it.colorName || it.colorKey || "";
          const sz = it.size || o.size || "L";
          const iq = Number(it.qty) || 1;
          return `${cname} - Size ${sz}: ${iq}`;
        });
      }
      return [`${o.colorName || o.colorKey || ""} - Size ${o.size || "L"}: ${Number(o.qty) || 1}`];
    }

    const statuses = [
      "Mới",
      "Khách chuyển khoản - Chờ kế toán xác nhận",
      "Đã xác nhận",
      "Đang giao",
      "Hoàn thành",
      "Hủy"
    ];
    tbody.innerHTML = filtered
      .map((o) => {
        const linesHtml = formatVariantLines(o)
          .map((line) => `<div><strong>${escapeHtml(line)}</strong></div>`)
          .join("");
        const pmKey = normalizeOrderPaymentKey(o);
        const isQrPay = pmKey === "qr_transfer";
        const payBadgeHtml = isQrPay
          ? `<span class="pay-badge pay-qr">Chuyển khoản QR</span>`
          : `<span class="pay-badge pay-cod">COD</span>`;
        const canQuickConfirm =
          o.status === "Mới" || o.status === "Khách chuyển khoản - Chờ kế toán xác nhận";
        const statusCls =
          o.status === "Khách chuyển khoản - Chờ kế toán xác nhận"
            ? " status-pending-qr"
            : o.status === "Đã xác nhận" || o.status === "Hoàn thành"
            ? " status-confirmed"
            : o.status === "Hủy"
            ? " status-cancelled"
            : "";
        const subNum = Number(o.subtotalNumeric) || 0;
        const shipNum = Number(o.shippingFee) || 0;
        const priceNoteHtml =
          shipNum > 0 && subNum > 0
            ? `<br/><small>Áo ${escapeHtml(formatVND(subNum))} + Ship ${escapeHtml(formatVND(shipNum))}</small>`
            : "";
        return `
        <tr>
          <td>
            <strong>${escapeHtml(o.id)}</strong><br/>
            <small>${escapeHtml(formatDateTime(o.createdAt))}</small>
          </td>
          <td>
            <strong>${escapeHtml(o.name)}</strong><br/>
            <span>${escapeHtml(o.phone)}</span>${o.email ? `<br/><small>${escapeHtml(o.email)}</small>` : ""}<br/>
            <small>${escapeHtml(o.address)}</small>
          </td>
          <td>${linesHtml}</td>
          <td><strong>${escapeHtml(o.qty)}</strong></td>
          <td><strong>${escapeHtml(o.totalText || formatVND(o.totalNumeric))}</strong>${priceNoteHtml}</td>
          <td>${payBadgeHtml}</td>
          <td>${escapeHtml(o.note || "—")}</td>
          <td>
            <div class="status-cell-wrap">
              <div class="status-full-pill${statusCls}">${escapeHtml(o.status)}</div>
              <select class="status-select${statusCls}" data-order-id="${escapeHtml(o.id)}">
                ${statuses
                  .map(
                    (s) =>
                      `<option value="${escapeHtml(s)}" ${o.status === s ? "selected" : ""}>${escapeHtml(s)}</option>`
                  )
                  .join("")}
              </select>
            </div>
          </td>
          <td>
            <div class="row-actions-cell">
              ${canQuickConfirm ? `<button type="button" class="btn btn-confirm-sm" data-confirm-id="${escapeHtml(o.id)}">&#10003; Đã xác nhận</button>` : ""}
              <button type="button" class="btn btn-danger-sm" data-delete-id="${escapeHtml(o.id)}">Xóa</button>
            </div>
          </td>
        </tr>
      `;
      })
      .join("");

    tbody.querySelectorAll(".status-select").forEach((sel) => {
      sel.addEventListener("change", () => updateOrderStatus(sel.dataset.orderId, sel.value));
    });

    tbody.querySelectorAll("[data-confirm-id]").forEach((btn) => {
      btn.addEventListener("click", () => updateOrderStatus(btn.dataset.confirmId, "Đã xác nhận"));
    });

    tbody.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", () => deleteOrder(btn.dataset.deleteId));
    });
  }

  async function updateOrderStatus(id, status) {
    const prevOrders = orders.slice();
    orders = orders.map((o) => (o.id === id ? Object.assign({}, o, { status }) : o));
    if (phpMode) {
      const res = await apiFetch("api.php?action=update_order_status", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({ id, status })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || (json && json.success === false)) {
        orders = prevOrders;
        alert((json && json.message) || "Không thể cập nhật trạng thái đơn hàng.");
        renderOrders();
        return;
      }
      if (json && json.inventory) {
        content.inventory = json.inventory;
        renderInventoryManager();
      }
    } else {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    }
    renderOrders();
  }

  async function deleteOrder(id) {
    if (!confirm("Xóa đơn hàng " + id + " khỏi danh sách?")) return;
    orders = orders.filter((o) => o.id !== id);
    if (phpMode) {
      const res = await apiFetch("api.php?action=delete_order", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({ id })
      });
      const json = await res.json().catch(() => null);
      if (json && json.inventory) {
        content.inventory = json.inventory;
        renderInventoryManager();
      }
    } else {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    }
    renderOrders();
  }

  document.getElementById("order-search").addEventListener("input", renderOrders);
  document.getElementById("filter-color").addEventListener("change", renderOrders);
  const filterPaymentElBind = document.getElementById("filter-payment");
  if (filterPaymentElBind) filterPaymentElBind.addEventListener("change", renderOrders);
  document.getElementById("filter-status").addEventListener("change", renderOrders);

  // Build Color x Size Matrix for Production Summary
  function buildProductionMatrix() {
    const sizeList = (content.sizeGuide.rows || []).map((r) => r.size);
    const colorList = content.colors || [];
    const matrix = {};
    colorList.forEach((c) => {
      matrix[c.key] = { name: c.name, total: 0, bySize: {} };
      sizeList.forEach((s) => (matrix[c.key].bySize[s] = 0));
    });

    orders
      .filter((o) => o.status !== "Hủy")
      .forEach((o) => {
        const q = Number(o.qty) || 1;
        const fallbackSize = o.size || "L";
        if (Array.isArray(o.items) && o.items.length > 0) {
          o.items.forEach((it) => {
            const iq = Number(it.qty) || 0;
            const itemSize = it.size || fallbackSize;
            if (it.colorKey === "combo5") {
              colorList.forEach((c) => {
                matrix[c.key].bySize[itemSize] = (matrix[c.key].bySize[itemSize] || 0) + iq;
                matrix[c.key].total += iq;
              });
            } else if (matrix[it.colorKey]) {
              matrix[it.colorKey].bySize[itemSize] = (matrix[it.colorKey].bySize[itemSize] || 0) + iq;
              matrix[it.colorKey].total += iq;
            }
          });
        } else if (o.colorKey === "combo5") {
          colorList.forEach((c) => {
            matrix[c.key].bySize[fallbackSize] = (matrix[c.key].bySize[fallbackSize] || 0) + q;
            matrix[c.key].total += q;
          });
        } else if (matrix[o.colorKey]) {
          matrix[o.colorKey].bySize[fallbackSize] = (matrix[o.colorKey].bySize[fallbackSize] || 0) + q;
          matrix[o.colorKey].total += q;
        }
      });

    return { sizeList, colorList, matrix };
  }

  // Export CSV (UTF-8 BOM for clean Vietnamese display in Excel & Google Sheets)
  function csvCell(val) {
    const s = String(val === undefined || val === null ? "" : val).replace(/"/g, '""');
    return `"${s}"`;
  }

  document.getElementById("btn-export-csv").addEventListener("click", () => {
    const rows = [
      ["BÁO CÁO TỔNG HỢP ĐƠN ĐẶT ÁO — PHITEN ACTIVE TEE SPRING 2027"],
      ["Ngày xuất báo cáo", new Date().toLocaleString("vi-VN")],
      [],
      ["STT", "Mã đơn", "Thời gian đặt", "Họ và tên", "Số điện thoại", "Email", "Địa chỉ", "Màu áo / Combo", "Size", "Số lượng", "Tổng tiền (VNĐ)", "Thanh toán", "Ghi chú", "Trạng thái"]
    ];

    let sumQty = 0;
    let sumMoney = 0;
    function getOrderExportDetail(o) {
      if (Array.isArray(o.items) && o.items.length > 0) {
        return o.items
          .map((it) => `${it.colorName || it.colorKey} - Size ${it.size || o.size || "L"}: ${it.qty}`)
          .join(" | ");
      }
      return o.colorName;
    }
    function countOrderPhysicalShirts(o) {
      const q = Number(o.qty) || 1;
      if (Array.isArray(o.items) && o.items.length > 0) {
        return o.items.reduce((acc, it) => acc + (it.colorKey === "combo5" ? 5 : 1) * (Number(it.qty) || 0), 0);
      }
      return o.colorKey === "combo5" ? q * 5 : q;
    }
    orders.forEach((o, i) => {
      const q = Number(o.qty) || 1;
      const amt = Number(o.totalNumeric) || 0;
      if (o.status !== "Hủy") {
        sumQty += countOrderPhysicalShirts(o);
        sumMoney += amt;
      }
      const payLabelExport =
        o.paymentMethodLabel ||
        (String(o.paymentMethod || "").toLowerCase() === "qr_transfer"
          ? "Chuyển khoản QR"
          : "COD (Thanh toán khi nhận hàng)");
      rows.push([
        i + 1,
        o.id,
        formatDateTime(o.createdAt),
        o.name,
        "'" + String(o.phone || ""),
        o.email || "",
        o.address,
        getOrderExportDetail(o),
        o.size,
        q,
        amt,
        payLabelExport,
        o.note || "",
        o.status
      ]);
    });

    rows.push([]);
    rows.push(["", "", "", "", "", "", "", "TỔNG HỢP (không tính đơn Hủy)", "", sumQty + " áo", sumMoney, "", "", ""]);
    rows.push([]);
    rows.push(["BẢNG TỔNG HỢP SỐ LƯỢNG ÁO CẦN SẢN XUẤT THEO MÀU & SIZE (ĐÃ QUY ĐỔI COMBO)"]);

    const { sizeList, colorList, matrix } = buildProductionMatrix();
    rows.push(["Màu áo", ...sizeList, "Tổng cộng"]);
    colorList.forEach((c) => {
      const rowData = matrix[c.key];
      rows.push([c.name, ...sizeList.map((s) => rowData.bySize[s] || 0), rowData.total]);
    });

    const csvContent = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`tong-hop-don-ao-phiten-${stamp}.csv`, csvContent, "text/csv;charset=utf-8");
  });

  // Export formatted XLS Spreadsheet
  document.getElementById("btn-export-xls").addEventListener("click", () => {
    const { sizeList, colorList, matrix } = buildProductionMatrix();
    let sumQty = 0;
    let sumMoney = 0;
    const orderRowsHtml = orders
      .map((o, i) => {
        const q = Number(o.qty) || 1;
        const amt = Number(o.totalNumeric) || 0;
        if (o.status !== "Hủy") {
          if (Array.isArray(o.items) && o.items.length > 0) {
            sumQty += o.items.reduce((acc, it) => acc + (it.colorKey === "combo5" ? 5 : 1) * (Number(it.qty) || 0), 0);
          } else {
            sumQty += o.colorKey === "combo5" ? q * 5 : q;
          }
          sumMoney += amt;
        }
        const detailSummary =
          Array.isArray(o.items) && o.items.length > 0
            ? o.items
                .map((it) => `${it.colorName || it.colorKey} - Size ${it.size || o.size || "L"}: ${it.qty}`)
                .join("<br/>")
            : escapeHtml(o.colorName);
        const payLabelXls =
          o.paymentMethodLabel ||
          (String(o.paymentMethod || "").toLowerCase() === "qr_transfer"
            ? "Chuyển khoản QR"
            : "COD (Thanh toán khi nhận hàng)");
        return `<tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(o.id)}</td>
          <td>${escapeHtml(formatDateTime(o.createdAt))}</td>
          <td>${escapeHtml(o.name)}</td>
          <td style="mso-number-format:'\\@'">${escapeHtml(o.phone)}</td>
          <td>${escapeHtml(o.email || "")}</td>
          <td>${escapeHtml(o.address)}</td>
          <td>${Array.isArray(o.items) && o.items.length > 0 ? o.items.map((it) => escapeHtml(`${it.colorName || it.colorKey} - Size ${it.size || o.size || "L"}: ${it.qty}`)).join("<br/>") : detailSummary}</td>
          <td>${escapeHtml(o.size)}</td>
          <td>${q}</td>
          <td>${amt}</td>
          <td>${escapeHtml(payLabelXls)}</td>
          <td>${escapeHtml(o.note || "")}</td>
          <td>${escapeHtml(o.status)}</td>
        </tr>`;
      })
      .join("");

    const matrixRowsHtml = colorList
      .map((c) => {
        const m = matrix[c.key];
        return `<tr>
          <td><b>${escapeHtml(c.name)}</b></td>
          ${sizeList.map((s) => `<td>${m.bySize[s] || 0}</td>`).join("")}
          <td><b>${m.total}</b></td>
        </tr>`;
      })
      .join("");

    const xlsHtml = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8" /></head>
<body>
  <h2>BÁO CÁO TỔNG HỢP ĐƠN ĐẶT ÁO — PHITEN ACTIVE TEE SPRING 2027</h2>
  <p>Ngày xuất: ${escapeHtml(new Date().toLocaleString("vi-VN"))}</p>
  <table border="1" cellspacing="0" cellpadding="6">
    <tr style="background:#133a6b;color:#ffffff;font-weight:bold;">
      <th>STT</th><th>Mã đơn</th><th>Thời gian</th><th>Họ tên</th><th>SĐT</th><th>Email</th>
      <th>Địa chỉ</th><th>Màu áo / Combo</th><th>Size</th><th>SL</th>
      <th>Tổng tiền (VNĐ)</th><th>Thanh toán</th><th>Ghi chú</th><th>Trạng thái</th>
    </tr>
    ${orderRowsHtml}
    <tr style="background:#eaf1fa;font-weight:bold;">
      <td colspan="9">TỔNG CỘNG (không tính đơn Hủy)</td>
      <td>${sumQty} áo</td>
      <td>${sumMoney}</td>
      <td colspan="3"></td>
    </tr>
  </table>
  <br/>
  <h3>THỐNG KÊ SỐ LƯỢNG SẢN XUẤT THEO MÀU &amp; SIZE</h3>
  <table border="1" cellspacing="0" cellpadding="6">
    <tr style="background:#133a6b;color:#ffffff;font-weight:bold;">
      <th>Màu áo</th>
      ${sizeList.map((s) => `<th>${escapeHtml(s)}</th>`).join("")}
      <th>Tổng cộng</th>
    </tr>
    ${matrixRowsHtml}
  </table>
</body>
</html>`;

    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`tong-hop-don-ao-phiten-${stamp}.xls`, "\uFEFF" + xlsHtml, "application/vnd.ms-excel;charset=utf-8");
  });

  // =========================================================================
  // TAB 5: INVENTORY / STOCK MANAGEMENT (Color x Size Matrix)
  // =========================================================================

  function getInventorySizes() {
    const rows = (content.sizeGuide && content.sizeGuide.rows) || [];
    const sizes = rows
      .map((r) => String((r && r.size) || "").trim().toUpperCase())
      .filter(Boolean);
    return sizes.length > 0 ? sizes : ["XS", "S", "M", "L", "XL", "2XL", "3XL"];
  }

  function sanitizeStockQty(val) {
    const n = Math.floor(Number(val));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(99999, n);
  }

  function getDefaultCellStock(colorKey, size) {
    const defInv = (window.PHITEN_DEFAULT_CONTENT && window.PHITEN_DEFAULT_CONTENT.inventory) || {};
    if (defInv[colorKey] && defInv[colorKey][size] !== undefined) {
      return sanitizeStockQty(defInv[colorKey][size]);
    }
    return 20;
  }

  function ensureInventoryMatrix() {
    const sizes = getInventorySizes();
    const colors = content.colors || [];
    if (!content.inventory || typeof content.inventory !== "object") {
      content.inventory = {};
    }
    colors.forEach((c) => {
      if (!c || !c.key) return;
      if (!content.inventory[c.key] || typeof content.inventory[c.key] !== "object") {
        content.inventory[c.key] = {};
      }
      sizes.forEach((sz) => {
        if (content.inventory[c.key][sz] === undefined || content.inventory[c.key][sz] === null) {
          content.inventory[c.key][sz] = getDefaultCellStock(c.key, sz);
        } else {
          content.inventory[c.key][sz] = sanitizeStockQty(content.inventory[c.key][sz]);
        }
      });
    });
    if (!content.stockSettings || typeof content.stockSettings !== "object") {
      content.stockSettings = { autoDeduct: true };
    } else if (content.stockSettings.autoDeduct === undefined) {
      content.stockSettings.autoDeduct = true;
    }
  }

  function refreshInventoryKpisAndBadges() {
    ensureInventoryMatrix();
    const sizes = getInventorySizes();
    const colors = content.colors || [];
    let totalStock = 0;
    let inStockCount = 0;
    let lowCount = 0;
    let outCount = 0;

    colors.forEach((c) => {
      let colorSum = 0;
      sizes.forEach((sz) => {
        const qty = sanitizeStockQty(content.inventory[c.key][sz]);
        totalStock += qty;
        colorSum += qty;
        if (qty <= 0) {
          outCount++;
        } else {
          inStockCount++;
          if (qty <= 3) lowCount++;
        }
      });
      const colorBadge = document.querySelector(`[data-inv-color-sum="${c.key}"]`);
      if (colorBadge) {
        colorBadge.textContent = colorSum > 0 ? `Tổng: ${colorSum} áo` : "Hết cả màu (0)";
        colorBadge.classList.toggle("is-out", colorSum <= 0);
      }
    });

    const totalEl = document.getElementById("inv-kpi-total");
    const instockEl = document.getElementById("inv-kpi-instock");
    const lowEl = document.getElementById("inv-kpi-low");
    const outEl = document.getElementById("inv-kpi-out");
    const tabOutBadge = document.getElementById("inventory-out-count");
    const totalCells = colors.length * sizes.length;

    if (totalEl) totalEl.textContent = `${totalStock.toLocaleString("vi-VN")} áo`;
    if (instockEl) instockEl.textContent = `${inStockCount} / ${totalCells}`;
    if (lowEl) lowEl.textContent = `${lowCount}`;
    if (outEl) outEl.textContent = `${outCount}`;
    if (tabOutBadge) {
      tabOutBadge.textContent = outCount > 0 ? `Hết: ${outCount}` : "Đủ";
      tabOutBadge.classList.toggle("is-alert", outCount > 0);
    }
  }

  function syncInventoryInputsToContent() {
    ensureInventoryMatrix();
    const wrap = document.getElementById("inventory-matrix-wrap");
    if (wrap) {
      wrap.querySelectorAll(".inv-qty-input").forEach((inp) => {
        const ck = inp.dataset.invColor;
        const sz = inp.dataset.invSize;
        if (ck && sz && content.inventory[ck]) {
          content.inventory[ck][sz] = sanitizeStockQty(inp.value);
        }
      });
    }
    const autoEl = document.getElementById("inv-auto-deduct");
    if (autoEl) {
      content.stockSettings = Object.assign({}, content.stockSettings, {
        autoDeduct: !!autoEl.checked
      });
    }
  }

  function updateInvCellVisual(colorKey, size, qty) {
    const safeQty = sanitizeStockQty(qty);
    const cellBox = document.querySelector(`[data-inv-cell="${colorKey}__${size}"]`);
    if (!cellBox) return;
    cellBox.classList.toggle("is-out", safeQty <= 0);
    cellBox.classList.toggle("is-low", safeQty > 0 && safeQty <= 3);
    const stateEl = cellBox.querySelector(".inv-cell-state");
    if (stateEl) {
      stateEl.textContent = safeQty <= 0 ? "Hết hàng" : safeQty <= 3 ? `Sắp hết (${safeQty})` : "Còn hàng";
    }
    const inp = cellBox.querySelector(".inv-qty-input");
    if (inp && Number(inp.value) !== safeQty) {
      inp.value = String(safeQty);
    }
  }

  function renderInventoryManager() {
    ensureInventoryMatrix();
    const autoEl = document.getElementById("inv-auto-deduct");
    if (autoEl) {
      autoEl.checked = !(content.stockSettings && content.stockSettings.autoDeduct === false);
    }

    const wrap = document.getElementById("inventory-matrix-wrap");
    if (!wrap) return;

    const sizes = getInventorySizes();
    const colors = content.colors || [];

    const headCols = sizes.map((sz) => `<th>Size ${escapeHtml(sz)}</th>`).join("");
    const bodyRows = colors
      .map((c) => {
        let colorSum = 0;
        const cellsHtml = sizes
          .map((sz) => {
            const qty = sanitizeStockQty(content.inventory[c.key][sz]);
            colorSum += qty;
            const cls = qty <= 0 ? " is-out" : qty <= 3 ? " is-low" : "";
            const stateTxt = qty <= 0 ? "Hết hàng" : qty <= 3 ? `Sắp hết (${qty})` : "Còn hàng";
            return `
              <td>
                <div class="inv-cell-box${cls}" data-inv-cell="${escapeHtml(c.key)}__${escapeHtml(sz)}">
                  <div class="inv-cell-stepper">
                    <button type="button" class="inv-step-btn" data-inv-step="${escapeHtml(c.key)}:${escapeHtml(sz)}:-1" aria-label="Giảm ${escapeHtml(c.name)} Size ${escapeHtml(sz)}">&minus;</button>
                    <input
                      type="number"
                      class="inv-qty-input"
                      min="0"
                      max="99999"
                      data-inv-color="${escapeHtml(c.key)}"
                      data-inv-size="${escapeHtml(sz)}"
                      value="${qty}"
                      aria-label="Số lượng ${escapeHtml(c.name)} Size ${escapeHtml(sz)}"
                    />
                    <button type="button" class="inv-step-btn" data-inv-step="${escapeHtml(c.key)}:${escapeHtml(sz)}:1" aria-label="Tăng ${escapeHtml(c.name)} Size ${escapeHtml(sz)}">+</button>
                  </div>
                  <span class="inv-cell-state">${escapeHtml(stateTxt)}</span>
                </div>
              </td>
            `;
          })
          .join("");

        return `
          <tr class="inv-color-row">
            <td>
              <div class="inv-color-head">
                <div class="inv-color-title">
                  <span class="dot-mini" style="background:${escapeHtml(c.hex)}"></span>
                  <span>${escapeHtml(c.name)}</span>
                </div>
                <div class="inv-color-meta">
                  <span class="inv-color-sum-badge${colorSum <= 0 ? " is-out" : ""}" data-inv-color-sum="${escapeHtml(c.key)}">
                    ${colorSum > 0 ? `Tổng: ${colorSum} áo` : "Hết cả màu (0)"}
                  </span>
                </div>
                <div class="inv-quick-color-actions">
                  <button type="button" class="btn btn-xs btn-danger-outline" data-inv-color-set="${escapeHtml(c.key)}:0">Hết hàng (=0)</button>
                  <button type="button" class="btn btn-xs btn-outline" data-inv-color-set="${escapeHtml(c.key)}:20">Đủ 20/size</button>
                </div>
              </div>
            </td>
            ${cellsHtml}
          </tr>
        `;
      })
      .join("");

    wrap.innerHTML = `
      <table class="inventory-table">
        <thead>
          <tr>
            <th>Màu áo</th>
            ${headCols}
          </tr>
        </thead>
        <tbody>
          ${bodyRows}
        </tbody>
      </table>
    `;

    wrap.querySelectorAll(".inv-qty-input").forEach((inp) => {
      inp.addEventListener("input", () => {
        const ck = inp.dataset.invColor;
        const sz = inp.dataset.invSize;
        if (!ck || !sz) return;
        const safeQty = inp.value === "" ? 0 : sanitizeStockQty(inp.value);
        content.inventory[ck][sz] = safeQty;
        const cellBox = inp.closest(".inv-cell-box");
        if (cellBox) {
          cellBox.classList.toggle("is-out", safeQty <= 0);
          cellBox.classList.toggle("is-low", safeQty > 0 && safeQty <= 3);
          const stateEl = cellBox.querySelector(".inv-cell-state");
          if (stateEl) {
            stateEl.textContent = safeQty <= 0 ? "Hết hàng" : safeQty <= 3 ? `Sắp hết (${safeQty})` : "Còn hàng";
          }
        }
        refreshInventoryKpisAndBadges();
      });
      inp.addEventListener("change", () => {
        const ck = inp.dataset.invColor;
        const sz = inp.dataset.invSize;
        if (!ck || !sz) return;
        const safeQty = sanitizeStockQty(inp.value);
        content.inventory[ck][sz] = safeQty;
        updateInvCellVisual(ck, sz, safeQty);
        refreshInventoryKpisAndBadges();
      });
    });

    wrap.querySelectorAll("[data-inv-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = btn.dataset.invStep.split(":");
        const ck = parts[0];
        const sz = parts[1];
        const delta = Number(parts[2]);
        if (!ck || !sz || !content.inventory[ck]) return;
        const nextQty = sanitizeStockQty((Number(content.inventory[ck][sz]) || 0) + delta);
        content.inventory[ck][sz] = nextQty;
        updateInvCellVisual(ck, sz, nextQty);
        refreshInventoryKpisAndBadges();
      });
    });

    wrap.querySelectorAll("[data-inv-color-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [ck, valStr] = btn.dataset.invColorSet.split(":");
        const nextQty = sanitizeStockQty(valStr);
        if (!ck || !content.inventory[ck]) return;
        sizes.forEach((sz) => {
          content.inventory[ck][sz] = nextQty;
          updateInvCellVisual(ck, sz, nextQty);
        });
        refreshInventoryKpisAndBadges();
      });
    });

    refreshInventoryKpisAndBadges();
  }

  const invSaveBtn = document.getElementById("btn-save-inventory");
  if (invSaveBtn) {
    invSaveBtn.addEventListener("click", async () => {
      syncInventoryInputsToContent();
      await saveContent(
        content,
        "inventory-toast",
        "Đã lưu số lượng tồn kho mới! Các màu/size bằng 0 đã tự động chuyển sang Hết hàng trên Landing Page."
      );
    });
  }

  const invSetAllBtn = document.getElementById("btn-inv-set-all");
  if (invSetAllBtn) {
    invSetAllBtn.addEventListener("click", () => {
      const bulkEl = document.getElementById("inv-bulk-qty");
      const qty = sanitizeStockQty(bulkEl ? bulkEl.value : 20);
      if (bulkEl) bulkEl.value = String(qty);
      const sizes = getInventorySizes();
      (content.colors || []).forEach((c) => {
        if (!content.inventory[c.key]) content.inventory[c.key] = {};
        sizes.forEach((sz) => {
          content.inventory[c.key][sz] = qty;
        });
      });
      renderInventoryManager();
      showToast(`Đã điền ${qty} áo cho tất cả 35 ô — hãy bấm "Lưu & Áp Dụng Tồn Kho" để áp dụng.`, "inventory-toast");
    });
  }

  const invResetDefaultsBtn = document.getElementById("btn-inv-reset-defaults");
  if (invResetDefaultsBtn) {
    invResetDefaultsBtn.addEventListener("click", () => {
      const sizes = getInventorySizes();
      (content.colors || []).forEach((c) => {
        if (!content.inventory[c.key]) content.inventory[c.key] = {};
        sizes.forEach((sz) => {
          content.inventory[c.key][sz] = getDefaultCellStock(c.key, sz);
        });
      });
      renderInventoryManager();
      showToast('Đã điền mặc định 20 áo/ô — hãy bấm "Lưu & Áp Dụng Tồn Kho" để áp dụng.', "inventory-toast");
    });
  }

  // Backup JSON Import / Export
  document.getElementById("btn-export-json").addEventListener("click", () => {
    const current = collectEditorContent();
    triggerDownload("phiten-landing-content-backup.json", JSON.stringify(current, null, 2), "application/json;charset=utf-8");
  });

  document.getElementById("input-import-json").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result);
        const merged = deepMerge(cloneObj(window.PHITEN_DEFAULT_CONTENT || {}), parsed);
        await saveContent(merged);
        renderEditor();
        alert("Đã nhập cấu hình từ file JSON thành công!");
      } catch (err) {
        alert("File JSON không hợp lệ.");
      }
    };
    reader.readAsText(file, "UTF-8");
  });

  // Unified Backend Admin Login, Logout & Password Update
  const loginForm = document.getElementById("admin-login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = document.getElementById("auth-username").value.trim();
      const password = document.getElementById("auth-password").value;
      const hpEl = document.getElementById("auth-hp");
      const website_hp = hpEl ? hpEl.value.trim() : "";
      const errEl = document.getElementById("admin-login-error");

      if (!phpMode) {
        errEl.textContent = "Không kết nối được máy chủ xác thực PHP (api.php). Vui lòng kiểm tra backend và tệp .env.";
        errEl.hidden = false;
        return;
      }

      try {
        const res = await apiFetch("api.php?action=login", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=UTF-8" },
          body: JSON.stringify({ username, password, website_hp })
        });
        const json = await res.json();
        if (json && json.success) {
          isAuthenticated = true;
          csrfToken = json.csrfToken || "";
          markTabAuthenticated();
          loginForm.reset();
          errEl.hidden = true;
          await loadFromPhp();
          showAdminWorkspace();
        } else {
          errEl.textContent = (json && json.message) || "Sai tài khoản hoặc mật khẩu.";
          errEl.hidden = false;
        }
      } catch (err) {
        errEl.textContent = "Lỗi kết nối máy chủ xác thực.";
        errEl.hidden = false;
      }
    });
  }

  const logoutBtn = document.getElementById("btn-admin-logout");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      csrfToken = "";
      clearTabAuthState();
      if (phpMode) {
        try {
          await apiFetch("api.php?action=logout", { method: "POST" });
        } catch (e) {}
      }
      showLoginGate();
    });
  }

  if (adminTabChannel) {
    adminTabChannel.addEventListener("message", (ev) => {
      const data = ev && ev.data;
      if (data && data.type === "tab_closing" && data.tabId !== TAB_INSTANCE_ID && isAuthenticated && phpMode) {
        apiFetch("api.php?action=ping&tab_alive=1").catch(() => {});
      }
    });
  }

  window.addEventListener("pagehide", () => {
    if (!isAuthenticated) return;
    try {
      sessionStorage.setItem(TAB_UNLOADED_KEY, "1");
    } catch (e) {}
    if (adminTabChannel) {
      try {
        adminTabChannel.postMessage({ type: "tab_closing", tabId: TAB_INSTANCE_ID });
      } catch (e) {}
    }
    if (phpMode && csrfToken && typeof navigator.sendBeacon === "function") {
      try {
        const fd = new FormData();
        fd.append("csrf_token", csrfToken);
        navigator.sendBeacon("api.php?action=tab_closing", fd);
      } catch (e) {}
    }
  });

  const changePassBtn = document.getElementById("btn-change-password");
  if (changePassBtn) {
    changePassBtn.addEventListener("click", async () => {
      const curEl = document.getElementById("current-admin-password");
      const pwEl = document.getElementById("new-admin-password");
      const curPw = curEl ? curEl.value : "";
      const pw = pwEl ? pwEl.value.trim() : "";
      const msgEl = document.getElementById("password-msg");
      const res = await apiFetch("api.php?action=change_password", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({ current_password: curPw, password: pw })
      });
      const json = await res.json();
      msgEl.hidden = false;
      msgEl.classList.toggle("is-error", !(json && json.success));
      if (json && json.success) {
        if (curEl) curEl.value = "";
        if (pwEl) pwEl.value = "";
        msgEl.textContent = "Đã cập nhật mật khẩu mới thành công!";
      } else {
        msgEl.textContent = (json && json.message) || "Lỗi cập nhật mật khẩu.";
      }
    });
  }

  function triggerDownload(filename, contentStr, mimeType) {
    const blob = new Blob([contentStr], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const NOTIFY_LOCAL_KEY = "phiten_notify_settings_v1";

  function getDefaultAdminUrl() {
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      return window.location.href.split("?")[0].split("#")[0];
    }
    return "https://phiten.vn/phiten-active-tee/admin";
  }

  function showNotifyMessage(text, isError) {
    const el = document.getElementById("notify-msg");
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.classList.toggle("is-error", !!isError);
  }

  function toggleSmtpFieldsVisibility() {
    const modeEl = document.getElementById("notify-mode");
    const box = document.getElementById("notify-smtp-fields");
    if (modeEl && box) {
      box.hidden = modeEl.value !== "smtp";
    }
  }

  function applyNotificationSettingsToForm(cfg) {
    const c = cfg || {};
    const enabledEl = document.getElementById("notify-enabled");
    const emailsEl = document.getElementById("notify-emails");
    const urlEl = document.getElementById("notify-admin-url");
    const modeEl = document.getElementById("notify-mode");
    const hostEl = document.getElementById("notify-smtp-host");
    const portEl = document.getElementById("notify-smtp-port");
    const userEl = document.getElementById("notify-smtp-user");
    const passEl = document.getElementById("notify-smtp-pass");
    const passStatus = document.getElementById("notify-smtp-pass-status");

    if (enabledEl) enabledEl.checked = !!c.enabled;
    if (emailsEl) emailsEl.value = c.notifyEmails || "";
    if (urlEl) urlEl.value = c.adminUrl || getDefaultAdminUrl();
    if (modeEl) modeEl.value = c.mode === "smtp" ? "smtp" : "php_mail";
    if (hostEl) hostEl.value = c.smtpHost || "smtp.gmail.com";
    if (portEl) portEl.value = String(c.smtpPort || 465);
    if (userEl) userEl.value = c.smtpUser || "";
    if (passEl) passEl.value = "";
    if (passStatus) {
      passStatus.textContent = c.hasSmtpPass
        ? "Đã lưu App Password trên máy chủ ✓ (Để trống nếu giữ nguyên mật khẩu cũ)"
        : "Chưa có App Password được lưu.";
    }
    toggleSmtpFieldsVisibility();
  }

  function collectNotificationPayload() {
    return {
      enabled: !!(document.getElementById("notify-enabled") && document.getElementById("notify-enabled").checked),
      notifyEmails: (document.getElementById("notify-emails") && document.getElementById("notify-emails").value.trim()) || "",
      adminUrl: (document.getElementById("notify-admin-url") && document.getElementById("notify-admin-url").value.trim()) || getDefaultAdminUrl(),
      mode: (document.getElementById("notify-mode") && document.getElementById("notify-mode").value) || "php_mail",
      smtpHost: (document.getElementById("notify-smtp-host") && document.getElementById("notify-smtp-host").value.trim()) || "smtp.gmail.com",
      smtpPort: Number((document.getElementById("notify-smtp-port") && document.getElementById("notify-smtp-port").value) || 465),
      smtpUser: (document.getElementById("notify-smtp-user") && document.getElementById("notify-smtp-user").value.trim()) || "",
      smtpPass: (document.getElementById("notify-smtp-pass") && document.getElementById("notify-smtp-pass").value.trim()) || ""
    };
  }

  function loadLocalNotificationPreview() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(NOTIFY_LOCAL_KEY) || "{}");
    } catch (e) {}
    applyNotificationSettingsToForm(saved);
  }

  async function refreshNotificationSettings() {
    if (!phpMode) {
      loadLocalNotificationPreview();
      return;
    }
    try {
      const res = await apiFetch("api.php?action=get_notification_settings");
      if (res.ok) {
        const json = await res.json();
        if (json && json.success && json.settings) {
          applyNotificationSettingsToForm(json.settings);
        }
      }
    } catch (e) {}
  }

  async function saveNotificationSettings() {
    const payload = collectNotificationPayload();
    if (!phpMode) {
      showNotifyMessage("Cần kết nối PHP server để lưu cấu hình gửi email thông báo.", true);
      return false;
    }

    try {
      const res = await apiFetch("api.php?action=save_notification_settings", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json || !json.success) {
        showNotifyMessage((json && json.message) || "Không thể lưu cấu hình Gmail.", true);
        return false;
      }
      if (json.settings) {
        applyNotificationSettingsToForm(json.settings);
      }
      showNotifyMessage("Đã lưu cấu hình nhận thông báo đơn hàng qua Gmail ✓", false);
      return true;
    } catch (err) {
      showNotifyMessage("Lỗi kết nối khi lưu cài đặt Gmail.", true);
      return false;
    }
  }

  const notifyModeEl = document.getElementById("notify-mode");
  if (notifyModeEl) {
    notifyModeEl.addEventListener("change", toggleSmtpFieldsVisibility);
  }

  const presetGmailBtn = document.getElementById("btn-preset-gmail");
  if (presetGmailBtn) {
    presetGmailBtn.addEventListener("click", () => {
      const hostEl = document.getElementById("notify-smtp-host");
      const portEl = document.getElementById("notify-smtp-port");
      if (hostEl) hostEl.value = "smtp.gmail.com";
      if (portEl) portEl.value = "465";
      showNotifyMessage("Đã chọn máy chủ Gmail / Google Workspace (smtp.gmail.com — cổng 465 SSL). Hãy nhập App Password 16 ký tự rồi bấm Lưu.", false);
    });
  }

  const presetHostingerBtn = document.getElementById("btn-preset-hostinger");
  if (presetHostingerBtn) {
    presetHostingerBtn.addEventListener("click", () => {
      const hostEl = document.getElementById("notify-smtp-host");
      const portEl = document.getElementById("notify-smtp-port");
      if (hostEl) hostEl.value = "smtp.hostinger.com";
      if (portEl) portEl.value = "465";
      showNotifyMessage("Đã chọn máy chủ Email Hostinger (smtp.hostinger.com — cổng 465 SSL). Hãy nhập mật khẩu hòm thư Hostinger rồi bấm Lưu.", false);
    });
  }

  const saveNotifyBtn = document.getElementById("btn-save-notify");
  if (saveNotifyBtn) {
    saveNotifyBtn.addEventListener("click", () => {
      saveNotificationSettings();
    });
  }

  const testNotifyBtn = document.getElementById("btn-test-notify");
  if (testNotifyBtn) {
    testNotifyBtn.addEventListener("click", async () => {
      if (!phpMode) {
        showNotifyMessage(
          "Chế độ mở trực tiếp file offline chưa có máy chủ gửi mail. Hãy upload lên Hostinger PHP (hoặc dùng WordPress) để gửi email kiểm tra thật.",
          true
        );
        return;
      }
      const origText = testNotifyBtn.textContent;
      testNotifyBtn.disabled = true;
      testNotifyBtn.textContent = "Đang gửi email...";
      try {
        const savedOk = await saveNotificationSettings();
        if (!savedOk) {
          return;
        }
        const res = await apiFetch("api.php?action=test_notification_email", { method: "POST" });
        const json = await res.json();
        showNotifyMessage(
          (json && json.message) || (res.ok ? "Đã gửi email kiểm tra!" : "Gửi email kiểm tra thất bại."),
          !(res.ok && json && json.success)
        );
      } catch (err) {
        showNotifyMessage("Không gửi được yêu cầu kiểm tra email.", true);
      } finally {
        testNotifyBtn.disabled = false;
        testNotifyBtn.textContent = origText;
      }
    });
  }

  const HEAD_SCRIPTS_LOCAL_KEY = "phiten_head_scripts_v1";

  function showHeadScriptsMessage(text, isError) {
    const el = document.getElementById("head-scripts-msg");
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.classList.toggle("is-error", !!isError);
  }

  function applyHeadScriptsToForm(cfg) {
    const c = cfg || {};
    const inp = document.getElementById("head-scripts-input");
    if (inp && typeof c.headScripts === "string") {
      inp.value = c.headScripts;
    }
  }

  async function refreshHeadScripts() {
    if (!phpMode) return;
    try {
      const res = await apiFetch("api.php?action=get_head_scripts");
      if (res.ok) {
        const json = await res.json();
        if (json && json.success && json.settings) {
          applyHeadScriptsToForm(json.settings);
        }
      }
    } catch (e) {}
  }

  async function saveHeadScripts() {
    const inp = document.getElementById("head-scripts-input");
    const headScripts = inp ? inp.value.trim() : "";
    if (!phpMode) {
      try {
        localStorage.setItem(HEAD_SCRIPTS_LOCAL_KEY, JSON.stringify({ headScripts }));
      } catch (e) {}
      showHeadScriptsMessage("Cần kết nối PHP server (Hostinger) để ghi trực tiếp đoạn script vào <head> của index.html.", true);
      return false;
    }

    try {
      const res = await apiFetch("api.php?action=save_head_scripts", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({ headScripts })
      });
      const json = await res.json();
      if (!res.ok || !json || !json.success) {
        showHeadScriptsMessage((json && json.message) || "Không thể lưu đoạn script theo dõi.", true);
        return false;
      }
      if (json.settings) {
        applyHeadScriptsToForm(json.settings);
      }
      showHeadScriptsMessage(json.message || "Đã gắn script vào <head> của Landing Page ✓", false);
      return true;
    } catch (err) {
      showHeadScriptsMessage("Lỗi kết nối khi lưu đoạn script theo dõi.", true);
      return false;
    }
  }

  const saveHeadScriptsBtn = document.getElementById("btn-save-head-scripts");
  if (saveHeadScriptsBtn) {
    saveHeadScriptsBtn.addEventListener("click", () => {
      saveHeadScripts();
    });
  }

  loadLocalNotificationPreview();
  initStorage();
})();
