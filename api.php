<?php
/**
 * Phiten Active Tee — Hardened PHP API for Static / Hostinger Deployment
 * Stores content overrides in data/content.json and orders in data/orders.json.
 * Authentication uses .env credentials + Bcrypt/Argon2 password hash + HttpOnly/Secure/SameSite=Strict session cookie.
 */
declare(strict_types=1);

// 1. Load environment variables (.env) safely from parent dir first, then webroot
function loadEnvConfig(): void {
    $candidates = [
        dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env',
        __DIR__ . DIRECTORY_SEPARATOR . '.env',
    ];
    foreach ($candidates as $path) {
        if (!is_file($path) || !is_readable($path)) {
            continue;
        }
        $lines = @file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($lines)) {
            continue;
        }
        foreach ($lines as $idx => $line) {
            if ($idx === 0) {
                $line = (string)preg_replace('/^\xEF\xBB\xBF/', '', $line);
            }
            $trimmed = trim($line);
            if ($trimmed === '' || $trimmed[0] === '#' || strpos($trimmed, '=') === false) {
                continue;
            }
            [$k, $v] = explode('=', $trimmed, 2);
            $key = trim($k);
            if (!preg_match('/^[A-Z0-9_]+$/', $key)) {
                continue;
            }
            $val = trim($v);
            if (strlen($val) >= 2) {
                $first = $val[0];
                $last = $val[strlen($val) - 1];
                if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                    $val = substr($val, 1, -1);
                }
            }
            $existing = getenv($key);
            $existingEnv = $_ENV[$key] ?? null;
            if (($existing === false || $existing === '') && ($existingEnv === null || $existingEnv === '')) {
                $_ENV[$key] = $val;
                @putenv($key . '=' . $val);
            }
        }
    }
}

function getAppEnv(string $key, string $default = ''): string {
    $v = getenv($key);
    if ($v !== false && $v !== '') {
        return (string)$v;
    }
    if (isset($_ENV[$key]) && $_ENV[$key] !== '') {
        return (string)$_ENV[$key];
    }
    if (isset($_SERVER[$key]) && $_SERVER[$key] !== '') {
        return (string)$_SERVER[$key];
    }
    return $default;
}

loadEnvConfig();

// 2. Production hardening: disable debug output & strip server framework info
$isDevEnv = strtolower(getAppEnv('PHITEN_APP_ENV', 'production')) === 'development';
@ini_set('expose_php', '0');
if (!$isDevEnv) {
    @ini_set('display_errors', '0');
    @ini_set('display_startup_errors', '0');
    @error_reporting(0);
}
@header_remove('X-Powered-By');

function isHttpsRequest(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443) {
        return true;
    }
    if (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') {
        return true;
    }
    return false;
}

function isLoopbackHostRequest(): bool {
    $addr = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $host = strtolower(explode(':', (string)($_SERVER['HTTP_HOST'] ?? ''))[0]);
    return in_array($addr, ['127.0.0.1', '::1'], true) && in_array($host, ['localhost', '127.0.0.1', '::1'], true);
}

$isHttps = isHttpsRequest();

// 3. Emit security & no-cache headers
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: geolocation=(), microphone=(), camera=()');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'");
if ($isHttps) {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}

// Enforce HTTPS in production when enabled
$forceHttpsEnv = strtolower(getAppEnv('PHITEN_FORCE_HTTPS', 'true'));
if ($forceHttpsEnv === 'true' && !$isHttps && !isLoopbackHostRequest()) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Kết nối không an toàn. Vui lòng truy cập qua HTTPS.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 4. Hardened Session Cookie (HttpOnly, Secure, SameSite=Strict)
$cookieSecureMode = strtolower(getAppEnv('PHITEN_COOKIE_SECURE', 'auto'));
$cookieSecure = ($cookieSecureMode === 'true') ? true : (($cookieSecureMode === 'false') ? false : $isHttps);

@ini_set('session.use_strict_mode', '1');
@ini_set('session.use_only_cookies', '1');
@ini_set('session.cookie_httponly', '1');
@ini_set('session.cookie_samesite', 'Strict');
session_name('PHITEN_SESS');
session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'domain'   => '',
    'secure'   => $cookieSecure,
    'httponly' => true,
    'samesite' => 'Strict',
]);
session_start();

// Expire PHP admin session automatically if tab closed >10s ago without a reload ping
$isTabKeepAlivePing = ((string)($_GET['action'] ?? '') === 'ping' && (string)($_GET['tab_alive'] ?? '') === '1');
if (!empty($_SESSION['phiten_admin_auth']) && !empty($_SESSION['phiten_tab_closing_at'])) {
    $closingAge = microtime(true) - (float)$_SESSION['phiten_tab_closing_at'];
    if ($isTabKeepAlivePing && $closingAge <= 10.0) {
        unset($_SESSION['phiten_tab_closing_at']);
    } elseif ($closingAge > 10.0) {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            setcookie(session_name(), '', [
                'expires'  => time() - 42000,
                'path'     => '/',
                'domain'   => '',
                'secure'   => $cookieSecure,
                'httponly' => true,
                'samesite' => 'Strict',
            ]);
        }
        @session_regenerate_id(true);
        $_SESSION = [];
    }
}

$dataDir = __DIR__ . DIRECTORY_SEPARATOR . 'data';
if (!is_dir($dataDir)) {
    @mkdir($dataDir, 0750, true);
}

// Protect raw JSON and log files when running on Apache / LiteSpeed (Hostinger)
$htaccessPath = $dataDir . DIRECTORY_SEPARATOR . '.htaccess';
@file_put_contents($htaccessPath, "<FilesMatch \"\\.(json|log)$\">\n  Require all denied\n</FilesMatch>\n");

$contentFile   = $dataDir . DIRECTORY_SEPARATOR . 'content.json';
$ordersFile    = $dataDir . DIRECTORY_SEPARATOR . 'orders.json';
$authFile      = $dataDir . DIRECTORY_SEPARATOR . 'admin-auth.json';
$notifyFile    = $dataDir . DIRECTORY_SEPARATOR . 'notifications.json';
$seoFile       = $dataDir . DIRECTORY_SEPARATOR . 'seo.json';
$rateLimitFile = $dataDir . DIRECTORY_SEPARATOR . 'rate-limit.json';
$stockLockFile = $dataDir . DIRECTORY_SEPARATOR . '.stock.lock';
$assetsDir     = __DIR__ . DIRECTORY_SEPARATOR . 'assets';
$uploadDir     = $assetsDir . DIRECTORY_SEPARATOR . 'uploads';

