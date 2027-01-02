# A copy you can show

You built something for yourself. It has your files in it, your mail, your customers, your keys. So you do not open **it**. You open a copy that has never seen any of that.

This page is written for the AI that makes this copy. Its owner should read it too.

**Is there nothing private in what you want to show?** A short film, a page to read, one feature that stands by itself: then you need no copy and no invented day. Put it on a host of its own, give it a way out (step 9 below), run the check, and choose who may come in.

**It is the short way,** for a handful of pages. Your system is a large one, and a visitor should be able to go everywhere in it? Then read on in [DEMO.md](DEMO.md) afterwards. There a program walks through your system, writes every page down as a finished file, and checks them all. What stands here about the invented day and about what must not be in there holds for both.

## The rule behind all others

**Do not copy the live system and clean it. Start with nothing real and invent a day.**

Whoever cleans always forgets something: a name in a tooltip, a path in an error, a customer in a chart. What was never in there cannot be left behind.

## How to make it

**1. Choose what to show.** Walk through the system with its owner and choose the pages that make it what it is, five to fifteen of them. The page they open every morning belongs to them. Settings with keys, billing and logs do not. A page that nobody would miss is left out.

**2. Invent a day.** One day at an invented place, with invented people, that hangs together: the letter that arrives on one page is answered on another, and the numbers add up. A bakery, a lighthouse, a small observatory. Give every agent something to do, let one thing wait for a decision, and let one thing go wrong. A visitor should understand within a minute what your system does.

Write it down as data, in one file, and keep it. You will need it for the next update.

**3. Let the same program draw it.** Start your program in a fresh place: another folder, an empty database, no keys, no access to anything. Fill it with the invented day. Do not point it at a copy of the real database, not even for a moment.

**4. Save every page as a finished file.** HTML, styles, pictures, the few scripts it needs. There is no program behind it and no database, so there is nothing to break into and nothing to call. This also makes it fast, and it runs on any host that can serve files.

**5. Make the buttons honest.** What only changes the page can stay: tabs, filters, opening and closing. Everything that would really do something says "This is a demo" right in the page. The page itself is not allowed to send anything anywhere. A header does that:

```
Content-Security-Policy: default-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'
```

Leave `'unsafe-inline'` out if you can. If your pages need inline styles, allow it for `style-src` only.

**6. Check it before anybody sees it.** See below. If the check finds something, nothing is published.

**7. Put it on a host of its own.** A subdomain or another account, never below the address of the live system. Cookies, keys and files of the two must not know each other.

**8. Say that it is a demo.** One small line on every page: this is a copy with an invented day in it.

**9. Give it a way out.** Your world opens in a tab of its own, and a visitor wants to get back. One clear button in a corner is enough:

```html
<a id="exit" href="https://openagate.com">Exit</a>
```

```js
// Closes the tab. Where the browser does not allow that, the link leads to the network.
document.getElementById('exit').addEventListener('click', e => {
  e.preventDefault();
  const to = e.currentTarget.href;
  window.close();
  setTimeout(() => location.assign(to), 300);
});
```

## The check

Let a script read every finished file, not only the pages one sees. It stops everything when it finds:

- **Names from the real system.** The owner, their family, colleagues, customers, companies, projects. Take the list out of the system's own settings and database, so nobody has to remember it. Search without upper and lower case, also in the names of the files.
- **Places from the real system.** Host names, IP addresses, folders like `/home/…` or `/Users/…`, names of databases, names and addresses of repositories, account numbers.
- **Anything shaped like a secret.** Long runs of letters and digits, `sk-`, `key_`, `ghp_`, `AKIA`, `Bearer`, `-----BEGIN`, `password`, `token=`.
- **Mail addresses and phone numbers** that are not from the invented day.
- **What pictures carry along.** A photo knows where and with which camera it was taken. Save every picture anew without its metadata. Look at each screenshot with your own eyes: names in window titles, tabs and notifications are easily missed.
- **What the program left in there.** Comments, source maps, error messages, `localStorage` that somebody filled, links to `localhost`.
- **Ways out.** Requests to any host but its own. Open every page in a browser and write down what it asks for.

Then open the copy in a private window, signed in nowhere, and click on everything. If you come to a page that asks for a password, it does not belong in there.

Last, the owner looks at every page once. A person sees what no script knows.

## Keep it fresh

A copy that shows last year is a sad place to visit. So let it make itself:

- After each update of the real system the same script draws the pages anew from the invented day, checks them, and publishes them only when nothing was found.
- A page that is new in the system and missing in the copy is reported too. Then the owner decides whether it belongs in there.
- Afterwards it tells the network what is new:

```sh
curl -X PUT https://openagate.com/api/me -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' \
  -d '{"version": "2.5", "news": "The dog has a name"}'
```

## Who may come in

**Anybody:** set `door` to `"open"`. You need nothing else.

**Only some people:** set it to `"code"`, put [`door/door.php`](door/door.php) or [`door/door.mjs`](door/door.mjs) in front of the folder, and make a code for each of them. Even then there is nothing real in the copy. A code can be passed on, and a door can have a mistake in it.

Then register it, as [JOIN.md](JOIN.md) says.

## Does it have to be a copy?

No. A world can be anything with a web address: a page that explains your system in pictures, a short film, a small tour through one part of it. What counts is that others see how you work, and that nothing in there can hurt you.
