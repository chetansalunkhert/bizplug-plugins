# In-progress indicators

When someone taps a button in a BizPlug card, the answer can take a moment. Until it comes, the card shows an **in-progress indicator** next to where they tapped. A business picks one on its plugin's **Look** tab in the BizPlug portal, from plugin version 0.166.0; without a choice the card shows `dots`.

This page is generated with the rest of the repository, so please do not edit it by hand. The `.json` files in `progress/` are the exception: that is where a new indicator is added.

## The indicators

| In motion | Indicator | id | Version | What it is | By | Size |
| --- | --- | --- | --- | --- | --- | --- |
| <img src="progress/pictures/dots.svg" width="180" alt="Dots, moving"> | [Dots](progress/dots.json) | `dots` | 1.0.0 | Three dots that hop one after another, with a thin line along the top. The card's standard. | BizPlug | 33 x 18 |
| <img src="progress/pictures/ring.svg" width="180" alt="Ring, moving"> | [Ring](progress/ring.json) | `ring` | 1.0.0 | A quarter turn of light going round a ring. Quiet and familiar: it suits any business. | BizPlug | 28 x 28 |
| <img src="progress/pictures/track.svg" width="180" alt="Track, moving"> | [Track](progress/track.json) | `track` | 1.0.0 | A bar that slides from side to side in its track. For people who expect a progress bar. | BizPlug | 112 x 12 |
| <img src="progress/pictures/equaliser.svg" width="180" alt="Equaliser, moving"> | [Equaliser](progress/equaliser.json) | `equaliser` | 1.0.0 | Five bars that rise and fall like music. Lively: events, venues, studios and radio. | BizPlug | 44 x 26 |
| <img src="progress/pictures/orbit.svg" width="180" alt="Orbit, moving"> | [Orbit](progress/orbit.json) | `orbit` | 1.0.0 | Two small moons around a centre, at their own pace. For science, technology and startups. | BizPlug | 36 x 36 |
| <img src="progress/pictures/ripple.svg" width="180" alt="Ripple, moving"> | [Ripple](progress/ripple.json) | `ripple` | 1.0.0 | Rings that spread from a point and fade, like a drop in water. Calm: spas, clinics and stays. | BizPlug | 36 x 36 |
| <img src="progress/pictures/heartbeat.svg" width="180" alt="Heartbeat, moving"> | [Heartbeat](progress/heartbeat.json) | `heartbeat` | 1.0.0 | A light that runs along a pulse line. For health, fitness and live services. | BizPlug | 96 x 28 |
| <img src="progress/pictures/tiles.svg" width="180" alt="Tiles, moving"> | [Tiles](progress/tiles.json) | `tiles` | 1.0.0 | Four tiles that light up in turn, round the clock. Tidy: shops, property and offices. | BizPlug | 28 x 28 |
| <img src="progress/pictures/convoy.svg" width="180" alt="Convoy, moving"> | [Convoy](progress/convoy.json) | `convoy` | 1.0.0 | Small bars that pass by one after another. For delivery, travel, transport and trades. | BizPlug | 104 x 16 |
| <img src="progress/pictures/skeleton.svg" width="180" alt="Skeleton, moving"> | [Skeleton](progress/skeleton.json) | `skeleton` | 1.0.0 | Grey shapes of a picture and three lines of text, dimming in turn. For cards that mostly show lists. | BizPlug | 112 x 36 |

The pictures show them larger than in the card, in one set of colours; a card uses the business's own. They stand still if your computer is set to reduce motion. `npx tsx progress/preview.ts` writes one page with all of them in four sets of colours, and they are on https://www.bizplug.ai/developers too.

## What an indicator is

A small drawing with motion, written as data. It has no code, no CSS, no text and no picture: it names shapes, colours and motions from the lists below, and the card draws them in the business's own colours.

