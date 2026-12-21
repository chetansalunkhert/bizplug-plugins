<img src="assets/msg2ai-logo.png" alt="msg2ai" width="160" align="right">

# BizPlug plugins for ChatGPT

Published by **Bart Cant - msg2ai**.

The standard BizPlug plugin for each of 95 industries. A plugin is an MCP (Model Context Protocol) server, hosted by BizPlug, that lets a business's customers ask questions and send orders, bookings or requests from inside ChatGPT. The business confirms every request itself. Customers pay the business directly: a Pay online button after a request opens the business's own payment page (Stripe is the official payment provider; PayPal, Square and other payment pages work too), and the money never passes through BizPlug.

This repository holds the plugin **packages**: what each plugin is called, what its tools do, where its server lives and what data a business provides to get its own copy. It is generated from the BizPlug website's data files on every release, so please do not edit it by hand. It also holds the source files those packages are generated from (see below). The server that answers the tools and all business data are not part of this repository.

## Start here: create a new plugin

Everyone who builds a plugin for BizPlug starts in this repository. First decide which kind yours is:

| Your idea | What you do here |
| --- | --- |
| **A business** that fits one of the 95 industries below (a yoga studio is Fitness & Gyms, a vegan restaurant is Restaurants & Food Service) | Nothing here: the business signs up at https://www.bizplug.ai/portal, picks its industry and gets its own plugin |
| **A new industry**: what its customers do, or the words its plugin needs, fit none of the industries | **One JSON file**, `community/industries/<slug>.json`. No code: the file defines the plugin, and BizPlug serves it. Steps below |
| **Your own MCP server or tool** (open source, or one you host) | A package in `community/plugins/<name>/`: see [CONTRIBUTING.md](CONTRIBUTING.md) |

**A new industry, step by step**

