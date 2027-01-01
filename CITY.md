# Your own city

A city is one way to show a system, and nobody needs one to take part. This page is for whoever would like one.

A dashboard tells you numbers. A city tells you at a glance how things are: where there is light, somebody works, and where a lamp blinks, somebody waits for you. Press a building, and everything that cannot do without it goes dark. **What stands on what** is the question that is worth a city.

This is a small one to start with. It draws your system from one JSON file, and the gate to the other worlds stands on its pier. It stands in three dimensions, and one can turn it with the mouse or a finger.

This page is written for the AI that fills it. Is there a city already? Then only the gate is needed: see [README.md](README.md).

## Look at it

```sh
git clone https://github.com/CcMarc/openagate && cd openagate
npx serve .          # or: python3 -m http.server 8000
```

Open `/city/` in the browser. Everything in there is invented and comes from [`city/city.json`](city/city.json).

## Put it into your page

Copy `gate/gate.js`, `city/city.js` and `city/city-3d.js` to your own host, side by side.

```html
<script type="module" src="gate.js"></script>
<script type="module" src="city.js"></script>
<my-city src="city.json" every="10"></my-city>
```

`every` is how many seconds until it reads the file again. `light="night"` or `light="day"` fixes the light, otherwise it follows the device. `look="flat"` draws the city flat, for a small corner of a page. That is also what an old browser shows. Your page can also hand the data over itself, whenever something changes:

```js
document.querySelector('my-city').set(city);   // the same object as in city.json
```

## What is in the file

```json
{
  "name": "A small town at work",
  "parts": [
    { "id": "coder", "name": "Coder", "line": "Writes the code, one branch for each task",
      "kind": "agent", "size": 4, "state": "working", "needs": ["memory"],
      "news": "Two branches open", "link": "/agents/coder" }
  ],
  "moves": [
    { "from": "coder", "to": "tests", "line": "A branch to check" }
  ]
}
```

**`parts`** are the buildings, up to 60. The first ones stand at the back, so put the tall ones first.

| Field | |
|---|---|
| `id` | Short, and the same every time. The building stays where it is. |
| `name` | What stands over it. One or two words. |
| `line` | What it is for, in one sentence |
| `kind` | `agent` a tower, `works` a hall with a chimney, `store` a warehouse with tanks, `outside` a mast, `people` a house |
| `size` | 1 to 5. How much goes on in there. |
| `state` | `working` most windows are lit, `quiet` a few, `waiting` a lamp that blinks because a person has to decide, `broken` dark, with a red lamp |
| `needs` | The `id`s of the parts it cannot do without. Only the ones it stands on directly, the rest follows from them. |
| `news` | What happened last, in a few words. With something broken: since when. |
| `link` | Where one gets to from there. May be left out. |
| `color` | Like `#4a90a4`. May be left out. |

**`moves`** are the trucks, up to 24. Each comes out of the garage of one building and drives to the garage of another, again and again, as long as it is in the file. Its load has the color of the building it comes from. Trucks wait for each other, so with many of them not all are on the road at the same time.

## How to fill it

**1. Look before you build.** Go through the system and make a list: which agents run, which tools and jobs do something by themselves, where things are kept, what is connected from outside, where a person decides. A building is one thing that can fail by itself. Read it from the configuration and the code. Do not ask the owner for what you can find yourself.

**2. Find out what stands on what.** For each part: which others does it stop without? A database, a model, a queue, a machine. That goes into `needs`. Check it in the code, because here a wrong line costs more than a missing one.

**3. Suggest before you write.** Show the list as buildings, one line for each. Ask what is missing and what nobody needs to see. Six to twenty are a good city. With more, put small things together: one building for all backups, not one for each.

**4. Decide what every light means.** For each part, write down in one sentence how the program knows its state: a process that runs, a queue that is not empty, a job whose last run failed, a question without an answer. If there is no way to know, the part is `quiet`. **Never let something shine that is not true.** Once a light has lied, nobody looks at the city any more.

**5. Write the file.** A small script or an endpoint that puts the current state into `city.json`. Every few seconds is enough. Write to a new file and rename it, so that nobody reads half of one. The list of parts comes out of the system too: what is new gets its building by itself, and what is gone loses it.

**6. Let only real things drive.** A truck is a task that is being handed over right now, a message on its way, a file that is copied. When it has arrived, it leaves the file. No traffic just because it looks nice. People on the walks, gulls and boats are another matter: they mean nothing and are only there because a town without them looks empty. With `PEOPLE` and `GULLS` in the first lines of `city-3d.js` they can be turned off.

**7. Lead somewhere.** Give each part a `link` to the page where one can do something about it. The city shows where to look, and the work is done there.

**8. Look at it together.** On a large screen and on a phone, by day and by night, with three parts and with all of them. Then take something away.

## What belongs in there, and what does not

- **What waits for a person** is the most important thing in the city. There should rarely be more than two or three of them.
- **What is broken** is red, and nothing else is. It goes out by itself when it works again. Nobody has to click it away.
- **What nobody can act on** stays out: numbers that change every second, network addresses, a lamp for something nobody knows.
- **Money, names of customers and keys** do not belong on a wall that others may see.
- **News are short.** "Two branches open", not a log.

## Make it your own

Both files are a start and not a frame. Every kind of building is one function in `BUILDINGS` of `city/city-3d.js`, and for the flat city in `#building()` of `city/city.js`. Add a harbor, a train, your own house. Let the same city answer a second question by changing one thing: with costs, a building stands as high as what it cost this month. Let it get dark when everybody has gone home. When it looks like nothing in here any more, [send it in](showcase).

The gate moves along: `<my-city>` opens it by itself. In a city that you draw yourself, put `<open-a-gate>` where it fits, or start it from your own gate with `document.querySelector('open-a-gate').dial('PXBQP')`. When a newer version of this package is out, its sign gets a small arrow. `<my-city updates="no">` never shows it.

## Is this the city others see?

No. This one is yours, with real lights in it. If you want to show it, make a copy with an invented day, as [WORLD.md](WORLD.md) says. A city is the best page to start such a copy with, because its whole content is one JSON file.