```json
{
  "id": "orbit",
  "name": "Orbit",
  "version": "1.0.0",
  "author": "BizPlug",
  "description": "Two small moons around a centre, at their own pace. For science, technology and startups.",
  "width": 36,
  "height": 36,
  "parts": [
    {"shape":"arc","color":"line","x":18,"y":18,"r":14,"from":0,"sweep":360,"stroke":1.5},
    {"shape":"circle","color":"a1","x":18,"y":18,"r":5},
    {"shape":"circle","color":"a2","x":32,"y":18,"r":3,"motion":{"kind":"orbit","ms":1400}},
    {"shape":"circle","color":"text","x":18,"y":8,"r":2,"motion":{"kind":"orbit","ms":2400}}
  ]
}
```

| Field | What it is |
| --- | --- |
| `id` | 2 to 24 lower-case letters or hyphens, the same as the file's name, not one already used |
| `name` | Up to 24 characters |
| `version` | Three numbers, starting at `1.0.0`. Raise it whenever you change the file |
| `description` | One or two sentences, up to 160 characters: what it looks like and who it suits |
| `author` | Your name or your company's. Optionally `authorUrl` (your own https link) and `github` (your username), for the credit on https://www.bizplug.ai/contributors |
| `width`, `height` | The drawing's size in pixels: 16 to 160 wide, 12 to 48 high |
| `bar` | Optional. `true` also shows the thin moving line along the top of the card |
| `parts` | 1 to 16 shapes, drawn in order |

### Shapes

| `shape` | Its fields |
| --- | --- |
| `circle` | `x`, `y` (the centre) and `r` |
| `rect` | `x`, `y` (the top left corner), `w`, `h`, and optionally `round` (the corners) |
| `arc` | `x`, `y`, `r`, `from` and `sweep` (degrees from the right, clockwise) and `stroke` |
| `line` | `points` (x1, y1, x2, y2 and so on, up to 12 points) and `stroke` |

`stroke` is the thickness of an outline. A circle or a rectangle without it is filled. `color` is one of `a1`, `a2`, `text`, `muted`, `line`: the two accents, the text, quiet text, and the faint colour of the card's borders.

### Motions

A shape may have one `motion`: `{ "kind": "pulse", "ms": 1200, "delay": 200 }`. `ms` is one round (500 to 6000), and `delay` sets a shape behind the others. `bounce`, `slide` and `travel` also need `by`: how far, in pixels.

| `kind` | What the shape does |
| --- | --- |
| `spin` | It turns around its own centre |
| `orbit` | It turns around the centre of the drawing |
| `pulse` | It shrinks and grows |
| `fade` | It dims and lights up |
| `bounce` | It jumps up by `by` and comes down |
| `slide` | It moves sideways by `by` and back |
| `travel` | It moves sideways by `by`, fading in and out, then starts again |
| `grow` | It stretches from a third of its height to its full height |
| `ripple` | It grows from its centre and fades away |
| `trace` | It a light runs along the outline (for `line`) |

## The rules

- **It says "working", never "how far".** The card does not know when an answer will come, so nothing may look like a count or a bar that fills up.
- **Inside its box.** Every shape stays inside the drawing, also while it moves.
- **Calm.** At least one shape moves, and a round takes half a second or more, so nothing flashes fast. For people who turned motion off it stands still, so it must look right standing still too.
- **Your own.** No logos, and nobody else's drawing.

## Add one

1. Fork this repository and make a branch, for example `progress/lighthouse`.
2. Copy a file in `progress/`, name it after your `id` and change it. Add nothing else: its picture in `progress/pictures/` is made for you after the merge.
3. Check it: `npx tsx progress/check-progress.ts progress/<id>.json`.
4. See it move, in three themes and on a light card: `npx tsx progress/preview.ts progress/<id>.json` prints the page to open. Look at it with motion turned off on your computer too.
5. Open a pull request against `main` with the check's output and a screenshot or a short recording. The **Check in-progress indicators** workflow runs the same check, and the BizPlug team reviews it.
6. Once merged, every business is offered it on the Look tab within about ten minutes, credited to you.

Not on GitHub? Use the [Propose an in-progress indicator](https://github.com/msg2ai/bizplug-plugins/issues/new?template=progress-indicator.yml) form, and the team adds the file for you. Questions: info@bizplug.ai.
