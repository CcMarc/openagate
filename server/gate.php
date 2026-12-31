<?php
/**
 * Open a Gate: your own key behind the gate, for PHP
 *
 * Not needed to visit others, only when the worlds you visit
 * shall see your five signs, or when the browser shall talk to nobody but your own server.
 *
 *   <open-a-gate server="/gate.php"></open-a-gate>
 *
 *   GET  gate.php?gates    the phone book, asked for at most once in ten minutes
 *   POST gate.php?passes   {"to": "PXBQP", "code": "K7Q2-M9TD"}
 *   GET  gate.php          a bare page with the gate on it, to try it
 *
 * Put your key into key.txt in a folder that is NOT below your web folder, and name that
 * folder in $folder below.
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

/** One call to the network. @return array<string, mixed>|null null when it did not answer */
function network(string $method, string $path, ?array $body = null): ?array
{
    global $network, $key;
    $ch = curl_init($network . $path);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => ["Authorization: Bearer $key", 'Content-Type: application/json'],
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }
    $answer = json_decode((string) curl_exec($ch), true);
    return is_array($answer) && ($answer['format'] ?? null) === 1 ? $answer : null;
}

function answer(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    exit(json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

const SILENCE = ['error' => 'The network does not answer. Try again later.'];

if (isset($_GET['gates'])) {
    $file = "$folder/book.json";
    $book = json_decode((string) @file_get_contents($file), true);
    if (!$book || filemtime($file) < time() - 600) {
        $new = network('GET', '/api/gates');
        if (isset($new['gates'])) {
            // The way into a private world comes with its pass. Its address is not for the page.
            foreach ($new['gates'] as &$w) {
                if ($w['door'] !== 'open') {
                    unset($w['url']);
                }
            }
            unset($w);
            $book = $new;
            file_put_contents($file, json_encode($book), LOCK_EX);
        } elseif (isset($new['error'])) {
            answer($new, 502);
        }
        // No answer: the last phone book is better than none.
    }
    answer($book ?: SILENCE, $book ? 200 : 502);
}

if (isset($_GET['passes'])) {
    // Only this site's own page may dial. A page of somebody else could not read the answer,
    // but it could use up your tries.
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !in_array($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin', ['same-origin', 'none'], true)) {
        answer(['error' => 'Not from here.'], 403);
    }
    $in = json_decode((string) file_get_contents('php://input', false, null, 0, 2048), true);
    $body = ['to' => is_string($in['to'] ?? null) ? $in['to'] : ''] + (is_string($in['code'] ?? null) ? ['code' => $in['code']] : []);
    $pass = network('POST', '/api/passes', $body);
    answer(array_intersect_key($pass ?? SILENCE, array_flip(['go', 'until', 'error'])), isset($pass['go']) ? 200 : 403);
}
?>
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>A gate</title>
<link rel="stylesheet" href="../gate/page.css">
<script type="module" src="../gate/gate.js"></script>
<open-a-gate server="gate.php" network="<?= htmlspecialchars($network) ?>"></open-a-gate>
</html>
