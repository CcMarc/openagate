# A newer version of your gate

When a newer version is out, a small lamp goes on at the gate the next time somebody opens it. **Nothing in your system ever changes by itself.** No file from here loads another one, and the network can only say that there is something newer. To bring it in, give your AI this sentence:

```
Read https://github.com/CcMarc/openagate/blob/main/UPDATE.md and update my gate.
```

This page is written for that AI.

## Does it have to be?

No. An old gate goes on working: the calls only get something added, and what is there keeps its meaning. [CHANGELOG.md](CHANGELOG.md) says what a newer version brings. Where it closes a hole, the first line of that version says so. Then do it soon.

## How to do it

**1. Find what came from here.** Search the system for `CcMarc/openagate`. Each file of this repository has that in its first lines, together with the version in which it was last changed (`@version`). Usually it is `gate.js`, maybe also `city.js`, `city-3d.js`, `gate.php`, `gate.mjs`, `door.php` or `door.mjs`. In a gate that somebody drew for this system, only the file that `Network`, `sign()` and `skyline()` come from is ours.

**2. Find what the owner changed in them.** Compare each file with the one it once was:

```sh
git clone https://github.com/CcMarc/openagate && cd openagate
git show v1.0.0:gate/gate.js | diff - /path/to/their/gate.js      # the version that stands in their file
```

No difference? Then it is simply replaced. Every difference belongs to the owner: who is let in by `allowed()`, a folder, a text, a color. It moves over into the new file.

**3. Read what is new,** from their version up to the newest. Is there something that the owner has to know or to decide? Ask before you begin.

**4. Replace the files** with the newest ones and put the owner's changes back in. Keep the old ones until everything was tried. The files lie on the owner's own host, as before, and are never loaded from another one.

**5. Try it.** Open the gate and dial `0000H` with the code `TEST-GATE`. With a server part: does the phone book open? With a door: does a stranger still get status 403, and does a code still let somebody in? The lamp is off.

**6. Tell the owner** in two sentences what is new and what you kept.

## You built your own gate or door?

Then nothing of ours is in it, nothing can be replaced, and no lamp goes on. So let it say which version it matches, each time it asks the network: `User-Agent: OpenAGate/1.5.0 (door, self-made)`, and the part of your server behind a gate of your own `(server, self-made)`. As soon as something newer is out, [My world](https://openagate.com/my-world) says so.

To catch up, read [CHANGELOG.md](CHANGELOG.md) from that version up to the newest and the table below, take over what makes sense in your system, and raise the number. Your server can also notice it by itself: the phone book says the newest version as `package`, see [JOIN.md](JOIN.md#2-the-phone-book).

## What to look at

| To version | |
|---|---|
| 1.7.0 | Nothing at the gate. Only the starter city is new: copy `city.js` and `city-3d.js` again. Did the owner change the buildings in `BUILDINGS`? They move over as they are. Each one has a garage for the trucks beside it now, so the right side of a building stays free from x = 0.42 on. |
| 1.6.1 | Nothing at the gate. Only the starter city is new: copy `city.js` and `city-3d.js` again. |
| 1.6.0 | Nothing at the gate. The starter city stands in three dimensions: copy [`city/city-3d.js`](city/city-3d.js) beside the new `city.js`. `city.json` stays as it is. Did the owner change the buildings in `#building()`? Then ask: build them anew in the new file, or keep the city flat with `look="flat"`. |
| 1.5.0 | `gate.js`, the server part and the door are new. Has the world a dark and a light mode? Then it can show a second picture, see [PICTURE.md](PICTURE.md). A server part of your own changes `picture_light` the same way as `picture`, and a door of your own leaves `/.well-known/openagate-light.jpg` open. |
| 1.4.0 | `gate.js`, the server part and the door are new, and there is nothing to decide. They say their version to the network now. |
| 1.3.0 | Only `gate.js` is new, and there is nothing to decide. |
| 1.2.0 | Nothing at the gate. It brings [DEMO.md](DEMO.md), for showing a large system. |
| 1.1.0 | A page with a Content-Security-Policy needs `img-src https://openagate.com` as well, otherwise the gate opens on the skylines. A server part of your own in front of the network gets a fourth address, `?picture=`, see the first lines of [`server/gate.mjs`](server/gate.mjs). A door of your own may leave `/.well-known/openagate.jpg` open, see [PICTURE.md](PICTURE.md). |
