# Animations

A BizPlug plugin shows a card in ChatGPT and Claude. An **animation** is a moving picture for that card: a courier on the way, a hotel whose windows light up, a tick with confetti once a booking is sent. It wears the business's own colours and says the business's own words.

An animation is one JSON file. It holds shapes and how they move, and no code, so anyone can make one, anyone can read what it does, and it cannot do anything else.

> **Status.** This is the developer kit: the file format, the engine that draws it, the checker, a playground and the picture maker. **On a real plugin today** an animation plays as part of a [menu layout](LAYOUTS.md): `to-layout.ts` makes one for you (below). Picking an animation on its own in the BizPlug portal does not exist yet.

## The examples

| Animation | It moves | What happens | Suits | Fits |
| --- | --- | --- | --- | --- |
| [All set](animations/all-set/) | ![All set](animations/all-set/preview.gif) | A tick springs into a ring, the ring sends out a wave and confetti flies. Plays once. | Any business, after a booking, an order or a request was sent. | success |
| [Count up](animations/count-up/) | ![Count up](animations/count-up/preview.gif) | A number runs up to the figure you give it while a chart draws itself behind it. | Software, finance, chambers, clubs and non-profits with a true figure to show. | opening, banner |
| [Flight path](animations/flight-path/) | ![Flight path](animations/flight-path/preview.gif) | A plane draws its route from one pin to the other, over a slowly turning globe of lines. | Travel agencies, tour operators, airlines, tourism bureaus and movers. | opening, banner |
| [Fresh cup](animations/fresh-cup/) | ![Fresh cup](animations/fresh-cup/preview.gif) | Steam curls from a cup that rocks a little on its saucer while beans drift behind it. | Coffee shops, cafés, bakeries and tea rooms. | banner, waiting |
| [Lights on](animations/lights-on/) | ![Lights on](animations/lights-on/preview.gif) | Evening falls over a hotel: the moon rises, the stars come out and the windows light up floor by floor. | Hotels, resorts, vacation rentals and event venues. | banner |
| [On the beat](animations/on-the-beat/) | ![On the beat](animations/on-the-beat/preview.gif) | Bars rise and fall like a sound system, with your words over them and a ring that pulses. | Gyms, dance and music studios, bars, clubs and festivals. | banner, waiting |
| [On the way](animations/on-the-way/) | ![On the way](animations/on-the-way/preview.gif) | A courier rides a scooter past a moving city, with speed lines and a bouncing box. | Restaurants, shops, florists, pharmacies and anyone who delivers. | banner, waiting, success |

See one move, in every card theme, dark and light, with your own words:

```
npx tsx animations/play.ts animations/on-the-way
```

Then open http://localhost:4174. Save the file and the page shows the new version, with what the checker says about it.

## Make an animation

1. Copy [animations/\_template/](animations/_template/) to `community/animations/<your-id>/` and set the same `id` in `animation.json`.
2. Run the playground on it and change it one step at a time.
3. Make its two pictures:
   ```
   npm install --no-save playwright gifenc pngjs && npx playwright install chromium
   npx tsx animations/preview.ts community/animations/<your-id>
   ```
4. Check it: `npx tsx animations/check-animation.ts community/animations/<your-id>`.
5. Open a pull request that adds only `community/animations/<your-id>/`: `animation.json`, `preview.png` and `preview.gif`. The **Check animations** workflow runs the same check.

Working with an AI agent? Give it this page and the template. The file is plain data and the checker says in words what to fix, so an agent can write one from a sentence such as "a bicycle wheel that spins up, for a bike shop".

### The file

| Field | What it holds |
| --- | --- |
| `id`, `name`, `version`, `author` | As in a theme or a layout. `author` has a `name`, and optionally an https `url` and a `github` username |
| `summary`, `suits` | What happens in it, and the businesses it is for |
| `fits` | Where it belongs: `opening` (once, at most 3 seconds), `banner`, `waiting`, `success`, `empty` |
| `alt` | What it shows, in words, for people who cannot see it |
| `width`, `height` | The picture's own units; the card scales it. 640 by 240 fits a card well |
| `seconds`, `loop` | How long it is (at most 12), and whether it starts over |
| `still` | The moment, in seconds, that people see who turned motion off. Pick the one that tells the story |
| `texts` | Up to 3 texts a business can change: `label`, `value` and `max` characters |
| `layers` | The shapes, from back to front |

### Shapes

Every shape is drawn around its own middle, so `x` and `y` say where its middle is and turning or growing it needs no arithmetic.

| `shape` | Its fields |
| --- | --- |
| `rect` | `w`, `h`, `radius` |
| `circle` | `r` |
| `path` | `d`: absolute `M`, `L`, `C`, `Q` and `Z`, with the letter written for every point |
| `text` | `text`, `size`, `align` (`left`, `middle`, `right`), `bold`. `{headline}` is one of your `texts`, `{name}` is the business's name |
| `group` | `layers`: shapes that move as one, at most 4 deep |

