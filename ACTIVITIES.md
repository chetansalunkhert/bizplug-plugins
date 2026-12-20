# Activities

A BizPlug plugin shows a card in ChatGPT and Claude. An **activity** is something a customer does in that card beyond reading and asking: answer a poll and see what everyone else said, take a short check and get a score, watch a clip, or have something built while a timer runs.

Activities are open source. An activity is a folder of plain files: no server, no hosting, no keys. This page is how to build one and try it on your own computer.

> **Status.** This is the developer kit: the file format, the checker, the reference code for the card and a playground that runs an activity locally. BizPlug's hosted plugins show BizPlug's own activities (the examples below) from plugin version 0.122.0, which their `needs` names; Build mine, with its email, from 0.123.0; the games from 0.127.0. Contributed activities and the `webhook` runner do not run on hosted plugins yet.

## The examples

| Activity                                         | What a customer does                                                                                                   | Capabilities          | Own code   | Pictures                                                                                                             |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | --------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------- |
| [Quick poll](activities/quick-poll/)             | Answers one question, sees the result as bars, and can send the answer to the business.                                | tally, handoff        | none       | [computer](activities/quick-poll/preview-desktop.png), [phone](activities/quick-poll/preview-mobile.png)             |
| [Readiness check](activities/readiness-check/)   | Rates a few statements, gets a score out of 100 with a band and where to start, and can share it or send it.           | score, share, handoff | none       | [computer](activities/readiness-check/preview-desktop.png), [phone](activities/readiness-check/preview-mobile.png)   |
| [Watch and listen](activities/watch-and-listen/) | Picks a clip from a shelf and plays it in the card, with chapters. Video, audio and live streams; YouTube, Vimeo and Mux. Nothing plays until a tap. | media                 | one screen | [computer](activities/watch-and-listen/preview-desktop.png), [phone](activities/watch-and-listen/preview-mobile.png) |
| [Build mine](activities/build-mine/)             | Gives a website address, watches a preview of their own card being built against a clock, can get the next steps by email, and a code that starts their plugin in the portal.                           | job, share, mail, claim | two screens | [computer](activities/build-mine/preview-desktop.png), [phone](activities/build-mine/preview-mobile.png)             |
| [Step by step](activities/step-by-step/)         | Ticks off the business's steps, each with what to do, a link and its minutes, and sees how many are left.             | data                  | one screen | [computer](activities/step-by-step/preview-desktop.png), [phone](activities/step-by-step/preview-mobile.png)         |
| [Newsletter brief](activities/newsletter-brief/) | Plays a newsletter's latest issues as photo stories, says who they are to get the stories for them first, and swipes to build a reading list. Dates count down. From plugin 0.162.0. | data | one screen | [computer](activities/newsletter-brief/preview-desktop.png), [phone](activities/newsletter-brief/preview-mobile.png) |
| [Go live in 3 minutes](activities/three-minute/) | Gives a website address and watches the clock while the site is read, the plugin is started in the portal with its services and questions, put on its test address and checked in ChatGPT. | job, claim | one screen | [computer](activities/three-minute/preview-desktop.png), [phone](activities/three-minute/preview-mobile.png) |
| [Market outlook](activities/market-outlook/) | Sees what prediction markets expect on the questions the business chose, with the source and the time, can guess first, and can ask the business about it. Nothing can be traded. | market, handoff | one screen | [computer](activities/market-outlook/preview-desktop.png), [phone](activities/market-outlook/preview-mobile.png) |
| [Microphone test](activities/microphone-test/) | Says something for five seconds and sees whether a card may use the microphone in this chat, its level, and plays it back. Nothing leaves the device. BizPlug's own activities only, for now. | none | none | [computer](activities/microphone-test/preview-desktop.png), [phone](activities/microphone-test/preview-mobile.png) |
| [Firefly Maze](activities/firefly-maze/)         | Plays a maze chase: collects the dew in a hedge garden while beetles roam, and catches them while a lantern makes them pale. | none | a game | [computer](activities/firefly-maze/preview-desktop.png), [phone](activities/firefly-maze/preview-mobile.png) |
| [Cargo Drop](activities/cargo-drop/)             | Plays a falling-crates puzzle: slides and turns each load into a ship's hold, and unloads every full row.              | none | a game | [computer](activities/cargo-drop/preview-desktop.png), [phone](activities/cargo-drop/preview-mobile.png) |
| [Comet Watch](activities/comet-watch/)           | Plays a space shooter: slides an observatory's telescope and breaks up a drifting field of space rocks.              | none | a game | [computer](activities/comet-watch/preview-desktop.png), [phone](activities/comet-watch/preview-mobile.png) |
| [Property Ladder](activities/property-ladder/) | Plays a home-merging puzzle: trades homes up from a tent to a skyscraper and sells them to buyers. By AbdulBakr, synced from GamezPlug. | none | a game | [computer](activities/property-ladder/preview-desktop.png), [phone](activities/property-ladder/preview-mobile.png) |
| [Canyon Glide](activities/canyon-glide/) | Plays a 3D flight: steers through 45 rings in a canyon, with tighter cyan rings for triple points. Synced from GamezPlug; uses its game kit (plugin 0.139.0). | none | a game | [computer](activities/canyon-glide/preview-desktop.png), [phone](activities/canyon-glide/preview-mobile.png) |