function readJsonFile(string $path, $fallback) {
    if (!file_exists($path)) {
        return $fallback;
    }
    $raw = @file_get_contents($path);
    if ($raw === false) {
        return $fallback;
    }
    $raw = (string)preg_replace('/^\xEF\xBB\xBF/', '', $raw);
    if (trim($raw) === '') {
        return $fallback;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $fallback;
}

function writeJsonFile(string $path, $data): bool {
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    return @file_put_contents($path, $json, LOCK_EX) !== false;
}

function withStateLock(string $lockFile, callable $fn) {
    $fp = @fopen($lockFile, 'c+');
    if (!$fp) {
        return $fn();
    }
    @flock($fp, LOCK_EX);
    try {
        return $fn();
    } finally {
        @flock($fp, LOCK_UN);
        @fclose($fp);
    }
}

function getInventoryColorKeysFromContent(?array $contentData): array {
    $keys = [];
    if (is_array($contentData) && !empty($contentData['colors']) && is_array($contentData['colors'])) {
        foreach ($contentData['colors'] as $c) {
            if (is_array($c) && !empty($c['key'])) {
                $k = trim((string)$c['key']);
                if ($k !== '' && !in_array($k, $keys, true)) {
                    $keys[] = $k;
                }
            }
        }
    }
    return !empty($keys) ? $keys : ['navy', 'aqua', 'green', 'pink', 'orange'];
}

function getInventoryColorNamesFromContent(?array $contentData): array {
    $map = [
        'navy'   => 'Deep Navy',
        'aqua'   => 'Aqua Splash',
        'green'  => 'Pistachio Green',
        'pink'   => 'Pop Pink',
        'orange' => 'Energy Orange',
        'combo5' => 'Combo 5 Màu',
    ];
    if (is_array($contentData) && !empty($contentData['colors']) && is_array($contentData['colors'])) {
        foreach ($contentData['colors'] as $c) {
            if (is_array($c) && !empty($c['key']) && isset($c['name'])) {
                $map[(string)$c['key']] = (string)$c['name'];
            }
        }
    }
    if (is_array($contentData) && !empty($contentData['pricing']['comboLabel'])) {
        $map['combo5'] = (string)$contentData['pricing']['comboLabel'];
    }
    return $map;
}

function getInventorySizesFromContent(?array $contentData): array {
    $sizes = [];
    if (is_array($contentData) && !empty($contentData['sizeGuide']['rows']) && is_array($contentData['sizeGuide']['rows'])) {
        foreach ($contentData['sizeGuide']['rows'] as $row) {
            if (is_array($row) && !empty($row['size'])) {
                $sz = strtoupper(trim((string)$row['size']));
                if ($sz !== '' && !in_array($sz, $sizes, true)) {
                    $sizes[] = $sz;
                }
            }
        }
    }
    return !empty($sizes) ? $sizes : ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
}

function normalizeInventoryMatrix(?array $contentData): array {
    $colors = getInventoryColorKeysFromContent($contentData);
    $sizes  = getInventorySizesFromContent($contentData);
    $savedInv = (is_array($contentData) && isset($contentData['inventory']) && is_array($contentData['inventory']))
        ? $contentData['inventory']
        : [];
    $out = [];
    foreach ($colors as $ck) {
        $out[$ck] = [];
        $savedColor = isset($savedInv[$ck]) && is_array($savedInv[$ck]) ? $savedInv[$ck] : [];
        foreach ($sizes as $sz) {
            $rawVal = null;
            if (array_key_exists($sz, $savedColor)) {
                $rawVal = $savedColor[$sz];
            } else {
                foreach ($savedColor as $sk => $sv) {
                    if (strtoupper((string)$sk) === $sz) {
                        $rawVal = $sv;
                        break;
                    }
                }
            }
            $out[$ck][$sz] = $rawVal === null ? 20 : max(0, min(99999, (int)$rawVal));
        }
    }
    return $out;
}

function isAutoDeductStockEnabled(?array $contentData): bool {
    if (is_array($contentData) && isset($contentData['stockSettings']) && is_array($contentData['stockSettings'])) {
        if (array_key_exists('autoDeduct', $contentData['stockSettings'])) {
            return (bool)$contentData['stockSettings']['autoDeduct'];
        }
    }
    return true;
}

function buildOrderItemsForStock(array $order): array {
    if (!empty($order['items']) && is_array($order['items'])) {
        return $order['items'];
    }
    $ck = trim((string)($order['colorKey'] ?? ''));
    $sz = strtoupper(trim((string)($order['size'] ?? 'L'))) ?: 'L';
    $q  = max(1, (int)($order['qty'] ?? 1));
    if ($ck === '' || $ck === 'multi') {
        return [];
    }
    return [['colorKey' => $ck, 'size' => $sz, 'qty' => $q]];
}

function buildPhysicalStockDemand(array $items, array $validColors): array {
    $demand = [];
    foreach ($items as $it) {
        if (!is_array($it)) continue;
        $ck = trim((string)($it['colorKey'] ?? ''));
        $sz = strtoupper(trim((string)($it['size'] ?? 'L')));
        $q  = max(0, (int)($it['qty'] ?? 0));
        if ($ck === '' || $sz === '' || $q <= 0) continue;
        $targets = ($ck === 'combo5') ? $validColors : (in_array($ck, $validColors, true) ? [$ck] : []);
        foreach ($targets as $tk) {
            if (!isset($demand[$tk])) $demand[$tk] = [];
            $demand[$tk][$sz] = ($demand[$tk][$sz] ?? 0) + $q;
        }
    }
    return $demand;
}

function checkStockSufficiency(array $inventory, array $demand, ?array $contentData): ?string {
    $names = getInventoryColorNamesFromContent($contentData);
    foreach ($demand as $ck => $sizeMap) {
        foreach ($sizeMap as $sz => $needed) {
            if ($needed <= 0) continue;
            $avail = (int)($inventory[$ck][$sz] ?? 0);
            if ($needed > $avail) {
                $cName = $names[$ck] ?? $ck;
                if ($avail <= 0) {
                    return "{$cName} — Size {$sz} đã hết hàng, không thể đặt.";
                }
                return "{$cName} — Size {$sz} chỉ còn {$avail} áo trong kho (yêu cầu {$needed} áo).";
            }
        }
    }
    return null;
}

function applyInventoryDeltaLocked(string $contentFile, array $order, int $sign): array {
    $contentData = readJsonFile($contentFile, []);
    if (!is_array($contentData)) $contentData = [];
    $inventory   = normalizeInventoryMatrix($contentData);
    $validColors = getInventoryColorKeysFromContent($contentData);
    $items       = buildOrderItemsForStock($order);
    $demand      = buildPhysicalStockDemand($items, $validColors);
    if ($sign < 0) {
        $err = checkStockSufficiency($inventory, $demand, $contentData);
        if ($err !== null) {
            return ['ok' => false, 'message' => $err, 'inventory' => $inventory];
        }
    }
    foreach ($demand as $ck => $sizeMap) {
        if (!isset($inventory[$ck])) $inventory[$ck] = [];
        foreach ($sizeMap as $sz => $q) {
            $cur = (int)($inventory[$ck][$sz] ?? 0);
            $inventory[$ck][$sz] = max(0, $cur + ($sign * $q));
        }
    }
    $contentData['inventory'] = $inventory;
    writeJsonFile($contentFile, $contentData);
    return ['ok' => true, 'inventory' => $inventory];
}

function sanitizeText(string $val, int $maxLen = 255): string {
    $clean = str_replace("\0", '', $val);
    $clean = (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $clean);
    $clean = strip_tags($clean);
    $clean = trim($clean);
    if ($maxLen > 0) {
        $clean = function_exists('mb_substr') ? mb_substr($clean, 0, $maxLen, 'UTF-8') : substr($clean, 0, $maxLen);
    }
    return $clean;
}

function isSafeUrl(string $url): bool {
    $u = trim($url);
    if ($u === '' || $u[0] === '#') {
        return true;
    }
    if (preg_match('/^(javascript|vbscript|data):/i', $u)) {
        return false;
    }
    return (bool)(preg_match('#^(https?://|mailto:|tel:|/)#i', $u) || strpos($u, ':') === false);
}

function sanitizeContentPayload($data) {
    if (!is_array($data)) {
        return [];
    }
    $urlKeys = ['socialUrl', 'socialUrl2', 'ecomUrl', 'zaloUrl', 'websiteUrl', 'bctUrl'];
    $out = [];
    foreach ($data as $k => $v) {
        if (is_array($v)) {
            $out[$k] = sanitizeContentPayload($v);
        } elseif (is_string($v)) {
            if (in_array((string)$k, $urlKeys, true)) {
                $cleanUrl = trim(str_replace(["\r", "\n", "\0"], '', $v));
                $out[$k] = isSafeUrl($cleanUrl) ? $cleanUrl : '';
            } elseif (strpos($v, 'data:image/svg+xml') === 0) {
                $out[$k] = preg_match('/<script\b|javascript:|on\w+\s*=/i', $v) ? '' : $v;
            } elseif (strpos($v, 'data:') === 0 && !preg_match('#^data:image/(png|jpeg|jpg|webp|gif);base64,#i', $v)) {
                $out[$k] = '';
            } else {
                $out[$k] = str_replace("\0", '', $v);
            }
        } else {
            $out[$k] = $v;
        }
    }
    return $out;
}

function getClientIp(): string {
    return (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

function checkRateLimit(string $rateLimitFile, string $bucketKey, int $maxAttempts, int $windowSec): array {
    $fp = @fopen($rateLimitFile, 'c+');
    if (!$fp) {
        return ['blocked' => false, 'retryAfter' => 0];
    }
    $now = time();
    $blocked = false;
    $retryAfter = 0;
    if (@flock($fp, LOCK_SH)) {
        $raw = stream_get_contents($fp);
        $store = $raw ? json_decode($raw, true) : [];
        if (is_array($store) && isset($store[$bucketKey]) && is_array($store[$bucketKey])) {
            $rec = $store[$bucketKey];
            $first = (int)($rec['firstAt'] ?? 0);
            $count = (int)($rec['count'] ?? 0);
            if ($first > 0 && ($now - $first) < $windowSec && $count >= $maxAttempts) {
                $blocked = true;
                $retryAfter = max(1, $windowSec - ($now - $first));
            }
        }
        @flock($fp, LOCK_UN);
    }
    @fclose($fp);
    return ['blocked' => $blocked, 'retryAfter' => $retryAfter];
}

function recordRateLimitHit(string $rateLimitFile, string $bucketKey, int $windowSec): int {
    $fp = @fopen($rateLimitFile, 'c+');
    if (!$fp) {
        return 1;
    }
    $now = time();
    $newCount = 1;
    if (@flock($fp, LOCK_EX)) {
        $raw = stream_get_contents($fp);
        $store = $raw ? json_decode($raw, true) : [];
        if (!is_array($store)) {
            $store = [];
        }
        // Prune expired buckets cleanly
        foreach ($store as $k => $v) {
            if (!is_array($v) || ($now - (int)($v['firstAt'] ?? 0)) >= $windowSec) {
                unset($store[$k]);
            }
        }
        if (isset($store[$bucketKey]) && ($now - (int)($store[$bucketKey]['firstAt'] ?? 0)) < $windowSec) {
            $store[$bucketKey]['count'] = (int)($store[$bucketKey]['count'] ?? 0) + 1;
        } else {
            $store[$bucketKey] = ['firstAt' => $now, 'count' => 1];
        }
        $newCount = (int)$store[$bucketKey]['count'];
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($store, JSON_PRETTY_PRINT));
        fflush($fp);
        @flock($fp, LOCK_UN);
    }
    @fclose($fp);
    return $newCount;
}

function clearRateLimitBucket(string $rateLimitFile, string $bucketKey): void {
    if (!file_exists($rateLimitFile)) {
        return;
    }
    $fp = @fopen($rateLimitFile, 'c+');
    if (!$fp) {
        return;
    }
    if (@flock($fp, LOCK_EX)) {
        $raw = stream_get_contents($fp);
        $store = $raw ? json_decode($raw, true) : [];
        if (is_array($store) && isset($store[$bucketKey])) {
            unset($store[$bucketKey]);
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, json_encode($store, JSON_PRETTY_PRINT));
            fflush($fp);
        }
        @flock($fp, LOCK_UN);
    }
    @fclose($fp);
}

function getConfiguredAuthRecord(string $authFile): array {
    $envUser = trim(getAppEnv('PHITEN_ADMIN_USER', ''));
    $envHash = trim(getAppEnv('PHITEN_ADMIN_PASS_HASH', ''));

    $saved = readJsonFile($authFile, []);
    $savedHash = !empty($saved['password_hash']) ? (string)$saved['password_hash'] : '';
    $savedSig = (string)($saved['env_hash_sig'] ?? '');
    $envSig = $envHash !== '' ? hash('sha256', $envHash) : '';

    // If .env specifies PHITEN_ADMIN_PASS_HASH, it takes precedence whenever changed
    // so editing .env on Hostinger works immediately even if an older admin-auth.json exists.
    if ($envHash !== '') {
        $hash = ($savedHash !== '' && $savedSig !== '' && hash_equals($savedSig, $envSig))
            ? $savedHash
            : $envHash;
    } else {
        $hash = $savedHash;
    }

    $user = $envUser !== '' ? $envUser : (!empty($saved['username']) ? (string)$saved['username'] : '');
    return ['username' => $user, 'password_hash' => $hash];
}

function isValidPasswordHashFormat(string $hash): bool {
    if ($hash === '') {
        return false;
    }
    $info = password_get_info($hash);
    return !empty($info['algo']);
}

function hashPasswordSecure(string $plain): string {
    $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
    return password_hash($plain, $algo);
}

function getOrCreateCsrfToken(): string {
    if (empty($_SESSION['phiten_csrf'])) {
        $_SESSION['phiten_csrf'] = bin2hex(random_bytes(32));
    }
    return (string)$_SESSION['phiten_csrf'];
}

function requireAdminAuth(bool $requireCsrf = false): void {
    if (empty($_SESSION['phiten_admin_auth'])) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Chưa đăng nhập quản trị.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if ($requireCsrf) {
        $sentToken = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        $sessToken = (string)($_SESSION['phiten_csrf'] ?? '');
        if ($sentToken === '' || $sessToken === '' || !hash_equals($sessToken, $sentToken)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'message' => 'Phiên làm việc hết hạn hoặc CSRF token không hợp lệ. Vui lòng tải lại trang.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }
}

$action = (string)($_GET['action'] ?? '');

if ($action === 'ping') {
    $authed = !empty($_SESSION['phiten_admin_auth']);
    if ($authed && (string)($_GET['tab_alive'] ?? '') === '1') {
        unset($_SESSION['phiten_tab_closing_at']);
    }
    $authCfg = getConfiguredAuthRecord($authFile);
    $configured = ($authCfg['username'] !== '' && isValidPasswordHashFormat($authCfg['password_hash']));
    $payload = [
        'success' => true,
        'mode' => 'php',
        'configured' => $configured,
        'authenticated' => $authed,
    ];
    if ($authed) {
        $payload['csrfToken'] = getOrCreateCsrfToken();
    }
    echo json_encode($payload);
    exit;
}

if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $maxAttempts = max(1, (int)getAppEnv('PHITEN_RATE_LIMIT_MAX', '5'));
    $windowSec = max(60, (int)getAppEnv('PHITEN_RATE_LIMIT_WINDOW', '600'));
    $bucketKey = 'login_' . sha1(getClientIp());

    $rl = checkRateLimit($rateLimitFile, $bucketKey, $maxAttempts, $windowSec);
    if ($rl['blocked']) {
        $mins = (int)ceil($rl['retryAfter'] / 60);
        header('Retry-After: ' . $rl['retryAfter']);
        http_response_code(429);
        echo json_encode([
            'success' => false,
            'message' => "Bạn đã nhập sai quá {$maxAttempts} lần. Vui lòng thử lại sau khoảng {$mins} phút.",
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    $hp = is_array($body) ? trim((string)($body['website_hp'] ?? '')) : '';
    if ($hp !== '' || !is_array($body)) {
        recordRateLimitHit($rateLimitFile, $bucketKey, $windowSec);
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Sai tài khoản hoặc mật khẩu.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $user = trim((string)($body['username'] ?? ''));
    $pass = (string)($body['password'] ?? '');

    $authCfg = getConfiguredAuthRecord($authFile);
    $expectedUser = $authCfg['username'];
    $expectedHash = $authCfg['password_hash'];
    $hasValidCfg = ($expectedUser !== '' && isValidPasswordHashFormat($expectedHash));

    // Timing-safe constant verification even if username doesn't exist or config is incomplete
    $dummyHash = '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
    $hashToCheck = $hasValidCfg ? $expectedHash : $dummyHash;
    $passOk = password_verify($pass, $hashToCheck);
    $userOk = $hasValidCfg && $user !== '' && hash_equals($expectedUser, $user);

    if ($userOk && $passOk) {
        clearRateLimitBucket($rateLimitFile, $bucketKey);
        session_regenerate_id(true);
        $_SESSION['phiten_admin_auth'] = true;
        $_SESSION['phiten_admin_user'] = $expectedUser;
        $_SESSION['phiten_csrf'] = bin2hex(random_bytes(32));
        $_SESSION['phiten_login_at'] = time();
        unset($_SESSION['phiten_tab_closing_at']);
        echo json_encode([
            'success' => true,
            'csrfToken' => $_SESSION['phiten_csrf'],
        ]);
    } else {
        recordRateLimitHit($rateLimitFile, $bucketKey, $windowSec);
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Sai tài khoản hoặc mật khẩu.'], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

if ($action === 'tab_closing' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!empty($_SESSION['phiten_admin_auth'])) {
        $postedToken = (string)($_POST['csrf_token'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        $sessToken = (string)($_SESSION['phiten_csrf'] ?? '');
        if ($postedToken !== '' && $sessToken !== '' && hash_equals($sessToken, $postedToken)) {
            $_SESSION['phiten_tab_closing_at'] = microtime(true);
        }
    }
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        setcookie(session_name(), '', [
            'expires'  => time() - 42000,
            'path'     => '/',
            'domain'   => '',
            'secure'   => $cookieSecure,
            'httponly' => true,
            'samesite' => 'Strict',
        ]);
    }
    @session_destroy();
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'change_password' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    $currentPass = is_array($body) ? (string)($body['current_password'] ?? '') : '';
    $newPass = is_array($body) ? trim((string)($body['password'] ?? '')) : '';

    $authCfg = getConfiguredAuthRecord($authFile);
    if (!isValidPasswordHashFormat($authCfg['password_hash']) || !password_verify($currentPass, $authCfg['password_hash'])) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Mật khẩu hiện tại không đúng.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if (strlen($newPass) < 8 || strlen($newPass) > 128) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Mật khẩu mới cần từ 8 đến 128 ký tự.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $envHashNow = trim(getAppEnv('PHITEN_ADMIN_PASS_HASH', ''));
    writeJsonFile($authFile, [
        'username' => $authCfg['username'],
        'password_hash' => hashPasswordSecure($newPass),
        'env_hash_sig' => ($envHashNow !== '' ? hash('sha256', $envHashNow) : ''),
        'updatedAt' => gmdate('c'),
    ]);
    echo json_encode(['success' => true]);
    exit;
}

function migrateLegacyPreorderContent($data) {
    if (!is_array($data)) {
        return $data;
    }
    $exactMap = [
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
    ];
    array_walk_recursive($data, function (&$val, $key) use ($exactMap) {
        if (!is_string($val)) return;
        if (isset($exactMap[$val])) {
            $val = $exactMap[$val];
            return;
        }
        if ($key === 'subtitle' && (stripos($val, 'pre-order') !== false || stripos($val, 'giảm ngay 10%') !== false || stripos($val, 'từ 3 áo') !== false)) {
            $val = 'Chọn màu áo, size và số lượng bên dưới để đặt hàng ngay Phiten Active Tee Spring 2027.';
        } elseif ($key === 'description' && stripos($val, 'Đặt trước (Pre-order)') !== false) {
            $val = 'Đặt hàng ngay Áo thun thể thao Phiten Active Tee Spring 2027 với 5 sắc màu năng lượng: Deep Navy, Aqua Splash, Pistachio Green, Pop Pink, Energy Orange.';
        }
    });
    return $data;
}

if ($action === 'get_content') {
    $saved = readJsonFile($contentFile, null);
    if (is_array($saved)) {
        $saved = migrateLegacyPreorderContent($saved);
    }
    echo json_encode(['success' => true, 'data' => $saved], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'save_content' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    if (!is_array($body)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Dữ liệu nội dung không hợp lệ.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $sanitized = sanitizeContentPayload($body);
    if (isset($sanitized['inventory']) && is_array($sanitized['inventory'])) {
        $sanitized['inventory'] = normalizeInventoryMatrix($sanitized);
    }
    withStateLock($stockLockFile, function () use ($contentFile, $sanitized) {
        writeJsonFile($contentFile, $sanitized);
    });
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'submit_order' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $orderBucket = 'order_' . sha1(getClientIp());
    $orderRl = checkRateLimit($rateLimitFile, $orderBucket, 20, 600);
    if ($orderRl['blocked']) {
        header('Retry-After: ' . $orderRl['retryAfter']);
        http_response_code(429);
        echo json_encode(['success' => false, 'message' => 'Bạn đã gửi quá nhiều đơn trong thời gian ngắn. Vui lòng thử lại sau ít phút.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    $hpOrder = is_array($body) ? trim((string)($body['website_url'] ?? '')) : '';
    if (!is_array($body) || $hpOrder !== '') {
        recordRateLimitHit($rateLimitFile, $orderBucket, 600);
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Không thể gửi đơn hàng lúc này.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $nameVal = sanitizeText((string)($body['name'] ?? ''), 120);
    $phoneVal = sanitizeText((string)($body['phone'] ?? ''), 32);
    $email = str_replace(["\r", "\n"], '', sanitizeText((string)($body['email'] ?? ''), 160));
    $addressVal = sanitizeText((string)($body['address'] ?? ''), 255);

    if ($nameVal === '' || $phoneVal === '' || $email === '' || $addressVal === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Vui lòng nhập đầy đủ Họ tên, Số điện thoại, Email và Địa chỉ nhận hàng.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $phoneDigits = preg_replace('/\D+/', '', $phoneVal);
    if (strlen($phoneDigits) < 9 || strlen($phoneDigits) > 15) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Số điện thoại không hợp lệ.']);
        exit;
    }

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Định dạng Email không hợp lệ.']);
        exit;
    }

    $qty = (int)($body['qty'] ?? 0);
    if ($qty < 1 || $qty > 500) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Tổng số lượng không hợp lệ.']);
        exit;
    }

    $validColors = ['navy', 'aqua', 'green', 'pink', 'orange'];
    $defaultOrderSize = strtoupper(trim(strip_tags((string)($body['size'] ?? 'L'))));
    if ($defaultOrderSize === '') {
        $defaultOrderSize = 'L';
    }
    $cleanItems = [];
    if (!empty($body['items']) && is_array($body['items'])) {
        $seen = [];
        $sumItems = 0;
        foreach ($body['items'] as $it) {
            if (!is_array($it)) continue;
            $ck = strip_tags((string)($it['colorKey'] ?? ''));
            $sz = strtoupper(trim(strip_tags((string)($it['size'] ?? $defaultOrderSize))));
            $iq = (int)($it['qty'] ?? 0);
            if ($sz === '' || strlen($sz) > 16) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Size của biến thể không hợp lệ.']);
                exit;
            }
            $pairKey = $ck . '__' . $sz;
            if ($ck !== 'combo5') {
                if (!in_array($ck, $validColors, true) || isset($seen[$pairKey]) || $iq <= 0) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'Phân bổ Màu & Size không hợp lệ hoặc bị trùng.']);
                    exit;
                }
            } elseif (isset($seen[$pairKey]) || $iq <= 0) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Phân bổ Combo & Size không hợp lệ hoặc bị trùng.']);
                exit;
            }
            $seen[$pairKey] = true;
            $sumItems += $iq;
            $cleanItems[] = [
                'colorKey'  => $ck,
                'colorName' => strip_tags((string)($it['colorName'] ?? $ck)),
                'size'      => $sz,
                'qty'       => $iq,
            ];
        }
        if ($sumItems !== $qty) {
            http_response_code(400);
            echo json_encode(['success' => false, 'message' => 'Tổng số lượng các dòng không khớp với tổng số lượng đặt.']);
            exit;
        }
    }

    $rawOrderId = sanitizeText((string)($body['id'] ?? ''), 40);
    if ($rawOrderId === '' || !preg_match('/^[A-Za-z0-9_-]{4,40}$/', $rawOrderId)) {
        $rawOrderId = 'PT-' . date('Ymd-His');
    }
    $rawPm = strtolower(trim((string)($body['paymentMethod'] ?? 'cod')));
    $paymentMethod = ($rawPm === 'qr_transfer' || $rawPm === 'qr') ? 'qr_transfer' : 'cod';
    $paymentMethodLabel = $paymentMethod === 'qr_transfer'
        ? 'Chuyển khoản QR'
        : 'COD (Thanh toán khi nhận hàng)';
    $initialStatus = $paymentMethod === 'qr_transfer'
        ? 'Khách chuyển khoản - Chờ kế toán xác nhận'
        : 'Mới';

    $totalNum = max(0, (int)($body['totalNumeric'] ?? 0));
    $rawCancelToken = trim((string)($body['cancelToken'] ?? ''));
    $qrCancelHash = ($paymentMethod === 'qr_transfer' && strlen($rawCancelToken) >= 16)
        ? hash('sha256', $rawCancelToken)
        : '';

    $order = [
        'id'                 => $rawOrderId,
        'createdAt'          => date('c'),
        'colorKey'           => sanitizeText((string)($body['colorKey'] ?? 'navy'), 32),
        'colorName'          => sanitizeText((string)($body['colorName'] ?? ''), 400),
        'items'              => $cleanItems,
        'size'               => sanitizeText((string)($body['size'] ?? 'L'), 48),
        'qty'                => $qty,
        'totalNumeric'       => $totalNum,
        'totalText'          => sanitizeText((string)($body['totalText'] ?? ''), 48),
        'paymentMethod'      => $paymentMethod,
        'paymentMethodLabel' => $paymentMethodLabel,
        'name'               => $nameVal,
        'phone'              => $phoneVal,
        'email'              => $email,
        'address'            => $addressVal,
        'note'               => sanitizeText((string)($body['note'] ?? ''), 500),
        'status'             => $initialStatus,
    ];
    if ($qrCancelHash !== '') {
        $order['qrCancelHash'] = $qrCancelHash;
    }

    $stockLockResult = withStateLock($stockLockFile, function () use ($contentFile, $ordersFile, &$order) {
        $contentData = readJsonFile($contentFile, []);
        if (!is_array($contentData)) $contentData = [];
        $inventory   = normalizeInventoryMatrix($contentData);
        $validColors = getInventoryColorKeysFromContent($contentData);
        $itemsForStock = buildOrderItemsForStock($order);
        $demand = buildPhysicalStockDemand($itemsForStock, $validColors);
        $stockErr = checkStockSufficiency($inventory, $demand, $contentData);
        if ($stockErr !== null) {
            return ['ok' => false, 'message' => $stockErr, 'inventory' => $inventory];
        }

        if (isAutoDeductStockEnabled($contentData) && !empty($demand)) {
            foreach ($demand as $ck => $sizeMap) {
                foreach ($sizeMap as $sz => $needed) {
                    $inventory[$ck][$sz] = max(0, (int)($inventory[$ck][$sz] ?? 0) - $needed);
                }
            }
            $contentData['inventory'] = $inventory;
            writeJsonFile($contentFile, $contentData);
            $order['stockDeducted'] = true;
        } else {
            $order['stockDeducted'] = false;
        }

        $orders = readJsonFile($ordersFile, []);
        array_unshift($orders, $order);
        writeJsonFile($ordersFile, $orders);
        return ['ok' => true, 'inventory' => $inventory];
    });

    if (empty($stockLockResult['ok'])) {
        http_response_code(409);
        echo json_encode([
            'success'    => false,
            'outOfStock' => true,
            'inventory'  => $stockLockResult['inventory'] ?? null,
            'message'    => $stockLockResult['message'] ?? 'Sản phẩm vừa hết hàng, vui lòng kiểm tra lại.',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    recordRateLimitHit($rateLimitFile, $orderBucket, 600);
    $notifyResult = ['sent' => false];
    try {
        $notifyResult = sendOrderNotificationEmail($notifyFile, $order, false);
    } catch (Throwable $e) {
        $notifyResult = ['sent' => false];
    }
    $publicOrder = $order;
    unset($publicOrder['qrCancelHash']);
    echo json_encode([
        'success' => true,
        'order' => $publicOrder,
        'inventory' => $stockLockResult['inventory'] ?? null,
        'notification' => ['sent' => !empty($notifyResult['sent'])]
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'cancel_pending_qr_order' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    $id = sanitizeText((string)($body['id'] ?? ''), 40);
    $sentToken = trim((string)($body['cancelToken'] ?? ''));
    if ($id === '' || strlen($sentToken) < 16) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Yêu cầu không hợp lệ.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $sentHash = hash('sha256', $sentToken);
    $cancelRes = withStateLock($stockLockFile, function () use ($ordersFile, $contentFile, $id, $sentHash) {
        $orders = readJsonFile($ordersFile, []);
        $updated = [];
        $found = false;
        $canceledOrder = null;
        foreach ($orders as $item) {
            if (($item['id'] ?? '') === $id) {
                $found = true;
                $storedHash = (string)($item['qrCancelHash'] ?? '');
                if ($storedHash === '' || !hash_equals($storedHash, $sentHash)) {
                    return ['code' => 403, 'payload' => ['success' => false, 'message' => 'Không có quyền hủy đơn tạm này.']];
                }
                $currStatus = (string)($item['status'] ?? '');
                if ($currStatus !== 'Khách chuyển khoản - Chờ kế toán xác nhận') {
                    return [
                        'code' => 409,
                        'payload' => [
                            'success' => false,
                            'alreadyConfirmed' => true,
                            'message' => 'Đơn hàng này đã được xử lý hoặc kế toán đã xác nhận, không thể quay lại đổi phương thức.'
                        ]
                    ];
                }
                $canceledOrder = $item;
                continue;
            }
            $updated[] = $item;
        }
        $inv = null;
        if ($found) {
            if ($canceledOrder && !empty($canceledOrder['stockDeducted'])) {
                $deltaRes = applyInventoryDeltaLocked($contentFile, $canceledOrder, 1);
                $inv = $deltaRes['inventory'] ?? null;
            }
            writeJsonFile($ordersFile, $updated);
        }
        return ['code' => 200, 'payload' => ['success' => true, 'inventory' => $inv]];
    });
    http_response_code((int)($cancelRes['code'] ?? 200));
    echo json_encode($cancelRes['payload'] ?? ['success' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'get_orders') {
    requireAdminAuth();
    $orders = readJsonFile($ordersFile, []);
    foreach ($orders as &$ord) {
        if (is_array($ord)) {
            unset($ord['qrCancelHash']);
        }
    }
    unset($ord);
    echo json_encode(['success' => true, 'data' => $orders], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'update_order_status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    $id = sanitizeText((string)($body['id'] ?? ''), 40);
    $status = sanitizeText((string)($body['status'] ?? 'Mới'), 80);
    $allowedStatuses = ['Mới', 'Khách chuyển khoản - Chờ kế toán xác nhận', 'Đã xác nhận', 'Đang giao', 'Hoàn thành', 'Hủy'];
    if (!in_array($status, $allowedStatuses, true)) {
        $status = 'Mới';
    }
    $statusRes = withStateLock($stockLockFile, function () use ($ordersFile, $contentFile, $id, $status) {
        $orders = readJsonFile($ordersFile, []);
        $updatedInv = null;
        foreach ($orders as &$item) {
            if (($item['id'] ?? '') === $id) {
                $oldStatus = (string)($item['status'] ?? 'Mới');
                if ($oldStatus !== 'Hủy' && $status === 'Hủy' && !empty($item['stockDeducted'])) {
                    $resDelta = applyInventoryDeltaLocked($contentFile, $item, 1);
                    $updatedInv = $resDelta['inventory'] ?? null;
                    $item['stockDeducted'] = false;
                    $item['stockRestored'] = true;
                } elseif ($oldStatus === 'Hủy' && $status !== 'Hủy' && !empty($item['stockRestored'])) {
                    $contentData = readJsonFile($contentFile, []);
                    if (isAutoDeductStockEnabled(is_array($contentData) ? $contentData : [])) {
                        $resDelta = applyInventoryDeltaLocked($contentFile, $item, -1);
                        if (empty($resDelta['ok'])) {
                            return [
                                'code' => 409,
                                'payload' => [
                                    'success' => false,
                                    'message' => 'Không thể khôi phục đơn từ trạng thái Hủy vì tồn kho hiện tại không đủ: ' . ($resDelta['message'] ?? '')
                                ]
                            ];
                        }
                        $updatedInv = $resDelta['inventory'] ?? null;
                        $item['stockDeducted'] = true;
                        unset($item['stockRestored']);
                    }
                }
                $item['status'] = $status;
            }
        }
        unset($item);
        writeJsonFile($ordersFile, $orders);
        if ($updatedInv === null) {
            $contentData = readJsonFile($contentFile, []);
            $updatedInv = normalizeInventoryMatrix(is_array($contentData) ? $contentData : []);
        }
        return ['code' => 200, 'payload' => ['success' => true, 'inventory' => $updatedInv]];
    });
    http_response_code((int)($statusRes['code'] ?? 200));
    echo json_encode($statusRes['payload'] ?? ['success' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'delete_order' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    $id = sanitizeText((string)($body['id'] ?? ''), 40);
    $delRes = withStateLock($stockLockFile, function () use ($ordersFile, $contentFile, $id) {
        $orders = readJsonFile($ordersFile, []);
        $remaining = [];
        $updatedInv = null;
        foreach ($orders as $o) {
            if (($o['id'] ?? '') === $id) {
                $st = (string)($o['status'] ?? '');
                if (!empty($o['stockDeducted']) && in_array($st, ['Mới', 'Khách chuyển khoản - Chờ kế toán xác nhận'], true)) {
                    $resDelta = applyInventoryDeltaLocked($contentFile, $o, 1);
                    $updatedInv = $resDelta['inventory'] ?? null;
                }
                continue;
            }
            $remaining[] = $o;
        }
        writeJsonFile($ordersFile, $remaining);
        return ['success' => true, 'inventory' => $updatedInv];
    });
    echo json_encode($delRes, JSON_UNESCAPED_UNICODE);
    exit;
}

function ensureUploadDirSecurity(string $uploadDir): void {
    if (!is_dir($uploadDir)) {
        @mkdir($uploadDir, 0755, true);
    }
    $ht = $uploadDir . DIRECTORY_SEPARATOR . '.htaccess';
    if (!file_exists($ht)) {
        @file_put_contents($ht, "<FilesMatch \"\\.(php|phtml|phar|cgi|pl|py|jsp|asp|sh)$\">\n  Require all denied\n</FilesMatch>\n");
    }
}

function scanImageFiles(string $dir, string $prefix = ''): array {
    $allowed = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'];
    $list = [];
    if (!is_dir($dir)) {
        return $list;
    }
    $items = @scandir($dir);
    if (!is_array($items)) {
        return $list;
    }
    foreach ($items as $entry) {
        if ($entry === '.' || $entry === '..' || $entry === '.htaccess' || $entry === 'qr-ck-jhb.png' || $entry === 'qr-ck-jhb.jpg') {
            continue;
        }
        $full = $dir . DIRECTORY_SEPARATOR . $entry;
        if (!is_file($full)) {
            continue;
        }
        $ext = strtolower(pathinfo($entry, PATHINFO_EXTENSION));
        if (!in_array($ext, $allowed, true)) {
            continue;
        }
        $rel = ($prefix !== '' ? $prefix . '/' : '') . $entry;
        $list[] = [
            'name' => $entry,
            'path' => $rel,
            'url'  => 'assets/' . $rel,
            'size' => (int)@filesize($full),
            'mtime' => (int)@filemtime($full),
        ];
    }
    usort($list, fn($a, $b) => $b['mtime'] <=> $a['mtime']);
    return $list;
}

if ($action === 'list_media') {
    requireAdminAuth();
    ensureUploadDirSecurity($uploadDir);
    echo json_encode([
        'success'  => true,
        'uploads'  => scanImageFiles($uploadDir, 'uploads'),
        'builtins' => scanImageFiles($assetsDir, ''),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'upload_image' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    if (!isset($_FILES['file']) || !is_array($_FILES['file']) || ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Không nhận được file ảnh hợp lệ.']);
        exit;
    }
    $file = $_FILES['file'];
    $size = (int)($file['size'] ?? 0);
    if ($size <= 0 || $size > 10 * 1024 * 1024) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Dung lượng ảnh phải lớn hơn 0 và tối đa 10MB.']);
        exit;
    }
    $origName = (string)($file['name'] ?? 'image.png');
    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    $allowed = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'];
    if (!in_array($ext, $allowed, true)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Định dạng ảnh không hỗ trợ. Chỉ nhận JPG, PNG, WEBP, GIF, SVG.']);
        exit;
    }
    $tmp = (string)$file['tmp_name'];
    if ($ext === 'svg') {
        $svgRaw = (string)@file_get_contents($tmp);
        if ($svgRaw === '' || preg_match('/<script\b|javascript:|on\w+\s*=/i', $svgRaw)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'message' => 'File SVG chứa mã không an toàn hoặc trống.']);
            exit;
        }
    } else {
        $imgInfo = @getimagesize($tmp);
        if ($imgInfo === false) {
            http_response_code(400);
            echo json_encode(['success' => false, 'message' => 'Tệp tải lên không phải là hình ảnh hợp lệ.']);
            exit;
        }
    }

    ensureUploadDirSecurity($uploadDir);
    $baseRaw = pathinfo($origName, PATHINFO_FILENAME);
    $slug = strtolower(trim((string)preg_replace('/[^a-zA-Z0-9_-]+/', '-', $baseRaw), '-'));
    if ($slug === '') {
        $slug = 'phiten-img';
    }
    $slug = substr($slug, 0, 48);
    $newName = $slug . '-' . date('YmdHis') . '-' . substr(bin2hex(random_bytes(3)), 0, 6) . '.' . $ext;
    $destPath = $uploadDir . DIRECTORY_SEPARATOR . $newName;
    if (!@move_uploaded_file($tmp, $destPath)) {
        http_response_code(500);
        echo json_encode(['success' => false, 'message' => 'Không thể lưu file lên máy chủ. Kiểm tra quyền ghi thư mục assets/uploads/.']);
        exit;
    }

    $relPath = 'uploads/' . $newName;
    echo json_encode([
        'success' => true,
        'item' => [
            'name' => $newName,
            'path' => $relPath,
            'url'  => 'assets/' . $relPath,
            'size' => (int)@filesize($destPath),
            'mtime' => time(),
        ],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'delete_media' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    $rel = ltrim(str_replace('\\', '/', trim((string)($body['path'] ?? ''))), '/');
    if (strpos($rel, 'assets/') === 0) {
        $rel = substr($rel, 7);
    }
    if ($rel === '' || strpos($rel, '..') !== false || strpos($rel, 'uploads/') !== 0) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Chỉ có thể xóa file ảnh do bạn tải lên trong assets/uploads/. Ảnh hệ thống gốc chỉ được gỡ/ẩn khỏi vị trí.']);
        exit;
    }
    $fileName = substr($rel, 8);
    if ($fileName === '' || strpos($fileName, '/') !== false) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Đường dẫn ảnh không hợp lệ.']);
        exit;
    }
    $realUploadDir = realpath($uploadDir);
    $targetFile = $realUploadDir ? ($realUploadDir . DIRECTORY_SEPARATOR . $fileName) : '';
    if ($targetFile && file_exists($targetFile) && is_file($targetFile)) {
        @unlink($targetFile);
    }
    echo json_encode(['success' => true]);
    exit;
}

// =========================================================================
// GMAIL ORDER NOTIFICATION HELPERS & ROUTES (Admin Only)
// =========================================================================

function detectDefaultAdminUrl(): string {
    $host = trim((string)($_SERVER['HTTP_HOST'] ?? ''));
    if ($host === '') {
        return 'https://phiten.vn/phiten-active-tee/admin';
    }
    $isHttps = (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off')
        || ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443)
        || (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https');
    $scheme = $isHttps ? 'https' : 'http';
    $scriptDir = str_replace('\\', '/', dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/admin.html')));
    $basePath = ($scriptDir === '/' || $scriptDir === '.' || $scriptDir === '\\') ? '' : rtrim($scriptDir, '/');
    return $scheme . '://' . $host . $basePath . '/admin';
}

function parseRecipientEmails(string $raw): array {
    $parts = preg_split('/[\s,;]+/', trim($raw), -1, PREG_SPLIT_NO_EMPTY);
    if (!is_array($parts)) {
        return [];
    }
    $valid = [];
    foreach ($parts as $p) {
        $email = trim(str_replace(["\r", "\n"], '', $p));
        if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $valid[strtolower($email)] = $email;
        }
    }
    return array_values($valid);
}

function findInvalidEmails(string $raw): array {
    $parts = preg_split('/[\s,;]+/', trim($raw), -1, PREG_SPLIT_NO_EMPTY);
    if (!is_array($parts)) {
        return [];
    }
    $bad = [];
    foreach ($parts as $p) {
        $email = trim($p);
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $bad[] = $email;
        }
    }
    return $bad;
}

function readNotificationConfig(string $notifyFile): array {
    $saved = readJsonFile($notifyFile, []);
    $defaults = [
        'enabled' => false,
        'notifyEmails' => '',
        'adminUrl' => detectDefaultAdminUrl(),
        'mode' => 'php_mail',
        'smtpHost' => 'smtp.gmail.com',
        'smtpPort' => 465,
        'smtpUser' => '',
        'smtpPass' => '',
        'updatedAt' => '',
    ];
    $cfg = array_merge($defaults, is_array($saved) ? $saved : []);
    $cfg['enabled'] = !empty($cfg['enabled']);
    $cfg['notifyEmails'] = trim((string)($cfg['notifyEmails'] ?? ''));
    $cfg['adminUrl'] = trim((string)($cfg['adminUrl'] ?? '')) ?: detectDefaultAdminUrl();
    $cfg['mode'] = (($cfg['mode'] ?? '') === 'smtp') ? 'smtp' : 'php_mail';
    $cfg['smtpHost'] = trim((string)($cfg['smtpHost'] ?? '')) ?: getAppEnv('PHITEN_SMTP_HOST', 'smtp.gmail.com');
    $cfg['smtpPort'] = (int)($cfg['smtpPort'] ?? getAppEnv('PHITEN_SMTP_PORT', '465')) ?: 465;
    $cfg['smtpUser'] = trim((string)($cfg['smtpUser'] ?? '')) ?: getAppEnv('PHITEN_SMTP_USER', '');
    $cfg['smtpPass'] = ((string)($cfg['smtpPass'] ?? '') !== '') ? (string)$cfg['smtpPass'] : getAppEnv('PHITEN_SMTP_PASS', '');
    return $cfg;
}

function formatVietnamOrderTime(string $iso): string {
    try {
        $dt = new DateTime($iso !== '' ? $iso : 'now', new DateTimeZone('UTC'));
        $dt->setTimezone(new DateTimeZone('Asia/Ho_Chi_Minh'));
        return $dt->format('d/m/Y H:i:s') . ' (GMT+7)';
    } catch (Throwable $e) {
        return $iso !== '' ? $iso : date('d/m/Y H:i:s');
    }
}

function buildOrderNotificationHtml(array $order, string $adminUrl, bool $isTest = false): array {
    $esc = fn($v) => htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8');

    $orderId   = (string)($order['id'] ?? 'PT-TEST');
    $createdAt = formatVietnamOrderTime((string)($order['createdAt'] ?? ''));
    $name      = (string)($order['name'] ?? '');
    $phone     = (string)($order['phone'] ?? '');
    $email     = (string)($order['email'] ?? '');
    $address   = (string)($order['address'] ?? '');
    $colorName = (string)($order['colorName'] ?? ($order['color'] ?? ''));
    $size      = (string)($order['size'] ?? '');
    $qty       = (int)($order['qty'] ?? 1);
    $orderItems = (!empty($order['items']) && is_array($order['items'])) ? $order['items'] : [];
    if (!empty($orderItems)) {
        $itemHtmlLines = [];
        foreach ($orderItems as $it) {
            if (!is_array($it)) continue;
            $cNm = (string)($it['colorName'] ?? ($it['colorKey'] ?? ''));
            $iSz = (string)($it['size'] ?? $size ?: 'L');
            $iQt = (int)($it['qty'] ?? 1);
            $itemHtmlLines[] = '<div style="margin:2px 0;">&bull; <strong>' . $esc($cNm) . '</strong> - Size <strong>' . $esc($iSz) . '</strong>: <strong>' . $esc((string)$iQt) . '</strong></div>';
        }
        $variantDisplayHtml = !empty($itemHtmlLines) ? implode('', $itemHtmlLines) : $esc($colorName);
    } else {
        $variantDisplayHtml = $esc($colorName);
    }
    $subtotalNum = (int)($order['subtotalNumeric'] ?? 0);
    $shippingFee = (int)($order['shippingFee'] ?? 0);
    $totalText = (string)($order['totalText'] ?? ($order['total'] ?? ''));
    if ($totalText === '' && !empty($order['totalNumeric'])) {
        $totalText = number_format((int)$order['totalNumeric'], 0, ',', '.') . 'đ';
    }
    $priceBreakdownHtml = ($shippingFee > 0 && $subtotalNum > 0)
        ? '<div style="margin-top:3px;font-size:12px;font-weight:500;color:#64748b;">(Tiền áo: ' . $esc(number_format($subtotalNum, 0, ',', '.') . 'đ') . ' + Phí ship: ' . $esc(number_format($shippingFee, 0, ',', '.') . 'đ') . ')</div>'
        : '<div style="margin-top:3px;font-size:12px;font-weight:500;color:#64748b;">(Có tính phí ship riêng)</div>';
    $pmKey = strtolower(trim((string)($order['paymentMethod'] ?? 'cod')));
    $isQrTransfer = ($pmKey === 'qr_transfer' || $pmKey === 'qr');
    $pmLabel = (string)($order['paymentMethodLabel'] ?? ($isQrTransfer ? 'Chuyển khoản QR' : 'COD (Thanh toán khi nhận hàng)'));
    $pmShort = $isQrTransfer ? 'Chuyển khoản QR' : 'COD';
    $orderStatus = (string)($order['status'] ?? ($isQrTransfer ? 'Khách chuyển khoản - Chờ kế toán xác nhận' : 'Mới'));
    $note = (string)($order['note'] ?? '');

    if ($isTest) {
        $subjectText = '[Phiten Active Tee] Email kiểm tra thông báo đơn hàng thành công';
        $badgeLabel  = 'EMAIL KIỂM TRA HỆ THỐNG THÔNG BÁO';
        $headingText = 'Kết Nối Thông Báo Gmail Đã Sẵn Sàng';
        $leadText    = 'Đây là email kiểm tra từ hệ thống Phiten Active Tee. Khi có khách đặt hàng mới, bạn sẽ nhận được thông báo đầy đủ tương tự kèm nút truy cập nhanh trang Quản trị Admin.';
    } else {
        $subjectText = "[Phiten Active Tee] Đơn hàng mới {$orderId} — {$name} ({$qty} áo) [{$pmShort}]";
        $badgeLabel  = $isQrTransfer ? 'ĐƠN CHUYỂN KHOẢN QR • CHỜ KẾ TOÁN XÁC NHẬN' : 'ĐƠN HÀNG MỚI (COD) • PHITEN ACTIVE TEE';
        $headingText = "Đơn Hàng Mới #{$orderId}";
        $leadText    = $isQrTransfer
            ? 'Khách hàng đã đặt hàng và chọn CHUYỂN KHOẢN QR. Vui lòng kiểm tra tài khoản ngân hàng và bấm nút "Đã xác nhận" trong trang Admin khi tiền về.'
            : 'Khách hàng vừa hoàn tất đặt hàng (Thanh toán COD khi nhận hàng) trên Landing Page Phiten Active Tee. Vui lòng mở trang Admin để xử lý đơn.';
    }

    $pmBadgeHtml = $isQrTransfer
        ? '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#eef4ff;color:#003da5;border:1px solid #bfd3f8;font-weight:700;font-size:13px;">Chuyển khoản QR</span>'
        : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;font-weight:700;font-size:13px;">COD (Thanh toán khi nhận hàng)</span>';
    $statusBadgeHtml = $isQrTransfer
        ? '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;font-weight:700;font-size:13px;">' . $esc($orderStatus) . '</span>'
        : '<strong style="color:#0f172a;">' . $esc($orderStatus) . '</strong>';

    $noteRow = $note !== ''
        ? '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;width:145px;">Ghi chú</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;">' . nl2br($esc($note)) . '</td></tr>'
        : '';
    $emailCell = $email !== ''
        ? '<a href="mailto:' . $esc($email) . '" style="color:#003da5;text-decoration:none;">' . $esc($email) . '</a>'
        : '—';
    $phoneHref = preg_replace('/[^0-9+]/', '', $phone);
    $phoneCell = $phone !== ''
        ? '<a href="tel:' . $esc($phoneHref) . '" style="color:#003da5;font-weight:700;text-decoration:none;">' . $esc($phone) . '</a>'
        : '—';

    $html = '<!doctype html><html lang="vi"><head><meta charset="UTF-8" /></head>'
        . '<body style="margin:0;padding:24px;background:#f1f5f9;font-family:\'Be Vietnam Pro\',Arial,Helvetica,sans-serif;color:#0f172a;">'
        . '<div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #d5e0ef;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(0,61,165,0.08);">'
        . '<div style="background:linear-gradient(135deg,#002b75,#003da5);padding:24px 28px;color:#ffffff;">'
        . '<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;opacity:0.9;text-transform:uppercase;">' . $esc($badgeLabel) . '</div>'
        . '<h1 style="margin:8px 0 6px;font-size:22px;line-height:1.3;color:#ffffff;">' . $esc($headingText) . '</h1>'
        . '<div style="font-size:13px;opacity:0.88;">Thời gian: ' . $esc($createdAt) . '</div>'
        . '</div>'
        . '<div style="padding:24px 28px;">'
        . '<p style="margin:0 0 18px;font-size:14.5px;line-height:1.6;color:#334155;">' . $esc($leadText) . '</p>'
        . '<div style="margin:0 0 22px;text-align:center;">'
        . '<a href="' . $esc($adminUrl) . '" target="_blank" style="display:inline-block;background:#003da5;color:#ffffff;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:10px;font-size:15px;">Mở Trang Quản Trị Admin &rarr;</a>'
        . '</div>'
        . '<table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:10px;font-size:14px;">'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;background:#f8fbff;color:#64748b;font-weight:600;width:145px;">Mã đơn hàng</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#003da5;">' . $esc($orderId) . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Thanh toán</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . $pmBadgeHtml . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;background:#f8fbff;color:#64748b;font-weight:600;">Trạng thái đơn</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . $statusBadgeHtml . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Khách hàng</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">' . $esc($name) . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;background:#f8fbff;color:#64748b;font-weight:600;">Số điện thoại / Zalo</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . $phoneCell . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Email khách</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">' . $emailCell . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;background:#f8fbff;color:#64748b;font-weight:600;">Địa chỉ giao</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;">' . $esc($address) . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Sản phẩm &amp; Phân bổ</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;line-height:1.5;">' . $variantDisplayHtml . '</td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;background:#f8fbff;color:#64748b;font-weight:600;">Size &amp; Số lượng</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;">Size: <strong>' . $esc($size) . '</strong> &bull; Tổng <strong>' . $esc((string)$qty) . ' (áo/bộ)</strong></td></tr>'
        . '<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">Tổng tạm tính</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;"><span style="font-weight:800;font-size:18px;color:#003da5;">' . $esc($totalText) . '</span>' . $priceBreakdownHtml . '</td></tr>'
        . $noteRow
        . '</table>'
        . '<p style="margin:20px 0 0;padding:12px 14px;background:#f8fafc;border-radius:10px;font-size:12.5px;line-height:1.6;color:#475569;">'
        . 'Truy cập trực tiếp Trang Quản Trị để xem chi tiết &amp; xuất Excel:<br/>'
        . '<a href="' . $esc($adminUrl) . '" target="_blank" style="color:#003da5;word-break:break-all;">' . $esc($adminUrl) . '</a>'
        . '</p>'
        . '</div></div></body></html>';

    return [
        'subjectText' => $subjectText,
        'subjectEncoded' => '=?UTF-8?B?' . base64_encode(str_replace(["\r", "\n"], ' ', $subjectText)) . '?=',
        'html' => $html,
    ];
}

function smtpReadResponse($sock): array {
    $data = '';
    $code = 0;
    while (!feof($sock)) {
        $line = @fgets($sock, 512);
        if ($line === false) {
            break;
        }
        $data .= $line;
        if (strlen($line) >= 3 && is_numeric(substr($line, 0, 3))) {
            $code = (int)substr($line, 0, 3);
            if (strlen($line) < 4 || $line[3] === ' ') {
                break;
            }
        }
    }
    return [$code, trim($data)];
}

function smtpSendCommand($sock, string $cmd, array $expectedCodes): array {
    @fwrite($sock, $cmd . "\r\n");
    [$code, $resp] = smtpReadResponse($sock);
    return [in_array($code, $expectedCodes, true), $code, $resp];
}

function sendViaSmtp(array $cfg, array $recipients, string $encodedSubject, string $htmlBody, string $replyTo = ''): array {
    $host = preg_replace('/[^a-zA-Z0-9.-]/', '', $cfg['smtpHost']);
    $port = (int)$cfg['smtpPort'];
    $user = str_replace(["\r", "\n"], '', $cfg['smtpUser']);
    $pass = str_replace(["\r", "\n"], '', $cfg['smtpPass']);

    if ($host === '' || $port <= 0 || !filter_var($user, FILTER_VALIDATE_EMAIL) || $pass === '') {
        return ['sent' => false, 'method' => 'smtp', 'detail' => 'Thiếu thông tin tài khoản Gmail hoặc Mật khẩu ứng dụng SMTP.'];
    }

    $transport = ($port === 465) ? "ssl://{$host}:{$port}" : "tcp://{$host}:{$port}";
    $ctx = stream_context_create([
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
            'allow_self_signed' => false,
        ],
    ]);

    $errno = 0;
    $errstr = '';
    $sock = @stream_socket_client($transport, $errno, $errstr, 12, STREAM_CLIENT_CONNECT, $ctx);
    if (!$sock) {
        return [
            'sent' => false,
            'method' => 'smtp',
            'detail' => "Không kết nối được SMTP ({$host}:{$port}): {$errstr} ({$errno}). Hãy kiểm tra tên máy chủ SMTP (smtp.gmail.com hoặc smtp.hostinger.com) và thử đổi cổng giữa 465 (SSL) và 587 (TLS).",
        ];
    }
    stream_set_timeout($sock, 12);

    [$code, $greet] = smtpReadResponse($sock);
    if ($code !== 220) {
        @fclose($sock);
        return ['sent' => false, 'method' => 'smtp', 'detail' => "SMTP không phản hồi 220: {$greet}"];
    }

    $ehloHost = preg_replace('/[^a-zA-Z0-9.-]/', '', explode(':', (string)($_SERVER['HTTP_HOST'] ?? 'phiten.vn'))[0]) ?: 'phiten.vn';
    [$ok, $c, $r] = smtpSendCommand($sock, "EHLO {$ehloHost}", [250]);
    if (!$ok) {
        @fclose($sock);
        return ['sent' => false, 'method' => 'smtp', 'detail' => "Lỗi EHLO ({$c}): {$r}"];
    }

    if ($port !== 465) {
        [$ok, $c, $r] = smtpSendCommand($sock, 'STARTTLS', [220]);
        if (!$ok) {
            @fclose($sock);
            return ['sent' => false, 'method' => 'smtp', 'detail' => "Máy chủ SMTP không hỗ trợ STARTTLS ({$c}): {$r}"];
        }
        $cryptoMethod = STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT;
        if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) {
            $cryptoMethod |= STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT;
        }
        if (!@stream_socket_enable_crypto($sock, true, $cryptoMethod)) {
            @fclose($sock);
            return ['sent' => false, 'method' => 'smtp', 'detail' => 'Không bật được mã hóa TLS khi kết nối Gmail SMTP.'];
        }
        [$ok, $c, $r] = smtpSendCommand($sock, "EHLO {$ehloHost}", [250]);
        if (!$ok) {
            @fclose($sock);
            return ['sent' => false, 'method' => 'smtp', 'detail' => "Lỗi EHLO sau TLS ({$c}): {$r}"];
        }
    }

    [$ok, $c, $r] = smtpSendCommand($sock, 'AUTH LOGIN', [334]);
    if (!$ok) {
        @fclose($sock);
        return ['sent' => false, 'method' => 'smtp', 'detail' => "Lỗi AUTH LOGIN ({$c}): {$r}"];
    }
    [$ok, $c, $r] = smtpSendCommand($sock, base64_encode($user), [334]);
    if (!$ok) {
        @fclose($sock);
        return ['sent' => false, 'method' => 'smtp', 'detail' => "Gmail SMTP từ chối tên đăng nhập ({$c}): {$r}"];
    }
    [$ok, $c, $r] = smtpSendCommand($sock, base64_encode($pass), [235]);
    if (!$ok) {
        @fclose($sock);
        $isNonGmail = (stripos($user, '@gmail.com') === false && stripos($host, 'gmail.com') !== false);
        $extraHint = $isNonGmail
            ? ' Lưu ý: Nếu email công ty dùng hòm thư Hostinger (không phải Google Workspace), hãy bấm "Email tên miền Hostinger (smtp.hostinger.com)" rồi nhập mật khẩu hòm thư; nếu dùng Google Workspace bị khóa App Password, hãy dùng tạm 1 tài khoản @gmail.com cá nhân để gửi.'
            : ' Hãy mở link myaccount.google.com/apppasswords để tạo đúng mã App Password 16 ký tự (không dùng mật khẩu đăng nhập Gmail thường).';
        return ['sent' => false, 'method' => 'smtp', 'detail' => "Xác thực SMTP thất bại (mã {$c}). Sai Email gửi hoặc Mật khẩu ứng dụng.{$extraHint}"];
    }

    [$ok, $c, $r] = smtpSendCommand($sock, "MAIL FROM:<{$user}>", [250]);
    if (!$ok) {
        @fclose($sock);
        return ['sent' => false, 'method' => 'smtp', 'detail' => "Lỗi MAIL FROM ({$c}): {$r}"];
    }

    foreach ($recipients as $rcpt) {
        [$ok, $c, $r] = smtpSendCommand($sock, "RCPT TO:<{$rcpt}>", [250, 251]);
        if (!$ok) {
            @fclose($sock);
            return ['sent' => false, 'method' => 'smtp', 'detail' => "Lỗi người nhận {$rcpt} ({$c}): {$r}"];
        }
    }

    [$ok, $c, $r] = smtpSendCommand($sock, 'DATA', [354]);
    if (!$ok) {
        @fclose($sock);
        return ['sent' => false, 'method' => 'smtp', 'detail' => "Lỗi DATA ({$c}): {$r}"];
    }

    $fromName = '=?UTF-8?B?' . base64_encode('Phiten Active Tee') . '?=';
    $headers = [
        'Date: ' . date('r'),
        'Message-ID: <phiten-' . bin2hex(random_bytes(8)) . '@' . $ehloHost . '>',
        "From: {$fromName} <{$user}>",
        'To: ' . implode(', ', array_map(fn($e) => "<{$e}>", $recipients)),
        "Subject: {$encodedSubject}",
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    if ($replyTo !== '' && filter_var($replyTo, FILTER_VALIDATE_EMAIL)) {
        $headers[] = 'Reply-To: ' . str_replace(["\r", "\n"], '', $replyTo);
    }

    $payload = implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($htmlBody)) . "\r\n.\r\n";
    @fwrite($sock, $payload);
    [$code, $resp] = smtpReadResponse($sock);
    smtpSendCommand($sock, 'QUIT', [221, 250]);
    @fclose($sock);

    if ($code !== 250) {
        return ['sent' => false, 'method' => 'smtp', 'detail' => "Gmail SMTP không chấp nhận nội dung mail ({$code}): {$resp}"];
    }
    return ['sent' => true, 'method' => 'smtp', 'detail' => 'Đã gửi email qua Gmail SMTP tới: ' . implode(', ', $recipients)];
}

function sendOrderNotificationEmail(string $notifyFile, array $order, bool $isTest = false, ?array $overrideCfg = null): array {
    $cfg = $overrideCfg ?? readNotificationConfig($notifyFile);
    if (!$isTest && empty($cfg['enabled'])) {
        return ['sent' => false, 'skipped' => true, 'method' => 'none', 'detail' => 'Tính năng thông báo Gmail đang tắt.'];
    }

    $recipients = parseRecipientEmails((string)($cfg['notifyEmails'] ?? ''));
    if (empty($recipients)) {
        return ['sent' => false, 'skipped' => true, 'method' => 'none', 'detail' => 'Vui lòng nhập ít nhất 1 địa chỉ Gmail hợp lệ để nhận thông báo.'];
    }

    $adminUrl = trim((string)($cfg['adminUrl'] ?? '')) ?: detectDefaultAdminUrl();
    $built = buildOrderNotificationHtml($order, $adminUrl, $isTest);
    $replyTo = $isTest ? '' : trim((string)($order['email'] ?? ''));

    if (($cfg['mode'] ?? 'php_mail') === 'smtp') {
        return sendViaSmtp($cfg, $recipients, $built['subjectEncoded'], $built['html'], $replyTo);
    }

    $host = preg_replace('/[^a-zA-Z0-9.-]/', '', explode(':', (string)($_SERVER['HTTP_HOST'] ?? 'phiten.vn'))[0]);
    if ($host === '' || $host === 'localhost' || filter_var($host, FILTER_VALIDATE_IP)) {
        $host = 'phiten.vn';
    }
    $fromName = '=?UTF-8?B?' . base64_encode('Phiten Active Tee') . '?=';
    $fromAddr = 'no-reply@' . $host;

    $headers = [
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        "From: {$fromName} <{$fromAddr}>",
    ];
    if ($replyTo !== '' && filter_var($replyTo, FILTER_VALIDATE_EMAIL)) {
        $headers[] = 'Reply-To: ' . str_replace(["\r", "\n"], '', $replyTo);
    }

    $toHeader = implode(', ', $recipients);
    $ok = @mail($toHeader, $built['subjectEncoded'], $built['html'], implode("\r\n", $headers));
    if ($ok) {
        return ['sent' => true, 'method' => 'php_mail', 'detail' => 'Đã gửi email qua PHP mail() tới: ' . $toHeader];
    }
    return [
        'sent' => false,
        'method' => 'php_mail',
        'detail' => 'Hàm PHP mail() trên máy chủ chưa gửi được. Nếu bạn đang chạy trên Hostinger bị giới hạn sendmail hoặc localhost, hãy chuyển sang chế độ "SMTP Gmail (App Password)".',
    ];
}

if ($action === 'get_notification_settings') {
    requireAdminAuth();
    $cfg = readNotificationConfig($notifyFile);
    echo json_encode([
        'success' => true,
        'settings' => [
            'enabled' => (bool)$cfg['enabled'],
            'notifyEmails' => $cfg['notifyEmails'],
            'adminUrl' => $cfg['adminUrl'],
            'mode' => $cfg['mode'],
            'smtpHost' => $cfg['smtpHost'],
            'smtpPort' => (int)$cfg['smtpPort'],
            'smtpUser' => $cfg['smtpUser'],
            'hasSmtpPass' => $cfg['smtpPass'] !== '',
            'updatedAt' => $cfg['updatedAt'],
        ],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'save_notification_settings' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    if (!is_array($body)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Dữ liệu cấu hình không hợp lệ.']);
        exit;
    }

    $prev = readNotificationConfig($notifyFile);
    $enabled = !empty($body['enabled']);
    $rawEmails = trim((string)($body['notifyEmails'] ?? ''));
    $badEmails = findInvalidEmails($rawEmails);
    if (!empty($badEmails)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Địa chỉ email không hợp lệ: ' . implode(', ', $badEmails),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $validEmails = parseRecipientEmails($rawEmails);
    if ($enabled && empty($validEmails)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Vui lòng nhập ít nhất 1 địa chỉ Gmail hợp lệ khi bật thông báo.',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $adminUrl = trim((string)($body['adminUrl'] ?? ''));
    if ($adminUrl === '') {
        $adminUrl = detectDefaultAdminUrl();
    } elseif (!preg_match('#^https?://#i', $adminUrl) || !filter_var($adminUrl, FILTER_VALIDATE_URL)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Link trang Admin phải bắt đầu bằng https:// hoặc http:// và đúng định dạng URL.',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $mode = (($body['mode'] ?? 'php_mail') === 'smtp') ? 'smtp' : 'php_mail';
    $smtpHost = trim((string)($body['smtpHost'] ?? 'smtp.gmail.com')) ?: 'smtp.gmail.com';
    $smtpPort = (int)($body['smtpPort'] ?? 465);
    if (!in_array($smtpPort, [465, 587, 2525], true)) {
        $smtpPort = 465;
    }
    $smtpUser = trim((string)($body['smtpUser'] ?? ''));
    $clearPass = !empty($body['clearSmtpPass']);
    $incomingPass = str_replace(' ', '', trim((string)($body['smtpPass'] ?? '')));
    $smtpPass = $clearPass ? '' : ($incomingPass !== '' ? $incomingPass : $prev['smtpPass']);

    if ($enabled && $mode === 'smtp') {
        if (!filter_var($smtpUser, FILTER_VALIDATE_EMAIL)) {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'message' => 'Vui lòng nhập địa chỉ Gmail gửi SMTP hợp lệ.',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }
        if ($smtpPass === '') {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'message' => 'Vui lòng nhập Mật khẩu ứng dụng Gmail (App Password 16 ký tự) cho chế độ SMTP.',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }

    $toSave = [
        'enabled' => $enabled,
        'notifyEmails' => implode(', ', $validEmails),
        'adminUrl' => $adminUrl,
        'mode' => $mode,
        'smtpHost' => $smtpHost,
        'smtpPort' => $smtpPort,
        'smtpUser' => $smtpUser,
        'smtpPass' => $smtpPass,
        'updatedAt' => gmdate('c'),
    ];
    writeJsonFile($notifyFile, $toSave);

    echo json_encode([
        'success' => true,
        'settings' => [
            'enabled' => $toSave['enabled'],
            'notifyEmails' => $toSave['notifyEmails'],
            'adminUrl' => $toSave['adminUrl'],
            'mode' => $toSave['mode'],
            'smtpHost' => $toSave['smtpHost'],
            'smtpPort' => $toSave['smtpPort'],
            'smtpUser' => $toSave['smtpUser'],
            'hasSmtpPass' => $toSave['smtpPass'] !== '',
            'updatedAt' => $toSave['updatedAt'],
        ],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'test_notification_email' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $cfg = readNotificationConfig($notifyFile);
    $recipients = parseRecipientEmails($cfg['notifyEmails']);
    if (empty($recipients)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Vui lòng nhập và Lưu địa chỉ Gmail nhận thông báo trước khi gửi email kiểm tra.',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $sampleOrder = [
        'id' => 'PT-TEST-' . date('His'),
        'createdAt' => gmdate('c'),
        'name' => 'Nguyễn Văn Test',
        'phone' => '0353300088',
        'email' => $recipients[0],
        'address' => '123 Nguyễn Văn Trỗi, Quận Phú Nhuận, TP.HCM',
        'colorName' => 'Deep Navy: 1, Aqua Splash: 1',
        'size' => 'L',
        'qty' => 2,
        'totalNumeric' => 998000,
        'totalText' => '998.000đ',
        'note' => 'Email kiểm tra kết nối thông báo đơn hàng từ trang Quản trị Phiten.',
    ];
    $res = sendOrderNotificationEmail($notifyFile, $sampleOrder, true, $cfg);
    if (!empty($res['sent'])) {
        echo json_encode(['success' => true, 'message' => $res['detail']], JSON_UNESCAPED_UNICODE);
    } else {
        http_response_code(500);
        echo json_encode(['success' => false, 'message' => $res['detail'] ?? 'Không gửi được email kiểm tra.'], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

if ($action === 'preview_notification_html' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $cfg = readNotificationConfig($notifyFile);
    $sampleOrder = [
        'id' => 'PT-PREVIEW',
        'createdAt' => gmdate('c'),
        'name' => 'Khách Hàng Mẫu',
        'phone' => '0909123456',
        'email' => 'khach@example.com',
        'address' => 'TP. Hồ Chí Minh',
        'colorName' => 'Deep Navy',
        'size' => 'M',
        'qty' => 1,
        'totalText' => '499.000đ',
        'note' => '',
    ];
    $built = buildOrderNotificationHtml($sampleOrder, $cfg['adminUrl'], false);
    echo json_encode([
        'success' => true,
        'subject' => $built['subjectText'],
        'adminUrl' => $cfg['adminUrl'],
        'html' => $built['html'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

function normalizeHeadScriptsSnippet(string $raw): string {
    $clean = str_replace("\0", '', $raw);
    $clean = (string)preg_replace('/<\?(?:php|=)?[\s\S]*?(?:\?>|$)/i', '', $clean);
    $clean = trim($clean);
    return $clean;
}

function isValidHeadScriptsSnippet(string $snippet): bool {
    if ($snippet === '') {
        return true;
    }
    if (preg_match('/<\/?(?:html|head|body)\b/i', $snippet)) {
        return false;
    }
    $pattern = '/^\s*(?:<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<noscript\b[^>]*>[\s\S]*?<\/noscript>|<meta\b[^>]*\/?>|<link\b[^>]*\/?>|\s)+\s*$/i';
    return (bool)preg_match($pattern, $snippet);
}

function readCurrentIndexHeadScripts(string $indexHtmlPath): string {
    if (!is_file($indexHtmlPath) || !is_readable($indexHtmlPath)) {
        return '';
    }
    $html = @file_get_contents($indexHtmlPath);
    if (!is_string($html) || $html === '') {
        return '';
    }
    if (preg_match('/<!--\s*PHITEN_HEAD_SCRIPTS_START\s*-->\s*([\s\S]*?)\s*<!--\s*PHITEN_HEAD_SCRIPTS_END\s*-->/i', $html, $m)) {
        $inner = str_replace(["\r\n", "\r"], "\n", $m[1]);
        $lines = array_map(static fn($ln) => preg_replace('/^  /', '', $ln), explode("\n", $inner));
        return trim(implode("\n", $lines));
    }
    return '';
}

function syncHeadScriptsToIndexHtml(string $indexHtmlPath, string $snippet): array {
    if (!is_file($indexHtmlPath) || !is_readable($indexHtmlPath)) {
        return ['updated' => false, 'message' => 'Không tìm thấy tệp index.html trên máy chủ để cập nhật thẻ <head>.'];
    }
    if (!is_writable($indexHtmlPath)) {
        return ['updated' => false, 'message' => 'Máy chủ không cho phép ghi tệp index.html. Vui lòng cập nhật script trực tiếp trong index.html.'];
    }
    $html = @file_get_contents($indexHtmlPath);
    if (!is_string($html) || $html === '') {
        return ['updated' => false, 'message' => 'Không đọc được nội dung tệp index.html.'];
    }

    $newline = (strpos($html, "\r\n") !== false) ? "\r\n" : "\n";
    $blockLines = ['  <!-- PHITEN_HEAD_SCRIPTS_START -->'];
    if ($snippet !== '') {
        $norm = str_replace(["\r\n", "\r"], "\n", $snippet);
        foreach (explode("\n", $norm) as $ln) {
            $blockLines[] = ($ln === '') ? '' : ('  ' . $ln);
        }
    }
    $blockLines[] = '  <!-- PHITEN_HEAD_SCRIPTS_END -->';
    $replacementBlock = implode($newline, $blockLines);

    $markerRe = '/[ \t]*<!--\s*PHITEN_HEAD_SCRIPTS_START\s*-->[\s\S]*?<!--\s*PHITEN_HEAD_SCRIPTS_END\s*-->/i';
    if (preg_match($markerRe, $html)) {
        $updatedHtml = (string)preg_replace($markerRe, $replacementBlock, $html, 1);
    } elseif (stripos($html, '</head>') !== false) {
        $updatedHtml = (string)preg_replace('/(<\/head>)/i', $replacementBlock . $newline . '$1', $html, 1);
    } else {
        return ['updated' => false, 'message' => 'Không tìm thấy thẻ </head> trong index.html.'];
    }

    $ok = @file_put_contents($indexHtmlPath, $updatedHtml, LOCK_EX) !== false;
    return [
        'updated' => $ok,
        'message' => $ok ? 'Đã gắn script trực tiếp vào <head> của index.html.' : 'Ghi tệp index.html thất bại.',
    ];
}

if ($action === 'get_head_scripts') {
    requireAdminAuth();
    $saved = readJsonFile($seoFile, []);
    $liveScripts = readCurrentIndexHeadScripts(__DIR__ . DIRECTORY_SEPARATOR . 'index.html');
    $scripts = $liveScripts !== '' ? $liveScripts : (string)($saved['headScripts'] ?? '');
    echo json_encode([
        'success' => true,
        'settings' => [
            'headScripts' => $scripts,
            'updatedAt' => (string)($saved['updatedAt'] ?? ''),
        ],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'save_head_scripts' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireAdminAuth(true);
    $body = json_decode(file_get_contents('php://input') ?: '{}', true);
    if (!is_array($body)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Dữ liệu cấu hình không hợp lệ.']);
        exit;
    }

    $snippet = normalizeHeadScriptsSnippet((string)($body['headScripts'] ?? ''));
    if (!isValidHeadScriptsSnippet($snippet)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Đoạn mã không hợp lệ: vui lòng dán đầy đủ cặp thẻ <script>...</script> (hoặc <meta ... /> / <link ... />) và đóng mở thẻ đúng chuẩn.',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $prev = readJsonFile($seoFile, []);
    $seoData = array_merge(is_array($prev) ? $prev : [], [
        'headScripts' => $snippet,
        'updatedAt' => gmdate('c'),
    ]);
    writeJsonFile($seoFile, $seoData);

    $syncRes = syncHeadScriptsToIndexHtml(__DIR__ . DIRECTORY_SEPARATOR . 'index.html', $snippet);
    if (empty($syncRes['updated'])) {
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'message' => $syncRes['message'],
            'settings' => $seoData,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    echo json_encode([
        'success' => true,
        'message' => $snippet !== ''
            ? 'Đã lưu và gắn đoạn script vào <head> của Landing Page ✓'
            : 'Đã xóa các đoạn script theo dõi trong <head> của index.html ✓',
        'settings' => $seoData,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode(['success' => false, 'message' => 'Yêu cầu không hợp lệ.']);