All of them take `x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate` (degrees), `opacity`, `fill`, and `stroke` with `width` (not text or a group). Use the card's colours by name, so your animation fits every theme: `a1`, `a2` (the accents), `ink` (on an accent), `fg`, `muted`, `bg`, `card`, `card2`, `line`. Two colours make a gradient: `["a1", "a2"]`. A hex colour is for what has a colour of its own, such as a yellow window.

### Movement

`move` gives a value a life over time. Three ways:

```json
"move": {
  "x": [[0, -40], [1.2, 320, "out"], [3, 320]],
  "scale": { "spring": [0, 1], "at": 0.2, "stiffness": 200, "damping": 13 },
  "y": { "wave": [92, 76], "every": 2 }
}
```

- **Moments**: `[seconds, value, easing]`. The easing says how it gets there: `linear`, `in`, `out`, `inOut` (the standard), `back`, `bounce`, `elastic`, `hold`.
- **A spring**: from one value to another, as if on a spring. Less `damping` is livelier.
- **A wave**: up and down for ever. In a loop, `every` must fit into `seconds` a whole number of times.

Some values do more than move a shape:

| Value | What it does |
| --- | --- |
| `draw` | From 0 to 1, a `stroke` draws itself |
| `d` | One path turns into another with the same commands: steam, a smile, a flag |
| `along` | From 0 to 1, the shape travels along its `follow` path; `"turn": true` turns it with the path |
| `type` | From 0 to 1, a text types itself |
| `count` | From 0 to 1, the number in a text runs up to its full value |

### Many at once

`repeat` makes up to 80 copies of a layer: confetti, rain, windows, a row of bars.

| Field | What it does |
| --- | --- |
| `count`, `dx`, `dy` | How many, and the step from one to the next |
| `every` | Each copy starts this many seconds after the one before |
| `spread` | A different value for each copy, from `[least, most]`: `x`, `y`, `scale`, `rotate`, `delay` (seconds) and the shape's other numbers |
| `seed` | Which random values `spread` gives. The same seed always gives the same picture |
| `wrap` | Each copy starts over on its own, so falling snow has no seam |
| `colors` | The copies take these colours in turn |

## Put it on a plugin

```
npx tsx animations/to-layout.ts animations/lights-on community/layouts/<your-layout> --author "Your name"
```

This writes a working [menu layout](LAYOUTS.md) with the animation above the business's options, as SVG and CSS. Take its pictures, check it and propose it as any layout: once it is merged it is in the marketplace and a business can add it to its plugin. Change the rest of the layout as you like; running the command again replaces only the animation.

A layout runs no code and has a size limit. So a `d`, `type` or `count` stands still there, a busy animation is followed a little less closely, and one with too much movement is refused, such as All set with its confetti. The command tells you which. A layout's texts are the animation's own: change `value` before you make it.

## A GIF of it

`preview.ts` also makes a GIF in any theme and with any words, for a post or an email:

```
npx tsx animations/preview.ts animations/all-set --theme sunset --headline "Table booked" --name "Demo Café" --out booked.gif
```

## The rules

The checker draws every frame of the file and holds it to these:

1. **Data only.** No code, pictures, fonts or addresses. Three files: `animation.json`, `preview.png`, `preview.gif`.
2. **Safe to look at.** Nothing large flashes more than three times in a second ([WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold)).
3. **Good without motion.** `still` shows a full picture: people who turn motion off on their device see only that.
4. **Readable.** No text smaller than 9 pixels on a phone.
5. **No seam.** A loop ends on the picture it began with.
6. **Light.** At most 40,000 bytes, 60 layers, and fewer than 600 shapes at once with every copy counted.
7. **True.** A number or a promise in it is the business's own. `value` is an example, never a claim about a real business.
8. **Your own.** No brand's logo or character, and no copy of someone else's animation.

## Where the ideas come from

The kit has no dependencies, and it contains no code from the projects below. A card may not load a library, so what they do well is in the file format instead. The tools run on your computer, where you can use any of them.

| Project | What it taught the kit |
| --- | --- |
| [Motion](https://github.com/motiondivision/motion), [Ola](https://github.com/franciscop/ola) | Springs, and values that glide to where they should be |
| [Anime.js](https://github.com/juliangarnier/anime), [TweenJS](https://github.com/CreateJS/TweenJS), [Shifty](https://github.com/jeremyckahn/shifty) | Moments with easing, copies that start one after another, lines that draw themselves, following a path |
| [Two.js](https://github.com/jonobr1/two.js), [Konva](https://github.com/konvajs/konva) | A picture as a tree of shapes and groups |
| [Lottie](https://github.com/airbnb/lottie-web) | An animation as a file, not a program |
| [Motion Canvas](https://github.com/motion-canvas/motion-canvas), [Manim](https://github.com/ManimCommunity/manim), [Remotion](https://github.com/remotion-dev/remotion) | Any moment can be drawn on its own, so a frame, a GIF and a card always agree |
| [gifenc](https://github.com/mattdesl/gifenc) | Makes the GIFs: `preview.ts` uses it when you install it |

Questions: info@bizplug.ai.