Try one:

```
npx tsx activities/play.ts activities/quick-poll
```

and open http://localhost:4173. The page shows the card on a made-up business and logs every tool call. `--live` lets Build mine read a real website; without it, a job replays the result in `sample.json`.

## How an activity works

BizPlug runs the server. Your activity never brings server code. It names **capabilities**, the building blocks BizPlug runs for every activity:

| Capability | Operations             | What it does                                                                       |
| ---------- | ---------------------- | ---------------------------------------------------------------------------------- |
| `data`     | `rows`                 | The rows of one of your data files, as the business filled them in.                |
| `tally`    | `read`, `vote`         | Counts choices: one per chat session, totals on request.                           |
| `score`    | `questions`, `compute` | Adds answers up by weight: a score from 0 to 100, its band and the weakest points. |
| `media`    | `list`                 | The business's own clips and live streams: video, audio, YouTube, Vimeo or Mux (`playerOf` in kit.ts), with chapters. |
| `job`      | `start`, `status`      | A background task with named steps and a status the card follows.                  |
| `share`    | `create`               | A page for one result, to pass on. Not indexed, gone after 7 days.                 |
| `handoff`  | `send`                 | Sends a result to the business, once the person has seen it and said yes.          |
| `mail`     | `send`                 | Emails the person their own result, once they have seen it and said yes. BizPlug's own activities only, for now. |
| `claim`    | `create`, `status`     | Keeps a result for 7 days under a one-time code the person enters in the BizPlug portal, signed in, and tells how far the plugin started from it has come. BizPlug's own activities only, for now. |
| `market`   | `read`                 | What prediction markets expect on the questions the business chose, read only, from a source that speaks the `market/1` contract (`community/integrations/kit/contracts/market-1.md`). No sports, elections or politics. BizPlug's own activities only, for now. |

A `job` is done by a **runner**. `webhook` is yours: BizPlug posts `{ activity, job, input }` to an https address the business sets, and what your address answers is the job's result. `page-reader` (the one behind Build mine, in [activities/page-reader.ts](activities/page-reader.ts)) is for BizPlug's own activities for now. With `pages` (1 to 5) it also reads that many pages the home page links to about services, questions, hours or contact, and returns what they state under `content` (`faqs`, `services`, `pages`), by rules only (`linkedPages`, `extractContent`).

## Build an activity

An activity is a folder: `community/activities/<id>/` for yours, `activities/<id>/` for the ones that come with the website.

