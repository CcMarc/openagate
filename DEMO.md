# A demo of a whole system

[WORLD.md](WORLD.md) says what a copy is and what must not be in it. For a small system that is enough: you choose five pages and save them. This page is for a large one, where a visitor should be able to go everywhere: every page, every menu, the search, on two different days. And it makes itself anew with each version.

This page is written for the AI that builds the demo. Everything it speaks of lies in [`demo/`](demo), with a tiny system to try it on.

## The idea

Nobody opens the pages and describes them, and nobody draws them again. **Your system draws them itself**, in a place where there is nothing real, out of a day that is invented. A small program walks through it the way a browser does. It asks for the first page, follows every link, and writes each page down as a finished file. Then it puts one script in front of each page, and that one makes the finished files behave like a system.

So nothing has to be marked when a page changes. All of it is drawn anew each time. A page that is new is in the demo as soon as another one links to it, and a page that did not change comes out as the same file.

## Try it first

```sh
node demo/test.mjs                                             # a line for each check, all of them "ok"
node demo/walk.mjs demo/example/plan.json ./harbor --show      # then open http://localhost:8090
```

Node 20.11 or later is enough, there are no packages. Press the small tab at the side, there you turn the day. Search for "rope". Then read [`demo/example/harbor.mjs`](demo/example/harbor.mjs), [`day.json`](demo/example/day.json) and [`plan.json`](demo/example/plan.json). They are short, and every step below is in them.

## Step by step

**1. Find a place where nothing real is.** A fresh folder, an empty database, no keys, no mail, no network. Often it is there already: the place where your tests run. *It is right when* your program starts there, every page opens and is empty, and nothing breaks with the network switched off.

**2. Invent a day, as data.** One file, kept with the code, because you need it again for the next version. Fill it in through the same doors the real things come in by, so the system does with it what it always does. Put at least as much into it as a real day has. With three things on it, a large system looks like a small one. Names should belong to nobody: search for each company name before you use it, the good ones are all taken. *It is right when* somebody who has never seen your system says within a minute what it does.

**3. Hold the clock.** The day has one moment, for example 3:40 in the afternoon, and the system has to believe that it is now. Look for every place that asks the machine for the time. Costs or numbers that grow through a month? Then choose one of its last days. *It is right when* two walks an hour apart write the same files.

