# Open a Gate Changelog

File headers (`@version` / `@updated`) record the release that last modified
each file, not the current release.

## v1.7.0 (01-01-2027)

The starter city looks real.

- Every building, tree and boat has its real shape now, and every surface
  is what it is: glass with rooms behind it, brick, tiles, steel, leaves. The
  sea mirrors the town, by day and by night.
- Trucks come out of one garage and drive into another. They wait for each
  other and for the people on the walks, so nobody drives through anybody.
- People, gulls and boats make the town less empty. They mean nothing, and
  two numbers in the first lines of `city-3d.js` turn them off.
- A slow computer gets a simpler picture by itself.
- To update the city, copy `city.js` and `city-3d.js` again. `city.json`
  stays as it is.

## v1.6.1 (01-01-2027)

- The windows of the starter city are sharp on every screen. On some
  graphics cards they flickered.
- In a narrow place the city is higher now. The names find room, and the
  gate fits in without a second bar to scroll with.
- To update the city, copy `city.js` and `city-3d.js` again.

## v1.6.0 (01-01-2027)

The starter city stands in three dimensions.

- Turn it with the mouse or a finger. At night its windows and lamps light
  up, trucks carry what is on the road, and the gate opens when you go in.
- Press a building: what cannot do without it goes dark, and lines along
  the streets lead there.
- `city.json` stays as it is. Copy `city-3d.js` beside the new `city.js`.
  In an old browser the city is drawn flat, as before.
- WORLD.md: how a world gets a way out for its visitors.

## v1.5.0 (12-31-2026)

The picture behind a gate fits the light: a world can have a second one for light mode.

- Your world has a dark and a light mode? Then lay `openagate-light.jpg`
  beside the first picture. Whoever looks in light mode sees that one.
  PICTURE.md says how. With one picture everything stays as it was.
- The gate, the server part and the door know both.
- What you built yourself can say which version it matches. Then you see on
  My world when there is something new to look at. UPDATE.md says how.

## v1.4.0 (12-31-2026)

Gate and door say their version, so you see on My world when something newer is out.

- The gate, the server part and the door say which version they are when they
  ask the network. Only you and whoever runs the network see it.
- PICTURE.md: the picture of a world is found by itself once it lies at its
  address. Nobody has to press anything for it any more.

## v1.3.0 (12-31-2026)

The gate says clearly when a world needs a code.

- A lock slides over the closed gate, and the panel says who gives the code
  out. With the right one the lock opens, then the gate.
- Pressing Open without a code says what is missing.

## v1.2.0 (12-31-2026)

A recipe and a program for showing a whole system, however large it is.

- DEMO.md and `demo/`: your system draws itself in a place where nothing is
  real, out of a day that is invented. A small program walks through it,
  writes every page down as a finished file, and puts one script in front
  that makes them behave: the clock, the search, what a press would do.
- A check stops everything that looks real: names, secrets, addresses,
  other hosts. Nothing is published until it finds nothing.
- A tiny example to try it on, the harbor office of Harborview, and a test.
- WORLD.md stays the short way for a handful of pages and leads there.
- Nothing has changed in the gate, the city, the server part and the door.
  So the lamp at your gate stays off.

## v1.1.0 (12-31-2026)

The gate opens on the real pictures of the worlds, and a small lamp says
when a newer version is out.

- Behind the gate one sees the world itself, if its owner shows a picture.
  PICTURE.md tells your AI how to make one of yours. If your page has a
  Content-Security-Policy, allow `img-src https://openagate.com` too.
- A small lamp on the gate says when a newer version is out. Nothing ever
  changes by itself. UPDATE.md tells your AI how to bring it in, and
  `updates="no"` switches the lamp off.
- The server part passes the pictures on, so a browser that talks only to
  your own server sees them too. The door hands out the one of its world.
- The papers say from the first line on what this is: an independent network
  for exploring what others are building with AI. Anything fits behind a
  gate, and a city is one way to show a system.
- Fixed: in a large window the starter city was out of place after one went
  back to it from the gate.

## v1.0.0 (12-31-2026)

First public release.

- The gate: one file for your own page, with the phone book of all worlds
  in it. It needs no server, no key and no account.
- A starter city that draws your system as a town from one JSON file. It
  shows what works, what waits for you and what stands on what.
- The door of a private world, and a gate with your own key behind it,
  each in PHP and in Node.
- JOIN.md, WORLD.md and CITY.md, written so that your AI can work from
  them.
- A showcase for what others build.
