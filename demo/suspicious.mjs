/**
 * Open a Gate: what must not be in a demo, by what it looks like
 *
 * walk.mjs looks for these in every finished file. Your system has keys of its own kind? Add them to SECRETS.
 * Names cannot be known by their looks. They come from the plan, under "words".
 *
 * @requires    Node 20.11+. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.2.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
export const SECRETS = [
  /\b(?:sk|pk|rk)[-_][\w-]{20,}/g,
  /\bgh[pousr]_\w{30,}|\bgithub_pat_\w{30,}/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /\bBearer\s+[\w.~+/-]{20,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/g,
];
export const IN_WORDS = /\b(?:password|passwd|secret|api[_-]?key|token)\s*[=:]\s*["']?[^\s"'<&]{8,}/gi;
export const NUMBERS = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g;
export const FOR_EXAMPLES = /^(?:192\.0\.2|198\.51\.100|203\.0\.113)\./;
export const MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;
export const FOLDERS = /(?:\/home\/|\/Users\/|[A-Z]:\\+Users\\+)[\w.-]+/g;
export const HOSTS = /\b(?:https?|wss?):\/\/([^\s"'<>)\\/:?#`$;,]+)/g;
