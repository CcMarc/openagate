<?php
/**
 * Open a Gate: the door of a private world, for PHP
 *
 * It hands out the finished files of one folder, but only to
 * visitors who came through a gate with a good code. Everybody else sees a closed door.
 *
 * In a folder that is NOT below your web folder:
 *
 *   openagate/key.txt     the key of this world
 *   openagate/proof.txt   the proof from registering, as long as the network asks for it
 *   openagate/world/      your finished pages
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
 * @version     1.0.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
declare(strict_types=1);

$folder = getenv('OPENAGATE_FOLDER') ?: dirname($_SERVER['DOCUMENT_ROOT']) . '/openagate';
$network = getenv('OPENAGATE_NETWORK') ?: 'https://openagate.com';
$key = trim((string) @file_get_contents("$folder/key.txt"));
$hours = 12; // the longest a visit may last

$path = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));

// The network itself reads the proof, and it has no pass.
if ($path === '/.well-known/openagate.txt') {
    header('Content-Type: text/plain; charset=utf-8');
    exit((string) @file_get_contents("$folder/proof.txt"));
}

/** A visit is a time until which it lasts, signed with your key. With a new key all visits end. */
$sign = fn (string $until): string => hash_hmac('sha256', "visit $until", $key);
[$until, $signature] = explode('.', (string) ($_COOKIE['visit'] ?? ''), 2) + ['', ''];
$inside = $key !== '' && ctype_digit($until) && (int) $until > time() && hash_equals($sign($until), $signature);

// Somebody arrives with a pass. A pass always looks like this, so nothing else is worth a call.
if (is_string($_GET['gate'] ?? null)) {
    if (!$inside && $key !== '' && preg_match('/^[A-Za-z0-9_-]{43}$/D', $_GET['gate'])) {
        $ch = curl_init("$network/api/passes/{$_GET['gate']}");
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_HTTPHEADER => ["Authorization: Bearer $key"]]);
        $answer = json_decode((string) curl_exec($ch), true);
        if (($answer['good'] ?? false) === true) {
            $until = (string) (time() + $hours * 3600);
            setcookie('visit', $until . '.' . $sign($until), ['expires' => (int) $until, 'path' => '/', 'secure' => ($_SERVER['HTTPS'] ?? '') !== '', 'httponly' => true, 'samesite' => 'Lax']);
            // $answer['from'] is the gate the visitor came from, $answer['code'] the id of the code.
        }
    }
    // In any case the pass goes out of the address.
    $rest = array_diff_key($_GET, ['gate' => 1]);
    header('Location: ' . preg_replace('#^[/\\\\]+#', '/', strtok($_SERVER['REQUEST_URI'], '?')) . ($rest ? '?' . http_build_query($rest) : ''), true, 303);
    exit;
}

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');

if (!$inside) {
    http_response_code(403);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    exit('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Closed</title><h1>This door is closed</h1><p>It opens for visitors with a code, through <a href="' . htmlspecialchars($network) . '">a gate</a>.</p></html>');
}

// Inside: the file, and nothing that lies outside of the folder.
$types = ['html' => 'text/html; charset=utf-8', 'css' => 'text/css; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'json' => 'application/json', 'svg' => 'image/svg+xml', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'webp' => 'image/webp', 'gif' => 'image/gif', 'ico' => 'image/x-icon', 'woff2' => 'font/woff2', 'txt' => 'text/plain; charset=utf-8', 'mp4' => 'video/mp4', 'webm' => 'video/webm'];
$world = realpath("$folder/world");
$file = str_contains($path, "\0") ? false : realpath("$folder/world" . $path . (str_ends_with($path, '/') ? 'index.html' : ''));
$type = $types[strtolower(pathinfo((string) $file, PATHINFO_EXTENSION))] ?? null;
if (!$world || !$file || !$type || !is_file($file) || !str_starts_with($file, $world . DIRECTORY_SEPARATOR)) {
    http_response_code(404);
    exit('There is no such page.');
}
header("Content-Type: $type");
header('Content-Length: ' . filesize($file));
header('Cache-Control: private, max-age=600');
readfile($file);