| File                                        | What it holds                                                                                                                                                   |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `activity.json`                             | The whole activity: who made it, its data files, its tools and its screens. [activity.schema.json](activities/activity.schema.json) gives hints in your editor. |
| `sample.json`                               | A made-up business, made-up rows for each data file, and `walk`: the tool calls a customer would make, in order. The checker and the pictures run it.           |
| `screen.js`, `screen.css`                   | Only for a `custom` screen. One function, `render(ctx)`, that returns HTML.                                                                                     |
| `media/`                                    | Small sample clips for the pictures, when you use `media`.                                                                                                      |
| `preview-desktop.png`, `preview-mobile.png` | Pictures at 680 and 390 px wide (from `preview.ts`, below).                                                                                                     |

Start from [activities/\_template/](activities/_template/): copy it, rename the folder and the `id`, and change it one step at a time. [activities/quick-poll/](activities/quick-poll/) is a complete one without code; [activities/build-mine/](activities/build-mine/) has a job and a custom screen.

### 1. Data files

Each entry in `data` is a CSV the business fills in on its plugin's page: `file`, a `title` and `why` in plain words, `maxRows`, and `columns` (`key`, `label`, `type`, `required`, `example`). Types are `text`, `longtext`, `number`, `date`, `url` and `choice`. At most 2 files of 10 columns. No column may hold a password, a card, bank or ID number.

### 2. Tools

Each tool is one thing the assistant can do in the chat and the card can do on a tap. It has a `name` (lower-case, with underscores), a `does` sentence the assistant chooses it by, and one `capability` and `op`. At most 4 tools.

| Operation         | The tool also needs                             | It returns                                                                                                                       |
| ----------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `data.rows`       | `dataset`                                       | `rows`                                                                                                                           |
| `tally.read`      | `dataset`                                       | `question`, `choices`, `voted`, `closed`; `totals` and `total` once this person has voted (`"show": "always"` shows them before) |
| `tally.vote`      | `dataset`, an input `choice`                    | the same, with `voted`                                                                                                           |
| `score.questions` | `dataset`, `scale`                              | `questions`, `scale`                                                                                                             |
| `score.compute`   | `dataset`, `scale`, `bands`, an input `answers` | `score`, `band`, `text`, `weakest`, `answered`, `of`, `summary`                                                                  |
| `media.list`      | `dataset`                                       | `clips`: `title`, `about`, `kind`, `src` (or `youtube` and `url`), `poster`, `chapters`                                          |
| `job.start`       | `runner`, `steps`, optional `limitSeconds`, `pages` | `job`, `status`, `started_at`, `steps`, `limit_seconds`                                                                          |
| `job.status`      | `of` (the start tool)                           | `status` (building, ready, failed), `steps`, `elapsed_ms`, and `result` or `reason`                                              |
| `share.create`    | `of`, optional `shareTitle`                     | `share_url`, `expires_in_days`                                                                                                   |
| `handoff.send`    | optional `of`, inputs for the person's details  | without `confirmed: true`: `confirm`, `to`, `summary`, and nothing is sent. With it: `sent`, `reference`, `to`                   |
| `claim.create`    | `of`                                            | `code` (`ABCDE-12345`), `claim_url`, `expires_in_days`. The same result keeps its code                                           |
| `claim.status`    | (none: the code is the one this chat saved)     | `code`, `start_url`, `started_at`, `done` (step names with times: `signup`, `industry`, `data`, `requests`, `test`, `production`, `chatgpt`, `working`), and on the platform's own challenge `live` (`test_url`, `name`, `menu`) |
| `mail.send`       | `of`, `mail` (`subject`, `lines`), a required `email` input | without `confirmed: true`: `confirm`, `to`, `summary`, and nothing is sent. With it: `sent`, `to`. Once per result; `{seconds}` is how long a job took |

