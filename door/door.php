<?php
/**
 * Open a Gate: the door of a private world, for PHP
 *
 * It hands out the finished files of one folder, but only to visitors who came through a gate
 * with a good code. Everybody else sees a closed door.
 *
 * In a folder that is NOT below your web folder:
 *
 *   openagate/key.txt     the key of this world
 *   openagate/proof.txt   the proof from registering, as long as the network asks for it
 *   openagate/world/      your finished pages
 *
 * One file of them is for everybody: world/.well-known/openagate.jpg, the picture that one sees
 * behind your gate, and openagate-light.jpg beside it, if there is one for light mode too.
 * PICTURE.md says how to make them. Without these files there is none.
 *
 * Send every request to this file. With Apache, .htaccess beside it:
 *
 *   RewriteEngine On
 *   RewriteCond %{REQUEST_URI} !^/door\.php$
 *   RewriteRule ^ door.php [L]
 *
 * @requires    PHP 8.1+ with cURL
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.5.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
declare(strict_types=1);

const VERSION = '1.5.0';
$folder = getenv('OPENAGATE_FOLDER') ?: dirname($_SERVER['DOCUMENT_ROOT']) . '/openagate';
$network = getenv('OPENAGATE_NETWORK') ?: 'https://openagate.com';
$key = trim((string) @file_get_contents("$folder/key.txt"));
$hours = 12; // the longest a visit may last

$at = (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$path = rawurldecode($at);
// Only on your own computer a visit may begin without https.
$secure = ($_SERVER['HTTPS'] ?? '') !== ''
    || !preg_match('/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/D', $_SERVER['HTTP_HOST'] ?? '');

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('Cache-Control: private, no-store');

// The network itself reads the proof, and it has no pass.
if ($path === '/.well-known/openagate.txt') {
    header('Content-Type: text/plain; charset=utf-8');
    exit((string) @file_get_contents("$folder/proof.txt"));
}

// A visit is a time until which it lasts, signed with your key. A code that is switched off ends
// no visit, a new key ends all.
$sign = fn (string $until): string => hash_hmac('sha256', "visit $until", $key);
$visit = $_COOKIE['visit'] ?? null;
[$until, $signature] = explode('.', is_string($visit) ? $visit : '', 2) + ['', ''];
$inside = $key !== '' && ctype_digit($until) && (int) $until > time() && hash_equals($sign($until), $signature);

// The pictures that everybody may see go the same way as the files further down.
$inside = $inside || preg_match('~^/\.well-known/openagate(-light)?\.jpg$~D', $path) === 1;

// Somebody arrives with a pass. A pass always looks like this, so nothing else is worth a call,
// and a HEAD is nobody who arrives.
if (is_string($_GET['gate'] ?? null)) {
    if (!$inside && $key !== '' && $_SERVER['REQUEST_METHOD'] === 'GET' && preg_match('/^[A-Za-z0-9_-]{43}$/D', $_GET['gate'])) {
        $ch = curl_init("$network/api/passes/{$_GET['gate']}");
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_USERAGENT => 'OpenAGate/' . VERSION . ' (door)',
            CURLOPT_HTTPHEADER => ["Authorization: Bearer $key"],
        ]);
        $answer = json_decode((string) curl_exec($ch), true);
        // It also says "from", the gate the visitor came from, and "code", the id of the code.
        if (curl_getinfo($ch, CURLINFO_RESPONSE_CODE) === 200 && ($answer['good'] ?? false) === true) {
            $until = (string) (time() + $hours * 3600);
            setcookie('visit', $until . '.' . $sign($until), [
                'expires' => (int) $until,
                'path' => '/',
                'secure' => $secure,
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
    }
    // In any case the pass goes out of the address.
    $rest = http_build_query(array_diff_key($_GET, ['gate' => 1]));
    // One slash at the front, so that no address leads to another host.
    header('Location: /' . ltrim($at, '/\\') . ($rest === '' ? '' : "?$rest"), true, 303);
    exit;
}

if (!$inside) {
    http_response_code(403);
    header('Content-Type: text/html; charset=utf-8');
    exit('<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Closed</title>
<h1>This door is closed</h1>
<p>It opens for visitors with a code, through <a href="' . htmlspecialchars($network) . '">a gate</a>.</p>
</html>');
}

// Inside: the file, and nothing that lies outside of the folder.
$types = [
    'html' => 'text/html; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8',
    'json' => 'application/json',
    'svg' => 'image/svg+xml',
    'png' => 'image/png',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'webp' => 'image/webp',
    'gif' => 'image/gif',
    'ico' => 'image/x-icon',
    'woff2' => 'font/woff2',
    'txt' => 'text/plain; charset=utf-8',
    'mp4' => 'video/mp4',
    'webm' => 'video/webm',
];
$world = realpath("$folder/world");
$file = str_contains($path, "\0") ? false : realpath("$folder/world" . $path . (str_ends_with($path, '/') ? 'index.html' : ''));
$type = $types[strtolower(pathinfo((string) $file, PATHINFO_EXTENSION))] ?? null;
if (!$world || !$file || !$type || !is_file($file) || !str_starts_with($file, $world . DIRECTORY_SEPARATOR)) {
    http_response_code(404);
    exit('There is no such page.');
}
header("Content-Type: $type");
if (!preg_match('/html|json|plain/', $type)) {
    header('Cache-Control: private, max-age=600');
}
// A phone asks for a video in parts.
$size = filesize($file);
[$start, $end] = [0, $size - 1];
if (preg_match('/^bytes=(\d+)-(\d*)$/D', $_SERVER['HTTP_RANGE'] ?? '', $m)) {
    $last = $m[2] === '' ? $end : min((int) $m[2], $end);
    if ((int) $m[1] <= $last) {
        [$start, $end] = [(int) $m[1], $last];
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
}
header('Accept-Ranges: bytes');
header('Content-Length: ' . ($end - $start + 1));
stream_copy_to_stream(fopen($file, 'rb'), fopen('php://output', 'wb'), $end - $start + 1, $start);
