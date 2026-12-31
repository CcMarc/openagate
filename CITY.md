# Your own city

A dashboard tells you numbers. A city tells you at a glance how things are: where there is light, somebody works, and where a lamp blinks, somebody waits for you. This is a small one to start with. It draws your system from one JSON file, and the gate to the other worlds stands on its pier.

This page is written for the AI that fills it. Is there a city already? Then only the gate is needed: see [README.md](README.md).

## Look at it

```sh
git clone https://github.com/CcMarc/openagate && cd openagate
npx serve .          # or: python3 -m http.server 8000
```

Open `/city/` in the browser. Everything in there is invented and comes from [`city/city.json`](city/city.json).

## Put it into your page

Copy `gate/gate.js` and `city/city.js` to your own host.

```html
<script type="module" src="gate.js"></script>
<script type="module" src="city.js"></script>
<my-city src="city.json" every="10"></my-city>
```

`every` is how many seconds until it reads the file again. `light="night"` or `light="day"` fixes the light, otherwise it follows the device. Your page can also hand the data over itself, whenever something changes:

```js
document.querySelector('my-city').set(city);   // the same object as in city.json
```

## What is in the file

```json
{
  "name": "A small town at work",
  "parts": [
    { "id": "coder", "name": "Coder", "line": "Writes the code, one branch for each task",
      "kind": "agent", "size": 4, "state": "working", "news": "Two branches open", "link": "/agents/coder" }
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
| `news` | What happened last, in a few words |
| `link` | Where one gets to from there. May be left out. |
| `color` | Like `#4a90a4`. May be left out. |

**`moves`** are the trucks, up to 24. Each drives from one building to another as long as it is in the file.

## How to fill it

**1. Look before you build.** Go through the system and make a list: which agents run, which tools and jobs do something by themselves, where things are kept, what is connected from outside, where a person decides. Read it from the configuration and the code. Do not ask the owner for what you can find yourself.

**2. Suggest before you write.** Show the list as buildings, one line for each. Ask what is missing and what nobody needs to see. Six to twenty are a good city. With more, put small things together: one building for all backups, not one for each.

**3. Decide what every light means.** For each part, write down how the program knows its state: a process that runs, a queue that is not empty, a job whose last run failed, a question without an answer. If there is no way to know, the part is `quiet`. **Never let something shine that is not true.** Once a light has lied, nobody looks at the city any more.

**4. Write the file.** A small script or an endpoint that puts the current state into `city.json`. Every few seconds is enough. Write to a new file and rename it, so that nobody reads half of one.

**5. Let only real things drive.** A truck is a task that is being handed over right now, a message on its way, a file that is copied. No traffic just because it looks nice.

**6. Lead somewhere.** Give each part a `link` to the page where one can do something about it. The city shows where to look, and the work is done there.

**7. Look at it together.** On a large screen and on a phone, by day and by night. Then take something away.

## What belongs in there, and what does not

- **What waits for a person** is the most important thing in the city. There should rarely be more than two or three of them.
- **What is broken** is red, and nothing else is.
- **Money, names of customers and keys** do not belong on a wall that others may see.
- **News are short.** "Two branches open", not a log.

## Make it your own

`city/city.js` is a start and not a frame. Every kind of building is a few lines in `#building()`. Add a harbor, a train, your own house. Let the weather be your error rate, or let it get dark when everybody has gone home. Build it in three dimensions, if you like. When it looks like nothing in here any more, [send it in](showcase).

The gate moves along: `<my-city>` opens it by itself. In a city that you draw yourself, put `<open-a-gate>` where it fits, or start it from your own gate with `document.querySelector('open-a-gate').dial('PXBQP')`.

## Is this the city others see?

No. This one is yours, with real lights in it. If you want to show it, make a copy with an invented day, as [WORLD.md](WORLD.md) says. A city is the best page to start such a copy with, because its whole content is one JSON file.