A tool that only reads is marked `"reads": true`. `uses` lists every capability your tools name, except `data`.

### 3. Screens

At most 6. Most activities need no code: pick a ready-made `kind` and say which tools it uses.

| Kind          | What it shows                                                       | It needs                                                           |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `choices`     | A question and one button per choice.                               | `load` (a `tally.read` tool), `pick` (a `tally.vote` tool), `then` |
| `bars`        | The totals as bars, with this person's answer marked.               | `use`                                                              |
| `questions`   | One statement at a time with the answer scale, and a progress line. | `load`, `submit`, `then`                                           |
| `score`       | The score as a ring, its band and where to start.                   | `use`                                                              |
| `player`      | One clip with Play, chapters and a way back.                        | `use` (a `media.list` tool)                                        |
| `form`        | Fields and one button.                                              | `fields`, `submit`, `then`, optional `submitLabel`, `args`                 |
| `steps-timer` | A running clock and the job's steps, ticked off as they finish.     | `start`, `status`, `then`, `fail`, `every`                         |
| `note`        | A title, a text and buttons.                                        | `text`                                                             |
| `custom`      | Your own HTML.                                                      | `screen.js`                                                        |
| `game`        | A game, with Play, the score and buttons for a phone.               | `game.js` (from plugin version 0.127.0)                           |

Every screen can have `title`, `text`, `buttons` (at most 4) and `"chime": true` for one short sound when it opens after a tap. A button has a `label` and one of `go` (a screen), `call` (a tool, with `then`), `href` (an https address) or `ask` (a question for the chat). Texts can hold values from a tool's latest result in braces: `{send_poll_answer.reference}`.

### 4. A custom screen

`screen.js` holds one function, under the same rules as a [menu layout](LAYOUTS.md): it is pure, it returns an HTML string, and it has no access to the page, the network, timers or events.

```js
function render(ctx) {
  var got = ctx.results.get_clips; // the latest result of each tool, by name
  if (!got) return "<p>One moment…</p>";
  return got.clips
    .map(function (c, i) {
      return (
        '<button data-act-ui="clip:' +
        i +
        '" data-act-go="play">' +
        ctx.h(c.title) +
        "</button>"
      );
    })
    .join("");
}
```

`ctx` has `screen`, `results`, `ui` (small values your screen keeps), `business` (`name`, `subtitle`, `logo`), `mode` (dark or light), `h(text)` to escape, `fill(text)` for braces and `icon(name)`. Always pass text through `ctx.h`.

Your HTML asks the card to act with attributes:

