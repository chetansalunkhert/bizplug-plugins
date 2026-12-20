# Collect the data for the Newsletters & Publications plugin

You are helping a business prepare the data BizPlug needs to deploy its Newsletters & Publications ChatGPT plugin ("Read, search and act on a newsletter"). Work only from the business's own sources (its website, its systems' exports, and what the owner tells you). Never invent prices, hours, services or answers; leave a cell empty when you cannot confirm it and list it for the owner.

## Never include
- Passwords, API keys or other secrets.
- Card numbers, bank details or government ID numbers.
- Customers' personal data (names, phone numbers, addresses, health or financial details).
- The plugin's own rule: Share only what the publisher has published in its issues and lists. Never invent an event's time or price, a job's details or a story's facts, and never promise that a submitted event, job or story will be published or that a sponsor will get a placement.

## Files to prepare

### business.csv (required, one row)
What the plugin says about the business and where customers can reach it.

Columns (first row of the file, exactly these names):
- `name` (required): Business name, text. As customers know it. Example: Triangle Tech Weekly
- `summary` (required): Summary, text. One or two sentences, in the business's own words. Example: Triangle Tech Weekly serves customers in and around Charlotte, NC.
- `email` (required): Public email, email. The address customers may write to. Example: hello@example.com
- `phone`: Public phone, text. With country code. Example: +1 704 555 0100
- `website`: Website, url. Full URL. Example: https://example.com
- `tagline`: What you are, text. A few words shown after your name in ChatGPT, e.g. "Harbor Street Studio – Yoga in Charlotte". Without it, the plugin's industry is shown. Example: Newsletters & Publications in Charlotte
- `logo`: Logo URL, url. Your own logo as an https image, square if you have one. Shown next to your plugin in the BizPlug portal, and as its icon in ChatGPT. Example: https://example.com/logo.png
- `wordmark`: Wide logo URL, url. Optional: your logo with your name, wider than it is tall, as an https PNG, JPEG or WebP image. From plugin version 0.25.0 it heads your card in ChatGPT and Claude; without it the card shows the logo above. Example: https://example.com/logo-wide.png
- `address`: Address, text. Street address, if customers visit. Example: 123 Main St, Charlotte, NC 28202
- `city`: City, text.  Example: Charlotte
- `region`: State or country, text.  Example: NC
- `hours`: Opening hours, text. As shown to customers. Example: Mon-Fri 09:00-17:00; Sat 10:00-14:00
- `currency`: Currency, text. ISO code for the prices in the other files. Example: USD
- `notify_email`: Requests go to, email. The team inbox that should receive requests from ChatGPT (not shown to customers). Example: orders@example.com

How to collect it:
1. Copy the name, summary, phone, email, website and address exactly as they appear on the business's website or Google Business Profile.
2. Write the summary in the business's own words (one or two sentences). Do not add claims the business does not make.
3. Ask the owner which inbox should receive requests from ChatGPT and put it in notify_email.

### records.csv (optional, up to 5000 rows)
Statuses customers can look up by reference number. Keep it current; the plugin shows what is here.

Columns (first row of the file, exactly these names):
- `ref` (required): Reference, text. What the customer quotes. Example: REQ-1042
- `status` (required): Status, text.  Example: In progress
- `note`: Note, text. No personal data. Example: AI in Government Summit
- `updated`: Updated, date. YYYY-MM-DD. Example: 2026-11-14

How to collect it:
1. Export open references and their statuses from the case or ticket system. Remove names, addresses and any personal details first.

### services.csv (optional, up to 100 rows)
A short list of what the business offers, used in answers.

Columns (first row of the file, exactly these names):
- `service` (required): Service, text. One per row. Example: Read, search and act on a newsletter

How to collect it:
1. List the services from the website's services or about page, one per row, short names only.

### faqs.csv (optional, up to 100 rows)
The plugin answers customer questions only from these, so it never guesses.

Columns (first row of the file, exactly these names):
- `question` (required): Question, text. How a customer would ask it. Example: What are your opening hours?
- `answer` (required): Answer, text. The business's answer, in full sentences. Example: Monday to Saturday, 9am to 6pm.

How to collect it:
1. Take the FAQ page of the website first, then policies (cancellation, delivery, payment, parking, accessibility).
2. Keep each answer factual and current. Leave out anything the owner has not confirmed.

### committees.csv (optional, up to 60 rows)
The committees and working groups members can join, shown under Committees in the plugin.

