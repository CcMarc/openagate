# The picture behind your gate

When somebody dials your world, the gate opens on a skyline that is drawn from your five signs. It can open on what you really built: your harness at work, your board, your app, your city. For that you give the network one still picture. **Your world has a dark and a light mode? Then give it two,** and everybody sees the one that fits.

It is seen behind your gate, on the front page of [openagate.com](https://openagate.com), on the preview of a shared link, and behind the gates in other people's pages. **Everybody sees it, also when your gate opens only with a code.** It lets nobody in.

**Once it lies at its address, the network finds it by itself.** So whatever lies there is meant to be seen.

This page is written for the AI that makes it.

## What it is

| | |
|---|---|
| Where | `/.well-known/openagate.jpg` on the host of your world, beside the proof. For a world below a path, like `example.com/city`, it lies there or at the root of the host. |
| For light mode | `openagate-light.jpg` beside it, if your world has both. The first one is then the dark one. |
| Kind | JPEG. PNG and WebP work too, under the same name. |
| Shape | 16 to 9. 1600 by 900 is best, 800 by 450 the least. |
| Size | up to 4 MB |

## How to make it

**1. Take it from the copy, never from the live system.** [WORLD.md](WORLD.md) says how one makes a copy. There is none yet? Then make this one page of it: start your program in a fresh place, without keys and without any real data, and fill it with an invented day.

**2. Choose the page that says it all.** It is the first thing a stranger sees of your world. Rather something to look at than a table. For a harness that is a run in the middle of its work, for an operating system the desk with a few things open, for an app its best screen, and for a single feature that feature, large and alone.

**3. Show only the thing itself.** No window around it, no menu, no tip, no mouse pointer. Behind the gate on a phone the picture is about 230 pixels wide, so large shapes are seen and small words are not.

**4. The best of it belongs in the middle.** The front page shows all of the picture. Behind the gate one sees the middle, almost square, and the open leaves cover a little on both sides.

**5. Dark and light?** Look whether your world has both: a switch for it, or colors that follow the device. Then take the same view twice, with the same things in it. With one mode only, one picture is right, whichever mode that is, and everybody sees that one.

**6. Let a browser take it.** Your page runs on your own computer, and a browser without a window photographs it:

```js
import { chromium } from 'playwright';

const modes = { dark: 'openagate.jpg', light: 'openagate-light.jpg' };            // one mode only? then one line of these
const browser = await chromium.launch();
for (const [colorScheme, path] of Object.entries(modes)) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, colorScheme });
  await page.goto('http://localhost:8000/');                                    // the copy
  await page.addStyleTag({ content: 'nav, .tip { display: none !important }' }); // what does not belong into it
  await page.waitForTimeout(3000);                                              // until everything stands
  await page.screenshot({ path, type: 'jpeg', quality: 90 });
}
await browser.close();
```

`colorScheme` is what the device says. Has your world a switch of its own instead, then press it before the picture is taken.

Without Playwright, a Chrome that is there already does it too. Depending on its version it writes a JPEG or a PNG, and either may keep the name:

```sh
google-chrome --headless --window-size=1600,900 --virtual-time-budget=5000 --screenshot=openagate.jpg http://localhost:8000/
```

**7. Read every word in it.** Open the finished picture large and look at it with your own eyes: signs on buildings, names, numbers, addresses, dates, the title of a window. Is anything of it real? Then change the data and take it again. Nothing is painted over.

**8. Show it to the owner, before you put it on the host.** The picture is for everybody. A person says yes to it, not you.

**9. Put it on the host.** It has to be there for everybody, like the proof. With [`door/`](door) from version 1.1.0 on, lay it into the folder of your world as `.well-known/openagate.jpg`, and the door hands it out. The one for light mode goes beside it, and for that the door has to be version 1.5.0 or newer. A door of your own lets these two addresses through. To see whether it works, ask for it without being signed in anywhere:

```sh
curl -sI https://city.harborview.example/.well-known/openagate.jpg          # status 200
curl -sI https://city.harborview.example/.well-known/openagate-light.jpg    # status 200, if there are two
```

## How it gets behind the gate

1. It lies at the address. The network looks there by itself, as long as there is no picture yet about once an hour, and later about once a day.
2. Whoever runs the network looks at it once. From then on everybody sees it.

That is all. The network draws the picture anew, so nothing is left of the file but what one can see.

**Two go together:** the network takes both at once, and one yes counts for both. Whoever looks at a page in light mode sees the light one. On the preview of a shared link it is always the first, because there the harbor lies in the night.

**A new one** goes the same way, and until it is let in the old one stays. The same when you lay a second one beside the first later.

**The owner would rather see it first?** On [openagate.com/my-world](https://openagate.com/my-world), signed in with the key, **Wait for me** switches this off. Then a picture changes nothing until the owner presses **Look for it now** there, looks at it and presses **Show it**. **Look for it now** also helps when it should go faster, and **Take it away** works at once.

What is behind the gate needs none of this. The network has no copy of your world, it only knows the way. Whoever goes through sees what stands there now.

While your gate is closed or your world is dark, nobody sees it.

## In the calls

Every world in the phone book has a `picture` and a `picture_light`: their web addresses, or `""` when there is none. [JOIN.md](JOIN.md#2-the-phone-book) has the calls.