| Attribute                   | What a tap does                                                                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-act-go="<screen>"`    | Opens another screen.                                                                                                                                                                                |
| `data-act-call="<tool>"`    | Calls a tool. `data-act-args='{"k":"v"}'` gives fixed inputs, `data-act-form` sends the inputs inside the nearest `data-act-fields`, `data-act-then="<screen>"` opens a screen once it has answered. |
| `data-act-ui="key:value"`   | Keeps a small value and draws again. Several with `;`. An empty value clears it.                                                                                                                     |
| `data-act-seek="<seconds>"` | Jumps the playing clip to that time.                                                                                                                                                                 |
| `data-act-until="2027-01-31"` | Writes the days left until that day: "12 days left", "Today", "Closed" (plugin 0.162.0). |
| `data-act-front="open:;tab:"` | Anywhere on the screen: the small values to set when the card goes back to your activity's first page, written as in `data-act-ui`. What the person chose and you do not name stays (0.165.0). |
| `data-act-auto="7000"`       | On a button: the runtime presses it after that many milliseconds in view. Pressing a `data-act-hold` element pauses it, `data-act-auto-bar` fills up meanwhile, and it never runs with reduced motion. Start it only from a tap (0.162.0). |
| `data-act-drag`              | A card to drag sideways. Let go far enough, it presses the button with `data-act-swipe="left"` or `"right"`, so the same choice always has a button too (0.162.0). |
| `data-href="https://..."`   | Opens an address.                                                                                                                                                                                    |
| `data-ask="<text>"`         | Sends the text to the chat as the customer's question.                                                                                                                                               |

In `screen.css` every selector starts with `.act-<id>`, and keyframes are named `act-<id>-...`. Use the card's colours, never your own: `--a1`, `--a2` (accents), `--atext` (text on an accent), `--bg`, `--fg`, `--muted`, `--card`, `--card2`, `--line`, `--ink`. Then it fits every business's theme, dark and light. Your HTML sits in `<div class="act-<id>">`, which has the attribute `data-act-fresh` only the first time a screen is drawn: hang an entrance animation on it (`.act-<id>[data-act-fresh] ...`), so it does not replay on every tap.

### 5. A game

A screen of kind `game` plays your `game.js` in the card. A game needs no tools and no data files: its `tools` and `uses` are empty lists and its `sample.json` has an empty `walk`. It is still a pure function: the runtime runs the frame loop, reads the keyboard (arrow keys and WASD, space, Enter, X or Z for the action, P to pause) and the touch buttons, and paints what your game draws. Your code never touches the page, a timer, the clock, the network or `Math.random`.

```js
function game(ctx) {
  return {
    width: 240, // the game's own units; the card scales it to fit
    height: 300,
    controls: ["left", "right", "a"], // the buttons under the game on a phone
    action: "Fire", // the label of the "a" button
    help: "Left and right move, Fire shoots.",
    start: function (rand) {
      return { score: 0, over: false, x: 120 };
    },
    step: function (s, input, rand) {
      // called 60 times a second
      if (input.left) s.x -= 2;
      if (input.right) s.x += 2;
      if (input.hit.a) s.score += 1; // input.hit: pressed since the last step
      return s;
    },
    draw: function (s) {
      return [
        ["rect", 0, 0, 240, 300, "bg"],
        ["circle", s.x, 280, 8, "a1"],
        ["text", 120, 20, "Score " + s.score, "fg", 12],
      ];
    },
  };
}
```

- `start(rand)` returns the first state; `step(state, input, rand)` returns the next one. `rand()` is the runtime's random number from 0 to 1, so the checker can play your game again. `input` has `left`, `right`, `up`, `down` and `a` (held) and `hit` (the same, pressed since the last step).
- The state needs `score` (a number) and `over` (true when the game ends). An optional `status` (such as `"Wave 2 · ♥♥"`) shows above the game.
- `draw(state)` returns at most 4,000 shapes: `["rect", x, y, w, h, colour, radius?]`, `["circle", x, y, r, colour]`, `["poly", colour, x1, y1, x2, y2, ...]`, `["line", x1, y1, x2, y2, colour, width]` and `["text", x, y, text, colour, size, align?]`. A colour is a hex colour (`#ffcf5a`, `#ffcf5a80`) or one of the card's colours by name (`fg`, `muted`, `a1`, `a2`, `bg`, `ink`, `card`, `card2`, `line`).
- `width` is 64 to 480 and `height` 64 to 640. `ctx.mode` is `"dark"` or `"light"`.
- From plugin 0.139.0, `ctx.kit` is GamezPlug's game kit ([game-kit.js](activities/game-kit.js), MIT): pure helpers for collisions (`overlap`, `circleBox`), timers (`timer`, `tick`, `secondsLeft`), shapes (`shape.rect`, `shape.bar`, …), effects (`fx.pop`, `fx.burst`, `fx.flash`, `fx.shake`, `fx.draw`) and 3D (`d3.render`, `d3.mix`, …). The card applies screen shake (not with reduced motion) and plays no sounds (`sfx`). A game that uses the kit sets `"needs": "0.139.0"` in activity.json.
- From plugin 0.163.0 a game may be made with GamezPlug's kit 2.6 ([game-kit-3d.js](activities/game-kit-3d.js)): set `"needs": "0.163.0"`. It adds real 3D, `ctx.kit.three`, which the card paints with WebGL, and as flat faces where a device has none. Your game still only describes the scene: `kit.three.view(...)` is one shape in the list `draw` returns, and a game never gets a canvas or a shader. Such a game may draw `glow`, `grad`, `image` and `three` shapes as well, and may bring a `data.txt` (its models, read as `ctx.data`) and pictures in `images/` (PNG, WebP or JPEG, drawn by file name). GamezPlug's [framework guide](https://github.com/msg2ai/gamezplug/blob/main/framework/README.md) explains them. The card does not pass on taps on the board, typed letters or saved progress: the game must be playable with the arrows and the action button.

The game starts only when the person presses Play, pauses when the chat is out of view, and shows the score and the best score of this card when it ends. Nothing is stored or sent. The checker plays a minute of your game with made-up key presses, starting again after each game over: it must not stop, take more than 5 seconds, or draw anything but the shapes above.

Make your own game: your own name, characters, look and levels. Game mechanics are free to use, but a copy of an existing game's name, characters, art, sounds or levels is not accepted, even under another name.

### 6. Check it and take its pictures

```
npx tsx activities/play.ts community/activities/<id>       # try it in your browser
npx tsx activities/preview.ts community/activities/<id>    # writes the two pictures (--all: every screen, dark and light)
npx tsx activities/check-activity.ts community/activities/<id>
```

The checker reads the files, runs your `walk` and draws every screen, dark and light. It says what is wrong in plain words.

## The rules

1. **Nothing invented.** An activity shows what the business filled in or what a tool returned. A screen that has no value for something leaves it out.
2. **Nothing sent without a yes.** Only `handoff.send` sends a person's details, and `mail.send` an email to them, and only after the card has shown them exactly what goes out and they pressed Send.
3. **Sound and video only on a tap.** Nothing plays by itself.
4. **No sensitive data.** No passwords, card, bank or ID numbers, in a data file or an input.
5. **No code on the server, no network in the card.** Tools name capabilities. Screens and games are pure functions.
6. **Small.** 4 tools, 6 screens, 2 data files, 24,000 characters of `screen.js`, 16,000 of `screen.css`, 200,000 of `game.js` (with its `data.txt` and pictures, for a 3D game).
7. **Made-up samples.** `sample.json` holds no real person and no real business's private data.
8. **Your own work.** A game or screen is not a copy of someone else's game, characters or art.

## Send it in

Open a pull request that adds only `community/activities/<id>/`. The check runs on it automatically. Your work is published under this repository's [MIT License](LICENSE) and credited to the `author` in the file.

## The kit's files

| File                                                                                  | What it is                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [activities/kit.ts](activities/kit.ts)                                                | A local stand-in for the capabilities, in memory. The playground, the pictures and the checker use it.                                                                                                      |
| [activities/runtime.js](activities/runtime.js), [runtime.css](activities/runtime.css) | The reference for how the card draws the ready-made screens and handles taps.                                                                                                                               |
| [activities/game-3d.js](activities/game-3d.js) | How the card paints a 3D game (kit 2.6): the WebGL painter and the flat faces where there is no WebGL. |
| [activities/play.ts](activities/play.ts)                                              | The playground. `--live` reads real websites, `--webhook <address>` sends jobs to yours, `--port` changes the port.                                                                                         |
| [activities/check-activity.ts](activities/check-activity.ts)                          | Every rule on this page, as code.                                                                                                                                                                           |
| [activities/preview.ts](activities/preview.ts)                                        | The pictures.                                                                                                                                                                                               |
| [activities/page-reader.ts](activities/page-reader.ts)                                | The open reference of the reader behind Build mine: what it reads from a home page, what it refuses, and how it shows where each fact came from. Try `npx tsx activities/page-reader.ts https://your-site`. |