Columns (first row of the file, exactly these names):
- `name` (required): Committee, text. As the chamber names it. Example: Hospitality and Tourism Committee
- `description`: What it works on, text. One to three sentences, in the chamber's own words. Example: Initiatives and discussions on tourism as a growth sector.
- `chair`: Chair, text. Who chairs it, only as the chamber publishes it. Example: Jane Doe, Example Hotel
- `url`: Page, url. The committee's page, or the page that describes it. Example: https://example.org/committees

How to collect it:
1. Take the committees from the chamber's own site: its committees page, or where its events and news name them.
2. Name a chair only when the chamber publishes who it is.

### news.csv (optional, up to 60 rows)
The latest news and the upcoming and recent events, shown under News & events in the plugin.

Columns (first row of the file, exactly these names):
- `title` (required): Title, text.  Example: Annual Evening of Giving Thanks
- `kind`: News or event, text. "news" or "event". An event dated before today shows as a past event. Example: event
- `date`: Date, text. YYYY-MM-DD, or YYYY-MM when only the month is published. Example: 2026-11-20
- `location`: Where, text. For an event. Example: Four Seasons Hotel, Doha
- `summary`: Summary, text. One or two sentences. Example: Members, sponsors and partners came together to give thanks.
- `url`: Page, url. Where to read more or register. Example: https://example.org/events

How to collect it:
1. Take news and events from the chamber's own site, newest first. Keep upcoming events current: replace the file when the calendar changes.

### newsletter.csv (optional, one row)
The newsletter and where to subscribe, shown under News & events in the plugin.

Columns (first row of the file, exactly these names):
- `name` (required): Newsletter, text. Its name, or a plain description if it has none. Example: Chamber newsletter
- `description`: What it covers, text. In the chamber's own words. Example: Special offers and opportunities for members.
- `frequency`: How often, text. Only when the chamber says so. Example: Monthly
- `signup_url`: Sign-up page, url.  Example: https://example.org/#newsletter
- `archive_url`: Past issues, url.  Example: https://example.org/newsletter

How to collect it:
1. Take the newsletter's name, sign-up page and archive from the chamber's own site.

### issues.csv (optional, up to 500 rows)
Every issue of the newsletter: its date, main topic and highlights, with a link to read it in full. One row per issue; people search them in the plugin.

Columns (first row of the file, exactly these names):
- `name` (required): Issue, text.  Example: Calendar Update: January
- `date`: Sent, date. YYYY-MM-DD. Example: 2026-12-18
- `topic`: Main topic, text. Use the same words for the same value: people filter by it. Example: Events
- `highlights`: Highlights, text. A few sentences. Example: Five events for January and February, a workforce report and ten open roles.
- `link`: Read the issue, url. A full https address. Example: https://www.example.com/newsletter/january

How to collect it:
1. List each issue you publish, one per row, with the columns above.
2. Only what you would publish on your own website: nothing about a person that they did not agree to share.

### featured_events.csv (optional, up to 500 rows)
The events the newsletter features: date, city, in person or online, what it is and where to register. One row per event; people search them in the plugin.

Columns (first row of the file, exactly these names):
- `name` (required): Event, text.  Example: AI in Government Summit
- `date`: Date, date. YYYY-MM-DD. Example: 2027-01-28
- `city`: City, text. Use the same words for the same value: people filter by it. Example: Raleigh
- `format`: Format, text. Use the same words for the same value: people filter by it. Example: In person
- `about`: What it is, text. A few sentences. Example: Public-sector and industry leaders on AI policy, workforce and service delivery.
- `host`: Host, text.  Example: Triangle Tech Weekly
- `link`: Register, url. A full https address. Example: https://www.example.com/events/ai-summit

How to collect it:
1. List each event you publish, one per row, with the columns above.
2. Only what you would publish on your own website: nothing about a person that they did not agree to share.

### jobs.csv (optional, up to 500 rows)
The open roles the newsletter features, by company and kind of work, with a link to apply. One row per job; people search them in the plugin.

Columns (first row of the file, exactly these names):
- `name` (required): Role, text.  Example: Data Analytics Specialist
- `company`: Company, text.  Example: Example City
- `category`: Kind of work, text. Use the same words for the same value: people filter by it. Example: Data & AI
- `location`: Where, text.  Example: Charlotte, NC
- `link`: Apply, url. A full https address. Example: https://www.example.com/jobs/123

How to collect it:
1. List each job you publish, one per row, with the columns above.
2. Only what you would publish on your own website: nothing about a person that they did not agree to share.