**4. Write the plan.** What the walk has to know stands in one JSON file, see [below](#the-plan). *It is right when* the walk starts.

**5. Walk.** `node demo/walk.mjs plan.json ./my-demo`. If anything is wrong, nothing is written, and the demo from before stays where it is. Read the list and mend it in the system, in the day or in the plan, see [below](#what-the-walk-says). *It is right when* it says "Nothing found that must not be in there."

**6. See that nothing is missing.** With `--list` the walk names every address that is in the demo. Put that beside the list of all routes your program has. Each one is either in the demo or under `leave` with a reason. Make this a test of your system. Then a page nobody can reach is found on the day somebody builds it. *It is right when* nothing is left over.

**7. Make a quiet day too.** A screen on which everything happens at once explains nothing. So let the demo begin at rest and let the visitor wake it up. You do not need a second story for that. Bring the first one to its end: what runs is over, what waits has its answer, what is unread is read. *It is right when* the first page says that nothing waits, and one press shows it at work.

**8. Go through the presses.** There are three kinds:

| A press | In the demo |
|---|---|
| changes only what one sees: a tab, a menu, a filter | works by itself, its script is there |
| asks the system, but only to draw something else: a gauge, a switch of the view | is played in each position it can have, under `plays` in the plan |
| would really do something: send, save, delete, start | says so in one line. Nothing is sent. |

Then let a browser press every button of every page once, and look for words like "failed", "try again" and "not saved". From experience: in one large system that was 1,600 presses, and thirteen buttons said that something had failed where it was only a demo. *It is right when* no page says that anything went wrong.

**9. Logos of others.** The demo is made where nobody's pictures are, so letters or a plain shape stand in their place. Logos belong to the companies. Use only what a company gives out for this purpose, leave it as it is, and show it only to say with whom your system works, never as if they stood behind the demo. In doubt the letters stay. If the owner of the system has pictures of their own in there, lay them over with one small style sheet beside the demo, so the demo itself stays free of them.

**10. Give the check its words.** It finds on its own what looks like a secret, a mail address, a computer's address, a folder or another host. Your keys have a form of their own? Add it to [`demo/suspicious.mjs`](demo/suspicious.mjs). What it cannot know are the names: of the owner, the people, the customers, the companies, the accounts, the servers, the repositories. Let your system write that list out of its own settings and database, into a file that lies outside of the repository, and name it under `words`. *It is right when* you plant one of the names on purpose and nothing gets published.

**11. Look at it as a stranger.** Open it in a private window, on a computer and on a phone, and go through it slowly. Then the owner does the same. A person sees what no script knows.

**12. Put it on the web.** On a host of its own, never below the address of the real system. Anybody may come: any host that serves files will do. Only some people: put [`door/`](door) in front of the folder. Make the picture that is seen behind your gate from it, [PICTURE.md](PICTURE.md) says how. What lies in `.well-known` of the finished folder, the proof and this picture, stays there when the next walk renews the demo. Then register it, see [JOIN.md](JOIN.md). The way out is there already: with `gate` in the plan the tab has a gate of its own, so whoever came in through one goes on through one.

**13. Let it make itself.** Where your tests run, every version makes its demo, and only when the check finds nothing it goes to the host. A new day is not needed for that. Visitors see the new one at once, because the network has no copy of it. For the picture behind your gate choose **Come by themselves** on [My world](https://openagate.com/my-world), then a new one is taken over too. *It is right when* you have shipped twice and did not think of the demo.

## The plan

[`demo/example/plan.json`](demo/example/plan.json) has all of it but `headers`, `rules`, `says` and `out`.

| Field | |
|---|---|
| `name` | What stands in the card behind the tab |
| `at` | The moment the day shows. Without a time zone each visitor sees that time, wherever they are. |
| `days` | The days, in their order. The first one is where the demo begins. Each has a `name` and, as `from`, where the system answers. With `run` the walk starts it for that day and ends it again. |
| `start` | Where the walk begins. Pages that no link leads to belong here. |
| `asks` | What pages ask for once they stand, when a script puts the address together. An address that stands in a `data-` attribute is found without that. |
| `search` | For each search: the `field`, and which `rows` it looks through. It is saved as it is without any words, with every row, and the script takes away what does not fit. A search that answers with JSON while one types works too, then `rows` is the name of the list. |
| `plays` | For each press that only redraws something: its address, its `fields` with every value, the first one as it is at the beginning, and the `part` of the page the answer goes into |
| `leave` | What is not in the demo, each with its reason. Keys, billing, logs, everything without an end, like a calendar, and every link that changes something when it is only opened, like signing out. |
| `words` | The names of the real system: a list, or the name of a file with one on each line |
| `gate` | Where `gate.js` lies. Without it the tab has a plain link. |
| `headers` | What is sent with each question, for example the cookie of an invented person who is signed in |
| `says` | What a press says that would do something |
| `out` | Where the way out leads, if not to openagate.com |
| `rules` | Another Content-Security-Policy. The one that is there forbids everything but the page's own files. |

## What the walk says

| It says | What to do |
|---|---|
| `… answers 404` or `500` | A link of your system leads nowhere. That is a fault in the real one too. |
| `a word of the real system` | It is in the day, in a default of a setting, or typed into a page. Change it there. |
| `it looks like a secret`, `a mail address`, `the address of a computer`, `a folder of a real computer` | The same. Is it harmless and only looks that way, like a version with four numbers? Then say so in [`demo/suspicious.mjs`](demo/suspicious.mjs). |
| `the picture says more than it shows` | A photo knows where and with what it was taken. Save it anew without that. |
| `another host` | A font, a script or a picture comes from somebody else. Put it on your own host. |
| `cannot run under the rules of the demo` | An `onclick` or the like. Put it into a script of the page. |
| `… is not in the demo` | A style or a picture that could not be had. |
| `More than 5000 addresses` | Something has no end. Leave it out. |
| `asks with XMLHttpRequest`, `keeps a line open` | It goes on, but that page gets no answer there. See below. |

## When your system is different

- **The browser draws the pages** (React, Vue and the like). Can your framework draw them on the server? Then walk through that. If not, save the one page it has and put every address its scripts ask for under `asks`. In the demo they get the same answers as in the real system. Its router has to keep the address behind a `#`, because a folder has no file for the others. The last way is a browser that is there already, like Playwright: it opens each address and you save what it has drawn, without the scripts. Then the page is only something to look at.
- **It asks with `XMLHttpRequest`, or keeps a line open.** `copy.js` answers `fetch` and nothing else. Add the other one in the same place, out of the same lists. For a line that stays open (`WebSocket`, `EventSource`), an object that never says anything is enough: the page shows what it has.
- **A script reads the address of its page.** In the demo that is the name of a file. The address it has in the real system stands in `document.documentElement.dataset.demoAt`.
- **Phones get pages of their own.** Walk once more with the name of a phone's browser under `headers`, into a second folder.
- **Opening a page changes something,** like a mark that it was read. Then later pages look different from earlier ones. Take the change back after each question, for example with a database transaction that is rolled back.

## How large it gets

This is from one system that was made this way: about 260 pages on a computer and 300 on a phone, each on two days. That is 1,600 files and 79 MB, 17 MB when they are packed. It takes a minute and a half. Before that it was 137 MB, and nearly half of it was the same few scripts that stood in every page. Now each of them is a file of its own, as the walk does it here too.

Keep the finished files unpacked when they go into a repository. From one version to the next only a little changes in them, and only then does a version cost a few megabytes instead of all of them.