1. **Start the file.** Easiest: the [**industry builder**](https://www.bizplug.ai/industries/new), a form with lists to pick from that checks your file as you fill it in and then opens GitHub with it, ready to commit. Or [**create it in your browser**](https://github.com/msg2ai/bizplug-plugins/new/main?filename=community%2Findustries%2Fmy-industry.json&value=%7B%0A%20%20%22%24schema%22%3A%20%22https%3A%2F%2Fraw.githubusercontent.com%2Fmsg2ai%2Fbizplug-plugins%2Fmain%2Findustries%2Findustry.schema.json%22%2C%0A%20%20%22slug%22%3A%20%22my-industry%22%2C%0A%20%20%22name%22%3A%20%22My%20Industry%22%2C%0A%20%20%22group%22%3A%20%22Retail%20%26%20food%22%2C%0A%20%20%22engine%22%3A%20%22appt%22%2C%0A%20%20%22title%22%3A%20%22What%20the%20plugin%20mainly%20does%22%2C%0A%20%20%22tools%22%3A%20%7B%0A%20%20%20%20%22lookup%22%3A%20%22find_open_times%22%2C%0A%20%20%20%20%22request%22%3A%20%22request_a_booking%22%2C%0A%20%20%20%20%22status%22%3A%20%22get_booking_status%22%0A%20%20%7D%2C%0A%20%20%22noun%22%3A%20%22booking%22%2C%0A%20%20%22ask%22%3A%20%22A%20question%20a%20customer%20would%20ask%3F%22%2C%0A%20%20%22covers%22%3A%20%22what%20customers%20ask%20about%2C%20such%20as%20services%2C%20prices%20and%20opening%20hours%22%2C%0A%20%20%22example%22%3A%20%7B%0A%20%20%20%20%22business%22%3A%20%22A%20made-up%20business%22%2C%0A%20%20%20%20%22item%22%3A%20%22One%20thing%20it%20offers%22%2C%0A%20%20%20%20%22price%22%3A%20%2220.00%22%0A%20%20%7D%2C%0A%20%20%22author%22%3A%20%22Your%20name%20or%20company%22%2C%0A%20%20%22github%22%3A%20%22your-github-username%22%0A%7D%0A): GitHub opens its editor with a starter file, makes your own copy of this repository (a fork) and, when you commit, offers to open the pull request. Or, with Git and Node.js, fork, clone, and copy [`industries/example.json`](industries/example.json). **Want lists to pick from?** Open the file in an editor that reads JSON Schema, such as VS Code or github.dev (press `.` on any page of this repository): every field then offers its allowed values as you type and marks a wrong one, from [`industries/industry.schema.json`](industries/industry.schema.json), which the starter file already points to.
2. **Write what your plugin does.** Pick the engine (what customers mainly do: order, book dates, book a time, ask for a quote, follow a request), name its three tools and the words customers use. Then, optionally, make it richer with no code: switch on existing **options**, define your own searchable **collections** (a shop's bikes for sale), name the menu in your **own words**, and give every business **request forms** (a warranty claim). [`industries/example.json`](industries/example.json), a bike shop, shows collections, own words and request forms; [`community/industries/marinas.json`](community/industries/marinas.json), a marina, also switches on an option. [INDUSTRIES.md](INDUSTRIES.md#add-a-new-industry) explains every field, which ones are required and their limits. The file is named after its `slug`: rename both together.
3. **Open the pull request** against `main`, adding only your file. Its checklist asks which existing industry is closest and why it does not fit.
4. **Read what the checks say.** **Check contributions** runs the same check as `npx tsx industries/check-industry.ts community/industries/<slug>.json` and lists what to fix. **Test industry proposals** builds your industry as a working plugin for a made-up sample business at `https://mcp-test.bizplug.ai/plugin/proposal/<pull request number>` and comments the address on your pull request. Each new commit updates both.
5. **Try your plugin** at that address in ChatGPT (Plugins, then Add) or Claude (a custom connector): ask your customer question, open your lists and forms. A sample business never sends anything.
6. **Merge is the release.** Once the team approves and merges it, your industry is live within minutes: its plugin at `https://mcp.bizplug.ai/plugin/<slug>`, its page on www.bizplug.ai, credited to you, and offered to businesses in the portal. A comment on the pull request says when.

Prefer not to write the file? Describe the industry in the [Propose a new industry](https://github.com/msg2ai/bizplug-plugins/issues/new?template=new-industry.yml) form instead.

## About this repository

- Website: https://www.bizplug.ai
- Every plugin on one page: https://www.bizplug.ai/plugins
- Blog: https://www.bizplug.ai/blog
- Contact: info@bizplug.ai
- Set up, configure and test a plugin: [SETUP.md](SETUP.md)
- Submit your own plugin to the marketplace: [CONTRIBUTING.md](CONTRIBUTING.md)
- Industry plugins, and how to propose a new industry: [INDUSTRIES.md](INDUSTRIES.md)
- Every tool with its inputs, and how to call a plugin yourself: [TOOLS.md](TOOLS.md) ([tools.json](tools.json))
- Card themes, and how to propose one: [THEMES.md](THEMES.md)
- In-progress indicators, what a card shows while it waits, and how to add one: [PROGRESS.md](PROGRESS.md)
- Booking systems: how a booking page's links are written, and how to add a system: [booking-systems/README.md](booking-systems/README.md)
- Menu layouts, with desktop and mobile pictures, and how to code one: [LAYOUTS.md](LAYOUTS.md)
- Activities and games in the card (a poll, a scored check, clips, a timed build; games: Firefly Maze, Cargo Drop, Comet Watch, Property Ladder, Canyon Glide) and the kit to build your own. Hosted plugins run BizPlug's own; contributions are welcome: [ACTIVITIES.md](ACTIVITIES.md)
- Animations for the card, each one a JSON file, and the kit to make your own and put it on a plugin in a menu layout: [ANIMATIONS.md](ANIMATIONS.md)
- Contribute a plugin, a theme, a layout or an industry: [Contribute](#contribute-plugins-themes-layouts-and-industries)
- Skills for AI agents, such as building a business's plugin from its website: [Skills](#skills-for-ai-agents)

## Repository layout

```
README.md            this page: what is here, every plugin, and how to contribute
LICENSE              MIT: everything here, contributions included
SETUP.md             set up, configure and test a plugin
CONTRIBUTING.md      what a valid plugin contains, and how to contribute one
INDUSTRIES.md        what an industry plugin is made of, and how to add a new industry
TOOLS.md             every tool with its inputs, and how to call a plugin yourself; tools.json, the same as data
THEMES.md            the card's colour themes, and how to add one
PROGRESS.md          what a card shows while it waits for an answer, and how to add one
LAYOUTS.md           the card's menu layouts, with pictures, and how to build one
ACTIVITIES.md        things a customer does in the card (a poll, a check, clips, games), and the kit to build one
ANIMATIONS.md        moving pictures for the card, as data, and the kit to make one
plugins/             BizPlug's plugin packages, one folder each (plugins/README.md)
themes/              one JSON file per card theme, check-theme.ts and preview.ts (themes/README.md)
progress/            one JSON file per in-progress indicator, their moving pictures, check-progress.ts and preview.ts
industries/          check-industry.ts, test-industry.ts and an example, for writing and testing a new industry (INDUSTRIES.md)
layouts/             BizPlug's menu layouts, the template, check-layout.ts, preview.ts and sample businesses
integrations/        partner integrations: the stay/1 contract, its OpenAPI file, check-listing.ts and examples (integrations/README.md)
skills/              skills for AI agents, one folder with a SKILL.md each (README: Skills for AI agents)
community/           what collaborators contributed (community/README.md)
  plugins/<name>/      a contributed plugin package
  layouts/<id>/        a contributed menu layout
  industries/<slug>.json   a contributed industry: the file is its source (INDUSTRIES.md)
  integrations/<id>.json   a free, open-source partner integration's listing (integrations/README.md)
source/              the files the packages are generated from, copied from the BizPlug website (read only)
assets/              the publisher's logo, and the step-by-step contribution videos
.github/
  pull_request_template.md   the checklist every pull request starts with
  ISSUE_TEMPLATE/            forms to propose a new industry, or a theme, an indicator or a layout without a pull request
  workflows/                 the checks that run on pull requests, and the one that publishes a merged industry
```

## What is in a package

```
plugins/<industry>/
  README.md                    what the plugin does, its tools and what changed in each version
  plugin.json                  name, description, starter prompts, review test cases, and under extensions["ai.bizplug"] the industry, its engine, every tool with its inputs, and its settings
  mcp.json                     the plugin's MCP server URL (streamable HTTP, no sign-in)
  data/requirements.json       the datasets a business provides, column by column
  data/templates/*.csv         a CSV template per dataset, with an example row
  data/AGENT_INSTRUCTIONS.md   how a person or an AI agent collects and submits that data
```

Every plugin has at least these six tools: a menu (`show_menu`), a look-up, a request, a status check, `get_business_info` and `get_contact`; options, collections and forms add more ([INDUSTRIES.md](INDUSTRIES.md)). The look-up, request and status tools are named for the industry, for example `get_menu`, `place_pickup_order` and `get_order_status` for Coffee Shops & Cafes. Chambers of Commerce & Business Associations, Startup Directories, Coworking & Offices, School Clubs, Startup Ecosystem Hubs have one more, `find_members`, which finds the member businesses a business has published; a person contacts a member directly. Coworking & Offices also has `get_visit_options`, `book_tour` and `request_day_pass`, for tours and day passes at the locations a business has published; the business confirms each one.

## Source

`source/` holds the files the packages are generated from, copied from the BizPlug website. They are here to be read: they import website files that are not published, so they do not build on their own.

```
source/
  plugins.ts                   each plugin's name, description, tools, menu and test cases
  industry-functions.ts        the main function and tool names of each industry
  plugin-data.ts               the datasets and columns a business provides, and the agent instructions
  plugin-examples.ts           the example rows used in the CSV templates
  plugin-addons.ts             what a plugin can be bundled with, and the status of each
  plugin-versions.ts           every plugin version and what changed in it
  widgets/plugin-widget.ts     the card a plugin shows in ChatGPT
  card-themes.ts               the card's colour themes a business can pick, and their checks
  card-progress.ts             the in-progress indicators a business can pick, their checks and how they are drawn
  booking-systems.ts           how each booking system writes its booking links, their checks and the link maker
```

## Try a plugin in ChatGPT

1. In ChatGPT, open Plugins (chatgpt.com/plugins) and press Add.
2. Add a plugin with its MCP server URL from the tables below (no sign-in needed).
3. Start a new chat, pick the plugin and ask "What can this plugin do?"

An industry URL serves every business in that industry, so the assistant asks which business you mean. A business with its own plugin has its own URL: `https://mcp.bizplug.ai/plugin/coffee-shops/<business>`.

## Get a plugin for your business

Sign up at https://www.bizplug.ai/portal, pick your industry and provide the data its package lists, by uploading the CSV files or through the data API. BizPlug publishes the plugin to a test address first and to production when you ask. The plugin is $24.99 a month or $199 a year as standard, for businesses in any country; plan details are confirmed with you before any payment.

## Skills for AI agents

`skills/` holds skills: instructions an AI agent loads when a task calls for them, one folder with a `SKILL.md` each, in the format Claude Code and the Claude apps read.

| Skill | What it does |
| --- | --- |
| [`build-a-bizplug-plugin`](skills/build-a-bizplug-plugin/SKILL.md) | Builds a business's plugin from its own website with the BizPlug CLI (`@bizplug/cli`): picks the industry, writes the files its package lists, sends them to your account, checks them, and asks you before any deploy request. |

To use one in Claude Code, copy its folder into `.claude/skills/` in your project, or `~/.claude/skills/` for every project. Each skill needs only what it names, here Node.js and a BizPlug account.

## Contribute: plugins, themes, layouts and industries

Collaborators can add five kinds of work to this repository with a pull request:

| What | Add in your pull request | Check before you open it | Once merged |
| --- | --- | --- | --- |
| A **card theme** (five colours) | `themes/<id>.json` ([themes/README.md](themes/README.md), [THEMES.md](THEMES.md)) | `npx tsx themes/check-theme.ts themes/<id>.json` | Listed in the [BizPlug marketplace](https://www.bizplug.ai/marketplace) within about fifteen minutes; offered on every business's plugin when featured, otherwise once a business adds it |
| An **in-progress indicator** (what a card shows while it waits) | `progress/<id>.json` ([PROGRESS.md](PROGRESS.md)) | `npx tsx progress/check-progress.ts progress/<id>.json` | Offered on every business's Look tab within about ten minutes, credited to you |
| A **menu layout** (how the card's menu is drawn) | `community/layouts/<id>/` ([LAYOUTS.md](LAYOUTS.md)) | `npx tsx layouts/check-layout.ts community/layouts/<id>` | Listed in the [BizPlug marketplace](https://www.bizplug.ai/marketplace) within about fifteen minutes, with you as its author; offered on every business's plugin when featured, otherwise once a business adds it |
| A **plugin** (an MCP server of your own) | `community/plugins/<name>/` ([CONTRIBUTING.md](CONTRIBUTING.md)) | It works in ChatGPT, added under Plugins ([SETUP.md](SETUP.md#setup)) | Listed in the [BizPlug marketplace](https://www.bizplug.ai/marketplace) within about fifteen minutes; a business that adds it asks the BizPlug team to set it up with its plugin |
| A **new industry** (an industry plugin on one of the engines) | `community/industries/<slug>.json` ([INDUSTRIES.md](INDUSTRIES.md#add-a-new-industry)) | `npx tsx industries/check-industry.ts community/industries/<slug>.json`; once the pull request is open, a workflow previews it on the test server and comments the results of `industries/test-industry.ts` | The file is the industry: the website is built again with it, and its plugin, its page and its place in the portal go live with that build. Its package appears in `plugins/<slug>/` with this repository's next update |

The **Check contributions**, **Check card themes** and **Check in-progress indicators** workflows run the checks on every pull request.

Step-by-step videos, with every command and what it prints:

- [Add a card theme to BizPlug, step by step](https://www.bizplug.ai/how-to/developers/add-theme-layout-industry#add-a-card-theme) (1:04)
- [Add a menu layout to BizPlug, step by step](https://www.bizplug.ai/how-to/developers/add-theme-layout-industry#add-a-menu-layout) (1:20)
- [Add a new industry to BizPlug, step by step](https://www.bizplug.ai/how-to/developers/add-theme-layout-industry#add-a-new-industry) (1:31)

### How to open a pull request

1. Fork https://github.com/msg2ai/bizplug-plugins and create a branch, for example `theme/harbour`, `progress/lighthouse`, `layout/magazine`, `industry/bicycle-shops` or `plugin/acme-bookings`.
2. Add only the files of your contribution, in the folder the table names. Everything else is generated from the BizPlug website on every release (the packages in `plugins/`, `layouts/`, `source/` and the pages at the top), so a change there would be overwritten; the checks fail a pull request that changes it.
3. Run the check for your kind of contribution and fix what it reports.
4. Open a pull request against `main`. Its description starts with a checklist ([`.github/pull_request_template.md`](.github/pull_request_template.md)): keep the part for your kind of contribution, paste the check's output, and, for a theme or a layout, add a screenshot (an industry needs none: its pull request gets a working preview).
5. The checks run on the pull request, and the BizPlug team reviews it: on real cards, in dark and light mode, for a theme or a layout, in ChatGPT for a plugin, and on its preview for an industry. Changes are asked for in the pull request.
6. Once approved, it is merged into `main` and stays in this repository, credited to you, through every release.

On your first pull request to this repository, GitHub may wait for a maintainer to approve running the checks (it says so on the pull request). They run as soon as someone on the team approves them.

Not sure which engine a new industry needs? Use the [Propose a new industry](https://github.com/msg2ai/bizplug-plugins/issues/new?template=new-industry.yml) form instead, and the team works it out with you.

By opening a pull request you agree that your contribution is published under this repository's [MIT License](LICENSE).

Not on GitHub? Use the forms instead: [Propose a card theme](https://github.com/msg2ai/bizplug-plugins/issues/new?template=card-theme.yml), [Propose a menu layout](https://github.com/msg2ai/bizplug-plugins/issues/new?template=menu-layout.yml), or https://www.bizplug.ai/marketplace#submit for a plugin. Questions: info@bizplug.ai.

## Version 0.170.0

All 95 plugins share one version. What changed in each:

- **0.170.0** (20 December 2026): What your card shows while it waits for an answer now stands out over photos.
- **0.169.0** (20 December 2026): Full screen on a phone: the end of your card is no longer hidden under ChatGPT's message box, and it scrolls by a swipe.
- **0.168.0** (20 December 2026): Full screen on a phone: your card scrolls in full screen, and opens in full screen in ChatGPT's Android app too.
- **0.167.0** (20 December 2026): On a phone in ChatGPT your card opens in full screen, and ChatGPT's answers show over it.
- **0.166.0** (20 December 2026): Choose what your card shows while it is working: nine in-progress indicators, in your card's colours.
- **0.165.0** (20 December 2026): A tap on the banner at the top of every screen takes your customers back to your front page.
- **0.164.0** (20 December 2026): Your banner can stay at the top of every screen of your card, not only above its menu.
- **0.163.0** (20 December 2026): Games: the card can play real 3D games, with light, shadows and models.
- **0.162.0** (20 December 2026): Newsletter brief: your latest issues as photo stories, with a pick for each kind of reader, a reading list built by swiping and your next deadline counted down.
- **0.161.0** (20 December 2026): A tap on one of your services, where your card tells about your business, asks about that service in the chat.
- **0.160.0** (20 December 2026): Vacation rentals: the first calendar shows no prices whenever you have more than one home, even when only one of them suits the guest's party.
- **0.159.0** (19 December 2026): Your scrolling icons can be one of your own lists, such as your startups: every entry you published, in order, with its picture, and a tap opens it in the card.
- **0.158.0** (19 December 2026): Real estate outside the United States and Canada: viewings and agents in place of showings and Realtors, and questions that ask for local sources.
- **0.157.0** (18 December 2026): Vacation rentals: with several homes, the first calendar shows which nights are free and no prices. Each home's own calendar keeps its prices.
- **0.156.0** (18 December 2026): All property listings shows each home as a clear listing: a strip of key facts, a short lead with Read more, and a What this place offers list.
- **0.155.0** (17 December 2026): Plan my stay places every pick a guest saved before it fills the rest of the plan, and marks it as saved.
- **0.154.0** (17 December 2026): Event guides: a session's page in the card shows more that you write about it, up to three questions visitors can ask with one tap, and, for the sessions you choose, your slides on the full screen.
- **0.153.0** (17 December 2026): Events: your scrolling icons can be your own sponsors, every one you published, in order, with its logo and website.
- **0.152.0** (17 December 2026): The area guide shows What's on only when you list local events, and says there are none only after a guest searches by date.
- **0.151.0** (17 December 2026): Booking sites: pick your booking system, give each home's id, and guests choose add-ons before they book online.
- **0.150.0** (16 December 2026): Vacation rentals: one calendar for all your homes, then each free home with its own calendar, prices and booking button.
- **0.149.0** (16 December 2026): Vacation rentals: one guest picker, a plan made from the home your guest chose, homes by best fit, and a fuller booking request.
- **0.148.0** (16 December 2026): Market outlook shows the source's logo and links to each market's page there.
- **0.147.0** (16 December 2026): Scrolling icons and a presentation on your card's menu: turn your buttons or your partners' logos into a moving row, and upload a PDF to show as slides on the full screen.
- **0.146.0** (16 December 2026): BizPlug's own microphone test, to see where ChatGPT and Claude let a card hear a customer. Nothing changes in your plugin.
- **0.145.0** (16 December 2026): Watch and listen plays live streams, and videos from Vimeo, Mux and your own address, next to YouTube.
- **0.143.0** (16 December 2026): A Market outlook activity: your card can show what prediction markets expect on up to 4 questions you choose.
- **0.142.0** (16 December 2026): The area guide's What's on dates start from today, and an end date before the start date is caught before the search.
- **0.141.0** (16 December 2026): Check availability & book opens the booking screen on the home your guest chose, with its prices for their dates and the request button in view.
- **0.140.0** (15 December 2026): Activities and games you turn on later open from the card's menu in ChatGPT and Claude without adding the plugin again.
- **0.139.0** (15 December 2026): Games: GamezPlug's game kit in the card, and Canyon Glide, a 3D flight through 45 gates.
- **0.138.0** (15 December 2026): Event guide: Agenda, Speakers and Sponsors pages can say Coming Soon before your programme is published.
- **0.137.0** (14 December 2026): Default Forms: change the words of the options your plugin comes with, switch off the ones you do not use, and change Make a reservation or Leave a review to fit your business.
- **0.136.0** (14 December 2026): Area guide: a topic's picture shows on its tile, not only once the topic is opened.
- **0.135.0** (13 December 2026): Social media: each network to follow is a large button with its colour, its name and its address.
- **0.134.0** (13 December 2026): A video or virtual tour of a bookable item opens in a popup inside the card, instead of in the browser.
- **0.133.0** (13 December 2026): Real estate: the questions for the assistant are a highlighted panel on a home's page, above the showing times, with a box for the customer's own question.
- **0.132.0** (13 December 2026): Real estate: a Leads page in the portal lists the people who sent a request, with what they looked at and asked.
- **0.131.0** (13 December 2026): A request can carry what the customer asked and opened in the card, so the business knows what they care about.
- **0.130.0** (13 December 2026): Each thing that can be booked has its own page in the card: its photos, its facts, a tour, its open times and questions for the assistant.
- **0.129.0** (12 December 2026): What can be booked shows as picture cards: the photo on top, the details under it.
- **0.128.0** (12 December 2026): A real estate plugin names its menu for homes: Homes and showing times, and Connect with the Realtor.
- **0.127.0** (11 December 2026): Games in the card: a maze chase, a falling-crates puzzle and a space shooter, from the open-source activities kit.
- **0.126.0** (11 December 2026): The 3-minute challenge: your website read, your plugin started on its test address with your services and questions, and checked in ChatGPT, against the clock.
- **0.125.0** (11 December 2026): The challenges run by themselves: Build mine saves a finished build under its code, and Step by step starts its timer and ticks the steps done in the portal.
- **0.124.0** (11 December 2026): Orders through an integration can be finished on the business's own checkout page, with a link the plugin gives.
- **0.123.0** (11 December 2026): Build mine: a preview card with the standard buttons, the next steps by email, and a code that starts the plugin in the portal.
- **0.122.0** (11 December 2026): Activities in the card: a poll, a check with a score, your clips, a build against the clock and a list of steps.
- **0.121.0** (11 December 2026): Vacation rentals get All property listings, and a booking code for every home.
- **0.119.0** (10 December 2026): The Traction Dashboard counts an events list's buttons, Details and the menu's buttons.
- **0.118.0** (10 December 2026): A calendar that opens on its events list shows its chosen menu layout on top, with the events underneath.
- **0.117.0** (10 December 2026): In an events list, a category and a search no longer narrow each other into nothing, and Close always closes an event's panel.
- **0.115.0** (10 December 2026): An events calendar opens on the next 30 days, under a header with the dates and how many events.
- **0.114.0** (10 December 2026): After Ask for more on an event, the card says to scroll down to the answer in the chat.
- **0.113.0** (10 December 2026): A plugin that lists events with fixed dates opens on its events list, with the other options as small buttons above it.
- **0.112.0** (9 December 2026): A plugin that lists events with fixed dates shows its events on the menu.
- **0.111.0** (9 December 2026): An ask bar on the Showcase and Grand Hotel layouts: a question typed under the pictures is sent to the chat.
- **0.110.0** (9 December 2026): A plugin that lists events with fixed dates opens on its events list.
- **0.109.0** (9 December 2026): An events calendar with pictures shows each event as a wide row, with the months to step through.
- **0.108.0** (9 December 2026): A plugin that lists events with fixed dates names its contact option Contact the organiser.
- **0.107.0** (9 December 2026): A vacation rental's plugin names its contact option Contact the property manager.
- **0.106.0** (9 December 2026): Pictures on the booking screen: each home or room shows its own photo once a guest has chosen dates.
- **0.105.0** (9 December 2026): Your own booking site: guests who choose a home and dates in your plugin book and pay on the site where you already take bookings.
- **0.104.0** (9 December 2026): Booking codes for the house guide: give each booking a code, and the guide opens only with it, on the home that guest booked.
- **0.103.0** (8 December 2026): Events with pictures: give your events their own pictures and your events calendar becomes one scrolling list of picture cards.
- **0.102.0** (8 December 2026): Partner integrations for table reservations: a restaurant's reservation request checks the open times in its own reservation system and is sent there.
- **0.101.0** (7 December 2026): Partner integrations for quotes, tours and tickets, rentals and memberships: the plugin reads the business's own system and sends requests and bookings there.
- **0.100.0** (6 December 2026): Partner integrations for appointments: an appointment plugin reads its services and real open times from the business's own scheduling system and makes the appointment there.
- **0.99.0** (6 December 2026): Partner integrations for menus and shops: an order plugin reads its menu or catalog from the business's own system, prices the basket with that system's signed quote and sends the order there.
- **0.98.0** (5 December 2026): Plan a meal moves to the chat: the option asks ChatGPT or Claude, which plans the meal course by course from the restaurant's published menu and prices.
- **0.97.0** (5 December 2026): Plan a meal: a restaurant's guests say how many they are, their budget and what to avoid, and get a menu course by course from the restaurant's own dishes and prices.
- **0.96.0** (5 December 2026): The menu has a search box: what a customer types narrows the buttons, and Ask hands the words to the assistant, which finds or fills the right thing.
- **0.95.0** (4 December 2026): Coffee shops and bakeries can publish a menu to read: their dishes and drinks, by section, with photos and prices, under a Menu option on the card.
- **0.94.0** (4 December 2026): The card's own words can be offered in Filipino as well, next to the 15 languages it already speaks.
- **0.93.0** (4 December 2026): Assign a form to your requests: the request option on your card opens that form, and every such request is sent with it — one form per kind, you choose.
- **0.92.0** (4 December 2026): Your own forms come up wherever a request does: the assistant sends the form that fits instead of the general request, and the request screen in your card lists your forms.
- **0.91.0** (3 December 2026): A show or conference names its contact option Contact the organiser.
- **0.90.0** (3 December 2026): Restaurants: a Make a reservation button that opens your OpenTable or other booking page, your own form, or BizPlug's reservation form.
- **0.89.0** (3 December 2026): Appointments in pictures: med spas, gyms, salons, clinics and every business that takes appointments can show each treatment, class or service with its own photo.
- **0.88.0** (3 December 2026): A menu of dishes to read: a hotel's room service menu, or a restaurant's menu without ordering, with photos. And your own photos on your local picks and area guide.
- **0.87.0** (3 December 2026): The Grand Hotel layout now styles every screen of your card, not only the menu: your guide, rooms, calendar and forms.
- **0.86.0** (3 December 2026): Your guide in pictures: a photo on an entry is shown as a picture card, and each section can open with its own photo.
- **0.85.0** (3 December 2026): A picture for each button of your menu, set on the Look tab, and the Pictures layout that shows every button as its photo.
- **0.84.0** (2 December 2026): Events: Who should I meet, Add to calendar on every session with your event's time zone, and, with your msg2ai account, meeting requests to exhibitors and attendees and My calendar.
- **0.83.0** (2 December 2026): A hotel's plugin names its contact option Contact the concierge.
- **0.82.0** (2 December 2026): Turkish as a card language, next to the fourteen languages a card could already offer besides English.
- **0.81.0** (2 December 2026): Pickup orders and stays by the night can be finished with your business on WhatsApp, set up by you: through your msg2ai assistant with your own API key, or as a message to your own number.
- **0.80.0** (1 December 2026): A plugin that reads its rooms or homes from a property management system (PMS) names that system when it says where the open nights and the signed price come from.
- **0.79.0** (1 December 2026): Your plugin's tools and menu in your industry's own words: reservations for shops, tickets for parks and museums, consultations for law and tax firms, service visits for trades, and more.
- **0.78.0** (1 December 2026): Your plugin's tools and menu in your industry's own words: date holds for venues, consultations for wedding services, quotes from a licensed agent for insurance, fees for crypto services, plans for telecoms.
- **0.77.0** (1 December 2026): Your rooms or homes, open nights and prices straight from your booking system, through a partner integration you connect.
- **0.76.0** (30 November 2026): The industry-wide plugins support every card language, for businesses that offer it.
- **0.75.0** (30 November 2026): Notices at the top of your card (a closing date, a new shop opening) that a customer can close, and your own footer under the menu: a line of text, links and a picture.
- **0.74.0** (30 November 2026): Your WhatsApp survey in the chat: a customer asks for it with their own number and agrees, and your WA Surveys account sends it to their WhatsApp.
- **0.73.0** (30 November 2026): Reviews for restaurants: customers rate their visit or order from 1 to 5 stars and leave a review, sent to the restaurant's own channels.
- **0.72.0** (30 November 2026): A ranked shortlist for a startup list: the startups ranked against an investor's thesis and priorities, with why, and first messages to several founders at once.
- **0.71.0** (30 November 2026): Long lists page by page: a member or club list shows 15 at a time with Show more, and each can link its Instagram.
- **0.70.0** (29 November 2026): Your own tables: customers find, add, change and delete records in your Supabase or Convex database, each only their own.
- **0.69.0** (29 November 2026): Your own words for your list: an industry can call its members clubs, associations or whatever they are.
- **0.67.0** (29 November 2026): Check before sending: a request is sent only after the customer has seen their details and said yes.
- **0.66.0** (28 November 2026): A question sent from the card to the chat scrolls the chat to it, and the card says the answer is below it.
- **0.65.0** (28 November 2026): The concierge speaks your industry's words: a marina's picks and its berths, not a host's and homes.
- **0.64.0** (28 November 2026): Industry forms: request forms your industry gives every business, such as a warranty claim, sent to your own inbox.
- **0.63.0** (28 November 2026): Industry words: an industry's menu speaks its own language, with its own titles and rules.
- **0.62.0** (28 November 2026): Collections: searchable lists an industry defines, such as climbing routes or recipes, each with its own data file and card screen.
- **0.61.0** (28 November 2026): Vacation rentals: the booking screen speaks of homes and the host, not rooms and the hotel.
- **0.60.0** (27 November 2026): A plugin can offer Claude a shorter list of tools than ChatGPT, at the same address.
- **0.59.0** (27 November 2026): My registration: attendees can add their LinkedIn profile, which, with their agreement, is looked up and sent to your CRM.
- **0.58.0** (27 November 2026): Events: attendees can open and correct their own registration from the card, after a code sent to their email.
- **0.57.0** (27 November 2026): Events: on a computer, a speaker or an agenda session opens in a panel beside the list, with its details, as exhibitors already do.
- **0.56.0** (26 November 2026): Events: connect your Humanitix account, and your plugin shows your upcoming Humanitix events and tickets with the page to buy them.
- **0.55.0** (26 November 2026): Events with Ticket Tailor: a Tickets button in the card, with each event's tickets and a Buy tickets button.
- **0.54.0** (26 November 2026): Events: connect your Ticket Tailor box office, and your plugin shows your upcoming events and tickets with the link to buy them.
- **0.53.0** (25 November 2026): Tool descriptions say only what each tool does; how to use them is in the plugin's instructions, as Claude's connector directory asks.
- **0.52.0** (25 November 2026): Every tool's title is also in its annotations, as Claude's connector directory asks.
- **0.51.0** (25 November 2026): Vacation rentals: name your local picks yourself, such as "Harrison's Suggestions", in place of Explore the area.
- **0.50.0** (25 November 2026): Tour operators and DMCs: trips day by day in the card, with a picture per day, each day opening on its flights, hotels and activities by the hour; My trip by code; and a proposal's price breakdown.
- **0.49.0** (25 November 2026): Ask ChatGPT from the card without losing it: the question is answered in the chat, the card floats beside the answer on a computer, and the menu opens full screen.
- **0.48.0** (25 November 2026): Vacation rentals: a concierge in the card. The host's local picks, an area guide with events on the guest's dates, a house guide, Which home fits, Plan my stay with the price for the dates, and Continue on WhatsApp.
- **0.47.0** (24 November 2026): Direct offers in the card: Price for your dates, the host's offer as a screen, and Book & pay on the host's own website.
- **0.46.0** (24 November 2026): Direct offers: a rental or hotel whose own website publishes signed offers by the Vacation Rental Protocol is quoted from its site, with the exact total, the terms and its own booking link.
- **0.45.0** (23 November 2026): Member, exhibitor and sponsor lists as a grid of tiles with logo, name and category.
- **0.44.0** (23 November 2026): A Featured row above the events calendar: the events you pick, as large cards to swipe through.
- **0.43.0** (23 November 2026): On a computer, an event, a member or an exhibitor opens in a panel beside its list, with its links and Ask for more.
- **0.42.0** (23 November 2026): An events calendar: events with fixed dates, month by month, with categories, search and each event's own links.
- **0.41.0** (23 November 2026): Book on WhatsApp for more than hotel nights: bookings by the day or for one date, and activities next to rooms.
- **0.40.0** (22 November 2026): Checkout for AI agents: an agent acting for a customer can take them to your own checkout, where the customer approves and pays.
- **0.39.0** (22 November 2026): More card languages: Hindi, Spanish, French, Bengali, Portuguese, Russian, Indonesian, Urdu, German, Italian and Dutch, next to Arabic, Korean and Japanese.
- **0.38.0** (22 November 2026): Card languages: the card can be switched to Arabic, Korean or Japanese, with the business's own translations of its data.
- **0.37.0** (21 November 2026): Delivery fees: an order plugin adds the business's published delivery fee to a delivery order's total and checkout.
- **0.36.0** (21 November 2026): Your forms come first: when a customer wants to do what one of your forms is for, the assistant opens that form instead of sending you a request.
- **0.35.0** (21 November 2026): YouTube videos play inside the card: tap a video in Social media and it plays there, with YouTube Shorts shown upright.
- **0.34.0** (21 November 2026): Agent mode: other companies' AI agents can use your plugin without a card, and must show the customer a preview before a request is sent.
- **0.33.0** (21 November 2026): Your own forms: build short forms in the portal, and customers fill them in on your card or ask the assistant to.
- **0.32.0** (20 November 2026): Forms: your own forms in Google Forms, Microsoft Forms, Typeform, Jotform, Tally and other tools, offered at the right moment and opened with what the customer already said filled in.
- **0.31.0** (20 November 2026): Menu layouts: choose how your card's menu is organised, from the Ask bar, App and Story layouts or one from the open-source layout directory.
- **0.30.0** (20 November 2026): Social media on the card: the business's latest posts with their pictures, from its feeds and the posts it pins, and where to follow it.
- **0.29.0** (20 November 2026): The booking calendar for car rental, tickets, desks and venues, with prices that change by day.
- **0.28.0** (20 November 2026): Event guides: exhibitor and sponsor logos, and a More about panel for each company with Ask ChatGPT for more.
- **0.27.0** (20 November 2026): Hotels: a booking screen with a calendar of free nights, adults, children and rooms, room cards with nightly prices, the hotel's policies, and a booking button on each room.
- **0.26.0** (20 November 2026): Member details: each member's address, LinkedIn page and a More about panel, with Ask ChatGPT for more.
- **0.25.0** (20 November 2026): Showcase: the business's logo on its card, member logos, and committees, the newsletter, and news and events on their own screens.
- **0.24.0** (20 November 2026): Password sign-in: parts of a plugin that only the people on the business's own list can use, after they sign in with an email and password.
- **0.23.0** (20 November 2026): The card also shows in Claude: the menu, the forms and the results are drawn there as they are in ChatGPT.
- **0.22.0** (20 November 2026): Coworking & Offices: Book a tour and Day pass at the business's own locations, continued with the business's WhatsApp assistant when it has one.
- **0.21.0** (20 November 2026): Card banner: a business's own wide picture at the top of its card's menu. Member messages: on a member list, the card drafts a first message to a member, sent from the person's own email or WhatsApp.
- **0.20.0** (19 November 2026): Send from the account menu: a record's screen can open the customer's own mail app or WhatsApp with a text from it filled in, such as a follow-up draft.
- **0.19.0** (19 November 2026): Account menu: the account tools of a business's own server get buttons in the card, with a form or a list for each, so signed-in customers tap instead of typing.
- **0.18.0** (19 November 2026): Event guide: an Events & Conferences plugin for a show or conference answers with its agenda, speakers, exhibitors and sponsors, and sends exhibiting, sponsoring and visiting enquiries.
- **0.17.0** (19 November 2026): Account tools: a business that runs its own MCP server can offer its tools in its plugin, so signed-in customers work in their own account from ChatGPT.
- **0.16.0** (19 November 2026): Customer sign-in with Clerk: a business that runs its own Clerk application can make its plugin answer only its signed-in customers or members.
- **0.15.0** (18 November 2026): Software & SaaS plugins get a menu made for software (Features, Pricing, Help & guides, Support, Book a demo), and every business's plugin describes only the business to ChatGPT.
- **0.14.0** (18 November 2026): A business's plugin shows its full name in ChatGPT, the business's name with what it is, and its own logo as the plugin's icon.
- **0.13.0** (18 November 2026): A pay step in the card after a request with checkout: the total, a Pay now button to the business's own checkout page, and an I've paid button that checks the payment.
- **0.12.0** (17 November 2026): Coworking & Offices: a business can publish its member businesses, so people can find a member by name, kind of business or what they need or offer, and contact it directly.
- **0.11.0** (17 November 2026): Every tool states whether it only reads, whether its action can be taken back and whether it reaches outside the business's own data, as ChatGPT's plugin directory requires.
- **0.10.0** (17 November 2026): The plugin introduces itself to ChatGPT and other clients with a description and a website, and BizPlug's industry-wide plugins with the BizPlug logo, privacy policy, terms and support contact.
- **0.9.0** (16 November 2026): Checkout on the business's own Stripe or Checkout.com account, when it has connected one: customers pay for an order or booking right after the request, and the status check asks the provider whether it was paid.
- **0.8.0** (16 November 2026): Clear answers on how to pay: the business's own payment page when it has one, offered whenever a customer asks, and payment never taken in the chat.
- **0.7.0** (16 November 2026): The business's own buttons (WhatsApp, booking, directions, reviews, social media) on the menu card and next to availability, with presses counted for the business.
- **0.6.0** (16 November 2026): Buttons to the business's own pages, when it has saved them in the portal: a payment page after a sent request, and its booking page, directions and review page with its contact details.
- **0.5.0** (16 November 2026): A WhatsApp button to the business's own number, with its contact details and after a sent request, when the business has saved its number in the portal.
- **0.4.0** (16 November 2026): Browsing by tapping in the card: quick options on each form, search and category filters on a list, an item or option on its own screen with Back, the business's published questions and answers, and choosing the business on an industry-wide plugin.
- **0.3.0** (16 November 2026): Results show inside the card (prices, availability, open times, estimates and statuses), and a request can be sent straight from a result.
- **0.2.0** (16 November 2026): A menu card in ChatGPT, with a button and a short form for each thing a customer can do.
- **0.1.0** (15 November 2026): The plugin's tools for the industry, answers from the business's own information, and a text menu of what it can do.

A business's plugin in production stays on the version it was published with until the business upgrades it. Each publish to test runs the latest version.

## Plugins on the platform

The plugins BizPlug serves besides the industry plugins, newest first, as on https://www.bizplug.ai/plugins. The startup directories have their package in `plugins/`; the others are built from a business's own profile. Names belong to their owners and show whose published information a plugin is built on; BizPlug is not affiliated with or endorsed by them, except msg2ai, the company behind BizPlug, and the plugins listed under msg2ai. Businesses that list their own plugin from the portal are on the website only.

| Plugin | Kind | Added | What it does | MCP server URL |
| --- | --- | --- | --- | --- |
| Rethink Labs | msg2ai | 2026-11-18 | AI and blockchain consulting for businesses. Ask about the services and book an AI discovery call. | `https://mcp.bizplug.ai/plugin/consulting/rethink-labs` |
| msg2ai | msg2ai | 2026-11-18 | AI messaging for hotels, vacation rentals and events: AI Ambassador, ChatGPT apps and WhatsApp concierges. | `https://mcp.bizplug.ai/plugin/consulting/msg2ai` |
| AI Ambassador | msg2ai | 2026-11-18 | An AI assistant that answers guests and attendees around the clock on WhatsApp, SMS and RCS. | `https://mcp.bizplug.ai/plugin/consulting/ai-ambassador` |
| ActionNotes.ai | msg2ai | 2026-11-18 | AI note-taking for conferences: contacts, conversations and commitments, with follow-ups. | `https://mcp.bizplug.ai/plugin/consulting/actionnotes` |
| Doha Metro Guide | City guide | 2026-11-15 | Plan Doha Metro journeys and find what to see and do near each station. | `https://mcp.bizplug.ai/plugin/public-transit/doha-metro` |
| [gener8tor Charlotte Startups for Investors](plugins/gener8tor-charlotte) | Startup directory | 2026-11-15 | Find the gBETA Charlotte startups that match your investment thesis. | `https://mcp.bizplug.ai/plugin/startups/gener8tor-charlotte` |
| [Web Summit Qatar Startups for Investors](plugins/websummit-qatar) | Startup directory | 2026-11-14 | Find Web Summit Qatar 2026 startups that match your investment thesis. | `https://mcp.bizplug.ai/plugin/startups/websummit-qatar` |

## The 95 industry plugins

The standard plugin of each industry, as on https://www.bizplug.ai/plugins/industries. A business gets its own copy, built from its profile.

### Business essentials

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [Events & Conferences](plugins/events) | Venue availability, pricing and date holds | `https://mcp.bizplug.ai/plugin/events` |
| [Hospitality & Hotels](plugins/hospitality) | Room availability, rates and booking requests | `https://mcp.bizplug.ai/plugin/hospitality` |
| [Marketing Agencies](plugins/agencies) | Book a strategy call | `https://mcp.bizplug.ai/plugin/agencies` |
| [Nonprofits & Charities](plugins/nonprofits) | Volunteer and donation requests | `https://mcp.bizplug.ai/plugin/nonprofits` |
| [SaaS & Software](plugins/saas) | Book a product demo | `https://mcp.bizplug.ai/plugin/saas` |
| [Consulting & Professional Services](plugins/consulting) | Book a discovery call | `https://mcp.bizplug.ai/plugin/consulting` |

### Retail & food

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [Retail & E-commerce](plugins/retail) | Product search and reserve in store | `https://mcp.bizplug.ai/plugin/retail` |
| [Restaurants & Food Service](plugins/restaurants) | Order ahead and takeaway | `https://mcp.bizplug.ai/plugin/restaurants` |
| [Coffee Shops & Cafes](plugins/coffee-shops) | Mobile order-ahead for pickup | `https://mcp.bizplug.ai/plugin/coffee-shops` |
| [Bars & Nightlife](plugins/bars-nightlife) | Table and guest-list requests | `https://mcp.bizplug.ai/plugin/bars-nightlife` |
| [Catering & Events](plugins/catering) | Catering price by headcount | `https://mcp.bizplug.ai/plugin/catering` |
| [Food Delivery](plugins/food-delivery) | Delivery orders | `https://mcp.bizplug.ai/plugin/food-delivery` |
| [Meal Kits & Subscriptions](plugins/meal-kits) | Pick a plan and order a weekly box | `https://mcp.bizplug.ai/plugin/meal-kits` |
| [Grocery & Supermarkets](plugins/grocery) | Build a pickup or delivery list | `https://mcp.bizplug.ai/plugin/grocery` |
| [Ghost & Cloud Kitchens](plugins/ghost-kitchens) | Order from a cloud-kitchen brand | `https://mcp.bizplug.ai/plugin/ghost-kitchens` |
| [Fashion & Apparel](plugins/fashion) | Find sizes and reserve for try-on | `https://mcp.bizplug.ai/plugin/fashion` |
| [Electronics & Gadgets](plugins/electronics) | Check stock and reserve a gadget | `https://mcp.bizplug.ai/plugin/electronics` |
| [Furniture & Home Goods](plugins/furniture) | Browse pieces and request an order | `https://mcp.bizplug.ai/plugin/furniture` |
| [Beauty E-commerce](plugins/beauty-ecommerce) | Shop products and place an order | `https://mcp.bizplug.ai/plugin/beauty-ecommerce` |
| [Subscription Boxes](plugins/subscriptions) | Choose a box and start a subscription request | `https://mcp.bizplug.ai/plugin/subscriptions` |
| [Florists & Flower Delivery](plugins/florists) | Bouquets for pickup or delivery | `https://mcp.bizplug.ai/plugin/florists` |
| [Convenience & C-Stores](plugins/convenience-stores) | Reserve items for quick pickup | `https://mcp.bizplug.ai/plugin/convenience-stores` |
| [Bicycle Shops & Repair](plugins/bicycle-shops) | Repair bookings | `https://mcp.bizplug.ai/plugin/bicycle-shops` |
| [Restaurant Reservations](plugins/restaurant-reservations) | Table reservations | `https://mcp.bizplug.ai/plugin/restaurant-reservations` |

### Property & auto

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [Real Estate](plugins/real-estate) | Request property showings | `https://mcp.bizplug.ai/plugin/real-estate` |
| [Local & Home Services](plugins/home-services) | Estimate a local home service | `https://mcp.bizplug.ai/plugin/home-services` |
| [Automotive & Dealerships](plugins/automotive) | Book service and test drives | `https://mcp.bizplug.ai/plugin/automotive` |

### Health & wellness

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [Healthcare & Clinics](plugins/healthcare) | Find and request appointments | `https://mcp.bizplug.ai/plugin/healthcare` |
| [Fitness & Gyms](plugins/fitness) | Book classes, trials and tours | `https://mcp.bizplug.ai/plugin/fitness` |
| [Beauty & Salons](plugins/beauty) | Book salon services with a stylist | `https://mcp.bizplug.ai/plugin/beauty` |
| [Dental Practices](plugins/dental) | Book cleanings, exams and consults | `https://mcp.bizplug.ai/plugin/dental` |
| [Optometry & Eye Care](plugins/optometry) | Book eye exams and fittings | `https://mcp.bizplug.ai/plugin/optometry` |
| [Dermatology & Skin](plugins/dermatology) | Book skin-care visits | `https://mcp.bizplug.ai/plugin/dermatology` |
| [Chiropractic & PT](plugins/chiropractic) | Book adjustments and therapy sessions | `https://mcp.bizplug.ai/plugin/chiropractic` |
| [Mental Health & Therapy](plugins/mental-health) | Request an intake or session | `https://mcp.bizplug.ai/plugin/mental-health` |
| [Veterinary & Pet Care](plugins/veterinary) | Book pet appointments | `https://mcp.bizplug.ai/plugin/veterinary` |
| [Pharmacies](plugins/pharmacy) | Store services and callback requests | `https://mcp.bizplug.ai/plugin/pharmacy` |
| [Med Spas & Aesthetics](plugins/med-spa) | Book aesthetic treatments and consults | `https://mcp.bizplug.ai/plugin/med-spa` |
| [Senior Care & Communities](plugins/senior-care) | Schedule community tours | `https://mcp.bizplug.ai/plugin/senior-care` |
| [Home Health & Hospice](plugins/home-health) | Request a care assessment | `https://mcp.bizplug.ai/plugin/home-health` |

### Community & public

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [Education & Schools](plugins/education) | Book campus visits and info sessions | `https://mcp.bizplug.ai/plugin/education` |
| [Logistics & Delivery](plugins/logistics) | Shipping rate estimate and pickup request | `https://mcp.bizplug.ai/plugin/logistics` |
| [Government & Public Sector](plugins/government) | Service requests and case status | `https://mcp.bizplug.ai/plugin/government` |
| [Utilities & Energy](plugins/utilities) | Outage and service-request status | `https://mcp.bizplug.ai/plugin/utilities` |
| [Telecom & ISPs](plugins/telecom) | Compare plans and request service | `https://mcp.bizplug.ai/plugin/telecom` |
| [Religious Organizations](plugins/religious-orgs) | RSVP to services and events, book pastoral time | `https://mcp.bizplug.ai/plugin/religious-orgs` |
| [Membership Associations](plugins/associations) | Membership applications and renewals | `https://mcp.bizplug.ai/plugin/associations` |
| [Childcare & Daycare](plugins/childcare) | Schedule tours and enrollment calls | `https://mcp.bizplug.ai/plugin/childcare` |
| [Tutoring & Test Prep](plugins/tutoring) | Book tutoring sessions and prep trials | `https://mcp.bizplug.ai/plugin/tutoring` |
| [Universities & Colleges](plugins/universities) | Book campus tours and advising | `https://mcp.bizplug.ai/plugin/universities` |
| [Political Campaigns & Advocacy](plugins/political-campaigns) | Volunteer and event sign-ups | `https://mcp.bizplug.ai/plugin/political-campaigns` |
| [Public Transit & Mobility](plugins/public-transit) | Service alerts and issue reports | `https://mcp.bizplug.ai/plugin/public-transit` |
| [Coworking & Offices](plugins/coworking) | Desk and office availability and rates | `https://mcp.bizplug.ai/plugin/coworking` |
| [Newsletters & Publications](plugins/newsletters) | Read, search and act on a newsletter | `https://mcp.bizplug.ai/plugin/newsletters` |
| [School Clubs](plugins/school-clubs) | Find a club and see what is on | `https://mcp.bizplug.ai/plugin/school-clubs` |
| [Startup Ecosystem Hubs](plugins/startup-ecosystem-hubs) | Programs, events and resources for founders | `https://mcp.bizplug.ai/plugin/startup-ecosystem-hubs` |

### Travel & leisure

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [Travel & Tourism](plugins/travel) | Tour and trip availability with price per traveller | `https://mcp.bizplug.ai/plugin/travel` |
| [Airlines](plugins/airlines) | Flight status and support requests | `https://mcp.bizplug.ai/plugin/airlines` |
| [Cruise Lines](plugins/cruise-lines) | Sailing availability and cabin pricing | `https://mcp.bizplug.ai/plugin/cruise-lines` |
| [Vacation Rentals](plugins/vacation-rentals) | Home availability, nightly rates and booking | `https://mcp.bizplug.ai/plugin/vacation-rentals` |
| [Tour Operators](plugins/tour-operators) | Tour departures, price per traveller and trips day by day | `https://mcp.bizplug.ai/plugin/tour-operators` |
| [Destination Management Companies](plugins/dmc) | Tailor-made packages with a price breakdown, and proposals day by day | `https://mcp.bizplug.ai/plugin/dmc` |
| [Car Rental](plugins/car-rental) | Vehicle availability and rental price | `https://mcp.bizplug.ai/plugin/car-rental` |
| [Theme Parks & Attractions](plugins/theme-parks) | Ticket availability for a visit date | `https://mcp.bizplug.ai/plugin/theme-parks` |
| [Museums & Galleries](plugins/museums) | Timed tickets and exhibitions | `https://mcp.bizplug.ai/plugin/museums` |
| [Casinos & Gaming](plugins/casinos) | Hotel rooms and show tickets (no wagering) | `https://mcp.bizplug.ai/plugin/casinos` |
| [Sports Teams & Venues](plugins/sports-teams) | Seat availability and ticket requests | `https://mcp.bizplug.ai/plugin/sports-teams` |
| [Wedding & Events Pros](plugins/wedding-services) | Check your date and request a consultation | `https://mcp.bizplug.ai/plugin/wedding-services` |
| [Photography & Creative](plugins/photography) | Book a shoot or consultation | `https://mcp.bizplug.ai/plugin/photography` |
| [Activity Calendar](plugins/activity-calendar) | Activities by date, with places per person | `https://mcp.bizplug.ai/plugin/activity-calendar` |
| [Marinas & Boat Slips](plugins/marinas) | Visitor berths by the night and harbour services | `https://mcp.bizplug.ai/plugin/marinas` |
| [Tourism Bureaus & Destinations](plugins/tourism-bureaus) | Places to stay and things to do, with booking requests | `https://mcp.bizplug.ai/plugin/tourism-bureaus` |

### Finance & B2B

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [Financial Services & Banking](plugins/financial-services) | Book a banker or advisor meeting | `https://mcp.bizplug.ai/plugin/financial-services` |
| [Insurance](plugins/insurance) | Quote request intake | `https://mcp.bizplug.ai/plugin/insurance` |
| [Legal Services](plugins/legal) | Book an initial consultation | `https://mcp.bizplug.ai/plugin/legal` |
| [Lending & Mortgages](plugins/lending) | Book a loan or mortgage consultation | `https://mcp.bizplug.ai/plugin/lending` |
| [Wealth & Investing](plugins/wealth) | Book an intro meeting with an advisor | `https://mcp.bizplug.ai/plugin/wealth` |
| [Crypto & Fintech](plugins/crypto) | Fee estimate and onboarding request | `https://mcp.bizplug.ai/plugin/crypto` |
| [Tax & Accounting](plugins/accounting) | Book a tax or bookkeeping consult | `https://mcp.bizplug.ai/plugin/accounting` |
| [Chambers of Commerce & Business Associations](plugins/chambers) | Chamber information, membership enquiries and member businesses | `https://mcp.bizplug.ai/plugin/chambers` |
| [Startup Directories](plugins/startup-directories) | Startup lists for investors, ranked against a thesis | `https://mcp.bizplug.ai/plugin/startup-directories` |
| [Recruiting & Staffing](plugins/recruiting) | Book an intro call for employers or candidates | `https://mcp.bizplug.ai/plugin/recruiting` |
| [HR & Internal Comms](plugins/hr-comms) | Book a platform demo | `https://mcp.bizplug.ai/plugin/hr-comms` |
| [Cybersecurity](plugins/cybersecurity) | Book a security assessment call | `https://mcp.bizplug.ai/plugin/cybersecurity` |
| [Developer Tools](plugins/dev-tools) | Book a technical demo or onboarding | `https://mcp.bizplug.ai/plugin/dev-tools` |
| [Estate Planning](plugins/estate-planning) | Book an estate planning consultation | `https://mcp.bizplug.ai/plugin/estate-planning` |

### Home & trades

| Industry | What it does | MCP server URL |
| --- | --- | --- |
| [HVAC & Heating/Cooling](plugins/hvac) | Instant estimate and service visit request | `https://mcp.bizplug.ai/plugin/hvac` |
| [Plumbing](plugins/plumbing) | Estimate and book a plumber | `https://mcp.bizplug.ai/plugin/plumbing` |
| [Electricians](plugins/electricians) | Estimate and book an electrician | `https://mcp.bizplug.ai/plugin/electricians` |
| [Cleaning Services](plugins/cleaning) | Price a clean by home size and book | `https://mcp.bizplug.ai/plugin/cleaning` |
| [Landscaping & Lawn](plugins/landscaping) | Estimate lawn and landscape work | `https://mcp.bizplug.ai/plugin/landscaping` |
| [Pest Control](plugins/pest-control) | Estimate treatment and request a visit | `https://mcp.bizplug.ai/plugin/pest-control` |
| [Moving & Storage](plugins/moving-storage) | Moving estimate and storage rates | `https://mcp.bizplug.ai/plugin/moving-storage` |
| [Solar & Clean Energy](plugins/solar) | Rough system estimate and site survey request | `https://mcp.bizplug.ai/plugin/solar` |
| [Property Management](plugins/property-management) | Maintenance requests and status | `https://mcp.bizplug.ai/plugin/property-management` |

---

Published by Bart Cant - msg2ai under the [MIT License](LICENSE). BizPlug is built and run by msg2ai (https://msg2.ai) and is not affiliated with OpenAI. ChatGPT is a trademark of OpenAI.