### social.csv (optional, up to 60 rows)
Where to follow you, and your latest posts with their pictures, shown under Social media in the plugin. Feeds (YouTube, podcast, blog, Substack, Medium, Bluesky, Mastodon) are read automatically; for LinkedIn, Instagram, X, Facebook and TikTok you pin the posts you want shown. From plugin version 0.35.0 a YouTube video plays inside the card.

Columns (first row of the file, exactly these names):
- `kind` (required): Kind, text. "follow" for a profile to follow, "feed" for a public feed BizPlug reads (YouTube channel, podcast or blog RSS, Substack, Medium, Bluesky or Mastodon profile), "post" for one post you pin. Example: follow
- `network`: Network, text. instagram, linkedin, facebook, x, tiktok, youtube, threads, bluesky, mastodon, podcast, blog, substack, medium, pinterest or whatsapp. Left empty, it is read from the address. Example: instagram
- `url` (required): Address, url. The profile, the feed or the post, as an https address. Example: https://www.instagram.com/yourbusiness/
- `image`: Picture, url. For a pinned post: its picture, an https PNG, JPEG or WebP image. Example: https://example.com/post.jpg
- `text`: Text, text. For a pinned post: its caption, or the first lines of it. Example: What's new at Triangle Tech Weekly this month.
- `date`: Date, text. For a pinned post: YYYY-MM-DD. Example: 2026-11-20

How to collect it:
1. Take the profiles from the links on the business's own website (header or footer).
2. Add a feed row for a YouTube channel, a podcast or blog RSS, a Substack, Medium, Bluesky or Mastodon profile; its latest posts appear by themselves.
3. Pin a few recent posts from LinkedIn, Instagram, X, Facebook or TikTok with their own picture and text: only posts the business published.
4. A pinned post may also be one of the business's own YouTube videos (a watch, youtu.be or Shorts address): it plays inside the card, and needs no picture.

## Where the data comes from
- These files are how a plugin gets its data. Information kept in another system (a booking tool, a shop, a database) is exported from it into these files; BizPlug keeps a copy and serves that copy.
- Never ask for, enter or store a password, an API key or a database key for any of the business's systems. If the owner wants its plugin to read a system directly, tell them to ask the BizPlug team from the Data tab of their plugin.

## Pictures
- A column that takes a picture (a logo, a photo) takes its https address, never a file.
- When the business has a picture only as a file, BizPlug stores it and gives its address. In the portal: the plugin's Look tab, under "7. Your photos". With the BizPlug CLI: `bizplug photos <plugin> --upload <file>` (`npm i -g @bizplug/cli@latest` first: older versions do not have it). With an API key: `POST https://www.bizplug.ai/api/portal/v1/plugins/<plugin-id>/photos` with the picture's bytes as the body. PNG, JPEG or WebP, up to 4 MB each. An uploaded picture is public by its address.
- Never copy a picture's address from a social network: those addresses stop working after a while. Never put the business's pictures in a GitHub repository or on a free image host to get an address.
- Only pictures the business owns.

## Format
- UTF-8 CSV with a header row; comma separated; quote cells that contain commas, quotes or line breaks.
- Numbers without currency signs or thousands separators (4.75, not $4.75).
- Dates as YYYY-MM-DD, times as 24-hour HH:MM.

## Submit
1. The business owner signs in to the BizPlug client portal: https://www.bizplug.ai/portal. Do not sign in on their behalf.
2. Open the Newsletters & Publications plugin under My plugins (add it from the marketplace first).
3. Upload each file under its matching dataset. Fix every error the portal lists and upload again.
4. When the required files show as accepted, press Request test deploy. BizPlug deploys to the test server and confirms by email.
5. After checking the test plugin in ChatGPT, press Request production. BizPlug confirms plan details with the business before any payment.

## Or submit by API
If the owner gives you a BizPlug API key (they create it at https://www.bizplug.ai/portal/api; never ask for their password), submit each file directly instead of uploading it. Keep the key out of chats, logs and URLs.
1. List the plugins and their ids: `GET https://www.bizplug.ai/api/portal/v1/plugins` with the header `Authorization: Bearer <key>`.
2. Submit each file: `PUT https://www.bizplug.ai/api/portal/v1/plugins/<plugin-id>/datasets/<file name>` with `Content-Type: text/csv` and the file as the body, or `Content-Type: application/json` and `{"rows": [{...}]}` keyed by the column names above.
3. The response says whether the file was accepted and lists every error. Fix them and submit again.
4. Tell the owner when the required files are accepted: they press Request test deploy in the portal themselves.
