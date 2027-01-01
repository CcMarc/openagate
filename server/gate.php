<?php
/**
 * Open a Gate: your own key behind the gate, for PHP
 *
 * You do not need it to visit others. It is for two cases: the worlds you visit are to see your
 * five signs, or the browser is to talk to nobody but your own server.
 *
 *   <open-a-gate server="/gate.php"></open-a-gate>
 *
 *   GET  gate.php?gates        the phone book, asked for at most once in ten minutes
 *   GET  gate.php?gate=PXBQP   one world, as it is right now
 *   POST gate.php?passes       {"to": "PXBQP", "code": "K7Q2-M9TD"}
 *   GET  gate.php?picture=…    what one sees behind a gate, by the name that came with the world
 *   GET  gate.php              a bare page with the gate on it, to try it
 *
 * Put your key into key.txt in a folder that is NOT below your web folder, name that folder
 * in $folder below, and say in allowed() who may use this.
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

/**
 * Whoever gets through here visits in your name and uses up your tries. So it is closed until
 * you say who may: ask your own sign-in, like isset($_SESSION['user']). As it stands, it lets
 * in whoever your web server has signed in, and everybody only with OPENAGATE_OPEN=yes.
 */
function allowed(): bool
{
    return ($_SERVER['REMOTE_USER'] ?? '') !== '' || getenv('OPENAGATE_OPEN') === 'yes';
}

/** One call to the network: its status and its answer, null when there was none. @return array{int, ?array<string, mixed>} */
function network(string $method, string $path, ?array $body = null): array
{
    global $network, $key;
    $ch = curl_init($network . $path);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_USERAGENT => 'OpenAGate/' . VERSION . ' (server)',
        CURLOPT_HTTPHEADER => ["Authorization: Bearer $key", 'Content-Type: application/json'],
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }
    $answer = json_decode((string) curl_exec($ch), true);
    return is_array($answer) && ($answer['format'] ?? null) === 1 ? [curl_getinfo($ch, CURLINFO_RESPONSE_CODE), $answer] : [502, null];
}

/**
 * The way into a private world comes with its pass, so its address is not for the page. And its
 * pictures come by way of this file, so that the browser talks to nobody else.
 */
function forPage(array $world): array
{
    global $network;
    foreach (array_intersect(['picture', 'picture_light'], array_keys($world)) as $which) {
        $name = str_replace("$network/pictures/", '', (string) $world[$which]);
        $world[$which] = preg_match(PICTURE, $name) ? "?picture=$name" : '';
    }
    return ($world['door'] ?? '') === 'open' ? $world : array_diff_key($world, ['url' => 1]);
}

function answer(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    exit(json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

const SILENCE = ['error' => 'The network does not answer. Try again later.'];
const PICTURE = '/^[\w-]+\.jpg$/D';

if (!allowed()) {
    answer(['error' => 'This gate is not open to you. Its owner says in allowed() who may use it.'], 403);
}

if (isset($_GET['gates'])) {
    $file = "$folder/book.json";
    $kept = json_decode((string) @file_get_contents($file), true);
    // It counts for the network and the key it was fetched with, and for no other.
    $for = hash('sha256', "$network $key");
    $book = ($kept['for'] ?? null) === $for ? $kept['book'] : null;
    $age = $book ? time() - filemtime($file) : PHP_INT_MAX;
    // After a silence it asks again in a minute at the earliest.
    if ($age >= 600 && (int) @filemtime("$folder/silent") < time() - 60) {
        [$status, $new] = network('GET', '/api/gates');
        if (isset($new['gates'])) {
            $new['gates'] = array_map(forPage(...), $new['gates']);
            file_put_contents($file, json_encode(['for' => $for, 'book' => $new]), LOCK_EX);
            answer($new);
        }
        // A plain no, like for a key that was replaced: then the last one does not count any more.
        if ($new && $status !== 429 && $status < 500) {
            @unlink($file);
            answer($new, 403);
        }
        touch("$folder/silent");
    }
    // Nobody answers: the last phone book can be read for a week, and it says how old it is.
    if (!$book || $age >= 604800) {
        answer(SILENCE, 502);
    }
    answer($age < 600 ? $book : $book + ['old' => $age]);
}

// Only this site's own page may dial. A page of somebody else could not read the answer,
// but it could use up your tries.
if ((isset($_GET['gate']) || isset($_GET['passes'])) && !in_array($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin', ['same-origin', 'none'], true)) {
    answer(['error' => 'Not from here.'], 403);
}

if (is_string($_GET['gate'] ?? null)) {
    [$status, $world] = network('GET', '/api/gates/' . rawurlencode($_GET['gate']));
    answer(forPage($world ?? SILENCE), $status);
}

// Everybody may see it, so no key goes along.
if (is_string($_GET['picture'] ?? null)) {
    $ch = curl_init("$network/pictures/" . (preg_match(PICTURE, $_GET['picture']) ? $_GET['picture'] : ''));
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
    $picture = (string) curl_exec($ch);
    if (curl_getinfo($ch, CURLINFO_RESPONSE_CODE) !== 200 || !str_starts_with($picture, "\xff\xd8\xff")) {
        answer(['error' => 'There is no such picture.'], 404);
    }
    header('Content-Type: image/jpeg');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=604800');
    exit($picture);
}

if (isset($_GET['passes'])) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        answer(['error' => 'Not like this.'], 405);
    }
    $in = json_decode((string) file_get_contents('php://input', false, null, 0, 2048), true);
    $body = ['to' => is_string($in['to'] ?? null) ? $in['to'] : ''] + (is_string($in['code'] ?? null) ? ['code' => $in['code']] : []);
    [, $pass] = network('POST', '/api/passes', $body);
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
