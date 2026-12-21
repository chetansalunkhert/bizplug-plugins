// The industry plugin card for ChatGPT (Apps SDK UI component), linked from show_menu (plugin-mcp.ts).
// The menu is a grid of buttons; each opens a small form (dates and party size, an item, a reference, a
// question, or the details of a request).
//   Up to plugin version 0.2.0 (plugin.inCard false): submitting a form sends the customer's words to the chat
//   with window.openai.sendFollowUpMessage, and the assistant calls the tool and answers there.
//   From 0.3.0 (plugin.inCard true), like the guide card: the card runs the tool with window.openai.callTool
//   and draws the result (a price list with quantities, availability, open times, an estimate, a status), and
//   a request is sent from the result. Questions always go to the chat. For the industry-wide plugin the
//   card works in the chat until a result names the business.
//   From 0.4.0 (plugin.nav) the card is also browsed by tapping: quick options on the forms (the business's
//   own categories and services from plugin.quick, and calendar shortcuts), search and category filters on a
//   price list, an item or option on its own screen, Back through the screens visited, the business's
//   published questions and answers (info), and, on the industry-wide plugin, choosing the business.
//   From 0.12.0, on a coworking plugin whose business published its member businesses, the menu has a Members
//   option (kind "members"): search and filters on the list, a member on its own screen with its published
//   website, email and phone, and "Find a collaborator". The customer contacts a member themselves.
//   From 0.15.0, on a software plugin: Features (search, the plan and guide of each), Pricing (the plans, or only
//   the pricing page), Help & guides (search and topics, each article opens on the product's site) and Support (a
//   support request with a reference). Options marked hidden are kept for the card's flows but get no button.
//   From 0.18.0, on an events plugin whose show or conference published its programme (the event guide): Agenda
//   (day filters, search), Speakers (search, a speaker on their own screen with the sessions they speak in),
//   Exhibitors & sponsors (search, category filters, a company on its own screen with its website and email) and
//   Send an enquiry (exhibiting, sponsoring, visiting or speaking, with a reference).
//   From 0.19.0, on a business's plugin whose own server declares an account menu (plugin.account, app-tools.ts):
//   a button per entry (kind "account"). A form asks for its fields and runs the business's tool; a list shows
//   the records a tool returns, each opening on its own screen with its actions; a longer job (a report) is
//   waited for and then shown; a chat entry (dictating a note) hands over to the chat. A record to work in (a
//   session) is chosen from chips, the first one preselected. What the screens show is described by the menu,
//   as paths into the tool's result; every value is drawn as plain text.
//   From 0.20.0 a record's screen can carry Send by email and Send on WhatsApp (open.send): they open the
//   customer's own mail app (through the email page) or WhatsApp with a text from the record filled in. The
//   customer sends it; the card sends nothing.
//   From 0.22.0, on a coworking plugin whose business published its locations (plugin.visits): Book a tour and
//   Day pass (kinds "tour" and "daypass"), each a form with the locations that offer it as chips, a day (with the
//   day shortcuts), and for a tour a time and how many people. Where the business takes these on WhatsApp the
//   result (view "visit") is a summary, the message to send as text and Continue on WhatsApp, and no name or
//   email is asked; otherwise the form asks for them and the result is the usual sent request. A look-up of the
//   locations from the chat (view "visits") lists them with a button into each form.
//   From 0.48.0, on a vacation rental plugin (plugin.concierge): Explore the area, Area guide & what's on, House
//   guide, Which home fits, Plan my stay and Continue on WhatsApp (views places, area, house, match, plan, trip). Picks
//   are saved to My trip (kept in the widget state); on a computer a pick or a topic opens in a panel beside the list.
//   Questions about a pick, a topic or the weather go to the chat. Check availability & book opens the booking screen.
//   From 0.35.0 a social media post that is a YouTube video (post.video) plays on its own screen in the card:
//   YouTube's player in an iframe to youtube-nocookie.com, built only when the customer taps the post. It is the
//   only thing the card ever frames, and the only time the card makes the customer's browser contact another site.
// Every value shown comes from a tool's structuredContent, never from its text, which is written for the assistant. Served as
// text/html+skybridge like the guide card (guide-widget.ts); the URI is content-addressed.
//   From 0.23.0 the same card also runs in an MCP Apps host (Claude), served there as text/html;profile=mcp-app
//   under its own URI: with no window.openai it does the ui/initialize handshake and makes the same calls as
//   JSON-RPC messages to the host (tools/call, ui/message, ui/open-link, ui/notifications/size-changed).
import { CARD_UI } from "@/lib/widgets/card-ui-languages";
import { createHash } from "node:crypto";
import { brand } from "@/lib/brand";
import { siteConfig, siteOrigins } from "@/lib/seo";
import { CARD_IMAGE_ORIGINS } from "@/lib/profile-store";
import { PROGRESS_CSS } from "@/lib/card-progress";
import { LAYOUT_PACKAGES, type LayoutPackage } from "@/lib/layouts.generated";
import { ACTIVITY_RUNTIME_CSS, ACTIVITY_RUNTIME_JS, BUILT_ACTIVITIES, GAME_3D_JS, GAME_KIT_3D_JS, GAME_KIT_JS } from "@/lib/activities.generated";

export const PLUGIN_WIDGET_MIME = "text/html+skybridge";
/** The same card for an MCP Apps host (Claude), from plugin version 0.23.0. */
export const PLUGIN_APP_MIME = "text/html;profile=mcp-app";

const ICONS: Record<string, string> = {
  slides: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8M10 8l4 2-4 2z"/>',
  // 0.122.0: an activity (activities.ts): a poll, a check, clips, a build, steps.
  activity: '<path d="M5 12h3l2-6 4 12 2-6h3"/>',
  // 0.31.0: icons the menu layouts use (card-layouts.ts, layouts/<id>/).
  spark: '<path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z"/>',
  enter: '<path d="M20 5v6a3 3 0 0 1-3 3H5"/><path d="m9 10-4 4 4 4"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  // 0.47.0: Price for your dates (a direct offer from the host's own website).
  directoffer: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.5"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  bed: '<path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
  social: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  report: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h6"/>',
  lookup: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  request: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
  question: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.4"/><path d="M12 16.5h.01"/>',
  status: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
  contact: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  features: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  pricing: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  guides: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  support: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
  members: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  store: '<path d="M3 9 4.5 4h15L21 9"/><path d="M3 9v11h18V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9 20v-6h6v6"/>',
  agenda: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h4M7 17h7"/>',
  speakers: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
  exhibitors: '<path d="M3 21V8l9-5 9 5v13"/><path d="M8 21v-7h8v7M3 21h18"/>',
  enquiry: '<path d="M4 4h16v12H7l-3 3z"/><path d="M8 9h8M8 12h5"/>',
  tickets: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  myreg: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/><path d="M17 4l2 2 3-3"/>',
  survey: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2h6v4H9z"/><path d="M9 13l2 2 4-4"/>',
  form: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  tour: '<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  committees: '<circle cx="12" cy="6" r="2.5"/><circle cx="5" cy="17" r="2.5"/><circle cx="19" cy="17" r="2.5"/><path d="M12 8.5v3M12 11.5l-5 3.5M12 11.5l5 3.5"/>',
  meet: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20a5.5 5.5 0 0 1 11 0M14.5 19.5a4.5 4.5 0 0 1 7-3"/>',
  meeting: '<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3l2 1.5"/>',
  mycal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M8 9h5M8 13h5M8 16h3"/>',
  // 0.97.0: Plan a meal (meal-plan.ts).
  mealplan: '<path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8M7 7h4"/><path d="M17 21V3c-2 1-3 4-3 8h3"/>',
  // 0.48.0, the rental concierge.
  explore: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h3M8 18h6"/>',
  area: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  house: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  homes: '<path d="M2 11l6-5 6 5"/><path d="M4 10v9h8v-9"/><path d="M14 8l3-2.500 5 4.500"/><path d="M20 10v9h-5"/>',
  match: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c2.8 0 5 2.2 5 5"/>',
  daypass: '<path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6z"/><path d="M14 9v6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  // 0.50.0: trips day by day (itinerary.ts): the two menu options and what happens on a day.
  trips: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  mytrip: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><circle cx="12" cy="13.5" r="2"/><path d="M12 15.5V17"/>',
  t_flight: '<path d="M10.5 20 13 13l5 1.5a1.5 1.5 0 0 0 1-2.8L13 10V4.5a1.5 1.5 0 0 0-3 0V10l-6 1.7a1.5 1.5 0 0 0 1 2.8L10 13l-2 7z"/>',
  t_hotel: '<path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
  t_cruise: '<path d="M3 17c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0"/><path d="M5 14 4 10h16l-1 4"/><path d="M8 10V6h8v4M12 6V3"/>',
  t_transfer: '<path d="M5 17h14v-5l-2-5H7l-2 5z"/><path d="M5 12h14"/><circle cx="8" cy="17" r="1.6"/><circle cx="16" cy="17" r="1.6"/>',
  t_train: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 11h12M9 21l1.5-4M15 21l-1.5-4"/><circle cx="9.5" cy="14" r=".8"/><circle cx="14.5" cy="14" r=".8"/>',
  t_activity: '<path d="m4 20 6-11 4 6 2-3 4 8z"/><circle cx="16" cy="6" r="2"/>',
  t_meal: '<path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8M7 7h4"/><path d="M17 21V3c-2 1-3 4-3 8h3"/>',
  t_guide: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/><path d="M12 12v3"/>',
  t_note: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>',
  whatsapp: '<path d="M21 12a9 9 0 0 1-13.4 7.9L3 21l1.2-4.4A9 9 0 1 1 21 12z"/><path d="M9 9.5c.3 2.4 2.1 4.2 4.5 4.5l1-1 2 1-.4 1.6c-3.6.3-7.8-3.9-7.5-7.5L10.2 8l1 2z"/>',
};

const MARK = `<svg viewBox="${brand.markViewBox}" aria-hidden="true"><defs><linearGradient id="bp-g" x1="14" y1="9" x2="50" y2="55" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${brand.lime}"/><stop offset="1" stop-color="${brand.mint}"/></linearGradient></defs><path fill="url(#bp-g)" fill-rule="evenodd" d="${brand.markPath}"/></svg>`;

const CSS = String.raw`
:root{--ink:#0f1320;--fg:#f3f5fb;--muted:#a3aabd;--card:rgba(255,255,255,.05);--card2:rgba(255,255,255,.09);--line:rgba(255,255,255,.1);--a1:#e8ebf3;--a2:#b9c2d8;--glow:rgba(185,194,216,.12);--bg:#0f1320;--atext:var(--a1)}
:root[data-theme=light]{--fg:#0f1320;--muted:#5b6275;--card:#f5f7fb;--card2:#eaedf5;--line:rgba(15,19,32,.1);--bg:#ffffff;--atext:color-mix(in srgb,var(--a1) 45%,#0f1320)}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--bg);color:var(--fg);font:15px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Inter,sans-serif}
#app{padding:18px;position:relative;overflow:hidden}
/* 0.169.0 (phoneRoom): full screen on a phone. The card scrolls inside its own body, and its end clears ChatGPT's message box. */
html.fsroom,html.fsroom body{height:100%}html.fsroom body{overflow-y:auto;overscroll-behavior-y:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}html.fsroom #app{padding-bottom:calc(var(--safe-b,0px) + 150px)}
#app{z-index:1}#fx{position:fixed;inset:0;pointer-events:none;z-index:0;display:none;overflow:hidden}#fx svg{width:100%;height:100%;display:block}
[data-bgfx] #fx{display:block}
[data-bgfx=aurora] #fx{inset:-25%;filter:blur(26px);animation:fx-aur 22s ease-in-out infinite alternate;background:radial-gradient(34% 40% at 24% 26%,color-mix(in srgb,var(--a1) 28%,transparent),transparent 70%),radial-gradient(40% 44% at 76% 34%,color-mix(in srgb,var(--a2) 24%,transparent),transparent 70%),radial-gradient(44% 40% at 50% 86%,color-mix(in srgb,var(--a1) 16%,transparent),transparent 70%)}
[data-bgfx=mesh] #fx{background:radial-gradient(60% 50% at 0% 0%,color-mix(in srgb,var(--a1) 20%,transparent),transparent),radial-gradient(50% 60% at 100% 30%,color-mix(in srgb,var(--a2) 18%,transparent),transparent),radial-gradient(60% 50% at 40% 100%,color-mix(in srgb,var(--a1) 12%,transparent),transparent)}
[data-bgfx=grain] #fx{opacity:.1}:root[data-theme=light][data-bgfx=grain] #fx{opacity:.06}
@keyframes fx-aur{0%{transform:translate(0,0) rotate(0)}50%{transform:translate(4%,-3%) rotate(8deg)}100%{transform:translate(-4%,3%) rotate(-6deg)}}
[data-surface=glass] .tile:not(.hero),[data-surface=glass] .it,[data-surface=glass] .ev,[data-surface=glass] .tcard,[data-surface=glass] .efc,[data-surface=glass] .ctile,[data-surface=glass] .ltile{background:color-mix(in srgb,var(--card) 45%,transparent);-webkit-backdrop-filter:blur(14px) saturate(150%);backdrop-filter:blur(14px) saturate(150%);border-color:color-mix(in srgb,var(--fg) 14%,transparent);box-shadow:inset 0 1px 0 color-mix(in srgb,#fff 10%,transparent),0 8px 24px rgba(0,0,0,.16)}
[data-surface=glass] .tile.hero{background:linear-gradient(color-mix(in srgb,var(--bg) 62%,transparent),color-mix(in srgb,var(--bg) 62%,transparent)) padding-box,linear-gradient(110deg,var(--a1),var(--a2)) border-box;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
[data-surface=outline] .tile:not(.hero),[data-surface=outline] .it,[data-surface=outline] .ev,[data-surface=outline] .tcard,[data-surface=outline] .efc,[data-surface=outline] .ctile,[data-surface=outline] .ltile{background:transparent;border:1.5px solid color-mix(in srgb,var(--a2) 42%,var(--line))}
[data-surface=solid] .tile:not(.hero),[data-surface=solid] .it,[data-surface=solid] .ev,[data-surface=solid] .tcard,[data-surface=solid] .efc,[data-surface=solid] .ctile,[data-surface=solid] .ltile{background:var(--card2);border-color:transparent;box-shadow:0 10px 26px rgba(0,0,0,.22)}
:root[data-theme=light][data-surface=solid] .tile:not(.hero),:root[data-theme=light][data-surface=solid] .it,:root[data-theme=light][data-surface=solid] .ev{box-shadow:0 8px 22px rgba(15,19,32,.1)}
.tile,.it,.ev,.tcard,.efc,.ctile,.ltile{transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease}
[data-hover=lift] .tile:hover,[data-hover=lift] .tile:focus-visible,[data-hover=lift] .tcard:hover,[data-hover=lift] .efc:hover,[data-hover=lift] .ctile:hover,[data-hover=lift] .ltile:hover{transform:translateY(-4px);box-shadow:0 16px 32px color-mix(in srgb,var(--a1) 22%,transparent)}
[data-hover=tilt] .tile:hover,[data-hover=tilt] .tcard:hover,[data-hover=tilt] .efc:hover,[data-hover=tilt] .ctile:hover,[data-hover=tilt] .ltile:hover{transform:perspective(700px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg)) translateY(-2px);transition:transform .08s linear,border-color .2s ease}
[data-hover=spotlight] .tile:not(.hero),[data-hover=spotlight] .tcard,[data-hover=spotlight] .ev,[data-hover=spotlight] .ctile,[data-hover=spotlight] .ltile{background-image:radial-gradient(240px circle at var(--mx,-400px) var(--my,-400px),color-mix(in srgb,var(--a1) 20%,transparent),transparent 62%)}
[data-hover=spotlight] .tile:hover,[data-hover=spotlight] .ctile:hover,[data-hover=spotlight] .ltile:hover{border-color:color-mix(in srgb,var(--a1) 60%,transparent)}
@keyframes fx-rise{from{opacity:0;transform:translateY(14px)}}@keyframes fx-fade{from{opacity:0}}@keyframes fx-pop{from{opacity:0;transform:scale(.93)}}
#app.fx-in .fxi{animation:fx-rise .5s cubic-bezier(.2,.7,.2,1) backwards;animation-delay:calc(var(--i,0) * 45ms)}
[data-enter=fade] #app.fx-in .fxi{animation-name:fx-fade;animation-duration:.45s}[data-enter=pop] #app.fx-in .fxi{animation-name:fx-pop;animation-timing-function:cubic-bezier(.3,1.4,.5,1)}
#busy{position:fixed;inset:0 0 auto 0;z-index:60;pointer-events:none}#busy[hidden]{display:none}
#busy i{display:block;height:3px;overflow:hidden;background:color-mix(in srgb,var(--a1) 18%,transparent)}#busy i::after{content:"";display:block;height:100%;width:40%;border-radius:3px;background:linear-gradient(90deg,var(--a1),var(--a2));animation:busybar 1.1s ease-in-out infinite}
#busy span{position:fixed;left:50%;top:14px;transform:translateX(-50%);display:flex;gap:6px;align-items:center;padding:9px 13px;border-radius:999px;background:var(--card2,var(--card));border:1px solid var(--line);box-shadow:0 6px 18px rgba(0,0,0,.25)}
#busy b{width:7px;height:7px;border-radius:50%;background:var(--a1);animation:busydot 1s ease-in-out infinite}#busy b:nth-child(2){animation-delay:.15s}#busy b:nth-child(3){animation-delay:.3s;background:var(--a2)}
@keyframes busybar{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}@keyframes busydot{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-5px);opacity:1}}
@media (prefers-reduced-motion:reduce){#busy i::after{animation:none;width:100%}#busy b{animation:none}}
/* 0.170.0 (progressSolid): the tint is see-through on a dark card, so it lies on the card's own background colour. */
#busy.solid span{background:linear-gradient(var(--card2,var(--card)),var(--card2,var(--card))) var(--bg);border-color:color-mix(in srgb,var(--fg) 24%,transparent)}
#busy.own.nobar i{display:none}${PROGRESS_CSS}
#fxi,#fxb{position:fixed;pointer-events:none;z-index:50}#fxi{inset:0;background:var(--bg)}
#fxi.paint{-webkit-mask:linear-gradient(90deg,transparent 0 38%,#000 62%) 100% 0/260% 100% no-repeat;mask:linear-gradient(90deg,transparent 0 38%,#000 62%) 100% 0/260% 100% no-repeat;animation:fx-wipe 1s cubic-bezier(.6,0,.3,1) .1s forwards}
#fxb{top:38%;height:24%;width:70%;left:-75%;border-radius:999px;background:linear-gradient(90deg,transparent,var(--a1) 35%,var(--a2));filter:blur(3px);opacity:.9;animation:fx-brush 1s cubic-bezier(.6,0,.3,1) .1s forwards}
#fxi.curtain{border-bottom:3px solid var(--a1);animation:fx-curt .75s cubic-bezier(.7,0,.2,1) .15s forwards}
#fxi.bloom{animation:fx-out .45s ease .6s forwards}#fxi.bloom::before{content:"";position:absolute;right:-35%;top:-35%;width:90vmax;height:90vmax;border-radius:50%;background:radial-gradient(closest-side,var(--a1),color-mix(in srgb,var(--a2) 60%,transparent) 45%,transparent);transform:scale(.04);animation:fx-bl .8s cubic-bezier(.2,.7,.2,1) forwards}
@keyframes fx-wipe{to{-webkit-mask-position:0 0;mask-position:0 0}}@keyframes fx-brush{to{left:110%;opacity:0}}@keyframes fx-curt{to{transform:translateY(-102%)}}@keyframes fx-out{to{opacity:0}}@keyframes fx-bl{to{transform:scale(1);opacity:.5}}
@media (prefers-reduced-motion:reduce){[data-bgfx=aurora] #fx{animation:none}#app.fx-in .fxi{animation:none}#fxi,#fxb{display:none}[data-hover=tilt] .tile:hover,[data-hover=lift] .tile:hover{transform:none}}
.dec{display:block;position:relative;overflow:hidden;pointer-events:none}
.dec.top{margin:-18px -18px 18px;height:10px}.dec.mid{margin:12px 0 14px;height:4px;border-radius:2px}.dec.bot{margin:18px -18px -18px;height:10px}
.dec.shimmer::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 35%,rgba(255,255,255,.6) 50%,transparent 65%) 0 0/250% 100%;animation:dec-shim 5s linear infinite}
.dec.twinkle{animation:dec-tw 2.4s ease-in-out infinite}
.stk{position:absolute;top:16px;right:12px;display:flex;gap:2px;pointer-events:none;z-index:2}[dir=rtl] .stk{right:auto;left:14px}
.stk svg,.dwalk svg{width:36px;height:36px;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}.stk svg.big,.dwalk svg.big{width:52px;height:52px}.stk~.head{padding-inline-end:76px}.stk.n1~.head{padding-inline-end:40px}.stk.n3~.head{padding-inline-end:114px}.stk.big~.head{padding-inline-end:112px}.stk+.fsbar,.stk+.langs,.stk+.fsbar+.langs{padding-inline-end:68px}.stk.n1+.fsbar,.stk.n1+.langs,.stk.n1+.fsbar+.langs{padding-inline-end:40px}.stk.n3+.fsbar,.stk.n3+.langs,.stk.n3+.fsbar+.langs{padding-inline-end:106px}.stk.big+.fsbar,.stk.big+.langs,.stk.big+.fsbar+.langs{padding-inline-end:104px}
.stk svg.twinkle{animation:dec-tw 2.4s ease-in-out infinite}.stk svg.float{animation:dec-fl 3.2s ease-in-out infinite}.stk svg.spin{animation:dec-sp 9s linear infinite}
.stk svg.flow path,.dwalk svg.flow path{stroke-dasharray:2.5 2.5;animation:dec-fw 1s linear infinite}
.dwalk{position:relative;height:38px;margin:-14px -18px 6px;overflow:hidden;pointer-events:none}.dwalk.big{height:54px}
.dwalk svg{position:absolute;bottom:0;left:-40px;animation:dec-wk 22s linear infinite}.dwalk svg g{animation:dec-bob .7s ease-in-out infinite;transform-origin:50% 100%}
.efeat{margin:0 0 14px}.efeat .qlabel{margin-bottom:6px}
.erail{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:2px 2px 8px;scrollbar-width:thin}
.efc{all:unset;box-sizing:border-box;cursor:pointer;flex:none;width:min(260px,78%);scroll-snap-align:start;display:grid;gap:8px;align-content:start;padding:14px;border-radius:16px;border:1px solid transparent;color:var(--fg);background:linear-gradient(var(--bg),var(--bg)) padding-box,linear-gradient(110deg,var(--a1),var(--a2)) border-box}
.efc:hover,.efc:focus-visible{filter:brightness(1.08)}.efc .etop{display:flex;align-items:center;gap:10px}.efc .edate{width:50px;padding:7px 4px}
.efc .enm{font-size:15px;font-weight:700;line-height:1.25}.efc .ewh{font-size:12.5px;color:var(--muted)}
[data-style=sport] .efc{border-radius:10px}[data-style=sport] .efc .enm{font-style:italic;font-weight:800;text-transform:uppercase}
.emon{display:flex;align-items:center;justify-content:space-between;margin:2px 0 10px}.emon b{font-size:15px}
.etabs{display:flex;gap:6px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:none}.etabs::-webkit-scrollbar{display:none}
.etab{all:unset;cursor:pointer;flex:0 0 auto;border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:600;color:var(--fg)}
.etab.on{background:linear-gradient(110deg,var(--a1),var(--a2));color:var(--ink);border-color:transparent}
.esearch{display:flex;gap:8px;margin-bottom:12px}.esearch input{flex:1;min-width:0;font:inherit;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:9px 12px;outline:none}
.ev{display:grid;grid-template-columns:auto 1fr;gap:12px;padding:12px;border:1px solid var(--line);border-radius:16px;background:var(--card);margin-bottom:10px}
.edate{width:56px;text-align:center;border-radius:12px;background:var(--card2,rgba(255,255,255,.06));padding:9px 4px;align-self:start}
.edate b{display:block;font-size:20px;line-height:1}.edate small{display:block;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--muted);margin-top:4px}
.ev .enm{font-size:14.5px;font-weight:700;line-height:1.25}.ev .ewh{font-size:12.5px;color:var(--muted);margin-top:3px}.ev .ebl{font-size:12.5px;color:var(--muted);margin-top:6px}
.etags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}.ecat,.estat,.efree{font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px}
.ecat{background:linear-gradient(110deg,var(--a1),var(--a2));color:var(--ink)}.estat,.efree{border:1px solid var(--line);color:var(--fg)}
.ev .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.edetail .ev{grid-template-columns:1fr}
.egrid{display:grid;grid-template-columns:1fr;gap:14px;margin-bottom:10px}@media (min-width:600px){.egrid{grid-template-columns:1fr 1fr}}@media (min-width:980px){.egrid{grid-template-columns:1fr 1fr 1fr}}
.evc{display:flex;flex-direction:column;min-width:0;border:1px solid var(--line);border-radius:16px;background:var(--card);overflow:hidden}
.evc .epic{position:relative;aspect-ratio:16/9;background:linear-gradient(135deg,color-mix(in srgb,var(--a1) 45%,var(--card2,var(--card))),color-mix(in srgb,var(--a2) 45%,var(--card2,var(--card))))}
.evc .epic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
:root[data-theme=light] .evc{background:#fff}
.ebadge{position:absolute;inset-inline-start:0;bottom:0;min-width:52px;padding:16px 8px 8px;text-align:center;background:var(--a2);color:var(--ink);clip-path:polygon(0 18%,50% 0,100% 18%,100% 100%,0 100%)}
.ebadge b{display:block;font-size:18px;line-height:1.05}.ebadge small{display:block;font-size:10px;font-weight:700}.ebadge i{display:block;font-style:normal;font-size:10px;opacity:.8;margin:2px 0}
.ecal{all:unset;box-sizing:border-box;cursor:pointer;position:absolute;top:10px;inset-inline-end:10px;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--a1);color:var(--ink);box-shadow:0 2px 8px rgba(0,0,0,.25)}.ecal:focus-visible{outline:2px solid var(--fg);outline-offset:2px}.ecal svg{width:17px;height:17px}
.evc .ebody{display:flex;flex-direction:column;gap:6px;flex:1;padding:12px 14px 14px}.evc .eplace{font-size:12px;color:var(--muted)}.evc .enm{font-size:16px;font-weight:700;line-height:1.25}
.evc .ebl{font-size:12.5px;line-height:1.45;color:var(--muted);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.evc .etags{margin:2px 0 0}.evc .epr{font-size:12.5px;font-weight:600}
.evc .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:8px}.eflyimg{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px;margin-top:10px}
.erows{display:flex;flex-direction:column;gap:14px;margin-bottom:10px}.hchips{display:flex;flex-wrap:wrap;gap:8px;margin:2px 0 14px}.homelist{margin-top:18px}
.ehero{display:flex;flex-direction:column;gap:4px;margin:0 0 14px;padding:18px 20px;border-radius:18px;color:var(--ink);background:linear-gradient(120deg,var(--a1),var(--a2))}
.ehero small{font-size:11.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;opacity:.85}.ehero b{font-size:21px;line-height:1.25}.ehero span{font-size:13.5px;opacity:.9}
.ewins{display:inline-flex;gap:6px}.epane{padding:4px 2px}.menuev{margin:16px 0 6px}.menuev .qlabel{margin-bottom:8px}
.evr{display:flex;flex-direction:column;min-width:0;border:1px solid var(--line);border-radius:18px;background:var(--card);overflow:hidden}:root[data-theme=light] .evr{background:#fff}
.evr .epic{position:relative;aspect-ratio:16/9;background:linear-gradient(135deg,color-mix(in srgb,var(--a1) 45%,var(--card2,var(--card))),color-mix(in srgb,var(--a2) 45%,var(--card2,var(--card))))}
.evr .epic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.evr .eday{position:absolute;top:12px;inset-inline-start:12px;min-width:48px;padding:7px 8px;border-radius:12px;text-align:center;background:var(--a2);color:var(--ink);box-shadow:0 2px 8px rgba(0,0,0,.25)}
.evr .eday b{display:block;font-size:20px;line-height:1.05}.evr .eday small{display:block;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.evr .eday i{display:block;font-style:normal;font-size:11px;line-height:1}
.evr .ebody{display:flex;flex-direction:column;gap:7px;flex:1;min-width:0;padding:14px 16px 16px}.evr .etags{margin:0}.evr .enm{font-size:17px;font-weight:700;line-height:1.25}
.evr .emeta{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:var(--muted)}.evr .emeta span{display:inline-flex;align-items:center;gap:6px}.evr .emeta svg{width:14px;height:14px;flex:0 0 auto;color:var(--a2)}
.evr .ebl{font-size:13px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.evr .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:6px}.evr .acts .btn svg{width:14px;height:14px}
@media (min-width:600px){.evr{flex-direction:row}.evr .epic{flex:0 0 30%;aspect-ratio:auto;min-height:190px}}
.enav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 12px}.enav .btn[disabled]{visibility:hidden}.enav .btn.on{border-color:var(--a1)}
.ehead{display:flex;align-items:baseline;gap:10px;margin:0 0 10px}.ehead b{font-size:17px}.ehead span{font-size:12.5px;color:var(--muted)}
[data-style=sport] .evc{border-radius:10px}[data-style=sport] .evc .enm{font-style:italic;font-weight:800;text-transform:uppercase}
[data-style=sport] .head .t,[data-style=sport] .bar-top h3,[data-style=sport] .ev .enm,[data-style=sport] .emon b{font-style:italic;font-weight:800;text-transform:uppercase;letter-spacing:.01em}
[data-style=sport] .etab{border-radius:6px;transform:skewX(-10deg);font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;margin:0 2px}
[data-style=sport] .ecat,[data-style=sport] .estat,[data-style=sport] .efree{border-radius:4px;text-transform:uppercase;letter-spacing:.07em;font-weight:800}[data-style=sport] .ecat{transform:skewX(-10deg)}
[data-style=sport] .ev{border-radius:10px;border-inline-start:4px solid var(--a1)}:root[data-theme=light][data-style=sport] .ev{border-inline-start-color:var(--a2)}
[data-style=sport] .edate{border-radius:6px;background:#101317;color:#fff;border-bottom:3px solid var(--a1)}[data-style=sport] .edate small{color:rgba(255,255,255,.7)}
[data-style=sport] .btn,[data-style=sport] .primary{border-radius:8px;text-transform:uppercase;letter-spacing:.05em;font-weight:700;font-size:12.5px}
[data-style=sport] .tile,[data-style=sport] .it{border-radius:10px}
:root[data-style=terminal],:root[data-theme=light][data-style=terminal]{--fg:color-mix(in srgb,var(--a1) 30%,#e6ffe9);--muted:color-mix(in srgb,var(--a1) 55%,#6b7d70);--card:color-mix(in srgb,var(--a1) 5%,transparent);--card2:color-mix(in srgb,var(--a1) 10%,transparent);--line:color-mix(in srgb,var(--a1) 32%,transparent);--atext:var(--a1);color-scheme:dark}
[data-style=terminal],[data-style=terminal] body,[data-style=terminal] button,[data-style=terminal] input,[data-style=terminal] textarea,[data-style=terminal] select{font-family:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"Liberation Mono","Courier New",monospace!important;letter-spacing:.01em}
[data-style=terminal] body{text-shadow:0 0 5px color-mix(in srgb,var(--a1) 45%,transparent)}
[data-style=terminal] body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:50;background:repeating-linear-gradient(to bottom,rgba(0,0,0,.22) 0,rgba(0,0,0,.22) 1px,transparent 1px,transparent 3px),radial-gradient(130% 100% at 50% 45%,transparent 60%,rgba(0,0,0,.55) 100%)}
/* While a video plays, nothing is drawn over it and the menu beside it holds still: an overlay across the card, or
   a layout that keeps animating, makes the browser blend every frame of the video and it stutters. */
[data-style=terminal] body:has(:is(.player iframe,.act-stage iframe,.act-stage video))::after{display:none}
body:has(:is(.player iframe,.act-stage iframe,.act-stage video)) [class*="lay-"],body:has(:is(.player iframe,.act-stage iframe,.act-stage video)) [class*="lay-"]::before,body:has(:is(.player iframe,.act-stage iframe,.act-stage video)) [class*="lay-"]::after{animation-play-state:paused!important}
[data-style=terminal] *:not([class*="lay-"]):not(svg):not(svg *){border-radius:3px!important}
[data-style=terminal] .head .t,[data-style=terminal] .bar-top h3,[data-style=terminal] h1,[data-style=terminal] h2,[data-style=terminal] h3{text-transform:uppercase;letter-spacing:.06em}
[data-style=terminal] .btn,[data-style=terminal] .primary{text-transform:uppercase;letter-spacing:.06em;text-shadow:none}
[data-style=terminal] input::placeholder,[data-style=terminal] textarea::placeholder{color:var(--muted);opacity:.8}
[data-style=terminal] img:not([class*="lay-"]){filter:grayscale(1) sepia(1) hue-rotate(70deg) saturate(2.5) brightness(.9)}
@keyframes dec-shim{from{background-position:120% 0}to{background-position:-120% 0}}@keyframes dec-tw{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes dec-fl{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}@keyframes dec-sp{to{transform:rotate(360deg)}}
@keyframes dec-fw{to{stroke-dashoffset:-5}}@keyframes dec-wk{from{left:-40px}to{left:100%}}@keyframes dec-bob{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg) translateY(-1px)}}
@media (prefers-reduced-motion:reduce){.dec.shimmer::after{display:none}.dec.twinkle,.stk svg,.stk svg path,.dwalk svg,.dwalk svg g,.dwalk svg path{animation:none}.dwalk svg{left:14px}}
.glow{position:absolute;inset:-40% -20% auto auto;width:360px;height:360px;background:radial-gradient(closest-side,var(--glow),transparent);pointer-events:none}
.head{display:flex;align-items:center;gap:12px;margin-bottom:14px;position:relative}
.notices{display:grid;gap:8px;margin:0 0 12px}.notice{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:14px;border:1px solid var(--a2,var(--line));background:var(--card);font-size:13.5px;line-height:1.35}
.notice>svg{flex:none;width:18px;height:18px;margin-top:1px;color:var(--atext,var(--a1));fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.notice>div{flex:1;min-width:0}.notice b{display:block;font-size:14px}.notice span{color:var(--fg)}
.nx{all:unset;cursor:pointer;flex:none;width:26px;height:26px;border-radius:999px;display:grid;place-items:center;color:var(--muted);font-size:13px}.nx:hover,.nx:focus-visible{background:var(--card2);color:var(--fg)}
.cfoot{margin-top:14px;border-radius:16px;border:1px solid var(--line);overflow:hidden;background:var(--card)}.cfimg{display:block;width:100%;max-height:150px;object-fit:cover}
.cftext{padding:12px 14px 0;font-size:13px;color:var(--fg);white-space:pre-line}.cflinks{display:flex;flex-wrap:wrap;gap:6px 14px;padding:8px 14px 12px}.cftext:last-child{padding-bottom:12px}.cfimg+.cflinks{padding-top:12px}
.fsbar{display:flex;justify-content:flex-end;margin:-8px 0 8px}
/* With a layout that draws its own header nothing sits above the link, so it keeps its full height at the top. */
#app>.fsbar:first-child,.pane.l>.fsbar:first-child{margin-top:0}.fsbar .link{font-size:12.5px}
#app.is-split{height:100vh;box-sizing:border-box;display:flex;flex-direction:column}
.faq .bl[hidden]{display:none}
button.btop{display:block;width:calc(100% + 36px);margin:-18px -18px 14px;padding:0;border:0;background:none;cursor:pointer}button.btop:focus-visible{outline:3px solid var(--a1);outline-offset:-3px}.btop .banner{aspect-ratio:auto;height:auto;max-height:260px}button.btop .banner{width:100%;margin:0}#app.is-split .btop{flex:none;width:100%;margin:0 0 14px;text-align:center}#app.is-split .btop .banner{display:inline-block;vertical-align:top;width:auto;max-width:100%;max-height:min(180px,24vh);margin:0;border:0;border-radius:14px}
.split{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px}
.split .pane{min-height:0;overflow:auto;padding-bottom:18px}.split .pane.r{border-left:1px solid var(--line);padding-left:20px}
.split .pane.l .grid{grid-template-columns:1fr 1fr}.split .banner{width:100%;margin:0 0 14px;border-radius:14px;max-height:160px;aspect-ratio:auto;object-fit:cover}
.split .fly{left:50%}#app.is-split .stk{right:calc(50% + 14px)}.splithint{margin-top:40px;padding:22px;border:1px dashed var(--line);border-radius:16px;text-align:center}.splithint b{display:block;font-size:16px;margin-bottom:6px}.splithint span{color:var(--muted);font-size:13.5px}
.langs{display:flex;flex-wrap:wrap;gap:6px;margin:-6px 0 12px;justify-content:flex-end}.lang{font:inherit;font-size:12px;line-height:1;padding:7px 10px;border-radius:999px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;cursor:pointer;opacity:.8}.lang.on{background:var(--a1,#888);color:var(--ink,#111);border-color:transparent;opacity:1;font-weight:600}
[dir=rtl] .head,[dir=rtl] .tile,[dir=rtl] .contact{direction:rtl}[dir=rtl] input,[dir=rtl] textarea{text-align:right}.banner{display:block;width:calc(100% + 36px);margin:-18px -18px 14px;aspect-ratio:1.91/1;object-fit:cover;background:rgba(255,255,255,.04);border-bottom:2px solid var(--a2,rgba(255,255,255,.1));position:relative}
.head>svg{width:26px;height:36px;flex:none}
.head .t{font-weight:700;font-size:17px;letter-spacing:-.01em}
.head .s{color:var(--muted);font-size:13px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;position:relative}
@media (max-width:520px){.grid{grid-template-columns:1fr}}
.mxs{margin-bottom:12px}.mwall{position:relative;direction:ltr;overflow:hidden;margin:0 0 12px;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
.mwt{display:flex;width:max-content;animation:mwall var(--d) linear infinite}.mwall:hover .mwt,.mwall:focus-within .mwt,.mwall:active .mwt{animation-play-state:paused}
@keyframes mwall{to{transform:translateX(-50%)}}
.mwi{all:unset;box-sizing:border-box;flex:none;width:96px;margin-right:10px;padding:8px 4px;display:grid;justify-items:center;align-content:start;gap:6px;border-radius:14px;text-align:center}
button.mwi{cursor:pointer}button.mwi:hover,button.mwi:focus-visible{background:var(--card2)}button.mwi:focus-visible{outline:2px solid var(--a1);outline-offset:-2px}
.mwp{width:52px;height:52px;border-radius:14px;display:grid;place-items:center;overflow:hidden;background:var(--card2);border:1px solid var(--line);font-weight:700;font-size:19px}.mwp svg{width:24px;height:24px;fill:none;stroke:var(--a1);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.mwp.img{background:#fff}.mwp img{width:100%;height:100%;object-fit:contain}
.mwi span{font-size:11.5px;line-height:1.3;color:var(--muted);max-width:88px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.deck{outline:none;display:flex;flex-direction:column;gap:10px}.deck.fs{min-height:calc(100vh - 40px)}
.dkp{height:4px;border-radius:99px;background:var(--card2);overflow:hidden}.dkp i{display:block;height:100%;background:linear-gradient(90deg,var(--a1),var(--a2));transition:width .25s ease}
.dks{position:relative;flex:1;display:grid;place-items:center;border-radius:14px;overflow:hidden;background:var(--card2);touch-action:pan-y}.deck:not(.fs) .dks{aspect-ratio:var(--r)}
.dks img{display:block;max-width:100%;object-fit:contain;user-select:none;-webkit-user-drag:none}.deck:not(.fs) .dks img{width:100%;height:100%}.deck.fs .dks img{max-height:calc(100vh - 118px);width:100%}
.dkm{position:absolute;inset:0;display:grid;place-items:center;padding:20px;text-align:center;color:var(--muted)}.dkm[hidden]{display:none}
.dkn{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dkn b{flex:1;min-width:0;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dkn span{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}.dkn .btn[disabled]{opacity:.4;cursor:default}
@media (prefers-reduced-motion:reduce){.mwt{animation:none;width:auto;overflow-x:auto}.mwt .dup{display:none!important}.dkp i{transition:none}}
.tile{all:unset;box-sizing:border-box;cursor:pointer;display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:16px;background:var(--card);border:1px solid var(--line);transition:transform .15s ease,border-color .15s ease}
.tile:hover,.tile:focus-visible{transform:translateY(-2px);border-color:var(--a2)}
.ic{flex:none;width:36px;height:36px;border-radius:11px;display:grid;place-items:center;background:linear-gradient(135deg,var(--a1),var(--a2))}
.ic svg{width:19px;height:19px;fill:none;stroke:var(--ink);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.tile .tt{font-weight:650;font-size:15px}
.tile .dd{color:var(--muted);font-size:13px;margin-top:2px}
.tile.hero{grid-column:1/-1;padding:18px;border:1px solid transparent;background:linear-gradient(var(--bg),var(--bg)) padding-box,linear-gradient(110deg,var(--a1),var(--a2)) border-box}
.tile.hero .ic{width:44px;height:44px;border-radius:13px}
.tile.hero .tt{font-size:18px}
.tile.wide{grid-column:1/-1}
.badge{display:inline-block;margin-left:8px;font-size:11px;font-weight:700;color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2));border-radius:999px;padding:2px 8px;vertical-align:2px}
.contact{margin-top:12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:16px;border:1px dashed var(--line)}
.contact .ct{flex:1;min-width:180px}
.contact .ct b{display:block;font-size:14px}
.contact .ct span{color:var(--muted);font-size:12.5px}
.btn{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:7px;font-weight:650;font-size:13px;padding:8px 13px;border-radius:999px;border:1px solid var(--line);background:var(--card)}
.btn svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.btn.wa{background:#25d366;color:#0b141a;border-color:transparent}
.acts{margin-top:12px;gap:8px}
.acts .btn{font-size:12.5px;padding:7px 12px}
.btn:hover,.btn:focus-visible{filter:brightness(1.08)}
.empty{color:var(--muted);padding:8px 0}
.soon{margin:14px 0 6px;padding:48px 16px;border:1px dashed var(--line);border-radius:16px;text-align:center}
.soon b{display:block;font-size:22px;line-height:1.25;background:linear-gradient(90deg,var(--a1),var(--a2));-webkit-background-clip:text;background-clip:text;color:transparent}
.bar-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.bar-top h3{font-size:17px}
.link{all:unset;cursor:pointer;font-size:13px;font-weight:600;color:var(--a2)}
:root[data-theme=light] .link{color:var(--fg);text-decoration:underline}
.form{display:grid;gap:12px;padding:16px;border-radius:16px;background:var(--card);border:1px solid var(--line);position:relative}
.form .hint{color:var(--muted);font-size:13px}
.form label{display:grid;gap:6px;font-size:13px;font-weight:600;align-content:start}
.form label span{overflow-wrap:anywhere}
.form label small{font-weight:400;color:var(--muted)}
.form input,.form textarea{font:inherit;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 12px;outline:none;width:100%;color-scheme:dark}
:root[data-theme=light] .form input,:root[data-theme=light] .form textarea{color-scheme:light}
.form textarea{min-height:76px;resize:vertical}
.form input:focus,.form textarea:focus{border-color:var(--a2)}
.row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.row.three{grid-template-columns:1fr 1fr 96px}
@media (max-width:520px){.row,.row.three{grid-template-columns:1fr}}
.actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.primary{all:unset;cursor:pointer;font-weight:700;font-size:14px;padding:11px 18px;border-radius:999px;color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2))}
.err{color:#ff8a8a;font-size:13px}
.qlabel{font-size:12px;color:var(--muted)}
.q{all:unset;cursor:pointer;font-size:12.5px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:var(--bg)}
.q:hover,.q:focus-visible{border-color:var(--a2)}
.sent{padding:14px;border-radius:16px;background:var(--card);border:1px solid var(--line)}
.sent b{display:block;margin-bottom:4px}
.sent p{color:var(--muted);font-size:13px}
.askhint .askdown{display:flex;align-items:center;gap:8px;margin-top:10px;font-weight:600;font-size:14px}
.askhint .arrow{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:999px;color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2));animation:askdown 1.4s ease-in-out infinite}
@keyframes askdown{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
@media (prefers-reduced-motion:reduce){.askhint .arrow{animation:none}}
.note{color:var(--muted);font-size:12px;margin-top:10px}
label.check{display:flex;gap:8px;align-items:flex-start;font-size:13px;margin:6px 0}label.check input{width:auto;min-height:0;margin:2px 0 0;flex:none}
.list{display:grid;gap:10px}
.cat{font-size:11.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin-top:4px}
.it{padding:13px 14px;border-radius:16px;background:var(--card);border:1px solid var(--line)}
.it .nm{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.it .nm b{font-size:15px}
.it .pr{font-weight:700;white-space:nowrap}
.it .bl{font-size:13px;color:var(--muted);margin-top:3px}
.it.ph{display:grid;grid-template-columns:64px 1fr;gap:12px;align-items:start}
.thumb{width:64px;height:64px;border-radius:12px;object-fit:cover;background:var(--line);display:block}
.photo{width:100%;max-width:420px;aspect-ratio:4/3;border-radius:16px;object-fit:cover;background:var(--line);display:block;margin:4px 0 12px}
.it .acts{display:flex;gap:8px;margin-top:10px}
.qty{display:flex;align-items:center;gap:10px;margin-top:10px;font-weight:650}
.step{all:unset;cursor:pointer;width:30px;height:30px;border-radius:999px;display:grid;place-items:center;border:1px solid var(--line);background:var(--bg);font-size:17px}
.step[disabled]{opacity:.35;cursor:default}
.btn.go{color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2));border-color:transparent}
.primary[disabled]{opacity:.55;cursor:default}
.qs{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.q.on{color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2));border-color:transparent;font-weight:650}
.sum{display:flex;gap:16px;flex-wrap:wrap;padding:12px 14px;border-radius:14px;background:var(--card);border:1px solid var(--line);margin:10px 0 12px}
.sum b{font-size:18px;display:block}
.sum span{color:var(--muted);font-size:13px}
.tbl{width:100%;table-layout:fixed;border-collapse:collapse;font-size:13.5px;margin-top:10px}
.tbl td{padding:8px 0;border-top:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}
.tbl td:first-child{color:var(--muted);width:90px}
.tbl td .link{white-space:normal;overflow-wrap:anywhere;font-size:inherit;letter-spacing:0;text-transform:none}
.sent ol{padding-left:18px;display:grid;gap:4px;font-size:13px;margin-top:6px}
.sent strong{color:var(--fg)}
.pay{margin-top:12px;padding:14px;border-radius:16px;border:1px solid var(--line);background:linear-gradient(135deg,var(--glow),transparent)}
.pay .amt{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.pay .amt b{font-size:22px}
.pay .amt span{color:var(--muted);font-size:12.5px}
.pay .tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.04em;background:#f5b94233;color:#f5b942}
.pay .actions{margin-top:10px}
.pay p{color:var(--muted);font-size:12.5px;margin-top:8px}
.paid{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-weight:700;font-size:13px;background:#2fbf7133;color:#2fbf71}
.wait{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-weight:700;font-size:13px;background:var(--card);color:var(--muted);border:1px solid var(--line)}
.actions.sticky{margin-top:12px}
.navs{display:flex;gap:14px;align-items:center;flex:none}
.rowb{all:unset;display:block;width:100%;cursor:pointer;box-sizing:border-box}
.rowb:hover b,.rowb:focus-visible b{text-decoration:underline}
.clamp{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
.find{display:flex;gap:8px;margin:10px 0 2px}
.find input{flex:1;min-width:0;font:inherit;color:var(--fg);background:var(--card);border:1px solid var(--line);border-radius:999px;padding:8px 14px;outline:none}
.find input:focus{border-color:var(--a2)}
.q small{opacity:.7;margin-left:3px}
.tag{font-size:12.5px;padding:5px 11px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.soc .follow{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}
.soc .follow::-webkit-scrollbar,.soc .rail::-webkit-scrollbar{display:none}
.soc .fl{all:unset;cursor:pointer;flex:none;display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:650;padding:6px 12px 6px 6px;border-radius:999px;border:1px solid var(--line);background:var(--card)}
.soc .fl:hover,.soc .fl:focus-visible{border-color:var(--a2)}
/* 0.135.0 (followCards): each network to follow is a large button: a tile in the network's colour, its name and its address. */
.soc .follow.big{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;overflow:visible;padding:4px 0 12px}
.soc .flc{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;min-width:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card)}
.soc .flc:hover,.soc .flc:focus-visible{border-color:var(--a2)}
.soc .flc .flg{display:grid;place-items:center;height:84px;font-size:34px;font-weight:800;letter-spacing:-.02em;color:#fff;background:linear-gradient(135deg,var(--nc,#666),color-mix(in srgb,var(--nc,#666) 55%,#000))}
.soc .flc .flt{display:flex;flex-direction:column;gap:2px;padding:10px 12px;min-width:0}
.soc .flc .flt b{font-size:14px}
.soc .flc .flt em{font-style:normal;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nb{flex:none;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:999px;color:#fff;font-size:10.5px;font-weight:800;letter-spacing:-.02em;background:var(--nc,#666)}
.soc .feat{all:unset;box-sizing:border-box;cursor:pointer;display:block;width:100%;border-radius:18px;overflow:hidden;border:1px solid var(--line);background:var(--card);margin:6px 0 12px}
.soc .feat .pic{aspect-ratio:16/9}
.soc .pic{position:relative;width:100%;background:linear-gradient(135deg,var(--nc,#555),transparent 120%),var(--card);display:grid;place-items:center;overflow:hidden}
.soc .pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.soc .pic .big{font-size:30px;font-weight:800;color:#fff;opacity:.85}
.soc .pic .nb{position:absolute;left:10px;top:10px;width:26px;height:26px;box-shadow:0 2px 8px rgba(0,0,0,.35)}
.soc .pin{position:absolute;right:10px;top:10px;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff}
.soc .bd{padding:12px 14px 14px}
.soc .bd .kd{font-size:11.5px;color:var(--muted)}
.soc .bd b{display:block;margin-top:3px;font-size:15px;line-height:1.3}
.soc .bd p{color:var(--muted);font-size:13px;margin-top:4px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.soc .rail{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px;margin:0 -2px}
.soc .sc{all:unset;box-sizing:border-box;cursor:pointer;flex:none;width:210px;scroll-snap-align:start;border-radius:16px;overflow:hidden;border:1px solid var(--line);background:var(--card)}
.soc .sc:hover,.soc .sc:focus-visible,.soc .feat:hover,.soc .feat:focus-visible{border-color:var(--a2)}
.soc .sc .pic{aspect-ratio:4/3}
.soc .sc .bd{padding:10px 12px 12px}
.soc .sc .bd b{font-size:13.5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.soc .sc .bd p{-webkit-line-clamp:2;font-size:12.5px}
/* 0.35.0: a YouTube video plays in the card; a Short is upright, as a tile and as a player. */
.soc .play{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(0,0,0,.62);box-shadow:0 2px 12px rgba(0,0,0,.4)}
.soc .play::after{content:"";position:absolute;left:21px;top:15px;border-style:solid;border-width:11px 0 11px 17px;border-color:transparent transparent transparent #fff}
.soc .sc .play{width:40px;height:40px;margin:-20px 0 0 -20px}
.soc .sc .play::after{left:16px;top:12px;border-width:8px 0 8px 13px}
.soc .feat.short{display:flex;align-items:stretch}
.soc .feat.short .pic{flex:none;width:42%;max-width:190px;aspect-ratio:9/16}
.soc .feat.short .bd{flex:1;min-width:0;align-self:center}
.soc.vids .rail{align-items:flex-start}
.soc .sc.short{width:150px}
.soc .sc.short .pic{aspect-ratio:9/16}
.soc .player{position:relative;width:100%;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#000;margin:10px 0 2px}
/* 0.134.0 (tourPopup): a tour in a popup over the card. Inline it sits near the button that opened it; full screen it fills the screen. */
.tourpop{position:absolute;inset:0;min-height:100%;z-index:60;background:rgba(0,0,0,.62)}
.tourpop .tbox{position:absolute;left:8px;right:8px;display:flex;flex-direction:column;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.5)}
.tourpop.full{position:fixed}
.tourpop.full .tbox{top:8px!important;bottom:8px;height:auto!important}
.tourpop .tbar{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 12px;border-bottom:1px solid var(--line)}
.tourpop .tt{flex:1;min-width:0;display:flex;flex-direction:column}
.tourpop .tt b,.tourpop .tt span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tourpop .tt span{font-size:12px;color:var(--muted)}
.tourpop .tx{flex:none;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--fg);font-size:20px;line-height:1;cursor:pointer}
.tourpop .tframe{flex:1;min-height:0;position:relative;background:#000}
.tourpop .tframe iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff}
.tourpop .tframe .empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;color:#fff}
.tourpop .note{margin:0;padding:8px 12px}
[data-style=terminal] body:has(.tourpop iframe)::after{display:none}
.soc .player.short{aspect-ratio:9/16;width:min(100%,290px);margin-left:auto;margin-right:auto}
.soc .player img,.soc .player iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.soc .player img{object-fit:cover}
.soc .player .ph{all:unset;cursor:pointer;position:absolute;inset:0}
.soc .vbd{padding:10px 2px 12px}
.soc .vbd p{-webkit-line-clamp:6}
.stay h4{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin:16px 0 8px;font-weight:650}
.calhd{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.calhd b{font-size:15px}
.calnav{all:unset;cursor:pointer;width:30px;height:30px;border-radius:999px;display:grid;place-items:center;border:1px solid var(--line);background:var(--bg);font-size:16px}
.calnav[disabled]{opacity:.3;cursor:default}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.cal .dw{font-size:11px;color:var(--muted);text-align:center;padding:2px 0}
.cd{all:unset;box-sizing:border-box;cursor:pointer;border-radius:10px;padding:6px 2px;text-align:center;border:1px solid var(--line);background:var(--card);min-height:46px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.cd b{font-size:13.5px;font-weight:650}
.cd small{font-size:9.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.cd.past,.cd.closed{opacity:.3;cursor:default}
.cd.soldout{opacity:.45;cursor:default;text-decoration:line-through}
.cal.hc .cd.soldout{opacity:.5;text-decoration:none;background:var(--line);border-color:transparent;color:var(--muted)}.cal.hc .cd.soldout[data-ends]{cursor:pointer;opacity:.75}
.cd.in,.cal.hc .cd.in{background:var(--glow);border-color:var(--a2)}
.cd.start,.cd.end{color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2));border-color:transparent}
.cd.start small,.cd.end small{color:var(--ink);opacity:.8}
.cd.blank{visibility:hidden}
.guest{display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid var(--line)}
.guest:first-of-type{border-top:0}
.guest .qty{margin:0}
.gpick .gnum{width:40px;min-height:0;padding:5px 2px;text-align:center;font:inherit;font-weight:650;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:10px;outline:none}.gpick .gnum:focus{border-color:var(--a2)}.gpick .err{margin:-2px 0 6px}.gpick .gline{margin-top:6px}
.form select{font:inherit;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 12px;outline:none;width:100%;color-scheme:dark}:root[data-theme=light] .form select{color-scheme:light}.form select:focus{border-color:var(--a2)}
.form input[aria-invalid=true],.gpick .gnum[aria-invalid=true]{border-color:#e5484d;box-shadow:0 0 0 1px #e5484d}.planat{margin:8px 0;padding:12px 14px}
.bfit{display:inline-block;font-size:11.5px;font-weight:700;padding:3px 9px;margin-bottom:6px;border-radius:999px;color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2))}.hfit{margin:18px 0 2px}.hsort{margin:10px 0}.ctrip .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.form label .err{font-weight:400;text-transform:none;letter-spacing:normal}
.room.pic{padding:0;overflow:hidden}
.room.pic .rpic{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:var(--line)}
.room.pic .rbody{padding:13px 14px}
.room .chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
.room .chip{font-size:11.5px;padding:3px 9px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.room .chip.left{color:#f5b942;border-color:#f5b94266}
.room .per{font-size:12.5px;color:var(--muted)}
.ldesc{margin-top:10px;font-size:13px;line-height:1.5;color:var(--muted)}.ldesc .ld{flex:none;width:4px;height:4px;margin:.6em 4px 0 2px;border-radius:50%;background:currentColor;opacity:.55}.ldesc ul{list-style:none;margin:0;padding:0}.ldesc .link{font-size:inherit;padding:0;margin:0}
.ldesc .lstrip{display:flex;overflow-x:auto;padding:10px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);scrollbar-width:none}.ldesc .lstrip::-webkit-scrollbar{display:none}
.ldesc .lcell{flex:1 0 auto;min-width:64px;padding:0 12px;border-left:1px solid var(--line);display:flex;flex-direction:column;gap:1px}.ldesc .lcell:first-child{padding-left:0;border-left:0}
.ldesc .lcell .lico{font-size:17px;line-height:1.2;height:1.2em;margin-bottom:3px}.ldesc .lcell b{font-size:15px;color:var(--fg);font-weight:650}.ldesc .lcell small{font-size:11.5px;max-width:16ch}
.ldesc .llines{margin-top:8px}.ldesc .llines li{display:flex;gap:8px;padding:2px 0;color:var(--fg)}
.ldesc .llead{margin:10px 0 0;color:var(--fg)}
.ldesc details summary{cursor:pointer;list-style:none}.ldesc details summary::-webkit-details-marker{display:none}
.ldesc .lmore{margin-top:4px}.ldesc .lmore summary{font-size:12.5px;font-weight:600;color:var(--fg);text-decoration:underline;text-underline-offset:3px}.ldesc .lmore[open] summary{margin-bottom:4px}
.ldesc .llist li{display:flex;gap:8px;padding:5px 0;border-top:1px solid var(--line)}.ldesc .llist li:first-child{border-top:0}
.ldesc .lofh{margin:14px 0 6px;font-size:14px;font-weight:650;color:var(--fg)}
.ldesc .loffers{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px}.ldesc .loffers li{display:flex;gap:8px;align-items:flex-start;color:var(--fg)}
@media (max-width:340px){.ldesc .loffers{grid-template-columns:1fr}}
.ldesc .lall summary{display:inline-block;margin-top:10px;padding:7px 14px;border-radius:10px;border:1px solid var(--line);font-size:12.5px;font-weight:600;color:var(--fg)}.ldesc .lall .loff,.ldesc .lall[open] .lon{display:none}.ldesc .lall[open] .loff{display:inline}.ldesc .lall .loffers{margin-top:6px}.ldesc .lall[open]{display:flex;flex-direction:column-reverse;align-items:flex-start}
.room details{margin-top:8px;font-size:12.5px;color:var(--muted)}
.room details summary{cursor:pointer}
.room details div{display:flex;justify-content:space-between;padding:2px 0}
.room .addons{margin:10px 0 4px;border-top:1px solid var(--line)}.room .addons .ah{font-size:12px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);padding:8px 0 2px}.room .addons .arow{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0}.room .addons .arow span{display:block;font-size:12px;color:var(--muted)}.room .addons .qty{margin:0}.room .addons .btn.on{border-color:var(--a1);color:var(--fg)}.room .addons .an{font-size:13px;color:var(--muted);white-space:nowrap}.room details.hcal{color:var(--fg)}.room details.hcal summary{color:var(--muted);margin-bottom:4px}.room details.hcal .cal{display:grid;padding:0}.room details.hcal .calhd{align-items:center}
.pol{font-size:12.5px;color:var(--muted);margin-top:4px}
.testtag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.04em;background:#f5b94233;color:#f5b942;vertical-align:middle}
.about{color:var(--muted);font-size:13.5px;margin-top:8px}
.more{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
.more span{font-size:12px;color:var(--muted);margin-right:4px}
.pick{margin-bottom:12px}
.faq .bl{margin-top:8px;white-space:pre-line}
.sum.biz{align-items:center;justify-content:space-between;margin:0 0 12px}
.sum.biz b{font-size:15px}
.sum.sm b{font-size:14px}
.head .ic.logo{width:54px;height:54px;border-radius:15px;background:#fff;padding:6px;box-shadow:0 0 0 1px var(--line),0 6px 18px rgba(0,0,0,.25)}.head .ic.logo.full{background:transparent;padding:0;overflow:hidden}.head .ic.logo.full img{object-fit:cover;border-radius:15px}
.head .wm{flex:none;box-sizing:border-box;height:58px;max-width:200px;padding:7px 12px;border-radius:15px;background:#fff;display:grid;place-items:center;overflow:hidden;box-shadow:0 0 0 1px var(--line),0 6px 18px rgba(0,0,0,.25)}
.head .wm img{height:44px;width:auto;max-width:100%;object-fit:contain;display:block}
@media (max-width:420px){.head .wm{height:48px;max-width:150px}.head .wm img{height:34px}}
.cpick .cimg,.it .cimg,.sheet .cimg,.chouse .cimg,.tbox .cimg{width:100%;max-height:170px;object-fit:cover;border-radius:12px;margin:8px 0 4px;display:block}
.ctags{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.ccat,.ctag{font-size:11.5px;padding:3px 9px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}.ccat{background:var(--glow);color:inherit;border-color:transparent}
.cwhy{margin:8px 0 0;font-style:italic;line-height:1.45}.coffer{margin-top:8px;padding:8px 10px;border-radius:10px;border:1px dashed var(--a1);font-size:13px}.coffer b{color:var(--a1)}
.btn.on{border-color:var(--a1);color:var(--a1)}.ctrip{margin-top:12px;padding:12px 14px;border-radius:14px;background:var(--card);border:1px solid var(--a1)}.ctrip span{display:block;color:var(--muted);font-size:13px;margin-top:3px}
.cgrid{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));margin-top:10px}.ctile{text-align:left;padding:12px;border-radius:14px;background:var(--card);border:1px solid var(--line);color:inherit;cursor:pointer;font:inherit}.ctile small{display:block;color:var(--a1);font-size:11px;text-transform:uppercase;letter-spacing:.04em}.ctile b{display:block;margin:3px 0}.ctile span{color:var(--muted);font-size:12.5px;line-height:1.35}
/* 0.136.0 (areaPictures): an area topic's picture across the top of its tile. */
.ctile .ctimg{display:block;width:calc(100% + 24px);margin:-12px -12px 10px;height:110px;object-fit:cover;border-radius:14px 14px 0 0}
.cq{display:block;width:100%;text-align:left;margin-top:6px;padding:9px 12px;border-radius:12px;background:var(--card);border:1px solid var(--line);color:inherit;font:inherit;font-size:13.5px;cursor:pointer}.cq:hover{border-color:var(--a1)}
.ggrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:8px}.ggrid .chouse{grid-column:1/-1;margin-top:0}
.gcard{border-radius:14px;overflow:hidden;background:var(--card);border:1px solid var(--line);display:flex;flex-direction:column}.gcard img{width:100%;height:150px;object-fit:cover;display:block;background:var(--line)}.gcard .gbody{padding:10px 12px 12px}.gcard b{display:block;font-size:15px}.gcard small{display:block;color:var(--muted);margin-top:2px}.gcard p{margin:6px 0 0;line-height:1.45;color:var(--muted)}
.mptot{display:flex;gap:10px;margin-top:14px}.mptot div{flex:1;padding:10px 12px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.mptot span{display:block;color:var(--muted);font-size:12.5px}.mptot b{display:block;font-size:18px;margin-top:2px}.mpq{color:var(--muted);font-weight:600;white-space:nowrap}.mpwarn{font-style:italic}.mphead{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:14px}.mphead .qlabel{margin-top:0}
.sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}button.scard{display:flex;flex-direction:column;width:100%;box-sizing:border-box;padding:0;overflow:hidden;text-align:left;font:inherit;color:inherit;cursor:pointer;border-radius:16px;background:var(--card);border:1px solid var(--line)}button.scard.on{border-color:var(--a2);box-shadow:0 0 0 1px var(--a2) inset}.scard img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:var(--line)}.scard .sbody{display:block;padding:11px 13px 13px;min-width:0}.scard b{display:block;font-size:15px;overflow-wrap:anywhere}.scard em{display:block;font-style:normal;color:var(--a2);margin-top:2px}.scard small{display:block;font-size:13px;line-height:1.45;color:var(--muted);margin-top:5px;overflow-wrap:anywhere}
.scard .sclamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.scard .smore{display:block;margin-top:9px;font-size:12.5px;font-weight:600;color:var(--a2)}
.stiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}button.stile{display:flex;flex-direction:column;width:100%;box-sizing:border-box;padding:0;overflow:hidden;text-align:left;font:inherit;color:inherit;cursor:pointer;border-radius:12px;background:var(--card);border:1px solid var(--line)}.stile img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:var(--line)}.stile span{display:block;padding:8px 10px 10px;font-size:13px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
.sgalw{position:relative;margin-top:10px}.sgal{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:16px}.sgal::-webkit-scrollbar{display:none}.sgal img{flex:0 0 100%;width:100%;min-width:0;aspect-ratio:16/10;object-fit:cover;scroll-snap-align:center;border-radius:16px;background:var(--line)}
.sgaln{position:absolute;inset-inline-end:10px;bottom:10px;font-size:12px;font-weight:600;color:#fff;background:rgba(12,15,22,.65);padding:3px 10px;border-radius:999px}button.sgalb{all:unset;position:absolute;top:50%;transform:translateY(-50%);width:34px;height:34px;border-radius:999px;display:grid;place-items:center;cursor:pointer;font-size:20px;color:#fff;background:rgba(12,15,22,.6)}button.sgalb.pv{left:8px}button.sgalb.nx{right:8px}
.spage h4{font-size:18px;line-height:1.3;margin:14px 0 2px;overflow-wrap:anywhere}.spage .sprice{color:var(--a2);font-weight:600}.spage .tbl{table-layout:fixed}.spage .tbl td{overflow-wrap:anywhere}.spage .tbl td:first-child{width:42%}.spage .tbl td:last-child{font-weight:600}.spage .about{overflow-wrap:anywhere;white-space:pre-line}
.trail span{display:block;margin-top:4px;overflow-wrap:anywhere}.trail .link{display:inline-block;margin-top:8px}
.askbox{margin-top:16px;padding:16px;border-radius:16px;border:1px solid var(--a2);background:color-mix(in srgb,var(--a2) 12%,var(--card));text-align:start}.askbox .askh{display:flex;align-items:center;gap:8px;color:var(--a2)}.askbox .askh svg{width:22px;height:22px;flex:none;fill:currentColor}.askbox .askh b{font-size:18px;line-height:1.25;color:var(--fg)}.askbox p{margin:6px 0 0;font-size:13.5px;color:var(--muted)}
.askgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:12px}.askbox .askgrid .q{width:100%;box-sizing:border-box;padding:12px 14px;font-size:14.5px;font-weight:600;text-align:start;white-space:normal;border-color:var(--a2);border-radius:12px}.askbox .find{margin-top:10px}.askbox .note{text-align:start}
button.tlink{all:unset;cursor:pointer;color:var(--a2);font-weight:600;text-decoration:underline;overflow-wrap:anywhere}
.drow{display:flex;gap:14px;align-items:center}button.srow{width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer}button.srow.on{border-color:var(--a2);box-shadow:0 0 0 1px var(--a2) inset}.drow img{flex:none;width:96px;height:96px;object-fit:cover;border-radius:12px}.drow .dtx{flex:1;min-width:0}.drow .pr{color:var(--a2)}
.gsec{position:relative;margin-top:16px;border-radius:14px;overflow:hidden;border:1px solid var(--line);background:var(--line)}.gsec img{width:100%;height:110px;object-fit:cover;display:block}.gsec span{position:absolute;left:0;right:0;bottom:0;padding:26px 14px 10px;background:linear-gradient(transparent,rgba(0,0,0,.72));color:#fff;font-weight:700;font-size:15px;letter-spacing:.02em}
.chouse{margin-top:6px;padding:10px 12px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.chouse summary{cursor:pointer;display:flex;justify-content:space-between;gap:8px}.chouse summary small{color:var(--muted)}.chouse p{margin:8px 0 0;line-height:1.45}
.tdot svg,.tki svg,.tcodebar svg,.tcov .tph svg{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.tdot{color:var(--a1)}.tki{color:var(--muted)}.tpc .nm{display:flex;justify-content:space-between;gap:10px;padding-bottom:6px}.tcard .nm{display:flex;justify-content:space-between;align-items:center;gap:10px}.tsum+.qlabel{margin-top:12px}
.tlist{display:grid;gap:12px;margin-top:10px}.tcard{display:block;width:100%;text-align:left;padding:0;border-radius:18px;overflow:hidden;background:var(--card);border:1px solid var(--line);color:inherit;font:inherit;cursor:pointer}.tcard .tbody{padding:10px 14px 12px}.tcard p{margin:0 0 6px;color:var(--muted);font-size:13.5px;line-height:1.4}.tgo{color:var(--a1);font-size:13px;font-weight:600}
.tcov{position:relative;height:150px;background:linear-gradient(135deg,var(--a1),var(--a2));overflow:hidden}.tcov.big{height:210px;border-radius:18px;margin-top:6px}.tcov img{width:100%;height:100%;object-fit:cover;display:block}.tcov .tph,.tday .tph{position:absolute;inset:0;display:grid;place-items:center;color:var(--ink);font-size:30px;font-weight:800}.tcov .tph svg{width:44px;height:44px}
.tcap{position:absolute;left:0;right:0;bottom:0;padding:28px 14px 12px;background:linear-gradient(180deg,transparent,rgba(5,7,14,.86));color:#fff}.tcap small{display:block;font-size:11.5px;opacity:.85;text-transform:uppercase;letter-spacing:.04em}.tcap b{display:block;font-size:18px;line-height:1.2;margin:2px 0}.tcov.big .tcap b{font-size:21px}.tcap span{font-size:12.5px;opacity:.9}
.tcodebar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding:10px 12px;border-radius:14px;border:1px dashed var(--a1)}.tcodebar span{display:flex;align-items:center;gap:8px;font-size:13.5px}.tcodebar svg{width:18px;height:18px;flex:none}
.tsum{margin:10px 0 0;line-height:1.5}.task{display:flex;gap:8px;margin-top:12px;padding:6px;border-radius:999px;background:var(--card);border:1px solid var(--a1)}.task input{flex:1;min-width:0;border:0;background:transparent;color:inherit;font:inherit;padding:6px 10px;outline:none}.task .btn{border-radius:999px;white-space:nowrap}
.tcon{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;padding:12px 14px;border-radius:14px;background:var(--card);border:1px solid var(--line)}.tcon small{display:block;color:var(--a1);font-size:11px;text-transform:uppercase;letter-spacing:.04em}.tcon b{display:block}.tcon span{color:var(--muted);font-size:12.5px}.tcon .acts{display:flex;gap:8px;flex-wrap:wrap}
.tdays{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-top:4px}.tday{position:relative;display:block;padding:0;text-align:left;border-radius:16px;overflow:hidden;background:var(--card);border:1px solid var(--line);color:inherit;font:inherit;cursor:pointer;transition:transform .12s}.tday:hover{transform:translateY(-2px);border-color:var(--a1)}.tday img,.tday .tph{width:100%;height:96px;object-fit:cover;display:block;position:relative;background:linear-gradient(135deg,var(--a1),var(--a2))}.tdi{padding:8px 10px 10px}.tdi small{display:block;color:var(--a1);font-size:11px;font-weight:600}.tdi b{display:block;font-size:13.5px;line-height:1.25;margin:2px 0}.tdi span{color:var(--muted);font-size:12px}.tki{display:flex;gap:4px;margin-top:6px}.tki i svg{width:15px;height:15px;opacity:.75}
@media (min-width:640px){.tdays{grid-template-columns:repeat(auto-fill,minmax(190px,1fr))}.tday img,.tday .tph{height:120px}}
.tdhero{position:relative;height:200px;border-radius:18px;overflow:hidden;margin-top:6px;background:linear-gradient(135deg,var(--a1),var(--a2))}.tdhero img{width:100%;height:100%;object-fit:cover;display:block}.tdhero .tcap b{font-size:20px}
.ttl{position:relative;margin-top:6px}.titem{display:grid;grid-template-columns:44px 30px minmax(0,1fr);gap:6px;position:relative}.titem::before{content:"";position:absolute;left:58px;top:30px;bottom:-6px;border-left:2px dotted var(--line)}.titem:last-child::before{display:none}.ttime{font-size:12.5px;font-weight:700;padding-top:8px;text-align:right;color:var(--a1)}.tdot{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--glow);border:1px solid var(--a1);margin-top:3px;z-index:1}.tdot svg{width:16px;height:16px}
.tbox{margin-bottom:10px;padding:10px 12px;border-radius:14px;background:var(--card);border:1px solid var(--line)}.tbox small{display:block;color:var(--muted);font-size:11.5px;text-transform:uppercase;letter-spacing:.03em}.tbox b{display:block;margin:2px 0}.tbox p{margin:6px 0 0;font-size:13.5px;line-height:1.45}.tbox .tadr{color:var(--muted);font-size:12.5px;margin-top:4px}.tbox .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.tbox .acts .btn{padding:6px 10px;font-size:12.5px}
.troute{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;margin-top:4px}.troute b{display:inline;font-size:15px;margin:0}.troute small{display:inline;text-transform:none;font-size:12.5px;color:var(--a1)}.troute span{color:var(--muted)}.tref{margin-top:6px;font-size:12.5px;padding:5px 9px;border-radius:9px;background:var(--glow);display:inline-block}.tref b{display:inline;letter-spacing:.05em}
.tinc{margin:6px 0 0;padding:0;list-style:none}.tinc li{padding:3px 0;font-size:13.5px}.tinc.ex li{color:var(--muted)}.tnav{justify-content:space-between}
.tprice{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;padding:12px 14px;border-radius:14px;background:var(--card);border:1px solid var(--a1);color:inherit;font:inherit;text-align:left;cursor:pointer}.tprice small{display:block;color:var(--a1);font-size:11px;text-transform:uppercase}.tprice b{display:block;font-size:20px}.tprice span span{color:var(--muted);font-size:12.5px}
.tpc{margin-top:12px;padding:10px 14px;border-radius:14px;background:var(--card);border:1px solid var(--line)}.tpl{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13.5px}.tpl small{display:block;color:var(--muted);font-size:12px}.tpl b{white-space:nowrap}.tpt{margin-top:14px}
.vcredits{margin-top:10px;font-size:11px;line-height:1.45;color:var(--muted)}.tlsw{display:flex;align-items:center;gap:6px;margin:2px 0 8px;font-size:12.5px;color:var(--muted)}.tlsw .q{margin:0;padding:4px 10px;font-size:12.5px}.visit{margin-top:4px}.vhero{position:relative;margin:0 0 12px;aspect-ratio:1125/420;overflow:hidden;border-radius:16px;background:var(--card)}.vhero img{width:100%;height:100%;object-fit:cover;display:block}.vcred{position:absolute;right:6px;bottom:4px;max-width:70%;font-size:9.5px;line-height:1.2;color:#fff;opacity:.85;text-shadow:0 1px 2px rgba(0,0,0,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vhead{position:relative;padding-top:12px}.vhead::before{content:"";position:absolute;top:0;left:0;width:72px;height:4px;border-radius:2px;background:linear-gradient(90deg,var(--a1) 0 40%,var(--a2) 40% 70%,var(--ink) 70% 100%)}.veye{font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}.vhead h1{margin:4px 0 2px;font-size:22px;line-height:1.2}.vtag{color:var(--a1);font-weight:650;font-size:14px}.vmuted{color:var(--muted);font-size:13.5px;line-height:1.45}.vmuted.small,.small.vmuted{font-size:12.5px}.vhead p{margin:6px 0 0}.vbadge{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:var(--glow);color:var(--a1);text-transform:none;letter-spacing:0}.center{text-align:center}
.vplan,.vpanel{margin-top:14px;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--card)}.vplan h2{margin:0 0 6px;font-size:15.5px}.vdays{list-style:none;margin:0;padding:0}.vday{padding:12px 0;border-top:1px solid var(--line)}.vday:first-child{border-top:0;padding-top:4px}.vdh{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px;font-size:13.5px}.vchip{background:var(--a1);color:var(--ink);border-radius:999px;padding:2px 10px;font-size:12.5px;font-weight:700}
.vtiles{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:10px}.vtile{display:grid;grid-template-columns:112px 1fr;gap:12px;width:100%;padding:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--bg);color:inherit;font:inherit;text-align:left}button.vtile{cursor:pointer}button.vtile:hover,.vday.open>button.vtile{border-color:var(--a1)}.vday.open .vtiles .vtile{grid-template-columns:88px 1fr}
.vthumb{position:relative;min-height:96px;display:flex;align-items:center;justify-content:center;overflow:hidden}.vthumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1}.vti svg{width:28px;height:28px;fill:none;stroke:var(--ink);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;opacity:.75}.vthumb .vcred{z-index:2;font-size:8.5px;right:4px;bottom:3px}
.tone-sky{background:linear-gradient(135deg,#cfe6fb,#7db4ea)}.tone-sun{background:linear-gradient(135deg,#fff3bf,#f2c14e)}.tone-sea{background:linear-gradient(135deg,#c9f0ea,#6fcfc2)}.tone-leaf{background:linear-gradient(135deg,#d3efd9,#6fc48a)}.tone-clay{background:linear-gradient(135deg,#f6d9c8,#d98b5f)}.tone-plain{background:linear-gradient(135deg,var(--a1),var(--a2))}
.vbody{padding:10px 12px 10px 0;min-width:0}.vwhen{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--a1)}.vtt{font-weight:650;font-size:14.5px;margin-top:1px}.vblurb{margin-top:4px;font-size:13.5px;line-height:1.45}.vtip{margin-top:8px;padding:6px 9px;border-radius:9px;background:var(--glow);font-size:12.5px;line-height:1.4}.vtip b{margin-right:4px}.vtip.ref b{font-weight:600}.vrow{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px}.vgo{color:var(--a1);font-size:12.5px;font-weight:650;white-space:nowrap}.vprice{font-weight:650}
.vopen{margin:4px 0 0 0;padding-left:10px;border-left:2px solid var(--a1)}.vmeals{margin-top:8px}.vlinks{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px}.vlinks .link{font-size:12.5px;font-weight:600;color:var(--a1);padding:0}
.vlist{display:grid;gap:12px;margin-top:10px}.vtrip{display:block;width:100%;padding:0;text-align:left;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--card);color:inherit;font:inherit;cursor:pointer}.vtrip .vhero{margin:0;border-radius:0}.vtrip .vtb{padding:12px 14px}.vtrip b{display:block;font-size:17px;margin:2px 0}.vtrip p{margin:6px 0 0}
.vpanel{background:var(--glow);border-color:transparent;border-left:4px solid var(--a1)}.vph{display:flex;gap:10px;align-items:flex-start;margin-bottom:8px}.vph svg{flex:none;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.vph b{display:block}.vph span{color:var(--muted);font-size:12.5px}.vwa{flex:none;width:34px;height:34px;border-radius:50%;background:#25d366;display:grid;place-items:center}.vwa svg{width:20px;height:20px;stroke:#fff}.vpanel.wa{border-left-color:#25d366}.vlistdot{margin:4px 0 12px;padding-left:20px;font-size:13.5px}.vlistdot li{margin:3px 0}.vwab{width:100%;background:#1faa59;color:#fff}.vpanel .primary,.vcta .primary,.vwab{width:100%;box-sizing:border-box;max-width:100%}
.vpanel.price .vtotal{font-size:21px;font-weight:700;margin:2px 0 4px}.vpanel.price .btn{margin-top:10px}.vcta{margin-top:14px}.vcta .primary{width:100%}.vcta .actions{margin-top:8px}.vtop .bar-top{margin-bottom:6px}
.tki{display:flex;gap:4px}.tki svg{width:15px;height:15px;fill:none;stroke:var(--muted);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.task{display:flex;gap:8px;margin-top:12px;padding:6px;border-radius:999px;background:var(--card);border:1px solid var(--a1)}.task input{flex:1;min-width:0;border:0;background:transparent;color:inherit;font:inherit;padding:6px 10px;outline:none}.task .btn{border-radius:999px;white-space:nowrap}
.troute{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;margin-top:3px}.troute b{font-size:14px}.troute small{font-size:12px;color:var(--a1)}.troute span{color:var(--muted)}
.tinc{margin:6px 0 0;padding:0;list-style:none}.tinc li{padding:3px 0;font-size:13.5px}.tinc li.ex{color:var(--muted)}
.tpc{margin-top:12px;padding:10px 14px;border-radius:14px;background:var(--card);border:1px solid var(--line)}.tpc .nm{display:flex;justify-content:space-between;gap:10px;padding-bottom:6px}.tpl{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13.5px}.tpl small{display:block;color:var(--muted);font-size:12px}.tpl b{white-space:nowrap}
@media (max-width:420px){.vtile{grid-template-columns:88px 1fr}.vday.open .vtiles .vtile{grid-template-columns:72px 1fr}.vhead h1{font-size:20px}}
.cday{margin-top:12px;padding:12px 14px;border-radius:14px;background:var(--card);border:1px solid var(--line)}.cdh{font-weight:700;margin-bottom:6px}.cslot{display:grid;grid-template-columns:78px 1fr;gap:8px;padding:6px 0;border-top:1px solid var(--line)}.cslot small{color:var(--a1);font-size:11.5px;padding-top:2px}.cslot span{color:var(--muted);font-size:12.5px}.cslot p{margin:3px 0 0;font-size:13px;color:var(--muted)}.cslot .cnote{color:inherit}.cslot .acts{margin-top:4px;display:flex;flex-wrap:wrap;gap:14px}.it.dim{opacity:.6}
.fly{position:fixed;inset:0;z-index:30;display:flex;justify-content:flex-end;background:rgba(5,6,12,.55);animation:flyin .15s ease-out}
.sheet{width:min(440px,94%);height:100%;overflow:auto;background:var(--bg);border-left:1px solid var(--line);padding:18px;box-shadow:-16px 0 40px rgba(0,0,0,.4);animation:slidein .22s ease-out}
@keyframes flyin{from{opacity:0}to{opacity:1}}
@keyframes slidein{from{transform:translateX(40px);opacity:.4}to{transform:none;opacity:1}}
.hl{margin:6px 0 0 18px;font-size:13.5px;display:grid;gap:4px}
.morebtn{margin-top:14px;width:100%;box-sizing:border-box;text-align:center}
.lvl{display:inline-block;font-size:10.5px;font-weight:700;letter-spacing:.03em;padding:2px 8px;border-radius:999px;color:var(--ink);background:linear-gradient(110deg,var(--a1),var(--a2));margin-left:6px;vertical-align:1px;white-space:nowrap}
.ic.logo img,.lg img{width:100%;height:100%;object-fit:contain;display:block}
.lg{flex:none;width:46px;height:46px;border-radius:12px;background:#fff;display:grid;place-items:center;overflow:hidden;padding:5px;box-shadow:0 0 0 1px var(--line)}
.lg.mono,.ic.mono{background:linear-gradient(135deg,var(--a1),var(--a2));color:var(--ink);font-weight:800;font-size:15px;letter-spacing:.02em;padding:0}
.lg.big{width:84px;height:84px;border-radius:20px;padding:9px}
.lg.big.mono{font-size:28px}
.lgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media (min-width:560px){.lgrid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media (min-width:860px){.lgrid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.ltile{all:unset;box-sizing:border-box;cursor:pointer;display:grid;justify-items:center;align-content:start;gap:8px;text-align:center;padding:16px 10px 14px;border-radius:16px;background:var(--card);border:1px solid var(--line);min-width:0}
.ltile:hover,.ltile:focus-visible{border-color:var(--a2)}.ltile .lg{width:60px;height:60px;border-radius:14px}.ltile .lg.mono{font-size:19px}
.ltile b{font-size:13.5px;line-height:1.25;overflow-wrap:anywhere}.ltile .lcat{font-size:11.5px;color:var(--muted);line-height:1.3}.ltile .lvl{margin:0}
[data-style=sport] .ltile{border-radius:10px}
.it.mb{display:grid;grid-template-columns:46px 1fr;gap:12px;align-items:center}
.it.mb .rowb{display:contents}
.stats{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 2px}
.stat{flex:1;min-width:90px;padding:10px 12px;border-radius:14px;background:linear-gradient(135deg,color-mix(in srgb,var(--a1) 16%,transparent),color-mix(in srgb,var(--a2) 10%,transparent));border:1px solid var(--line)}
.stat b{display:block;font-size:20px;letter-spacing:-.02em}
.stat span{font-size:12px;color:var(--muted)}
.logos{display:flex;gap:8px;overflow:hidden;margin:12px 0 2px;mask-image:linear-gradient(90deg,#000 85%,transparent)}
.logos .lg{width:40px;height:40px;border-radius:11px}
.mhero{display:flex;gap:14px;align-items:center;margin:4px 0 10px}
.mhero b{font-size:18px;display:block}
.mhero span{color:var(--muted);font-size:13px}
.mhero .lvl{color:var(--ink);font-size:10.5px}
.cm{padding:14px;border-radius:16px;background:var(--card);border:1px solid var(--line);position:relative;overflow:hidden}
.cm:before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:linear-gradient(180deg,var(--a1),var(--a2))}
.cm b{font-size:15px;display:block}
.cm .ch{font-size:12px;color:var(--a2);font-weight:650;margin-top:2px}
:root[data-theme=light] .cm .ch{color:var(--fg)}
.cm p{font-size:13px;color:var(--muted);margin-top:6px}
.nl{padding:16px;border-radius:18px;border:1px solid transparent;background:linear-gradient(var(--bg),var(--bg)) padding-box,linear-gradient(110deg,var(--a1),var(--a2)) border-box;margin:10px 0 14px}
.nl b{font-size:16px;display:block}
.nl p{font-size:13px;color:var(--muted);margin:4px 0 10px}
.nw{display:grid;grid-template-columns:58px 1fr;gap:12px;align-items:start}
.dt{border-radius:12px;text-align:center;padding:6px 0;background:var(--card);border:1px solid var(--line)}
.dt b{display:block;font-size:19px;line-height:1.1}
.dt span{font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.dt.up{background:linear-gradient(135deg,var(--a1),var(--a2));border-color:transparent;color:var(--ink)}
.dt.up span{color:var(--ink);opacity:.75}
.kd{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.pre{white-space:pre-line}
.btn[disabled]{opacity:.55;cursor:default}
.sent p.msg{color:var(--fg);font-size:14px;margin-top:6px;padding:10px 12px;border-radius:12px;border:1px dashed var(--line);user-select:all;-webkit-user-select:all;overflow-wrap:anywhere}
`;

/** What the server was built from, in the card: where a card error was in its code is read in that build (plugin-crashes.ts). */
const BUILD = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").trim().slice(0, 12) || "local";

const SCRIPT_SRC = String.raw`
const ICONS = __ICONS__;
const MARK = __MARK__;
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const icon = (k) => '<svg viewBox="0 0 24 24">' + (ICONS[k] || ICONS.lookup) + "</svg>";
// The host the card talks to. In ChatGPT that is window.openai. In an MCP Apps host (Claude, from plugin version
// 0.21.0) there is none, and "mcp" below stands in for it with the same calls, sent to the host as JSON-RPC
// messages (ui/initialize first; see the end of this script).
let mcp = null;
const oa = () => window.openai || mcp;
const waiting = {};
let lastId = 0;
const post = (m) => { try { window.parent.postMessage(Object.assign({ jsonrpc: "2.0" }, m), "*"); } catch (e) {} };
const request = (method, params) => new Promise((resolve, reject) => { const id = ++lastId; waiting[id] = { resolve, reject }; post({ id, method, params }); });
const quiet = (pr) => { pr.catch(() => {}); };
// ---- Errors the card reports (plugin-crashes.ts) ----
// An error the card did not catch, and a call to a tool that the assistant's app refused or lost, is reported to
// BizPlug with a request for a picture, the way the card's counted taps go (/go/<industry>/<business>/crash): the
// error's type and message, the screen it happened on, where in the card's code, the assistant, its size and its
// language. Nothing the customer typed is in it. An email address, an address on the web and a long number are
// taken out of a message before it leaves the card, and a message that did not come from the browser itself (the
// browser's own TypeError names a property in quotes) loses what is in quotes. At most five a card, one of each
// error on each screen. Until the card knows its plugin (its first result) they wait; one without a plugin to
// report to is dropped.
const CRASH_BUILD = __BUILD__;
const crashSent = {};
let crashCount = 0, crashQueue = [];
// keep: true for the browser's own TypeError, which names a property in quotes. A call the host refused may be a
// TypeError too, with what it likes in quotes.
function crashText(e, s, keep) {
  var t = String(s == null ? "" : s);
  if (!keep || !e || e.name !== "TypeError") t = t.replace(/"[^"]*"|'[^']*'|\u201c[^\u201d]*\u201d/g, "\u2026");
  return t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]").replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[url]").replace(/\+?\d[\d\s()./-]{6,}\d/g, "[number]").replace(/\s+/g, " ").trim().slice(0, 240);
}
// Where in the card's one script ("name@line:column"), as the browser gives it; the server keeps the build.
function crashFrames(e) {
  var out = [];
  String((e && e.stack) || "").split("\n").slice(1).forEach((l) => {
    var at = /(\d+):(\d+)\)?\s*$/.exec(l), fn = /^\s*(?:at\s+)?(?:async\s+)?([\w$.]+)/.exec(l);
    if (at && out.length < 10) out.push((fn && fn[1] && fn[1] !== "async" ? fn[1].slice(0, 40) + "@" : "") + at[1] + ":" + at[2]);
  });
  return out.join(",");
}
function crashSend(x) {
  try {
    const slug = state.business || (p().bound && p().slug) || "";
    if (!p().crash || !slug) return;
    (new Image()).src = p().crash + "/" + encodeURIComponent(slug) + "/crash?" + x;
  } catch (e) {}
}
function flushCrashes() { const q = crashQueue; crashQueue = []; q.forEach(crashSend); }
function crashReport(kind, e, extra) {
  try {
    const err = e && typeof e === "object" ? e : { name: "Error", message: String(e == null ? "" : e) };
    const message = crashText(err, err.message, kind !== "call");
    if (!message) return;
    const view = String(state.view || "");
    const key = kind + "|" + view + "|" + message;
    if (crashSent[key] || crashCount >= 5) return;
    crashSent[key] = 1; crashCount += 1;
    const q = new URLSearchParams();
    q.set("k", kind); q.set("m", message); q.set("v", view.slice(0, 40));
    if (err.name) q.set("n", String(err.name).slice(0, 40));
    if (p().layout) q.set("l", String(p().layout).slice(0, 40));
    q.set("h", window.openai ? "chatgpt" : mcp && mcp.assistant === "Claude" ? "claude" : "");
    if (extra && extra.tool) q.set("t", extra.tool);
    if (curMode()) q.set("d", curMode());
    q.set("g", String(curLang() || "").slice(0, 12));
    q.set("w", String(window.innerWidth || 0));
    const frames = crashFrames(err);
    if (frames) q.set("f", frames);
    q.set("b", CRASH_BUILD);
    if (p().crashTest) q.set("stage", "test");
    q.set("r", String(Date.now()));
    if (!p().crash) { crashQueue.push(q.toString()); if (crashQueue.length > 5) crashQueue.shift(); return; }
    crashSend(q.toString());
  } catch (e2) {}
}
window.addEventListener("error", (e) => crashReport("error", e.error || { name: "Error", message: e.message || "" }), { passive: true });
window.addEventListener("unhandledrejection", (e) => crashReport("rejection", e.reason), { passive: true });
// ---- End of the card's crash reports (plugin-crashes.ts; scripts/check-plugin-crashes.ts runs this block) ----
let sentHeight = 0;
function tellHeight() {
  const h = Math.ceil(document.documentElement.getBoundingClientRect().height);
  if (h > 0 && h !== sentHeight) { sentHeight = h; post({ method: "ui/notifications/size-changed", params: { height: h } }); }
}
function mcpHost(init) {
  const caps = (init && init.hostCapabilities) || {}, ctx = (init && init.hostContext) || {};
  const host = {
    theme: ctx.theme === "light" ? "light" : "dark",
    // 0.38.0: the host's language (BCP 47), for the card's languages.
    locale: typeof ctx.locale === "string" ? ctx.locale : "",
    sendFollowUpMessage: (o) => quiet(request("ui/message", { role: "user", content: [{ type: "text", text: String((o && o.prompt) || "").slice(0, 8000) }] })),
    notifyIntrinsicHeight: tellHeight,
    // Who the customer is talking to, for the card's own words ("Ask Claude for more").
    assistant: /claude/i.test(String((init && init.hostInfo && init.hostInfo.name) || "")) ? "Claude" : "the assistant",
  };
  // Without these the card falls back to the chat (tools) and to a plain new tab (links).
  if (caps.serverTools) host.callTool = (name, args) => request("tools/call", { name, arguments: args || {} });
  if (caps.openLinks) host.openExternal = (o) => quiet(request("ui/open-link", { url: o.href }));
  return host;
}
// The assistant the card runs in, by name where the host says it: ChatGPT, Claude, or "the assistant".
const AI = () => (window.openai ? "ChatGPT" : (mcp && mcp.assistant) || "the assistant");
// Views: menu, form (one option's inputs), asked (what went to the chat), and from 0.3.0 the results:
// catalog, availability, slots, estimate, status, contact, request (details before sending), sent, whatsapp.
const state = { closed: [], plugin: null, options: [], view: "loading", open: null, data: {}, f: {}, cart: {}, pick: null, business: "", busy: false, error: "", asked: "",
  // 0.93.0 (formSlots): the request option an assigned form was opened from, for its fallback to the built-in form.
  rf: null,
  // 0.4.0: the screens to go back through, the item or option that is open, every item seen (for the order summary), the chosen business.
  hist: [], shown: null, going: false, sel: null, items: {}, bizName: "", businesses: [], faq: -1,
  // 0.12.0: every member business seen, by id, for a member's own screen.
  mem: {},
  // 0.18.0, event guide: every speaker and exhibitor seen, by id, and the session that is open.
  spk: {}, exh: {}, ses: "",
  // 0.35.0: the YouTube video that is open, and whether this host refused its player.
  vid: null, vidBlocked: false,
  // 0.38.0: the language the customer chose on the card, and whether the menu was already asked for in the host's.
  lang: "", langAsked: false };
const p = () => state.plugin || {};
function save() { try { oa() && oa().setWidgetState && oa().setWidgetState({ f: state.f, business: state.business, bizName: state.bizName, lang: state.lang, trip: state.trip || [], party: state.party || null, closed: state.closed || [], qlog: state.qlog || [], seen: state.seen || [], noTrail: Boolean(state.noTrail), ...(state.phone ? { phone: state.phone } : {}) }); } catch (e) {} }
function load() { const ws = oa() && oa().widgetState; if (ws && ws.phone) state.phone = ws.phone === "asked" ? "asked" : "left"; if (ws && Array.isArray(ws.qlog)) state.qlog = ws.qlog.filter((x) => typeof x === "string").slice(-10); if (ws && Array.isArray(ws.seen)) state.seen = ws.seen.filter((x) => typeof x === "string").slice(-10); if (ws && ws.noTrail) state.noTrail = true; if (ws && ws.f) state.f = Object.assign(state.f, ws.f); if (ws && ws.business) state.business = ws.business; if (ws && ws.bizName) state.bizName = ws.bizName; if (ws && ws.lang) state.lang = ws.lang; if (ws && Array.isArray(ws.trip)) state.trip = ws.trip.filter((x) => typeof x === "string").slice(0, 30); if (ws && ws.party && typeof ws.party === "object") state.party = { adults: Number(ws.party.adults) || 2, children: Number(ws.party.children) || 0, dogs: Number(ws.party.dogs) || 0 }; if (ws && Array.isArray(ws.closed)) state.closed = ws.closed.filter((x) => typeof x === "string").slice(0, 30); }
const opt = (kind) => state.options.find((o) => o.kind === kind) || null;
// 0.131.0 (askedNotes): what the customer asked from this card and which items they opened, kept in the card only.
// The request form lists them and sends them with the request as part of its notes, unless the customer leaves them
// out. Nothing is sent or stored anywhere before that.
function logAsk(q) { if (!p().askedNotes || !q) return; const t = String(q).replace(/\s+/g, " ").trim().slice(0, 160); if (!t) return; state.qlog = (state.qlog || []).filter((x) => x !== t).concat(t).slice(-10); save(); }
function logSeen(n) { if (!p().askedNotes || !n || (state.seen || []).indexOf(n) >= 0) return; state.seen = (state.seen || []).concat(String(n).slice(0, 120)).slice(-10); save(); }
const trailLines = () => (!p().askedNotes || state.noTrail ? [] : [(state.seen || []).length ? "Looked at: " + state.seen.join("; ") : "", (state.qlog || []).length ? "Asked in the card: " + state.qlog.join(" | ") : ""].filter(Boolean));
// The card runs tools itself from version 0.3.0, once it knows which business it is working for.
const inCard = () => Boolean(p().inCard && oa() && oa().callTool && (p().bound || state.business));
// Always named when known, also on a business's own plugin (which ignores it): ChatGPT checks a card's calls against the tool list it
// kept when the connector was added, and lists kept before 0.59.0's fix still require business on my_registration and find_tickets.
const biz = () => { const b = state.business || (p().bound && p().slug) || ""; return b ? { business: b } : {}; };
// From 0.4.0 the card is browsed by tapping (see the top of this file).
const nav = () => Boolean(p().nav);
const quick = () => (nav() && p().quick) || {};
// ---- 0.38.0: card languages (card-languages.ts). The business's data comes translated from the server when a call
// carries \`language\`; the card's own words are swapped after each draw from UI_LANG (card-ui-languages.ts). ----
const UI_LANG = __UI_LANG__;
const langs = () => p().languages || [];
// The customer's choice, else the host's language when the card offers it, else English.
function curLang() {
  const ls = langs();
  if (ls.length < 2) return "en";
  if (state.lang && ls.some((l) => l.code === state.lang)) return state.lang;
  const host = String((oa() && oa().locale) || navigator.language || "").slice(0, 2).toLowerCase();
  return ls.some((l) => l.code === host) ? host : "en";
}
const withLang = (args) => { const l = curLang(); return l === "en" ? args : Object.assign({}, args, { language: l }); };
function langBar() {
  const ls = langs();
  if (ls.length < 2 || !state.plugin) return "";
  const c = curLang();
  return '<div class="langs" role="group" aria-label="Language">' + ls.map((l) => '<button class="lang' + (l.code === c ? " on" : "") + '" data-lang="' + esc(l.code) + '" lang="' + esc(l.code) + '" dir="' + esc(l.dir) + '">' + esc(l.label) + "</button>").join("") + "</div>";
}
// One of the card's own words in the card's language, for a text built around a name ("Reach <business>").
const tr = (s) => (UI_LANG[curLang()] || {})[s] || s;
// The card's own words in the language: a text, placeholder or label that is exactly one in the dictionary.
function translateCard(root) {
  const l = curLang(), lc = langs().find((x) => x.code === l), dict = UI_LANG[l];
  document.documentElement.lang = l;
  const rtl = Boolean(lc && lc.dir === "rtl");
  document.documentElement.dir = rtl ? "rtl" : "ltr";
  if (!dict) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((n) => {
    if (n.parentElement && n.parentElement.closest(".langs,script,style")) return;
    const t = n.nodeValue.trim();
    if (t && dict[t]) n.nodeValue = n.nodeValue.replace(t, dict[t]);
    // Text left in English (or a name) inside a right-to-left card is laid out in its own direction, so its
    // punctuation stays at its end ("What times are open?", not "?What times are open").
    else if (rtl && n.parentElement && /[A-Za-z]/.test(t) && !/[\u0590-\u08FF]/.test(t) && !n.parentElement.hasAttribute("dir")) n.parentElement.setAttribute("dir", "auto");
  });
  root.querySelectorAll("[placeholder],[aria-label],[title]").forEach((el) => ["placeholder", "aria-label", "title"].forEach((a) => { const v = (el.getAttribute(a) || "").trim(); if (v && dict[v]) el.setAttribute(a, dict[v]); }));
}
// A new language: the menu again from the server, now with the business's data in it.
function setLang(code) {
  state.lang = code; state.langAsked = true; save();
  if (!inCard()) { render(); return; }
  state.hist = []; state.data = {}; state.home = null; state.view = "menu";
  run("show_menu", {}, "");
}

function receive(sc) {
  if (!sc || typeof sc !== "object") return;
  if (sc.plugin) { state.plugin = sc.plugin; state.options = sc.options || state.options; }
  // 0.112.0 (eventsMenu): the menu's events come with the menu (plugin-mcp.ts menuEventsFor).
  if (sc.menuEvents) state.menuEv = sc.menuEvents;
  // 0.113.0 (eventsHome): the card opens on the events list, drawn from the events that came with the menu.
  if (sc.menuEvents && state.plugin && state.plugin.eventsHome && !state.data.events) state.data.events = sc.menuEvents;
  if (sc.businesses) state.businesses = sc.businesses;
  if (sc.business) {
    if (sc.business !== state.business) { state.cart = {}; state.items = {}; state.mem = {}; }
    state.business = sc.business;
    if (sc.plugin && sc.plugin.businessName) state.bizName = sc.plugin.businessName;
  }
  if (!state.plugin) return;
  flushCrashes();
  if (sc.view === "menu" || !sc.view) {
    if (state.view === "loading") state.view = "menu";
    // 0.162.0: the card opens on the business's own activity (plugin-mcp.ts homeActivity) until the customer went to the menu.
    if (sc.home && !state.home) state.home = Object.assign({}, sc.home, { key: sc.home.id + ":" + Date.now() });
    if (sc.home && state.view === "menu" && !state.homeLeft && inCard()) { state.data.activity = state.home; state.view = "activity"; state.hist = []; }
  }
  else {
    state.data[sc.view] = sc[sc.view];
    if (sc.view === "availability" && sc.availability) { state.f.start = sc.availability.start || state.f.start; state.f.end = sc.availability.end || ""; state.f.guests = String(sc.availability.guests || ""); if (sc.availability.stay) guestsFrom(sc.availability.stay.query); }
    // 0.149.0: a plan or a match says who it is for and, once dates are given, which.
    if ((sc.view === "plan" || sc.view === "match") && trip1() && sc[sc.view]) { const d = sc[sc.view]; guestsFrom(d.party); if (d.start) { state.f.start = d.start; state.f.end = d.end; } state.moreHomes = false; if (d.where) setHome(d.where.home ? d.where.home.id : "none"); }
    if (sc.view === "sent" && trip1()) state.fe = null;
    if (sc.view === "forms" && sc.forms) state.formSel = sc.forms.open || "";
    if (sc.view === "slots" && sc.slots) { state.f.date = sc.slots.date; if (sc.slots.service) state.f.what = sc.slots.service.id; }
    // Up to 0.3.0 a new list starts a new order; from 0.4.0 the order is kept while browsing categories.
    if (sc.view === "catalog") { if (!nav()) state.cart = {}; ((sc.catalog || {}).items || []).forEach((x) => { state.items[x.id] = x; }); }
    if (nav() && (sc.view === "sent" || sc.view === "whatsapp")) state.cart = {};
    if (sc.view === "info") state.faq = -1;
    // 0.122.0: each opening of an activity starts it afresh.
    if (sc.view === "activity" && sc.activity) state.data.activity = Object.assign({}, sc.activity, { key: sc.activity.id + ":" + Date.now() });
    if (sc.view === "dishes" && sc.dishes) state.f.dq = sc.dishes.query || "";
    // 0.74.0: the customer's number is not kept in the card's saved state once the survey was sent.
    if (sc.view === "surveySent") { state.f.svphone = ""; state.f.svok = false; save(); }
    if (sc.view === "events") { state.ev = ""; state.efly = ""; state.emore = 0; if (sc.events && !sc.events.open) { state.f.ecat = sc.events.category || ""; state.f.eq = sc.events.query || ""; } }
    if (sc.view === "speakers" && sc.speakers) { (sc.speakers.items || []).forEach((x) => { state.spk[x.id] = x; }); state.f.pq = sc.speakers.query || ""; }
    if (sc.view === "exhibitors" && sc.exhibitors) { (sc.exhibitors.items || []).forEach((x) => { state.exh[x.id] = x; }); state.f.xq = sc.exhibitors.query || ""; }
    if (sc.view === "agenda" && sc.agenda) { state.ses = ""; state.f.aq = sc.agenda.query || ""; }
    // 0.84.0: who to meet: its companies and speakers open like the lists' own. A sent meeting request clears the number.
    if (sc.view === "meet" && sc.meet) { (sc.meet.companies || []).forEach((x) => { state.exh[x.id] = x; }); (sc.meet.speakers || []).forEach((x) => { state.spk[x.id] = x; }); state.fly = ""; }
    if (sc.view === "meetingSent") { state.f.mtphone = ""; state.f.mtok = false; state.f.mtmsg = ""; state.f.mtsub = ""; state.f.mtslot = ""; state.mtg = ""; save(); }
    // 0.50.0: a trip asked for one day opens on that day.
    if (sc.view === "itinerary" && sc.itinerary) state.texp = sc.itinerary.day || 0;
    if (sc.view === "collection" && sc.collection) { state.f.cq = sc.collection.query || ""; if (sc.collection.open) { state.sel = sc.collection.open; sc.view = "collitem"; } }
    if (sc.view === "members" && sc.members) { (sc.members.items || []).forEach((x) => { state.mem[x.id] = x; }); state.f.mq = sc.members.query || ""; state.mpage = 0; }
    // 0.72.0: a ranked shortlist's entries open on the member screen like the list's.
    if (sc.view === "shortlist" && sc.shortlist) { (sc.shortlist.items || []).forEach((x) => { state.mem[x.id] = x; }); state.mpick = []; }
    state.view = sc.view;
  }
  state.busy = false; state.error = "";
  // 0.38.0: a menu drawn in English for a customer whose ChatGPT or Claude speaks one of the card's languages is
  // asked for again in that language, once.
  if (!state.langAsked && (sc.view === "menu" || !sc.view) && curLang() !== "en" && inCard()) { state.langAsked = true; setLang(curLang()); return; }
  render();
}
function pickStructured(res) {
  if (!res) return null;
  if (res.isError) { const e = new Error(firstSentence((res.content || []).map((c) => c.text).filter(Boolean).join(" ")) || "That did not work."); e.toolResult = true; throw e; }
  if (res.structuredContent) return res.structuredContent;
  const r = res.result;
  return r && typeof r === "object" && r.structuredContent ? r.structuredContent : null;
}
// Tool errors are written for the assistant; the first sentence is the part meant for the customer.
const firstSentence = (t) => { const m = String(t || "").match(/^[\s\S]*?[.!?](\s|$)/); return (m ? m[0] : String(t || "")).trim().slice(0, 220); };
function ask(prompt) {
  if (!prompt) return;
  state.fly = "";
  save();
  // 0.66.0 (askHint): the chat scrolls to the question, so on a phone the answer is in view as it arrives.
  if (oa() && oa().sendFollowUpMessage) oa().sendFollowUpMessage(p().askHint ? { prompt, scrollToBottom: true } : { prompt });
  else window.parent.postMessage({ jsonrpc: "2.0", id: Date.now(), method: "ui/message", params: { role: "user", content: [{ type: "text", text: prompt }] } }, "*");
  state.asked = prompt; state.view = "asked"; state.error = ""; render();
}
// ---- 0.49.0: questions for the assistant itself, picture-in-picture and full screen (plugin.askMore) ----
// "Ask ChatGPT about it" buttons (data-own) send a question the assistant answers from what it knows and the web. The
// note at the end asks it not to open this card again for it (it used to call the plugin and redraw the card instead
// of answering). The card stays on its screen, and on a computer it asks the host to float the card
// (picture-in-picture) so it stays in view while the answer arrives in the chat. The host decides; a refusal is ignored.
const OWN_NOTE = "(Please answer here in the chat from what you know and the web; no need to open the plugin again for this.)";
const curMode = () => (window.openai && window.openai.displayMode) || state.mode || (state.full ? "fullscreen" : "inline");
function displayMode(mode) {
  try {
    if (window.openai && window.openai.requestDisplayMode) { const r = window.openai.requestDisplayMode({ mode }); if (r && r.catch) r.catch(() => {}); state.mode = mode; return; }
    if (mcp) { quiet(request("ui/request-display-mode", { mode })); state.mode = mode; }
  } catch (e) {}
}
const canMode = () => Boolean((window.openai && window.openai.requestDisplayMode) || mcp);
// ---- 0.167.0 (phoneFull): on a phone in ChatGPT the card opens in full screen ----
// There ChatGPT keeps its own message box over the card and shows its answers on top of it; inline an answer arrives
// below the card, where the customer has to scroll to it. Asked for once when the card is first drawn; where ChatGPT
// does not open it by itself, the customer's first tap asks again. state.phone is kept with the card, so an old card
// in a chat that is opened again stays where it is: "asked", "open", or "left" (the customer closed it: never asked again).
// ChatGPT alone: in Claude it is not known that an answer shows over a full-screen card.
const onPhone = () => {
  const d = ((window.openai || {}).userAgent || {}).device, t = d && d.type;
  // 0.168.0 (phoneFix): the device's own screen decides too. A phone's shorter side is under 600 px whatever the app
  // reports as its device (in ChatGPT's Android app the card did not take itself for a phone at 0.167.0).
  if (p().phoneFix) { const s = Math.min(Number(screen.width) || 0, Number(screen.height) || 0); if (t === "mobile" || (s > 0 && s < 600)) return true; if (t === "desktop" || t === "tablet") return false; return window.innerWidth < 640; }
  return t && t !== "unknown" ? t === "mobile" : window.innerWidth < 640;
};
const inFull = () => Boolean(p().phoneFull) && curMode() === "fullscreen";
// 0.169.0 (phoneRoom): in full screen on a phone ChatGPT keeps its message box over the bottom of the card. The card then
// scrolls inside its own body (html.fsroom), which a host's full-screen sheet does not take a swipe from, and leaves room
// at its end for the box and the bottom of the screen (safeArea, where ChatGPT gives it). Where the page or the body
// scrolls, pageTop and toTop read and reset both.
const roomOn = () => Boolean(p().phoneRoom) && curMode() === "fullscreen" && onPhone();
function fitRoom() {
  const on = roomOn(), el = document.documentElement;
  el.classList.toggle("fsroom", on);
  const ins = (((window.openai || {}).safeArea || {}).insets || {});
  el.style.setProperty("--safe-b", (on && Number(ins.bottom) > 0 ? Math.round(Number(ins.bottom)) : 0) + "px");
}
const pageTop = () => (window.scrollY || 0) + (document.body.scrollTop || 0);
function toTop() { window.scrollTo(0, 0); if (document.body) document.body.scrollTop = 0; }
const answerWhere = () => tr(inFull() ? "The answer appears in the chat." : "The answer appears in the chat below this card.");
const askedFull = () => tr("Asked \u2713") + " " + tr("The answer appears in the chat.");
function phoneFull(tapped) {
  if (!state.plugin || !p().phoneFull || !window.openai || !window.openai.requestDisplayMode || !onPhone()) return;
  if (curMode() === "fullscreen") { phoneMode("fullscreen"); return; }
  if (state.phone === "open" || state.phone === "left" || (state.phone === "asked" && !tapped)) return;
  state.phone = "asked"; save();
  try { const r = window.openai.requestDisplayMode({ mode: "fullscreen" }); if (r && r.then) r.then((x) => { if (x && x.mode === "fullscreen") phoneMode("fullscreen"); }, () => {}); } catch (e) {}
}
// What ChatGPT says the card's mode is now: full screen once, then inline again, is the customer closing it.
function phoneMode(mode) {
  if (!p().phoneFull || !onPhone()) return;
  const next = mode === "fullscreen" ? "open" : state.phone === "open" ? "left" : state.phone;
  if (next !== state.phone) { state.phone = next; save(); }
}
// The first tap, before its own action runs. A link, a tour and the Full screen button keep their own behaviour, and a
// field keeps its focus.
document.addEventListener("click", (e) => {
  const b = e.target && e.target.closest && e.target.closest("button");
  if (b && !b.matches('[data-href],[data-tour],[data-act="fullscreen"]')) phoneFull(true);
}, { capture: true, passive: true });
function askOwn(prompt, b) {
  const text = prompt + " " + OWN_NOTE;
  save();
  if (oa() && oa().sendFollowUpMessage) oa().sendFollowUpMessage({ prompt: text, scrollToBottom: true });
  else window.parent.postMessage({ jsonrpc: "2.0", id: Date.now(), method: "ui/message", params: { role: "user", content: [{ type: "text", text }] } }, "*");
  if (window.innerWidth >= 640 && curMode() === "inline" && canMode()) displayMode("pip");
  if (inFull() && window.innerWidth < 900) { b.textContent = askedFull(); b.disabled = true; return; }
  if (curMode() === "fullscreen") { b.textContent = "Asked \u2713 " + AI() + "\u2019s answer is in the chat on the left"; b.disabled = true; return; }
  // 0.114.0 (askMoreHint): in the chat the answer arrives below the card, so the button becomes the note that points down to it.
  if (p().askMoreHint) {
    const n = document.createElement("div");
    n.className = "sent askhint";
    n.innerHTML = "<b>" + esc(tr("Asked \u2713")) + "</b><p>" + esc(tr("The answer appears in the chat below this card.")) + '</p><p class="askdown"><span class="arrow" aria-hidden="true">\u2193</span> <span>' + esc(tr("Scroll down to read it.")) + "</span></p>";
    b.replaceWith(n);
    return;
  }
  b.textContent = "Asked \u2713 " + AI() + "\u2019s answer is in the chat"; b.disabled = true;
}
// In full screen on a computer the card splits in two: the menu on the left, what was opened on the right.
const splitOn = () => Boolean(p().askMore && state.plugin) && curMode() === "fullscreen" && window.innerWidth >= 900;
const fullBar = () => (p().askMore && canMode() && (state.view === "menu" || splitOn()) ? '<div class="fsbar"><button class="link" data-act="fullscreen">' + (curMode() === "fullscreen" ? "Exit full screen" : "\u2922 Full screen") + "</button></div>" : "");
// ChatGPT opens web links from a card, not mailto: links, so an email goes through a page that starts it in the
// customer's mail app. The address travels in the fragment and is not sent to the server.
const MAIL_PAGE = __MAIL__;
// ---- 0.31.0: menu layouts (card-layouts.ts). Each package's render(ctx) is a pure function to HTML (layouts/<id>/). ----
const LAYOUTS = {};
__LAYOUTS__
// ---- 0.122.0: activities (activities.ts, the open-source kit's runtime.js). Each activity's own screen.js is one pure
// function, wrapped here like a layout; the runtime draws the ready-made screens and handles taps. ----
const ACT_SCREENS = {};
// 0.127.0: each game's game.js, wrapped the same way: game(ctx) returns pure functions; the runtime runs the loop.
const ACT_GAMES = {};
// 0.163.0: a 3D game's data and pictures, only in the card of a plugin that has one.
const ACT_FILES = {};
__ACTIVITIES__
let actMount = null;
// The front page's own activity (state.home) keeps its element while another activity is open.
let homeMount = null;
function activityView() {
  const a = state.data.activity;
  if (!a || !a.def) return '<div class="empty">This activity is not available.</div>';
  return '<div class="actwrap">' + back(tr("Menu")) + '<div id="act-host"></div></div>';
}
// The activity keeps its own element across the card's redraws, so its screen, answers, timer and playing clip stay.
function mountActivity() {
  const host = document.getElementById("act-host");
  const a = state.data.activity;
  if (!host || !a || !a.def || !window.BizPlugActivity) return;
  if (homeMount && homeMount.key === a.key) actMount = homeMount;
  if (!actMount || actMount.key !== a.key) {
    const el = document.createElement("div");
    el.className = "actbox";
    const theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    const api = window.BizPlugActivity.mount(el, {
      activity: a.def,
      business: a.business || { name: p().businessName || "" },
      mode: theme,
      custom: ACT_SCREENS[a.id] || null,
      game: ACT_GAMES[a.id] || null,
      files: ACT_FILES[a.id] || {},
      call: async (tool, args) => {
        try {
          const sc = pickStructured(await oa().callTool("activity_step", { activity: a.id, tool, input: args || {} }));
          return (sc && sc.activityStep) || { error: "That did not run." };
        } catch (e) {
          return { error: (e && e.message) || "That did not run." };
        }
      },
      open: (href) => openLink(href),
      ask: (text) => ask(text),
    });
    actMount = { key: a.key, el, api };
    if (state.home && state.home.key === a.key) homeMount = actMount;
  }
  if (actMount.el.parentNode !== host) host.appendChild(actMount.el);
}
// back (0.150.0): the page leads back here, so ChatGPT may add the conversation's address to it (stay-return.ts).
function openLink(href, back) {
  if (!href) return;
  if (/^mailto:/i.test(href)) {
    const m = href.slice(7).split("?");
    let to = m[0]; try { to = decodeURIComponent(m[0]); } catch (e) {}
    const subject = new URLSearchParams(m[1] || "").get("subject") || "";
    href = MAIL_PAGE + "#to=" + encodeURIComponent(to) + (subject ? "&subject=" + encodeURIComponent(subject) : "");
  }
  if (oa() && oa().openExternal) oa().openExternal(back ? { href } : { href, redirectUrl: false });
  else window.open(href, "_blank", "noopener");
}
// 0.67.0: a tool that sends the customer's details takes a required confirmed. The card's first call is the preview,
// so it says confirmed: false itself: a host that checks the arguments against the tool's schema (ChatGPT does) refuses
// a call without it before it reaches BizPlug. Sent where the plugin has the step and the call carries an email (what
// the server's rule goes by); for any other tool that asks for it, the refused call is made once more with it.
async function callFirst(tool, a) {
  if (p().confirmSend && a.confirmed === undefined && a.email !== undefined) a.confirmed = false;
  try { return await oa().callTool(tool, a); }
  catch (e) {
    const m = String((e && e.message) || "");
    if (a.confirmed !== undefined || !/confirmed/i.test(m) || !/required|missing/i.test(m)) throw e;
    return oa().callTool(tool, Object.assign({}, a, { confirmed: false }));
  }
}
async function run(tool, args, fallbackPrompt, onNone) {
  save();
  if (!inCard() || !tool) { ask(fallbackPrompt); return; }
  state.busy = true; state.error = ""; render();
  let answered = false;
  try {
    const raw = await callFirst(tool, withLang(Object.assign({}, biz(), args)));
    answered = true;
    const sc = pickStructured(raw);
    state.busy = false;
    if (sc) receive(sc); else if (onNone) onNone(); else ask(fallbackPrompt);
  } catch (e) {
    state.busy = false;
    // The tool's own answer (toolResult) is not a crash. A call that did not go through is reported as that, and
    // an error in drawing what came back as the card's error (plugin-crashes.ts).
    if (!(e && e.toolResult)) crashReport(answered ? "error" : "call", e, { tool });
    // 0.24.0: a restricted part needs the customer signed in, which the chat asks for; the card cannot.
    const locked = (p().restricted || []).indexOf(tool) >= 0 && fallbackPrompt;
    state.error = locked ? "This part needs you to sign in first." : (e && e.message) || "That did not run.";
    state.retry = locked ? { error: state.error, prompt: fallbackPrompt } : null;
    render();
  }
}

const v = (k) => String(state.f[k] == null ? "" : state.f[k]).trim();
const field = (k, label, opts) => {
  const o = opts || {};
  const attrs = ' data-f="' + k + '" value="' + esc(state.f[k] || "") + '"' + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : "") + (o.min ? ' min="' + o.min + '"' : "");
  const hint = o.optional ? " <small>(optional)</small>" : "";
  if (o.type === "textarea") return "<label><span>" + esc(label) + hint + '</span><textarea data-f="' + k + '"' + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : "") + ">" + esc(state.f[k] || "") + "</textarea></label>";
  return "<label><span>" + esc(label) + hint + '</span><input type="' + (o.type || "text") + '"' + attrs + "></label>";
};
const noun = () => p().noun || "item";
const span = () => p().span || "single";
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
const num = (k) => { const n = parseFloat(v(k)); return Number.isFinite(n) && n > 0 ? n : undefined; };
const clean = (o) => { const out = {}; Object.keys(o).forEach((k) => { if (o[k] !== undefined && o[k] !== "") out[k] = o[k]; }); return out; };
const whoFields = () => (p().needsContact ? '<div class="row">' + field("name", "Your name") + field("email", "Your email", { type: "email" }) + "</div>" : "");
const who = () => {
  if (!p().needsContact) return {};
  need(v("name"), "Add your name so the business can reply.");
  need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email")), "Add a valid email so the business can reply.");
  return { name: v("name"), email: v("email") };
};

// What each menu option asks for. Returns { html, prompt, args }: prompt() is the sentence sent to the chat,
// args() the tool arguments when the card runs the tool itself. Both throw a message for the customer.
function formFor(o) {
  // 0.47.0: the host website's offer for one stay (vrp.ts). Only the dates and the number of guests are sent.
  if (o.kind === "directoffer") {
    const check = () => {
      need(v("start"), "Choose a check-in date.");
      need(v("end"), "Choose a check-out date.");
      need(v("end") > v("start"), "The check-out date must be after the check-in date.");
      need(num("guests"), "Say how many guests.");
    };
    const picks = stayChoices().filter((c) => c.end).map((c) => chip(esc(c.label), "data-owhen", c.start + "|" + c.end, v("start") === c.start && v("end") === c.end)).join("");
    return { html: '<div class="row three">' + field("start", "Check-in", { type: "date" }) + field("end", "Check-out", { type: "date" }) + field("guests", "Guests", { type: "number", min: 1, placeholder: "2" }) + "</div>" +
        '<div class="qlabel">Or pick the dates</div><div class="qs">' + picks + "</div>",
      prompt: () => { check(); return "Is it free from " + v("start") + " to " + v("end") + " for " + v("guests") + " guests, and what does it cost?"; },
      args: () => { check(); return { check_in: v("start"), check_out: v("end"), guests: Math.floor(num("guests")) }; } };
  }
  if (o.kind === "lookup") {
    switch (p().engine) {
      case "order":
        return { html: field("q", "What are you looking for?", { optional: true, placeholder: "A " + noun() + " or a category" }),
          prompt: () => (v("q") ? "Do you have " + v("q") + ", and how much is it?" : "Show me what you offer, with prices."),
          args: () => clean({ query: v("q") }) };
      case "stay": {
        const nights = span() === "nights", single = span() === "single";
        const html = '<div class="row' + (single ? "" : " three") + '">' + field("start", nights ? "Check-in" : single ? "Date" : "First day", { type: "date" }) +
          (single ? "" : field("end", nights ? "Check-out" : "Last day", { type: "date", optional: !nights })) + field("guests", "People", { type: "number", min: 1, placeholder: "2" }) + "</div>";
        const check = () => {
          need(v("start"), "Choose a date.");
          if (nights) need(v("end"), "Choose a check-out date.");
          if (v("end")) need(v("end") > v("start") || (!nights && v("end") === v("start")), "The end date must be after the start date.");
        };
        return { html,
          prompt: () => { check(); const when = v("end") && v("end") !== v("start") ? "from " + v("start") + " to " + v("end") : "on " + v("start");
            return "What is available " + when + (v("guests") ? " for " + v("guests") + (v("guests") === "1" ? " person" : " people") : "") + ", and what does it cost?"; },
          args: () => { check(); return clean({ start: v("start"), end: single ? "" : v("end"), guests: num("guests") }); } };
      }
      case "appt":
        return { html: '<div class="row">' + field("what", "What for?", { optional: true, placeholder: "A " + noun() }) + field("date", "Day", { type: "date", optional: true }) + "</div>",
          prompt: () => "What times are open" + (v("date") ? " on " + v("date") : " in the next few days") + (v("what") ? " for " + v("what") : "") + "?",
          args: () => clean({ service: v("what"), date: v("date") }) };
      case "quote":
        return { html: '<div class="row">' + field("what", "What do you need?", { optional: Boolean(p().inCard), placeholder: "A " + noun() }) + field("size", "How much or how big?", { optional: true, placeholder: p().inCard ? "A number, e.g. 3" : "e.g. 3 rooms, 1,200 sq ft, 40 guests" }) + "</div>",
          prompt: () => { need(v("what"), "Say what you need an estimate for."); return "Can I get a price estimate for " + v("what") + (v("size") ? " (" + v("size") + ")" : "") + "?"; },
          args: () => clean({ service: v("what"), size: num("size") }) };
      default:
        return { html: field("ref", "Your reference", { placeholder: "The number or code you were given" }),
          prompt: () => { need(v("ref"), "Add your reference."); return "What is the status of " + v("ref") + "?"; },
          args: () => { need(v("ref"), "Add your reference."); return { reference: v("ref") }; } };
    }
  }
  if (o.kind === "request") {
    return { html: field("details", "What would you like?", { type: "textarea", placeholder: "Say what, when and for how many, in your own words" }) + whoFields(),
      prompt: () => { need(v("details"), "Say what you would like."); const w = who(); return o.title + ": " + v("details") + (w.name ? ". My name is " + w.name + " and my email is " + w.email + "." : ""); },
      args: null };
  }
  // 0.22.0: outside the card's own run (no business chosen yet) a tour or a day pass is asked for in the chat.
  if (o.kind === "tour" || o.kind === "daypass") {
    return { html: field("details", "Where and when?", { type: "textarea", placeholder: "The location, the day" + (o.kind === "tour" ? ", a time" : "") + " and how many people" }),
      prompt: () => { need(v("details"), "Say which location and which day."); return o.title + ": " + v("details"); },
      args: null };
  }
  if (o.kind === "status") {
    return { html: field("ref", "Your reference", { placeholder: "e.g. BP-7K2Q9D" }),
      prompt: () => { need(v("ref"), "Add the reference you were given."); return "What is the status of my request " + v("ref") + "?"; },
      args: () => { need(v("ref"), "Add the reference you were given."); return { reference: v("ref") }; } };
  }
  return { html: field("question", "Your question", { type: "textarea", placeholder: o.example || "" }),
    prompt: () => { need(v("question"), "Type your question."); return v("question"); }, args: null };
}

const back = (label) => '<button class="link" data-view="menu">← ' + (label || "Menu") + "</button>";
const top = (title) => '<div class="bar-top"><h3>' + esc(title) + "</h3>" +
  (nav() && state.hist.length ? '<span class="navs"><button class="link" data-act="back">← Back</button><button class="link" data-view="menu">Menu</button></span>' : back()) + "</div>";
const errLine = () => (state.error ? '<div class="err">' + esc(state.error) + "</div>" + (state.retry && state.retry.error === state.error ? '<div class="actions" style="margin-top:8px"><button class="btn" data-ask="' + esc(state.retry.prompt) + '">Continue in the chat</button></div><div class="note">The chat opens the sign-in page. Use the email and password the business gave you.</div>' : "") : "");
const primary = (label, act, extra) => '<button class="primary" data-act="' + act + '"' + (extra || "") + (state.busy ? " disabled" : "") + ">" + (state.busy ? "Working…" : esc(label)) + "</button>";

// ---- Browsing (version 0.4.0) ----
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const isoDay = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const inDays = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const dayChoices = (n) => Array.from({ length: n }, (x, i) => { const d = inDays(i); return { label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : WD[d.getDay()] + " " + d.getDate(), start: isoDay(d), end: "" }; });
// Date shortcuts for a stay: by the night, the coming weekends; by the day, the next days.
function stayChoices() {
  if (span() !== "nights") return dayChoices(6);
  const dow = new Date().getDay();
  const fri = dow === 6 ? 0 : (5 - dow + 7) % 7, len = dow === 6 ? 1 : 2, next = dow === 6 ? 6 : fri + 7;
  const range = (label, from, nights) => ({ label, start: isoDay(inDays(from)), end: isoDay(inDays(from + nights)) });
  return [range("Tonight", 0, 1), range("This weekend", fri, len), range("Next weekend", next, 2), range("7 nights from today", 0, 7)];
}
const chip = (label, attr, value, on) => '<button class="q' + (on ? " on" : "") + '" ' + attr + '="' + esc(value) + '">' + label + "</button>";
const whenChips = () => stayChoices().map((c) => chip(esc(c.label), "data-when", c.start + "|" + c.end, v("start") === c.start && v("end") === c.end)).join("");
const dayChips = (on) => dayChoices(6).map((c) => chip(esc(c.label), "data-day", c.start, on === c.start)).join("");
// Tap-to-choose options under a look-up form: the business's own categories and services (plugin.quick) and
// calendar shortcuts. Each runs the look-up.
function quickFor(o) {
  if (!nav() || o.kind !== "lookup") return "";
  const k = quick();
  switch (p().engine) {
    case "order": {
      const cats = k.categories || [];
      return cats.length ? '<div class="qlabel">Or browse</div><div class="qs">' + chip("Everything", "data-cat", "") + cats.map((c) => chip(esc(c.name) + " <small>" + c.count + "</small>", "data-cat", c.name)).join("") + "</div>" : "";
    }
    case "stay": {
      // Party-size buttons only where the business's largest option is small enough to list (rooms, tables).
      const max = k.maxGuests && k.maxGuests <= 12 ? Math.min(k.maxGuests, 8) : 0;
      const people = Array.from({ length: max }, (x, i) => chip(String(i + 1), "data-guests", String(i + 1), v("guests") === String(i + 1))).join("");
      return (max ? '<div class="qlabel">People</div><div class="qs">' + people + "</div>" : "") + '<div class="qlabel">Or pick the dates</div><div class="qs">' + whenChips() + "</div>";
    }
    case "appt": {
      const list = k.services || [];
      // 0.130.0 (servicePages): with photos, each is a picture button that opens its own page.
      const tiles = list.some((x) => x.image);
      return (list.length ? '<div class="qlabel">Or choose</div>' + (tiles ? '<div class="stiles">' + list.map((x) => '<button class="stile" data-service="' + esc(x.id) + '">' + (x.image ? '<img src="' + esc(x.image) + '" alt="" loading="lazy">' : "") + "<span>" + esc(x.name) + "</span></button>").join("") + "</div>" : '<div class="qs">' + list.map((x) => chip(esc(x.name), "data-service", x.id)).join("") + "</div>") : "") +
        '<div class="qlabel">Or pick the day</div><div class="qs">' + dayChips(v("date")) + "</div>";
    }
    case "quote": {
      const list = k.services || [];
      return list.length ? '<div class="qlabel">Or choose</div><div class="qs">' + list.map((x) => chip(esc(x.name), "data-rule", x.id)).join("") + "</div>" : "";
    }
    default:
      return "";
  }
}
// Other places to go from a result: the look-up, the business's questions and answers, its contact details.
// 0.7.0: the business's own buttons (WhatsApp, booking, directions, reviews, social media), where they help.
function actionBar(keep, title) {
  const list = (p().actions || []).filter((a) => a && /^https:\/\//.test(a.href) && keep(a)).slice(0, 12);
  if (!list.length) return "";
  return '<div class="more acts">' + (title ? "<span>" + esc(title) + "</span>" : "") + list.map((a) => '<button class="btn' + (a.key === "whatsapp" ? " wa" : "") + '" data-href="' + esc(a.href) + '">' + (a.key === "whatsapp" ? icon("whatsapp") : "") + esc(a.label) + "</button>").join("") + "</div>";
}
function links(except) {
  // Next to availability and open times: the business's own booking page, for a customer who wants a confirmed slot.
  const book = except === "lookup" ? actionBar((a) => a.group === "calendars", "Or book directly") : "";
  if (!nav()) return book;
  const out = state.options.map((o, i) => (o.kind === except || o.hidden || o.kind === "request" || o.kind === "status" ? "" : '<button class="q" data-open="' + i + '">' + esc(o.title) + "</button>")).join("");
  return book + (out ? '<div class="more"><span>More</span>' + out + "</div>" : "");
}
// Back: every screen left on the way is remembered, except the menu and the screens that only confirm.
function track() {
  const cur = { v: state.view, open: state.open, sel: state.sel };
  const was = state.shown;
  const same = was && was.v === cur.v && (cur.v !== "form" || was.open === cur.open) && (["item", "option", "member", "mwrite", "speaker", "exhibitor", "tday"].indexOf(cur.v) < 0 || was.sel === cur.sel);
  if (same) return;
  if (["menu", "sent", "whatsapp", "visit", "loading"].indexOf(cur.v) >= 0) state.hist = [];
  else if (!state.going && was && ["menu", "loading", "asked", "sent", "whatsapp", "visit", "confirm"].indexOf(was.v) < 0) state.hist = state.hist.concat([was]).slice(-12);
  state.going = false; state.shown = cur;
}
function goBack() {
  const h = state.hist.pop();
  state.going = true;
  if (h) { state.view = h.v; state.open = h.open; state.sel = h.sel; } else { state.view = "menu"; state.homeLeft = true; }
  state.error = ""; render();
}
// The industry-wide plugin serves every business of its industry: here the customer chooses one, and the
// card then works for it (results, requests) instead of handing each step to the chat.
function picker() {
  if (p().bound || !nav() || !(p().inCard && oa() && oa().callTool)) return "";
  if (state.business) return '<div class="sum biz"><div><b>' + esc(state.bizName || state.business) + "</b><span>" + (p().sample ? "Sample data, not a real business. " : "") + 'Results and requests here are for this business.</span></div><button class="btn" data-act="unbiz">Change</button></div>';
  const list = state.businesses || [];
  return '<div class="form pick"><div class="qlabel">Which business?</div>' +
    (list.length ? '<div class="qs">' + list.map((b) => chip(esc(b.name) + (b.where ? " · " + esc(b.where) : "") + (b.sample && !/sample/i.test(b.name) ? " <small>sample</small>" : ""), "data-biz", b.slug)).join("") + "</div>" : "") +
    '<div class="find"><input type="text" data-f="biz" data-enter="biz" value="' + esc(state.f.biz || "") + '" placeholder="Type the name of the business"><button class="btn" data-act="biz">' + (state.busy ? "Looking…" : "Use") + "</button></div>" + errLine() +
    '<div class="note" style="margin-top:0">Choose a business to see its prices, availability and requests here. Without one, the options below continue in the chat.</div></div>';
}
async function chooseBiz(name) {
  // The name goes as typed: the server finds the business by its name or its address name.
  const slug = String(name || "").trim().slice(0, 80);
  const contact = opt("contact");
  if (!slug || !contact) { state.error = "Type the name of the business."; render(); return; }
  state.busy = true; state.error = ""; render();
  try {
    const sc = pickStructured(await oa().callTool(contact.tool, { business: slug }));
    if (!sc || !sc.business) throw new Error("none");
    if (sc.plugin) { state.plugin = sc.plugin; state.options = sc.options || state.options; }
    state.business = sc.business; state.bizName = (sc.plugin && sc.plugin.businessName) || (sc.contact && sc.contact.name) || slug;
    state.data = {}; state.cart = {}; state.items = {}; state.mem = {}; state.hist = []; state.f.biz = ""; state.busy = false; state.view = "menu";
    save(); render();
  } catch (e) { state.busy = false; state.error = "No business with that name was found here. Check the spelling, or ask in the chat."; render(); }
}

// A picked theme's decorations (CardDecor in card-themes.ts): bands above and below the content, a divider under the
// business's name, and stickers. Named patterns, shapes and motions only; colours and path data are checked again here.
const DEC_HEX = /^#[0-9a-f]{6}$/, DEC_PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9 ,.\-]{3,1500}$/;
const DEC_SHAPES = {
  star: "M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.8 21.1l1.6-7L2 9.3l7.1-.7z",
  heart: "M12 21C6.5 17.2 3 13.6 3 9.4 3 6.6 5.1 4.5 7.8 4.5c1.7 0 3.2.8 4.2 2.2 1-1.4 2.5-2.2 4.2-2.2C18.9 4.5 21 6.6 21 9.4c0 4.2-3.5 7.8-9 11.6z",
  diamond: "M12 2l8 10-8 10-8-10z",
  circle: "M12 3a9 9 0 100 18 9 9 0 000-18z",
  leaf: "M20.5 3.5C11 3 4.5 7.5 4.5 14.5c0 1.5.3 2.8.9 4L3 21l1.5 1.5 2.3-2.4c1.3.7 2.8 1.1 4.2 1.1 7.5 0 10.5-8 9.5-17.7z",
  sun: "M12 7a5 5 0 100 10 5 5 0 000-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8L7 8.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4L7 15.600l1.4 1.4-2.8 2.8zM15.6 7l2.8-2.8 1.4 1.4L17 8.4z",
};
const decor = () => (p().bound && p().decor) || null;
function decorBand(b, cls) {
  if (!b || !Array.isArray(b.colors)) return "";
  const c = b.colors.filter((x) => DEC_HEX.test(x)).slice(0, 5), n = c.length;
  if (!n) return "";
  const stops = (deg) => "linear-gradient(" + deg + "," + c.map((x, i) => x + " " + (100 * i / n).toFixed(2) + "% " + (100 * (i + 1) / n).toFixed(2) + "%").join(",") + ")";
  const bg = b.pattern === "lines" ? stops("180deg")
    : b.pattern === "serrated" && n >= 2 ? "conic-gradient(from -45deg at 50% 100%," + c[0] + " 90deg,transparent 0) 0 100%/12px 55% repeat-x,linear-gradient(" + c[0] + "," + c[0] + ") 0 0/100% 46% no-repeat," + c[1]
    : b.pattern === "slant" ? "repeating-linear-gradient(115deg," + c.map((x, i) => x + " " + i * 10 + "px " + (i + 1) * 10 + "px").join(",") + ")"
    : b.pattern === "dots" ? c.map((x, i) => "radial-gradient(circle at 7px 50%," + x + " 0 3px,transparent 3.6px) " + i * 14 + "px 0/" + n * 14 + "px 100% repeat-x").join(",")
    : stops("90deg");
  return '<span class="dec ' + cls + (b.motion === "shimmer" || b.motion === "twinkle" ? " " + b.motion : "") + '" aria-hidden="true" style="background:' + bg + '"></span>';
}
function decorSvg(s) {
  const d = s && (s.path && DEC_PATH.test(s.path) ? s.path : DEC_SHAPES[s.shape]);
  if (!d || !DEC_HEX.test(s.color)) return "";
  const m = ["twinkle", "float", "spin", "flow"].indexOf(s.motion) >= 0 ? s.motion : "";
  const cls = [m, s.large ? "big" : ""].filter(Boolean).join(" ");
  return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : "") + '><g><path d="' + d + '" ' + (s.line ? 'fill="none" stroke="' + s.color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"' : 'fill="' + s.color + '"') + "/></g></svg>";
}
// 0.42.0: the events screen (events-list.ts): a month of events with category tabs and search, and one event's screen.
// 0.43.0: on a computer, an event's own page and its details open in a panel beside the list; on a phone the page
// opens as before and the details take the screen.
// How a listing's Details open (listing-details.ts): "panel" (the default), "chat" or "off"; "" on an older version.
const listMode = () => p().listing || "";
const listWide = () => Boolean(listMode()) && window.innerWidth >= 640 && !splitOn();
const listPanel = () => listWide() && listMode() !== "chat";
const evPrompt = (e) => "Tell me more about " + e.name + (e.url ? " (" + e.url + ")" : "") + ", " + e.when + (e.place ? " at " + e.place : "") + ": what to expect, how to get tickets or take part, how to get there, and anything else worth knowing before going. You may use what you know and search the web; tell me which parts are not from " + (p().businessName || p().title || "the business") + "'s calendar.";
// 0.113.0 (eventsHome): the card opens on the events list; the other options are small buttons above it.
// 0.115.0 (eventsWindow): the next 30 days from today, and the header over the home list.
function evWindow() {
  if ((state.ewin || "30") !== "30") return null;
  const t = new Date(), iso = (d) => d.toISOString().slice(0, 10);
  const from = new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())), to = new Date(from.getTime() + 29 * 86400000);
  return { from: iso(from), to: iso(to), label: from.getUTCDate() + " " + EV_MON[from.getUTCMonth()] + " " + from.getUTCFullYear() + " \u2013 " + to.getUTCDate() + " " + EV_MON[to.getUTCMonth()] + " " + to.getUTCFullYear() };
}
function evHero(d, win, n) {
  const name = p().businessName || p().title || "";
  const what = win ? tr("Next 30 days") + " (" + win.label + ")" : d.monthLabel || tr("All");
  return '<div class="ehero"><small>' + esc(name) + "</small><b>" + esc(what) + "</b><span>" + n + " " + esc(tr("events")) + "</span></div>";
}
// In full screen the list stays on the left whatever opens on the right.
function evHomeLeft() { const v = state.view; if (v !== "menu" && v !== "events") state.view = "events"; const h = homeBody(); state.view = v; return h; }
// 0.118.0 (layoutHome): with a menu layout chosen, the layout on top and the events list under it; with Standard
// (tiles), the small option buttons and the list (homeChips).
const layHome = () => Boolean(p().layoutHome && p().bound && activeLayout() && !picker());
const homeBody = () => (layHome() ? menuView() + '<div class="homelist">' + eventsScreen() + "</div>" : eventsScreen());
// Whether the layout draws the card's header itself: on the home screen only when it is drawn there (layHome).
const layoutOwnHead = (homeNow) => (p().layoutHome && homeNow ? layHome() && Boolean(LAYOUTS[activeLayout()].own) : Boolean(state.view === "menu" && p().bound && activeLayout() && LAYOUTS[activeLayout()].own && !picker()));
const evHome = () => Boolean(p().eventsHome && (state.data.events || state.menuEv));
function homeChips() {
  const l = opt("lookup"), others = state.options.filter((o) => !o.hidden && o !== l);
  return others.length ? '<div class="hchips">' + others.map((o) => '<button class="btn" data-open="' + state.options.indexOf(o) + '">' + esc(o.title) + "</button>").join("") + "</div>" : "";
}
// 0.119.0 (cardCounts): an event's links open through BizPlug's counting link (app/go), which forwards to the event's
// own link; Details and menu taps are counted with a request for a tiny picture. Nothing about the customer is sent.
const cq = () => (p().countTest ? "&stage=test" : "");
const evL = (e, k) => { const raw = k === "url" ? e.url : k === "maps" ? e.mapsUrl : e.calendar; return p().countBase && raw && e.id ? p().countBase + "/ev?e=" + encodeURIComponent(e.id) + "&k=" + k + cq() : raw; };
function tap(kind, v) { if (!p().countBase || !v) return; try { new Image().src = p().countBase + "/tap?k=" + kind + "&" + (kind === "details" ? "e" : "t") + "=" + encodeURIComponent(String(v).slice(0, 60)) + cq() + "&r=" + Date.now(); } catch (e) {} }
function evFly(e) {
  return '<div class="fly" data-act="eflyx"><div class="sheet" role="dialog" aria-label="' + esc(e.name) + '">' + evSheet(e) + "</div></div>";
}
// The event's details: in the side panel over the list, or (0.113.0, full screen) on the right beside it.
function evSheet(e) {
  const biz = p().businessName || p().title || "the business";
  const prompt = evPrompt(e), ask = listMode() === "panel";
  return '<div class="bar-top"><span class="kd">Event</span><button class="link" data-act="eflyx">Close ✕</button></div>' + evImg(e) +
    '<div style="margin-top:10px">' + evTags(e) + '<div class="enm" style="font-size:18px;font-weight:700;line-height:1.25">' + esc(e.name) + "</div></div>" +
    '<div class="qlabel" style="margin-top:12px">When</div><div class="bl" style="margin-top:3px">' + esc(e.when) + "</div>" +
    (e.place ? '<div class="qlabel" style="margin-top:12px">Where</div><div class="bl" style="margin-top:3px">' + esc(e.place) + "</div>" : "") +
    (e.free || e.price ? '<div class="qlabel" style="margin-top:12px">Price</div><div class="bl" style="margin-top:3px">' + (e.free ? "Free entry" : esc(e.price) + " per person") + "</div>" : "") +
    (e.blurb ? '<p class="about">' + esc(e.blurb) + "</p>" : "") +
    '<div class="actions" style="margin-top:14px">' + (e.url ? '<button class="btn go" data-href="' + esc(evL(e, "url")) + '">' + esc(e.urlLabel || "Open its page") + "</button>" : "") +
    (e.mapsUrl ? '<button class="btn" data-href="' + esc(evL(e, "maps")) + '">Directions</button>' : "") + (e.calendar ? '<button class="btn" data-href="' + esc(evL(e, "cal")) + '">Add to calendar</button>' : "") + "</div>" +
    (ask ? '<button class="primary morebtn" data-own="1" data-ask="' + esc(prompt) + '">Ask ' + esc(AI()) + " for more</button>" +
      '<div class="note">Ask ' + esc(AI()) + " for more continues in the chat, where " + esc(AI()) + " may add what it knows or finds on the web. That part does not come from " + esc(biz) + "&rsquo;s calendar; check anything important on the event&rsquo;s own page.</div>"
      : '<div class="note">As listed by ' + esc(biz) + ". Check anything important on the event&rsquo;s own page.</div>");
}
function evButtons(e, detail) {
  const fly = !detail && listPanel(), chat = !detail && listWide() && listMode() === "chat";
  return '<div class="acts">' + (e.url ? '<button class="btn go" ' + (fly ? 'data-efly="' + esc(e.id) + '"' : 'data-href="' + esc(evL(e, "url")) + '"') + ">" + esc(e.urlLabel || "Open its page") + "</button>" : (opt("request") ? '<button class="btn go" data-pick-stay="' + esc(e.id) + '" data-name="' + esc(e.name) + '" data-total="' + esc(e.price || "") + '">' + esc(opt("request").title) + "</button>" : "")) +
    (e.mapsUrl ? '<button class="btn" data-href="' + esc(evL(e, "maps")) + '">Directions</button>' : "") +
    (detail ? (e.calendar ? '<button class="btn" data-href="' + esc(evL(e, "cal")) + '">Add to calendar</button>' : "") : (chat ? '<button class="btn" data-own="1" data-ask="' + esc(evPrompt(e)) + '">Details</button>' : '<button class="btn" ' + (fly ? "data-efly" : "data-ev") + '="' + esc(e.id) + '">Details</button>')) + "</div>";
}
function evTags(e) {
  return '<div class="etags">' + (e.category ? '<span class="ecat">' + esc(e.category) + "</span>" : "") + (e.status ? '<span class="estat">' + esc(e.status) + "</span>" : "") + (e.free ? '<span class="efree">Free</span>' : "") + "</div>";
}
function evDate(e) {
  const d = new Date(e.start + "T00:00:00Z"), same = e.end === e.start;
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return '<div class="edate"><b>' + d.getUTCDate() + (same ? "" : "+") + "</b><small>" + mon + "</small></div>";
}
// 0.103.0 (eventPictures): an event's own picture, and a calendar with pictures as one scrolling list of picture cards
// (events-list.ts, all): the picture with the dates on it and an add-to-calendar button, then the place, the name,
// the description, the tags and the event's buttons.
const EV_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const evPic = (e) => (e.image && /^https:\/\//.test(e.image) ? e.image : "");
const evImg = (e) => (evPic(e) ? '<img class="eflyimg" src="' + esc(evPic(e)) + '" alt="" loading="lazy" data-ev-img>' : "");
function evBadge(e) {
  // The year shows only on an event that runs into another year.
  const a = new Date(e.start + "T00:00:00Z"), b = new Date(e.end + "T00:00:00Z"), yr = a.getUTCFullYear() !== b.getUTCFullYear();
  const mon = (d) => EV_MON[d.getUTCMonth()] + (yr ? " " + d.getUTCFullYear() : "");
  return '<div class="ebadge"><b>' + a.getUTCDate() + "</b><small>" + mon(a) + "</small>" + (e.end === e.start ? "" : "<i>to</i><b>" + b.getUTCDate() + "</b><small>" + mon(b) + "</small>") + "</div>";
}
function evPicCard(e) {
  return '<div class="evc"><div class="epic">' + (evPic(e) ? '<img src="' + esc(evPic(e)) + '" alt="" loading="lazy" data-ev-img>' : "") + evBadge(e) +
    (e.calendar ? '<button class="ecal" data-href="' + esc(evL(e, "cal")) + '" aria-label="Add to calendar" title="Add to calendar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18M12 13v5M9.500 15.500h5"/></svg></button>' : "") + "</div>" +
    '<div class="ebody">' + (e.place ? '<div class="eplace">' + esc(e.place) + "</div>" : "") + '<div class="enm">' + esc(e.name) + "</div>" + (e.blurb ? '<div class="ebl">' + esc(e.blurb) + "</div>" : "") +
    evTags(e) + (e.price ? '<div class="epr">' + esc(e.price) + " per person</div>" : "") + evButtons(e, false) + "</div></div>";
}
// 0.109.0 (eventRows): the same event as a wide row: the picture with its date on the left, and beside it the
// category, the name, the dates and place, the description and the buttons, Add to calendar among them. On a
// narrow card the picture is on top.
const EV_CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>', EV_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.800 7 11 7 11z"/><circle cx="12" cy="10" r="2.500"/></svg>';
function evRow(e) {
  const a = new Date(e.start + "T00:00:00Z");
  const acts = evButtons(e, false).replace(/<\/div>$/, "") + (e.calendar ? '<button class="btn" data-href="' + esc(evL(e, "cal")) + '">' + EV_CAL + "Add to calendar</button>" : "") + "</div>";
  return '<div class="evr"><div class="epic">' + (evPic(e) ? '<img src="' + esc(evPic(e)) + '" alt="" loading="lazy" data-ev-img>' : "") +
    '<div class="eday"><b>' + a.getUTCDate() + "</b><small>" + EV_MON[a.getUTCMonth()] + "</small>" + (e.end === e.start ? "" : "<i>→</i>") + "</div></div>" +
    '<div class="ebody">' + evTags(e) + '<div class="enm">' + esc(e.name) + '</div><div class="emeta"><span>' + EV_CAL + esc(e.when) + "</span>" + (e.place ? "<span>" + EV_PIN + esc(e.place) + "</span>" : "") + (e.price ? "<span>" + esc(e.price) + " per person</span>" : "") + "</div>" +
    (e.blurb ? '<div class="ebl">' + esc(e.blurb) + "</div>" : "") + acts + "</div></div>";
}
const evMonthName = (m) => (/^[0-9]{4}-[0-9]{2}$/.test(m || "") ? EV_MON[Number(m.slice(5)) - 1] + " " + m.slice(0, 4) : "");
// 0.44.0: the events the business features, as a row of large cards to swipe or click through.
function evFeatured(d) {
  const list = d.featured || [];
  if (!list.length) return "";
  return '<div class="efeat"><div class="qlabel">Featured</div><div class="erail">' + list.map((e) =>
    '<button class="efc" ' + (listPanel() ? "data-efly" : listWide() && listMode() === "chat" ? 'data-own="1" data-ask="' + esc(evPrompt(e)) + '" data-x' : "data-ev") + '="' + esc(e.id) + '">' +
    '<div class="etop">' + evDate(e) + "<div>" + evTags(e) + "</div></div>" + '<div class="enm">' + esc(e.name) + '</div><div class="ewh">' + esc(e.when) + (e.place ? " · " + esc(e.place) : "") + "</div></button>").join("") + "</div></div>";
}
const evAll = (d) => (d.events || []).concat((d.featured || []).filter((f) => !(d.events || []).some((e) => e.id === f.id)));
function eventsScreen() {
  const d = state.data.events || state.menuEv || { events: [], categories: [] }, lookup = opt("lookup");
  // 0.113.0: the card's home: the other options above the list instead of a heading with Menu; in full screen an
  // event's details show on the right (render), not over the list.
  const home = evHome() && (state.view === "menu" || state.view === "events");
  const top0 = home ? (layHome() ? "" : homeChips()) : top(lookup ? lookup.title : "Events");
  const one = home && splitOn() ? null : evAll(d).filter((e) => e.id === (state.ev || d.open))[0];
  if (one) {
    return top0 + '<div class="edetail"><div class="ev"><div>' + evImg(one) + (evPic(one) ? '<div style="height:10px"></div>' : "") + evTags(one) + '<div class="enm">' + esc(one.name) + '</div><div class="ewh">' + esc(one.when) + (one.place ? " · " + esc(one.place) : "") + (one.price ? " · " + esc(one.price) + " per person" : "") + "</div>" +
      (one.blurb ? '<div class="ebl">' + esc(one.blurb) + "</div>" : "") + evButtons(one, true) + '</div></div></div><div class="actions"><button class="btn" data-ev="">' + (p().eventsMenu && !p().eventsHome && state.menuEv ? "← Menu" : "← All events") + '</button></div>';
  }
  const cat = state.f.ecat || "", q = (state.f.eq || "").toLowerCase();
  // 0.115.0 (eventsWindow): the home list opens on the next 30 days; All shows every upcoming event.
  const win = home && p().eventsWindow && !d.monthLabel ? evWindow() : null;
  const list = (d.events || []).filter((e) => (!win || (e.end >= win.from && e.start <= win.to)) && (!cat || e.category === cat) && (!q || (e.name + " " + e.category + " " + e.place + " " + e.blurb).toLowerCase().indexOf(q) >= 0));
  const month = '<div class="emon"><button class="calnav" data-emonth="' + esc(d.prev || "") + '"' + (d.prev ? "" : " disabled") + ' aria-label="Previous month">‹</button><b>' + esc(d.monthLabel || "") + '</b><button class="calnav" data-emonth="' + esc(d.next || "") + '"' + (d.next ? "" : " disabled") + ' aria-label="Next month">›</button></div>';
  const cats = (d.categories || []).filter((c) => c.count > 0);
  const tabs = cats.length > 1 ? '<div class="etabs"><button class="etab' + (cat ? "" : " on") + '" data-ecat="">All</button>' + cats.map((c) => '<button class="etab' + (cat === c.name ? " on" : "") + '" data-ecat="' + esc(c.name) + '">' + esc(c.name) + "</button>").join("") + "</div>" : "";
  const search = (d.events || []).length > 6 ? '<div class="esearch"><input id="f-eq" placeholder="Search events" value="' + esc(state.f.eq || "") + '"><button class="btn" data-esearch="1">Search</button></div>' : "";
  const rows = list.length ? list.map((e) => '<div class="ev">' + evDate(e) + "<div>" + evTags(e) + '<div class="enm">' + esc(e.name) + '</div><div class="ewh">' + esc(e.when) + (e.place ? " · " + esc(e.place) : "") + (e.price ? " · " + esc(e.price) : "") + "</div>" + evButtons(e, false) + "</div></div>").join("")
    : '<div class="empty">' + ((d.events || []).length ? "No event matches. Try another category or search." : "No events listed in " + esc(d.monthLabel || "this month") + ".") + "</div>";
  const flown = state.efly && !(home && splitOn()) ? evAll(d).filter((e) => e.id === state.efly)[0] : null;
  if (d.all) {
    // One scrolling list: the first cards, and More for the rest. A month that was asked for shows with a way back.
    const shown = list.slice(0, state.emore || 24);
    const back = d.monthLabel ? '<div class="emon"><b>' + esc(d.monthLabel) + '</b><button class="btn" data-eall="1">All</button></div>' : "";
    const cards = list.length ? (d.rows ? '<div class="erows">' + shown.map(evRow).join("") + "</div>" : '<div class="egrid">' + shown.map(evPicCard).join("") + "</div>") + (list.length > shown.length ? '<div class="actions"><button class="btn" data-emore="1">More</button></div>' : "")
      : '<div class="empty">' + ((d.events || []).length ? "No event matches. Try another category or search." : "No events listed.") + "</div>";
    if (d.rows) {
      // The count, the months to step through (the whole list in the middle) and a search box that is always there.
      // 0.115.0: Next 30 days and All side by side between the month buttons.
      const mid = home && p().eventsWindow
        ? '<span class="ewins"><button class="btn' + (win ? " on" : "") + '" data-ewin="30">' + esc(tr("Next 30 days")) + '</button><button class="btn' + (!win && !d.monthLabel ? " on" : "") + '" data-ewin="all">' + esc(tr("All")) + (!win && !d.monthLabel ? " · " + list.length : "") + "</button></span>"
        : '<button class="btn' + (d.monthLabel ? "" : " on") + '" data-eall="1">' + (d.monthLabel ? "All" : "All · " + list.length) + "</button>";
      const nav = '<div class="enav"><button class="btn" data-emonth="' + esc(d.prev || "") + '"' + (d.prev ? "" : " disabled") + ">‹ " + esc(evMonthName(d.prev)) + "</button>" + mid + '<button class="btn" data-emonth="' + esc(d.next || "") + '"' + (d.next ? "" : " disabled") + ">" + esc(evMonthName(d.next)) + " ›</button></div>";
      const head = home && p().eventsWindow ? evHero(d, win, list.length) : d.monthLabel ? '<div class="ehead"><b>' + esc(d.monthLabel) + "</b><span>" + list.length + "</span></div>" : "";
      const find = '<div class="esearch"><input id="f-eq" placeholder="Search events" value="' + esc(state.f.eq || "") + '"><button class="btn" data-esearch="1">Search</button></div>';
      return top0 + head + nav + find + tabs + (state.busy ? '<div class="note">Loading…</div>' : "") + errLine() + cards + (flown ? evFly(flown) : "");
    }
    return top0 + back + tabs + search + (state.busy ? '<div class="note">Loading…</div>' : "") + errLine() + cards + (flown ? evFly(flown) : "");
  }
  return top0 + evFeatured(d) + month + tabs + search + (state.busy ? '<div class="note">Loading…</div>' : "") + errLine() + rows + (flown ? evFly(flown) : "");
}
// Under a layout that draws its own header the stickers are left out: they sit beside the business's name, which the
// layout draws itself (often with its own picture), and without the name they would cover the full-screen bar.
function decorTop(ownHead) {
  const d = decor();
  if (!d) return "";
  const all = Array.isArray(d.stickers) && !ownHead ? d.stickers.slice(0, 3) : [];
  const still = all.filter((s) => s.motion !== "walk").map(decorSvg).join(""), walk = all.filter((s) => s.motion === "walk").map(decorSvg).join("");
  return decorBand(d.header, "top") + (walk ? '<div class="dwalk' + (all.some((s) => s.motion === "walk" && s.large) ? " big" : "") + '" aria-hidden="true">' + walk + "</div>" : "") + (still ? '<div class="stk n' + all.filter((s) => s.motion !== "walk").length + (all.some((s) => s.motion !== "walk" && s.large) ? " big" : "") + '" aria-hidden="true">' + still + "</div>" : "");
}
const decorMid = () => (decor() ? decorBand(decor().divider, "mid") : "");
const decorBottom = () => (decor() ? decorBand(decor().footer, "bot") : "");
// 0.164.0 (bannerTop): the business's banner as one strip across the top of every screen, above both halves in full
// screen. It stands in for the banner above the menu, so a layout gets none to draw (layoutCtx).
// 0.165.0 (bannerHome): a tap on it opens the front page.
const topPicture = () => {
  if (!state.plugin || !p().bannerTop || !p().banner) return "";
  const img = '<img class="banner" src="' + esc(p().banner) + '" alt="' + esc(p().title || "") + '">';
  return p().bannerHome ? '<button class="btop" data-act="front" aria-label="' + esc(tr("Front page")) + '">' + img + "</button>" : '<div class="btop">' + img + "</div>";
};
// The front page: the activity the card opens on, as the customer left it (kept stories stay), else the menu. A card that
// opened on another answer has no activity yet, so it asks for the menu, which brings it.
function goFront() {
  state.error = ""; state.ev = ""; state.efly = ""; state.hist = []; state.going = true;
  toTop();
  if (state.home) {
    state.data.activity = state.home; state.view = "activity"; state.homeLeft = false;
    if (homeMount && homeMount.key === state.home.key) homeMount.api.front();
    render();
  } else if (p().bannerHome === "activity" && inCard()) { state.view = "menu"; state.homeLeft = false; run("show_menu", {}, ""); }
  else { state.view = "menu"; render(); }
}
function header() {
  const d = p();
  // A business's card shows no BizPlug mark (BizPlug stays in the contact bar); the industry-wide one does.
  // 0.25.0: the business's own logo in place of the store icon; the store icon comes back if the logo fails to load (render).
  const mark = !d.bound ? MARK : d.logo && d.logoWide ? '<span class="wm"><img src="' + esc(d.logo) + '" alt="' + esc(d.title || "") + '" data-fallback="store"></span>' : d.logo ? '<span class="ic logo"><img src="' + esc(d.logo) + '" alt="' + esc(d.title || "") + '" data-fallback="store"' + (/[?&]c=1/.test(d.logo) ? ' crossorigin="anonymous" data-fit' : "") + '></span>' : '<span class="ic">' + icon("store") + "</span>";
  // 0.21.0: the business's own picture above the menu, from BizPlug's site (card-banner.ts); removed if it fails to load (render).
  // In full screen the menu stays on the left while a screen is open on the right, so the banner stays with it.
  const banner = d.banner && !d.bannerTop && (state.view === "menu" || splitOn()) ? '<img class="banner" src="' + esc(d.banner) + '" alt="' + esc(d.title || "") + '">' : "";
  return banner + '<div class="glow"></div><div class="head">' + mark + '<div><div class="t">' + esc(d.title || "Plugin") + '</div><div class="s">' + esc(d.subtitle) + "</div></div></div>";
}
// 0.75.0: the business's notices under its name (card-notices.ts), each closed with its ✕ and kept closed in this chat.
function noticeBar() {
  const list = (p().notices || []).filter((n) => n && n.text && state.closed.indexOf(n.id) < 0).slice(0, 3);
  if (!list.length || !(state.view === "menu" || splitOn())) return "";
  return '<div class="notices" role="status">' + list.map((n) => '<div class="notice">' + icon("megaphone") + "<div>" + (n.heading ? "<b>" + esc(n.heading) + "</b>" : "") + "<span>" + esc(n.text) + '</span></div><button class="nx" data-nx="' + esc(n.id) + '" aria-label="Close" title="Close">✕</button></div>').join("") + "</div>";
}
// 0.75.0: the business's own footer under the menu: its picture (from BizPlug's site, removed if it fails to load), a line and links.
function cardFooter() {
  // A layout that draws the footer itself (layout.json ownFooter, ctx.footer) leaves the card's out of its menu.
  if (state.view === "menu" && p().bound && activeLayout() && LAYOUTS[activeLayout()].foot && !picker()) return "";
  const f = p().footer;
  if (!f || !(f.text || f.image || (f.links || []).length)) return "";
  const links = (f.links || []).filter((l) => l && l.label && /^https:\/\//.test(l.url)).slice(0, 4);
  return '<div class="cfoot">' + (f.image ? '<img class="cfimg" src="' + esc(f.image) + '" alt="">' : "") + (f.text ? '<div class="cftext">' + esc(f.text) + "</div>" : "") +
    (links.length ? '<div class="cflinks">' + links.map((l) => '<button class="link" data-href="' + esc(l.url) + '">' + esc(l.label) + "</button>").join("") + "</div>" : "") + "</div>";
}
function contactBar() {
  const c = p().contact || {};
  if (!c.whatsapp && !c.email) return "";
  return '<div class="contact"><div class="ct"><b>' + esc(c.title) + "</b><span>" + esc(c.description) + "</span></div>" +
    (c.whatsapp ? '<button class="btn wa" data-href="' + esc(c.whatsapp) + '">' + icon("whatsapp") + "WhatsApp</button>" : "") +
    (c.email ? '<button class="btn" data-href="' + esc(c.email) + '">' + icon("mail") + "Email</button>" : "") + "</div>";
}
// ---- 0.31.0: the business's menu layout (card-layouts.ts, layouts/<id>/) ----
const LAYOUT_SHORT = { question: "Ask", status: "Status", members: "Members", contact: "Contact", committees: "Committees", news: "News", social: "Social", agenda: "Agenda", speakers: "Speakers", exhibitors: "Exhibitors", features: "Features", pricing: "Pricing", guides: "Help", support: "Support", enquiry: "Enquire", tickets: "Tickets", myreg: "My ticket", survey: "Survey", meet: "Who to meet", meeting: "Meetings", mycal: "My calendar", tour: "Tour", daypass: "Day pass", account: "Account" };
// A short label for tabs, round buttons and chapters.
function shortOf(o) {
  if (o.short) return o.short;
  const e = p().engine;
  if (o.kind === "lookup") return e === "stay" ? (p().span === "nights" && !p().homeWords ? "Rooms" : "Dates") : e === "order" ? "Menu" : e === "appt" ? "Times" : e === "quote" ? "Prices" : "Look up";
  if (o.kind === "request") return e === "stay" || e === "appt" ? "Book" : e === "order" ? "Order" : "Request";
  if (o.kind === "members" && p().memberWords) return p().memberWords.many.charAt(0).toUpperCase() + p().memberWords.many.slice(1);
  return LAYOUT_SHORT[o.kind] || o.title;
}
function layoutIcon(o) { const stay = p().engine === "stay"; return icon(stay && o.kind === "lookup" ? "calendar" : stay && o.kind === "request" ? "bed" : o.icon || o.kind); }
const activeLayout = () => { const id = p().layout; return id && LAYOUTS[id] ? id : ""; };
// What a layout gets: the business, its menu, BizPlug's contact links and the layout's own state.
function layoutCtx() {
  const d = p(), name = d.businessName || d.title || "";
  const opts = state.options.filter((o) => !o.hidden);
  const c = d.contact || {};
  return {
    business: { name: name, subtitle: d.subtitle || "", logo: d.logo || null, logoWide: Boolean(d.logoWide), banner: d.bannerTop ? null : d.banner || null, bannerTop: Boolean(d.bannerTop && d.banner), initials: name.split(/\s+/).filter((w) => /^[A-Z0-9]/.test(w)).slice(0, 3).map((w) => w[0]).join("") || name.slice(0, 2).toUpperCase(), engine: d.engine || "", span: d.span || "" },
    options: opts.map((o, i) => ({ index: state.options.indexOf(o), kind: o.kind, title: o.title, short: shortOf(o), description: o.description || "", example: o.example || "", icon: layoutIcon(o), image: (d.pictures || {})[o.key ? o.kind + ":" + o.key : o.kind] || null, start: i === 0 })),
    contact: c.whatsapp || c.email ? { title: c.title || "", description: c.description || "", whatsapp: c.whatsapp || null, email: c.email || null } : null,
    // The business's own buttons (WhatsApp, booking pages and the like) and, for an event guide, its facts and days.
    actions: (d.actions || []).filter((a) => /^https:/.test(a.href || "")).map((a) => ({ key: a.key, label: a.label, href: a.href })),
    // 0.75.0: the business's footer (its picture at BizPlug's route, a line, links), for a layout that draws it itself (ownFooter).
    footer: d.footer && (d.footer.text || d.footer.image || (d.footer.links || []).length) ? { text: d.footer.text || "", image: d.footer.image || null, links: (d.footer.links || []).filter((l) => l && l.label && /^https:\/\//.test(l.url)).slice(0, 4).map((l) => ({ label: l.label, url: l.url })) } : null,
    event: d.event ? { when: d.event.when || "", past: Boolean(d.event.past), hours: d.event.hours || "", venue: d.event.venue || "", days: (d.event.days || []).map((x) => ({ date: x.date, label: x.label })) } : null,
    // 0.111.0 (layoutAsk): the layout may draw an ask bar: an input with data-lay-filter and a button with data-lay-askbtn.
    ask: Boolean(d.layoutAsk),
    ui: Object.assign({}, state.lay || {}),
    mode: document.documentElement.dataset.theme === "light" ? "light" : "dark",
    h: esc,
    icon: (n) => icon(n),
  };
}
// What a layout returns is drawn without scripts, frames, forms or inline event handlers.
function cleanHtml(html) {
  const t = document.createElement("template");
  t.innerHTML = String(html || "");
  t.content.querySelectorAll("script,iframe,frame,object,embed,link,meta,style,base,form").forEach((n) => n.remove());
  t.content.querySelectorAll("*").forEach((n) => Array.from(n.attributes).forEach((a) => {
    if (/^on/i.test(a.name) || (/^(href|src|action|formaction|xlink:href|srcdoc)$/i.test(a.name) && !/^(https:|data:image\/|#|$)/i.test(a.value.trim()))) n.removeAttribute(a.name);
  }));
  return t.innerHTML;
}
function layoutMenu(id) {
  try { return '<div class="lay lay-' + id + '">' + cleanHtml(LAYOUTS[id].render(layoutCtx())) + "</div>"; }
  catch (e) { console.error("[layout] " + id, e); return ""; }
}
// A layout's search box filters the rows marked data-lay-text without drawing the card again, so it keeps its focus.
function wireLayoutFilter(root, input) {
  const rows = () => Array.from(root.querySelectorAll("[data-lay-text]"));
  const askRow = root.querySelector("[data-lay-ask-row]");
  const count = root.querySelector("[data-lay-count]");
  const visible = () => Array.from(root.querySelectorAll("[data-lay-text]:not([hidden]),[data-lay-ask-row]:not([hidden])"));
  let sel = 0;
  const mark = () => visible().forEach((r, i) => r.classList.toggle("lay-sel", i === sel));
  const apply = () => {
    const q = input.value.trim(), words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    rows().forEach((r) => { const hit = !words.length || words.every((w) => (r.dataset.layText || "").includes(w)); r.hidden = !hit; if (hit) shown++; });
    if (askRow) {
      askRow.hidden = !q; askRow.dataset.ask = q;
      root.querySelectorAll("[data-lay-query]").forEach((n) => (n.textContent = q));
      if (q && askRow.parentNode) { if (shown) askRow.parentNode.appendChild(askRow); else askRow.parentNode.prepend(askRow); }
    }
    if (count) count.textContent = q ? shown + " of " + rows().length + " match" : count.dataset.layCountIdle || count.textContent;
    sel = 0; mark();
    state.lay = Object.assign(state.lay || {}, { q: q });
  };
  input.value = (state.lay && state.lay.q) || "";
  input.addEventListener("input", apply);
  input.addEventListener("keydown", (e) => {
    const v = visible();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (v.length) { sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + v.length) % v.length; mark(); } }
    else if (e.key === "Enter") { e.preventDefault(); const r = v[sel]; if (r) r.click(); else if (input.value.trim()) ask(input.value.trim()); }
    else if (e.key === "Escape") { input.value = ""; apply(); }
  });
  root.querySelectorAll("[data-lay-askbtn]").forEach((b) => b.addEventListener("click", () => { const q = input.value.trim(); if (q) ask(q); else { const r = rows()[0]; if (r) r.click(); } }));
  apply();
}
// ---- 0.147.0: scrolling icons and a presentation on the menu (menu-extras.ts) ----
const menuExtras = () => {
  const a = iconWall(), b = p().deck && p().deck.count ? '<button class="btn go" data-deck="0">' + icon("slides") + esc(tr(p().deck.title)) + "</button>" : "";
  return a || b ? '<div class="mxs">' + a + b + "</div>" : "";
};
function iconWall() {
  const w = p().icons;
  if (!w) return "";
  const list = w.from === "menu"
    ? state.options.map((o, i) => (o.hidden ? null : { name: o.title, act: 'data-open="' + i + '"', face: '<div class="mwp">' + icon(o.icon || o.kind) + "</div>" })).filter(Boolean)
    : (w.items || []).map((x, i) => ({ name: x.name, act: w.list ? 'data-mwe="' + i + '"' : x.url ? 'data-href="' + esc(x.url) + '"' : "", face: '<div class="mwp' + (x.pic ? " img" : "") + '" data-init="' + esc(x.name.charAt(0).toUpperCase()) + '">' + (x.pic ? '<img alt="" loading="lazy" src="' + esc(w.src + i) + '" data-mwi>' : esc(x.name.charAt(0).toUpperCase())) + "</div>" }));
  if (!list.length) return "";
  const one = (x, dup) => (x.act ? "<button " + x.act + (dup ? ' tabindex="-1"' : "") : "<div") + ' class="mwi">' + x.face + "<span>" + esc(x.name) + "</span>" + (x.act ? "</button>" : "</div>");
  // The row is drawn twice, so it comes round without a gap; a short list is repeated first, so one row is wider than
  // the card. Only the first of each is for the keyboard and a screen reader.
  const times = Math.max(1, Math.ceil(10 / list.length));
  const again = list.map((x) => one(x, true)).join("");
  return '<div class="mwall"><div class="mwt" style="--d:' + Math.round(list.length * times * 3) + 's">' + list.map((x) => one(x, false)).join("") + '<div class="dup" aria-hidden="true" style="display:contents">' + again.repeat(times * 2 - 1) + "</div></div></div>";
}
function openDeck() {
  state.deck = { i: 0, from: state.view, mode: curMode() };
  state.view = "deck"; state.error = "";
  if (canMode() && curMode() !== "fullscreen") displayMode("fullscreen");
  render();
}
// 0.154.0 (\`sessionDeck\`): a session's own slides open in the same viewer. The deck is kept on the open deck itself
// (state.deck.d), so the viewer reads one deck whether it is the menu's or a session's, and Closing returns to the session.
function openSessionDeck(id) {
  const x = findSession(id);
  if (!x || !x.deck || !x.deck.count) return;
  state.deck = { i: 0, from: state.view, mode: curMode(), d: { title: x.title, count: x.deck.count, ratio: x.deck.ratio, src: x.deck.src } };
  state.view = "deck"; state.error = "";
  if (canMode() && curMode() !== "fullscreen") displayMode("fullscreen");
  render();
}
const deckOf = () => (state.deck && state.deck.d) || p().deck;
function closeDeck() {
  const g = state.deck;
  if (!g) return;
  state.deck = null; state.view = g.from;
  if (canMode() && curMode() === "fullscreen" && g.mode !== "fullscreen") { displayMode(g.mode); setTimeout(render, 250); }
  render();
}
const slideSrc = (i) => deckOf().src + i;
function deckView() {
  const d = deckOf(), i = state.deck.i;
  return '<div class="deck' + (curMode() === "fullscreen" ? " fs" : "") + '" tabindex="-1" style="--r:' + Math.max(0.75, Number(d.ratio) || 1.778) + '"><div class="dkp"><i></i></div>' +
    '<div class="dks"><img data-slide alt=""><div class="dkm" role="status" hidden>' + esc(tr("This slide could not be shown. Open the menu again.")) + "</div></div>" +
    '<div class="dkn"><button class="btn" data-dkx>' + esc(tr("Close")) + "</button><b>" + esc(tr(d.title)) + '</b><span aria-live="polite" data-dkc></span><button class="btn" data-dk="-1">' + esc(tr("Previous")) + '</button><button class="btn go" data-dk="1">' + esc(tr("Next")) + "</button></div></div>";
}
// A step changes the slide in place, so the card does not blink between slides; the next one is loaded ahead.
function showSlide(app) {
  const box = app.querySelector(".deck"), d = deckOf(), g = state.deck;
  if (!box || !d || !g) return;
  const img = box.querySelector("[data-slide]"), msg = box.querySelector(".dkm");
  msg.hidden = true; img.hidden = false;
  img.onerror = () => { img.hidden = true; msg.hidden = false; };
  img.src = slideSrc(g.i);
  img.alt = tr(d.title) + " " + (g.i + 1) + " / " + d.count;
  box.querySelector(".dkp i").style.width = ((g.i + 1) / d.count) * 100 + "%";
  box.querySelector("[data-dkc]").textContent = g.i + 1 + " / " + d.count;
  box.querySelector('[data-dk="-1"]').toggleAttribute("disabled", g.i === 0);
  box.querySelector('[data-dk="1"]').toggleAttribute("disabled", g.i >= d.count - 1);
  if (g.i + 1 < d.count) new Image().src = slideSrc(g.i + 1);
}
function stepDeck(by) {
  const g = state.deck, d = deckOf();
  if (!g || !d) return;
  const i = Math.max(0, Math.min(d.count - 1, g.i + by));
  if (i !== g.i) { g.i = i; showSlide(document.getElementById("app")); }
}
document.addEventListener("keydown", (e) => {
  if (state.view !== "deck" || !state.deck || e.altKey || e.ctrlKey || e.metaKey) return;
  const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
  if (by) { e.preventDefault(); stepDeck(by); }
  else if (e.key === "Escape") { e.preventDefault(); closeDeck(); }
});
function wireDeck(app) {
  const box = app.querySelector(".deck");
  showSlide(app);
  box.querySelector("[data-dkx]").addEventListener("click", closeDeck);
  box.querySelectorAll("[data-dk]").forEach((b) => b.addEventListener("click", () => stepDeck(Number(b.dataset.dk))));
  // A swipe, or a tap on the right or left part of the slide.
  const pane = box.querySelector(".dks");
  let x0 = null;
  pane.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
  pane.addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0, at = (e.clientX - pane.getBoundingClientRect().left) / pane.clientWidth;
    x0 = null;
    if (Math.abs(dx) > 40) stepDeck(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 8) stepDeck(at < 0.3 ? -1 : 1);
  });
  try { box.focus({ preventScroll: true }); } catch (e) {}
}
function menuView() {
  const opts = state.options.filter((o) => !o.hidden);
  const pick = picker();
  // 0.31.0: the business's own layout, when it picked one (a business's card only; the industry-wide card keeps the tiles).
  const lay = !pick && p().bound ? activeLayout() : "";
  const drawn = lay ? layoutMenu(lay) : "";
  if (drawn) return drawn + menuExtras() + actionBar((a) => a.where === "contact", p().businessName || p().title ? tr("Reach") + " " + (p().businessName || p().title) : "");
  // 0.93.0 (menuAsk): a search box above the tiles. Typing narrows the buttons; Ask hands the words to the
  // assistant, which answers in the chat and fills in the form that fits (customFormsFirst does the routing).
  const find = p().menuAsk && opts.length ? '<div class="find"><input type="search" data-mfind placeholder="' + esc(tr("Search")) + '" aria-label="' + esc(tr("Search")) + '"><button class="btn" data-mask>' + esc(tr("Ask")) + "</button></div>" : "";
  return pick + find + (pick ? "" : menuExtras()) + '<div class="grid">' + opts.map((o, i) =>
    '<button class="tile' + (i === 0 ? " hero" : "") + (i > 0 && opts.length % 2 === 0 && i === opts.length - 1 ? " wide" : "") + '" data-open="' + state.options.indexOf(o) + '" data-mtext="' + esc((o.title + " " + o.description).toLowerCase()) + '"><span class="ic">' + icon(o.icon || o.kind) + "</span><span>" +
    '<div class="tt">' + esc(o.title) + (i === 0 ? '<span class="badge">Start here</span>' : "") + '</div><div class="dd">' + esc(o.description) + "</div></span></button>").join("") + "</div>" +
    (p().bound || pick ? "" : '<div class="note">This plugin serves every business in its industry: the assistant will ask which business you mean.</div>') +
    actionBar((a) => a.where === "contact", p().businessName || p().title ? tr("Reach") + " " + (p().businessName || p().title) : "");
}
// 0.92.0 (customFormsFirst): on a request screen, the forms the business built here (plugin.customForms, marked
// "own" by the server), as alternatives to the built-in form. Each opens the form screen the menu option opens.
function ownFormChoices() {
  const own = (p().customForms || []).filter((f) => f.own);
  return own.length ? '<div class="qlabel">' + tr("Or use one of its own forms") + '</div><div class="qs">' + own.map((f) => chip(esc(f.title), "data-cform", f.key)).join("") + "</div>" : "";
}
function formView() {
  const o = state.options[state.open];
  if (!o) return menuView();
  const f = formFor(o);
  const here = inCard() && f.args;
  return '<div class="form">' + top(o.title) + '<div class="hint">' + esc(state.hint || o.description) + "</div>" + f.html + errLine() +
    '<div class="actions">' + primary(here ? "Show" : o.kind === "request" ? "Continue in chat" : "Ask", "send") + "</div>" +
    (o.kind === "request" ? ownFormChoices() : "") +
    (here ? quickFor(o) : "") +
    (o.example && !here ? '<div class="qlabel">Or try</div><div><button class="q" data-ask="' + esc(o.example) + '">' + esc(o.example) + "</button></div>" : "") +
    (o.kind === "request" ? '<div class="note">The assistant confirms the details with you before anything is sent. The business confirms every request itself.</div>' : "") + "</div>";
}
function askedView() {
  // 0.66.0 (askHint): the question itself is already in the chat, so the card stays short and points down to the answer.
  if (inFull()) return '<div class="sent"><b>' + esc(tr("Asked \u2713")) + "</b><p>" + esc(tr("The answer appears in the chat.")) + '</p></div><div class="actions" style="margin-top:12px"><button class="btn" data-view="menu">\u2190 Menu</button></div>';
  if (p().askHint) return '<div class="sent askhint"><b>Asked \u2713</b><p>The answer appears in the chat below this card.</p><p class="askdown"><span class="arrow" aria-hidden="true">\u2193</span> <span>Scroll down to read it.</span></p></div><div class="actions" style="margin-top:12px"><button class="btn" data-view="menu">\u2190 Menu</button></div>';
  return '<div class="sent"><b>Sent to the chat</b><p>' + esc(state.asked) + '</p></div><div class="actions" style="margin-top:12px"><button class="btn" data-view="menu">← Menu</button></div>';
}

// ---- Results (version 0.3.0) ----
const cartCount = () => Object.keys(state.cart).reduce((n, k) => n + state.cart[k], 0);
const thumb = (x) => x.image ? '<img class="thumb" src="' + esc(x.image) + '" alt="" loading="lazy">' : "";
const stepper = (id, n) => '<div class="qty"><button class="step" data-less="' + esc(id) + '"' + (n ? "" : " disabled") + '>−</button><span>' + n + '</span><button class="step" data-more="' + esc(id) + '">+</button></div>';
// 0.4.0: the list with a search box and the business's categories as filters; an item opens on its own screen.
function catalogNav() {
  const c = state.data.catalog || { items: [] };
  const lookup = opt("lookup"), request = opt("request");
  const cats = c.categories || [];
  const head = top(lookup ? lookup.title : "Prices") +
    '<div class="find"><input type="search" data-f="q" data-enter="find" value="' + esc(state.f.q || "") + '" placeholder="Search the list"><button class="btn" data-act="find">Search</button></div>' +
    (cats.length > 1 ? '<div class="qs" style="margin-bottom:12px">' + chip("All", "data-cat", "", !c.category && !c.query) + cats.map((x) => chip(esc(x.name) + " <small>" + x.count + "</small>", "data-cat", x.name, x.name === c.category)).join("") + "</div>" : '<div style="height:10px"></div>');
  const n = cartCount();
  const order = request ? '<div class="actions sticky">' + primary(n ? request.title + " (" + n + ")" : "Choose items to order", "order", n ? "" : " disabled") + "</div>" : "";
  if (!c.items.length) return head + '<div class="empty">Nothing matches' + (c.query ? ' "' + esc(c.query) + '"' : "") + ". Try another word or a category.</div>" + (n ? order : "") + links("lookup");
  let cat = "";
  const rows = c.items.map((x) => {
    const sub = !c.category && x.category && x.category !== cat ? '<div class="cat">' + esc(x.category) + "</div>" : "";
    cat = x.category || cat;
    return sub + '<div class="it' + (x.image ? " ph" : "") + '">' + thumb(x) + '<div><button class="rowb" data-item="' + esc(x.id) + '"><div class="nm"><b>' + esc(x.name) + '</b><span class="pr">' + esc(x.price) + "</span></div>" +
      (x.description ? '<div class="bl clamp">' + esc(x.description) + "</div>" : "") + "</button>" + stepper(x.id, state.cart[x.id] || 0) + "</div></div>";
  }).join("");
  return head + '<div class="list">' + rows + "</div>" + (c.more ? '<div class="note">' + c.more + " more: search or choose a category to narrow the list.</div>" : "") + errLine() + order + links("lookup");
}
function itemView() {
  const x = state.items[state.sel];
  if (!x) return catalogView();
  const request = opt("request");
  const all = cartCount();
  return top(x.name) + (x.image ? '<img class="photo" src="' + esc(x.image) + '" alt="' + esc(x.name) + '">' : "") + '<div class="sum"><div><b>' + esc(x.price) + "</b><span>" + esc(x.category || "") + "</span></div></div>" +
    (x.description ? '<p class="about" style="margin:0 0 4px">' + esc(x.description) + "</p>" : "") + stepper(x.id, state.cart[x.id] || 0) + errLine() +
    '<div class="actions" style="margin-top:14px">' + (request ? primary(all ? request.title + " (" + all + ")" : "Choose a quantity to order", "order", all ? "" : " disabled") : "") +
    (x.category ? '<button class="btn" data-cat="' + esc(x.category) + '">More in ' + esc(x.category) + "</button>" : "") + "</div>";
}
function catalogView() {
  if (nav()) return catalogNav();
  const c = state.data.catalog || { items: [] };
  const lookup = opt("lookup"), request = opt("request");
  if (!c.items.length) return '<div class="form">' + top(lookup ? lookup.title : "Prices") + '<div class="empty">Nothing matches' + (c.query ? ' "' + esc(c.query) + '"' : "") + '.</div><div class="actions"><button class="btn" data-act="again">Search again</button></div></div>';
  let cat = "";
  const rows = c.items.map((x) => {
    const head = x.category && x.category !== cat ? '<div class="cat">' + esc(x.category) + "</div>" : "";
    cat = x.category || cat;
    const n = state.cart[x.id] || 0;
    return head + '<div class="it' + (x.image ? " ph" : "") + '">' + thumb(x) + '<div><div class="nm"><b>' + esc(x.name) + '</b><span class="pr">' + esc(x.price) + "</span></div>" + (x.description ? '<div class="bl">' + esc(x.description) + "</div>" : "") +
      '<div class="qty"><button class="step" data-less="' + esc(x.id) + '"' + (n ? "" : " disabled") + '>−</button><span>' + n + '</span><button class="step" data-more="' + esc(x.id) + '">+</button></div></div></div>';
  }).join("");
  const n = cartCount();
  return top(lookup ? lookup.title : "Prices") + '<div class="list">' + rows + "</div>" + (c.more ? '<div class="note">' + c.more + " more: search to narrow the list.</div>" : "") + errLine() +
    '<div class="actions sticky">' + (request ? primary(n ? request.title + " (" + n + ")" : "Choose items to order", "order", n ? "" : " disabled") : "") + '<button class="btn" data-act="again">Search</button></div>';
}
// ---- 0.27.0: the hotel booking screen (stay-booking.ts), after msg2ai's Visit Pass card ----
const DOW = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (m) => { const x = String(m || "").split("-"); return x.length === 2 ? MONTHS[Number(x[1]) - 1] + " " + x[0] : m; };
const shortDay = (d) => { const x = String(d || "").split("-"); return x.length === 3 ? Number(x[2]) + " " + MONTHS[Number(x[1]) - 1].slice(0, 3) : d; };
// The stay being chosen on the card: dates are tapped here first and asked for once both are set.
function stayQ() {
  const a = (state.data.availability || {}).stay || {};
  const q = a.query || {};
  if (!state.sq || state.sq.v !== a) {
    // A check-in tapped before moving to another month stays chosen, so a stay can end in the next month.
    const keep = state.sqKeep && !q.start ? state.sqKeep : "";
    state.sqKeep = "";
    state.sq = { v: a, start: q.start || keep, end: q.start ? q.end || "" : "", adults: q.adults || 2, children: q.children || 0, rooms: q.rooms || 1, month: q.month || (a.calendar || {}).month || "" };
  }
  if (trip1()) { Object.assign(state.sq, guests()); state.sq.rooms = 1; }
  return state.sq;
}
function stayArgsOf(q, over) {
  const o = Object.assign({ adults: q.adults, children: q.children, rooms: q.rooms }, trip1() ? { dogs: q.dogs } : {}, over || {});
  if (q.start && q.end && !("month" in (over || {}))) { o.start = q.start; o.end = q.end; }
  else if (o.month === undefined) o.month = q.month;
  return clean(o);
}
// 0.29.0: the screen's mode, from the result: by the night (a hotel), by the day, or one date.
const staySpan = () => (((state.data.availability || {}).stay || {}).span) || "nights";
function stayAsk(over) {
  const lookup = opt("lookup"), q = stayQ(), a = stayArgsOf(q, over), sp = staySpan();
  if (sp === "single" && a.start) delete a.end;
  if (sp !== "nights") delete a.rooms;
  const party = sp === "days" ? q.adults + (q.adults === 1 ? " person" : " people") : q.adults + " adults" + (q.children ? ", " + q.children + " children" : "") + (q.rooms > 1 && sp === "nights" ? ", " + q.rooms + " rooms" : "");
  const ask = !a.start ? "Show me which " + (sp === "nights" ? "nights" : "days") + " are free in " + monthName(a.month) + "."
    : sp === "single" ? "What is available on " + a.start + " for " + party + "?"
    : sp === "days" ? "What is available from " + a.start + " to " + a.end + " for " + party + "?"
    : "What rooms are free from " + a.start + " to " + a.end + " for " + party + "?";
  run(lookup && lookup.tool, a, ask);
}
let stayTimer = null;
function stayAskSoon() { if (stayTimer) clearTimeout(stayTimer); stayTimer = setTimeout(() => { stayTimer = null; if (stayQ().start && stayQ().end) stayAsk(); else render(); }, 400); }
// What the screen calls things, by mode.
function stayWords(sp) {
  // "vehicle class" -> "Vehicle classes", "ticket" -> "Tickets"; a noun with a choice in it ("desk, room or office") -> "Options".
  const raw = p().noun || "option", noun = /,| or /.test(raw) ? "Option" : raw.replace(/^\w/, (c) => c.toUpperCase());
  const plural = (x) => (/(s|x|ch|sh)$/.test(x) ? x + "es" : x + "s");
  if (sp === "days") return { title: "Choose your dates", pick: ["Tap the first day.", "Now tap the last day."], unit: "day", units: "days", per: "avg per day", list: plural(noun), breakdown: "Day by day", none: "Nothing is free on every day you chose. Try other dates." };
  if (sp === "single") return { title: "Choose your date", pick: ["Tap the date.", ""], unit: "", units: "", per: "per person", list: plural(noun), breakdown: "", none: "Nothing is available on that date. Try another day." };
  // 0.61.0: a home booked by the night (vacation rentals) is a home, not a room.
  if (p().homeWords) return { title: "Book your stay", pick: ["Tap your check-in day.", "Now tap your check-out day."], unit: "night", units: "nights", per: "avg per night", list: plural(noun), breakdown: "Night by night", none: "Nothing is free on every night for your party. Try other dates." };
  return { title: "Book your stay", pick: ["Tap your check-in day.", "Now tap your check-out day."], unit: "night", units: "nights", per: "avg per night", list: "Rooms", breakdown: "Night by night", none: "No room is free on every night for your party. Try other dates." };
}
// ---- 0.150.0 (homeCalendars): one calendar of all the homes, then each free home with its own ----
// stay.homes holds one row per home: for every day of the month shown, its price ("" when free without one), null when
// it is not free. Missing when the booking page could not say: then only the calendar of them all shows.
const homeCal = (s) => Boolean(p().homeCalendars && p().homeWords && (s.span || "nights") === "nights");
// The days of the month for one home (or all): a day can end the stay when a home is free on every night before it.
function homeDays(s, id) {
  const q = stayQ(), days = (s.calendar || {}).days || [], list = (s.homes || []).filter((h) => !id || h.id === id);
  const open = (h, i) => (h ? h.free[i] !== null && h.free[i] !== undefined : days[i].state === "open");
  return days.map((d, i) => {
    const own = id ? list[0] : null, free = open(own, i) && d.state !== "past" && d.state !== "closed";
    const ends = Boolean(q.start && !q.end && d.date > q.start) && (list.length ? list : [null]).some((h) => days.every((x, j) => j >= i || x.date < q.start || open(h, j)));
    return { date: d.date, state: d.state === "past" || d.state === "closed" ? d.state : free ? "open" : "soldout", from: free ? (own ? own.free[i] : d.from) : "", ends };
  });
}
function homeGrid(s, id) {
  const q = stayQ(), cal = s.calendar || {}, days = homeDays(s, id), first = days.length ? new Date(days[0].date + "T00:00:00Z").getUTCDay() : 0;
  const nav = (m, sign, label) => '<button class="calnav" data-smonth="' + esc(m || "") + '" data-shome="' + esc(id) + '"' + (m ? "" : " disabled") + ' aria-label="' + label + '">' + sign + "</button>";
  return '<div class="calhd">' + nav(cal.prev, "‹", "Previous month") + "<b>" + esc(monthName(cal.month)) + "</b>" + nav(cal.next, "›", "Next month") + '</div><div class="cal hc">' +
    DOW.map((d) => '<span class="dw">' + d + "</span>").join("") + Array.from({ length: first }, () => '<span class="cd blank"></span>').join("") +
    days.map((d) => {
      const cls = ["cd", d.state, d.date === q.start ? "start" : "", d.date === q.end ? "end" : "", q.start && q.end && d.date > q.start && d.date < q.end ? "in" : ""].join(" ");
      return '<button class="' + cls + '" data-sday="' + esc(d.date) + '" data-shome="' + esc(id) + '"' + (d.ends ? ' data-ends="1"' : "") + (d.state === "open" || d.ends ? "" : " disabled") + "><b>" + Number(d.date.slice(8)) + "</b>" + (d.state === "open" && d.from ? "<small>" + esc(String(d.from).replace(/\.00$/, "")) + "</small>" : d.state === "soldout" ? "<small>Full</small>" : "") + "</button>";
    }).join("") + "</div>";
}
function stayScreen() {
  const s = state.data.availability.stay, q = stayQ(), pol = s.policies || {}, cal = s.calendar || { days: [] };
  const lookup = opt("lookup"), request = opt("request");
  const sp = s.span || "nights", w = stayWords(sp);
  const homes = Boolean(p().homeWords), hc = homeCal(s);
  const intro = '<div class="sum"><div><b>' + esc(w.title) + "</b><span>" + (pol.ratePlan ? esc(pol.ratePlan) + " · " : "") + esc(pol.tax || "") +
    (s.checkout && s.checkout.testMode ? '<span class="testtag">' + esc(s.checkout.label) + " TEST</span>" : "") + "</span></div></div>";
  // Calendar: the first tap is check-in, the next one after it check-out.
  const first = cal.days.length ? new Date(cal.days[0].date + "T00:00:00Z").getUTCDay() : 0;
  const cells = DOW.map((d) => '<span class="dw">' + d + "</span>").join("") + Array.from({ length: first }, () => '<span class="cd blank"></span>').join("") +
    cal.days.map((d) => {
      const out = sp !== "single" && q.start && !q.end && (sp === "days" ? d.date >= q.start : d.date > q.start) && d.state !== "past";
      const can = d.state === "open" || out;
      const cls = ["cd", d.state, d.date === q.start ? "start" : "", d.date === q.end ? "end" : "", q.start && q.end && d.date > q.start && d.date < q.end ? "in" : ""].join(" ");
      return '<button class="' + cls + '" data-sday="' + esc(d.date) + '"' + (can ? "" : " disabled") + "><b>" + Number(d.date.slice(8)) + "</b>" + (d.state === "open" && d.from ? "<small>" + esc(String(d.from).replace(/\.00$/, "")) + "</small>" : d.state === "soldout" ? "<small>Full</small>" : "") + "</button>";
    }).join("");
  const n = s.query && s.query.nights;
  const pickNote = !q.start ? w.pick[0] : sp === "single" ? shortDay(q.start) : !q.end ? (sp === "nights" ? "Check-in " : "From ") + shortDay(q.start) + ". " + w.pick[1] : shortDay(q.start) + " to " + shortDay(q.end) + (n ? " · " + n + " " + (n === 1 ? w.unit : w.units) : "");
  const plainCalendar = () => "<h4>Dates</h4>" + '<div class="calhd"><button class="calnav" data-smonth="' + esc(cal.prev || "") + '"' + (cal.prev ? "" : " disabled") + ' aria-label="Previous month">‹</button><b>' + esc(monthName(cal.month)) +
    '</b><button class="calnav" data-smonth="' + esc(cal.next || "") + '"' + (cal.next ? "" : " disabled") + ' aria-label="Next month">›</button></div><div class="cal">' + cells + '</div><div class="note">' + esc(pickNote) + "</div>" + (trip1() && q.start ? '<div class="actions"><button class="link" data-act="cleardates">Clear dates</button></div>' : "");
  const stepper = (key, label, n, min, max) => '<div class="guest"><span>' + label + '</span><div class="qty"><button class="step" data-g="' + key + '" data-by="-1"' + (n <= min ? " disabled" : "") + ' aria-label="Fewer ' + label.toLowerCase() + '">−</button><span>' + n + '</span><button class="step" data-g="' + key + '" data-by="1"' + (n >= max ? " disabled" : "") + ' aria-label="More ' + label.toLowerCase() + '">+</button></div></div>';
  const party = trip1() ? "<h4>Guests</h4>" + guestPicker() : sp === "days" ? "<h4>People</h4>" + stepper("adults", "People", q.adults, 1, pol.maxAdults || 12)
    : (sp === "single" ? "<h4>Who&rsquo;s coming</h4>" : "<h4>Guests</h4>") + stepper("adults", "Adults", q.adults, 1, pol.maxAdults || 12) + stepper("children", "Children", q.children, 0, pol.maxChildren || 9) + (homes || sp !== "nights" ? "" : stepper("rooms", "Rooms", q.rooms, 1, pol.maxRooms || 3));
  // Rooms: only once both dates are chosen.
  let rooms = "";
  const asked = q.start && q.end && s.query && s.query.start === q.start && s.query.end === q.end;
  // 0.141.0 (homeFocus): the home chosen with Check availability & book shows alone, above the calendar, with its
  // night-by-night price open and a way back to every home. One that is not free for these dates leaves the full list.
  // 0.150.0 (homeCalendars): before the dates are chosen, the calendar of every home, or of the one home picked in the
  // listings. Once homes are free for the dates, each shows its own calendar and the first one makes way for them.
  const own = hc && state.homePick ? (s.homes || []).filter((h) => h.id === state.homePick)[0] : null;
  const listed = hc && asked && !s.problem && !s.dogsTaken && s.rooms.length > 0;
  const calendar = !hc ? plainCalendar()
    : listed ? '<div class="sum"><div><b>' + esc(shortDay(q.start) + " – " + shortDay(q.end)) + "</b><span>" + n + " " + esc(tr(n === 1 ? "night" : "nights")) + '</span></div><button class="btn" style="margin-left:auto" data-act="newdates">Change dates</button></div>'
    : "<h4>Dates</h4>" + homeGrid(s, own && !asked ? own.id : "") + '<div class="note"><span>' + esc(pickNote) + "</span>" + (!own || asked ? "<br><span>A day is open when at least one home is free.</span>" : "") + "</div>" +
      (q.start || own ? '<div class="actions">' + (q.start ? '<button class="link" data-act="newdates">Clear dates</button>' : "") + (own && !asked ? '<button class="link" data-act="everyhome">See all homes</button>' : "") + "</div>" : "");
  const focus = p().homeFocus && asked && !s.problem && state.homePick ? s.rooms.filter((r) => r.id === state.homePick)[0] : null;
  const shown = focus ? [focus] : (trip1() ? sortHomes(s.rooms) : s.rooms.slice()).sort((a, b) => (b.id === state.homePick) - (a.id === state.homePick));
  if (asked) {
    if (s.dogsTaken) rooms = dogsBox(s.dogsTaken);
    else if (s.problem) rooms = '<div class="empty">' + esc(s.problem) + "</div>";
    else if (!s.rooms.length) rooms = '<div class="empty">' + esc(w.none) + "</div>";
    else rooms = '<div class="list">' + shown.map((r) => {
      const label = s.book === "pay" || s.payHere ? "Book & pay " + r.total : s.book === "whatsapp" ? "Book on WhatsApp" : s.book === "site" ? "Book online" : (request ? request.title : "Request the booking");
      // 0.105.0: the business's own booking site, opened for this home and these dates; nothing is sent from the card.
      const btn = s.book === "site" ? (r.bookUrl ? '<button class="btn go" data-href="' + esc(addonHref(r)) + '">' + esc(label) + "</button>" : "")
        : s.book === "request" ? '<button class="btn go" data-pick-stay="' + esc(r.id) + '" data-name="' + esc(r.name) + '" data-total="' + esc(r.total) + '">' + esc(label) + "</button>"
        : '<button class="' + (s.book === "whatsapp" ? "btn wa" : "btn go") + '" data-book-room="' + esc(r.id) + '" data-name="' + esc(r.name) + '"' + (state.busy ? " disabled" : "") + ">" + (s.book === "whatsapp" ? icon("whatsapp") : "") + esc(label) + "</button>";
      const chips = [r.view ? r.view + " view" : "", r.bed, r.max ? "Up to " + r.max + " people" : ""].filter(Boolean).map((c) => '<span class="chip">' + esc(c) + "</span>").join("") +
        (r.left != null && r.left <= 3 && !hc ? '<span class="chip left">Only ' + r.left + " left</span>" : "") + (r.amenities || []).map((c) => '<span class="chip">' + esc(c) + "</span>").join("");
      const nights = w.breakdown && r.nightly && r.nightly.length > 1 ? "<details" + (focus ? " open" : "") + "><summary>" + esc(w.breakdown) + "</summary>" + r.nightly.map((n) => "<div><span>" + esc(shortDay(n.date)) + "</span><span>" + esc(n.rate) + "</span></div>").join("") + "</details>" : "";
      // 0.150.0 (homeCalendars): the home's own month, at its own prices, open on the first home; a booking that could
      // not be made says so on the home it was for.
      const month = hc && (s.homes || []).some((h) => h.id === r.id) ? '<details class="hcal"' + (focus || r === shown[0] ? " open" : "") + "><summary>Calendar and prices</summary>" + homeGrid(s, r.id) + "</details>" : "";
      const failed = hc && state.error && state.bookTry === r.id ? errLine() : "";
      // 0.106.0 (stayPictures): the home's or room's own picture on top; one that fails to load is taken away.
      const pic = r.image && /^https:\/\//.test(r.image) ? r.image : "";
      return '<div class="it room' + (pic ? " pic" : "") + '">' + (pic ? '<img class="rpic" src="' + esc(pic) + '" alt="" loading="lazy" data-room-img><div class="rbody">' : "") + (trip1() && !focus && s.rooms.length > 1 && r.id === s.rooms[0].id ? '<span class="bfit">Best fit</span>' : "") + '<div class="nm"><b>' + esc(r.name) + '</b><span class="pr">' + esc(r.total) + '</span></div><div class="per">' + esc(r.avgNightly) + " " + (r.per ? "per " + r.per + ", once for your stay" : (sp === "single" && s.unit !== "person" ? "per booking" : w.per) + (q.rooms > 1 && sp === "nights" ? " · " + q.rooms + " rooms" : "")) + "</div>" +
        (trip1() && (r.area || r.reason) ? '<div class="bl"><b>' + esc([r.area, r.reason].filter(Boolean).join(" · ")) + "</b></div>" : "") + (r.blurb ? '<div class="bl">' + esc(r.blurb) + "</div>" : "") + (chips ? '<div class="chips">' + chips + "</div>" : "") + nights + month + (s.book === "site" ? addonBox(r) : "") + failed + '<div class="acts">' + btn + "</div>" + (pic ? "</div>" : "") + "</div>";
    }).join("") + "</div>" + (focus ? '<div class="actions" style="margin-top:10px"><button class="link" data-act="allhomes">See all homes</button></div>' : "");
    const out = focus ? "" : [s.soldOut && s.soldOut.length ? "Full on these dates: " + s.soldOut.join(", ") + "." : "", s.tooSmall && s.tooSmall.length ? "Too small for your party: " + s.tooSmall.join(", ") + "." : "", s.tooShort && s.tooShort.length ? "Needs a longer stay: " + s.tooShort.join(", ") + "." : "", s.noDogs && s.noDogs.length ? fill("Not listed as taking dogs: {names}.", { names: s.noDogs.join(", ") }) : ""].filter(Boolean).join(" ");
    rooms = "<h4>" + esc(s.rooms.some((r) => r.per) ? "Stays and activities" : w.list) + "</h4>" + (trip1() && !focus && !s.problem && s.rooms.length > 1 ? sortChips() : "") + rooms + (out ? '<div class="note">' + esc(out) + "</div>" : "");
  }
  const how = s.book === "pay" ? "Book & pay opens " + (s.checkout ? s.checkout.label : "the hotel") + "'s secure page; the " + (homes && hc ? "dates are" : "room is") + " held for 30 minutes while you pay. Card details are never entered here."
    : s.payHere ? "Book & pay asks for your name and email, then opens a secure Stripe page. The dates are held for 30 minutes while you pay."
    : s.book === "site" ? "Book online opens " + (p().businessName || "the business") + "'s own booking site with your dates" + ((s.rooms || []).some((r) => r.bookAddons) ? " and the add-ons you chose" : "") + ". You book and pay there; the price on that site is the price, and nothing is booked or paid here."
    : s.book === "whatsapp" ? (sp === "nights" && !s.chat && !s.rooms.some((r) => r.per) ? "Book on WhatsApp opens the hotel's concierge with your visit code; nothing is booked until you pay there." : "Book on WhatsApp opens a chat with " + (p().businessName || "the business") + "; nothing is booked or paid until it is confirmed there.")
    : (sp === "nights" && !homes ? "The hotel" : (p().businessName || "The business")) + " confirms your request by email; nothing is held or charged here." + (sp !== "nights" ? " Prices can differ by day." : "");
  const policies = '<div class="pol">' + (pol.checkIn ? "Check-in from " + esc(pol.checkIn) + " · check-out by " + esc(pol.checkOut) + ". " : "") + (pol.cancellation ? esc(pol.cancellation) + " " : "") + esc(how) + "</div>";
  const concierge = s.concierge ? '<div class="actions" style="margin-top:12px"><button class="btn wa" data-href="' + esc(s.concierge) + '">' + icon("whatsapp") + "Questions? Chat with the concierge</button></div>" : "";
  // 0.121.0: the home chosen in All property listings, named above the calendar.
  const picked = (p().homeList || []).filter((h) => h.id === state.homePick)[0];
  const missed = hc && listed && picked && !focus && !s.rooms.some((r) => r.id === picked.id);
  const chosen = missed ? '<div class="note">' + esc(fill("{home} is not free on every night you chose.", { home: picked.name })) + "</div>"
    : picked && !focus && !(hc && asked) ? '<div class="note">Choose your dates for <b>' + esc(picked.name) + "</b>.</div>" : "";
  if (hc) {
    const top1 = state.error && shown.some((r) => r.id === state.bookTry) && listed ? "" : errLine();
    return top(lookup ? lookup.title : w.title) + '<div class="stay">' + intro + (missed ? "" : chosen) + calendar + (missed ? chosen : "") + (state.busy ? '<div class="note">Checking availability and prices…</div>' : "") + top1 +
      (trip1() && state.error && q.start && q.end ? '<div class="actions"><button class="btn" data-act="stayretry">Try again</button></div>' : "") + rooms + party + policies + concierge + "</div>";
  }
  return top(lookup ? lookup.title : w.title) + '<div class="stay">' + intro + chosen + (focus ? rooms : "") + calendar + party + (state.busy ? '<div class="note">Checking ' + (sp === "nights" && !homes ? "rooms" : "availability") + " and prices…</div>" : "") + errLine() + (trip1() && state.error && q.start && q.end ? '<div class="actions"><button class="btn" data-act="stayretry">Try again</button></div>' : "") + (focus ? "" : rooms) + policies + concierge + "</div>";
}
function availabilityView() {
  const a = state.data.availability || { options: [] };
  if (a.stay && a.stay.calendar) return stayScreen();
  const lookup = opt("lookup"), request = opt("request");
  const head = top(lookup ? lookup.title : "Availability") + '<div class="sum"><div><b>' + esc(a.when) + "</b><span>" + esc(a.tax) + "</span></div></div>";
  // 0.4.0: other dates with one tap, and each option opens on its own screen.
  const other = nav() ? '<div class="qlabel" style="margin-top:12px">Other dates</div><div class="qs">' + whenChips() + "</div>" : "";
  if (!a.options.length) return head + '<div class="empty">Nothing is available for these dates.</div>' + other + '<div class="actions"' + (nav() ? ' style="margin-top:12px"' : "") + '><button class="btn" data-act="again">Change dates</button></div>' + links("lookup");
  const line = (x) => '<div class="nm"><b>' + esc(x.name) + '</b><span class="pr">' + esc(x.total) + "</span></div>" +
    '<div class="bl' + (nav() ? " clamp" : "") + '">' + esc(x.rate) + " per " + esc(a.unit) + (x.capacity ? " · up to " + x.capacity + " people" : "") + (x.description ? " · " + esc(x.description) : "") + "</div>";
  return head + '<div class="list">' + a.options.map((x) =>
    '<div class="it">' + (nav() ? '<button class="rowb" data-option="' + esc(x.id) + '">' + line(x) + "</button>" : line(x)) +
    (request ? '<div class="acts"><button class="btn go" data-pick-stay="' + esc(x.id) + '" data-name="' + esc(x.name) + '" data-total="' + esc(x.total) + '">' + esc(request.title) + "</button></div>" : "") + "</div>").join("") + "</div>" + errLine() + other +
    '<div class="actions"' + (nav() ? ' style="margin-top:12px"' : "") + '><button class="btn" data-act="again">Change dates</button></div>' + links("lookup");
}
function optionView() {
  const a = state.data.availability || { options: [] };
  const x = a.options.filter((o) => o.id === state.sel)[0];
  if (!x) return availabilityView();
  const request = opt("request");
  const row = (label, value) => (value ? "<tr><td>" + label + "</td><td>" + esc(value) + "</td></tr>" : "");
  return top(x.name) + '<div class="sum"><div><b>' + esc(x.total) + "</b><span>" + esc(a.when) + "</span></div></div>" +
    (x.description ? '<p class="about" style="margin:0 0 4px">' + esc(x.description) + "</p>" : "") +
    '<table class="tbl">' + row("Rate", x.rate + " per " + a.unit) + row("Fits", x.capacity ? "Up to " + x.capacity + " people" : "") + row("Taxes", a.tax) + "</table>" + errLine() +
    '<div class="actions" style="margin-top:14px">' + (request ? '<button class="primary" data-pick-stay="' + esc(x.id) + '" data-name="' + esc(x.name) + '" data-total="' + esc(x.total) + '">' + esc(request.title) + "</button>" : "") +
    '<button class="btn" data-act="again">Change dates</button></div>';
}
// 0.130.0 (servicePages): a text with its https addresses as links the customer can open. Everything stays text:
// the address is escaped, shown without its scheme and opened through data-href like every other link of the card.
const linked = (t) => esc(t).replace(/https:\/\/[^\s<]*[^\s<.,;:)]/g, (u) => { const l = u.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""); return '<button class="tlink" data-href="' + u + '">' + (l.length > 44 ? l.slice(0, 43) + "\u2026" : l) + "</button>"; });
// ---- 0.134.0 (tourPopup): a video or virtual tour in a popup over the card ----
// The card frames a tour only from the origins its resource was allowed (plugin.tourFrames, the origins of the
// business's own tour addresses); every other tour stays a link. The frame is built only after the customer tapped
// the button, is sandboxed (scripts and its own storage, new tabs; no forms, no navigating the card or the chat) and
// sends no referrer. Open in browser is always next to it, and where the host refuses the frame the popup says so.
const tourUrl = (u) => { try { const a = new URL(String(u || "")); return a.protocol === "https:" ? a : null; } catch (e) { return null; } };
const tourFrame = (u) => { const a = tourUrl(u); return Boolean(a && ((p() && p().tourFrames) || []).indexOf(a.origin) >= 0); };
let tourEl = null;
const tourFull = () => Boolean(window.openai && window.openai.displayMode === "fullscreen");
function placeTour() {
  if (!tourEl) return;
  const full = tourFull(), box = tourEl.querySelector(".tbox");
  tourEl.classList.toggle("full", full);
  if (full) { box.style.top = ""; box.style.height = ""; return; }
  const doc = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, 200);
  const h = Math.min(580, doc - 16);
  box.style.height = h + "px";
  box.style.top = Math.max(8, Math.min(tourEl.anchor - h / 2, doc - h - 8)) + "px";
}
function tourBlocked() {
  if (!tourEl || tourEl.blocked) return;
  tourEl.blocked = true;
  tourEl.querySelector(".tframe").innerHTML = '<div class="empty">' + esc(tr("This tour cannot show inside the card here. Open it in your browser.")) + "</div>";
  const n = tourEl.querySelector(".note"); if (n) n.remove();
}
function closeTour() {
  if (!tourEl) return;
  const back = tourEl.mode;
  tourEl.remove(); tourEl = null;
  if (back && back !== "fullscreen" && tourFull()) displayMode(back);
}
function openTour(u, name, b) {
  const a = tourUrl(u);
  if (!a || !tourFrame(u)) { openLink(u); return; }
  closeTour();
  const el = document.createElement("div");
  el.className = "tourpop"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", name || tr("Video or virtual tour"));
  el.innerHTML = '<div class="tbox"><div class="tbar"><div class="tt"><b>' + esc(name || tr("Video or virtual tour")) + "</b><span>" + esc(a.host) + '</span></div><button class="btn" data-tour-out>' + esc(tr("Open in browser")) + '</button><button class="tx" data-tour-x aria-label="' + esc(tr("Close")) + '">×</button></div><div class="tframe"></div>' +
    '<div class="note">' + esc(tr("The tour is another site’s own page and loads from there. If it does not show here, open it in your browser.")) + "</div></div>";
  el.anchor = (b ? b.getBoundingClientRect().top : 0) + pageTop();
  // In ChatGPT the popup asks for the full screen and gives it back when closed; the host decides.
  el.mode = window.openai && window.openai.requestDisplayMode ? curMode() : "";
  el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-tour-x]")) closeTour(); else if (e.target.closest("[data-tour-out]")) openLink(a.href); });
  const f = document.createElement("iframe");
  f.title = name || "Virtual tour";
  f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
  f.setAttribute("referrerpolicy", "no-referrer");
  f.allow = "fullscreen; accelerometer; gyroscope; autoplay";
  f.allowFullscreen = true;
  f.src = a.href;
  el.querySelector(".tframe").appendChild(f);
  document.body.appendChild(el);
  tourEl = el;
  placeTour();
  if (el.mode && el.mode !== "fullscreen") displayMode("fullscreen");
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeTour(); });
// 0.130.0 (servicePages): the list is short picture cards, and a chosen item has its own page: its photos to swipe
// through, its facts, its description, a tour and its own page as links, the open times, and questions about it.
function servicePagesView(s, lookup, on) {
  const title = lookup ? lookup.title : "Open times";
  const x = on ? s.services.find((i) => i.id === on) : null;
  if (!x) return top(title) + '<div class="sgrid" style="margin-top:12px">' + s.services.map((i) => {
    const line = (i.facts || []).slice(0, 3).map((f) => f.value).join(" \u00b7 ") || [i.duration ? i.duration + " min" : "", i.price || ""].filter(Boolean).join(" \u00b7 ");
    return '<button class="scard" data-service="' + esc(i.id) + '">' + (i.image ? '<img src="' + esc(i.image) + '" alt="" loading="lazy">' : "") + '<span class="sbody"><b>' + esc(i.name) + "</b>" + (line ? "<em>" + esc(line) + "</em>" : "") + (i.description ? '<small class="sclamp">' + esc(i.description) + "</small>" : "") + '<span class="smore">Details and open times</span></span></button>';
  }).join("") + "</div>" + errLine() + links("lookup");
  logSeen(x.name);
  const photos = x.photos && x.photos.length ? x.photos : x.image ? [x.image] : [];
  const gallery = photos.length ? '<div class="sgalw"><div class="sgal">' + photos.map((u, n) => '<img src="' + esc(u) + '" alt=""' + (n ? ' loading="lazy"' : "") + ">").join("") + "</div>" +
    (photos.length > 1 ? '<button class="sgalb pv" data-gal="-1" aria-label="Previous">\u2039</button><button class="sgalb nx" data-gal="1" aria-label="Next">\u203a</button><span class="sgaln">1 / ' + photos.length + "</span>" : "") + "</div>" : "";
  const price = [x.duration ? x.duration + " min" : "", x.price || ""].filter(Boolean).join(" \u00b7 ");
  const facts = (x.facts || []).length ? '<table class="tbl">' + x.facts.map((f) => "<tr><td>" + esc(f.label) + "</td><td>" + esc(f.value) + "</td></tr>").join("") + "</table>" : "";
  // 0.134.0 (tourPopup): a tour on a site this card may frame opens in a popup over the card; any other is a link.
  const more = (x.tour ? '<button class="btn" ' + (tourFrame(x.tour) ? 'data-tour="' + esc(x.tour) + '" data-name="' + esc(x.name) + '"' : 'data-href="' + esc(x.tour) + '"') + ">Video or virtual tour</button>" : "") + (x.link ? '<button class="btn" data-href="' + esc(x.link) + '">Full details</button>' : "");
  const contact = state.options.findIndex((o) => o.kind === "contact" && !o.hidden);
  const asks = p().askMore ? s.ask || [] : [];
  // 0.133.0 (askPanel): the questions for the assistant are a panel of their own right under the description, above
  // the open times: a heading that names the assistant, a large button per question and a box for the customer's own.
  const panel = p().askPanel && asks.length;
  const askBox = !panel ? "" : '<div class="askbox"><div class="askh">' + icon("spark") + "<b>" + (AI() === "ChatGPT" ? "Ask ChatGPT about it" : AI() === "Claude" ? "Ask Claude about it" : "Ask the assistant about it") + '</b></div><p>Tap a question, or type your own. The answer appears in the chat.</p><div class="askgrid">' +
    asks.map((a) => '<button class="q" data-own="1" data-asklabel="' + esc(a.label) + '" data-ask="' + esc("About " + x.name + ": " + a.question) + '">' + esc(a.label) + "</button>").join("") + "</div>" +
    '<div class="find"><input type="text" data-f="aq" data-enter="askit" maxlength="200" value="' + esc(state.f.aq || "") + '" placeholder="Your own question"><button class="btn" data-act="askit" data-about="' + esc(x.name) + '">Ask</button></div>' +
    '<div class="note">The assistant answers these in the chat from public sources, not from the business.</div>' + (p().askedNotes ? '<div class="note">Questions you ask here are sent to the business with your request, if you send one.</div>' : "") + "</div>";
  const questions = panel ? (contact < 0 ? "" : '<div class="qlabel" style="margin-top:14px">Questions about it?</div><div class="actions"><button class="btn" data-open="' + contact + '">' + esc(state.options[contact].title) + "</button></div>") : contact < 0 && !asks.length ? "" : '<div class="qlabel" style="margin-top:14px">Questions about it?</div>' +
    (contact >= 0 ? '<div class="actions"><button class="btn" data-open="' + contact + '">' + esc(state.options[contact].title) + "</button></div>" : "") +
    (asks.length ? '<div class="qlabel" style="margin-top:12px">Ask the assistant</div><div class="qs">' + asks.map((a) => '<button class="q" data-own="1" data-asklabel="' + esc(a.label) + '" data-ask="' + esc("About " + x.name + ": " + a.question) + '">' + esc(a.label) + "</button>").join("") + '</div><div class="note">The assistant answers these in the chat from public sources, not from the business.</div>' + (p().askedNotes ? '<div class="note">Questions you ask here are sent to the business with your request, if you send one.</div>' : "") : "");
  return top(title) + '<div class="spage"><button class="link" data-act="allsvc">\u2190 Show all</button>' + gallery +
    "<h4>" + esc(x.name) + "</h4>" + (price ? '<div class="sprice">' + esc(price) + "</div>" : "") + facts +
    (x.description ? '<p class="about">' + linked(x.description) + "</p>" : "") + (more ? '<div class="actions" style="margin-top:10px">' + more + "</div>" : "") + askBox +
    '<div class="qlabel" style="margin-top:14px">Open times on ' + esc(s.date) + "</div>" +
    (s.times.length ? '<div class="qs">' + s.times.map((t) => '<button class="q" data-time="' + esc(t) + '">' + esc(t) + "</button>").join("") + "</div>" : '<div class="empty">No open times that day.</div>') + errLine() +
    (nav() ? '<div class="qlabel" style="margin-top:12px">Day</div><div class="qs">' + dayChoices(6).map((c) => chip(esc(c.label), "data-svday", c.start, s.date === c.start)).join("") + "</div>" : "") +
    questions + "</div>" + links("lookup");
}
function slotsView() {
  const s = state.data.slots || { times: [], services: [] };
  const lookup = opt("lookup");
  const on = s.service ? s.service.id : "";
  if (s.pages && s.cards) return servicePagesView(s, lookup, on);
  return top(lookup ? lookup.title : "Open times") +
    '<div class="qlabel">What for?</div>' +
    // 0.89.0: with photos, what can be booked is a list of rows with its picture, length, price and description.
    // 0.129.0 (s.stack): each is a picture card, the photo on top and its name, length, price and description under it.
    (s.cards && s.stack
      ? '<div class="sgrid">' + s.services.map((x) => '<button class="scard' + (x.id === on ? " on" : "") + '" data-service="' + esc(x.id) + '">' + (x.image ? '<img src="' + esc(x.image) + '" alt="" loading="lazy">' : "") + '<span class="sbody"><b>' + esc(x.name) + "</b>" + (x.duration || x.price ? "<em>" + (x.duration ? x.duration + " min" : "") + (x.duration && x.price ? " · " : "") + esc(x.price || "") + "</em>" : "") + (x.description ? "<small>" + esc(x.description) + "</small>" : "") + "</span></button>").join("") + "</div>"
      : s.cards
      ? '<div class="list">' + s.services.map((x) => '<button class="it drow srow' + (x.id === on ? " on" : "") + '" data-service="' + esc(x.id) + '">' + (x.image ? '<img src="' + esc(x.image) + '" alt="" loading="lazy">' : "") + '<div class="dtx"><div class="nm"><b>' + esc(x.name) + "</b>" + (x.price ? '<span class="pr">' + esc(x.price) + "</span>" : "") + "</div>" + (x.duration || x.description ? '<div class="bl">' + (x.duration ? x.duration + " min" + (x.description ? " · " : "") : "") + esc(x.description || "") + "</div>" : "") + "</div></button>").join("") + "</div>"
      : '<div class="qs">' + s.services.map((x) => '<button class="q' + (x.id === on ? " on" : "") + '" data-service="' + esc(x.id) + '">' + esc(x.name) + (x.duration ? " · " + x.duration + " min" : "") + (x.price ? " · " + esc(x.price) : "") + "</button>").join("") + "</div>") +
    '<div class="qlabel" style="margin-top:12px">Open times on ' + esc(s.date) + "</div>" +
    (s.times.length ? '<div class="qs">' + s.times.map((t) => '<button class="q" data-time="' + esc(t) + '">' + esc(t) + "</button>").join("") + "</div>" : '<div class="empty">No open times that day.</div>') + errLine() +
    (nav() ? '<div class="qlabel" style="margin-top:12px">Day</div><div class="qs">' + dayChips(s.date) + "</div>" : "") +
    (nav() ? '<div class="form" style="margin-top:12px">' : "") +
    '<div class="row"' + (nav() ? "" : ' style="margin-top:12px"') + ">" + field("date", "Another day", { type: "date" }) + '<div class="actions" style="align-items:end">' + primary("Show times", "slots") + "</div></div>" + (nav() ? "</div>" : "") + links("lookup");
}
const estimateView = () => estimateBody() + links("lookup");
function estimateBody() {
  const e = state.data.estimate || {};
  const lookup = opt("lookup"), request = opt("request");
  const title = lookup ? lookup.title : "Estimate";
  if (e.rules) return top(title) + '<div class="list">' + e.rules.map((x) =>
    '<div class="it"><div class="nm"><b>' + esc(x.name) + '</b><span class="pr">from ' + esc(x.from) + "</span></div>" + (x.perUnit || x.note ? '<div class="bl">' + esc([x.perUnit, x.note].filter(Boolean).join(" · ")) + "</div>" : "") +
    '<div class="acts"><button class="btn go" data-rule="' + esc(x.id) + '" data-unit="' + esc(x.unit) + '">Estimate</button></div></div>').join("") + "</div>" + errLine();
  const r = e.rule || {};
  if (e.needSize) return '<div class="form">' + top(r.name || title) + '<div class="hint">' + esc(r.perUnit) + "</div>" + field("size", "How many " + (r.unit || "units") + "?", { type: "number", min: 1 }) + errLine() + '<div class="actions">' + primary("Work out the estimate", "estimate") + "</div></div>";
  return top(title) + '<div class="sum"><div><b>' + esc(e.amount) + "</b><span>" + esc(r.name) + (e.size ? ", " + e.size + " " + esc(r.unit || "units") : "") + '</span></div></div><div class="note">An estimate from published prices. The business confirms the final price.' + (r.note ? " " + esc(r.note) : "") + "</div>" + errLine() +
    '<div class="actions" style="margin-top:12px">' + (request ? '<button class="primary" data-pick-quote="' + esc(r.id) + '" data-name="' + esc(r.name) + '">' + esc(request.title) + "</button>" : "") + '<button class="btn" data-act="rules">Other services</button></div>';
}
function statusView() {
  const s = state.data.status || {};
  const body = s.missing ? '<div class="sum"><div><b>' + esc(s.ref || "No reference") + "</b><span>" + (trip1() && s.ref && s.ref === state.sentRef ? "Your request was sent. No status is published for it yet. The business replies to requests by email." : "No status is published for this reference. The business replies to requests by email.") + "</span></div></div>"
    : '<div class="sum"><div><b>' + esc(s.status) + "</b><span>" + esc(s.ref) + (s.updated ? " · updated " + esc(s.updated) : "") + "</span></div></div>" + (s.note ? '<div class="note">' + esc(s.note) + "</div>" : "");
  // 0.13.0: a payment's state, from the provider via the status tool.
  const pay = s.pay ? '<div style="margin:4px 0 6px">' + (s.pay.paid ? '<span class="paid">\u2713 Paid ' + esc(s.pay.total) + "</span>" : s.pay.waiting ? '<span class="wait">Waiting for payment</span>' : '<span class="wait">Not paid</span>') + "</div>" : "";
  if (s.pay && s.pay.waiting) state.payRef = s.ref;
  const again = s.pay && s.pay.waiting ? '<button class="btn" data-act="paid">Check again</button>' : "";
  return top("Status") + pay + body + '<div class="actions" style="margin-top:12px">' + again + '<button class="btn" data-act="status">Check another</button></div>' + links("status");
}
function linkButtons(list) {
  return (list || []).filter((l) => l && /^https:\/\//.test(l.href)).slice(0, 12).map((l) => '<button class="btn" data-href="' + esc(l.href) + '">' + esc(l.label) + "</button>").join("");
}
function contactView() {
  const c = state.data.contact || {};
  const row = (label, value, href) => (value ? "<tr><td>" + label + "</td><td>" + (href ? '<button class="link" data-href="' + esc(href) + '">' + esc(value) + "</button>" : esc(value)) + "</td></tr>" : "");
  const rows = row("Phone", c.phone, c.phone ? "tel:" + c.phone.replace(/[^+\d]/g, "") : "") + row("Email", c.email, c.email ? "mailto:" + c.email : "") + row("Website", c.website, c.website) + row("Address", c.address) + row("Hours", c.hours);
  // 0.5.0: the business's own WhatsApp number, when it saved one.
  // 0.6.0: buttons to the business's own pages (booking, directions, reviews), when it saved them.
  const more = linkButtons(c.links);
  const wa = c.whatsapp || more ? '<div class="actions" style="margin-top:12px">' + (c.whatsapp ? '<button class="btn wa" data-href="' + esc(c.whatsapp) + '">' + icon("whatsapp") + "Message on WhatsApp</button>" : "") + more + "</div>" : "";
  return top(c.name || "Contact") + (rows || wa ? (rows ? '<table class="tbl">' + rows + "</table>" : "") + wa : '<div class="empty">This business has not published contact details.</div>') + links("contact");
}
// 0.4.0: what the business has published about itself, with its questions and answers one tap away. Anything
// else is asked in the chat, where the assistant answers from the same published information.
function infoView() {
  const d = state.data.info || {};
  const faqs = d.faqs || [], services = d.services || [];
  const row = (label, value) => (value ? "<tr><td>" + label + "</td><td>" + esc(value) + "</td></tr>" : "");
  const facts = row("Hours", d.hours) + row("Address", d.address);
  const q = opt("question");
  const about = (d.sample ? '<div class="note" style="margin-top:6px">Sample data, not a real business.</div>' : "") + (d.summary ? '<p class="about">' + esc(d.summary) + "</p>" : "") +
    (facts ? '<table class="tbl">' + facts + "</table>" : "") +
    (services.length ? '<div class="qlabel" style="margin-top:12px">Services</div><div class="qs">' + services.map((x, i) => (p().serviceTaps ? '<button class="q" data-sask="' + i + '">' + esc(x) + "</button>" : '<span class="tag">' + esc(x) + "</span>")).join("") + "</div>" : "");
  const list = !faqs.length ? "" : '<div class="qlabel" style="margin-top:14px">Questions and answers</div>' +
    (faqs.length > 4 ? '<div class="find"><input type="search" data-f="filter" data-filter data-enter="none" value="' + esc(state.f.filter || "") + '" placeholder="Filter the questions"></div>' : "") +
    '<div class="list" style="margin-top:8px">' + faqs.map((f, i) =>
      '<div class="it faq" data-text="' + esc((f.q + " " + f.a).toLowerCase()) + '"><button class="rowb" data-faq="' + i + '" aria-expanded="' + (state.faq === i) + '"><div class="nm"><b>' + esc(f.q) + '</b><span class="pr">' + (state.faq === i ? "−" : "+") + "</span></div></button>" +
      // Every answer is in the page, hidden until its question is tapped: the tap then only shows it (data-faq),
      // without drawing the card again, so the customer stays where they were reading.
      '<div class="bl"' + (state.faq === i ? "" : " hidden") + ">" + esc(f.a) + "</div></div>").join("") + "</div>";
  return top(d.name ? "About " + d.name : q ? q.title : "Questions") + about + list +
    '<div class="form" style="margin-top:14px">' + field("question", faqs.length ? "Something else?" : "Your question", { type: "textarea", placeholder: (q && q.example) || "" }) + errLine() +
    '<div class="actions">' + primary("Ask in the chat", "askq") + '</div><div class="note" style="margin-top:0">What you see here is the information the business has published. Other questions are answered in the chat from the same information.</div>' + (p().askedNotes ? '<div class="note" style="margin-top:0">Questions you ask here are sent to the business with your request, if you send one.</div>' : "") + "</div>" + links("question");
}
// ---- Collections (version 0.62.0): a list the industry defines (collections.ts) ----
// A search, the business's own values as filter chips, rows or tiles, and an entry on its own screen with its columns.
// Every value is drawn as text; links open through data-href, images were made safe by the server (tripImage).
const colArgs = (over) => { const d = state.data.collection || {}; const f = {}; (d.filters || []).forEach((x) => { if (x.selected) f[x.key] = x.selected; }); return clean(Object.assign({ query: v("cq") }, f, over || {})); };
const findCollection = (over) => { const d = state.data.collection || {}; const a = colArgs(over); run(d.tool, a, (a.query ? "Which " + (d.title || "").toLowerCase() + " match " + a.query + "?" : "Show me the " + (d.title || "").toLowerCase() + ".")); };
const colImage = (d, x) => { const c = (d.columns || []).find((k) => k.type === "image" && x.values[k.key]); return c ? x.values[c.key] : ""; };
const colLine = (d, x) => (d.columns || []).filter((c) => c.key !== "name" && x.values[c.key] && (c.type === "choice" || c.type === "number" || c.type === "date")).slice(0, 2).map((c) => x.values[c.key]).join(" · ");
const colText = (d, x) => { const c = (d.columns || []).find((k) => (k.type === "longtext" || k.type === "text") && k.key !== "name" && x.values[k.key]); return c ? x.values[c.key] : ""; };
function collectionView() {
  const d = state.data.collection || { items: [], filters: [] };
  const chips = (f) => '<div class="qlabel" style="margin-top:8px">' + esc(f.label) + '</div><div class="qs">' + chip("All", "data-cfil", f.key + ":", !f.selected) + (f.values || []).map((x) => chip(esc(x.name) + " <small>" + x.count + "</small>", "data-cfil", f.key + ":" + x.name, x.name === f.selected)).join("") + "</div>";
  const head = top(d.title || "List") + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    '<div class="find"><input type="search" data-f="cq" data-enter="cfind" value="' + esc(state.f.cq || "") + '" placeholder="Search"><button class="btn" data-act="cfind">Search</button></div>' +
    (d.filters || []).filter((f) => (f.values || []).length > 1).map(chips).join("");
  const items = d.items || [];
  if (!items.length) return head + '<div class="empty">Nothing matches' + (d.query ? ' "' + esc(d.query) + '"' : "") + ". Try other words or another filter.</div>" + errLine();
  const grid = d.layout === "grid";
  const rows = grid
    ? items.map((x) => { const img = colImage(d, x); return '<button class="ltile" data-citem="' + esc(x.id) + '">' + (img ? '<span class="lg"><img src="' + esc(img) + '" alt="" loading="lazy" data-fallback="' + esc(initials(x.values.name)) + '"></span>' : '<span class="lg mono">' + esc(initials(x.values.name)) + "</span>") + "<b>" + esc(x.values.name) + '</b><span class="lcat">' + esc(colLine(d, x)) + "</span></button>"; }).join("")
    : items.map((x) => '<div class="it"><button class="rowb" data-citem="' + esc(x.id) + '"><div class="nm"><b>' + esc(x.values.name) + '</b><span class="qlabel">' + esc(colLine(d, x)) + "</span></div>" + (colText(d, x) ? '<div class="bl clamp">' + esc(colText(d, x)) + "</div>" : "") + "</button></div>").join("");
  return head + '<div class="' + (grid ? "lgrid" : "list") + '">' + rows + "</div>" + (d.more ? '<div class="note">' + d.more + " more: search or choose a filter to narrow the list.</div>" : "") + errLine() +
    '<div class="note">This is what ' + esc(d.business || "the business") + " lists.</div>";
}
function collectionItemView() {
  const d = state.data.collection || { items: [], columns: [] };
  const x = (d.items || []).find((i) => i.id === state.sel);
  if (!x) return collectionView();
  const cols = d.columns || [];
  const img = colImage(d, x);
  const facts = cols.filter((c) => c.key !== "name" && x.values[c.key] && c.type !== "image" && c.type !== "link" && c.type !== "longtext").map((c) => "<tr><td>" + esc(c.label) + "</td><td>" + esc(x.values[c.key]) + "</td></tr>").join("");
  const long = cols.filter((c) => c.type === "longtext" && x.values[c.key]).map((c) => '<p class="about" style="margin:8px 0 0">' + esc(x.values[c.key]) + "</p>").join("");
  const links = cols.filter((c) => c.type === "link" && /^https:\/\//.test(x.values[c.key] || "")).map((c) => '<button class="btn go" data-href="' + esc(x.values[c.key]) + '">' + esc(c.label) + "</button>").join("");
  return top(x.values.name) + (img ? '<img class="cimg" src="' + esc(img) + '" alt="">' : "") + long + (facts ? '<table class="tbl">' + facts + "</table>" : "") +
    (links ? '<div class="actions" style="margin-top:14px">' + links + "</div>" : "") +
    '<button class="tile wide morebtn" data-own="1" data-ask="' + esc("Tell me more about " + x.values.name + " from " + (d.business || "the business") + ". Tell me which parts are not from " + (d.business || "the business") + "'s list.") + '">Ask for more</button>';
}
// ---- Members (version 0.12.0, coworking) ----
// The business's published member businesses: a search box, its own industries and sites as filters, a member
// on its own screen, and "Find a collaborator". The card only shows what the business lists for each member; the customer
// writes or calls the member themselves.
// 0.69.0: an industry's own words for the list (plugin.memberWords: clubs, categories, meeting days); null keeps the members' wording.
const mw = () => p().memberWords || null;
const memberCap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const memberArgs = (over) => { const d = state.data.members || {}; return clean(Object.assign({ query: v("mq"), industry: d.industry, location: d.location }, over || {})); };
const membersAsk = (a) => mw() ? (a.query ? "Which " + mw().many + " match " + a.query + "?" : "Which " + mw().many + " are there" + (a.industry ? " in " + a.industry : "") + (a.location ? ", " + mw().place + " " + a.location : "") + "?") : (a.query ? "Which member businesses match " + a.query + "?" : "Which businesses are members here" + (a.industry ? " in " + a.industry : "") + (a.location ? " at " + a.location : "") + "?");
const findMembers = (over) => { const o = opt("members"), a = memberArgs(over); run(o && o.tool, a, membersAsk(a)); };
// 0.25.0: a member's logo, from BizPlug's site (card-logos.ts), or its initials when it has none or it fails to load.
const LEAVE = /^(of|the|and|for|in|at|llp|llc|inc|ltd|wll|qfc|co|plc|sa|ag|gmbh)$/i;
const initials = (n) => String(n || "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w && !LEAVE.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
const mlogo = (m, big) => (m.logo && /^https:\/\//.test(m.logo) ? '<span class="lg' + (big ? " big" : "") + '"><img src="' + esc(m.logo) + '" alt="" loading="lazy" data-fallback="' + esc(initials(m.name)) + '"></span>' : '<span class="lg mono' + (big ? " big" : "") + '">' + esc(initials(m.name)) + "</span>");
function membersView() {
  const d = state.data.members || { items: [] };
  const o = opt("members");
  const inds = d.industries || [], locs = d.locations || [];
  const chips = (list, attr, all, on) => '<div class="qs">' + chip(all, attr, "", !on) + list.map((x) => chip(esc(x.name) + " <small>" + x.count + "</small>", attr, x.name, x.name === on)).join("") + "</div>";
  const w = mw();
  const head = top(o ? o.title : w ? memberCap(w.many) : "Members") +
    '<div class="find"><input type="search" data-f="mq" data-enter="mfind" value="' + esc(state.f.mq || "") + '" placeholder="' + (w ? "A name, a " + esc(w.category) + ", or what you need" : "A name, a kind of business, or what you need") + '"><button class="btn" data-act="mfind">Search</button></div>' +
    (inds.length ? chips(inds, "data-mind", "All", d.industry) : "") +
    (locs.length > 1 ? '<div class="qlabel" style="margin-top:8px">' + (w ? esc(memberCap(w.place)) : "Where") + "</div>" + chips(locs, "data-mloc", w ? "Any " + esc(w.place) : "Anywhere", d.location) : "") +
    '<div class="actions" style="margin:12px 0">' + (p().memberShortlist ? '<button class="btn go" data-act="slform">Ranked shortlist</button>' : "") + '<button class="btn' + (p().memberShortlist ? "" : " go") + '" data-act="collab">Find a collaborator</button></div>';
  // 0.71.0 (memberPages): the whole list arrives, and the card shows d.page of it at a time with Show more.
  const all = d.items || [];
  const upTo = d.page ? (state.mpage || d.page) : all.length;
  const items = all.slice(0, upTo);
  const moreBtn = all.length > upTo ? '<div class="actions" style="margin:12px 0"><button class="btn" data-act="mmore">Show ' + Math.min(d.page, all.length - upTo) + ' more</button><span class="qlabel" style="margin-left:8px">' + upTo + ' of ' + all.length + '</span></div>' : "";
  if (!items.length) return head + '<div class="empty">No ' + (w ? esc(w.one) : "member") + " matches" + (d.query ? ' "' + esc(d.query) + '"' : "") + ". Try other words or another filter.</div>" + errLine() + links("members");
  // 0.25.0: each member with its logo, and the list's size at the top when nothing narrows it.
  const logos = items.some((x) => "logo" in x);
  const text = (x) => '<div class="nm"><b>' + esc(x.name) + (x.level ? '<span class="lvl">' + esc(x.level) + "</span>" : "") + '</b><span class="qlabel">' + esc(x.industry) + "</span></div>" +
    (x.description ? '<div class="bl clamp">' + esc(x.description) + "</div>" : "") + (x.why ? '<div class="bl clamp">' + esc(x.why) + "</div>" : "");
  // 0.45.0: a grid of tiles, each with the member's logo (or initials), its name, its level and its category.
  const grid = Boolean(p().listingGrid);
  const rows = grid
    ? items.map((x) => '<button class="ltile" data-member="' + esc(x.id) + '">' + mlogo(x) + "<b>" + esc(x.name) + "</b>" + (x.level ? '<span class="lvl">' + esc(x.level) + "</span>" : "") + '<span class="lcat">' + esc(x.industry || "") + "</span></button>").join("")
    : items.map((x) => logos
    ? '<div class="it mb"><button class="rowb" data-member="' + esc(x.id) + '">' + mlogo(x) + "<div>" + text(x) + "</div></button></div>"
    : '<div class="it"><button class="rowb" data-member="' + esc(x.id) + '">' + text(x) + "</button></div>").join("");
  const stats = logos && !d.query && !d.industry && !d.location && d.total
    ? '<div class="stats"><div class="stat"><b>' + d.total + "</b><span>" + (w ? esc(w.many) : "members") + "</span></div>" + (inds.length ? '<div class="stat"><b>' + inds.length + "</b><span>" + (w ? esc(w.categories) : "industries") + "</span></div>" : "") + (locs.length > 1 ? '<div class="stat"><b>' + locs.length + "</b><span>" + (w ? esc(w.places) : "areas") + "</span></div>" : "") + "</div>"
    : "";
  return head.replace('<div class="find">', stats + '<div class="find">') + '<div class="' + (grid ? "lgrid" : "list") + '">' + rows + "</div>" + moreBtn + (d.more ? '<div class="note">' + d.more + " more: search or choose a filter to narrow the list.</div>" : "") + errLine() +
    '<div class="note">These are the details ' + esc(d.business || "the business") + " lists for its " + (w ? esc(w.many) + ". You contact one" : "members. You contact a member") + " directly; nobody introduces you or passes a message on.</div>" + links("members") +
    (state.fly && state.mem[state.fly] && listPanel() ? memberFly(state.mem[state.fly], "member") : "");
}
function memberView() {
  const m = state.mem[state.sel];
  if (!m) return membersView();
  const row = (label, value) => (value ? "<tr><td>" + label + "</td><td>" + esc(value) + "</td></tr>" : "");
  const web = /^https:\/\//.test(m.website), mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email), ig = /^https:\/\/www\.instagram\.com\//.test(m.instagram || "");
  const facts = row("Looking for", m.lookingFor) + row("Offers", m.offers) + row("Phone", m.phone) + (web ? "" : row("Website", m.website)) + (mail ? row("Email", m.email) : "") + row("Address", m.address);
  // 0.26.0: the member's LinkedIn page, and More about: a panel with its longer profile and Ask ChatGPT for more.
  const li = /^https:\/\//.test(m.linkedin || "");
  const more = "about" in m;
  const hero = "logo" in m
    ? '<div class="mhero">' + mlogo(m, true) + "<div><b>" + esc(m.name) + "</b><span>" + esc([m.industry, m.location].filter(Boolean).join(" · ")) + "</span>" + (m.level ? '<div style="margin-top:6px"><span class="lvl" style="margin:0">' + esc(m.level) + "</span></div>" : "") + "</div></div>"
    : m.industry || m.location ? '<div class="sum"><div><b>' + esc(m.industry || m.location) + "</b><span>" + esc(m.industry ? m.location : "") + "</span></div></div>" : "";
  return top(m.name) + hero +
    (m.description ? '<p class="about" style="margin:0 0 4px">' + esc(m.description) + "</p>" : "") + (facts ? '<table class="tbl">' + facts + "</table>" : "") +
    (web || mail || p().memberWrite ? '<div class="actions" style="margin-top:14px">' + (p().memberWrite ? '<button class="primary" data-act="mwrite">Write to them</button>' : "") + (web ? '<button class="btn go" data-href="' + esc(m.website) + '">Website</button>' : "") +
      (mail ? '<button class="btn" data-href="mailto:' + esc(m.email) + '">' + icon("mail") + "Email</button>" : "") + (li ? '<button class="btn" data-href="' + esc(m.linkedin) + '">LinkedIn</button>' : "") + (ig ? '<button class="btn" data-href="' + esc(m.instagram) + '">Instagram</button>' : "") + "</div>" : (ig ? '<div class="actions" style="margin-top:14px"><button class="btn" data-href="' + esc(m.instagram) + '">Instagram</button></div>' : "")) +
    (more ? '<button class="tile wide morebtn" ' + (listMode() === "chat" ? 'data-own="1" data-ask="' + esc("Tell me more about " + m.name + (web ? " (" + m.website + ")" : "") + ": what they do, recent news, and how I could work with them. You may use what you know and search the web; tell me which parts are not from " + ((state.data.members || {}).business || "the business") + "'s " + (mw() ? mw().one : "member") + " list.") + '"' : 'data-act="mfly"') + '><span class="ic">' + icon("lookup") + '</span><div><div class="tt">More about ' + esc(m.name) + '</div><div class="dd">' + (m.about || (m.highlights || []).length ? (mw() ? "What they do and where it comes from" : "What they do, their main services and where it comes from") : "Ask " + AI() + " what it knows or finds about them") + "</div></div></button>" : "") +
    '<div class="note">These are the contact details listed for ' + esc(m.name) + ". You write or call them yourself: " + esc((state.data.members || {}).business || "the business") + " and BizPlug do not introduce you, pass a message on or vouch for " + (mw() ? "any " + esc(mw().one) : "a member") + ".</div>" +
    (more && state.fly === state.sel ? memberFly(m) : "");
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
// 0.26.0: the More about panel. What the business lists for the member; anything more comes from the chat, and says so.
function memberFly(m, profile) {
  const biz = (state.data.members || {}).business || "the business";
  return companyFly(m, biz, [m.industry, m.location].filter(Boolean).join(" · "), m.level, (mw() ? mw().one : "member") + " list", profile, mw() ? mw().one : "");
}
// The More about panel for a member (0.26.0), an exhibitor or a sponsor (0.28.0): what the business lists for the
// company; anything more comes from the chat, and says so.
// 0.84.0: an exhibitor the event's msg2ai assistant can message gets Request a meeting, where the event takes them.
const mtgButton = (x) => (x && x.meet && opt("meeting") && inCard() ? '<button class="btn" data-mtg="' + esc(x.name) + '">' + icon("meeting") + "Request a meeting</button>" : "");
function companyFly(m, biz, sub, badge, listName, profile, kind) {
  // 0.43.0: opened straight from a list on a computer, the panel also leads to the company's own screen; "off" drops Ask for more.
  const ask = listMode() !== "off";
  const sites = (m.sources || []).map(hostOf).filter((h, i, a) => h && a.indexOf(h) === i);
  const prompt = "Tell me more about " + m.name + (/^https:\/\//.test(m.website || "") ? " (" + m.website + ")" : "") + ": what they do, recent news, and how I could work with them. You may use what you know and search the web; tell me which parts are not from " + biz + "'s " + listName + ".";
  return '<div class="fly" data-act="mflyx"><div class="sheet" role="dialog" aria-label="More about ' + esc(m.name) + '">' +
    '<div class="bar-top"><span class="kd">More about</span><button class="link" data-act="mflyx">Close ✕</button></div>' +
    '<div class="mhero" style="margin-top:8px">' + mlogo(m, true) + "<div><b>" + esc(m.name) + "</b><span>" + esc(sub || "") + "</span>" + (badge ? '<div style="margin-top:6px"><span class="lvl" style="margin:0">' + esc(badge) + "</span></div>" : "") + "</div></div>" +
    (m.about ? '<p class="about">' + esc(m.about) + "</p>" : m.description ? '<p class="about">' + esc(m.description) + "</p>" : "") +
    ((m.highlights || []).length ? '<div class="qlabel" style="margin-top:12px">Highlights</div><ul class="hl">' + m.highlights.map((h) => "<li>" + esc(h) + "</li>").join("") + "</ul>" : "") +
    (m.address ? '<div class="qlabel" style="margin-top:12px">Address</div><div class="bl" style="margin-top:3px">' + esc(m.address) + "</div>" : "") +
    (sites.length ? '<div class="note">From ' + sites.map(esc).join(", ") + ", listed by " + esc(biz) + ".</div>" : "") +
    '<div class="actions" style="margin-top:14px">' + mtgButton(m) + (ask ? '<button class="primary" data-own="1" data-ask="' + esc(prompt) + '">Ask ' + esc(AI()) + ' for more</button>' : "") + (/^https:\/\//.test(m.website || "") ? '<button class="btn go" data-href="' + esc(m.website) + '">Website</button>' : "") + (/^https:\/\//.test(m.linkedin || "") ? '<button class="btn" data-href="' + esc(m.linkedin) + '">LinkedIn</button>' : "") + (/^https:\/\/www\.instagram\.com\//.test(m.instagram || "") ? '<button class="btn" data-href="' + esc(m.instagram) + '">Instagram</button>' : "") +
      (profile ? '<button class="btn" data-profile="' + profile + '">Contact details</button>' : "") + "</div>" +
    (ask ? '<div class="note"><b>' + (inFull() ? esc(tr("The answer appears in the chat.")) : "The answer appears in the chat below this card: scroll down to read it.") + '</b> Ask ' + esc(AI()) + ' for more continues in the chat, where ' + esc(AI()) + ' may add what it knows or finds on the web. That part does not come from ' + esc(biz) + "&rsquo;s list; check anything important with the " + esc(kind || "company") + ".</div>"
      : '<div class="note">As listed by ' + esc(biz) + ". Check anything important with the " + esc(kind || "company") + ".</div>") + "</div></div>";
}
// ---- Committees, and news, events and newsletter (version 0.25.0, showcase) ----
// What the business published, with links to its own pages. Nothing is sent from these screens.
function committeesView() {
  const d = state.data.committees || { items: [] };
  const o = opt("committees");
  const items = d.items || [];
  const list = items.map((c) =>
    '<div class="cm"><b>' + esc(c.name) + "</b>" + (c.chair ? '<div class="ch">Chair: ' + esc(c.chair) + "</div>" : "") + (c.description ? "<p>" + esc(c.description) + "</p>" : "") +
    (/^https:\/\//.test(c.url) ? '<div class="actions" style="margin-top:10px"><button class="btn go" data-href="' + esc(c.url) + '">More about it</button></div>' : "") + "</div>").join("");
  const join = opt("request");
  return top(o ? o.title : "Committees") +
    '<div class="list" style="margin-top:10px">' + list + "</div>" +
    (join ? '<div class="actions" style="margin-top:14px"><button class="primary" data-ask="' + esc("I'd like to join a committee of " + (d.business || "the chamber") + ".") + '">Ask about joining a committee</button></div>' : "") +
    '<div class="note">These are the committees ' + esc(d.business || "the business") + " publishes. Who may join each one is up to " + esc(d.business || "the business") + ".</div>" + links("committees");
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function newsView() {
  const d = state.data.news || { items: [] };
  const o = opt("news");
  const n = d.newsletter;
  const today = d.today || isoDay(new Date());
  const items = d.items || [];
  const box = (x) => {
    // A date with only a month (YYYY-MM) shows the month large and the year under it.
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(x.date || "");
    const up = x.kind === "event" && x.date >= today;
    return m ? '<div class="dt' + (up ? " up" : "") + '"><b>' + (m[3] ? Number(m[3]) : MON[Number(m[2]) - 1]) + "</b><span>" + (m[3] ? MON[Number(m[2]) - 1] + " " + m[1].slice(2) : m[1]) + "</span></div>" : '<div class="dt"><b>·</b><span>' + (x.kind === "event" ? "Event" : "News") + "</span></div>";
  };
  const row = (x) => '<div class="it nw">' + box(x) + "<div>" +
    '<div class="kd">' + (x.kind === "event" ? (x.date >= today ? "Upcoming event" : "Past event") : "News") + (x.location ? " · " + esc(x.location) : "") + "</div>" +
    "<b>" + esc(x.title) + "</b>" + (x.summary ? '<div class="bl">' + esc(x.summary) + "</div>" : "") +
    (/^https:\/\//.test(x.url) ? '<div class="acts"><button class="btn" data-href="' + esc(x.url) + '">' + (x.kind === "event" ? "Event page" : "Read more") + "</button></div>" : "") + "</div></div>";
  const upcoming = items.filter((x) => x.kind === "event" && x.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const rest = items.filter((x) => upcoming.indexOf(x) < 0);
  const issues = n && n.issues && n.issues.length ? '<div class="qlabel" style="margin-top:10px">Latest issues</div><div class="list" style="margin-top:6px">' + n.issues.slice(0, 4).map((i) => '<div class="it"><button class="rowb"' + (/^https:\/\//.test(i.url) ? ' data-href="' + esc(i.url) + '"' : "") + '><div class="nm"><b>' + esc(i.title) + '</b><span class="qlabel">' + esc(i.date || "") + "</span></div></button></div>").join("") + "</div>" : "";
  const letter = n ? '<div class="nl"><span class="kd">Newsletter' + (n.frequency ? " · " + esc(n.frequency) : "") + "</span><b>" + esc(n.name) + "</b>" + (n.description ? "<p>" + esc(n.description) + "</p>" : "") +
    '<div class="actions">' + (/^https:\/\//.test(n.signupUrl) ? '<button class="primary" data-href="' + esc(n.signupUrl) + '">Subscribe</button>' : "") + (/^https:\/\//.test(n.archiveUrl) ? '<button class="btn" data-href="' + esc(n.archiveUrl) + '">Past issues</button>' : "") + "</div>" + issues + "</div>" : "";
  return top(o ? o.title : "News & events") +
    (upcoming.length ? '<div class="qlabel" style="margin-top:6px">Coming up</div><div class="list" style="margin-top:6px">' + upcoming.map(row).join("") + "</div>" : "") +
    letter +
    (rest.length ? '<div class="qlabel">Latest</div><div class="list" style="margin-top:6px">' + rest.map(row).join("") + "</div>" : "") +
    '<div class="note">Published by ' + esc(d.business || "the business") + ". Links open its own pages.</div>" + links("news");
}
// ---- 0.32.0: Forms (form-links.ts): the business's own forms, filled in here and opened on the form tool's page ----
const FORM_LABELS = { name: ["Your name", "text"], email: ["Your email", "email"], phone: ["Your phone", "tel"], date: ["Date", "date"], details: ["Details", "textarea"] };
const fillFormUrl = (url, values) => url.replace(/\{(name|email|phone|date|details)\}/g, (m, k) => encodeURIComponent(String(values[k] || "").trim().slice(0, k === "details" ? 1000 : 200)));
function formsData() {
  const d = state.data.forms || {};
  return { items: d.items || p().forms || [], open: d.open || "", link: d.link || "" };
}
function formsView() {
  const d = formsData(), o = opt("forms");
  const sel = d.items.filter((f) => f.id === state.formSel)[0];
  if (sel) {
    const fields = sel.fields || [];
    const filled = d.open === sel.id && d.link;
    return '<div class="form">' + top(sel.title) + '<div class="hint">' + esc(sel.purpose || (sel.tool ? "A form in " + sel.tool + "." : "")) + "</div>" +
      (fields.length && !filled ? fields.map((k) => field("form_" + k, FORM_LABELS[k][0], { type: FORM_LABELS[k][1], optional: true })).join("") : "") + errLine() +
      '<div class="actions">' + (filled ? '<button class="primary" data-href="' + esc(d.link) + '">Open the form</button>' : primary(fields.length ? "Open the form, filled in" : "Open the form", "openform")) + "</div>" +
      '<div class="note">' + (fields.length ? "What you type here is put into the form for you. " : "") + "You check the form and submit it on " + (sel.tool ? "the " + esc(sel.tool) + " page" : "the form's own page") + "; nothing is sent from here.</div></div>";
  }
  if (!d.items.length) return top(o ? o.title : "Forms") + '<div class="empty">This business has not published forms here.</div>';
  return top(o ? o.title : "Forms") + '<div class="list">' + d.items.map((f) =>
    '<div class="it"><div class="nm"><b>' + esc(f.title) + "</b>" + (f.tool ? '<span class="tag">' + esc(f.tool) + "</span>" : "") + "</div>" +
    (f.purpose ? '<div class="bl">' + esc(f.purpose) + "</div>" : "") +
    '<div class="acts">' + ((f.fields || []).length ? '<button class="btn go" data-form="' + esc(f.id) + '">Fill in</button>' : '<button class="btn go" data-href="' + esc(f.url) + '">Open the form</button>') + "</div></div>").join("") + "</div>" + links("forms");
}
// ---- 0.30.0: Social media (social-feed.ts) ----
const NET = { instagram: ["IG", "#e1306c"], linkedin: ["in", "#0a66c2"], facebook: ["f", "#1877f2"], x: ["X", "#2b2b2b"], tiktok: ["TT", "#fe2c55"], youtube: ["▶", "#ff0033"], threads: ["@", "#2b2b2b"], bluesky: ["B", "#1185fe"], mastodon: ["M", "#6364ff"], podcast: ["P", "#8940fa"], blog: ["B", "#4b5563"], substack: ["S", "#ff6719"], medium: ["M", "#2b2b2b"], whatsapp: ["W", "#25d366"], pinterest: ["P", "#e60023"] };
const netBadge = (n) => { const x = NET[n] || ["•", "#666"]; return '<span class="nb" style="--nc:' + x[1] + '">' + esc(x[0]) + "</span>"; };
const netColor = (n) => (NET[n] || ["", "#666"])[1];
function socialView() {
  const d = state.data.social || { follow: [], posts: [], networks: [] };
  const o = opt("social");
  const on = state.socNet || "";
  const all = d.posts || [];
  const posts = all.filter((x) => !on || x.network === on);
  const pic = (x, big) => '<div class="pic" style="--nc:' + netColor(x.network) + '">' + (x.image ? '<img src="' + esc(x.image) + '" alt="" loading="lazy" data-soc-img>' : '<span class="big">' + esc((NET[x.network] || ["•"])[0]) + "</span>") + netBadge(x.network) + (x.pinned ? '<span class="pin">Pinned</span>' : "") + (videoOf(x) ? '<span class="play"></span>' : "") + "</div>";
  // 0.35.0: a YouTube video opens on its own screen in the card (data-vid); every other post opens on its network.
  const tap = (x) => (videoOf(x) ? 'data-vid="' + all.indexOf(x) + '" aria-label="Play ' + esc(x.title || "the video") + '"' : 'data-href="' + esc(x.url) + '"');
  const short = (x) => (videoOf(x) && x.video.short ? " short" : "");
  // 0.135.0 (followCards): each network is a large button with its colour, its name and its address; before, a small chip.
  const where = (u) => String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "");
  const follow = !(d.follow || []).length ? "" : '<div class="qlabel">Follow ' + esc(d.business || "") + "</div>" + (p().followCards
    ? '<div class="follow big">' + d.follow.map((f) => '<button class="flc" data-href="' + esc(f.url) + '" style="--nc:' + netColor(f.network) + '"><span class="flg">' + esc((NET[f.network] || ["\u2022"])[0]) + '</span><span class="flt"><b>' + esc(f.name) + "</b><em>" + esc(where(f.url)) + "</em></span></button>").join("") + "</div>"
    : '<div class="follow">' + d.follow.map((f) => '<button class="fl" data-href="' + esc(f.url) + '">' + netBadge(f.network) + esc(f.name) + "</button>").join("") + "</div>");
  const filters = (d.networks || []).length > 1 ? '<div class="qs" style="margin:2px 0 6px">' + chip("All", "data-soc", "", !on) + d.networks.map((n) => chip(esc(n.name) + " <small>" + n.count + "</small>", "data-soc", n.network, on === n.network)).join("") + "</div>" : "";
  const first = posts[0];
  const feat = first ? '<button class="feat' + short(first) + '" ' + tap(first) + ">" + pic(first, true) + socBody(first) + "</button>" : '<div class="empty">No recent posts to show right now.</div>';
  const rail = posts.length > 1 ? '<div class="qlabel">More posts</div><div class="rail" style="margin-top:6px">' + posts.slice(1).map((x) => '<button class="sc' + short(x) + '" ' + tap(x) + ">" + pic(x) + socBody(x) + "</button>").join("") + "</div>" : "";
  return top(o ? o.title : "Social media") + '<div class="soc' + (all.some(videoOf) ? " vids" : "") + '">' + follow + filters + feat + rail + "</div>" +
    '<div class="note">From ' + esc(d.business || "the business") + "&rsquo;s own accounts. " + (all.some(videoOf) ? "A YouTube video plays here when you tap it; every other post opens on its network." : "Each post opens on its network.") + "</div>" + links("social");
}
// 0.35.0: the video a post is, when the plugin named one: an id of exactly 11 characters, nothing else.
const videoOf = (x) => (x && x.video && /^[A-Za-z0-9_-]{11}$/.test(String(x.video.id || "")) ? x.video : null);
const socDate = (x) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(x.date || ""); return m ? Number(m[3]) + " " + MON[Number(m[2]) - 1] + " " + m[1] : ""; };
const socBody = (x, cls) => '<div class="' + (cls || "bd") + '"><div class="kd">' + esc(x.name) + (videoOf(x) && x.video.short ? " Short" : "") + (socDate(x) ? " · " + esc(socDate(x)) : "") + "</div>" + (x.title ? "<b>" + esc(x.title) + "</b>" : "") + (x.text && x.text !== x.title ? "<p>" + esc(x.text) + "</p>" : "") + "</div>";
// The video's own screen: the player, built by render() only here, after the customer tapped the post. Until then
// the card has asked YouTube for nothing. Open on YouTube is always next to it, and where the host refuses the
// player (vidBlocked) the picture stays, as a link to the video.
function videoView() {
  const x = state.vid, v = videoOf(x);
  if (!v) return socialView();
  const o = opt("social");
  const thumb = x.image ? '<img src="' + esc(x.image) + '" alt="" data-soc-img>' : "";
  return top(o ? o.title : "Social media") + '<div class="soc">' +
    '<div class="player' + (v.short ? " short" : "") + '"' + (state.vidBlocked ? "" : ' data-player="' + esc(v.id) + '"') + ">" + thumb +
    (state.vidBlocked ? '<button class="ph" data-href="' + esc(x.url) + '" aria-label="Open on YouTube"><span class="play"></span></button>' : "") + "</div>" +
    socBody(x, "bd vbd") +
    '<div class="actions"><button class="btn" data-href="' + esc(x.url) + '">Open on YouTube</button></div></div>' +
    '<div class="note">' + (state.vidBlocked ? "This video cannot play inside the card here. Open it on YouTube." : "The player is YouTube&rsquo;s own and loads from YouTube. If it does not play here, open it on YouTube.") + "</div>";
}
function collabView() {
  const w = mw();
  return '<div class="form">' + top("Find a collaborator") + '<div class="hint">Say what you need, what you can offer, or both, to see the ' + (w ? esc(w.many) : "members") + ' whose entries match.</div>' +
    field("mneed", "What do you need?", { optional: true, placeholder: w ? "e.g. help with an event" : "e.g. help with a website" }) + field("moffer", "What can you offer?", { optional: true, placeholder: w ? "e.g. a short workshop" : "e.g. bookkeeping for small teams" }) + errLine() +
    '<div class="actions">' + primary(w ? "Show matching " + w.many : "Show matching members", "match") + "</div>" +
    '<div class="note" style="margin-top:0">Your words are matched against each ' + (w ? esc(w.one) : "member") + '&rsquo;s entry, above all what it offers and what it is looking for. You contact ' + (w ? "one" : "a member") + ' directly.</div></div>';
}
// 0.21.0: a first message to one member, drafted by write_to_member for the person to send themselves.
function mwriteView() {
  // 0.72.0: several at once, picked on a ranked shortlist.
  const several = (state.mpick || []).filter((id) => state.mem[id]);
  const m = several.length > 1 ? { name: several.length + " " + (mw() ? mw().many : "members") } : state.mem[state.sel];
  if (!m) return membersView();
  return '<div class="form">' + top("Write to " + m.name) + (several.length > 1 ? '<div class="hint">' + esc(several.map((id) => state.mem[id].name).join(", ")) + "</div>" : "") + '<div class="hint">Say who you are and what you would like to discuss. The card drafts a first message; you read it and send it yourself.</div>' +
    field("wname", "Your name", { placeholder: "First and last name" }) + field("wcompany", mw() ? "Your " + (mw().writer || mw().one) : "Your company", { optional: true }) + field("wemail", "Your email", { optional: true, type: "email", placeholder: "To sign the message" }) +
    field("wmsg", "What would you like to discuss?", { type: "textarea", placeholder: mw() ? "e.g. We would like to run something together this term." : "e.g. We are looking for a logistics partner for our new plant." }) + errLine() +
    '<div class="actions">' + primary("Draft my message", "mdraft") + "</div>" +
    '<div class="note" style="margin-top:0">Nothing is sent from here. ' + esc((state.data.members || {}).business || "The business") + " and BizPlug do not introduce you, pass a message on or vouch for " + (mw() ? "any " + esc(mw().one) : "a member") + ".</div></div>";
}
function memberMessageView() {
  const d = state.data.memberMessage || {};
  const routes = d.routes || [];
  const label = { email: "Open in email", whatsapp: "Open in WhatsApp", website: "Website" };
  const btn = (r, i) => '<button class="btn' + (r.kind === "whatsapp" ? " wa" : i === 0 ? " go" : "") + '" data-href="' + esc(r.url) + '">' + (r.kind === "whatsapp" ? icon("whatsapp") : r.kind === "email" ? icon("mail") : "") + esc(label[r.kind] || r.label) + "</button>";
  return top("Your message to " + ((d.member || {}).name || "the " + (mw() ? mw().one : "member"))) +
    '<div class="sum"><div><b>' + esc(d.subject || "") + '</b><span>Subject</span></div></div>' +
    '<div class="draft" style="white-space:pre-wrap;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:10px 0;font-size:14px;line-height:1.5">' + esc(d.body || "") + "</div>" +
    (routes.length ? '<div class="actions">' + routes.map(btn).join("") + "</div>" : '<div class="empty">This ' + (mw() ? esc(mw().one) : "member") + ' published no email, WhatsApp number or website here. Copy the message and use another way you know.</div>') +
    '<div class="note">You send it yourself from your own email or WhatsApp. Nothing was sent by this card, ' + esc(d.business || "the business") + " or BizPlug. Check that a number uses WhatsApp before relying on it.</div>";
}

// ---- Ranked shortlist (version 0.72.0, member-shortlist.ts) ----
// What the person looks for and what matters most, in order; the list ranked with a fit from 0 to 100, why, and what
// each does not mention. Keyword matching on what the business lists, never a recommendation, and the card says so.
function slformView() {
  const w = mw();
  return '<div class="form">' + top("Ranked shortlist") + '<div class="hint">Say what you look for and what matters most. The ' + (w ? esc(w.many) : "members") + " are ranked by how much of it their entries mention.</div>" +
    field("slneeds", "What are you looking for?", { type: "textarea", placeholder: "e.g. B2B software that cuts costs for clinics" }) +
    field("slprio", "What matters most, in order", { optional: true, placeholder: "e.g. healthcare, AI, B2B" }) + errLine() +
    '<div class="actions">' + primary("Rank them", "slrank") + "</div>" +
    '<div class="note" style="margin-top:0">The fit is keyword matching on what ' + esc((state.data.members || {}).business || "the business") + " lists, not a judgement or a recommendation.</div></div>";
}
function shortlistView() {
  const d = state.data.shortlist || { items: [] };
  const w = mw();
  const items = d.items || [];
  const pick = state.mpick || [];
  const head = top("Ranked shortlist") + '<div class="sum"><div><b>' + esc(d.needs || (d.priorities || []).join(", ")) + "</b><span>" + d.matched + " of " + d.considered + " " + (w ? esc(w.many) : "members") + " fit</span></div></div>" +
    ((d.priorities || []).length ? '<div class="qlabel">Priorities: ' + esc(d.priorities.map((t, i) => i + 1 + ". " + t).join("  ")) + "</div>" : "");
  if (!items.length) return head + '<div class="empty">None mentions enough of that to rank. Try broader words or fewer priorities.</div>' + (d.notes || []).map((n) => '<div class="note">' + esc(n) + "</div>").join("") + '<div class="actions"><button class="btn" data-act="slform">Change what you look for</button></div>' + errLine();
  const rows = items.map((x, i) => '<div class="it mb"><button class="rowb" data-member="' + esc(x.id) + '">' + mlogo(x) + '<div><div class="nm"><b>' + (i + 1) + ". " + esc(x.name) + '<span class="lvl">' + x.fit + '% fit</span></b><span class="qlabel">' + esc([x.industry, x.location].filter(Boolean).join(" · ")) + "</span></div>" +
    ((x.reasons || []).length ? '<div class="bl">' + esc(x.reasons.join("; ")) + "</div>" : "") + ((x.gaps || []).length ? '<div class="bl clamp">Not mentioned: ' + esc(x.gaps.join("; ")) + "</div>" : "") + "</div></button>" +
    (p().memberWrite ? '<label class="qlabel" style="display:flex;gap:6px;align-items:center;margin:4px 0 0 4px"><input type="checkbox" data-mpick="' + esc(x.id) + '"' + (pick.indexOf(x.id) >= 0 ? " checked" : "") + "> Write to</label>" : "") + "</div>").join("");
  return head + '<div class="list">' + rows + "</div>" + (d.notes || []).map((n) => '<div class="note">' + esc(n) + "</div>").join("") + errLine() +
    '<div class="actions" style="margin:12px 0">' + (p().memberWrite && pick.length ? '<button class="primary" data-act="mwritesel">Write to ' + pick.length + "</button>" : "") + '<button class="btn" data-act="slform">Change what you look for</button></div>' +
    '<div class="note">The fit is keyword matching on what ' + esc(d.business || "the business") + " lists for each " + (w ? esc(w.one) : "member") + ", not a judgement of quality or a recommendation. You contact them directly; nobody introduces you or passes a message on.</div>" +
    (state.fly && state.mem[state.fly] && listPanel() ? memberFly(state.mem[state.fly], "member") : "");
}
// 0.72.0: first messages to several, one per entry, each with its own links.
function memberMessagesView() {
  const d = state.data.memberMessages || { items: [] };
  const label = { email: "Open in email", whatsapp: "Open in WhatsApp", website: "Website" };
  return top("Your messages") + (d.items || []).map((m) => '<div class="it"><div class="nm"><b>' + esc((m.member || {}).name || "") + '</b><span class="qlabel">' + esc(m.subject || "") + "</span></div>" +
    '<div class="draft" style="white-space:pre-wrap;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:8px 0;font-size:14px;line-height:1.5">' + esc(m.body || "") + "</div>" +
    ((m.routes || []).length ? '<div class="actions">' + m.routes.map((r, i) => '<button class="btn' + (r.kind === "whatsapp" ? " wa" : i === 0 ? " go" : "") + '" data-href="' + esc(r.url) + '">' + (r.kind === "whatsapp" ? icon("whatsapp") : r.kind === "email" ? icon("mail") : "") + esc(label[r.kind] || r.label) + "</button>").join("") + "</div>" : '<div class="empty">No email, WhatsApp number or website published. Copy the message and use another way you know.</div>') + "</div>").join("") +
    '<div class="note">You send each one yourself from your own email or WhatsApp. Nothing was sent by this card, ' + esc(d.business || "the business") + " or BizPlug.</div>";
}

// ---- Direct offers (version 0.47.0, vrp.ts) ----
// The host's own website signed this offer and the server checked it. The card shows only what the offer says and
// books nothing: Book & pay opens the host's signed booking link, where the guest confirms and pays on the host's site.
// An offer is valid for at most 15 minutes; after that the card asks for a new one instead of offering the link.
const offerOpt = () => state.options.findIndex((o) => o.kind === "directoffer");
const otherDates = () => { const i = offerOpt(); return i >= 0 ? '<button class="btn" data-open="' + i + '">Check other dates</button>' : ""; };
function directOfferView() {
  const d = state.data.directOffer || {};
  // 0.77.0: a price signed by the business's booking system through a partner integration, from its booking tool.
  if (d.source === "booking-system") return systemOfferView(d);
  const site = esc(d.domain || "the host's website");
  const head = top(d.property || "Price for your dates") + '<div class="hint">' + esc(d.when || "") + "</div>";
  const menuBtn = '<button class="btn" data-view="menu">← Menu</button>';
  if (d.state === "unknown") {
    return head + '<div class="sent"><b>No price to show</b><p>' + site + " could not confirm an offer for these dates just now.</p>" +
      '<p class="note">Nothing is quoted when the offer cannot be checked.</p></div>' +
      '<div class="actions" style="margin-top:12px"><button class="btn go" data-act="oagain">Try again</button>' + otherDates() + menuBtn + "</div>";
  }
  if (d.state === "unavailable") {
    const alts = (d.alternatives || []).map((a) => chip(esc(a.label + ": " + a.checkIn + " to " + a.checkOut), "data-oalt", a.checkIn + "|" + a.checkOut)).join("");
    return head + '<div class="sent"><b>Not available for these dates</b><p>' + site + " says these dates are taken.</p></div>" +
      (alts ? '<div class="qlabel">The host suggests</div><div class="qs">' + alts + "</div>" : "") +
      '<div class="actions" style="margin-top:12px">' + otherDates() + menuBtn + "</div>";
  }
  const expired = !(Date.parse(d.validUntil || "") > Date.now());
  const rules = d.rules || {}, terms = d.termsText || {};
  const line = (label, value) => (value ? '<div class="bl" style="margin:2px 0"><span style="font-weight:600">' + esc(label) + "</span> " + esc(value) + "</div>" : "");
  const nights = (d.nightly || []).map((n) => '<div class="it"><div class="nm"><span>' + esc(n.date) + (n.season ? " · " + esc(n.season) : "") + "</span><b>" + esc(n.rate) + "</b></div></div>").join("") +
    (d.adjustments || []).map((a) => '<div class="it"><div class="nm"><span>' + esc(a.label) + "</span><b>" + esc(a.amount) + "</b></div></div>").join("");
  const refund = rules.refund ? '<ul style="margin:0;padding-left:18px">' + rules.refund.map((r) => "<li>" + esc(r) + "</li>").join("") + "</ul>" : "<p>Not stated in the offer.</p>";
  const book = expired
    ? '<button class="primary" data-act="oagain">Check the price again</button>'
    : '<button class="primary" data-href="' + esc(d.bookingUrl) + '">Book &amp; pay on ' + site + "</button>";
  return head +
    '<div class="sent"><b>' + esc(d.total) + "</b><p>Total for " + esc(String(d.nights)) + (d.nights === 1 ? " night" : " nights") + ", " + esc(String(d.guests)) + (d.guests === 1 ? " guest" : " guests") + "</p>" +
      (d.noAddOnFees ? '<p class="note">No booking, service or cleaning fees on top, as the host states.</p>' : "") + "</div>" +
    (nights ? '<div class="qlabel" style="margin-top:12px">Night by night</div><div class="list">' + nights + "</div>" : "") +
    '<div class="qlabel" style="margin-top:12px">House rules</div><div class="sum sm" style="margin:0"><div>' +
      line("Check-in", rules.checkInTime) + line("Check-out", rules.checkOutTime) + line("Pets", rules.pets) +
      line("Minimum age", rules.minimumGuestAge != null ? String(rules.minimumGuestAge) : "") +
      line("Allowed", (terms.allowed || []).join(", ")) + line("Not allowed", (terms.notAllowed || []).join(", ")) +
      line("Included", (terms.included || []).join(", ")) + "</div></div>" +
    '<div class="qlabel" style="margin-top:12px">Cancellation</div><div class="sent sm">' + refund + "</div>" +
    '<div class="actions" style="margin-top:12px">' + book + otherDates() + menuBtn + "</div>" +
    '<div class="note">' + (expired ? "This offer has expired. Check the price again before you book." : "The offer comes from " + site + ", signed by the host and checked. You confirm and pay on the host's own website; nothing is booked or paid here.") + "</div>";
}
function systemOfferView(d) {
  const head = top(d.property || "Price for your dates") + '<div class="hint">' + esc(d.when || "") + "</div>";
  const menuBtn = '<button class="btn" data-view="menu">← Menu</button>';
  if (d.state === "unknown") {
    return head + '<div class="sent"><b>No price to show</b><p>The booking system could not confirm a price for these dates just now.</p>' +
      '<p class="note">Nothing is quoted when the price cannot be checked.</p></div><div class="actions" style="margin-top:12px">' + otherDates() + menuBtn + "</div>";
  }
  if (d.state === "unavailable") {
    return head + '<div class="sent"><b>Not available for these dates</b><p>The booking system says these dates are taken.</p></div>' +
      '<div class="actions" style="margin-top:12px">' + otherDates() + menuBtn + "</div>";
  }
  const expired = !(Date.parse(d.validUntil || "") > Date.now());
  const rules = d.rules || {};
  const line = (label, value) => (value ? '<div class="bl" style="margin:2px 0"><span style="font-weight:600">' + esc(label) + "</span> " + esc(value) + "</div>" : "");
  const nights = (d.nightly || []).map((n) => '<div class="it"><div class="nm"><span>' + esc(n.date) + "</span><b>" + esc(n.rate) + "</b></div></div>").join("") +
    (d.adjustments || []).map((a) => '<div class="it"><div class="nm"><span>' + esc(a.label) + "</span><b>" + esc(a.amount) + "</b></div></div>").join("");
  const refund = rules.refund ? '<ul style="margin:0;padding-left:18px">' + rules.refund.map((r) => "<li>" + esc(r) + "</li>").join("") + "</ul>" : "<p>Not stated in the offer.</p>";
  const book = !expired && d.bookingUrl ? '<button class="primary" data-href="' + esc(d.bookingUrl) + '">Book &amp; pay</button>' : "";
  return head +
    '<div class="sent"><b>' + esc(d.total) + "</b><p>Total for " + esc(String(d.nights)) + (d.nights === 1 ? " night" : " nights") + ", " + esc(String(d.guests)) + (d.guests === 1 ? " guest" : " guests") + "</p></div>" +
    (nights ? '<div class="qlabel" style="margin-top:12px">Night by night</div><div class="list">' + nights + "</div>" : "") +
    '<div class="qlabel" style="margin-top:12px">House rules</div><div class="sum sm" style="margin:0"><div>' +
      line("Check-in", rules.checkInTime) + line("Check-out", rules.checkOutTime) + line("Pets", rules.pets) + "</div></div>" +
    '<div class="qlabel" style="margin-top:12px">Cancellation</div><div class="sent sm">' + refund + "</div>" +
    '<div class="actions" style="margin-top:12px">' + book + otherDates() + menuBtn + "</div>" +
    '<div class="note">' + (expired ? "This price has expired. Ask for it again before you book." : d.bookingUrl ? "The price comes from the business's booking system, signed and checked. You book and pay on its booking page; nothing is booked or paid here." : "The price comes from the business's booking system, signed and checked.") + "</div>";
}
const offerArgs = (checkIn, checkOut) => { const d = state.data.directOffer || {}; return { check_in: checkIn || d.checkIn, check_out: checkOut || d.checkOut, guests: d.guests }; };

// ---- Tours and day passes (version 0.22.0, coworking) ----
// The business's published locations (plugin.visits.locations): a tour where it gives tours, a day pass where it
// sells one. The rate and the tour hours are shown as the business published them; the total comes with the result.
const vlocs = (kind) => ((p().visits || {}).locations || []).filter((l) => (kind === "tour" ? l.tours : l.dayPass));
const vloc = (kind) => { const list = vlocs(kind); return list.find((l) => l.name === v("vloc")) || (list.length === 1 ? list[0] : null); };
const vcontact = () => !p().visits || p().visits.contact !== false;
function openVisit(kind, location) {
  state.vkind = kind; state.error = "";
  if (location) state.f.vloc = location;
  state.view = "visitform"; render();
}
function visitFormView() {
  const kind = state.vkind === "daypass" ? "daypass" : "tour", tour = kind === "tour";
  const o = opt(kind), list = vlocs(kind), loc = vloc(kind);
  const where = list.length > 1 ? '<div class="qlabel">Location</div><div class="qs" style="margin-top:0">' + list.map((l) => chip(esc(l.name), "data-vloc", l.name, Boolean(loc && loc.name === l.name))).join("") + "</div>" : "";
  const facts = loc ? [loc.address, tour ? (loc.tourHours ? "Tours: " + loc.tourHours : "") : (loc.rate || "The business confirms the price"), !tour && loc.includes ? "Includes: " + loc.includes : ""].filter(Boolean) : [];
  const info = loc ? '<div class="sum sm" style="margin:0"><div><b>' + esc(loc.name) + "</b>" + facts.map((x) => "<span style=\"display:block\">" + esc(x) + "</span>").join("") + "</div></div>" : "";
  const fields = tour
    ? '<div class="row three">' + field("vdate", "Day", { type: "date" }) + field("vtime", "Time", { optional: true, placeholder: "10:00 or morning" }) + field("vpeople", "People", { type: "number", min: 1, placeholder: "1" }) + "</div>"
    : '<div class="row">' + field("vdate", "Day", { type: "date" }) + field("vpeople", "People", { type: "number", min: 1, placeholder: "1" }) + "</div>";
  const days = '<div><div class="qlabel">Or pick the day</div><div class="qs">' + dayChoices(6).map((c) => chip(esc(c.label), "data-vday", c.start, v("vdate") === c.start)).join("") + "</div></div>";
  const who = vcontact() ? '<div class="row">' + field("name", "Your name") + field("email", "Your email", { type: "email" }) + "</div>" : "";
  return '<div class="form">' + top(o ? o.title : tour ? "Book a tour" : "Day pass") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    where + info + fields + days + who + errLine() +
    '<div class="actions">' + primary(vcontact() ? (tour ? "Send tour request" : "Send day pass request") : "Continue", "visit") + "</div>" +
    '<div class="note" style="margin-top:0">' + (vcontact() ? "The business confirms by email. Nothing is booked or paid here." : "Next you continue with the business on WhatsApp. Nothing is sent from here, and nothing is booked until the business confirms.") + "</div></div>";
}
function visitView() {
  const d = state.data.visit || {};
  const ok = /^https:\/\//.test(d.link || "");
  return '<div class="sent"><b>' + esc(d.title) + "</b>" + (d.lines || []).map((l) => "<p>" + esc(l) + "</p>").join("") + "</div>" +
    '<div class="sent" style="margin-top:10px"><b>' + (d.assistant ? "Message to send on WhatsApp" : "Your WhatsApp message") + '</b><p class="msg">' + esc(d.message) + "</p>" +
    (d.assistant ? "<ol><li>Tap Continue on WhatsApp and send the message it fills in" + (d.join ? " (" + esc(d.join) + ")" : "") + ", as it is.</li><li>Then send the message above.</li></ol>" : "") +
    '<p class="note">' + esc(d.note) + "</p></div>" +
    '<div class="actions" style="margin-top:12px">' + (ok ? '<button class="btn wa" data-href="' + esc(d.link) + '">' + icon("whatsapp") + "Continue on WhatsApp</button>" : "") + '<button class="btn" data-view="menu">← Menu</button>' + contactButton() + "</div>";
}
function visitsView() {
  const d = state.data.visits || { locations: [] };
  const tour = opt("tour"), pass = opt("daypass");
  const rows = (d.locations || []).map((l) =>
    '<div class="it"><div class="nm"><b>' + esc(l.name) + "</b></div>" + (l.address ? '<div class="bl">' + esc(l.address) + "</div>" : "") +
    '<div class="bl">' + (l.tours ? "Tours: " + esc(l.tourHours || "on request") : "No tours at this location") + "</div>" +
    '<div class="bl">' + (l.dayPass ? "Day pass: " + esc(l.rate || "the business confirms the price") + (l.includes ? " · " + esc(l.includes) : "") : "No day pass at this location") + "</div>" +
    ((l.tours && tour) || (l.dayPass && pass) ? '<div class="acts">' + (l.tours && tour ? '<button class="btn go" data-vgo="tour" data-loc="' + esc(l.name) + '">' + esc(tour.title) + "</button>" : "") +
      (l.dayPass && pass ? '<button class="btn" data-vgo="daypass" data-loc="' + esc(l.name) + '">' + esc(pass.title) + "</button>" : "") + "</div>" : "") + "</div>").join("");
  return top("Tours and day passes") + (d.sample ? '<div class="note" style="margin-top:6px">Sample data, not a real business.</div>' : "") +
    '<div class="list" style="margin-top:10px">' + (rows || '<div class="empty">No locations are published.</div>') + "</div>" +
    '<div class="note">As published by ' + esc(d.business || "the business") + ". The business confirms every tour and day pass; nothing is booked or paid here.</div>" + links("");
}

// ---- The rental concierge (version 0.48.0, vacation rentals; concierge.ts) ----
// Explore the area (the host's picks by category, saved to My trip), Area guide & what's on (topics with questions
// for the chat), House guide (per home), Which home fits, Plan my stay (then Check availability & book) and
// Continue on WhatsApp. On a computer a pick or a topic opens in a panel beside the list (the .fly sheet); on a phone
// it opens on its own screen. Questions go to the chat, where the answer is the assistant's, not the host's.
const conc = () => p().concierge || null;
const chatWhere = () => (curMode() === "fullscreen" ? "in the chat beside the card" : "in the chat below the card");
const wideNow = () => window.innerWidth >= 640 && !splitOn();
const tripList = () => state.trip || (state.trip = []);
const inTrip = (name) => tripList().indexOf(name) >= 0;
function toggleTrip(name) { const t = tripList(), i = t.indexOf(name); if (i >= 0) t.splice(i, 1); else t.push(name); save(); render(); }
const possOf = (n) => (/s$/i.test(n) ? n + "’" : n + "’s");
// 0.65.0 (industryNouns): the industry's words for the host, a home, the homes and the house guide (concierge.ts wordsOf), else the rentals' own.
const cw = () => p().nouns || { host: "host", home: "home", homes: "homes", houseGuide: "house guide" };
const capw = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);
const hostName = (d) => (d && d.business) || p().businessName || p().title || "the " + cw().host;
const pickQ = (x, d) => "Tell me more about " + x.name + (x.address ? " (" + x.address + ")" : "") + " near " + hostName(d) + ": what to expect, what to order or do, how busy it gets and anything worth knowing before going. You may use what you know and search the web; tell me which parts are not from " + possOf(hostName(d)) + " own picks.";
const gfTag = (g) => '<span class="ctag">' + esc({ kids: "Kids", dogs: "Dogs", rainy: "Rainy day", couples: "Couples", groups: "Groups", sunset: "Sunset", free: "Free" }[g] || g) + "</span>";
function pickBody(x, d, full) {
  // 0.149.0 (stayTrip): short labels of its own, and only the host's own note is a quote.
  const trip = x.note !== undefined;
  return (x.image ? '<img class="cimg" src="' + esc(x.image) + '" alt="">' : "") +
    '<div class="ctags"><span class="ccat">' + esc(x.categoryLabel) + "</span>" + (x.distance ? '<span class="ctag">' + esc(x.distance) + "</span>" : "") + (x.price ? '<span class="ctag">' + esc(x.price) + "</span>" : "") + (x.goodFor || []).map(gfTag).join("") +
    (trip ? (x.adultsOnly ? '<span class="ctag">Adults only</span>' : "") + (x.hoursThere ? '<span class="ctag">' + esc(x.hoursThere + " " + tr(x.hoursThere === 1 ? "hour" : "hours")) + "</span>" : "") + (x.tags || []).map((t) => '<span class="ctag">' + esc(t) + "</span>").join("") : "") + "</div>" +
    (x.why ? (trip ? '<p class="cwhy" style="font-style:normal">' + esc(x.why) + "</p>" : '<p class="cwhy">“' + esc(x.why) + '”</p>') : "") + (trip && x.note ? '<p class="cwhy">“' + esc(x.note) + '”</p>' : "") +
    (full && x.bestTime ? '<div class="qlabel" style="margin-top:10px">Best time</div><div class="bl">' + esc(x.bestTime) + "</div>" : "") +
    (full && x.hours ? '<div class="qlabel" style="margin-top:10px">Hours</div><div class="bl">' + esc(x.hours) + " · check before you go</div>" : "") +
    (full && x.address ? '<div class="qlabel" style="margin-top:10px">Address</div><div class="bl">' + esc(x.address) + "</div>" : "") +
    (x.offer ? '<div class="coffer"><b>' + (x.offerDirect ? "Book-direct perk" : "Guest offer") + "</b> " + esc(x.offer) + (x.offerUrl ? ' <button class="link" data-href="' + esc(x.offerUrl) + '">Claim</button>' : "") + "</div>" : "");
}
function pickActs(x, d, inSheet) {
  return '<div class="acts">' +
    '<button class="btn' + (inTrip(x.name) ? " on" : " go") + '" data-tsave="' + esc(x.name) + '">' + (inTrip(x.name) ? "✓ Saved" : "♡ Save to my trip") + "</button>" +
    (x.mapsUrl ? '<button class="btn" data-href="' + esc(x.mapsUrl) + '">Directions</button>' : "") +
    (x.bookUrl ? '<button class="btn" data-href="' + esc(x.bookUrl) + '">Reserve</button>' : "") +
    (x.website ? '<button class="btn" data-href="' + esc(x.website) + '">Website</button>' : "") +
    (inSheet ? "" : '<button class="btn" data-cpick="' + esc(x.id) + '">' + (wideNow() ? "More" : "Details") + "</button>") + "</div>";
}
function pickSheet(x, d) {
  return '<div class="fly" data-act="cflyx"><div class="sheet" role="dialog" aria-label="' + esc(x.name) + '">' +
    '<div class="bar-top"><span class="kd">' + esc(possOf(hostName(d))) + " pick</span><button class=\"link\" data-act=\"cflyx\">Close ✕</button></div>" +
    '<div class="enm" style="font-size:18px;font-weight:700;margin-top:10px">' + esc(x.name) + "</div>" + pickBody(x, d, true) + pickActs(x, d, true) +
    '<button class="primary morebtn" data-own="1" data-ask="' + esc(pickQ(x, d)) + '">Ask ' + esc(AI()) + " about it</button>" +
    '<div class="note">The answer comes ' + chatWhere() + ', from ' + esc(AI()) + ", not from " + esc(hostName(d)) + ".</div></div></div>";
}
function placesView() {
  const d = state.data.places || { items: [], categories: [] }, o = opt("explore");
  const items = d.items || [];
  const open = items.find((x) => x.id === state.cpick);
  if (open && !wideNow()) return top(open.name) + '<div class="it">' + pickBody(open, d, true) + pickActs(open, d, true) + "</div>" +
    '<div class="actions" style="margin-top:10px"><button class="btn" data-own="1" data-ask="' + esc(pickQ(open, d)) + '">Ask ' + esc(AI()) + ' about it</button><button class="btn" data-cpick="">← All picks</button></div>';
  const cats = '<div class="qs">' + chip("All", "data-ccat", "", !d.category) + (d.categories || []).map((c) => chip(esc(c.icon + " " + c.label), "data-ccat", c.id, d.category === c.id)).join("") + "</div>";
  const gf = (d.goodForAll || []).length ? '<div class="qs">' + (d.goodForAll || []).map((g) => chip(esc(g.label), "data-cgf", g.id, d.goodFor === g.id)).join("") + "</div>" : "";
  const rows = items.map((x) => '<div class="it cpick"><div class="nm"><b>' + esc(x.name) + "</b></div>" + pickBody(x, d, false) + pickActs(x, d, false) + "</div>").join("");
  return top(o ? o.title : "Explore the area") + cats + gf +
    (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    '<div class="list" style="margin-top:10px">' + (rows || '<div class="empty">No picks match.</div>') + "</div>" + tripBar() +
    '<div class="note">' + esc(possOf(hostName(d))) + " own recommendations. Opening hours change: check before you go.</div>" +
    (open && wideNow() ? pickSheet(open, d) : "");
}
function tripBar() {
  const t = tripList(), c = conc() || {};
  if (!t.length) return "";
  return '<div class="ctrip"><b>My trip · ' + t.length + " saved</b><span>" + t.map(esc).join(", ") + "</span>" +
    '<div class="acts">' + (opt("plan") ? '<button class="btn go" data-cgo="plan">Plan my stay with these</button>' : "") +
    (c.whatsapp ? '<button class="btn wa" data-act="ctrip">' + icon("whatsapp") + "Continue on WhatsApp</button>" : "") + '<button class="link" data-act="cclear">Clear</button></div></div>';
}
function areaSheet(t, d) {
  return '<div class="fly" data-act="cflyx"><div class="sheet" role="dialog" aria-label="' + esc(t.title) + '">' +
    '<div class="bar-top"><span class="kd">' + esc(t.label) + '</span><button class="link" data-act="cflyx">Close ✕</button></div>' + areaBody(t, d, true) + "</div></div>";
}
function areaBody(t, d, sheet) {
  return (t.image ? '<img class="cimg" src="' + esc(t.image) + '" alt="">' : "") + '<div class="enm" style="font-size:17px;font-weight:700;margin-top:8px">' + esc(t.title) + "</div>" +
    '<p class="cwhy" style="font-style:normal">' + esc(t.text) + "</p>" +
    (t.mapUrl ? '<div class="actions"><button class="btn go" data-href="' + esc(t.mapUrl) + '">Open the map</button></div>' : "") +
    ((t.questions || []).length ? '<div class="qlabel" style="margin-top:12px">Ask ' + esc(AI()) + "</div>" + t.questions.map((q) => '<button class="cq" data-own="1" data-ask="' + esc(q) + '">' + esc(q) + " →</button>").join("") +
      '<div class="note">The answer comes ' + chatWhere() + ', from ' + esc(AI()) + ", not from " + esc(hostName(d)) + ".</div>" : "");
}
function areaView() {
  const d = state.data.area || { topics: [], events: [] }, o = opt("area");
  const open = (d.topics || []).find((t) => t.topic + "|" + t.title === state.ctopic);
  if (open && !wideNow()) return top(open.label) + '<div class="it">' + areaBody(open, d, false) + '</div><div class="actions" style="margin-top:10px"><button class="btn" data-ctopic="">← Area guide</button></div>';
  // 0.136.0 (areaPictures): a topic's picture at the top of its tile; before, only inside the opened topic.
  const tiles = (d.topics || []).map((t) => '<button class="ctile" data-ctopic="' + esc(t.topic + "|" + t.title) + '">' + (d.tileImages && t.image ? '<img class="ctimg" src="' + esc(t.image) + '" alt="" loading="lazy">' : "") + '<small>' + esc(t.label) + "</small><b>" + esc(t.title) + "</b><span>" + esc(t.text.slice(0, 90)) + (t.text.length > 90 ? "…" : "") + "</span></button>").join("");
  const ev = (d.events || []).map((e) => '<div class="it"><div class="nm"><b>' + esc(e.name) + '</b></div><div class="bl">' + esc(e.when) + (e.place ? " · " + esc(e.place) : "") + "</div>" + (e.description ? '<div class="bl">' + esc(e.description) + "</div>" : "") +
    '<div class="acts">' + (e.url ? '<button class="btn go" data-href="' + esc(e.url) + '">Its page</button>' : "") + '<button class="btn" data-own="1" data-ask="' + esc("Tell me more about " + e.name + " (" + e.when + (e.place ? ", " + e.place : "") + "): what to expect, tickets and how to get there. Tell me which parts are not from " + possOf(hostName(d)) + " list.") + '">Ask ' + esc(AI()) + "</button></div></div>").join("");
  // 0.152.0 (areaEventsSection): no What's on section when the business lists no events, and the empty text only
  // after a search by date (d.start or d.end); the first load, the next four months, shows nothing when it is empty.
  const evSection = !d.eventsSection || d.hasEvents;
  const empty = d.eventsSection && !d.start && !d.end ? "" : '<div class="empty">No events listed for these dates.</div>';
  return top(o ? o.title : "Area guide") + '<div class="cgrid">' + tiles + "</div>" + (evSection ?
    '<div class="bar-top" style="margin-top:16px"><h3 style="font-size:15px">What&rsquo;s on · ' + esc(d.range || "") + "</h3></div>" +
    // 0.142.0 (areaDateChecks): neither date before today (min on both inputs), and the range is checked before the search.
    '<div class="row">' + field("cstart", "From", { type: "date", min: d.checkDates ? isoDay(new Date()) : "" }) + field("cend", "To", { type: "date", min: d.checkDates ? isoDay(new Date()) : "" }) + '</div><div class="actions" style="margin-top:6px"><button class="btn" data-act="cevents">Show events for these dates</button></div>' + (d.checkDates ? errLine() : "") +
    '<div class="list" style="margin-top:10px">' + (ev || empty) + "</div>" : "") +
    '<div class="note">As written by ' + esc(hostName(d)) + ".</div>" + (open && wideNow() ? areaSheet(open, d) : "");
}
// 0.88.0 (menu-card.ts): the menu of dishes to read: a hotel's room service menu, a restaurant's menu. By section; a
// dish is a row with its photo beside it, where it has one, and the price at the end. Nothing is ordered here.
function dishesView() {
  const d = state.data.dishes || { items: [], sections: [] }, o = opt("dishes");
  const secs = (d.sections || []).length > 1 ? '<div class="qs">' + chip("All", "data-dsec", "", !d.section) + d.sections.map((x) => chip(esc(x), "data-dsec", x, d.section === x)).join("") + "</div>" : "";
  const find = '<div class="find"><input type="search" data-f="dq" data-enter="dfind" value="' + esc(state.f.dq || "") + '" placeholder="Search the list"><button class="btn" data-act="dfind">Search</button></div>';
  const groups = [];
  (d.items || []).forEach((x) => { let g = groups.find((y) => y.label === x.section); if (!g) groups.push(g = { label: x.section, items: [] }); g.items.push(x); });
  const row = (x) => '<div class="it drow">' + (x.image ? '<img src="' + esc(x.image) + '" alt="" loading="lazy">' : "") + '<div class="dtx"><div class="nm"><b>' + esc(x.name) + "</b>" + (x.price ? '<span class="pr">' + esc(x.price) + "</span>" : "") + "</div>" + (x.description ? '<div class="bl">' + esc(x.description) + "</div>" : "") + "</div></div>";
  const body = groups.map((g) => (g.label ? '<div class="qlabel" style="margin-top:14px">' + esc(g.label) + "</div>" : "") + '<div class="list">' + g.items.map(row).join("") + "</div>").join("");
  return top(o ? o.title : d.title || "Menu") + find + secs + (body || '<div class="empty">Nothing matches</div>') + (d.note ? '<div class="note">' + esc(d.note) + "</div>" : "") + links("");
}
// 0.97.0 (meal-plan.ts): Plan a meal. A short form (how many, the budget, vegetarians, words to avoid), then the plan
// course by course from the restaurant's own dishes and prices: each dish with its photo, how many, the price and the
// line total, then the total and the amount per person. Send with my reservation opens the reservation form with the
// plan in its special requests; Change asks the assistant for another dish. Nothing is ordered or reserved here.
const MEAL_ASK = "Help me plan a meal at {business}: ask me how many we are, any diets or foods to avoid, and our budget per person, then suggest a menu course by course from the published menu.";
function mealFormView() {
  const o = opt("mealplan");
  return '<div class="form">' + top(o ? o.title : "Plan a meal") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    '<div class="row">' + field("mpguests", "Guests", { type: "number", min: 1, placeholder: "4" }) + field("mpbudget", "Budget per person", { type: "number", optional: true, placeholder: "30" }) + "</div>" +
    '<div class="row">' + field("mpveg", "Vegetarians", { type: "number", optional: true, placeholder: "0" }) + field("mpavoid", "Words to avoid", { optional: true, placeholder: "pork, nuts" }) + "</div>" +
    errLine() + '<div class="actions">' + primary("Plan the meal", "mplan") + "</div>" +
    '<div class="note">Only the restaurant&rsquo;s published dishes and prices. Nothing is ordered or reserved.</div></div>';
}
function mealPlanView() {
  const d = state.data.mealPlan || { courses: [] }, o = opt("mealplan");
  const line = (x) => '<div class="it drow">' + (x.image ? '<img src="' + esc(x.image) + '" alt="" loading="lazy">' : "") +
    '<div class="dtx"><div class="nm"><b>' + esc(x.name) + ' <span class="mpq">×' + esc(String(x.quantity)) + "</span></b>" + '<span class="pr">' + esc(x.total || tr("Price on request")) + "</span></div>" +
    '<div class="bl">' + [x.unit ? esc(x.unit) + " " + esc(tr("each")) : "", x.who ? esc(x.who) : "", (x.incl || []).length ? esc(tr("including")) + " " + esc(x.incl.join(", ")) : ""].filter(Boolean).join(" · ") + "</div>" +
    (x.unmarked ? '<div class="bl mpwarn">' + esc(tr("Not marked for this diet on the menu: ask the restaurant.")) + "</div>" : "") + "</div></div>";
  const courses = (d.courses || []).map((c, i) => '<div class="mphead"><div class="qlabel">' + esc(c.label) + "</div>" + (c.lines.length ? '<button class="link" data-mpswap="' + i + '">Change</button>' : "") + "</div>" +
    '<div class="list">' + (c.lines.length ? c.lines.map(line).join("") : '<div class="empty">' + esc(tr("Nothing in this course fits.")) + "</div>") + "</div>" +
    ((c.missing || []).length && c.lines.length ? '<div class="note">' + esc(tr("Nothing in this course fits:")) + " " + esc(c.missing.join(", ")) + "</div>" : "")).join("");
  const totals = '<div class="mptot"><div><span>Total</span><b>' + esc(d.total || "") + "</b></div><div><span>Per person</span><b>" + esc(d.perPerson || "") + "</b></div></div>";
  const notes = [
    (d.unpriced || []).length ? esc(tr("Not in the total (price on request):")) + " " + esc(d.unpriced.join(", ")) : "",
    d.over ? esc(tr("Over the budget per person by")) + " " + esc(d.over) : "",
    (d.dropped || []).length ? esc(tr("Left out to stay within the budget:")) + " " + esc(d.dropped.join(", ")) : "",
    (d.notFound || []).length ? esc(tr("Not on the menu:")) + " " + esc(d.notFound.join(", ")) : "",
  ].filter(Boolean).map((t) => '<div class="note">' + t + "</div>").join("");
  const rf = cform("make_reservation");
  const acts = '<div class="actions" style="margin-top:12px">' + (rf && inCard() ? '<button class="btn go" data-act="mpreserve">Send with my reservation</button>' : "") + '<button class="btn" data-act="mpchange">Change a course</button></div>';
  return top(o ? o.title : "Plan a meal") + (d.party ? '<div class="hint">' + esc(d.party) + "</div>" : "") + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    courses + totals + notes + acts +
    '<div class="note">A suggestion from the restaurant&rsquo;s published menu. Nothing is ordered or reserved; the restaurant confirms allergens and diets.</div>';
}
// 0.104.0: the guest's booking code, for the searches after the guide opened. Kept here only: never in the card's saved state.
let houseCode = "";
const houseArgs = (a) => clean(Object.assign(a, { code: houseCode || undefined }));
function houseView() {
  const d = state.data.house || { items: [], homes: [] }, o = opt("house");
  // 0.104.0: where the host gives booking codes, the guide opens with the guest's code, on the home they booked.
  if (d.locked) {
    const said = d.problem === "wrong" ? "That code was not found. Check it and try again." : d.problem === "later" ? "Codes cannot be checked just now. Try again later." : "";
    return '<div class="form">' + top(o ? o.title : capw(cw().houseGuide)) + '<div class="hint">Enter the booking code you were given. The guide opens for the place you booked.</div>' +
      field("hcode", "Your booking code", { placeholder: "e.g. SEABROOK-4821" }) + (state.error || !said ? errLine() : '<div class="err">' + said + "</div>") +
      '<div class="actions">' + primary("Open the guide", "hcode") + "</div>" +
      '<div class="note">Your code is in the confirmation you received. It opens only the guide of your own booking.</div></div>';
  }
  const homes = d.opened && (d.homes || []).length === 1 ? '<div class="qlabel">' + esc(d.homes[0].name) + "</div>" : (d.homes || []).length > 1 ? '<div class="qlabel">Your ' + esc(cw().home) + '</div><div class="qs" style="margin-top:0">' + chip("All " + esc(cw().homes), "data-chome", "", !d.home) + d.homes.map((h) => chip(esc(h.name), "data-chome", h.id, d.home === h.id)).join("") + "</div>" : "";
  const find = '<div class="find"><input type="search" data-f="hq" data-enter="hfind" value="' + esc(state.f.hq || "") + '" placeholder="' + esc(d.placeholder || "Grill, washer, oven, Wi-Fi…") + '"><button class="btn" data-act="hfind">Search</button></div>';
  const groups = [];
  (d.items || []).forEach((x) => { let g = groups.find((y) => y.label === x.topicLabel); if (!g) groups.push(g = { label: x.topicLabel, items: [] }); g.items.push(x); });
  // 0.86.0: a short guide is shown open, so it reads as a page; a long one stays folded.
  const open = d.cards && (d.items || []).length <= 12 ? " open" : "";
  const plain = (x) => '<details class="chouse"' + open + '><summary><b>' + esc(x.title) + "</b>" + (x.homes.length ? "<small>" + esc(x.homes.join(", ")) + "</small>" : "") + "</summary>" + (x.image ? '<img class="cimg" src="' + esc(x.image) + '" alt="">' : "") + "<p>" + esc(x.text) + "</p></details>";
  // 0.86.0 (d.cards): an entry with a photo is a picture card, and a section opens with its own photo when it has one.
  const pic = (x) => '<div class="gcard"><img src="' + esc(x.image) + '" alt="" loading="lazy"><div class="gbody"><b>' + esc(x.title) + "</b>" + (x.homes.length ? "<small>" + esc(x.homes.join(", ")) + "</small>" : "") + "<p>" + esc(x.text) + "</p></div></div>";
  const secImg = (g) => { const t = (d.topics || []).find((y) => y.label === g.label); return d.cards && t && t.image ? t.image : ""; };
  const head = (g) => secImg(g) ? '<div class="gsec"><img src="' + esc(secImg(g)) + '" alt="" loading="lazy"><span>' + esc(g.label) + "</span></div>" : '<div class="qlabel" style="margin-top:14px">' + esc(g.label) + "</div>";
  const body = groups.map((g) => head(g) + (d.cards && g.items.some((x) => x.image)
    ? '<div class="ggrid">' + g.items.map((x) => (x.image ? pic(x) : plain(x))).join("") + "</div>"
    : g.items.map(plain).join(""))).join("");
  return top(o ? o.title : capw(cw().houseGuide)) + homes + find + (body || '<div class="empty">Nothing in the ' + esc(cw().houseGuide) + ' matches. Ask the ' + esc(cw().host) + '.</div>') +
    '<div class="note">' + (d.note ? esc(d.note) : "As written by " + esc(hostName(d)) + ". Door codes and Wi-Fi passwords come from the " + esc(cw().host) + " before you arrive.") + "</div>" + links("");
}
const partyFields = () => trip1() ? guestPicker() : '<div class="row three">' + field("cadults", "Adults", { type: "number", min: 1, placeholder: "2" }) + field("ckids", "Children", { type: "number", placeholder: "0" }) + field("cdogs", "Dogs", { type: "number", placeholder: "0" }) + "</div>";
const party = () => trip1() ? guests() : clean({ adults: Math.max(1, Math.floor(num("cadults") || 2)), children: Math.floor(num("ckids") || 0) || undefined, dogs: Math.floor(num("cdogs") || 0) || undefined });
const INTERESTS = [["beaches", "Beaches"], ["food", "Food"], ["nature", "Nature & wildlife"], ["golf", "Golf"], ["tennis", "Tennis"], ["shopping", "Shopping"], ["history", "History"], ["day-trips", "Day trips"], ["family-activities", "Family"], ["relax", "Relax"]];
// 0.155.0 (\`savedPicksFirst\`, concierge.savedFirst): one saved pick or several, in the card's language.
const savedNote = (n) => (conc() || {}).savedFirst ? esc(n === 1 ? tr("Your saved pick is planned first.") : fill("Your {n} saved picks are planned first.", { n: n })) : "Your " + n + " saved picks are planned first.";
function planFormView() {
  const o = opt("plan"), ints = (state.f.cints || "").split(",").filter(Boolean), pace = state.f.cpace || "balanced";
  return '<div class="form">' + top(o ? o.title : "Plan my stay") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    '<div class="row">' + field("start", "Arrive", { type: "date" }) + field("end", "Leave", { type: "date" }) + '</div><div class="qs">' + whenChips() + "</div>" + partyFields() + (trip1() && trip1().homes.length ? stayAtField() : "") +
    '<div class="qlabel">What do you enjoy?</div><div class="qs" style="margin-top:0">' + INTERESTS.map((i) => chip(esc(i[1]), "data-cint", i[0], ints.indexOf(i[0]) >= 0)).join("") + "</div>" +
    '<div class="qlabel">Pace</div><div class="qs" style="margin-top:0">' + [["relaxed", "Relaxed"], ["balanced", "Balanced"], ["packed", "Packed"]].map((x) => chip(x[1], "data-cpace", x[0], pace === x[0])).join("") + "</div>" +
    (tripList().length ? '<div class="note">' + savedNote(tripList().length) + "</div>" : "") + errLine() +
    '<div class="actions">' + primary("Plan my stay", "cplan") + "</div></div>";
}
function planView() {
  const d = state.data.plan || { days: [], homes: [] };
  if (trip1() && d.where) return tripPlanView();
  const day = (x) => '<div class="cday"><div class="cdh">' + esc(x.label) + "</div>" + x.items.map((i) =>
    '<div class="cslot"><small>' + esc(i.part) + "</small><div>" + (i.place ? '<b>' + esc(i.place.name) + "</b>" + (i.place.distance ? " <span>" + esc(i.place.distance) + "</span>" : "") + (i.place.why ? '<p>' + esc(i.place.why) + "</p>" : "") : "") + (i.note ? '<p class="cnote">' + esc(i.note) + "</p>" : "") +
      (i.place ? '<div class="acts">' + '<button class="link" data-tsave="' + esc(i.place.name) + '">' + (inTrip(i.place.name) || i.saved ? "✓ Saved" : "♡ Save") + "</button>" + (i.place.mapsUrl ? '<button class="link" data-href="' + esc(i.place.mapsUrl) + '">Directions</button>' : "") + '<button class="link" data-own="1" data-ask="' + esc(pickQ(i.place, d)) + '">Ask ' + esc(AI()) + "</button></div>" : "") + "</div></div>").join("") +
    (x.events || []).map((e) => '<div class="cslot cev"><small>On</small><div><b>' + esc(e.name) + "</b>" + (e.place ? " <span>" + esc(e.place) + "</span>" : "") + (e.url ? ' <button class="link" data-href="' + esc(e.url) + '">Its page</button>' : "") + "</div></div>").join("") + "</div>";
  const homes = (d.homes || []).map((h) => '<div class="it"><div class="nm"><b>' + esc(h.name) + "</b><b>" + esc(h.total) + '</b></div><div class="bl">' + esc(h.nights + " nights · " + h.nightly + " a night on average") + (h.capacity ? " · sleeps " + h.capacity : "") + "</div>" +
    '<div class="acts"><button class="btn go" data-cbook="' + esc(h.id) + '">Check availability & book</button></div></div>').join("");
  return top("Your stay · " + (d.party ? d.party.text : "")) + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    '<div class="note" style="margin-top:4px">Built from ' + esc(possOf(hostName(d))) + " own picks. Weather and anything else " + esc(AI()) + " adds is its own.</div>" +
    (d.days || []).map(day).join("") + (d.truncated ? '<div class="note">The plan shows the first days of your stay.</div>' : "") +
    ((d.rainy || []).length ? '<div class="ctrip"><b>If it rains</b><span>' + d.rainy.map((x) => esc(x.name)).join(", ") + "</span></div>" : "") +
    ((d.offers || []).length ? '<div class="qlabel" style="margin-top:14px">Guest offers</div>' + d.offers.map((x) => '<div class="coffer"><b>' + esc(x.name) + (x.offerDirect ? " · book-direct perk" : "") + "</b> " + esc(x.offer) + "</div>").join("") : "") +
    '<div class="qlabel" style="margin-top:16px">' + esc(capw(cw().homes)) + ' for your dates</div><div class="list">' + (homes || '<div class="empty">No ' + esc(cw().home) + ' fits this group on those dates. Try other dates.</div>') + "</div>" +
    '<div class="note">Prices from the published rates, ' + esc(d.tax || "") + ". The availability check confirms the dates and the price; nothing is booked until you book.</div>" +
    '<div class="actions" style="margin-top:12px"><button class="btn" data-own="1" data-ask="' + esc("Looking at my plan for " + hostName(d) + " (" + d.start + " to " + d.end + "): what is the weather usually like then, and what should we pack? Say which parts are yours and not the " + cw().host + "'s.") + '">Ask ' + esc(AI()) + " about the weather</button>" +
    ((conc() || {}).whatsapp ? '<button class="btn wa" data-act="ctrip">' + icon("whatsapp") + "Continue on WhatsApp</button>" : "") + '<button class="btn" data-view="planform">Change the plan</button></div>';
}
function matchFormView() {
  const o = opt("match");
  return '<div class="form">' + top(o ? o.title : "Which " + cw().home + " fits?") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" + partyFields() +
    field("cneeds", "What matters to you", { type: "textarea", placeholder: "Near the beach, a pool table, bunk beds for the kids…" }) +
    '<div class="row">' + field("start", "Arrive", { type: "date", optional: true }) + field("end", "Leave", { type: "date", optional: true }) + "</div>" + errLine() +
    '<div class="actions">' + primary("Find my " + cw().home, "cmatch") + "</div></div>";
}
function matchView() {
  const d = state.data.match || { homes: [] };
  if (trip1()) return tripMatchView();
  const rows = (d.homes || []).map((h, i) => '<div class="it' + (h.fits ? "" : " dim") + '"><div class="nm"><b>' + (h.fits && i === 0 ? "★ " : "") + esc(h.name) + "</b><b>" + esc(h.total || "from " + h.nightly) + "</b></div>" +
    (h.description ? '<div class="bl">' + esc(h.description) + "</div>" : "") + '<div class="ctags">' + (h.why || []).map((w) => '<span class="ctag">' + esc(w) + "</span>").join("") + "</div>" +
    (h.fits ? '<div class="acts"><button class="btn go" data-cbook="' + esc(h.id) + '">Check availability & book</button>' + (opt("plan") ? '<button class="btn" data-cgo="plan" data-home="' + esc(h.id) + '">Plan my stay here</button>' : "") + "</div>" : "") + "</div>").join("");
  return top(capw(cw().homes) + " for " + ((d.party || {}).text || "your group")) + '<div class="list" style="margin-top:10px">' + rows + "</div>" +
    '<div class="note">From ' + esc(possOf(hostName(d))) + " published details and rates. The availability check confirms the dates and the price.</div>";
}
// 0.156.0 (homeDescriptions, homeListDetails): a home's listing in parts instead of one block. The description splits
// on "•" or a new line; its first lines of short "·" facts become a strip of facts (a number and its word per cell) with
// the rest of those facts as lines; the next piece (or a long paragraph's first sentence) leads and the rest folds under
// Read more, one line per piece; a web address in it is a link showing its site. Amenities are a two-column "What this
// place offers" list, six shown and the rest under Show all. Emojis show only in the strip of facts: every other line
// has a plain dot, and a description's emojis are dropped there. What the amenities already say is left out of Read
// more (unsaid). All of it is the business's own text, drawn as text.
const EMO = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator})*)\s*/u;
const URLS = /https:\/\/[^\s<>"']+/g;
const emoSplit = (s) => { const m = EMO.exec(s); return m ? { e: m[1], t: s.slice(m[0].length) } : { e: "", t: s }; };
const linkHost = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
function richLine(s) {
  const urls = (s.match(URLS) || []).map((u) => u.replace(/[.,;:)]+$/, ""));
  const text = s.replace(URLS, "").replace(/\s*[:\-–—]\s*$/, "").replace(/\s{2,}/g, " ").trim();
  return esc(text) + urls.map((u) => (text ? " " : "") + '<button class="link" data-href="' + esc(u) + '">' + esc(linkHost(u) || u) + " ↗</button>").join("");
}
// The facts strip: a number with a short word ("2 bedrooms", "sleeps 6") is a cell; other facts (an address) are lines under it.
const factCell = (x) => { const f = emoSplit(x), a = /^(\d[\d,.]*)\s+(\p{L}[\p{L} .'-]{0,15}?(?:\s*\([^()]{1,40}\))?)$/u.exec(f.t), b = /^(\p{L}[\p{L} '-]{0,15}?)\s+(\d[\d,.]*)$/u.exec(f.t); return a ? { e: f.e, v: a[1], l: a[2] } : b ? { e: f.e, v: b[2], l: b[1] } : null; };
// What the amenities already say: a part of a Read more line (split at ", " or ";" outside brackets, then at "and")
// is said already when one amenity's every word is in it and it adds at most one word of its own ("Private dock",
// "beach chairs supplied", "chase loungers at the water"). Such parts are left out from the start and the end of a
// line, never from its middle, so a sentence still reads as written; a line with nothing left is left out.
const SAID_SKIP = new Set("a an the and or with of on in at to for by from your our its it's their own each every all both there is are has have plenty lots some free included supplied provided available use premise premises".split(" "));
const saidWords = (t) => String(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !SAID_SKIP.has(w)).map((w) => (w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w));
const saidPart = (part, ams) => { const w = saidWords(part); if (!w.length) return true; return ams.some((a) => a.length && a.every((x) => w.indexOf(x) >= 0) && w.filter((x) => a.indexOf(x) < 0).length <= 1); };
function unsaid(line, ams) {
  if (!ams.length || /https:\/\//.test(line)) return line;
  const bits = []; let depth = 0, cur = "";
  for (let k = 0; k < line.length; k++) {
    const ch = line[k];
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === ";" || (ch === "," && /\s/.test(line[k + 1] || "")))) { bits.push(cur, ch); cur = ""; } else cur += ch;
  }
  bits.push(cur);
  const n = (bits.length + 1) / 2, said = [];
  for (let k = 0; k < n; k++) { const part = bits[2 * k].trim().replace(/[.!?]+$/, ""); said.push(!part || part.split(/\s+and\s+/i).every((x) => saidPart(x, ams))); }
  let from = 0, to = n - 1;
  while (from <= to && said[from]) from++;
  while (to >= from && said[to]) to--;
  if (from > to) return "";
  if (from === 0 && to === n - 1) return line;
  let out = bits[2 * from].trim();
  for (let k = from + 1; k <= to; k++) out += bits[2 * k - 1] + " " + bits[2 * k].trim();
  out = out.replace(/[.!?]+$/, "");
  const end = (line.trim().match(/[.!?]$/) || [""])[0];
  return out.charAt(0).toUpperCase() + out.slice(1) + end;
}
const dot = '<span class="ld" aria-hidden="true"></span>';
function listingBody(h) {
  let parts = String(h.description || "").split(/\s*(?:•|\n)+\s*/).map((x) => x.trim()).filter(Boolean);
  let facts = [];
  const factLine = (x) => { const f = x.split(/\s+·\s+/); return f.length > 1 && f.every((y) => y.length <= 70 && !/https:\/\//.test(y)) ? f : null; };
  while (parts.length > 1 && factLine(parts[0])) { facts = facts.concat(factLine(parts[0])); parts = parts.slice(1); }
  const one = parts.length === 1 && parts[0].length > 220 ? /^(.{40,}?[.!?])\s+(\S[\s\S]*)$/.exec(parts[0]) : null;
  if (one) parts = [one[1], one[2]];
  const cells = facts.map(factCell).filter(Boolean), lines = facts.filter((x) => !factCell(x)).map(emoSplit);
  if (h.capacity && !cells.some((c) => /sleep|guest/i.test(c.l))) cells.push({ e: "👥", v: String(h.capacity), l: "Sleeps" });
  const am = h.amenities || [], ams = am.map(saidWords);
  const lead = parts[0] ? emoSplit(parts[0]) : null, more = parts.slice(1).map((x) => unsaid(emoSplit(x).t, ams)).filter(Boolean);
  const item = (html) => "<li>" + dot + "<span>" + html + "</span></li>";
  return '<div class="ldesc">' +
    (cells.length ? '<div class="lstrip">' + cells.map((c) => '<div class="lcell"><span class="lico" aria-hidden="true">' + esc(c.e) + "</span><b>" + esc(c.v) + "</b><small>" + esc(c.l) + "</small></div>").join("") + "</div>" : "") +
    (lines.length ? '<ul class="llines">' + lines.map((x) => item(richLine(x.t))).join("") + "</ul>" : "") +
    (lead ? '<p class="llead">' + richLine(lead.t) + "</p>" : "") +
    (more.length ? '<details class="lmore"><summary>' + esc(tr("Read more")) + '</summary><ul class="llist">' + more.map((x) => item(richLine(x))).join("") + "</ul></details>" : "") +
    (am.length ? '<div class="lofh">' + esc(tr("What this place offers")) + '</div><ul class="loffers">' + am.slice(0, 6).map((a) => item(esc(a))).join("") + "</ul>" +
      (am.length > 6 ? '<details class="lall"><summary><span class="lon">' + esc(fill("Show all {n} amenities", { n: am.length })) + '</span><span class="loff">' + esc(tr("Show fewer")) + '</span></summary><ul class="loffers">' + am.slice(6).map((a) => item(esc(a))).join("") + "</ul></details>" : "") : "") + "</div>";
}
// 0.121.0 (propertyList): every home, each with its way to the booking screen.
function homesView() {
  const o = opt("homes");
  const cards = (p().homeList || []).map((h) => {
    const pic = h.image && /^https:\/\//.test(h.image) ? h.image : "";
    const chips = (h.capacity ? ['Sleeps ' + h.capacity] : []).concat(h.amenities || []).map((c) => '<span class="chip">' + esc(c) + "</span>").join("");
    return '<div class="it room' + (pic ? " pic" : "") + '">' + (pic ? '<img class="rpic" src="' + esc(pic) + '" alt="" loading="lazy" data-room-img><div class="rbody">' : "") +
      '<div class="nm"><b>' + esc(h.name) + "</b>" + (h.price ? '<span class="pr">' + esc(h.price) + "</span>" : "") + "</div>" + (h.price ? '<div class="per">a night</div>' : "") +
      (p().homeListDetails ? listingBody(h) : (h.description ? '<div class="bl">' + esc(h.description) + "</div>" : "") + (chips ? '<div class="chips">' + chips + "</div>" : "")) +
      '<div class="acts"><button class="btn go" data-hbook="' + esc(h.id) + '">Find availability & book</button></div>' + (pic ? "</div>" : "") + "</div>";
  }).join("");
  return top(o ? o.title : "All property listings") + '<div class="stay"><div class="list">' + cards + '</div><div class="note">Published rates. The availability check confirms the dates and the price.</div></div>' + links("");
}
function tripView() {
  const d = state.data.trip || {};
  const ok = /^https:\/\//.test(d.link || "");
  return top("Continue on WhatsApp") + '<div class="sent"><b>Message to send</b><p class="msg">' + esc(d.message) + "</p>" +
    (d.assistant ? "<ol><li>Tap Continue on WhatsApp and send the message it fills in" + (d.join ? " (" + esc(d.join) + ")" : "") + ", as it is.</li><li>Then send the message above.</li></ol>" : "") +
    '<p class="note">' + esc(possOf(hostName(d))) + " WhatsApp concierge takes it from there, and answers during your stay too. Nothing is sent until you send it.</p></div>" +
    '<div class="actions" style="margin-top:12px">' + (ok ? '<button class="btn wa" data-href="' + esc(d.link) + '">' + icon("whatsapp") + "Continue on WhatsApp</button>" : "") + '<button class="btn" data-view="menu">← Menu</button></div>';
}
// ---- 0.149.0 (stayTrip): one stay across Plan my stay, Which home fits, Homes and rates and the request ----
// The guests (state.party), the dates (state.f.start, state.f.end) and the home (state.f.cstay) are the card's own, kept
// in its saved state, so every screen and the request say the same. Texts with {…} are the dictionary's; the names go in after.
// 0.151.0 (bookingSystems): a home's add-ons on the business's booking site. The guest turns one on, sets how many, or
// (a pet fee) it follows the Dogs counter; Book online then opens the booking page with them already chosen. The link
// is made here from what the server sent: each chosen add-on's part, its {count} filled, joined in one parameter.
const addonCount = (r, x) => {
  if (x.pick === "dogs" && trip1()) return Math.min(guests().dogs, x.max);
  const n = ((state.addons || {})[r.id] || {})[x.id] || 0;
  return Math.max(0, Math.min(n, x.pick === "number" ? x.max : 1));
};
function addonHref(r) {
  const a = r.bookAddons;
  if (!a || !a.items) return r.bookUrl;
  const parts = a.items.map((x) => { const n = addonCount(r, x); return n > 0 ? String(x.part).split("{count}").join(String(n)) : ""; }).filter(Boolean);
  if (!parts.length) return r.bookUrl;
  try { const u = new URL(r.bookUrl); u.searchParams.set(a.param, parts.join(a.join)); return u.toString(); } catch (e) { return r.bookUrl; }
}
function addonBox(r) {
  const a = r.bookAddons;
  if (!a || !a.items || !a.items.length) return "";
  return '<div class="addons"><div class="ah">Add-ons</div>' + a.items.map((x) => {
    const n = addonCount(r, x);
    const ids = ' data-addon="' + esc(r.id) + '" data-aid="' + esc(x.id) + '"';
    const ctl = x.pick === "dogs" && trip1() ? '<span class="an">' + (n ? n + " " + (n === 1 ? "dog" : "dogs") : "Add dogs under Guests") + "</span>"
      : x.pick === "number" ? '<div class="qty"><button class="step"' + ids + ' data-by="-1"' + (n <= 0 ? " disabled" : "") + ' aria-label="Fewer">−</button><span>' + n + '</span><button class="step"' + ids + ' data-by="1"' + (n >= x.max ? " disabled" : "") + ' aria-label="More">+</button></div>'
      : '<button class="btn' + (n ? " on" : "") + '"' + ids + ' data-by="' + (n ? -1 : 1) + '" aria-pressed="' + (n ? "true" : "false") + '">' + (n ? "Added" : "Add") + "</button>";
    return '<div class="arow"><div><b>' + esc(x.name) + "</b>" + (x.note ? "<span>" + esc(x.note) + "</span>" : "") + "</div>" + ctl + "</div>";
  }).join("") + "</div>";
}
const trip1 = () => p().stayTrip || null;
const fill = (s, o) => Object.keys(o).reduce((t, k) => t.split("{" + k + "}").join(o[k]), tr(s));
// The words for a home and a host in the card's language; {name} has the English 's, {business} is the name for the other languages.
const W = () => ({ home: tr(cw().home), homes: tr(cw().homes), Homes: capw(tr(cw().homes)), host: tr(cw().host), name: possOf(hostName({})), business: hostName({}) });
const guests = () => { const g = state.party || {}; return { adults: Math.max(1, g.adults || 2), children: Math.max(0, g.children || 0), dogs: Math.max(0, g.dogs || 0) }; };
function setGuests(g) { state.party = { adults: Math.max(1, Math.floor(Number(g.adults) || 2)), children: Math.max(0, Math.floor(Number(g.children) || 0)), dogs: Math.max(0, Math.floor(Number(g.dogs) || 0)) }; state.f.guests = String(state.party.adults + state.party.children); }
const guestLine = (g, sep) => [g.adults + " " + tr(g.adults === 1 ? "adult" : "adults"), g.children ? g.children + " " + tr(g.children === 1 ? "child" : "children") : "", g.dogs ? g.dogs + " " + tr(g.dogs === 1 ? "dog" : "dogs") : ""].filter(Boolean).join(sep || " · ");
// A result that says who it is for sets the guests, unless the customer is changing them right now.
function guestsFrom(g) { if (trip1() && g && g.adults && !stayTimer) { setGuests(g); state.gErr = null; } }
function guestPicker() {
  const g = guests(), max = trip1().max || 16, people = g.adults + g.children;
  const row = (k, label, few, more, min, top) => '<div class="guest"><span>' + label + '</span><div class="qty"><button class="step" type="button" data-gp="' + k + '" data-by="-1"' + (g[k] <= min ? " disabled" : "") + ' aria-label="' + few + '">−</button>' +
    '<input class="gnum" type="text" inputmode="numeric" maxlength="2" data-gn="' + k + '" value="' + g[k] + '" aria-label="' + label + '"' + (state.gErr && state.gErr.k === k ? ' aria-invalid="true"' : "") + ">" +
    '<button class="step" type="button" data-gp="' + k + '" data-by="1"' + (g[k] >= top ? " disabled" : "") + ' aria-label="' + more + '">+</button></div></div>' + (state.gErr && state.gErr.k === k ? '<div class="err" role="alert">' + esc(state.gErr.m) + "</div>" : "");
  return '<div class="gpick">' + row("adults", "Adults", "Fewer adults", "More adults", 1, max - g.children) + row("children", "Children", "Fewer children", "More children", 0, max - g.adults) + row("dogs", "Dogs", "Fewer dogs", "More dogs", 0, 9) +
    '<div class="note gline">' + esc(guestLine(g)) + "</div>" + (people >= max ? '<div class="note">' + esc(fill("The largest {home} sleeps {n}.", Object.assign(W(), { n: max }))) + "</div>" : "") + "</div>";
}
/** A count typed or stepped: kept when it is allowed, else refused with the reason under its own row. */
function countTo(k, raw) {
  const g = guests(), n = /^\d{1,2}$/.test(String(raw).trim()) ? Number(raw) : NaN, max = trip1().max || 16;
  if (k === "adults" && !(n >= 1)) { state.gErr = { k: k, m: tr("At least one adult must be on the booking.") }; return false; }
  if (!(n >= 0)) { state.gErr = { k: k, m: tr("Enter a number.") }; return false; }
  const next = Object.assign({}, g); next[k] = n;
  if (k !== "dogs" && next.adults + next.children > max) { state.gErr = { k: k, m: fill("The largest {home} sleeps {n}.", Object.assign(W(), { n: max })) }; return false; }
  if (k === "dogs" && n > 9) { state.gErr = { k: k, m: tr("Enter a number up to 9.") }; return false; }
  state.gErr = null; setGuests(next); save(); return true;
}
const homeOf = (id) => ((trip1() || {}).homes || []).filter((h) => h.id === id)[0] || null;
const sleeps = (h) => { const g = guests(); return !h.capacity || h.capacity >= g.adults + g.children; };
/** The home the stay is at, when one is chosen that sleeps the group. */
const stayHome = () => { const h = homeOf(state.f.cstay); return h && sleeps(h) ? h : null; };
function setHome(id) { state.f.cstay = id; state.f.chome = homeOf(id) ? id : ""; }
const homeOptions = (cur) => ((trip1() || {}).homes || []).filter(sleeps).map((h) => '<option value="' + esc(h.id) + '"' + (h.id === cur ? " selected" : "") + ">" + esc(h.name) + "</option>").join("");
function stayAtField() {
  const h = stayHome(), cur = h ? h.id : state.f.cstay === "help" ? "help" : "none";
  return '<label><span>Where are you staying?</span><select data-f="cstay"><option value="none"' + (cur === "none" ? " selected" : "") + ">Not decided</option><option value=\"help\"" + (cur === "help" ? " selected" : "") + ">Help me choose</option>" + homeOptions(cur) + "</select></label>";
}
const dayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= isoDay(new Date());
const datesOk = () => dayOk(v("start")) && v("end") > v("start");
const longDay = (d) => WD[new Date(d + "T00:00:00Z").getUTCDay()] + " " + shortDay(d);
const nightsOf = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const spanText = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? Number(a.slice(8)) + "–" + shortDay(b) : shortDay(a) + " – " + shortDay(b));
// The homes, in the server's best-fit order or by price. One choice for every list.
const SORTS = [["fit", "Best fit"], ["low", "Price low to high"], ["high", "Price high to low"]];
const sortNow = () => (SORTS.some((s) => s[0] === state.f.hsort) ? state.f.hsort : "fit");
const sortChips = () => '<div class="qs hsort" role="group" aria-label="Sort">' + SORTS.map((s) => chip(s[1], "data-hsort", s[0], sortNow() === s[0])).join("") + "</div>";
const priceOf = (h) => (h.totalValue != null ? h.totalValue : h.value) || 0;
const sortHomes = (l) => (sortNow() === "fit" ? l.slice() : l.slice().sort((a, b) => (a.fits === false) - (b.fits === false) || (sortNow() === "low" ? 1 : -1) * (priceOf(a) - priceOf(b))));
const BLOCKS = { dogs: "Not available: no dogs", "dogs?": "Not available: not listed as taking dogs", dates: "Not available on these dates", size: "Too small for your group" };
function tripHomes(list, acts) {
  const best = list.filter((h) => h.fits)[0], all = sortHomes(list), shown = state.moreHomes ? all : all.slice(0, 3);
  return (list.length > 1 ? sortChips() : "") + '<div class="list">' + shown.map((h) => {
    const pic = h.image && /^https:\/\//.test(h.image) ? h.image : "";
    return '<div class="it room' + (pic ? " pic" : "") + (h.fits ? "" : " dim") + '">' + (pic ? '<img class="rpic" src="' + esc(pic) + '" alt="" loading="lazy" data-room-img><div class="rbody">' : "") +
      (best && h.id === best.id ? '<span class="bfit">Best fit</span>' : "") + '<div class="nm"><b>' + esc(h.name) + '</b><span class="pr">' + esc(h.total || h.nightly) + "</span></div>" +
      '<div class="per">' + esc([h.area, h.total ? h.nights + " " + tr(h.nights === 1 ? "night" : "nights") + " · " + h.nightly + " " + tr("a night on average") : tr("a night")].filter(Boolean).join(" · ")) + "</div>" +
      (h.reason ? '<div class="bl">' + esc(h.reason) + "</div>" : "") + (h.block ? '<div class="err">' + esc(tr(BLOCKS[h.block] || "")) + "</div>" : "") +
      (h.fits ? '<div class="acts">' + acts(h) + "</div>" : "") + (pic ? "</div>" : "") + "</div>";
  }).join("") + "</div>" + (!state.moreHomes && all.length > 3 ? '<div class="actions" style="margin-top:10px"><button class="btn" data-act="morehomes">' + esc(fill("See all {n} {homes}", Object.assign(W(), { n: all.length }))) + "</button></div>" : "");
}
const viewBtn = (h) => '<button class="btn go" data-cbook="' + esc(h.id) + '">View &amp; request</button>';
/** No home takes dogs: said once, with the two ways on. */
function dogsBox(how, list) {
  // Not one home fits, for more than one reason: said too, with the reason on each card.
  if (!how && list && list.length && !list.some((h) => h.fits)) return '<div class="ctrip" role="status"><b>' + esc(fill("None of the {homes} fits all of this.", W())) + "</b><span>" + esc(fill("The reason is on each one. Change your dates or your group, or ask the {host}.", W())) + "</span>" +
    '<div class="acts">' + (guests().dogs ? '<button class="btn go" data-act="nodogs">' + esc(fill("Show {homes} without pets", W())) + "</button>" : "") + '<button class="btn" data-view="matchform">Change</button></div></div>';
  if (!how) return "";
  const w = W();
  return '<div class="ctrip" role="status"><b>' + esc(fill(how === "no" ? "None of {name} {homes} take dogs." : "None of {name} {homes} is listed as taking dogs.", w)) + "</b><span>" + esc(fill("You can see {homes} without your dog, or ask the {host} about an exception.", w)) + "</span>" +
    '<div class="acts"><button class="btn go" data-act="nodogs">' + esc(fill("Show {homes} without pets", w)) + '</button><button class="btn" data-act="askdogs">' + esc(fill("Ask the {host}", w)) + "</button></div></div>";
}
function runPlan() {
  const o = opt("plan"), h = stayHome();
  run(o && o.tool, Object.assign(clean({ start: v("start"), end: v("end"), pace: state.f.cpace || "", home: h ? h.id : "", interests: (state.f.cints || "").split(",").filter(Boolean), picks: tripList().slice() }), guests()), (o && o.example) || "");
}
function runMatch(needs) {
  const o = opt("match");
  run(o && o.tool, Object.assign(clean({ needs: needs, start: datesOk() ? v("start") : "", end: datesOk() ? v("end") : "" }), guests()), (o && o.example) || "");
}
function runStay() {
  const lk = opt("lookup");
  run(lk && lk.tool, Object.assign(clean({ rooms: 1, start: datesOk() ? v("start") : "", end: datesOk() ? v("end") : "" }), guests()), (lk && lk.example) || "");
}
function tripPlanView() {
  const d = state.data.plan, w = d.where, h = w.home;
  const place = (i) => '<b>' + esc(i.place.name) + "</b>" + (i.place.distance ? " <span>" + esc(i.place.distance) + "</span>" : "") + (i.place.why ? "<p>" + esc(i.place.why) + "</p>" : "") + (i.place.note ? "<p>“" + esc(i.place.note) + "”</p>" : "");
  const day = (x) => '<div class="cday"><div class="cdh">' + esc(x.label) + "</div>" + x.items.map((i) => '<div class="cslot"><small>' + esc(i.part) + "</small><div>" + (i.place ? place(i) : "") + (i.note ? '<p class="cnote">' + esc(i.note) + "</p>" : "") +
    (i.place ? '<div class="acts"><button class="link" data-tsave="' + esc(i.place.name) + '">' + (inTrip(i.place.name) || i.saved ? "✓ Saved" : "♡ Save") + "</button>" + (i.place.mapsUrl ? '<button class="link" data-href="' + esc(i.place.mapsUrl) + '">Directions</button>' : "") + '<button class="link" data-own="1" data-ask="' + esc(pickQ(i.place, d)) + '">Ask ' + esc(AI()) + "</button></div>" : "") + "</div></div>").join("") +
    (x.events || []).map((e) => '<div class="cslot cev"><small>On</small><div><b>' + esc(e.name) + "</b>" + (e.place ? " <span>" + esc(e.place) + "</span>" : "") + (e.url ? ' <button class="link" data-href="' + esc(e.url) + '">Its page</button>' : "") + "</div></div>").join("") + "</div>";
  const who = guestLine(d.party, ", ");
  const at = '<div class="form planat"><label><span>Where are you staying?</span><select data-planat><option value="none">Not decided</option>' + homeOptions(h ? h.id : "") + "</select></label></div>";
  const head = h ? (h.fits ? "" : '<div class="err" role="alert">' + esc(h.name + ": " + tr(BLOCKS[h.block] || "")) + "</div>")
    : '<div class="ctrip"><b>' + esc(fill(w.measured ? "Pick a {home} to get exact distances" : "Pick a {home} to plan your stay from it", W())) + "</b></div>";
  const go = h && h.fits ? '<div class="actions" style="margin-top:14px"><button class="primary" data-act="planreq">' + esc(fill(trip1().direct && opt("request") ? "Request {home} for {dates}" : "Book {home} for {dates}", { home: h.name, dates: spanText(d.start, d.end) })) + "</button></div>" : "";
  return top((h ? fill("Your stay at {home}", { home: h.name }) : tr("Your stay")) + " · " + who) + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") + at + head +
    '<div class="note" style="margin-top:4px">Built from ' + esc(possOf(hostName(d))) + " own picks. Weather and anything else " + esc(AI()) + " adds is its own.</div>" +
    (h && w.exact ? '<div class="note" style="margin-top:4px">' + esc(fill("Distances from {home} are in a straight line.", { home: h.name })) + "</div>" : "") +
    (d.days || []).map(day).join("") + (d.truncated ? '<div class="note">The plan shows the first days of your stay.</div>' : "") + go +
    ((d.rainy || []).length ? '<div class="ctrip"><b>If it rains</b><span>' + d.rainy.map((x) => esc(x.name)).join(", ") + "</span></div>" : "") +
    ((d.offers || []).length ? '<div class="qlabel" style="margin-top:14px">Guest offers</div>' + d.offers.map((x) => '<div class="coffer"><b>' + esc(x.name) + (x.offerDirect ? " · book-direct perk" : "") + "</b> " + esc(x.offer) + "</div>").join("") : "") +
    '<h4 class="hfit">' + esc(fill("{Homes} that fit your group", W())) + '</h4><div class="note" style="margin:0 0 8px">' + esc(fill("Prices from published rates; the {host} confirms availability.", W())) + "</div>" +
    (w.dogsTaken ? dogsBox(w.dogsTaken) : (d.homes || []).length ? tripHomes(d.homes, (x) => viewBtn(x) + (h && h.id === x.id ? "" : '<button class="btn" data-planhome="' + esc(x.id) + '">Plan from here</button>')) : '<div class="empty">No ' + esc(cw().home) + " fits this group on those dates. Try other dates.</div>") +
    '<div class="actions" style="margin-top:12px"><button class="btn" data-own="1" data-ask="' + esc("Looking at my plan for " + hostName(d) + " (" + d.start + " to " + d.end + "): what is the weather usually like then, and what should we pack? Say which parts are yours and not the " + cw().host + "'s.") + '">Ask ' + esc(AI()) + " about the weather</button>" +
    ((conc() || {}).whatsapp ? '<button class="btn wa" data-act="ctrip">' + icon("whatsapp") + "Continue on WhatsApp</button>" : "") + '<button class="btn" data-view="planform">Change the plan</button></div>';
}
function tripMatchView() {
  const d = state.data.match;
  return top(state.choosing ? fill("Choose your {home}", W()) : W().Homes + " · " + guestLine(d.party)) + dogsBox(d.dogsTaken, d.homes) +
    tripHomes(d.homes || [], (h) => (state.choosing ? '<button class="btn go" data-planhome="' + esc(h.id) + '">Plan from here</button><button class="btn" data-cbook="' + esc(h.id) + '">View &amp; request</button>' : viewBtn(h) + (opt("plan") ? '<button class="btn" data-planhome="' + esc(h.id) + '">Plan my stay here</button>' : ""))) +
    '<div class="note">From ' + esc(possOf(hostName(d))) + " published details and rates. The availability check confirms the dates and the price.</div>";
}
// The request: the stay as chosen, the guest's details with every problem shown at once, and the plan if they share it.
function planText() {
  const d = state.data.plan, same = d && d.start === v("start") && d.end === v("end");
  return (same ? (d.days || []).map((x) => x.label + ": " + x.items.map((i) => i.part + " " + (i.place ? i.place.name : i.note)).join("; ")) : []).concat(tripList().length ? ["Saved picks: " + tripList().join(", ")] : []).join("\n").slice(0, 2900);
}
function tripRequestView() {
  const k = state.pick, home = homeOf(k.id) || {}, g = guests(), fe = state.fe || {}, o = opt("request"), n = nightsOf(v("start"), v("end")), plan = planText();
  const pic = home.image && /^https:\/\//.test(home.image) ? home.image : "";
  const box = (key, label, x) => { const q = x || {}; return '<label><span>' + label + (q.optional ? " <small>(optional)</small>" : "") + "</span>" + (q.area ? '<textarea data-f="' + key + '">' + esc(state.f[key] || "") + "</textarea>" : '<input type="' + (q.type || "text") + '" data-f="' + key + '" value="' + esc(state.f[key] || "") + '"' + (q.auto ? ' autocomplete="' + q.auto + '"' : "") + (q.placeholder ? ' placeholder="' + esc(q.placeholder) + '"' : "") + (fe[key] ? ' aria-invalid="true"' : "") + ">") + (fe[key] ? '<div class="err" role="alert">' + esc(fe[key]) + "</div>" : "") + "</label>"; };
  return '<div class="form">' + top(o ? o.title : "Request") +
    '<div class="it room rsum' + (pic ? " pic" : "") + '">' + (pic ? '<img class="rpic" src="' + esc(pic) + '" alt="" data-room-img><div class="rbody">' : "") + '<div class="nm"><b>' + esc(k.name) + '</b><button class="link" type="button" data-cbook="' + esc(k.id) + '">Edit</button></div>' +
    '<div class="bl">' + esc(longDay(v("start")) + " – " + longDay(v("end")) + " · " + n + " " + tr(n === 1 ? "night" : "nights")) + '</div><div class="bl">' + esc(guestLine(g)) + "</div>" + (k.total ? '<div class="bl"><b>' + esc(k.total) + "</b> " + esc(k.tax || "") + "</div>" : "") + (pic ? "</div>" : "") + "</div>" +
    box("name", "Full name", { auto: "name" }) + box("email", "Email", { type: "email", auto: "email" }) + box("phone", "Phone or WhatsApp", { type: "tel", auto: "tel", optional: true, placeholder: "+1 555 010 1234" }) + box("arrival", "Arrival time", { optional: true, placeholder: "e.g. 6 pm" }) + box("notes", "Anything else?", { optional: true, area: true }) +
    (plan ? '<label class="check"><input type="checkbox" data-share' + (state.f.share === "no" ? "" : " checked") + "> <span>" + esc(fill("Share my plan and saved picks with the {host}", W())) + '</span></label><details class="note" style="margin:0"><summary>See what is shared</summary><div style="white-space:pre-line">' + esc(plan) + "</div></details>" : "") +
    (trailLines().length ? '<div class="sum trail"><div><b>Sent with your request</b>' + trailLines().map((l) => "<span>" + esc(l) + "</span>").join("") + '<button class="link" data-act="notrail">Leave these out</button></div></div>' : "") + errLine() +
    '<div class="actions">' + primary("Send request", "trsend") + '<button class="btn" data-act="unpick">Back</button></div><div class="note">' + (((state.data.availability || {}).stay || {}).payHere ? "Next, you pay on a secure Stripe page. The dates are held for 30 minutes while you pay." : "The business confirms every request itself. Nothing is booked, held or charged here.") + "</div></div>";
}
function sendTrip() {
  const e = {}, ph = v("phone");
  if (!v("name")) e.name = tr("Add your full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email"))) e.email = tr("Add a valid email, such as name@example.com.");
  if (ph && !/^\+\d[\d\s().-]{6,20}$/.test(ph)) e.phone = tr("Start with the country code, such as +1.");
  state.fe = e; state.error = "";
  const bad = Object.keys(e)[0];
  if (bad) { render(); const el = document.querySelector('#app [data-f="' + bad + '"]'); if (el) el.focus(); return; }
  const g = guests(), o = opt("request"), plan = state.f.share === "no" ? "" : planText();
  run(o && o.tool, clean({ option: state.pick.id, start: v("start"), end: v("end"), guests: g.adults + g.children, adults: g.adults, children: g.children, dogs: g.dogs, name: v("name"), email: v("email"), phone: ph, arrival_time: v("arrival"), notes: [v("notes")].concat(trailLines()).filter(Boolean).join("\n").slice(0, 1800), trip_plan: plan }), o ? o.title : "Send my request");
}
function tripSentView() {
  const s = state.data.sent, box = payBox(s), others = box ? (s.links || []).filter((l) => !s.pay || l.href !== s.pay.url) : s.links;
  state.sentRef = s.reference;
  return '<div class="sent"><b>' + esc(s.title || "Request sent") + '</b><div class="qty" style="margin:6px 0"><span>Reference</span> <strong>' + esc(s.reference) + '</strong> <button class="btn" data-copy="' + esc(s.reference) + '">' + (state.copied === s.reference ? "✓ Copied" : "Copy") + "</button></div>" + (s.lines || []).map((l) => "<p>" + esc(l) + "</p>").join("") +
    '<div class="qlabel" style="margin-top:10px">What happens next</div><p>' + esc(s.note) + "</p><p>Keep the reference to check your booking request here.</p></div>" + box + errLine() +
    '<div class="actions" style="margin-top:12px">' + (opt("status") ? '<button class="btn go" data-refstatus="' + esc(s.reference) + '">Check booking status</button>' : "") + (s.whatsapp ? '<button class="btn wa" data-href="' + esc(s.whatsapp) + '">' + icon("whatsapp") + "Message on WhatsApp</button>" : "") + linkButtons(others) + contactButton() + '<button class="btn" data-view="menu">← Menu</button></div>';
}
function copyText(t) {
  const old = () => { const a = document.createElement("textarea"); a.value = t; a.style.position = "fixed"; a.style.opacity = "0"; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) {} a.remove(); return ok; };
  const done = (ok) => { if (ok) { state.copied = t; render(); } };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => done(true), () => done(old())); else done(old());
}
function tripHandlers(on, app) {
  if (!trip1()) return;
  // On the booking screen the new count is asked for at once; on a form it waits for the form's own button.
  const changed = () => { if (state.view === "availability") { render(); stayAskSoon(); } else render(); };
  on("[data-gp]", (b) => { const k = b.dataset.gp; if (countTo(k, guests()[k] + Number(b.dataset.by))) changed(); else render(); });
  app.querySelectorAll("[data-gn]").forEach((el) => {
    el.addEventListener("focus", () => el.select());
    // Drawn again a moment later, so a tap on a button that ends the typing still reaches the button.
    el.addEventListener("change", () => { const ok = countTo(el.dataset.gn, el.value); if (!ok) el.value = guests()[el.dataset.gn]; setTimeout(() => { if (state.busy) return; if (ok) changed(); else render(); }, 200); });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } });
  });
  app.querySelectorAll("[data-planat]").forEach((el) => el.addEventListener("change", () => { const d = state.data.plan; state.f.start = d.start; state.f.end = d.end; setHome(el.value); runPlan(); }));
  app.querySelectorAll("[data-share]").forEach((el) => el.addEventListener("change", () => { state.f.share = el.checked ? "yes" : "no"; save(); }));
  on("[data-planhome]", (b) => { setHome(b.dataset.planhome); state.choosing = false; if (datesOk()) { runPlan(); return; } state.error = ""; state.view = "planform"; render(); });
  on("[data-hsort]", (b) => { state.f.hsort = b.dataset.hsort; save(); render(); });
  on('[data-act="morehomes"]', () => { state.moreHomes = true; render(); });
  on('[data-act="nodogs"]', () => { setGuests(Object.assign(guests(), { dogs: 0 })); save(); if (state.view === "availability") runStay(); else if (state.view === "plan") runPlan(); else runMatch((state.data.match || {}).needs); });
  on('[data-act="askdogs"]', () => {
    const i = state.options.findIndex((o) => o.kind === "question"), c = state.options.findIndex((o) => o.kind === "contact");
    const g = guests();
    state.f.question = "Can we bring " + (g.dogs === 1 ? "our dog" : "our " + g.dogs + " dogs") + "? We are " + guestLine(g, ", ") + (datesOk() ? ", " + v("start") + " to " + v("end") : "") + ". If that is not published, how do we ask the " + cw().host + " about an exception?";
    if (i >= 0 || c >= 0) openOption(i >= 0 ? i : c);
  });
  on('[data-act="planreq"]', () => {
    const d = state.data.plan, h = d.where.home;
    state.f.start = d.start; state.f.end = d.end; setHome(h.id);
    if (!trip1().direct || !opt("request")) { state.homePick = h.id; runStay(); return; }
    state.pick = { type: "stay", id: h.id, name: h.name, total: h.total, tax: d.tax }; state.fe = null; state.view = "request"; state.error = ""; render();
  });
  on('[data-act="cleardates"]', () => { const q = stayQ(); q.start = ""; q.end = ""; state.sqKeep = ""; state.f.start = ""; state.f.end = ""; state.homePick = ""; state.error = ""; save(); render(); });
  on('[data-act="stayretry"]', () => stayAsk());
  on('[data-act="trsend"]', sendTrip);
  on("[data-copy]", (b) => copyText(b.dataset.copy));
  on("[data-refstatus]", (b) => { const s = opt("status"); state.f.ref = b.dataset.refstatus; run(s && s.tool, { reference: b.dataset.refstatus }, "What is the status of my request " + b.dataset.refstatus + "?"); });
}
function conciergeHandlers(on, app, guard) {
  tripHandlers(on, app);
  const tool = (k) => ((conc() || {}).tool || {})[k];
  on("[data-tsave]", (b) => toggleTrip(b.dataset.tsave));
  on('[data-act="cclear"]', () => { state.trip = []; save(); render(); });
  on("[data-cpick]", (b) => { state.cpick = b.dataset.cpick || ""; render(); });
  on("[data-ctopic]", (b) => { state.ctopic = b.dataset.ctopic || ""; render(); });
  app.querySelectorAll('[data-act="cflyx"]').forEach((el) => el.addEventListener("click", (e) => { if (e.target === el) { state.cpick = ""; state.ctopic = ""; render(); } }));
  on("[data-ccat]", (b) => { const d = state.data.places || {}; state.cpick = ""; run(tool("explore"), clean({ category: b.dataset.ccat, good_for: d.goodFor }), ""); });
  on("[data-cgf]", (b) => { const d = state.data.places || {}; state.cpick = ""; run(tool("explore"), clean({ category: d.category, good_for: d.goodFor === b.dataset.cgf ? "" : b.dataset.cgf }), ""); });
  on("[data-chome]", (b) => run(tool("house"), houseArgs({ home: b.dataset.chome, query: v("hq") }), ""));
  on('[data-act="hfind"]', () => run(tool("house"), houseArgs({ home: (state.data.house || {}).home, query: v("hq") }), ""));
  on('[data-act="hcode"]', () => {
    const code = v("hcode");
    if (!code) { state.error = "Enter the code you were given."; render(); return; }
    // The code is not kept in the card's saved state.
    houseCode = code; state.f.hcode = ""; state.f.hq = "";
    run(tool("house"), houseArgs({}), "");
  });
  on('[data-act="cevents"]', () => {
    if ((state.data.area || {}).checkDates) {
      const today = isoDay(new Date());
      save();
      try {
        need(!v("cstart") || !v("cend") || v("cend") >= v("cstart"), "End date must be after the start date.");
        need((!v("cstart") || v("cstart") >= today) && (!v("cend") || v("cend") >= today), "Choose dates from today on.");
      } catch (e) { state.error = e.message; state.retry = null; render(); return; }
    }
    run(tool("area"), clean({ start: v("cstart"), end: v("cend") }), "");
  });
  on("[data-cint]", (b) => { const s = (state.f.cints || "").split(",").filter(Boolean), i = s.indexOf(b.dataset.cint); if (i >= 0) s.splice(i, 1); else s.push(b.dataset.cint); state.f.cints = s.join(","); render(); });
  on("[data-cpace]", (b) => { state.f.cpace = b.dataset.cpace; render(); });
  on("[data-cgo]", (b) => { if (b.dataset.home) setHome(b.dataset.home); state.error = ""; state.view = b.dataset.cgo === "plan" ? "planform" : "matchform"; render(); });
  on('[data-act="cplan"]', () => guard(() => {
    need(v("start") && v("end") && v("end") > v("start"), "Choose your arrival and departure dates.");
    if (trip1()) {
      need(dayOk(v("start")), "Choose dates from today on.");
      // Help me choose: the homes that fit, best first; the plan is made from the one they pick.
      state.choosing = state.f.cstay === "help" && Boolean(opt("match"));
      if (state.choosing) runMatch(""); else { setHome(stayHome() ? state.f.cstay : "none"); runPlan(); }
      return;
    }
    const o = opt("plan");
    run(o && o.tool, Object.assign(clean({ start: v("start"), end: v("end"), pace: state.f.cpace || "", home: state.f.chome || "", interests: (state.f.cints || "").split(",").filter(Boolean), picks: tripList().slice() }), party()), (o && o.example) || "");
  }));
  on('[data-act="cmatch"]', () => guard(() => {
    const o = opt("match");
    state.choosing = false;
    if (trip1()) { need(!v("start") && !v("end") || datesOk(), "Choose dates from today on, the departure after the arrival."); runMatch(v("cneeds")); return; }
    run(o && o.tool, Object.assign(clean({ needs: v("cneeds"), start: v("start"), end: v("end") }), party()), (o && o.example) || "");
  }));
  on("[data-hbook]", (b) => {
    const lk = opt("lookup"), q = state.sq || {};
    state.homePick = b.dataset.hbook;
    if (trip1()) { setHome(b.dataset.hbook); runStay(); return; }
    run(lk && lk.tool, clean({ adults: q.adults || 2, children: q.children || 0, rooms: 1, start: q.start && q.end ? q.start : "", end: q.start && q.end ? q.end : "" }), (lk && lk.example) || "");
  });
  on("[data-cbook]", (b) => {
    if (trip1()) { state.homePick = b.dataset.cbook; setHome(b.dataset.cbook); runStay(); return; }
    const lk = opt("lookup"), d = state.data.plan || state.data.match || {};
    const pa = (d.party || {});
    state.sq = { adults: pa.adults || 2, children: pa.children || 0, rooms: 1, start: d.start || v("start"), end: d.end || v("end") };
    // 0.141.0 (homeFocus): the home that was tapped goes with the dates and party, and the booking screen shows it alone.
    if (p().homeFocus) state.homePick = b.dataset.cbook;
    run(lk && lk.tool, clean({ adults: state.sq.adults, children: state.sq.children, rooms: 1, start: state.sq.start, end: state.sq.end }), (lk && lk.example) || "");
  });
  on('[data-act="ctrip"]', () => {
    const d = state.data.plan || {}, pa = trip1() ? guests() : d.party || {};
    run(tool("whatsapp"), clean({ start: d.start || v("start"), end: d.end || v("end"), adults: pa.adults, children: pa.children || undefined, dogs: pa.dogs || undefined, home: trip1() ? (stayHome() || {}).name || "" : state.f.chome || "", picks: tripList().slice() }), "I'd like to continue with the " + cw().host + " on WhatsApp.");
  });
}

// ---- Trips day by day (version 0.50.0, tour operators and DMCs; itinerary.ts) ----
// Laid out like the Visit Pass card (msg2ai-server mcp-app/src/visit.ts, the Jamaica look): a hero photo, the
// business as an eyebrow over the trip's name, then the days, each a "Day N" pill and a photo tile that opens in
// place on the day by the hour (flights, hotels, the ship, transfers, activities; Website, Directions, Ask), a price
// panel and a WhatsApp panel for the trip's contact. Without Visit Pass's discovery: there is no search or brief, the
// trip is what the business published. My trip opens a traveller's own trip with the code the business gave them.
const itin = () => p().itinerary || null;
const TKIND = { flight: "Flight", hotel: "Hotel", cruise: "Ship", transfer: "Transfer", train: "Train", activity: "Activity", meal: "Meal", guide: "Guide", note: "Note" };
const TTONE = { flight: "sky", hotel: "sun", cruise: "sea", transfer: "plain", train: "leaf", activity: "leaf", meal: "clay", guide: "sun", note: "plain" };
const tdate = (s, long) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return ""; const d = new Date(s + "T12:00:00Z"); return WD[d.getUTCDay()] + " " + d.getUTCDate() + " " + MON[d.getUTCMonth()] + (long ? " " + d.getUTCFullYear() : ""); };
const tripBiz = (d) => (d && d.business) || p().businessName || p().title || "the company";
const curTrip = () => ((state.data.itinerary || {}).trip) || null;
const tripCtx = (t, d) => "About my trip “" + t.name + "” with " + tripBiz(state.data.itinerary) + (d ? ", day " + d.day + (d.date ? " (" + tdate(d.date, true) + ")" : "") + ": " + d.title + (d.place ? " in " + d.place : "") + (d.items.length ? ". That day: " + d.items.map((x) => (x.time ? x.time + " " : "") + x.title).join("; ") : "") : t.route.length ? ", " + t.route.join(" → ") : "") + ".";
const tAsk = (q, b) => { if (p().askMore) askOwn(q, b); else ask(q); };
// 0.50.0: two layouts for trips: Plan (like the Visit Pass card, the default) and Day cards. The business picks the
// one its card opens with (tripLayout); the traveller can switch.
const tripLayout = () => state.tlay || ((itin() || {}).layout === "cards" ? "cards" : "plan");
const tsw = () => '<div class="tlsw"><span>View</span>' + chip("Plan", "data-tlay", "plan", tripLayout() === "plan") + chip("Day cards", "data-tlay", "cards", tripLayout() === "cards") + "</div>";
const tdays = (x) => (Array.isArray(x.days) ? x.days.length : x.days);
const credit = (c) => (c ? '<span class="vcred">' + esc(c) + "</span>" : "");
// A tile is too small for a credit: the trip lists every photo's credit at its end (tripCredits).
const vthumb = (img, kind) => '<div class="vthumb tone-' + (TTONE[kind] || "plain") + '">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : "") + '<span class="vti">' + icon(kind ? "t_" + kind : "plan") + "</span></div>";
// Every photo credit of a trip, once each, for photos under a licence that asks for one.
function tripCredits(t) {
  const all = [t.imageCredit].concat(...t.days.map((d) => [d.imageCredit].concat(d.items.map((x) => x.imageCredit)))).filter(Boolean);
  const seen = [...new Set(all.map((c) => String(c).replace(/^Photo:\s*/, "")))];
  return seen.length ? '<div class="vcredits">Photos: ' + seen.map(esc).join(" \u00b7 ") + ".</div>" : "";
}
function tripHead(t, d, own) {
  const when = [t.start ? tdate(t.start, true) + (t.end && t.end !== t.start ? " – " + tdate(t.end, true) : "") : "", tdays(t) + " days", own ? t.travellers : ""].filter(Boolean).join(" · ");
  return (t.image ? '<div class="vhero"><img src="' + esc(t.image) + '" alt="">' + credit(t.imageCredit) + "</div>" : "") +
    '<header class="vhead"><div class="veye">' + esc(tripBiz(d)) + (own && t.status ? ' <span class="vbadge">' + esc(t.status) + "</span>" : "") + "</div><h1>" + esc(t.name) + '</h1><div class="vtag">' + esc(when) + "</div>" +
    (t.route.length ? '<div class="vmuted">' + esc(t.route.join(" → ")) + "</div>" : "") + (t.summary ? '<p class="vmuted">' + esc(t.summary) + "</p>" : "") + "</header>";
}
function tripsView() {
  const d = state.data.trips || { items: [] }, o = opt("trips");
  const rows = (d.items || []).map((x) => '<button class="vtrip" data-topen="' + esc(x.id) + '">' + (x.image ? '<div class="vhero"><img src="' + esc(x.image) + '" alt="" loading="lazy">' + credit(x.imageCredit) + "</div>" : "") +
    '<div class="vtb"><div class="vwhen">' + esc(x.kindLabel + " · " + tdays(x) + " days") + "</div><b>" + esc(x.name) + "</b>" + (x.route.length ? '<div class="vmuted small">' + esc(x.route.join(" → ")) + "</div>" : "") +
    (x.summary ? '<p class="vmuted">' + esc(x.summary) + "</p>" : "") + '<div class="vrow"><span class="vprice">' + esc(x.from) + '</span><span class="vgo">See the days →</span></div></div></button>').join("");
  return top(o ? o.title : "Itineraries") + tsw() + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    '<div class="vlist">' + (rows || '<div class="empty">No itineraries are published.</div>') + "</div>" +
    (d.codes && opt("mytrip") ? '<section class="vpanel"><div class="vph">' + icon("mytrip") + "<div><b>Already booked?</b><span>Open your own trip with the code " + esc(tripBiz(d)) + " gave you.</span></div></div>" + '<button class="primary" data-view="tripcode">' + esc(opt("mytrip").title) + "</button></section>" : "");
}
function tripCodeView() {
  const o = opt("mytrip"), dmc = (itin() || {}).dmc;
  return '<div class="form">' + top(o ? o.title : "My trip") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    field("tcode", dmc ? "Your proposal code" : "Your trip code", { placeholder: "e.g. " + (dmc ? "PERU-8K2M-ANDES" : "DANUBE-7Q4K-2M") }) + errLine() +
    '<div class="actions">' + primary(dmc ? "Open my proposal" : "Open my trip", "tcode") + "</div>" +
    '<div class="note">Your code is in the confirmation ' + esc(p().businessName || "the company") + " sent you. It opens only your own trip; nobody else sees it.</div></div>";
}
function tripContact(t) {
  const c = t.contact;
  if (!c) return "";
  const who = c.name || tripBiz(state.data.itinerary);
  const wa = c.whatsapp ? "https://wa.me/" + c.whatsapp + "?text=" + encodeURIComponent("Hi " + (c.name || "") + ", about my trip " + t.name + ": ") : "";
  return '<section class="vpanel wa"><div class="vph"><span class="vwa">' + icon("whatsapp") + "</span><div><b>" + esc(t.own ? (/^your\b/i.test(c.role || "") ? c.role : "Your " + (c.role || "trip contact").toLowerCase()) + ", " + who : "Talk to " + who) + "</b><span>" + esc([c.role && !t.own ? c.role : "", c.phone].filter(Boolean).join(" · ")) + "</span></div></div>" +
    '<ul class="vlistdot"><li>Questions before you travel</li><li>Changes to your trip</li><li>Help while you are on the road</li></ul>' +
    (wa ? '<button class="primary vwab" data-href="' + esc(wa) + '">Message ' + esc(c.name ? c.name.split(" ")[0] : who) + " on WhatsApp</button>" : "") +
    (c.email ? '<div class="vlinks"><button class="link" data-href="mailto:' + esc(c.email) + "?subject=" + esc(encodeURIComponent(t.name)) + '">Email ' + esc(c.email) + "</button></div>" : "") +
    (wa ? '<div class="vmuted small center">Opens WhatsApp with a message ready; nothing is sent until you press send.</div>' : "") + "</section>";
}
function tripAskBar(t) {
  return '<div class="task"><input type="text" data-f="tq" data-enter="task" value="' + esc(state.f.tq || "") + '" placeholder="Ask anything about this trip…"><button class="btn go" data-act="task">Ask ' + esc(AI()) + "</button></div>";
}
function tItem(x, t, day) {
  const route = x.from || x.to ? '<div class="troute"><b>' + esc(x.from) + "</b>" + (x.depart ? "<small>" + esc(x.depart) + "</small>" : "") + "<span>→</span><b>" + esc(x.to) + "</b>" + (x.arrive ? "<small>" + esc(x.arrive) + "</small>" : "") + "</div>" : "";
  const facts = [x.carrier || x.number ? [x.carrier, x.number].filter(Boolean).join(" ") : "", x.checkIn ? "Check-in " + x.checkIn : "", x.checkOut ? "Check-out " + x.checkOut : "", x.room].filter(Boolean);
  const q = tripCtx(t, null) + " Tell me more about " + x.title + (x.place ? " (" + x.place + ")" : "") + " on day " + day.day + ": what to expect, how to get there and anything worth knowing. Tell me which parts are not from " + possOf(tripBiz(state.data.itinerary)) + " itinerary.";
  return '<li class="vtile">' + vthumb(x.image, x.kind, x.imageCredit) + '<div class="vbody"><div class="vwhen">' + esc(x.kindLabel + (x.time ? " · " + x.time : "")) + '</div><div class="vtt">' + esc(x.title) + "</div>" +
    (x.place && !route ? '<div class="vmuted small">' + esc(x.place) + "</div>" : "") + route +
    (facts.length ? '<div class="vmuted small">' + facts.map(esc).join(" · ") + "</div>" : "") + (x.details ? '<div class="vblurb">' + esc(x.details) + "</div>" : "") +
    (x.reference ? '<div class="vtip ref"><b>Booking reference</b> ' + esc(x.reference) + "</div>" : "") + (x.address ? '<div class="vmuted small">' + esc(x.address) + "</div>" : "") +
    '<div class="vlinks">' + (x.url ? '<button class="link" data-href="' + esc(x.url) + '">' + esc(x.urlLabel) + "</button>" : "") + (x.directions ? '<button class="link" data-href="' + esc(x.directions) + '">Directions</button>' : "") +
    '<button class="link" data-own="1" data-ask="' + esc(q) + '">Ask ' + esc(AI()) + "</button></div></div></li>";
}
function tDay(day, t) {
  const open = state.texp === day.day;
  const kinds = [...new Set(day.items.map((x) => x.kind))].filter((k) => k !== "note").slice(0, 5).map((k) => '<i title="' + esc(TKIND[k] || k) + '">' + icon("t_" + k) + "</i>").join("");
  return '<li class="vday' + (open ? " open" : "") + '"><div class="vdh"><span class="vchip">Day ' + day.day + "</span>" + (day.date ? "<span>" + esc(tdate(day.date)) + "</span>" : "") + (day.place ? '<span class="vmuted">· ' + esc(day.place) + "</span>" : "") + "</div>" +
    '<button class="vtile vdaytile" data-tday="' + day.day + '" aria-expanded="' + open + '">' + vthumb(day.image, "", day.imageCredit) + '<div class="vbody"><div class="vtt">' + esc(day.title) + "</div>" + (day.summary ? '<div class="vblurb">' + esc(day.summary) + "</div>" : "") +
    '<div class="vrow"><span class="tki">' + kinds + '</span><span class="vgo">' + (open ? "Hide the day ▴" : day.items.length ? "Open the day ▾" : "Details ▾") + "</span></div></div></button>" +
    (open ? '<div class="vopen">' + (day.highlights.length ? '<div class="vtip hl"><b>Highlights</b> ' + day.highlights.map(esc).join(" · ") + "</div>" : "") +
      (day.items.length ? '<ul class="vtiles">' + day.items.map((x) => tItem(x, t, day)).join("") + "</ul>" : "") +
      (day.meals || day.overnight ? '<div class="vmuted small vmeals">' + [day.meals ? "Meals: " + esc(day.meals) : "", day.overnight ? "Overnight: " + esc(day.overnight) : ""].filter(Boolean).join(" · ") + "</div>" : "") +
      '<div class="vlinks">' + (day.directions ? '<button class="link" data-href="' + esc(day.directions) + '">Map of ' + esc(day.place) + "</button>" : "") + '<button class="link" data-own="1" data-ask="' + esc(tripCtx(t, day) + " What should I know for this day: timings, what to bring and anything to watch out for? Tell me which parts are not from " + possOf(tripBiz(state.data.itinerary)) + " itinerary.") + '">Ask ' + esc(AI()) + " about day " + day.day + "</button></div></div>" : "") + "</li>";
}
function itineraryView() {
  const d = state.data.itinerary || {}, t = d.trip;
  if (!t) return top("Itinerary") + '<div class="empty">Nothing to show.</div>';
  const pr = t.prices, dmc = (itin() || {}).dmc;
  return '<div class="vtop">' + top(t.own ? (dmc ? "Your proposal" : "Your trip") : t.kindLabel) + "</div>" + tsw() + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    '<article class="visit">' + tripHead(t, d, t.own) + tripAskBar(t) +
    (pr ? '<section class="vpanel price"><div class="vwhen">' + (t.own ? "Your price" : "Price") + '</div><div class="vtotal">' + esc(pr.total) + (pr.perPerson ? ' <span class="vmuted">· ' + esc(pr.perPerson) + " per person</span>" : "") + "</div>" +
      '<div class="vmuted small">' + (pr.people ? pr.people + " travellers. " : "") + (t.validUntil ? "Valid until " + esc(tdate(t.validUntil, true)) + ". " : "") + esc(tripBiz(d)) + ' confirms every booking.</div><button class="btn" data-view="tprices">See the price breakdown →</button></section>' : "") +
    '<section class="vplan"><h2>Your ' + t.days.length + "-day " + (dmc ? "programme" : t.kind === "cruise" ? "cruise" : "trip") + '</h2><ol class="vdays">' + t.days.map((day) => tDay(day, t)).join("") + "</ol></section>" +
    (!pr && t.from ? '<section class="vpanel price"><div class="vtotal">' + esc(t.from) + '</div><div class="vmuted small">As published by ' + esc(tripBiz(d)) + ".</div></section>" : "") +
    (t.includes.length || t.excludes.length ? '<section class="vplan"><h2>What is included</h2><ul class="tinc">' + t.includes.map((x) => "<li>✓ " + esc(x) + "</li>").join("") + t.excludes.map((x) => '<li class="ex">✕ ' + esc(x) + "</li>").join("") + "</ul></section>" : "") +
    (t.notes ? '<div class="vtip">' + esc(t.notes) + "</div>" : "") + tripContact(t) + tripActs(t) +
    '<div class="note">As published by ' + esc(tripBiz(d)) + "." + (t.own ? " Only you see this trip, with your code." : "") + "</div>" + tripCredits(t) + "</article>";
}
function tripActs(t) {
  const dmc = (itin() || {}).dmc, biz = tripBiz(state.data.itinerary), req = opt("request");
  const go = t.bookUrl ? '<button class="primary" data-href="' + esc(t.bookUrl) + '">' + (t.own ? "Manage my booking" : "Book this trip") + "</button>"
    : req && dmc ? '<button class="primary" data-ask="' + esc(t.own ? "I'd like to go ahead with my proposal “" + t.name + "” from " + biz + ". Please send my confirmation to " + biz + "." : "I'd like a tailor-made proposal like “" + t.name + "” from " + biz + ".") + '">' + (t.own ? "Go ahead with this proposal" : "Ask for a proposal like this") + "</button>"
    : req && !t.own ? '<button class="primary" data-ask="' + esc("I'd like to book “" + t.name + "” with " + biz + ". Which departures are available?") + '">Book this trip</button>' : "";
  const change = dmc && t.own && req ? '<button class="btn" data-ask="' + esc("I'd like some changes to my proposal “" + t.name + "” from " + biz + ": ") + '">Ask for changes</button>' : "";
  const con = opt("contact");
  return '<section class="vcta">' + go + '<div class="actions">' + change + (con ? '<button class="btn" data-open="' + state.options.indexOf(con) + '">Contact ' + esc(biz) + "</button>" : "") + "</div></section>";
}
function tripPricesView() {
  const d = state.data.itinerary || {}, t = d.trip, pr = t && t.prices;
  if (!pr) return itineraryView();
  return top("Price breakdown") + '<article class="visit"><header class="vhead"><div class="veye">' + esc(tripBiz(d)) + "</div><h1>" + esc(t.name) + "</h1></header>" +
    pr.categories.map((c) => '<div class="tpc"><div class="nm"><b>' + esc(c.name) + "</b><b>" + esc(c.subtotal) + "</b></div>" + c.lines.map((l) => '<div class="tpl"><span>' + esc(l.item) + (l.quantity || l.unitPrice ? "<small>" + esc([l.quantity, l.unitPrice ? "× " + l.unitPrice : ""].filter(Boolean).join(" ")) + "</small>" : "") + (l.note ? "<small>" + esc(l.note) + "</small>" : "") + "</span><b>" + esc(l.total) + "</b></div>").join("") + "</div>").join("") +
    '<section class="vpanel price"><div class="vtotal">' + esc(pr.total) + (pr.perPerson ? ' <span class="vmuted">· ' + esc(pr.perPerson) + " per person</span>" : "") + '</div><div class="vmuted small">' + (pr.people ? "Total for " + pr.people + " travellers. " : "") + (t.validUntil ? "Valid until " + esc(tdate(t.validUntil, true)) + ". " : "") + esc(tripBiz(d)) + " confirms every booking; nothing is booked or paid here.</div></section>" + tripActs(t) + "</article>";
}
// ---- 0.50.0, the Day cards layout (tripLayout "cards"): trips as big covers, the days as a grid of picture cards,
// and a day on its own screen by the hour with Back, All days and the next day. The Plan layout above is the default.
function tripCoverC(x, big) {
  return '<div class="tcov' + (big ? " big" : "") + '">' + (x.image ? '<img src="' + esc(x.image) + '" alt="" loading="lazy">' : '<span class="tph">' + icon("plan") + "</span>") +
    '<div class="tcap"><small>' + esc(x.kindLabel) + " · " + (Array.isArray(x.days) ? x.days.length : x.days) + " days" + (x.start ? " · " + esc(tdate(x.start, true)) : "") + "</small><b>" + esc(x.name) + "</b>" + (x.route.length ? "<span>" + esc(x.route.join(" → ")) + "</span>" : "") + "</div></div>";
}
function tripsViewC() {
  const d = state.data.trips || { items: [] }, o = opt("trips");
  const rows = (d.items || []).map((x) => '<button class="tcard" data-topen="' + esc(x.id) + '">' + tripCoverC(x) +
    '<div class="tbody">' + (x.summary ? '<p>' + esc(x.summary) + "</p>" : "") + '<div class="nm"><span class="pr">' + esc(x.from) + '</span><span class="tgo">Day by day →</span></div></div></button>').join("");
  return top(o ? o.title : "Itineraries") + tsw() + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    (d.codes && opt("mytrip") ? '<div class="tcodebar"><span>' + icon("mytrip") + "Booked with " + esc(tripBiz(d)) + "? Open your own trip with your code.</span>" + '<button class="btn go" data-view="tripcode">' + esc(opt("mytrip").title) + "</button></div>" : "") +
    '<div class="tlist">' + (rows || '<div class="empty">No itineraries match.</div>') + "</div>";
}
function tripContactC(t) {
  const c = t.contact;
  if (!c) return "";
  const wa = c.whatsapp ? "https://wa.me/" + c.whatsapp + "?text=" + encodeURIComponent("Hi " + (c.name || "") + ", about my trip " + t.name + ": ") : "";
  return '<div class="tcon"><div><small>' + esc(c.role || "Your trip contact") + "</small><b>" + esc(c.name || tripBiz(state.data.itinerary)) + "</b>" + (c.phone ? "<span>" + esc(c.phone) + "</span>" : "") + "</div>" +
    '<div class="acts">' + (wa ? '<button class="btn wa" data-href="' + esc(wa) + '">' + icon("whatsapp") + "WhatsApp</button>" : "") + (c.email ? '<button class="btn" data-href="mailto:' + esc(c.email) + "?subject=" + esc(encodeURIComponent(t.name)) + '">' + icon("mail") + "Email</button>" : "") + "</div></div>";
}
function tripAskBarC(t, d) {
  return '<div class="task"><input type="text" data-f="tq" data-enter="task" value="' + esc(state.f.tq || "") + '" placeholder="' + esc(d ? "Ask about day " + d.day + "…" : "Ask anything about this trip…") + '"><button class="btn go" data-act="task"' + (d ? ' data-tday="' + d.day + '"' : "") + ">Ask " + esc(AI()) + "</button></div>";
}
function itineraryViewC() {
  const d = state.data.itinerary || {}, t = d.trip;
  if (!t) return top("Itinerary") + '<div class="empty">Nothing to show.</div>';
  const chips = [t.own && t.status ? t.status : "", t.travellers, t.start ? tdate(t.start, true) + (t.end && t.end !== t.start ? " – " + tdate(t.end, true) : "") : "", t.nights ? t.nights + " nights" : ""].filter(Boolean);
  const kinds = (day) => [...new Set(day.items.map((x) => x.kind))].filter((k) => k !== "note").slice(0, 5).map((k) => '<i title="' + esc(TKIND[k] || k) + '">' + icon("t_" + k) + "</i>").join("");
  const days = t.days.map((day) => '<button class="tday" data-tday="' + day.day + '">' + (day.image ? '<img src="' + esc(day.image) + '" alt="" loading="lazy">' : '<span class="tph">' + day.day + "</span>") +
    '<div class="tdi"><small>Day ' + day.day + (day.date ? " · " + esc(tdate(day.date)) : "") + "</small><b>" + esc(day.title) + "</b>" + (day.place ? "<span>" + esc(day.place) + "</span>" : "") + '<div class="tki">' + kinds(day) + "</div></div></button>").join("");
  const pr = t.prices;
  const dmc = (itin() || {}).dmc;
  return top(t.own ? (dmc ? "Your proposal" : "Your trip") : t.kindLabel) + tsw() + (d.sample ? '<div class="note">Sample data, not a real business.</div>' : "") +
    tripCoverC(t, true) + (chips.length ? '<div class="ctags">' + chips.map((c) => '<span class="ctag">' + esc(c) + "</span>").join("") + "</div>" : "") +
    (t.summary ? '<p class="tsum">' + esc(t.summary) + "</p>" : "") + tripAskBarC(t, null) + tripContactC(t) +
    '<div class="qlabel" style="margin-top:16px">Day by day</div><div class="tdays">' + days + "</div>" +
    (pr ? '<button class="tprice" data-view="tprices"><span><small>Price breakdown</small><b>' + esc(pr.total) + "</b>" + (pr.perPerson ? "<span>" + esc(pr.perPerson) + " per person · " + pr.people + " travellers</span>" : "") + "</span><span class=\"tgo\">See every line →</span></button>" : t.from ? '<div class="sum" style="margin-top:12px"><div><b>' + esc(t.from) + "</b><span>As published</span></div></div>" : "") +
    (t.includes.length || t.excludes.length ? '<details class="chouse"><summary><b>What is included</b></summary>' + (t.includes.length ? "<ul class=\"tinc\">" + t.includes.map((x) => "<li>✓ " + esc(x) + "</li>").join("") + "</ul>" : "") + (t.excludes.length ? '<ul class="tinc ex">' + t.excludes.map((x) => "<li>✕ " + esc(x) + "</li>").join("") + "</ul>" : "") + "</details>" : "") +
    (t.notes ? '<div class="note">' + esc(t.notes) + "</div>" : "") + tripActsC(t) +
    '<div class="note">As published by ' + esc(tripBiz(d)) + ". " + (t.own ? "Only you see this trip, with your code." : "") + "</div>" + tripCredits(t);
}
function tripActsC(t) {
  const dmc = (itin() || {}).dmc, biz = tripBiz(state.data.itinerary), req = opt("request");
  const go = t.bookUrl ? '<button class="btn go" data-href="' + esc(t.bookUrl) + '">' + (t.own ? "Manage my booking" : "Book this trip") + "</button>"
    : req && dmc ? '<button class="btn go" data-ask="' + esc(t.own ? "I'd like to go ahead with my proposal “" + t.name + "” from " + biz + ". Please send my confirmation to " + biz + "." : "I'd like a tailor-made proposal like “" + t.name + "” from " + biz + ".") + '">' + (t.own ? "Go ahead with this proposal" : "Ask for a proposal like this") + "</button>"
    : req && !t.own ? '<button class="btn go" data-ask="' + esc("I'd like to book “" + t.name + "” with " + biz + ". Which departures are available?") + '">Book this trip</button>' : "";
  const change = dmc && t.own && req ? '<button class="btn" data-ask="' + esc("I'd like some changes to my proposal “" + t.name + "” from " + biz + ": ") + '">Ask for changes</button>' : "";
  const con = opt("contact");
  return '<div class="actions" style="margin-top:14px">' + go + change + (con ? '<button class="btn" data-open="' + state.options.indexOf(con) + '">Contact ' + esc(biz) + "</button>" : "") + "</div>";
}
function tItemC(x, t, day) {
  const route = x.from || x.to ? '<div class="troute"><b>' + esc(x.from) + "</b>" + (x.depart ? "<small>" + esc(x.depart) + "</small>" : "") + "<span>→</span><b>" + esc(x.to) + "</b>" + (x.arrive ? "<small>" + esc(x.arrive) + "</small>" : "") + "</div>" : "";
  const facts = [x.carrier || x.number ? [x.carrier, x.number].filter(Boolean).join(" ") : "", x.checkIn ? "Check-in " + x.checkIn : "", x.checkOut ? "Check-out " + x.checkOut : "", x.room].filter(Boolean);
  const q = tripCtx(t, null) + " Tell me more about " + x.title + (x.place ? " (" + x.place + ")" : "") + " on day " + day.day + ": what to expect, how to get there and anything worth knowing. Tell me which parts are not from " + possOf(tripBiz(state.data.itinerary)) + " itinerary.";
  return '<div class="titem k-' + esc(x.kind) + '"><div class="ttime">' + esc(x.time || "") + '</div><div class="tdot">' + icon("t_" + x.kind) + "</div>" +
    '<div class="tbox"><small>' + esc(x.kindLabel) + (x.place && !route ? " · " + esc(x.place) : "") + "</small><b>" + esc(x.title) + "</b>" + route +
    (facts.length ? '<div class="ctags">' + facts.map((f) => '<span class="ctag">' + esc(f) + "</span>").join("") + "</div>" : "") +
    (x.reference ? '<div class="tref">Booking reference <b>' + esc(x.reference) + "</b></div>" : "") +
    (x.image ? '<img class="cimg" src="' + esc(x.image) + '" alt="" loading="lazy">' : "") + (x.details ? "<p>" + esc(x.details) + "</p>" : "") +
    (x.address ? '<p class="tadr">' + esc(x.address) + "</p>" : "") + (x.phone ? '<p class="tadr">' + esc(x.phone) + "</p>" : "") +
    '<div class="acts">' + (x.url ? '<button class="btn" data-href="' + esc(x.url) + '">' + esc(x.urlLabel) + "</button>" : "") + (x.directions ? '<button class="btn" data-href="' + esc(x.directions) + '">Directions</button>' : "") +
    '<button class="btn" data-own="1" data-ask="' + esc(q) + '">Ask ' + esc(AI()) + "</button></div></div></div>";
}
function tripDayViewC() {
  const d = state.data.itinerary || {}, t = d.trip;
  const day = t && t.days.find((x) => x.day === state.sel);
  if (!day) return itineraryViewC();
  const i = t.days.indexOf(day), prev = t.days[i - 1], next = t.days[i + 1];
  return top("Day " + day.day + " of " + t.days.length) + tsw() +
    '<div class="tdhero">' + (day.image ? '<img src="' + esc(day.image) + '" alt="">' : "") + '<div class="tcap"><small>' + esc(day.date ? tdate(day.date, true) : t.name) + "</small><b>" + esc(day.title) + "</b>" + (day.place ? "<span>" + esc(day.place) + "</span>" : "") + "</div></div>" +
    (day.directions ? '<div class="actions" style="margin-top:8px"><button class="btn" data-href="' + esc(day.directions) + '">Directions to ' + esc(day.place) + "</button></div>" : "") +
    (day.summary ? '<p class="tsum">' + esc(day.summary) + "</p>" : "") +
    (day.highlights.length ? '<div class="qlabel">Highlights</div><ul class="tinc">' + day.highlights.map((h) => "<li>★ " + esc(h) + "</li>").join("") + "</ul>" : "") +
    (day.items.length ? '<div class="qlabel" style="margin-top:14px">By the hour</div><div class="ttl">' + day.items.map((x) => tItemC(x, t, day)).join("") + "</div>" : "") +
    (day.meals || day.overnight ? '<div class="sum" style="margin-top:12px">' + (day.meals ? "<div><b>" + esc(day.meals) + "</b><span>Meals</span></div>" : "") + (day.overnight ? "<div><b>" + esc(day.overnight) + "</b><span>Overnight</span></div>" : "") + "</div>" : "") +
    tripAskBarC(t, day) +
    '<div class="actions tnav" style="margin-top:12px">' + (prev ? '<button class="btn" data-tday="' + prev.day + '">← Day ' + prev.day + "</button>" : "") + '<button class="btn" data-tday="0">All days</button>' + (next ? '<button class="btn go" data-tday="' + next.day + '">Day ' + next.day + " →</button>" : "") + "</div>";
}
function tripPricesViewC() {
  const d = state.data.itinerary || {}, t = d.trip, pr = t && t.prices;
  if (!pr) return itineraryViewC();
  return top("Price breakdown") + '<div class="enm" style="font-size:16px;font-weight:700">' + esc(t.name) + "</div>" +
    pr.categories.map((c) => '<div class="tpc"><div class="nm"><b>' + esc(c.name) + "</b><b>" + esc(c.subtotal) + "</b></div>" + c.lines.map((l) => '<div class="tpl"><span>' + esc(l.item) + (l.quantity || l.unitPrice ? "<small>" + esc([l.quantity, l.unitPrice ? "× " + l.unitPrice : ""].filter(Boolean).join(" ")) + "</small>" : "") + (l.note ? "<small>" + esc(l.note) + "</small>" : "") + "</span><b>" + esc(l.total) + "</b></div>").join("") + "</div>").join("") +
    '<div class="sum tpt"><div><b>' + esc(pr.total) + "</b><span>Total" + (pr.people ? " for " + pr.people + " travellers" : "") + "</span></div>" + (pr.perPerson ? "<div><b>" + esc(pr.perPerson) + "</b><span>Per person</span></div>" : "") + "</div>" +
    '<div class="note">' + (t.validUntil ? "Valid until " + esc(tdate(t.validUntil, true)) + ". " : "") + esc(tripBiz(d)) + " confirms every booking; nothing is booked or paid here.</div>" + tripActsC(t);
}
function itineraryHandlers(on) {
  const tool = (k) => ((itin() || {}).tool || {})[k];
  // A photo that does not load leaves the tile's colour and icon.
  document.querySelectorAll(".vthumb img, .vhero img").forEach((img) => img.addEventListener("error", () => { const c = img.parentElement && img.parentElement.querySelector(".vcred"); if (c) c.remove(); img.remove(); }, { once: true }));
  on("[data-topen]", (b) => { state.texp = 0; run(tool("get"), { itinerary: b.dataset.topen }, "Show me the itinerary " + b.dataset.topen + " day by day."); });
  on("[data-tlay]", (b) => { state.tlay = b.dataset.tlay; if (state.view === "tday") { state.texp = state.sel || 0; state.view = "itinerary"; } render(); });
  on("[data-tday]", (b) => {
    if (b.dataset.act) return;
    const n = Number(b.dataset.tday);
    // Day cards: a day on its own screen. Plan: the day opens in place.
    if (tripLayout() === "cards") { state.error = ""; if (n) { state.sel = n; state.view = "tday"; } else { state.sel = null; state.view = "itinerary"; } render(); return; }
    state.texp = state.texp === n ? 0 : n; state.view = "itinerary"; render(); const el = document.querySelector('.vday.open'); if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" }); });
  on('[data-act="tcode"]', () => {
    const code = v("tcode");
    if (!code) { state.error = "Enter the code you were given."; render(); return; }
    // The code is not kept in the card's saved state.
    state.f.tcode = ""; state.texp = 0;
    const o = opt("mytrip");
    run(tool("mine"), { code }, (o && o.example) || "");
  });
  on('[data-act="task"]', (b) => {
    const t = curTrip(), q = v("tq");
    if (!t || !q) return;
    const n = b.dataset.tday ? Number(b.dataset.tday) : state.texp;
    const day = n ? t.days.find((x) => x.day === n) : null;
    state.f.tq = "";
    tAsk(tripCtx(t, day) + " " + q, b);
  });
}

// ---- Software products (version 0.15.0) ----
const findIn = (kind, over) => { const o = opt(kind); const a = clean(Object.assign({ query: v(kind === "features" ? "fq" : "gq") }, over || {})); run(o && o.tool, a, (o && o.example) || ""); };
function featuresView() {
  const d = state.data.features || { items: [] };
  const o = opt("features");
  const head = top(o ? o.title : "Features") + '<div class="find"><input type="search" data-f="fq" data-enter="ffind" value="' + esc(state.f.fq || "") + '" placeholder="A feature, or what you want to do"><button class="btn" data-act="ffind">Search</button></div><div style="height:8px"></div>';
  const items = d.items || [];
  if (!items.length) return head + '<div class="empty">' + (d.query ? 'No feature matches "' + esc(d.query) + '". Try other words.' : "No features are published yet.") + "</div>" + errLine() + links("features");
  return head + '<div class="list">' + items.map((x) => '<div class="it"><div class="nm"><b>' + esc(x.name) + "</b>" + (x.plan ? '<span class="tag">' + esc(x.plan) + "</span>" : "") + "</div>" +
    (x.description ? '<div class="bl">' + esc(x.description) + "</div>" : "") + (x.guide ? '<div class="acts"><button class="btn" data-href="' + esc(x.guide) + '">Guide</button></div>' : "") + "</div>").join("") + "</div>" +
    (d.more ? '<div class="note">' + d.more + " more: search to narrow the list.</div>" : "") + errLine() + links("features");
}
function pricingView() {
  const d = state.data.pricing || { plans: [] };
  const o = opt("pricing");
  const plans = d.plans || [];
  const page = d.url ? '<div class="actions" style="margin-top:12px"><button class="btn go" data-href="' + esc(d.url) + '">' + (plans.length ? "Full pricing" : "See plans and prices") + "</button></div>" : "";
  if (!plans.length) return top(o ? o.title : "Pricing") + '<div class="sum"><div><b>' + (d.url ? "Plans and prices" : "Pricing") + "</b><span>" + (d.url ? "Every plan and its price are on " + esc(d.business || "the") + "’s own pricing page." : "No pricing is published here. Ask the team in the chat or with Contact.") + "</span></div></div>" + page + links("pricing");
  return top(o ? o.title : "Pricing") + '<div class="list">' + plans.map((x) => '<div class="it"><div class="nm"><b>' + esc(x.name) + '</b><span class="pr">' + esc([x.price, x.billing].filter(Boolean).join(" ")) + "</span></div>" + (x.includes ? '<div class="bl">' + esc(x.includes) + "</div>" : "") + "</div>").join("") + "</div>" + page +
    '<div class="note">As published by ' + esc(d.business || "the business") + ". Nothing is bought or started here.</div>" + links("pricing");
}
function guidesView() {
  const d = state.data.guides || { items: [] };
  const o = opt("guides");
  const topics = d.topics || [];
  const head = top(o ? o.title : "Help & guides") + '<div class="find"><input type="search" data-f="gq" data-enter="gfind" value="' + esc(state.f.gq || "") + '" placeholder="What do you need help with?"><button class="btn" data-act="gfind">Search</button></div>' +
    (topics.length > 1 ? '<div class="qs" style="margin:8px 0 12px">' + chip("All", "data-gtopic", "", !d.topic) + topics.map((t) => chip(esc(t.name) + " <small>" + t.count + "</small>", "data-gtopic", t.name, t.name === d.topic)).join("") + "</div>" : '<div style="height:8px"></div>');
  const items = d.items || [];
  const docs = d.docs ? '<div class="actions" style="margin-top:12px"><button class="btn" data-href="' + esc(d.docs) + '">All documentation</button></div>' : "";
  if (!items.length) return head + '<div class="empty">' + (d.query ? 'No article matches "' + esc(d.query) + '".' : "No help articles are published here yet.") + "</div>" + docs + errLine() + links("guides");
  return head + '<div class="list">' + items.map((g) => '<div class="it"><button class="rowb" data-href="' + esc(g.url) + '"><div class="nm"><b>' + esc(g.title) + "</b>" + (g.topic ? '<span class="qlabel">' + esc(g.topic) + "</span>" : "") + "</div>" + (g.summary ? '<div class="bl clamp">' + esc(g.summary) + "</div>" : "") + "</button></div>").join("") + "</div>" +
    (d.more ? '<div class="note">' + d.more + " more: search or choose a topic.</div>" : "") + docs + errLine() + links("guides");
}
function supportView() {
  const o = opt("support");
  return '<div class="form">' + top(o ? o.title : "Support") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    field("stopic", "Subject", { placeholder: "e.g. I can’t sign in" }) + field("smessage", "What happened?", { type: "textarea", placeholder: "What you were doing, what you expected, and what you saw" }) + whoFields() + errLine() +
    '<div class="actions">' + primary("Send to support", "support") + '</div><div class="note" style="margin-top:0">The support team replies by email. You get a reference to check it later.</div></div>' + links("support");
}

// ---- Event guide (version 0.18.0) ----
// What the show or conference published: its agenda by day, its speakers, its exhibitors and sponsors. The customer
// contacts a company directly; an enquiry goes to the organisers.
const pastNote = (d) => (d && d.past && d.when ? '<div class="sum"><div><b>Took place ' + esc(d.when) + "</b><span>This is the programme as it was published.</span></div></div>" : "");
const runShow = (kind, args) => { const o = opt(kind); run(o && o.tool, clean(args), (o && o.example) || ""); };
// 0.57.0: on a computer a speaker or a session opens in the panel beside its list (the .fly sheet), like a member or an
// exhibitor. A session's panel can ask the chat about it; a speaker's cannot, since speakers are people.
const evPanel = () => Boolean(p().eventPanels) && listPanel();
const calLink = (x) => /^https:\/\/calendar\.google\.com\//.test((x && x.calendar) || "");
// 0.84.0: Add to calendar, two ways: Google Calendar's own page, or a calendar file from this site, which alerts 15 minutes before.
const calFile = (href) => /^https:\/\/[a-z0-9.-]+\/calendar\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9]+\.ics(\?s=[A-Za-z0-9._%-]+)?$/.test(href || "");
const calButtons = (x, style) => (calLink(x)
  ? '<div class="qlabel" style="' + style + '">Add to calendar</div><div class="actions" style="margin-top:6px"><button class="btn" data-href="' + esc(x.calendar) + '">' + icon("calendar") + "Google Calendar</button>" +
    (calFile(x.file) ? '<button class="btn" data-href="' + esc(x.file) + '">' + icon("bell") + "Calendar file</button>" : "") + "</div>"
  : "");
// 0.154.0 (\`sessionDetails\`, \`sessionDeck\`): a session's page says more. From here on a session is one item with the same fields
// wherever it was listed (event-guide.ts \`sessionItem\`): the agenda's, a speaker's Speaks in, or Who should I meet's. Its id is its key,
// so it opens from a speaker's list too: in the panel beside the list on a computer, on its own page on a phone.
const findSession = (id) => ((state.data.agenda || {}).items || []).filter((x) => x.id === id)[0] || Object.keys(state.spk).map((k) => state.spk[k]).flatMap((sp) => sp.sessions || []).filter((x) => x.id === id)[0] || null;
// The session in the panel beside a list (agenda, speakers, Who should I meet), when one is open.
const flySession = () => (evPanel() && String(state.fly || "").indexOf("ses:") === 0 ? findSession(state.fly.slice(4)) : null);
const eventBiz = () => (state.data.agenda || {}).business || (state.data.speakers || {}).business || (state.data.meet || {}).business || "the event";
// A prompt the organiser wrote for a session goes to the assistant as the customer's own question, with the session named
// first so the answer comes from the event's programme. Nothing else is sent, and the card stays on the session.
const sessionPrompt = (x, biz, prompt) => "About the session \"" + x.title + "\" at " + biz + (x.day ? " (" + [x.day, [x.start, x.end].filter(Boolean).join("–")].filter(Boolean).join(", ") + ")" : "") + ": " + prompt;
function askHere(prompt, b) {
  save();
  if (oa() && oa().sendFollowUpMessage) oa().sendFollowUpMessage({ prompt, scrollToBottom: true });
  else window.parent.postMessage({ jsonrpc: "2.0", id: Date.now(), method: "ui/message", params: { role: "user", content: [{ type: "text", text: prompt }] } }, "*");
  if (window.innerWidth >= 640 && curMode() === "inline" && canMode()) displayMode("pip");
  b.textContent = tr("Asked \u2713") + " " + AI() + "\u2019s answer is in the chat";
  b.disabled = true;
}
// What 0.154.0 adds to a session: its details, its prompt buttons (only where Ask is allowed, as Ask about this session is), and its slides.
const sessionExtras = (x, ask, biz) =>
  (x.details ? '<p class="about pre">' + esc(x.details) + "</p>" : "") +
  ((x.prompts || []).length && ask ? '<div class="qlabel" style="margin-top:12px">' + esc(tr("Ask about this session")) + '</div><div class="qs">' + x.prompts.map((a) => '<button class="q" data-sprompt="' + esc(sessionPrompt(x, biz, a.prompt)) + '" data-slabel="' + esc(a.label) + '">' + esc(a.label) + "</button>").join("") + "</div>" + '<div class="note"><b>' + esc(answerWhere()) + "</b></div>" : "") +
  (x.deck && x.deck.count ? '<div class="actions" style="margin-top:12px"><button class="btn go" data-sdeck="' + esc(x.id) + '">' + icon("slides") + esc(tr("Slides")) + "</button></div>" : "");
const sessionWhen = (x) => [x.day, [x.start, x.end].filter(Boolean).join("–")].filter(Boolean).join(" · ");
// A session's page: what the event published, then what 0.154.0 adds, then Ask about this session where it is allowed.
function sessionBody(x, biz, ask) {
  const prompt = "Tell me more about the session \"" + x.title + "\" at " + biz + (x.day ? ", " + sessionWhen(x) : "") + ": what it covers and who it suits. Use what " + biz + " published; tell me which parts are not from its agenda.";
  return '<div class="mhero" style="margin-top:8px"><div><b>' + esc(x.title) + "</b><span>" + esc(sessionWhen(x)) + "</span>" + (x.format ? '<div style="margin-top:6px"><span class="lvl" style="margin:0">' + esc(x.format) + "</span></div>" : "") + "</div></div>" +
    (x.stage ? '<div class="qlabel" style="margin-top:12px">' + esc(tr("Where")) + '</div><div class="bl" style="margin-top:3px">' + esc(x.stage) + "</div>" : "") +
    (x.speakers ? '<div class="qlabel" style="margin-top:12px">' + esc(tr("Speakers")) + '</div><div class="bl" style="margin-top:3px">' + esc(x.speakers) + "</div>" : "") +
    (x.description ? '<p class="about">' + esc(x.description) + "</p>" : "") +
    sessionExtras(x, ask, biz) +
    calButtons(x, "margin-top:12px") + (calFile(x.file) ? '<div class="note">' + "The calendar file reminds you 15 minutes before." + "</div>" : "") +
    (ask ? '<div class="actions" style="margin-top:14px"><button class="primary" data-own="1" data-ask="' + esc(prompt) + '">' + esc(tr("Ask about this session")) + "</button></div><div class=\"note\"><b>" + esc(answerWhere()) + "</b></div>" : '<div class="note">As published in ' + esc(biz) + "&rsquo;s agenda.</div>");
}
// The panel beside a list on a computer. \`back\`: a link to the speaker whose list opened it.
const evPaneSheet = (kind, label, inner, back) => '<div class="fly" data-act="mflyx"><div class="sheet" role="dialog" aria-label="' + esc(label) + '">' +
  '<div class="bar-top"><span class="kd">' + kind + "</span>" + (back || "") + '<button class="link" data-act="mflyx">Close ✕</button></div>' + inner + "</div></div>";
function sessionFly(x, biz) {
  const from = state.flyBack && String(state.flyBack).indexOf("spk:") === 0 ? state.spk[state.flyBack.slice(4)] : null;
  return evPaneSheet("Session", x.title, sessionBody(x, biz, listMode() !== "off"), from ? '<button class="link" data-act="sflyback">&larr; ' + esc(from.name) + "</button>" : "");
}
// On a phone a session opened from a speaker's list is its own page, with Back to the speaker.
function sessionView() {
  const x = findSession(state.ses);
  if (!x) { state.view = "speaker"; return speakerView(); }
  return '<div class="bar-top"><h3>' + esc(tr("Session")) + '</h3><button class="link" data-act="sessback">&larr; ' + esc(tr("Back")) + "</button></div>" + sessionBody(x, eventBiz(), listMode() !== "off");
}
// A speaker's sessions as rows: from 0.154.0 one with an id opens (in the panel beside the list, or on its own page on a phone).
const speaksIn = (x) => x.sessions || [];
const speaksRows = (x, joiner) => speaksIn(x).map((s) => '<div class="it">' + (s.id ? '<button class="rowb" data-ses="' + esc(s.id) + '">' : "") + '<div class="nm"><b>' + esc(s.title) + '</b><span class="qlabel">' + esc([s.day, s.start].filter(Boolean).join(joiner)) + "</span></div>" + (s.id ? "</button>" : "") + "</div>").join("");
function speakerFly(x, biz) {
  return evPaneSheet("Speaker", x.name,
    '<div class="mhero" style="margin-top:8px"><div><b>' + esc(x.name) + "</b><span>" + esc([x.title, x.company].filter(Boolean).join(", ")) + "</span></div></div>" +
    (x.bio ? '<p class="about">' + esc(x.bio) + "</p>" : "") +
    (speaksIn(x).length ? '<div class="qlabel" style="margin-top:12px">Speaks in</div><div class="list" style="margin-top:6px">' + speaksRows(x, " · ") + "</div>" : "") +
    (/^https:\/\//.test(x.linkedin || "") ? '<div class="actions" style="margin-top:14px"><button class="btn" data-href="' + esc(x.linkedin) + '">LinkedIn</button></div>' : "") +
    '<div class="note">As published by ' + esc(biz) + ".</div>");
}
// 0.138.0 (\`comingSoon\`): a page of the event guide with nothing published yet shows the event's own words instead.
const soonPage = (title, d, key) => top(title) + '<div class="soon"><b>' + esc(d.soon) + "</b></div>" + errLine() + links(key);
function agendaView() {
  const d = state.data.agenda || { items: [] };
  const o = opt("agenda");
  if (d.soon && !(d.items || []).length && !d.query) return soonPage(o ? o.title : "Agenda", d, "agenda");
  const days = d.days || [];
  const head = top(o ? o.title : "Agenda") + pastNote(d) +
    '<div class="find"><input type="search" data-f="aq" data-enter="afind" value="' + esc(state.f.aq || "") + '" placeholder="A topic, a speaker or a format"><button class="btn" data-act="afind">Search</button></div>' +
    (days.length > 1 ? '<div class="qs" style="margin:8px 0 12px">' + chip("All days", "data-aday", "", !d.date) + days.map((x) => chip(esc(x.label) + " <small>" + x.count + "</small>", "data-aday", x.date, x.date === d.date)).join("") + "</div>" : '<div style="height:8px"></div>');
  const items = d.items || [];
  if (!items.length) return head + '<div class="empty">' + (d.query ? 'No session matches "' + esc(d.query) + '".' : "No agenda is published here yet.") + "</div>" + errLine() + links("agenda");
  let day = "";
  const rows = items.map((x) => {
    const sub = !d.date && x.day !== day ? '<div class="cat">' + esc(x.day) + "</div>" : "";
    day = x.day;
    const open = state.ses === x.id;
    return sub + '<div class="it"><button class="rowb" data-ses="' + esc(x.id) + '"><div class="nm"><b>' + esc(x.title) + '</b><span class="qlabel">' + esc([x.start, x.end].filter(Boolean).join("–")) + "</span></div>" +
      '<div class="bl' + (open ? "" : " clamp") + '">' + esc([x.format, x.stage, x.speakers].filter(Boolean).join(" · ")) + "</div>" + (open && x.description ? '<div class="bl">' + esc(x.description) + "</div>" : "") + "</button>" +
      // 0.84.0: an open session can be added to the customer's own calendar. 0.154.0: its details, prompts and slides.
      (open ? calButtons(x, "margin-top:8px") + sessionExtras(x, listMode() !== "off", d.business || "the event") : "") + "</div>";
  }).join("");
  const flyS = flySession();
  return head + '<div class="list">' + rows + "</div>" + (d.more ? '<div class="note">' + d.more + " more: choose a day or search.</div>" : "") + errLine() + links("agenda") +
    (flyS ? sessionFly(flyS, d.business || "the event") : "");
}
function speakersView() {
  const d = state.data.speakers || { items: [] };
  const o = opt("speakers");
  if (d.soon && !(d.items || []).length && !d.query) return soonPage(o ? o.title : "Speakers", d, "speakers");
  const head = top(o ? o.title : "Speakers") + '<div class="find"><input type="search" data-f="pq" data-enter="pfind" value="' + esc(state.f.pq || "") + '" placeholder="A name, a company or a topic"><button class="btn" data-act="pfind">Search</button></div><div style="height:8px"></div>';
  const items = d.items || [];
  if (!items.length) return head + '<div class="empty">' + (d.query ? 'No speaker matches "' + esc(d.query) + '".' : "No speakers are published here yet.") + "</div>" + errLine() + links("speakers");
  const flyX = evPanel() && String(state.fly || "").indexOf("spk:") === 0 ? state.spk[state.fly.slice(4)] : null, flyS = flySession();
  return head + '<div class="list">' + items.map((x) => '<div class="it"><button class="rowb" data-spk="' + esc(x.id) + '"><div class="nm"><b>' + esc(x.name) + "</b></div>" +
    '<div class="bl clamp">' + esc([x.title, x.company].filter(Boolean).join(", ")) + "</div></button></div>").join("") + "</div>" +
    (d.more ? '<div class="note">' + d.more + " more: search to narrow the list.</div>" : "") + errLine() + links("speakers") +
    (flyX ? speakerFly(flyX, d.business || "the event") : "") + (flyS ? sessionFly(flyS, d.business || "the event") : "");
}
function speakerView() {
  const x = state.spk[state.sel];
  if (!x) return speakersView();
  return top(x.name) + (x.title || x.company ? '<div class="sum"><div><b>' + esc(x.title || x.company) + "</b><span>" + esc(x.title ? x.company : "") + "</span></div></div>" : "") +
    (x.bio ? '<p class="about" style="margin:0 0 4px">' + esc(x.bio) + "</p>" : "") +
    (speaksIn(x).length ? '<div class="qlabel" style="margin-top:12px">Speaks in</div><div class="list" style="margin-top:6px">' + speaksRows(x, " ") + "</div>" : "") +
    (x.linkedin ? '<div class="actions" style="margin-top:14px"><button class="btn" data-href="' + esc(x.linkedin) + '">LinkedIn</button></div>' : "");
}
function exhibitorsView() {
  const d = state.data.exhibitors || { items: [] };
  const o = opt("exhibitors");
  if (d.soon && !(d.items || []).length && !d.query && !d.category) return soonPage(o ? o.title : "Exhibitors & sponsors", d, "exhibitors");
  const cats = d.categories || [];
  const head = top(o ? o.title : "Exhibitors & sponsors") +
    (state.pickMtg && opt("meeting") ? '<div class="note" style="margin-top:0">' + "Open an exhibitor to ask for a meeting. One without the button can be contacted with its listed details." + "</div>" : "") +
    '<div class="find"><input type="search" data-f="xq" data-enter="xfind" value="' + esc(state.f.xq || "") + '" placeholder="A company, or what you are looking for"><button class="btn" data-act="xfind">Search</button></div>' +
    (cats.length > 1 ? '<div class="qs" style="margin:8px 0 12px">' + chip("All", "data-xcat", "", !d.category) + cats.map((c) => chip(esc(c.name) + " <small>" + c.count + "</small>", "data-xcat", c.name, c.name === d.category)).join("") + "</div>" : '<div style="height:8px"></div>');
  const items = d.items || [];
  if (!items.length) return head + '<div class="empty">' + (d.query ? 'Nothing matches "' + esc(d.query) + '".' : "No exhibitors or sponsors are published here yet.") + "</div>" + errLine() + links("exhibitors");
  // 0.28.0: each company with its logo, or its initials.
  const text = (x) => '<div class="nm"><b>' + esc(x.name) + (x.stand ? '<span class="lvl">Stand ' + esc(x.stand) + "</span>" : "") + '</b><span class="qlabel">' + esc(x.kind === "sponsor" ? x.role || x.category : x.category) + "</span></div>" +
    (x.description ? '<div class="bl clamp">' + esc(x.description) + "</div>" : "");
  // 0.45.0: a grid of tiles: logo (or initials), name, stand and category.
  return head + (p().listingGrid
    ? '<div class="lgrid">' + items.map((x) => '<button class="ltile" data-exh="' + esc(x.id) + '">' + mlogo(x) + "<b>" + esc(x.name) + "</b>" + (x.stand ? '<span class="lvl">Stand ' + esc(x.stand) + "</span>" : "") + '<span class="lcat">' + esc((x.kind === "sponsor" ? x.role || x.category : x.category) || "") + "</span></button>").join("") + "</div>"
    : '<div class="list">' + items.map((x) => "logo" in x
    ? '<div class="it mb"><button class="rowb" data-exh="' + esc(x.id) + '">' + mlogo(x) + "<div>" + text(x) + "</div></button></div>"
    : '<div class="it"><button class="rowb" data-exh="' + esc(x.id) + '">' + text(x) + "</button></div>").join("") + "</div>") +
    (d.more ? '<div class="note">' + d.more + " more: search or choose a category.</div>" : "") + errLine() +
    '<div class="note">As listed by ' + esc(d.business || "the event") + ". You contact a company directly; nobody introduces you or passes a message on.</div>" + links("exhibitors") +
    (state.fly && state.exh[state.fly] && listPanel() ? (function (x) { return companyFly(x, d.business || "the event", [x.kind === "sponsor" ? "Sponsor" : "Exhibitor", x.category].filter(Boolean).join(" · "), x.stand ? "Stand " + x.stand : "", "exhibitor and sponsor list", "exh"); })(state.exh[state.fly]) : "");
}
function exhibitorView() {
  const x = state.exh[state.sel];
  if (!x) return exhibitorsView();
  const row = (label, value) => (value ? "<tr><td>" + label + "</td><td>" + esc(value) + "</td></tr>" : "");
  const web = /^https:\/\//.test(x.website), mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email);
  const facts = row("Role", x.role) + row("Stand", x.stand) + row("City", x.city) + row("Phone", x.phone) + (mail ? row("Email", x.email) : "");
  const biz = (state.data.exhibitors || {}).business || (state.data.meet || {}).business || "the event";
  const label = x.kind === "sponsor" ? "Sponsor" : "Exhibitor";
  // 0.28.0: the company's logo, its LinkedIn, and More about with Ask ChatGPT for more.
  const more = "about" in x, li = /^https:\/\//.test(x.linkedin || "");
  const hero = "logo" in x
    ? '<div class="mhero">' + mlogo(x, true) + "<div><b>" + esc(x.name) + "</b><span>" + esc([label, x.category].filter(Boolean).join(" · ")) + "</span>" + (x.stand ? '<div style="margin-top:6px"><span class="lvl" style="margin:0">Stand ' + esc(x.stand) + "</span></div>" : "") + "</div></div>"
    : '<div class="sum"><div><b>' + esc(label) + "</b><span>" + esc(x.category) + "</span></div></div>";
  return top(x.name) + hero +
    (x.description ? '<p class="about" style="margin:0 0 4px">' + esc(x.description) + "</p>" : "") + (facts ? '<table class="tbl">' + facts + "</table>" : "") +
    (mtgButton(x) ? '<div class="actions" style="margin-top:14px">' + mtgButton(x) + "</div>" : "") +
    (web || mail || li ? '<div class="actions" style="margin-top:14px">' + (web ? '<button class="btn go" data-href="' + esc(x.website) + '">Website</button>' : "") + (mail ? '<button class="btn" data-href="mailto:' + esc(x.email) + '">' + icon("mail") + "Email</button>" : "") + (li ? '<button class="btn" data-href="' + esc(x.linkedin) + '">LinkedIn</button>' : "") + "</div>" : "") +
    (more ? '<button class="tile wide morebtn" ' + (listMode() === "chat" ? 'data-own="1" data-ask="' + esc("Tell me more about " + x.name + (web ? " (" + x.website + ")" : "") + ": what they do, recent news, and how I could work with them. You may use what you know and search the web; tell me which parts are not from " + biz + "'s exhibitor and sponsor list.") + '"' : 'data-act="mfly"') + '><span class="ic">' + icon("lookup") + '</span><div><div class="tt">More about ' + esc(x.name) + '</div><div class="dd">' + (x.about || (x.highlights || []).length ? "What they do, their products and where it comes from" : "Ask " + AI() + " what it knows or finds about them") + "</div></div></button>" : "") +
    '<div class="note">These are the details ' + esc(biz) + " lists. You contact " + esc(x.name) + " yourself.</div>" +
    (more && state.fly === state.sel ? companyFly(x, biz, [label, x.category].filter(Boolean).join(" · "), x.stand ? "Stand " + x.stand : "", "exhibitor and sponsor list") : "");
}
const TOPICS = ["Exhibiting", "Sponsoring", "Visiting", "Speaking", "Other"];
// ---- Tickets (version 0.55.0, ticket-tailor.ts) ----
// The business's upcoming events from its own Ticket Tailor box office: each with its date, place and ticket types.
// Buy tickets opens the event's own Ticket Tailor checkout (through the site's /tickets address); nothing is sold here.
const TT_STATUS = { on_sale: "On sale", sold_out: "Sold out", unavailable: "Not on sale now", locked: "Needs an access code" };
// ---- My registration (version 0.58.0, registration-self-service.ts) ----
// The attendee types their email, gets a 6-digit code there, then sees and changes only their own tickets. What they
// type is read from the inputs when they press, never kept in state.f, and nothing of it is saved to the widget state
// (which the assistant can read): the session lives in this card only.
const mr = () => state.mr || (state.mr = { step: "email" });
const mrVal = (id) => { const el = document.getElementById(id); return el ? String(el.value || "").trim() : ""; };
async function mrCall(args) {
  const o = opt("myreg");
  if (!o || !inCard()) { state.mr = { step: "email", message: "Open this in the card to use it: it cannot be done in the chat." }; state.view = "myreg"; render(); return; }
  state.busy = true; state.error = ""; render();
  try {
    const sc = pickStructured(await oa().callTool(o.tool, Object.assign({}, biz(), args)));
    state.busy = false;
    if (sc && sc.myreg) state.mr = Object.assign({ edit: "" }, sc.myreg);
  } catch (e) {
    state.busy = false;
    state.error = (e && e.message) || "That did not work. Try again in a moment.";
  }
  state.view = "myreg"; render();
}
function myregView() {
  const o = opt("myreg"), m = mr();
  const head = top(o ? o.title : "My registration") + (m.message ? '<div class="note" style="margin-top:0">' + esc(m.message) + "</div>" : "");
  if (m.step === "code")
    return head + '<div class="form"><label><span>Code</span><input id="mr-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"></label>' + errLine() +
      '<div class="actions">' + primary("Open my registration", "mropen") + '<button class="btn" data-act="mrsend"' + (state.busy ? " disabled" : "") + '>Send a new code</button><button class="link" data-act="mrreset">Use another email</button></div></div>';
  if (m.step === "list") {
    const ts = m.tickets || [];
    const rows = ts.map((t) => {
      const editing = m.edit === t.id;
      return '<div class="it"><div class="nm"><b>' + esc(t.event || "Your ticket") + '</b><span class="qlabel">' + esc(t.when || "") + "</span></div>" +
        '<div class="bl">' + esc([t.ticket, [t.firstName, t.lastName].filter(Boolean).join(" "), t.email].filter(Boolean).join(" · ")) + (t.checkedIn ? " · Checked in" : "") + "</div>" +
        (editing
          ? '<div class="form" style="margin-top:8px"><label><span>First name</span><input id="mr-first" value="' + esc(t.firstName) + '"></label><label><span>Last name</span><input id="mr-last" value="' + esc(t.lastName) + '"></label>' +
            '<label><span>Email</span><input id="mr-mail" type="email" value="' + esc(t.email) + '"></label><label><span>Phone <small>(optional)</small></span><input id="mr-phone" type="tel"></label>' +
            // 0.59.0: a LinkedIn address, and the attendee's own tick before the public profile is looked up and shared.
            (m.linkedin ? '<label><span>LinkedIn profile <small>(optional)</small></span><input id="mr-linkedin" type="url" placeholder="https://www.linkedin.com/in/your-name"></label>' +
              (m.lookup ? '<label class="check"><input type="checkbox" id="mr-consent"> <span>' + "Look up my public LinkedIn profile and share it with the organiser of this event." + "</span></label>" : "") : "") +
            '<div class="note" style="margin-top:0">' + esc(m.provider === "Humanitix" ? "Humanitix sends the ticket again to the email you give." : t.buyer ? "Your contact details on the order change at once. A new name on the ticket itself is passed to the organiser." : "You did not buy this ticket yourself, so the organiser is asked to make the change.") + "</div>" +
            errLine() + '<div class="actions">' + primary("Save changes", "mrsave", ' data-mrt="' + esc(t.id) + '"') + '<button class="link" data-act="mrcancel">Cancel</button></div></div>'
          : '<div class="actions" style="margin-top:8px"><button class="btn" data-mredit="' + esc(t.id) + '">Change details</button></div>') + "</div>";
    }).join("");
    return head + (ts.length ? '<div class="list">' + rows + "</div>" : '<div class="empty">No registrations on this email for upcoming events.</div>') +
      '<div class="note">Only you see this, in this card. Your registration is not shown in the chat.</div>';
  }
  if (m.step === "done")
    return head + '<div class="actions"><button class="btn" data-act="mrreset">Done</button></div>';
  return head + '<div class="form"><div class="hint">Type the email you registered with. A 6-digit code is sent there; nothing is shown before you enter it.</div>' +
    '<label><span>Email</span><input id="mr-email" type="email" autocomplete="email" placeholder="you@example.com"></label>' + errLine() +
    '<div class="actions">' + primary("Send me a code", "mrsend") + "</div></div>";
}
function ticketsView() {
  const d = state.data.tickets || { events: [] };
  const o = opt("tickets");
  const head = top(o ? o.title : "Tickets");
  const events = d.events || [];
  if (!events.length) return head + '<div class="empty">' + (d.query ? 'No event matches "' + esc(d.query) + '".' : "No upcoming events with tickets right now.") + "</div>" + errLine() + links("tickets");
  const rows = events.map((e) => {
    const types = (e.tickets || []).map((t) => '<div class="nm" style="margin-top:4px"><span>' + esc(t.name) + '</span><b>' + esc(t.price) + "</b></div>" +
      '<div class="bl">' + esc(TT_STATUS[t.status] || t.status) + (t.left != null && t.status === "on_sale" ? " · " + esc(String(t.left)) + " left" : "") + "</div>").join("");
    const buy = e.buyUrl && e.onSale && (e.tickets || []).some((t) => t.status === "on_sale") ? '<div class="actions" style="margin-top:10px"><button class="primary" data-href="' + esc(e.buyUrl) + '">Buy tickets</button></div>' : e.availableAt ? '<div class="note">' + esc(e.availableAt) + "</div>" : '<div class="note">Tickets are not on sale now.</div>';
    return '<div class="it"><div class="nm"><b>' + esc(e.name) + "</b></div>" +
      '<div class="bl">' + esc([e.start, e.venue].filter(Boolean).join(" · ")) + "</div>" + types + buy + "</div>";
  }).join("");
  // 0.56.0: the provider the business connected (Ticket Tailor or Humanitix); each sentence is in the card's languages.
  const where = d.provider === "Humanitix" ? "Tickets are bought and paid for on Humanitix, not here." : "Tickets are bought and paid for on Ticket Tailor, not here.";
  return head + '<div class="list">' + rows + "</div>" + '<div class="note">' + where + "</div>" + errLine() + links("tickets");
}
// ---- Who should I meet, meeting requests and My calendar (version 0.84.0) ----
// Who should I meet ranks what the event published against the customer's own words. A meeting request goes to one
// exhibitor through the event's own msg2ai account, after "Check before sending". My calendar is the attendee's own
// agenda in msg2ai, opened with their own agenda link: its session lives in this card only, never in the widget state
// (which the assistant can read), like My registration's.
function meetFormView() {
  const o = opt("meet");
  return '<div class="form">' + top(o ? o.title : "Who should I meet?") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    field("wlook", "What are you looking for?", { type: "textarea", placeholder: "What your company does, and who or what you hope to find here" }) +
    field("woffer", "What do you offer?", { optional: true }) + errLine() +
    '<div class="actions">' + primary("Find who to meet", "meetgo") + '<button class="btn" data-view="menu">← Menu</button></div>' +
    '<div class="note">' + "Matched by the words in what the event published. It is not a recommendation." + "</div></div>";
}
function meetView() {
  const d = state.data.meet || {};
  const o = opt("meet");
  const cs = d.companies || [], ss = d.speakers || [], biz = d.business || "the event";
  const head = top(o ? o.title : "Who should I meet?") + (d.lookingFor ? '<div class="sum"><div><span>' + esc([d.lookingFor, d.offers].filter(Boolean).join(" · ")) + "</span></div></div>" : "");
  const again = '<div class="actions" style="margin-top:12px"><button class="btn" data-act="meetagain">Change what I look for</button></div>';
  if (!cs.length && !ss.length) return head + '<div class="empty">' + "Nothing published here mentions that. Try other words." + "</div>" + errLine() + again;
  const why = (x) => ((x.reasons || []).length ? '<div class="bl">' + esc(x.reasons.join(" · ")) + "</div>" : "");
  const text = (x) => '<div class="nm"><b>' + esc(x.name) + (x.stand ? '<span class="lvl">Stand ' + esc(x.stand) + "</span>" : "") + '</b><span class="qlabel">' + esc((x.kind === "sponsor" ? x.role || x.category : x.category) || "") + "</span></div>" +
    (x.description ? '<div class="bl clamp">' + esc(x.description) + "</div>" : "") + why(x);
  const companies = cs.length ? '<div class="cat">Companies</div><div class="list">' + cs.map((x) => "logo" in x
    ? '<div class="it mb"><button class="rowb" data-exh="' + esc(x.id) + '">' + mlogo(x) + "<div>" + text(x) + "</div></button></div>"
    : '<div class="it"><button class="rowb" data-exh="' + esc(x.id) + '">' + text(x) + "</button></div>").join("") + "</div>" : "";
  const speakers = ss.length ? '<div class="cat">Speakers</div><div class="list">' + ss.map((x) => '<div class="it"><button class="rowb" data-spk="' + esc(x.id) + '"><div class="nm"><b>' + esc(x.name) + "</b></div>" +
    '<div class="bl clamp">' + esc([x.title, x.company].filter(Boolean).join(", ")) + "</div>" + why(x) + "</button></div>").join("") + "</div>" : "";
  const flyX = state.fly && state.exh[state.fly] && listPanel() ? state.exh[state.fly] : null;
  const flyS = evPanel() && String(state.fly || "").indexOf("spk:") === 0 ? state.spk[state.fly.slice(4)] : null;
  return head + companies + speakers + errLine() + again +
    '<div class="note">' + "Matched by the words in what the event published. It is not a recommendation." + '</div><div class="note" style="margin-top:4px">' + "You contact a company directly; nobody introduces you or passes a message on." + "</div>" +
    (flyX ? companyFly(flyX, biz, [flyX.kind === "sponsor" ? "Sponsor" : "Exhibitor", flyX.category].filter(Boolean).join(" · "), flyX.stand ? "Stand " + flyX.stand : "", "exhibitor and sponsor list", "exh") : "") +
    (flyS ? speakerFly(flyS, biz) : "") +
    (flySession() ? sessionFly(flySession(), biz) : "");
}
// The free meeting times the event set up in msg2ai, read when the form opens. None: the request carries no time.
async function mtTimesLoad() {
  state.mtTimes = null; state.f.mtslot = ""; state.mtDay = "";
  if (!inCard()) return;
  try {
    const sc = pickStructured(await oa().callTool("get_meeting_times", Object.assign({}, biz())));
    state.mtTimes = (sc && sc.meetingTimes && sc.meetingTimes.items) || [];
  } catch (e) { state.mtTimes = []; }
  if (state.view === "mtgform") render();
}
const mtSlot = () => (state.mtTimes || []).filter((t) => t.id === state.f.mtslot)[0] || null;
const mtSlotLabel = (t) => [t.day, [t.start, t.end].filter(Boolean).join("–"), t.where].filter(Boolean).join(", ");
function mtTimesBlock() {
  const all = state.mtTimes;
  if (all === null) return '<div class="note">Loading…</div>';
  if (!all || !all.length) return "";
  const days = all.map((t) => t.date).filter((d, i, a) => a.indexOf(d) === i).slice(0, 10);
  const day = days.indexOf(state.mtDay) >= 0 ? state.mtDay : days[0];
  const label = (d) => (all.filter((t) => t.date === d)[0] || {}).day || d;
  return '<div class="qlabel" style="margin-top:10px">Choose a time</div>' +
    (days.length > 1 ? '<div class="qs" style="margin:6px 0">' + days.map((d) => chip(esc(label(d)), "data-mtday", d, d === day)).join("") + "</div>" : '<div class="bl" style="margin:4px 0">' + esc(label(day)) + "</div>") +
    '<div class="qs" style="margin:6px 0 4px">' + chip("No fixed time", "data-mtslot", "", !state.f.mtslot) +
    all.filter((t) => t.date === day).slice(0, 40).map((t) => chip(esc([t.start, t.end].filter(Boolean).join("–")) + (t.where ? " <small>" + esc(t.where) + "</small>" : ""), "data-mtslot", t.id, t.id === state.f.mtslot)).join("") + "</div>";
}
function mtgFormView() {
  const o = opt("meeting"), att = Boolean(state.mtgAtt);
  return '<div class="form">' + top(o ? o.title : "Request a meeting") + '<div class="sum"><div><b>' + esc(state.mtg || "") + "</b><span>Meeting request</span></div></div>" +
    field("mtname", "Your name") + field("mtphone", "Your WhatsApp number", { type: "tel", placeholder: "+97455551234" }) + field("mtco", "Company", { optional: true }) +
    field("mtsub", "What is the meeting about?") + mtTimesBlock() + field("mtmsg", "Message", { type: "textarea", optional: true, placeholder: "For example when you are free" }) +
    '<label class="check"><input type="checkbox" id="mt-consent"' + (state.f.mtok ? " checked" : "") + "> <span>" + (att ? "I agree that this event's WhatsApp assistant messages me and this attendee about my request." : "I agree that this event's WhatsApp assistant messages me and this exhibitor about my request.") + "</span></label>" + errLine() +
    '<div class="actions">' + primary("Continue", "mtgo") + (att ? '<button class="btn" data-act="mcatt">Back</button>' : '<button class="btn" data-view="menu">← Menu</button>') + "</div>" +
    '<div class="note">' + (att ? "Nothing is sent until you check it and press Send. The attendee answers on WhatsApp." : "Nothing is sent until you check it and press Send. The exhibitor answers on WhatsApp.") + "</div></div>";
}
function meetingSentView() {
  const d = state.data.meetingSent || { lines: [] };
  return '<div class="sent"><b>' + "Meeting request saved" + "</b>" + (d.lines || []).map((l) => "<p>" + esc(l) + "</p>").join("") + "</div>" +
    '<div class="actions" style="margin-top:12px"><button class="btn" data-view="menu">← Menu</button>' + (opt("mycal") ? '<button class="btn" data-view="mycal">' + icon("mycal") + "My calendar</button>" : "") + "</div>";
}
const mc = () => state.mc || (state.mc = { step: "link" });
async function mcCall(args, view) {
  const o = opt("mycal");
  if (!o || !inCard()) { state.mc = { step: "link", message: "Open this in the card to use it: it cannot be done in the chat." }; state.view = "mycal"; render(); return; }
  state.busy = true; state.error = ""; render();
  let land = view || "mycal";
  try {
    const sc = pickStructured(await oa().callTool(o.tool, Object.assign({}, biz(), args)));
    state.busy = false;
    if (sc && sc.mycal) { state.mc = sc.mycal; if (sc.mycal.step !== "open") { land = "mycal"; state.mcAtt = null; state.mcOne = null; } }
    if (sc && sc.attendees) state.mcAtt = sc.attendees;
    if (sc && sc.attendee) state.mcOne = sc.attendee;
    if (sc && sc.problem) state.error = String(sc.problem);
    // A sent request: the typed number and message are cleared, as after a request to an exhibitor.
    if (sc && sc.meetingSent) { state.data.meetingSent = sc.meetingSent; state.f.mtphone = ""; state.f.mtok = false; state.f.mtmsg = ""; state.f.mtsub = ""; state.f.mtslot = ""; state.mtg = ""; state.mtgAtt = null; save(); land = "meetingSent"; }
  } catch (e) {
    state.busy = false;
    state.error = (e && e.message) || "That did not work. Try again in a moment.";
  }
  // The reminders are worked out from the clock: an open calendar is drawn again every minute, on screens with nothing being typed.
  if (!state.mcTick) state.mcTick = setInterval(() => { if (state.mc && state.mc.step === "open" && !state.busy && (state.view === "menu" || (state.view === "mycal" && !state.mcAdd))) render(); }, 60000);
  state.view = land;
  render();
}
// What starts within the hour, or is on now, on the attendee's open calendar.
function mcSoon() {
  const now = Date.now();
  return state.mc && state.mc.step === "open" ? (state.mc.items || []).filter((x) => x.endsAt > now && x.startsAt - now <= 3600000) : [];
}
function reminderBar() {
  const list = mcSoon().slice(0, 3);
  if (!list.length || !(state.view === "menu" || state.view === "mycal" || splitOn())) return "";
  const now = Date.now();
  return '<div class="notices" role="status">' + list.map((x) => '<div class="notice">' + icon("bell") + "<div><b>" + (x.startsAt <= now ? "Happening now" : "Starting soon") + "</b><span>" + esc([x.time, x.title, x.where].filter(Boolean).join(" · ")) + "</span></div></div>").join("") + "</div>";
}
function mycalView() {
  const o = opt("mycal"), m = mc();
  const head = top(o ? o.title : "My calendar") + (m.message ? '<div class="note" style="margin-top:0">' + esc(m.message) + "</div>" : "");
  if (m.step !== "open")
    return head + '<div class="form"><div class="hint">' + "Paste your own agenda link from this event's WhatsApp chat. It opens your saved sessions and your accepted meetings." + "</div>" +
      "<label><span>Your agenda link</span>" + '<input id="mc-link" type="url" autocomplete="off" placeholder="https://…/agenda/…"></label>' + errLine() +
      '<div class="actions">' + primary("Open my calendar", "mcgo") + '<button class="btn" data-view="menu">← Menu</button></div>' +
      '<div class="note">' + "Only you see this, in this card. Your calendar is not shown in the chat." + "</div></div>";
  const dis = state.busy ? " disabled" : "";
  const byDay = (list, row) => { let day = ""; return list.map((x) => { const sub = x.day !== day ? '<div class="cat">' + esc(x.day) + "</div>" : ""; day = x.day; return sub + row(x); }).join(""); };
  const line = (x) => '<div class="nm"><b>' + esc(x.title) + (x.kind === "meeting" ? '<span class="lvl">Meeting</span>' : "") + '</b><span class="qlabel">' + esc(x.time) + "</span></div>" +
    ([x.where, x.who].filter(Boolean).length ? '<div class="bl">' + esc([x.where, x.who].filter(Boolean).join(" · ")) + "</div>" : "");
  if (state.mcAdd) {
    const more = m.more || [];
    return head + '<div class="qlabel">Add sessions</div>' +
      (more.length ? '<div class="list">' + byDay(more, (x) => '<div class="it">' + line(x) + '<div class="actions" style="margin-top:8px"><button class="btn" data-mcsave="' + esc(x.id) + '"' + dis + ">Save</button></div></div>") + "</div>" : '<div class="empty">' + "Every session is on your calendar already." + "</div>") +
      errLine() + '<div class="actions" style="margin-top:12px"><button class="btn" data-act="mcadd">Back</button></div>';
  }
  const items = m.items || [];
  const rows = byDay(items, (x) => '<div class="it">' + line(x) + '<div class="actions" style="margin-top:8px">' +
    (x.kind === "session" ? '<button class="btn" data-mcrm="' + esc(x.id) + '"' + dis + ">Remove</button>" : /^https:\/\//.test(x.manage || "") ? '<button class="btn" data-href="' + esc(x.manage) + '">Open the meeting</button>' : "") + "</div></div>");
  return head + (items.length ? '<div class="list">' + rows + "</div>" : '<div class="empty">' + "Nothing on your calendar yet. Add sessions, or ask an exhibitor for a meeting." + "</div>") + errLine() +
    '<div class="actions" style="margin-top:12px"><button class="btn" data-act="mcadd">Add sessions</button><button class="btn" data-act="mcatt">' + icon("meet") + "Attendees</button>" +
    (calFile(m.file) && items.length ? '<button class="btn" data-href="' + esc(m.file) + '">' + icon("bell") + "Calendar file</button>" : "") +
    '<button class="btn" data-act="mclist"' + dis + '>Refresh</button><button class="link" data-act="mcreset">Close my calendar</button></div>' +
    '<div class="note">' + "Times are the event's local time. A reminder shows here when something starts within the hour." + '</div><div class="note" style="margin-top:4px">' + "The calendar file reminds you 15 minutes before." + '</div><div class="note" style="margin-top:4px">' + "Only you see this, in this card. Your calendar is not shown in the chat." + "</div>";
}
// The other attendees who agreed to meeting requests, for an attendee who opened their own calendar. Names, and on
// one attendee's screen their role, company and bio: never a phone number, which the card is not given.
function mcAttView() {
  const d = state.mcAtt || { items: [], query: "" };
  const items = d.items || [];
  return top("Attendees") +
    '<div class="find"><input type="search" id="mc-q" data-enter="mcfind" value="' + esc(d.query || "") + '" placeholder="A name"><button class="btn" data-act="mcfind"' + (state.busy ? " disabled" : "") + '>Search</button></div><div style="height:8px"></div>' +
    (state.busy && !items.length ? '<div class="note">Loading…</div>'
      : items.length ? '<div class="list">' + items.map((x) => '<div class="it"><button class="rowb" data-att="' + esc(x.id) + '"><div class="nm"><b>' + esc(x.name) + "</b></div></button></div>").join("") + "</div>"
      : '<div class="empty">' + (d.query ? "No attendee matches that name." : "No attendee here takes meeting requests yet.") + "</div>") +
    (d.more ? '<div class="note">' + "There are more: search by name." + "</div>" : "") + errLine() +
    '<div class="actions" style="margin-top:12px"><button class="btn" data-view="mycal">Back</button></div>' +
    '<div class="note">' + "Only attendees who agreed to meeting requests are listed. Their phone numbers are not shown." + "</div>";
}
function mcOneView() {
  const x = state.mcOne;
  if (!x || x.gone) return top("Attendees") + '<div class="empty">' + "This attendee no longer takes meeting requests." + '</div><div class="actions" style="margin-top:12px"><button class="btn" data-act="mcatt">Back</button></div>';
  return top(x.name) + (x.role || x.company ? '<div class="sum"><div><b>' + esc(x.role || x.company) + "</b><span>" + esc(x.role ? x.company : "") + "</span></div></div>" : "") +
    (x.bio ? '<p class="about" style="margin:0 0 4px">' + esc(x.bio) + "</p>" : "") + errLine() +
    '<div class="actions" style="margin-top:14px"><button class="btn" data-attmtg="1">' + icon("meeting") + 'Request a meeting</button><button class="btn" data-act="mcatt">Back</button></div>' +
    '<div class="note">' + "Only attendees who agreed to meeting requests are listed. Their phone numbers are not shown." + "</div>";
}
function enquiryView() {
  const o = opt("enquiry");
  return '<div class="form">' + top(o ? o.title : "Send an enquiry") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    '<div class="qlabel">About</div><div class="qs">' + TOPICS.map((t) => chip(esc(t), "data-etopic", t, v("etopic") === t)).join("") + "</div>" +
    field("emessage", "Your enquiry", { type: "textarea", placeholder: "What you would like to know or arrange" }) + field("ecompany", "Company", { optional: true }) + whoFields() + errLine() +
    '<div class="actions">' + primary("Send enquiry", "enquiry") + '</div><div class="note" style="margin-top:0">The organisers reply by email. You get a reference.</div></div>' + links("enquiry");
}

function requestView() {
  const k = state.pick || {};
  if (trip1() && k.type === "stay") return tripRequestView();
  const request = opt("request");
  const title = request ? request.title : "Request";
  let summary = "", extra = "";
  if (k.type === "order") { const items = nav() ? Object.keys(state.cart).filter((id) => state.cart[id]).map((id) => state.items[id] || { id: id, name: id }) : (state.data.catalog || { items: [] }).items.filter((x) => state.cart[x.id]); summary = items.map((x) => state.cart[x.id] + " × " + x.name).join(", "); extra = field("when", "Pickup time", { optional: true, placeholder: "e.g. today 5:30pm" }); }
  else if (k.type === "stay") { const a = state.data.availability || {}; summary = k.name + " · " + (a.when || "") + " · " + k.total; }
  else if (k.type === "appt") summary = k.name + " · " + k.date + " at " + k.time;
  else if (k.type === "quote") { summary = k.name + (k.size ? " · " + k.size : ""); extra = field("location", "Address or ZIP code", { optional: true }); }
  else extra = field("topic", "Subject", { placeholder: "A short title" }) + field("message", "Details", { type: "textarea", placeholder: "What you need, in your own words" });
  return '<div class="form">' + top(title) + (summary ? '<div class="sum"><div><span>' + esc(summary) + "</span></div></div>" : "") + extra + whoFields() +
    (k.type === "track" ? "" : field("notes", "Anything else?", { optional: true })) +
    (k.type !== "track" && trailLines().length ? '<div class="sum trail"><div><b>Sent with your request</b>' + trailLines().map((l) => "<span>" + esc(l) + "</span>").join("") + '<button class="link" data-act="notrail">Leave these out</button></div></div>' : "") + errLine() +
    '<div class="actions">' + primary("Send request", "request") + '<button class="btn" data-act="unpick">Back</button></div>' +
    '<div class="note">The business confirms every request itself. Nothing is booked, held or charged here.</div></div>';
}
// 0.13.0: the pay step. The total and the provider come from the server; the card only opens the provider's own page
// (card details are never typed here) and asks the status tool whether it was paid.
function payBox(s) {
  const pay = s.pay;
  if (!pay || !/^https:\/\//.test(pay.url)) return "";
  state.payRef = s.reference;
  return '<div class="pay"><div class="amt"><div><span>To pay' + (pay.testMode ? '<span class="tag">TEST</span>' : "") + "</span><b>" + esc(pay.total) + "</b></div><span>" + esc(pay.provider) + " checkout</span></div>" +
    '<div class="actions"><button class="primary" data-href="' + esc(pay.url) + '"' + (pay.back ? ' data-back="1"' : "") + '>Pay now</button>' + (opt("status") && !pay.door ? '<button class="btn" data-act="paid">I\u2019ve paid</button>' : "") + "</div>" +
    "<p>You pay on " + esc(pay.provider) + "\u2019s page, in the business\u2019s name. Card details are never entered in the chat." + (pay.testMode ? " Test mode: no real money; use the test card 4242 4242 4242 4242." : "") + " The page stays open for 30 minutes.</p></div>";
}
function sentView() {
  const s = state.data.sent || { lines: [] };
  if (trip1() && s.reference) return tripSentView();
  const box = payBox(s);
  // A card that draws the pay step drops the same link from the plain buttons.
  const others = box ? (s.links || []).filter((l) => !s.pay || l.href !== s.pay.url) : s.links;
  return '<div class="sent"><b>' + esc(s.title || "Request sent") + '</b><p>Reference <strong>'  + esc(s.reference) + "</strong></p>" + s.lines.map((l) => "<p>" + esc(l) + "</p>").join("") + '<p class="note">' + esc(s.note) + "</p></div>" + box + '<div class="actions" style="margin-top:12px"><button class="btn" data-view="menu">← Menu</button>' + (s.whatsapp ? '<button class="btn wa" data-href="' + esc(s.whatsapp) + '">' + icon("whatsapp") + "Message on WhatsApp</button>" : "") + linkButtons(others) + contactButton() + "</div>";
}
// 0.67.0: what a request would send, before anything is sent. Send sends it with the customer's yes; Change goes back
// to the form it came from (or the menu, when the assistant asked for it in the chat).
// 0.74.0: the business's WA Survey. The number and the tick go to "Check before sending"; nothing is sent before Send.
function surveyView() {
  const o = opt("survey");
  return '<div class="form">' + top(o ? o.title : "Take our survey") + '<div class="hint">' + esc((o && o.description) || "") + "</div>" +
    field("svphone", "Your WhatsApp number", { type: "tel", placeholder: "+97455551234" }) +
    '<label class="check"><input type="checkbox" id="sv-consent"' + (state.f.svok ? " checked" : "") + "> <span>" + "I agree to receive this survey on WhatsApp from this business." + "</span></label>" + errLine() +
    '<div class="actions">' + primary("Continue", "svgo") + '<button class="btn" data-view="menu">← Menu</button></div>' +
    '<div class="note">' + "Nothing is sent until you check it and press Send. Reply STOP on WhatsApp to stop messages." + "</div></div>";
}
function surveySentView() {
  const d = state.data.surveySent || { lines: [] };
  return '<div class="sent"><b>' + "Sent to your WhatsApp" + "</b>" + (d.lines || []).map((l) => "<p>" + esc(l) + "</p>").join("") + "</div>" +
    '<div class="actions" style="margin-top:12px"><button class="btn" data-view="menu">← Menu</button></div>';
}
function confirmView() {
  const c = state.data.confirm || { lines: [] };
  return top("Check before sending") + '<div class="sent"><b>' + esc(c.title || "Your request") + "</b><p><strong>" + esc(c.business || "") + "</strong></p>" + (c.lines || []).map((l) => "<p>" + esc(l) + "</p>").join("") +
    '<p class="note">Nothing has been sent yet. Check your details, then press Send.</p></div>' + errLine() +
    '<div class="actions" style="margin-top:12px">' + primary("Send", "confirmsend") + (nav() && state.hist.length ? '<button class="btn" data-act="back">Change</button>' : '<button class="btn" data-view="menu">← Menu</button>') + "</div>";
}
// 0.4.0: from a sent request, the business's contact details are one tap away.
function contactButton() {
  const i = state.options.findIndex((o) => o.kind === "contact");
  return nav() && i >= 0 ? '<button class="btn" data-open="' + i + '">' + esc(state.options[i].title) + "</button>" : "";
}
function whatsappView() {
  const w = state.data.whatsapp || { steps: [] };
  return '<div class="sent"><b>' + esc(w.title) + "</b><ol>" + w.steps.map((s) => "<li>" + esc(s) + "</li>").join("") + '</ol><p class="note">' + esc(w.note) + '</p></div><div class="actions" style="margin-top:12px"><button class="btn wa" data-href="' + esc(w.link) + '">' + icon("whatsapp") + 'Open WhatsApp</button><button class="btn" data-view="menu">← Menu</button></div>';
}

function requestArgs() {
  const k = state.pick || {};
  const base = Object.assign({}, who(), clean({ notes: [v("notes")].concat((state.pick || {}).type === "track" ? [] : trailLines()).filter(Boolean).join("\n").slice(0, 1800) }));
  if (k.type === "order") { need(cartCount() > 0, "Choose at least one item."); return Object.assign(base, { items: Object.keys(state.cart).filter((id) => state.cart[id]).map((id) => ({ id, quantity: state.cart[id] })), fulfilment: "pickup" }, clean({ when: v("when") })); }
  if (k.type === "stay") return Object.assign(base, clean({ option: k.id, start: v("start"), end: v("end"), guests: num("guests") }));
  if (k.type === "appt") return Object.assign(base, { service: k.id, date: k.date, time: k.time });
  if (k.type === "quote") return Object.assign(base, clean({ service: k.id, size: k.size, location: v("location") }));
  need(v("topic"), "Add a subject."); need(v("message"), "Add the details.");
  delete base.notes;
  return Object.assign(base, { topic: v("topic"), message: v("message") });
}
// ---- The business's own forms (version 0.33.0, custom-forms.ts) ----
// plugin.customForms holds each form's title and fields; the card draws them as plain text and inputs, and sends the
// form with the form's own tool. The server checks every answer again.
const cform = (key) => (p().customForms || []).find((x) => x.key === key) || null;
const CF_INPUT = { number: "number", date: "date", time: "time" };
function cformView() {
  const f = cform(state.cf);
  if (!f) return menuView();
  const fields = (f.fields || []).map((x) => {
    const k = "c_" + f.key + "_" + x.key, opt = x.required ? "" : " <small>(optional)</small>";
    if (x.type === "select" || x.type === "boolean") {
      const choices = x.type === "boolean" ? ["Yes", "No"] : x.options || [];
      return '<div class="qlabel">' + esc(x.label) + opt + '</div><div class="qs">' + choices.map((o) => chip(esc(o), 'data-csel="' + esc(k) + '" data-val', o, v(k) === o)).join("") + "</div>";
    }
    return field(k, x.label, { type: x.type === "textarea" ? "textarea" : CF_INPUT[x.type] || "text", optional: !x.required });
  }).join("");
  return '<div class="form">' + top(f.title) + '<div class="hint">' + esc(f.when) + "</div>" +
    '<div class="row">' + field("name", "Your name") + field("email", "Your email", { type: "email" }) + "</div>" + field("phone", "Phone", { type: "tel", optional: true }) +
    fields + errLine() + '<div class="actions">' + primary("Send", "cform") + "</div>" +
    (state.rf != null && state.options[state.rf] ? '<button class="link" data-gform="1">Or send as a general request</button>' : "") +
    '<div class="note">' + esc(p().businessName || p().title || "The business") + " replies by email. Nothing is booked, held or charged here.</div></div>";
}
function cformArgs(f) {
  need(v("name"), "Add your name so the business can reply.");
  need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email")), "Add a valid email so the business can reply.");
  const args = clean({ name: v("name"), email: v("email"), phone: v("phone") });
  (f.fields || []).forEach((x) => {
    const val = v("c_" + f.key + "_" + x.key);
    if (x.required) need(val, "Fill in: " + x.label + ".");
    if (!val) return;
    if (x.type === "boolean") args[x.key] = val === "Yes";
    else if (x.type === "number") { const n = Number(val); need(Number.isFinite(n), x.label + " must be a number."); args[x.key] = n; }
    else args[x.key] = val;
  });
  return args;
}
// ---- Account menu (version 0.19.0) ----
// The business's own server declares these entries (plugin.account); the card only draws them. "form" asks for
// fields and runs a tool, "list" shows a tool's items and opens one, "chat" hands over to the chat.
const acct = { item: null, rows: [], row: null, detail: null, sel: {}, picks: {}, done: "", note: "", from: "" };
const aitems = () => p().account || [];
const aitem = (key) => aitems().find((x) => x.key === key) || null;
const at = (o, path) => String(path || "").split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
const shown = (x, as) => {
  if (x == null || typeof x === "object") return "";
  if (as === "date") { const d = new Date(x); if (!isNaN(d.getTime())) return d.toLocaleDateString(curLang(), { day: "numeric", month: "short", year: "numeric" }); }
  return String(x);
};
const canCall = () => Boolean(p().inCard && oa() && oa().callTool);
async function acall(tool, args) { return pickStructured(await oa().callTool(tool, clean(args || {}))) || {}; }
const picked = (it) => (it.pick ? acct.sel[it.pick.tool] || null : null);
const withPick = (it, args) => { const s = picked(it); const o = Object.assign({}, it.args || {}, args || {}); if (it.pick && s) o[it.pick.arg] = s.value; return o; };
async function busyDo(fn) {
  state.busy = true; state.error = ""; render();
  try { await fn(); } catch (e) { state.error = (e && e.message) || "That did not work."; if (state.view === "await") state.view = "aform"; }
  state.busy = false; render();
}
async function loadPicks(it) {
  if (!it.pick || acct.picks[it.pick.tool]) return;
  const r = await acall(it.pick.tool, {});
  const rows = (Array.isArray(r.items) ? r.items : []).map((x) => ({ value: shown(at(x, it.pick.value)), label: shown(at(x, it.pick.label)) })).filter((x) => x.value).slice(0, 12);
  acct.picks[it.pick.tool] = rows;
  if (!acct.sel[it.pick.tool] && rows[0]) acct.sel[it.pick.tool] = rows[0];
}
async function loadList(it) { const r = await acall(it.tool, withPick(it)); acct.rows = Array.isArray(r.items) ? r.items.slice(0, 50) : []; }
function openAccount(key, from) {
  const it = aitem(key);
  if (!it) return;
  // Without a card that can run tools, the chat does it: the assistant calls the tool, and asks for sign-in.
  if (!canCall()) { ask(it.example); return; }
  acct.item = it; acct.from = from || ""; acct.rows = []; acct.row = null; acct.detail = null; acct.done = "";
  state.view = it.mode === "list" ? "alist" : "aform";
  busyDo(async () => {
    await loadPicks(it);
    if (it.pick && !picked(it)) throw new Error("There is nothing to choose from yet. Ask in the chat to create one.");
    if (it.mode === "list") await loadList(it);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A longer job (a report): ask until it is ready, then open it. Leaving the screen stops the asking.
async function awaitDone(it, first) {
  const w = it.wait, id = at(first, w.from);
  if (id == null) throw new Error("That did not start. Try again.");
  acct.note = w.message; state.view = "await"; render();
  for (let i = 0; i < 40; i++) {
    await sleep(6000);
    if (state.view !== "await") return;
    const r = await acall(w.tool, { [w.arg]: id });
    const st = shown(at(r, w.path));
    if ((w.failed || []).indexOf(st) >= 0) throw new Error("That could not be finished. Try again.");
    if ((w.done || []).indexOf(st) >= 0) {
      const target = w.open ? aitem(w.open) : null;
      if (target && target.open) { acct.item = target; acct.from = ""; acct.row = r; acct.detail = r; acct.rows = []; state.view = "adetail"; }
      else { acct.done = it.done || "Done."; state.view = "adone"; }
      return;
    }
  }
  acct.done = "Still working. Open it again in a minute."; state.view = "adone";
}
const atop = (title, back) => '<div class="bar-top"><h3>' + esc(title) + '</h3><span class="navs">' + (back ? '<button class="link" data-aback="' + esc(back) + '">← Back</button>' : "") + '<button class="link" data-view="menu">Menu</button></span></div>';
function apickBar(it) {
  if (!it.pick) return "";
  const rows = acct.picks[it.pick.tool] || [], s = picked(it);
  if (!rows.length) return "";
  return '<div class="qlabel">' + esc(it.pick.title) + '</div><div class="qs">' + rows.map((r) => chip(esc(r.label || r.value), "data-apick", r.value, Boolean(s && s.value === r.value))).join("") + "</div>";
}
// When the card's own call fails (most often: not signed in yet), the chat can do it and ask for sign-in.
const achat = () => (state.error && acct.item ? '<div class="actions" style="margin-top:8px"><button class="btn" data-ask="' + esc(acct.item.example) + '">Continue in the chat</button></div><div class="note">If you have not signed in yet, the chat asks you to.</div>' : "");
const alinks = (it) => (it.links || []).map((l) => '<button class="btn" data-aopen="' + esc(l.key) + '" data-afrom="' + esc(it.key) + '">' + esc(l.label) + "</button>").join("");
function aformView() {
  const it = acct.item;
  if (!it) return menuView();
  const fields = (it.fields || []).map((f) => f.type === "select"
    ? '<div class="qlabel">' + esc(f.label) + '</div><div class="qs">' + (f.options || []).map((o) => chip(esc(o), 'data-asel="' + esc(f.arg) + '" data-val', o, v("a_" + f.arg) === o)).join("") + "</div>"
    : field("a_" + f.arg, f.label, { type: f.type === "textarea" ? "textarea" : "text", placeholder: f.placeholder, optional: !f.required })).join("");
  return '<div class="form">' + atop(it.title, acct.from) + '<div class="hint">' + esc(it.description) + "</div>" + apickBar(it) + fields + errLine() +
    '<div class="actions" style="margin-top:12px">' + primary(it.submit || (it.mode === "chat" ? "Start" : "Save"), "asend") + "</div>" + achat() + "</div>";
}
function awaitView() {
  return '<div class="sent"><b>Working…</b><p>' + esc(acct.note) + '</p></div><div class="actions" style="margin-top:12px"><button class="btn" data-view="menu">← Menu</button></div>';
}
function adoneView() {
  const it = acct.item || {}, from = acct.from ? aitem(acct.from) : null;
  return '<div class="sent"><b>' + esc(acct.done) + '</b></div><div class="actions" style="margin-top:12px">' +
    (from ? '<button class="btn go" data-aopen="' + esc(from.key) + '">' + esc(from.title) + "</button>" : "") +
    (it.mode === "form" && (it.fields || []).length ? '<button class="btn" data-aopen="' + esc(it.key) + '" data-afrom="' + esc(acct.from) + '">Add another</button>' : "") +
    alinks(it) + '<button class="btn" data-view="menu">← Menu</button></div>';
}
function alistView() {
  const it = acct.item;
  if (!it) return menuView();
  const d = it.item || { title: "name", meta: [] };
  const rows = acct.rows.map((x, i) => {
    const meta = (d.meta || []).map((m) => { const val = shown(at(x, m.path), m.as); return val ? (m.label ? esc(m.label) + " " : "") + esc(val) : ""; }).filter(Boolean).join(" · ");
    const badge = d.badge ? shown(at(x, d.badge)) : "";
    const title = (shown(at(x, d.title)) || "(no title)").slice(0, 140);
    const inner = '<div class="nm"><b class="clamp">' + esc(title) + "</b>" + (badge ? '<span class="tag">' + esc(badge) + "</span>" : "") + "</div>" + (meta ? '<div class="bl">' + meta + "</div>" : "");
    return '<div class="it">' + (it.open ? '<button class="rowb" data-arow="' + i + '">' + inner + "</button>" : inner) + "</div>";
  }).join("");
  const more = alinks(it);
  return atop(it.title, acct.from) + apickBar(it) + errLine() +
    (state.busy ? '<div class="empty">Loading…</div>' : rows ? '<div class="list" style="margin-top:10px">' + rows + "</div>" : state.error ? "" : '<div class="empty">' + esc(it.empty || "Nothing here yet.") + "</div>") +
    (more ? '<div class="more">' + more + "</div>" : "") + achat();
}
function adetailView() {
  const it = acct.item, x = acct.detail, o = it && it.open;
  if (!it || !o || !x) return menuView();
  const vw = o.view || { title: "", fields: [], sections: [] };
  const fields = (vw.fields || []).map((f) => { const val = shown(at(x, f.path), f.as); return val ? "<div><b>" + esc(val) + "</b><span>" + esc(f.label) + "</span></div>" : ""; }).join("");
  const block = (t) => '<div class="it"><div class="bl pre">' + esc(t) + "</div></div>";
  const sections = (vw.sections || []).map((sec) => {
    const val = at(x, sec.path);
    let body = "";
    if (Array.isArray(val)) body = val.slice(0, 20).map((e) => {
      if (e && typeof e === "object") { if (!sec.item) return ""; const t = shown(at(e, sec.item.title)), b = sec.item.text ? shown(at(e, sec.item.text)) : ""; return t || b ? '<div class="it">' + (t ? '<div class="nm"><b>' + esc(t) + "</b></div>" : "") + (b ? '<div class="bl pre">' + esc(b) + "</div>" : "") + "</div>" : ""; }
      return shown(e) ? block(shown(e)) : "";
    }).join("");
    else if (shown(val)) body = block(shown(val));
    return body ? '<div class="qlabel" style="margin-top:12px">' + esc(sec.label) + '</div><div class="list">' + body + "</div>" : "";
  }).join("");
  // 0.20.0: Send by email / Send on WhatsApp, only when the record has a text to send.
  const sends = (o.send || []).map((sd, i) => (asendText(sd, x) ? '<button class="btn' + (sd.via === "whatsapp" ? " wa" : "") + '" data-asendto="' + i + '">' + icon(sd.via === "whatsapp" ? "whatsapp" : "mail") + esc(sd.label) + "</button>" : "")).join("");
  const acts = sends + (o.actions || []).map((a, i) => '<button class="btn go" data-aact="' + i + '"' + (state.busy ? " disabled" : "") + ">" + esc(a.label) + "</button>").join("");
  return atop((shown(at(x, vw.title)) || it.title).slice(0, 80), acct.rows.length ? "list" : "") +
    (state.busy ? '<div class="empty">Loading…</div>' : (fields ? '<div class="sum sm">' + fields + "</div>" : "") + sections) + errLine() +
    (acts && !state.busy ? '<div class="actions" style="margin-top:12px">' + acts + "</div>" : "") +
    (sends && !state.busy ? '<div class="note">Send opens your own mail app or WhatsApp with the text filled in. You send it yourself.</div>' : "");
}
// The text a send button carries: the record's own draft, or the fallback the menu names.
const asendText = (sd, x) => shown(at(x, sd.body)) || (sd.orBody ? shown(at(x, sd.orBody)) : "");
// A draft may open with its subject ("Subject: ..." then a blank line): email keeps it apart, WhatsApp drops it.
function asplit(text) {
  const m = String(text).match(/^\s*Subject:[ \t]*([^\n]*)\n+([\s\S]*)$/i);
  return m ? { subject: m[1].trim().slice(0, 200), body: m[2].trim() } : { subject: "", body: String(text).trim() };
}
function asendOpen(sd, x) {
  const d = asplit(asendText(sd, x));
  const to = sd.to ? shown(at(x, sd.to)).trim() : "";
  let href;
  if (sd.via === "whatsapp") {
    const digits = to.replace(/[^0-9]/g, "");
    href = "https://wa.me/" + (digits.length >= 7 && digits.length <= 15 ? digits : "") + "?text=" + encodeURIComponent(d.body.slice(0, 3000));
  } else {
    const ok = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(to);
    href = MAIL_PAGE + "#" + (ok ? "to=" + encodeURIComponent(to) + "&" : "") + (d.subject ? "subject=" + encodeURIComponent(d.subject) + "&" : "") + "body=" + encodeURIComponent(d.body.slice(0, 6000));
  }
  if (oa() && oa().openExternal) oa().openExternal({ href, redirectUrl: false }); else window.open(href, "_blank", "noopener");
}

function openOption(i) {
  const o = state.options[i];
  if (!o) return;
  // 0.112.0, full screen: the events are already listed on the left under the menu; the option goes to them there
  // instead of listing them again on the right.
  // 0.118.0: under a layout, the layout's Events calendar button goes to the list beneath it.
  const hl = p().layoutHome && evHome() && o === opt("lookup") && document.querySelector(".homelist");
  if (hl) { hl.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  const ml = p().eventsMenu && splitOn() && o === opt("lookup") && document.querySelector(".pane.l .menuev");
  if (ml) { ml.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  state.error = ""; state.hint = "";
  if (o.kind === "account") { openAccount(o.key, ""); return; }
  // 0.33.0: one of the business's own forms. Where the card cannot run tools, the chat fills it in.
  if (o.kind === "customform") { if (!inCard() || !cform(o.key)) { ask(o.example); return; } state.cf = o.key; state.rf = null; state.view = "cform"; render(); return; }
  // 0.93.0 (formSlots): the request or enquiry option a form is assigned to opens that form, with the built-in
  // form kept one link away (the fallback under the form remembers the option in state.rf).
  if (o.form && cform(o.form)) { state.cf = o.form; state.rf = i; state.view = "cform"; render(); return; }
  // 0.90.0 (reservations.ts): Make a reservation opens the business's booking page, or its own form for it.
  if (o.kind === "reserve") {
    const t = o.reserve || {};
    const link = t.link ? (p().actions || []).find((a) => a.key === t.link) : null;
    if (link) { openLink(link.href); return; }
    if (t.form && (p().forms || []).some((f) => f.id === t.form)) { state.data.forms = { items: p().forms }; state.formSel = t.form; state.view = "forms"; render(); return; }
    ask(o.example); return;
  }
  if (o.kind === "contact") { run(o.tool, {}, o.example); return; }
  // 0.74.0: the business's WA Survey opens its short form: the customer's own WhatsApp number and their agreement.
  if (o.kind === "survey") { if (!inCard()) { ask(o.example); return; } state.view = "survey"; render(); return; }
  // 0.84.0: Who should I meet opens its short form; Request a meeting opens the exhibitors to choose one; My
  // calendar opens on its own screen and never goes to the chat.
  if (o.kind === "meet") { if (!inCard()) { ask(o.example); return; } state.view = "meetform"; render(); return; }
  if (o.kind === "meeting") { const x = opt("exhibitors"); if (!inCard() || !x) { ask(o.example); return; } state.pickMtg = true; state.f.xq = ""; run(x.tool, {}, o.example); return; }
  if (o.kind === "mycal") { state.mcAdd = false; state.view = "mycal"; render(); return; }
  // 0.122.0: an activity opens in the card; where the card cannot run tools, the chat is asked instead.
  if (o.kind === "activity") { if (!inCard()) { ask(o.example); return; } run(o.tool, { activity: o.key }, o.example); return; }
  // 0.58.0: My registration opens on its own screen; it never goes to the chat.
  if (o.kind === "myreg") { if (!state.mr || state.mr.step === "done") state.mr = { step: "email" }; state.view = "myreg"; render(); return; }
  // 0.42.0: a list of events opens on this month's events.
  if (o.kind === "lookup" && p().events && inCard()) { state.f.ecat = ""; state.f.eq = ""; run(o.tool, {}, o.example); return; }
  // 0.27.0: a hotel's Availability and price opens the booking screen on this month's calendar.
  if (o.kind === "lookup" && p().stayCal && inCard() && trip1()) { runStay(); return; }
  if (o.kind === "lookup" && p().stayCal && inCard()) { const q = state.sq || {}; run(o.tool, clean({ adults: q.adults || 2, children: q.children || 0, rooms: q.rooms || 1, start: q.start && q.end ? q.start : "", end: q.start && q.end ? q.end : "" }), o.example); return; }
  // 0.15.0: software products. Features, Pricing and Help open with their results; Support opens its form.
  if (o.kind === "features" || o.kind === "guides") { state.f[o.kind === "features" ? "fq" : "gq"] = ""; run(o.tool, {}, o.example); return; }
  if (o.kind === "pricing") { run(o.tool, {}, o.example); return; }
  if (o.kind === "support") { if (!inCard()) { state.open = i; state.view = "form"; render(); return; } state.view = "support"; render(); return; }
  // 0.18.0, event guide: Agenda, Speakers and Exhibitors open with their lists; an enquiry opens its form.
  if (o.kind === "agenda" || o.kind === "speakers" || o.kind === "exhibitors") { state.pickMtg = false; state.f.aq = ""; state.f.pq = ""; state.f.xq = ""; run(o.tool, {}, o.example); return; }
  // 0.55.0: Tickets opens with the business's upcoming events.
  if (o.kind === "tickets") { run(o.tool, {}, o.example); return; }
  if (o.kind === "enquiry") { if (!inCard()) { state.open = i; state.view = "form"; render(); return; } if (!v("etopic")) state.f.etopic = "Exhibiting"; state.view = "enquiry"; render(); return; }
  // 0.121.0: All property listings is drawn from the card's own data; without the card, the chat lists the homes.
  if (o.kind === "homes") { if (!inCard() || !p().homeList) { ask(o.example); return; } state.view = "homes"; render(); return; }
  // A home chosen in the listing leads the booking screen; opening it from the menu starts without one.
  if (o.kind === "lookup") state.homePick = "";
  // 0.48.0, the rental concierge: lists open with their results, Plan my stay and Which home fits with their forms.
  if (conc() && inCard()) {
    if (o.kind === "explore") { state.cpick = ""; run(o.tool, {}, o.example); return; }
    if (o.kind === "area") { state.ctopic = ""; run(o.tool, {}, o.example); return; }
    if (o.kind === "house") { state.f.hq = ""; run(o.tool, {}, o.example); return; }
    if (o.kind === "plan") { state.view = "planform"; render(); return; }
    if (o.kind === "match") { state.view = "matchform"; render(); return; }
  }
  // 0.50.0, trips day by day: Itineraries opens the list, My trip the code form.
  if (itin() && inCard()) {
    if (o.kind === "trips") { run(o.tool, {}, o.example); return; }
    if (o.kind === "mytrip") { state.view = "tripcode"; render(); return; }
  }
  // 0.22.0: a tour or a day pass opens its form, with the business's own locations to choose from.
  if ((o.kind === "tour" || o.kind === "daypass") && inCard() && vlocs(o.kind).length) { openVisit(o.kind, ""); return; }
  // 0.12.0: the member list opens unfiltered, by industry.
  if (o.kind === "members") { state.f.mq = ""; run(o.tool, {}, o.example); return; }
  // 0.72.0: Ranked shortlist asks what the person looks for first.
  if (o.kind === "shortlist" && inCard()) { state.view = "slform"; state.error = ""; render(); return; }
  // 0.62.0: a collection opens unfiltered.
  if (o.kind === "collection") { state.f.cq = ""; run(o.tool, {}, o.example); return; }
  // 0.88.0: the menu of dishes opens with its list: a hotel's room service menu, a restaurant's menu. It used to sit
  // under the rental concierge's kinds, so on every other business the button opened its question form instead.
  if (o.kind === "dishes") { state.f.dq = ""; run(o.tool, {}, o.example); return; }
  // 0.97.0: Plan a meal opens its short form; without a card that runs tools, the chat plans it.
  // 0.98.0 (mealPlanChat): Plan a meal hands the request to the chat, in the card's language; the assistant asks
  // what is missing and plans from the published menu.
  if (o.kind === "mealplan" && o.chat) { ask(tr(MEAL_ASK).split("{business}").join(p().businessName || p().title || "")); return; }
  if (o.kind === "mealplan") { if (!inCard()) { ask(o.example); return; } state.error = ""; state.view = "mealform"; render(); return; }
  // 0.25.0: committees, and news, events and newsletter, each on its own screen.
  if (o.kind === "forms") { state.formSel = ""; state.data.forms = { items: p().forms || [] }; state.view = "forms"; render(); return; }
  if (o.kind === "committees" || o.kind === "news" || o.kind === "social") { state.socNet = ""; run(o.tool, { section: o.kind }, o.example); return; }
  // 0.4.0: the business's published information and its questions and answers show in the card first.
  if (o.kind === "question" && nav() && inCard()) { state.open = i; run(o.tool, {}, "", () => { state.view = "form"; render(); }); return; }
  if (o.kind === "request" && inCard()) {
    // In the card a request starts from a result, so the customer picks a real option first.
    if (p().engine === "track") { state.pick = { type: "track" }; state.view = "request"; render(); return; }
    const first = state.options.findIndex((x) => x.kind === "lookup");
    state.open = first; state.hint = "Choose what you would like first, then send the request from the result."; state.view = "form"; render(); return;
  }
  state.open = i; state.view = "form"; render();
}

// A picked theme's look by name (card-themes.ts DECOR_BACKGROUNDS…DECOR_INTROS): data attributes the CSS above reads,
// a background layer behind #app, the tiles' entrance when a screen opens, the pointer for tilt and spotlight, and an
// intro once each time the card is shown. Only the named values are used; motion stops under prefers-reduced-motion.
const FX = { bgfx: ["aurora", "mesh", "grain"], surface: ["glass", "outline", "solid"], enter: ["rise", "fade", "pop"], hover: ["lift", "tilt", "spotlight"] };
const FX_INTROS = ["paint", "curtain", "bloom"];
const FX_ITEMS = ".grid>*,.it,.ev,.tcard,.efc,.ctile,.ltile";
let fxIntroShown = false, fxPointer = false, fxView = "";
const fxStill = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function applyFx() {
  const d = decor() || {}, root = document.documentElement.dataset;
  const pick = { bgfx: d.background, surface: d.surface, enter: d.enter, hover: d.hover };
  for (const k in FX) { if (FX[k].indexOf(pick[k]) >= 0) root[k] = pick[k]; else delete root[k]; }
  let fx = document.getElementById("fx");
  if (root.bgfx && !fx) { fx = document.createElement("div"); fx.id = "fx"; fx.setAttribute("aria-hidden", "true"); document.body.insertBefore(fx, document.body.firstChild); }
  if (fx) {
    // Grain is an SVG noise drawn in the card itself (no image).
    const grain = '<svg xmlns="http://www.w3.org/2000/svg"><filter id="fxn"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .9 0"/></filter><rect width="100%" height="100%" filter="url(#fxn)"/></svg>';
    if (root.bgfx === "grain" ? fx.dataset.k !== "grain" : fx.dataset.k === "grain") { fx.innerHTML = root.bgfx === "grain" ? grain : ""; fx.dataset.k = root.bgfx === "grain" ? "grain" : ""; }
  }
  if ((root.hover === "tilt" || root.hover === "spotlight") && !fxPointer) {
    fxPointer = true;
    document.addEventListener("pointermove", (e) => {
      const h = document.documentElement.dataset.hover;
      if (h !== "tilt" && h !== "spotlight") return;
      const el = e.target && e.target.closest ? e.target.closest(".tile,.tcard,.efc,.ev,.ctile,.ltile") : null;
      if (!el) return;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      el.style.setProperty("--mx", x + "px"); el.style.setProperty("--my", y + "px");
      el.style.setProperty("--rx", ((0.5 - y / r.height) * 8).toFixed(2) + "deg"); el.style.setProperty("--ry", ((x / r.width - 0.5) * 10).toFixed(2) + "deg");
    }, { passive: true });
  }
  if (!fxIntroShown && FX_INTROS.indexOf(d.intro) >= 0 && !fxStill()) {
    fxIntroShown = true;
    const cover = document.createElement("div"); cover.id = "fxi"; cover.className = d.intro; cover.setAttribute("aria-hidden", "true");
    document.body.appendChild(cover);
    let brush = null;
    if (d.intro === "paint") { brush = document.createElement("div"); brush.id = "fxb"; brush.setAttribute("aria-hidden", "true"); document.body.appendChild(brush); }
    setTimeout(() => { cover.remove(); if (brush) brush.remove(); }, 1300);
  }
}
// The tiles come in one after another only when a new screen opens, not each time the same screen is drawn again.
function enterFx(app) {
  const key = state.view + ":" + (state.open == null ? "" : state.open);
  const fresh = Boolean(document.documentElement.dataset.enter) && key !== fxView;
  fxView = key;
  app.classList.toggle("fx-in", fresh);
  if (fresh) app.querySelectorAll(FX_ITEMS).forEach((el, i) => { el.classList.add("fxi"); el.style.setProperty("--i", String(Math.min(i, 10))); });
}
function applyTheme(mode) {
  // A picked theme's named style (card-themes.ts): "sport" slants the tabs and tags; "terminal" is a green screen.
  const style = decor() && decor().style;
  if (style === "sport" || style === "terminal") document.documentElement.dataset.style = style; else delete document.documentElement.dataset.style;
  applyFx();
  const t = p().theme, root = document.documentElement.style;
  if (!t) return;
  root.setProperty("--a1", t.a1); root.setProperty("--a2", t.a2); root.setProperty("--ink", t.ink); root.setProperty("--glow", t.glow);
  // A theme's own light background (cream, off-white) is the card's background in light mode too, with the tiles
  // tinted from it and the accent; a dark one gives way to white there.
  const own = mode === "light" && lightColour(t.bg);
  // A terminal is a dark screen in light mode too.
  if (mode !== "light" || own || style === "terminal") root.setProperty("--bg", t.bg); else root.removeProperty("--bg");
  if (own) {
    root.setProperty("--card", "color-mix(in srgb," + t.bg + " 93%," + t.a1 + ")");
    root.setProperty("--card2", "color-mix(in srgb," + t.bg + " 86%," + t.a1 + ")");
  } else { root.removeProperty("--card"); root.removeProperty("--card2"); }
}
// A business's theme with a light background (its own colours, e.g. #fafafa) is drawn in light mode even in a dark
// host: its background under the dark mode's light text left titles, dates and prices white on white.
function lightColour(c) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || "").trim());
  if (!m) return false;
  const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6;
}
// While the card waits for an answer (state.busy): a moving bar along the top and three dots next to where the
// customer tapped, since inline the card's frame is as tall as the card and its top may be out of sight.
let tapY = 0;
// 0.166.0: the same elements as progressSvg in card-progress.ts. The words are checked again here, and the rest are numbers.
function progressMark(d) {
  const el = (t) => document.createElementNS("http://www.w3.org/2000/svg", t);
  const svg = el("svg"), C = { a1: "--a1", a2: "--a2", text: "--fg", muted: "--muted", line: "--line" };
  svg.setAttribute("class", "prg"); svg.setAttribute("width", d.w); svg.setAttribute("height", d.h); svg.setAttribute("viewBox", "0 0 " + d.w + " " + d.h); svg.setAttribute("aria-hidden", "true");
  (d.parts || []).forEach((s) => {
    if (["circle", "rect", "polyline"].indexOf(s.t) < 0) return;
    const x = el(s.t), color = "var(" + (C[s.c] || "--a1") + ")";
    Object.keys(s.a).forEach((k) => { if (/^(x|y|r|rx|cx|cy|width|height|points|pathLength|stroke-dasharray|stroke-dashoffset)$/.test(k)) x.setAttribute(k, s.a[k]); });
    if (s.s) { x.setAttribute("fill", "none"); x.setAttribute("stroke", color); x.setAttribute("stroke-width", s.s); x.setAttribute("stroke-linecap", "round"); x.setAttribute("stroke-linejoin", "round"); }
    else x.setAttribute("fill", color);
    if (s.m && /^[a-z]+$/.test(s.m[0])) { x.setAttribute("class", "prg-" + s.m[0]); x.style.animationDuration = s.m[1] + "ms"; x.style.animationDelay = s.m[2] - s.m[1] + "ms"; x.style.setProperty("--pb", s.m[3] + "px"); }
    svg.appendChild(x);
  });
  return svg;
}
document.addEventListener("click", (e) => { tapY = e.clientY || 0; }, true);
function busyMark() {
  let el = document.getElementById("busy");
  if (!el) {
    el = document.createElement("div");
    el.id = "busy"; el.hidden = true; el.setAttribute("role", "status"); el.setAttribute("aria-label", "Loading…");
    el.innerHTML = "<i></i><span><b></b><b></b><b></b></span>";
    document.body.appendChild(el);
  }
  // 0.166.0: the indicator the business picked (card-progress.ts), drawn from numbers and fixed words, in place of the dots.
  const own = p() && p().progress, key = own ? own.id : "";
  if (el.dataset.own !== key) {
    el.dataset.own = key;
    el.className = own ? "own" + (own.bar ? "" : " nobar") : "";
    const box = el.querySelector("span");
    if (own) box.replaceChildren(progressMark(own)); else box.innerHTML = "<b></b><b></b><b></b>";
  }
  el.classList.toggle("solid", Boolean(p() && p().progressSolid));
  el.hidden = !state.busy;
  if (state.busy) el.querySelector("span").style.top = Math.max(14, Math.min((window.innerHeight || 600) - 50, tapY - 58)) + "px";
}
function render() {
  busyMark();
  fitRoom();
  const t0 = p() && p().theme;
  const theme = t0 && lightColour(t0.bg) ? "light" : (oa() && oa().theme) || "dark";
  document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
  applyTheme(theme);
  if (nav()) track();
  const app = document.getElementById("app");
  // 0.35.0: a video that is playing is left alone when the card is drawn again for something else (a new theme).
  const playing = app.querySelector(".player iframe");
  if (state.view === "video" && state.vid && !state.vidBlocked && playing && playing.dataset.vid === (videoOf(state.vid) || {}).id) return;
  const views = { meetform: meetFormView, meet: meetView, mtgform: mtgFormView, meetingSent: meetingSentView, mycal: mycalView, mcatt: mcAttView, mcone: mcOneView, cform: cformView, mwrite: mwriteView, memberMessage: memberMessageView, memberMessages: memberMessagesView, shortlist: shortlistView, slform: slformView, aform: aformView, alist: alistView, adetail: adetailView, adone: adoneView, await: awaitView, item: itemView, option: optionView, info: infoView, events: eventsScreen, menu: menuView, form: formView, asked: askedView, catalog: catalogView, availability: availabilityView, slots: slotsView, estimate: estimateView, status: statusView, contact: contactView, request: requestView, sent: sentView, confirm: confirmView, whatsapp: whatsappView, members: membersView, member: memberView, collection: collectionView, collitem: collectionItemView, committees: committeesView, news: newsView, social: socialView, video: videoView, forms: formsView, collab: collabView, visitform: visitFormView, visit: visitView, directOffer: directOfferView, visits: visitsView, places: placesView, area: areaView, house: houseView, dishes: dishesView, mealform: mealFormView, mealPlan: mealPlanView, plan: planView, planform: planFormView, match: matchView, matchform: matchFormView, homes: homesView, trip: tripView, trips: () => (tripLayout() === "cards" ? tripsViewC() : tripsView()), tripcode: tripCodeView, itinerary: () => (tripLayout() === "cards" ? itineraryViewC() : itineraryView()), tday: () => (tripLayout() === "cards" ? tripDayViewC() : itineraryView()), tprices: () => (tripLayout() === "cards" ? tripPricesViewC() : tripPricesView()), features: featuresView, pricing: pricingView, guides: guidesView, support: supportView, agenda: agendaView, speakers: speakersView, speaker: speakerView, session: sessionView, exhibitors: exhibitorsView, exhibitor: exhibitorView, enquiry: enquiryView, tickets: ticketsView, myreg: myregView, survey: surveyView, surveySent: surveySentView, activity: activityView };
  // 0.147.0: the presentation takes the whole card, also in full screen, where the menu is otherwise on the left.
  if (state.view === "deck" && !(state.deck && deckOf())) { state.view = "menu"; state.deck = null; }
  if (state.view === "deck") { app.classList.remove("is-split"); app.innerHTML = deckView(); wireDeck(app); return; }
  // 0.113.0 (eventsHome): the home screen is the events list.
  const homeNow = state.plugin && evHome() && (state.view === "menu" || state.view === "events");
  const body0 = state.view === "loading" || !state.plugin ? '<div class="empty">Loading…</div>' : homeNow ? (layHome() || state.ev ? "" : menuExtras()) + (p().layoutHome ? homeBody() : eventsScreen()) : (views[state.view] || menuView)();
  const ownHead = layoutOwnHead(homeNow);
  // 0.87.0 (layoutInner): a layout that styles the screens behind the menu gets each of them inside its own class.
  const inner = state.plugin && state.view !== "menu" && state.view !== "loading" && views[state.view] && p().layoutInner && p().bound && activeLayout() && LAYOUTS[activeLayout()].inner;
  const body = inner ? '<div class="lay-' + activeLayout() + '-inner">' + body0 + "</div>" : body0;
  // A tool run from the menu (Availability and price on a hotel, Members, Agenda…) stays on the menu while it works and
  // when it fails, so the menu says so above its buttons: at the bottom of a tall card it is out of sight, and without
  // the error line a refused call looked like a tap that did nothing. The picker carries its own error line.
  const menuStatus = state.view === "menu" && state.plugin ? (nav() && state.busy ? '<div class="note">Working…</div>' : "") + (picker() ? "" : errLine()) : "";
  if (splitOn() && state.view !== "loading") {
    // 0.49.0, full screen on a computer: the menu stays on the left, and what the customer opened shows on the right.
    const menuHead = p().layoutHome && evHome() ? layHome() && Boolean(LAYOUTS[activeLayout()].own) : p().bound && activeLayout() && LAYOUTS[activeLayout()].own && !picker();
    const left = (menuHead ? "" : header() + decorMid()) + reminderBar() + noticeBar() + fullBar() + langBar() + (nav() && state.busy && state.view === "menu" ? '<div class="note">Working…</div>' : "") + (state.view === "menu" ? errLine() : "") + (evHome() ? (layHome() ? "" : menuExtras()) + evHomeLeft() : menuView() + menuEvents()) + cardFooter() + contactBar();
    // 0.113.0: beside the events list, the event that was opened, or the hint.
    const opened = evHome() && (state.view === "menu" || state.view === "events") ? evAll(state.data.events || state.menuEv).filter((e) => e.id === (state.efly || state.ev))[0] : null;
    const right = opened ? '<div class="epane">' + evSheet(opened) + "</div>" : evHome() && (state.view === "menu" || state.view === "events") ? '<div class="splithint"><b>Choose an event on the left</b><span>Its details open here. Questions you send to ' + esc(AI()) + " are answered in the chat beside the card.</span></div>" : state.view === "menu"
      ? '<div class="splithint"><b>Choose something on the left</b><span>It opens here, with its details. Questions you send to ' + esc(AI()) + " are answered in the chat beside the card.</span></div>"
      : body;
    app.innerHTML = topPicture() + decorTop(menuHead) + '<div class="split"><div class="pane l">' + left + '</div><div class="pane r">' + right + "</div></div>" + decorBottom();
    app.classList.add("is-split");
  } else {
    app.classList.remove("is-split");
    app.innerHTML = topPicture() + decorTop(ownHead) + (ownHead ? "" : header() + decorMid()) + reminderBar() + noticeBar() + fullBar() + langBar() + menuStatus + body + (state.view === "menu" || homeNow ? menuEvents() + cardFooter() + contactBar() : "") + decorBottom();
  }
  // A side panel opens level with what was tapped when the card is taller than the screen (inline in ChatGPT the
  // card's frame is as tall as the card, so a panel pinned to its top could open far above what the customer sees).
  // 0.141.0 (homeFocus): a new screen opens at its top, not at the point the last one was scrolled to (in full screen
  // the card scrolls itself; inline its frame is as tall as the card and this does nothing).
  if (p() && p().homeFocus && state.view !== state.shownView) toTop();
  state.shownView = state.view;
  placeSheet(app.querySelector(".fly .sheet"));
  if (state.view === "activity") mountActivity();
  enterFx(app);
  const pic = app.querySelector(".banner");
  if (pic) pic.addEventListener("error", () => pic.remove(), { once: true });
  // 0.25.0: a logo that does not load gives way to the store icon (the header) or the initials (a member).
  app.querySelectorAll("img[data-fit]").forEach(fitLogo);
  app.querySelectorAll("img[data-ev-img]").forEach((img) => img.addEventListener("error", () => img.remove(), { once: true }));
  // A picture of a menu layout or of a picture card that does not load leaves its frame empty, never a broken-picture mark.
  app.querySelectorAll(".scard img").forEach((img) => img.addEventListener("error", () => img.remove(), { once: true }));
  app.querySelectorAll('[class*="lay-"] img:not([data-fallback]):not([data-ev-img]):not([data-room-img]):not([data-fit]):not(.banner)').forEach((img) => { if (!img.closest(".scard")) img.addEventListener("error", () => { img.style.visibility = "hidden"; }, { once: true }); });
  app.querySelectorAll("img[data-room-img]").forEach((img) => img.addEventListener("error", () => { const c = img.closest(".room"); img.remove(); if (c) c.classList.remove("pic"); }, { once: true }));
  app.querySelectorAll("img[data-fallback]").forEach((img) => img.addEventListener("error", () => {
    const box = img.parentElement, f = img.dataset.fallback;
    if (!box) return;
    if (f === "store") { box.className = "ic"; box.innerHTML = icon("store"); return; }
    box.classList.add("mono"); box.innerHTML = esc(f);
  }, { once: true }));
  // 0.122.0: an activity's own element (.actbox) keeps its taps to itself (the kit's runtime handles them).
  const on = (sel, fn) => app.querySelectorAll(sel).forEach((el) => { if (!el.closest(".actbox")) el.addEventListener("click", () => fn(el)); });
  const lookup = opt("lookup"), request = opt("request"), status = opt("status");
  const guard = (fn) => { try { fn(); } catch (e) { state.error = (e && e.message) || "Check the form."; render(); } };
  on("[data-deck]", openDeck);
  // 0.159.0 (listIcons): an icon of a published list opens its entry, read with the list's own tool by its place in the list.
  on("[data-mwe]", (b) => { const w = p().icons, i = Number(b.dataset.mwe), x = w && w.list && (w.items || [])[i]; if (x) run(w.list.tool, { id: w.list.key + "-" + (i + 1) }, "Tell me about " + x.name + "."); });
  app.querySelectorAll("img[data-mwi]").forEach((img) => img.addEventListener("error", () => { const f = img.parentElement; f.classList.remove("img"); f.textContent = f.dataset.init; }, { once: true }));
  on("[data-open]", (b) => { const o = state.options[Number(b.dataset.open)]; if (o) tap("menu", o.title); openOption(Number(b.dataset.open)); });
  // 0.92.0: a form offered on a request screen opens the form screen the menu option opens.
  on("[data-cform]", (b) => { const f = cform(b.dataset.cform || ""); if (!inCard() || !f) return; state.cf = f.key; state.rf = null; state.view = "cform"; render(); });
  // 0.93.0 (formSlots): the fallback from an assigned form back to the built-in request form (state.rf holds the option).
  on("[data-gform]", () => { if (state.rf != null && state.options[state.rf]) { state.open = state.rf; state.view = "form"; render(); } });
  on("[data-emonth]", (b) => { if (b.dataset.emonth) { state.f.ecat = ""; state.f.eq = ""; run(lookup && lookup.tool, { month: b.dataset.emonth }, "Show me the events in " + b.dataset.emonth + "."); } });
  // 0.117.0 (filtersReset): a category clears the search words, and a new search clears the category.
  on("[data-ecat]", (b) => { state.f.ecat = b.dataset.ecat || ""; if (p().filtersReset) state.f.eq = ""; state.emore = 0; render(); });
  on("[data-emore]", () => { state.emore = (state.emore || 24) + 24; render(); });
  // 0.115.0: Next 30 days or All, from the events the card already has (a month asked for is put back first).
  on("[data-ewin]", (b) => { state.ewin = b.dataset.ewin; state.emore = 0; if (state.menuEv && state.data.events && state.data.events.monthLabel) state.data.events = state.menuEv; render(); });
  on("[data-eall]", () => { state.f.ecat = ""; state.f.eq = ""; run(lookup && lookup.tool, {}, "Show me all the upcoming events."); });
  on("[data-esearch]", () => { const i = document.getElementById("f-eq"); state.f.eq = i ? i.value.trim() : ""; if (p().filtersReset && state.f.eq) state.f.ecat = ""; state.emore = 0; render(); });
  // 0.88.0: the menu of dishes' section chips and search; the tool is the menu option's own (they used to look in the
  // rental concierge's tools, which has none, so neither did anything on a restaurant or a hotel).
  const dishTool = () => ((opt("dishes") || {}).tool);
  // 0.97.0: Plan a meal: the form's button, Send with my reservation (the reservation form, with the plan in its
  // special requests and the party in its number of people) and Change, which asks the assistant for another dish.
  on('[data-act="mplan"]', () => guard(() => {
    const o = opt("mealplan");
    if (!o || state.busy) return;
    const g = Math.floor(num("mpguests") || 0);
    need(g >= 1 && g <= 30, "Say how many guests, from 1 to 30.");
    const veg = Math.min(g, Math.floor(num("mpveg") || 0));
    const avoid = v("mpavoid").split(/[,;]+/).map((x) => x.trim()).filter(Boolean).slice(0, 12);
    run(o.tool, clean({ guests: g, budget_per_person: num("mpbudget"), avoid: avoid.length ? avoid : undefined, diners: veg ? [{ count: veg, diet: "vegetarian" }] : undefined }), o.example);
  }));
  on('[data-act="mpreserve"]', () => {
    const f = cform("make_reservation"), d = state.data.mealPlan || {};
    if (!f || !inCard()) return;
    const fields = f.fields || [];
    const notes = fields.find((x) => x.key === "requests") || fields.find((x) => x.type === "textarea");
    const people = fields.find((x) => x.key === "people") || fields.find((x) => x.type === "number");
    if (notes && d.summary) state.f["c_" + f.key + "_" + notes.key] = String(d.summary).slice(0, 2000);
    if (people && d.guests) state.f["c_" + f.key + "_" + people.key] = String(d.guests);
    save(); state.cf = f.key; state.rf = null; state.error = ""; state.view = "cform"; render();
  });
  const mpDishes = (c) => (c.lines || []).map((x) => x.name).join(", ");
  on("[data-mpswap]", (b) => {
    const d = state.data.mealPlan || {}, c = (d.courses || [])[Number(b.dataset.mpswap)];
    if (c) ask("In my meal plan at " + (d.business || "the restaurant") + " (" + (d.party || "") + "), please change the " + c.label + ": not " + mpDishes(c) + ".");
  });
  on('[data-act="mpchange"]', () => {
    const d = state.data.mealPlan || {};
    ask("I'd like to change a course in my meal plan at " + (d.business || "the restaurant") + " (" + (d.party || "") + "). Now: " + (d.courses || []).filter((c) => (c.lines || []).length).map((c) => c.label + ": " + mpDishes(c)).join("; ") + ". What else could we have?");
  });
  on("[data-dsec]", (b) => run(dishTool(), clean({ section: b.dataset.dsec, query: v("dq") }), ""));
  on('[data-act="dfind"]', () => run(dishTool(), clean({ section: (state.data.dishes || {}).section, query: v("dq") }), ""));
  // A row on the menu (0.112.0) opens its panel on the events screen.
  on("[data-efly]", (b) => { if (b.dataset.efly) tap("details", b.dataset.efly); state.efly = b.dataset.efly || ""; if (state.view === "menu") { if (!state.data.events && state.menuEv) state.data.events = state.menuEv; state.view = "events"; } render(); });
  // 0.117.0 (eventPaneClose): in full screen the right side shows the event opened either way (efly or ev), so Close
  // clears both, and the event a result asked to open; before, an event opened by ev stayed after Close.
  app.querySelectorAll('[data-act="eflyx"]').forEach((el) => el.addEventListener("click", (e) => { if (e.target === el) { state.efly = ""; if (p().eventPaneClose) { state.ev = ""; if (state.data.events) state.data.events.open = ""; } render(); } }));
  on("[data-ev]", (b) => {
    if (b.dataset.ev) tap("details", b.dataset.ev);
    state.ev = b.dataset.ev || "";
    if (!state.ev && state.data.events) state.data.events.open = "";
    // 0.112.0: an event from the menu's list opens from the events the menu was sent; back from it is the menu.
    if (state.ev && !state.data.events && state.menuEv) state.data.events = state.menuEv;
    state.view = !state.ev && p().eventsMenu && state.menuEv ? "menu" : "events";
    render();
  });
  on("[data-lang]", (b) => { if (b.dataset.lang !== curLang()) setLang(b.dataset.lang); });
  on('[data-act="fullscreen"]', () => { const full = curMode() === "fullscreen"; displayMode(full ? "inline" : "fullscreen"); state.full = !full; setTimeout(render, 250); });
  on("[data-view]", (b) => { if (b.dataset.view === "menu") state.homeLeft = true; state.view = b.dataset.view; state.error = ""; render(); });
  // 0.48.0: the rental concierge's screens.
  // 0.93.0 (menuAsk): the menu's search narrows the tiles as the customer types; Ask hands the words to the
  // assistant, which finds or fills the right thing (askOwn; customFormsFirst routes it to a form when one fits).
  const mfind = app.querySelector("[data-mfind]");
  if (mfind) {
    const tiles = Array.from(app.querySelectorAll("[data-mtext]"));
    const apply = () => {
      const words = mfind.value.toLowerCase().split(/\s+/).filter(Boolean);
      tiles.forEach((tile) => { tile.hidden = words.length ? !words.every((w) => (tile.dataset.mtext || "").includes(w)) : false; });
    };
    mfind.addEventListener("input", apply);
    const askIt = () => {
      const q = mfind.value.trim();
      if (q) askOwn(q, app.querySelector("[data-mask]"));
    };
    mfind.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); askIt(); } });
    app.querySelector("[data-mask]")?.addEventListener("click", askIt);
  }
  conciergeHandlers(on, app, guard);
  // 0.50.0: trips day by day.
  itineraryHandlers(on);
  on("[data-ask]", (b) => {
    if (!b.dataset.ask) return;
    if (b.dataset.asklabel) tap("ask", b.dataset.asklabel);
    if (b.dataset.own || b.dataset.asklabel) logAsk(b.dataset.ask);
    // 0.49.0: a question for the assistant itself stays on this screen, and on a computer the card floats.
    if (b.dataset.own && p().askMore) { askOwn(b.dataset.ask, b); return; }
    ask(b.dataset.ask);
    // In a More about panel, Ask for more says where its answer goes: the chat, below the card.
    if (b.closest(".sheet") && b.classList.contains("primary")) { b.textContent = inFull() ? askedFull() : "Asked: scroll down in the chat for the answer \u2193"; b.disabled = true; }
  });
  // 0.31.0: a layout's own state (a tab, an open panel): data-lay="key:value"; an empty value clears the key.
  on("[data-lay]", (b) => {
    state.lay = state.lay || {};
    // Several pairs at once: data-lay="tab:3;more:".
    (b.dataset.lay || "").split(";").forEach((pair) => { const k = pair.split(":")[0].trim(), val = pair.slice(pair.indexOf(":") + 1).trim(); if (!k) return; if (!val || pair.indexOf(":") < 0) delete state.lay[k]; else state.lay[k] = val; });
    render();
  });
  const layFilter = app.querySelector(".lay input[data-lay-filter]");
  if (layFilter) wireLayoutFilter(layFilter.closest(".lay"), layFilter);
  on("[data-href]", (b) => openLink(b.dataset.href, b.dataset.back === "1"));
  // 0.134.0 (tourPopup): the tour opens over the card, and follows the card when the host changes its size.
  on("[data-tour]", (b) => openTour(b.dataset.tour, b.dataset.name || "", b));
  placeTour();
  // 0.75.0: a notice the customer closes stays closed in this chat (the card's own state).
  on("[data-nx]", (b) => { if (state.closed.indexOf(b.dataset.nx) < 0) state.closed.push(b.dataset.nx); state.closed = state.closed.slice(-30); save(); render(); });
  const fpic = app.querySelector(".cfimg");
  if (fpic) fpic.addEventListener("error", () => fpic.remove());
  on('[data-act="svgo"]', () => {
    const o = opt("survey"), box = document.getElementById("sv-consent");
    const phone = v("svphone").replace(/[\s().-]/g, "").replace(/^00/, "+");
    state.f.svok = Boolean(box && box.checked);
    if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) { state.error = "Enter your WhatsApp number with its country code, starting with +."; render(); return; }
    if (!state.f.svok) { state.error = "Tick the box to agree to receive the survey on WhatsApp."; render(); return; }
    run(o ? o.tool : "take_survey", { phone, consent: true }, (o && o.example) || "");
  });
  // 0.84.0: who to meet, a meeting request, My calendar.
  on('[data-act="meetgo"]', () => {
    const o = opt("meet");
    if (!v("wlook")) { state.error = "Say what you are looking for."; render(); return; }
    run(o ? o.tool : "who_to_meet", clean({ looking_for: v("wlook"), offers: v("woffer") }), (o && o.example) || "");
  });
  on('[data-act="meetagain"]', () => { state.fly = ""; state.error = ""; state.view = "meetform"; render(); });
  on("[data-mtg]", (b) => { state.mtg = b.dataset.mtg; state.mtgAtt = null; state.fly = ""; state.error = ""; state.view = "mtgform"; render(); mtTimesLoad(); });
  on("[data-mtday]", (b) => { state.mtDay = b.dataset.mtday; render(); });
  on("[data-mtslot]", (b) => { state.f.mtslot = b.dataset.mtslot; render(); });
  on('[data-act="mcatt"]', () => { state.error = ""; state.mcOne = null; if (state.mcAtt) { state.view = "mcatt"; render(); } else mcCall({ action: "attendees", session: mc().session || "", query: "" }, "mcatt"); });
  on('[data-act="mcfind"]', () => { const el = document.getElementById("mc-q"); mcCall({ action: "attendees", session: mc().session || "", query: el ? String(el.value || "").trim() : "" }, "mcatt"); });
  on("[data-att]", (b) => { state.mcOne = null; mcCall({ action: "attendee", session: mc().session || "", id: b.dataset.att }, "mcone"); });
  on("[data-attmtg]", () => { const x = state.mcOne; if (!x || x.gone) return; state.mtg = x.name; state.mtgAtt = { id: x.id, name: x.name }; state.error = ""; state.view = "mtgform"; render(); mtTimesLoad(); });
  on('[data-act="mtgo"]', () => {
    const o = opt("meeting"), box = document.getElementById("mt-consent");
    const phone = v("mtphone").replace(/[\s().-]/g, "").replace(/^00/, "+");
    state.f.mtok = Boolean(box && box.checked);
    if (!state.mtg) { state.error = "Choose an exhibitor first."; render(); return; }
    if (!v("mtname")) { state.error = "Enter your name."; render(); return; }
    if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) { state.error = "Enter your WhatsApp number with its country code, starting with +."; render(); return; }
    if (!v("mtsub")) { state.error = "Say what the meeting is about."; render(); return; }
    if (!state.f.mtok) { state.error = "Tick the box to agree to be messaged on WhatsApp."; render(); return; }
    const slot = mtSlot();
    // To an attendee: the card shows Check before sending itself, and Send goes through My calendar (the card's alone).
    if (state.mtgAtt) {
      state.data.confirm = { attendee: true, title: "Meeting request", business: state.mtgAtt.name,
        lines: ["About: " + v("mtsub")].concat(slot ? ["When: " + mtSlotLabel(slot)] : [], v("mtmsg") ? ["Message: " + v("mtmsg")] : [], ["From: " + v("mtname") + (v("mtco") ? ", " + v("mtco") : ""), "Your WhatsApp: " + phone]),
        args: clean({ id: state.mtgAtt.id, name: v("mtname"), phone: phone, from_company: v("mtco"), subject: v("mtsub"), message: v("mtmsg"), time: slot ? slot.id : "", consent: true }) };
      state.error = ""; state.view = "confirm"; render(); return;
    }
    run(o ? o.tool : "request_meeting", clean({ company: state.mtg, name: v("mtname"), phone: phone, from_company: v("mtco"), subject: v("mtsub"), message: v("mtmsg"), time: slot ? slot.id : "", consent: true }), (o && o.example) || "");
  });
  on('[data-act="mcgo"]', () => { const el = document.getElementById("mc-link"); const link = el ? String(el.value || "").trim() : ""; if (!link) { state.error = "Paste your agenda link."; render(); return; } mcCall({ action: "open", link: link }); });
  on('[data-act="mclist"]', () => mcCall({ action: "list", session: mc().session || "" }));
  on('[data-act="mcadd"]', () => { state.mcAdd = !state.mcAdd; state.error = ""; render(); });
  on('[data-act="mcreset"]', () => { state.mc = { step: "link" }; state.mcAdd = false; state.mcAtt = null; state.mcOne = null; state.error = ""; render(); });
  on("[data-mcsave]", (b) => mcCall({ action: "save", session: mc().session || "", id: b.dataset.mcsave }));
  on("[data-mcrm]", (b) => mcCall({ action: "remove", session: mc().session || "", id: b.dataset.mcrm }));
  on('[data-act="confirmsend"]', () => {
    const c = state.data.confirm;
    if (c && c.attendee) { mcCall(Object.assign({ action: "request", session: mc().session || "", sure: true }, c.args || {}), "mtgform"); return; }
    if (!c || !c.tool) return;
    run(c.tool, Object.assign({}, c.args || {}, { confirmed: true }), "Yes, please send it.").then(() => {
      // A form of the business's own, once sent, is cleared like after its own Send (below).
      const f = state.view === "sent" ? cform(c.tool) : null;
      if (f) { (f.fields || []).forEach((x) => { state.f["c_" + f.key + "_" + x.key] = ""; }); save(); }
    });
  });
  on('[data-act="send"]', () => guard(() => {
    const o = state.options[state.open], f = formFor(o);
    if (!(inCard() && f.args)) { ask(f.prompt()); return; }
    // The chat sentence is only a fallback here, so a field it needs may be empty.
    let fallback = o.example; try { fallback = f.prompt(); } catch (e) {}
    run(o.tool, f.args(), fallback);
  }));
  // 0.47.0: a direct offer asked again (expired, or not checked), for other dates the host suggested, or with dates picked.
  on('[data-act="oagain"]', () => { const o = opt("directoffer"); run(o && o.tool, offerArgs(), (o && o.example) || ""); });
  on("[data-oalt]", (b) => { const o = opt("directoffer"), w = b.dataset.oalt.split("|"); run(o && o.tool, offerArgs(w[0], w[1]), (o && o.example) || ""); });
  on("[data-owhen]", (b) => { const w = b.dataset.owhen.split("|"); state.f.start = w[0]; state.f.end = w[1]; render(); });
  on('[data-act="again"]', () => { state.open = state.options.findIndex((x) => x.kind === "lookup"); state.hint = ""; state.view = "form"; state.error = ""; render(); });
  on('[data-act="paid"]', () => { const st = opt("status"); if (state.payRef && st) run(st.tool, { reference: state.payRef }, "I have paid. What is the status of " + state.payRef + "?"); });
  on('[data-act="status"]', () => { state.open = state.options.findIndex((x) => x.kind === "status"); state.hint = ""; state.view = "form"; state.error = ""; render(); });
  on("[data-more]", (b) => { state.cart[b.dataset.more] = Math.min((state.cart[b.dataset.more] || 0) + 1, 99); render(); });
  on("[data-less]", (b) => { state.cart[b.dataset.less] = Math.max((state.cart[b.dataset.less] || 0) - 1, 0); render(); });
  on('[data-act="order"]', () => {
    // 0.93.0 (formSlots): a category with a form assigned takes the order through that form, when everything in the
    // cart comes from that one category; a mixed cart keeps the built-in order.
    const ids = Object.keys(state.cart).filter((id) => state.cart[id] > 0);
    const cats = [...new Set(ids.map((id) => (state.items[id] || {}).category).filter(Boolean))];
    const fk = cats.length === 1 ? (p().customForms || []).find((f) => f.usedFor === "category" && f.usedForId === cats[0]) : null;
    if (fk && ids.length && inCard() && cform(fk.key)) { state.cf = fk.key; state.rf = null; state.view = "cform"; render(); return; }
    state.pick = { type: "order" }; state.view = "request"; state.error = ""; render();
  });
  on("[data-pick-stay]", (b) => {
    // 0.27.0: the request form gets the dates and party chosen on the booking screen.
    if (state.sq && state.sq.start && state.sq.end) { state.f.start = state.sq.start; state.f.end = staySpan() === "single" ? "" : state.sq.end; state.f.guests = String(state.sq.adults + state.sq.children); }
    state.pick = { type: "stay", id: b.dataset.pickStay, name: b.dataset.name, total: b.dataset.total }; if (trip1()) { setHome(b.dataset.pickStay); state.fe = null; state.pick.tax = (((state.data.availability || {}).stay || {}).policies || {}).tax || ""; } state.view = "request"; state.error = ""; render();
  });
  // ---- 0.27.0: the hotel booking screen ----
  on("[data-sday]", (b) => {
    const q = stayQ(), d = b.dataset.sday;
    state.error = "";
    const sp = staySpan();
    // 0.29.0: one date is asked at once; by the day the last day may be the first.
    if (sp === "single") { q.start = d; q.end = d; stayAsk(); return; }
    // 0.150.0 (homeCalendars): a day on one home's calendar is for that home; a stay ends only where it stays free.
    if (homeCal((state.data.availability || {}).stay || {})) {
      if (b.dataset.shome) state.homePick = b.dataset.shome;
      if (b.dataset.ends) { q.end = d; stayAsk(); return; }
      q.start = d; q.end = ""; render(); return;
    }
    if (q.start && !q.end && (sp === "days" ? d >= q.start : d > q.start)) { q.end = d; stayAsk(); return; }
    q.start = d; q.end = ""; render();
  });
  // 0.141.0 (homeFocus): See all homes puts every home back in the list, below the calendar, and shows the list.
  on('[data-act="allhomes"]', () => { state.homePick = ""; render(); const l = document.querySelector(".stay .list"); if (l && l.scrollIntoView) l.scrollIntoView({ block: "start" }); });
  // 0.150.0 (homeCalendars): other dates, and from one home's calendar back to the one of them all.
  on('[data-act="newdates"]', () => { const q = stayQ(); q.start = ""; q.end = ""; state.sqKeep = ""; state.f.start = ""; state.f.end = ""; state.homePick = ""; state.error = ""; save(); render(); });
  on('[data-act="everyhome"]', () => { state.homePick = ""; render(); });
  on("[data-smonth]", (b) => {
    if (!b.dataset.smonth) return;
    if (b.dataset.shome) state.homePick = b.dataset.shome;
    const q = stayQ(); q.month = b.dataset.smonth;
    // A check-in waiting for its check-out is kept across the month change (stayQ); a whole stay is chosen again.
    state.sqKeep = q.start && !q.end ? q.start : "";
    stayAsk({ month: b.dataset.smonth });
  });
  // 0.151.0 (bookingSystems): an add-on turned on or off, or one more or fewer.
  on("[data-addon]", (b) => {
    state.addons = state.addons || {};
    const mine = state.addons[b.dataset.addon] = state.addons[b.dataset.addon] || {};
    mine[b.dataset.aid] = Math.max(0, (mine[b.dataset.aid] || 0) + Number(b.dataset.by || 0));
    render();
  });
  on("[data-g]", (b) => {
    const q = stayQ(), k = b.dataset.g, pol = (state.data.availability.stay || {}).policies || {};
    const max = { adults: pol.maxAdults || 12, children: pol.maxChildren || 9, rooms: pol.maxRooms || 3 }[k], min = k === "children" ? 0 : 1;
    q[k] = Math.max(min, Math.min(max, q[k] + Number(b.dataset.by)));
    if (k === "rooms" && q.adults < q.rooms) q.adults = q.rooms;
    if (k === "adults" && q.rooms > q.adults) q.rooms = q.adults;
    render(); stayAskSoon();
  });
  on("[data-book-room]", (b) => {
    const q = stayQ(), r = opt("request");
    state.bookTry = b.dataset.bookRoom;
    run(r && r.tool, clean({ option: b.dataset.bookRoom, start: q.start, end: q.end, adults: q.adults, children: q.children, rooms: q.rooms, guests: q.adults + q.children }),
      "Book the " + b.dataset.name + " from " + q.start + " to " + q.end + " for " + q.adults + " adults" + (q.children ? " and " + q.children + " children" : "") + (q.rooms > 1 ? ", " + q.rooms + " rooms" : "") + ".");
  });
  // 0.93.0 (formSlots): a service with a form assigned opens that form instead of the slots lookup.
  on("[data-service]", (b) => {
    const fk = (p().customForms || []).find((f) => f.usedFor === "service" && f.usedForId === b.dataset.service);
    if (fk && inCard() && cform(fk.key)) { state.cf = fk.key; state.rf = state.open; state.view = "cform"; render(); return; }
    run(lookup && lookup.tool, clean({ service: b.dataset.service, date: v("date") }), "What times are open for " + b.dataset.service + "?");
  });
  // 0.130.0 (servicePages): back to everything that can be booked, another day for the chosen one, and the gallery's arrows.
  on('[data-act="allsvc"]', () => run(lookup && lookup.tool, clean({ date: (state.data.slots && state.data.slots.date) || "" }), "What can I book?"));
  on("[data-svday]", (b) => { const s = state.data.slots || {}; run(lookup && lookup.tool, clean({ service: (s.service && s.service.id) || "", date: b.dataset.svday }), "What times are open on " + b.dataset.svday + "?"); });
  on("[data-gal]", (b) => { const g = b.parentElement && b.parentElement.querySelector(".sgal"); if (g) g.scrollBy({ left: Number(b.dataset.gal) * g.clientWidth, behavior: "smooth" }); });
  app.querySelectorAll(".sgal").forEach((g) => { const n = g.parentElement && g.parentElement.querySelector(".sgaln"); if (n) g.addEventListener("scroll", () => { n.textContent = Math.min(g.children.length, Math.round(g.scrollLeft / Math.max(1, g.clientWidth)) + 1) + " / " + g.children.length; }, { passive: true }); });
  app.querySelectorAll(".sgal img, .stile img").forEach((img) => img.addEventListener("error", () => img.remove(), { once: true }));
  on('[data-act="slots"]', () => run(lookup && lookup.tool, clean({ service: (state.data.slots && state.data.slots.service && state.data.slots.service.id) || "", date: v("date") }), "What times are open on " + v("date") + "?"));
  on("[data-time]", (b) => {
    const s = state.data.slots || {};
    if (!s.service) { state.error = "Choose what the appointment is for first."; render(); return; }
    state.pick = { type: "appt", id: s.service.id, name: s.service.name, date: s.date, time: b.dataset.time }; state.view = "request"; state.error = ""; render();
  });
  on("[data-rule]", (b) => { state.f.what = b.dataset.rule; state.f.size = ""; run(lookup && lookup.tool, { service: b.dataset.rule }, "Can I get a price estimate for " + b.dataset.rule + "?"); });
  on('[data-act="estimate"]', () => guard(() => { need(num("size"), "Add how many."); const r = (state.data.estimate || {}).rule || {}; run(lookup && lookup.tool, { service: r.id, size: num("size") }, "Can I get an estimate for " + r.name + ", " + v("size") + " " + (r.unit || "") + "?"); }));
  on('[data-act="rules"]', () => run(lookup && lookup.tool, {}, "What can you estimate?"));
  on("[data-pick-quote]", (b) => { state.pick = { type: "quote", id: b.dataset.pickQuote, name: b.dataset.name, size: (state.data.estimate || {}).size || undefined }; state.view = "request"; state.error = ""; render(); });
  on('[data-act="unpick"]', () => { if (nav()) { goBack(); return; } const back = { order: "catalog", stay: "availability", appt: "slots", quote: "estimate" }[(state.pick || {}).type] || "menu"; state.view = back; state.error = ""; render(); });
  on('[data-act="request"]', () => guard(() => run(request && request.tool, requestArgs(), request ? request.title : "Send my request")));
  // 0.30.0: Social media filters, and a picture that does not load gives way to the network's colour.
  on("[data-soc]", (b) => { state.socNet = b.dataset.soc || ""; render(); });
  // 0.35.0: a tapped YouTube video opens on its own screen, and only there is YouTube's player built: an iframe to
  // youtube-nocookie.com for that one video. Going back draws the card again, which removes it.
  on("[data-vid]", (b) => { const x = ((state.data.social || {}).posts || [])[Number(b.dataset.vid)]; if (!videoOf(x)) return; state.vid = x; state.view = "video"; state.error = ""; render(); });
  const slot = app.querySelector(".player[data-player]");
  if (slot && /^[A-Za-z0-9_-]{11}$/.test(slot.dataset.player)) {
    const f = document.createElement("iframe");
    f.dataset.vid = slot.dataset.player;
    f.title = (state.vid && state.vid.title) || "YouTube video";
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    // YouTube's player refuses a page that sends no referrer.
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.src = "https://www.youtube-nocookie.com/embed/" + slot.dataset.player + "?playsinline=1&rel=0&autoplay=1";
    slot.appendChild(f);
  }
  // 0.32.0: Forms: choose a form, then open it with the answers filled in, without a call to the server.
  on("[data-form]", (b) => { state.formSel = b.dataset.form; state.error = ""; render(); });
  on('[data-act="openform"]', () => {
    const f = formsData().items.filter((x) => x.id === state.formSel)[0];
    if (!f) return;
    const values = {}; (f.fields || []).forEach((k) => (values[k] = v("form_" + k)));
    openLink(fillFormUrl(f.url, values));
  });
  app.querySelectorAll("img[data-soc-img]").forEach((img) => img.addEventListener("error", () => img.remove(), { once: true }));
  // ---- Browsing (version 0.4.0) ----
  on('[data-act="back"]', () => goBack());
  on('[data-act="front"]', () => goFront());
  on("[data-cat]", (b) => { state.f.q = ""; run(lookup && lookup.tool, clean({ category: b.dataset.cat }), b.dataset.cat ? "Show me " + b.dataset.cat + ", with prices." : "Show me what you offer, with prices."); });
  on('[data-act="find"]', () => run(lookup && lookup.tool, clean({ query: v("q") }), v("q") ? "Do you have " + v("q") + ", and how much is it?" : "Show me what you offer, with prices."));
  on("[data-item]", (b) => { state.sel = b.dataset.item; state.view = "item"; state.error = ""; render(); });
  on("[data-option]", (b) => { state.sel = b.dataset.option; state.view = "option"; state.error = ""; render(); });
  on("[data-guests]", (b) => { state.f.guests = b.dataset.guests; render(); });
  on("[data-when]", (b) => guard(() => { const w = b.dataset.when.split("|"); state.f.start = w[0]; state.f.end = w[1]; const f = formFor(lookup); run(lookup.tool, f.args(), f.prompt()); }));
  on("[data-day]", (b) => { state.f.date = b.dataset.day; run(lookup && lookup.tool, clean({ service: v("what"), date: b.dataset.day }), "What times are open on " + b.dataset.day + (v("what") ? " for " + v("what") : "") + "?"); });
  // Only the answer opens or closes. Drawing the whole card again put a scrolling pane back at its top.
  on("[data-faq]", (b) => {
    const i = Number(b.dataset.faq); state.faq = state.faq === i ? -1 : i;
    app.querySelectorAll("[data-faq]").forEach((x) => {
      const open = Number(x.dataset.faq) === state.faq, a = x.parentElement && x.parentElement.querySelector(".bl"), mark = x.querySelector(".pr");
      if (a) a.hidden = !open;
      if (mark) mark.textContent = open ? "\u2212" : "+";
      x.setAttribute("aria-expanded", String(open));
    });
  });
  // 0.161.0 (serviceTaps): a service on the About screen asks about itself in the chat, in the card's language.
  on("[data-sask]", (b) => { const d = state.data.info || {}, x = (d.services || [])[Number(b.dataset.sask)]; if (!x) return; const q = fill("Tell me more about this at {business}: {service}", { business: d.name || p().businessName || p().title || "", service: x }); logAsk(q); ask(q); });
  on('[data-act="askq"]', () => guard(() => { need(v("question"), "Type your question."); logAsk(v("question")); ask(v("question")); }));
  on('[data-act="askit"]', (b) => guard(() => { need(v("aq"), "Type your question."); const q = "About " + b.dataset.about + ": " + v("aq"); state.f.aq = ""; logAsk(q); askOwn(q, b); }));
  on('[data-act="notrail"]', () => { state.noTrail = true; save(); render(); });
  on("[data-biz]", (b) => chooseBiz(b.dataset.biz));
  on('[data-act="biz"]', () => chooseBiz(v("biz")));
  on('[data-act="unbiz"]', () => { state.business = ""; state.bizName = ""; state.data = {}; state.cart = {}; state.items = {}; state.mem = {}; state.spk = {}; state.exh = {}; state.options = state.options.filter((o) => o.kind !== "members" && o.kind !== "tour" && o.kind !== "daypass"); state.hist = []; state.error = ""; save(); render(); });
  // ---- Software products (version 0.15.0) ----
  on('[data-act="ffind"]', () => findIn("features"));
  on('[data-act="gfind"]', () => findIn("guides", { topic: (state.data.guides || {}).topic || "" }));
  on("[data-gtopic]", (b) => { state.f.gq = ""; findIn("guides", { query: "", topic: b.dataset.gtopic }); });
  on('[data-act="support"]', () => guard(() => {
    const o = opt("support");
    need(v("stopic"), "Add a subject."); need(v("smessage"), "Say what happened.");
    run(o && o.tool, Object.assign(who(), { topic: v("stopic"), message: v("smessage") }), "I need support: " + v("stopic"));
  }));
  // ---- Event guide (version 0.18.0) ----
  on('[data-act="afind"]', () => runShow("agenda", { query: v("aq"), date: (state.data.agenda || {}).date || "" }));
  on("[data-aday]", (b) => { state.f.aq = ""; runShow("agenda", { date: b.dataset.aday }); });
  // 0.154.0: a session opens from a speaker's Speaks in too: in the panel beside the list (with a link back to the speaker), or on its own page on a phone.
  on("[data-ses]", (b) => {
    if (evPanel()) { state.flyBack = String(state.fly || "").indexOf("spk:") === 0 ? state.fly : ""; state.fly = "ses:" + b.dataset.ses; render(); return; }
    if (state.view === "speaker" || state.view === "session") { state.ses = b.dataset.ses; state.view = "session"; state.error = ""; render(); return; }
    state.ses = state.ses === b.dataset.ses ? "" : b.dataset.ses; render();
  });
  on('[data-act="sessback"]', () => { state.view = "speaker"; render(); });
  on('[data-act="sflyback"]', () => { state.fly = state.flyBack || ""; state.flyBack = ""; render(); });
  // 0.154.0 (\`sessionDetails\`): a prompt the organiser wrote for a session goes to the assistant as the customer's own question (askHere), and the session stays.
  on("[data-sprompt]", (b) => { if (b.dataset.slabel) tap("ask", b.dataset.slabel); logAsk(b.dataset.sprompt); askHere(b.dataset.sprompt, b); });
  // 0.154.0 (\`sessionDeck\`): the session's own slides, in the deck viewer.
  on("[data-sdeck]", (b) => openSessionDeck(b.dataset.sdeck));
  on('[data-act="pfind"]', () => runShow("speakers", { query: v("pq") }));
  // 0.58.0: My registration.
  on('[data-act="mrsend"]', () => { const e = mrVal("mr-email") || mr().email || ""; mrCall({ action: "send_code", email: e }); });
  on('[data-act="mropen"]', () => mrCall({ action: "open", email: mr().email || "", code: mrVal("mr-code") }));
  on('[data-act="mrreset"]', () => { state.mr = { step: "email" }; state.error = ""; render(); });
  on("[data-mredit]", (b) => { mr().edit = b.dataset.mredit; state.error = ""; render(); });
  on('[data-act="mrcancel"]', () => { mr().edit = ""; state.error = ""; render(); });
  on('[data-act="mrsave"]', (b) => mrCall({ action: "change", session: mr().token || "", ticket: b.dataset.mrt, first_name: mrVal("mr-first"), last_name: mrVal("mr-last"), new_email: mrVal("mr-mail"), phone: mrVal("mr-phone"), linkedin: mrVal("mr-linkedin"), consent: Boolean((document.getElementById("mr-consent") || {}).checked) }));
  on("[data-spk]", (b) => { if (evPanel()) { state.flyBack = ""; state.fly = "spk:" + b.dataset.spk; render(); return; } state.sel = b.dataset.spk; state.view = "speaker"; state.error = ""; render(); });
  on('[data-act="xfind"]', () => runShow("exhibitors", { query: v("xq"), category: (state.data.exhibitors || {}).category || "" }));
  on("[data-xcat]", (b) => { state.f.xq = ""; runShow("exhibitors", { category: b.dataset.xcat }); });
  on("[data-exh]", (b) => { state.sel = b.dataset.exh; if (listPanel()) { state.fly = state.sel; render(); return; } state.fly = ""; state.view = "exhibitor"; state.error = ""; render(); });
  on("[data-profile]", (b) => { state.fly = ""; state.view = b.dataset.profile === "exh" ? "exhibitor" : "member"; state.error = ""; render(); });
  on("[data-etopic]", (b) => { state.f.etopic = b.dataset.etopic; render(); });
  on('[data-act="enquiry"]', () => guard(() => {
    const o = opt("enquiry");
    need(v("emessage"), "Say what your enquiry is about.");
    run(o && o.tool, Object.assign(who(), clean({ topic: v("etopic") || "Other", message: v("emessage"), company: v("ecompany") })), v("etopic") + " enquiry: " + v("emessage"));
  }));
  // ---- Account menu (version 0.19.0) ----
  on("[data-aopen]", (b) => openAccount(b.dataset.aopen, b.dataset.afrom || ""));
  on("[data-aback]", (b) => { state.error = ""; if (b.dataset.aback === "list") { state.view = "alist"; render(); } else if (aitem(b.dataset.aback)) openAccount(b.dataset.aback, ""); else { state.view = "menu"; render(); } });
  on("[data-apick]", (b) => {
    const it = acct.item;
    const r = it && it.pick ? (acct.picks[it.pick.tool] || []).find((x) => x.value === b.dataset.apick) : null;
    if (!r) return;
    acct.sel[it.pick.tool] = r;
    if (it.mode === "list") busyDo(() => loadList(it)); else render();
  });
  on("[data-asel]", (b) => { state.f["a_" + b.dataset.asel] = b.dataset.val; render(); });
  // 0.33.0: a form's choice (tap again to clear it), and its Send button.
  on("[data-csel]", (b) => { state.f[b.dataset.csel] = state.f[b.dataset.csel] === b.dataset.val ? "" : b.dataset.val; state.error = ""; render(); });
  on('[data-act="cform"]', () => guard(() => {
    const f = cform(state.cf);
    if (!f || state.busy) return;
    const args = cformArgs(f);
    run(f.key, args, "Please send \u201c" + f.title + "\u201d for me.").then(() => {
      // Once sent, the form's own answers are cleared; the name and email stay for the next one.
      if (state.view === "sent") { (f.fields || []).forEach((x) => { state.f["c_" + f.key + "_" + x.key] = ""; }); save(); }
    });
  }));
  on("[data-arow]", (b) => {
    const it = acct.item, row = acct.rows[Number(b.dataset.arow)];
    if (!it || !row || !it.open) return;
    acct.row = row; acct.detail = row; state.view = "adetail"; state.error = "";
    if (it.open.tool) busyDo(async () => { acct.detail = await acall(it.open.tool, { [it.open.arg]: at(row, it.open.from) }); }); else render();
  });
  on("[data-asendto]", (b) => {
    const it = acct.item, sd = it && it.open ? (it.open.send || [])[Number(b.dataset.asendto)] : null;
    if (sd && acct.detail) asendOpen(sd, acct.detail);
  });
  on("[data-aact]", (b) => {
    const it = acct.item, a = it && it.open ? (it.open.actions || [])[Number(b.dataset.aact)] : null;
    if (!a || !acct.row || state.busy) return;
    busyDo(async () => { await acall(a.tool, Object.assign({}, a.args || {}, { [a.arg]: at(acct.row, a.from) })); await loadList(it); state.view = "alist"; });
  });
  on('[data-act="asend"]', () => guard(() => {
    const it = acct.item;
    if (!it || state.busy) return;
    const s = picked(it);
    if (it.pick) need(s, "Choose one first.");
    if (it.mode === "chat") { ask(String(it.prompt || it.example).replace(/\{label\}/g, s ? s.label : "").replace(/\{value\}/g, s ? s.value : "")); return; }
    const args = {};
    (it.fields || []).forEach((f) => { const val = v("a_" + f.arg); if (f.required) need(val, "Fill in: " + f.label + "."); if (val) args[f.arg] = val; });
    busyDo(async () => {
      const r = await acall(it.tool, withPick(it, args));
      (it.fields || []).forEach((f) => { state.f["a_" + f.arg] = ""; });
      if (it.wait) { await awaitDone(it, r); return; }
      acct.done = it.done || "Done."; state.view = "adone";
    });
  }));
  // ---- Tours and day passes (version 0.22.0) ----
  on("[data-vloc]", (b) => { state.f.vloc = b.dataset.vloc; render(); });
  on("[data-vday]", (b) => { state.f.vdate = b.dataset.vday; render(); });
  on("[data-vgo]", (b) => openVisit(b.dataset.vgo, b.dataset.loc));
  on('[data-act="visit"]', () => guard(() => {
    const kind = state.vkind === "daypass" ? "daypass" : "tour", o = opt(kind), loc = vloc(kind);
    need(loc, "Choose a location.");
    need(v("vdate"), "Choose a day.");
    const who = {};
    if (vcontact()) {
      need(v("name"), "Add your name so the business can reply.");
      need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email")), "Add a valid email so the business can reply.");
      who.name = v("name"); who.email = v("email");
    }
    const people = num("vpeople");
    run(o && o.tool, Object.assign(who, clean({ location: loc.name, date: v("vdate"), time: kind === "tour" ? v("vtime") : "", people: people ? Math.floor(people) : undefined })),
      (o ? o.title : "Visit") + ": " + loc.name + ", " + v("vdate") + (kind === "tour" && v("vtime") ? ", " + v("vtime") : "") + (people ? ", " + Math.floor(people) + (people === 1 ? " person" : " people") : ""));
  }));
  // ---- Members (version 0.12.0) ----
  on('[data-act="mfind"]', () => findMembers());
  on('[data-act="mmore"]', () => { const d = state.data.members || {}; state.mpage = (state.mpage || d.page || 0) + (d.page || 0); render(); });
  on("[data-mind]", (b) => findMembers({ industry: b.dataset.mind }));
  on("[data-mloc]", (b) => findMembers({ location: b.dataset.mloc }));
  on('[data-act="cfind"]', () => findCollection());
  on("[data-cfil]", (b) => { const [k, ...rest] = b.dataset.cfil.split(":"); findCollection({ [k]: rest.join(":") }); });
  on("[data-citem]", (b) => { state.sel = b.dataset.citem; state.view = "collitem"; state.error = ""; render(); });
  on("[data-member]", (b) => { state.sel = b.dataset.member; if (listPanel()) { state.fly = state.sel; render(); return; } state.fly = ""; state.view = "member"; state.error = ""; render(); });
  on('[data-act="collab"]', () => { state.view = "collab"; state.error = ""; render(); });
  on('[data-act="mwrite"]', () => { state.fly = ""; state.mpick = []; state.view = "mwrite"; state.error = ""; render(); });
  // 0.72.0: the ranked shortlist, and writing to several picked on it.
  on('[data-act="slform"]', () => { state.fly = ""; state.view = "slform"; state.error = ""; render(); });
  on('[data-act="slrank"]', () => guard(() => {
    need(v("slneeds") || v("slprio"), "Say what you look for, or what matters most.");
    const prio = v("slprio").split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    run(p().memberShortlist, clean({ needs: v("slneeds"), priorities: prio.length ? prio : undefined }), "Rank them for: " + [v("slneeds"), prio.length ? "priorities " + prio.join(", ") : ""].filter(Boolean).join("; "));
  }));
  on("[data-mpick]", (b) => { const id = b.dataset.mpick, list = state.mpick || []; state.mpick = b.checked ? list.concat(list.indexOf(id) >= 0 ? [] : [id]).slice(0, 10) : list.filter((x) => x !== id); render(); });
  on('[data-act="mwritesel"]', () => { state.fly = ""; state.sel = (state.mpick || [])[0] || state.sel; state.view = "mwrite"; state.error = ""; render(); });
  // 0.26.0: open and close the More about panel; a tap on the dimmed backdrop closes it too.
  on('[data-act="mfly"]', () => { state.fly = state.sel; render(); });
  app.querySelectorAll('[data-act="mflyx"]').forEach((el) => el.addEventListener("click", (e) => { if (e.target === el) { state.fly = ""; render(); } }));
  on('[data-act="mdraft"]', () => guard(() => {
    const several = (state.mpick || []).filter((id) => state.mem[id]).map((id) => state.mem[id].name);
    const m = state.mem[state.sel] || {};
    need(v("wname"), "Add your name."); need(v("wmsg"), "Say what you would like to discuss.");
    const to = several.length > 1 ? { members: several } : { member: m.name };
    run(p().memberWrite, clean(Object.assign(to, { name: v("wname"), company: v("wcompany"), email: v("wemail"), message: v("wmsg") })), "Draft a message from me (" + v("wname") + ") to " + (several.length > 1 ? several.join(", ") : m.name) + ": " + v("wmsg"));
  }));
  on('[data-act="match"]', () => guard(() => { need(v("mneed") || v("moffer"), "Say what you need or what you can offer."); state.f.mq = [v("mneed"), v("moffer")].filter(Boolean).join(" "); findMembers({ industry: "", location: "" }); }));
  const filter = app.querySelector("[data-filter]");
  const applyFilter = () => { const w = String(state.f.filter || "").toLowerCase().trim(); app.querySelectorAll(".faq").forEach((el) => { el.style.display = !w || el.dataset.text.indexOf(w) >= 0 ? "" : "none"; }); };
  if (filter) { applyFilter(); filter.addEventListener("input", () => { state.f.filter = filter.value; applyFilter(); }); }
  app.querySelectorAll("[data-f]").forEach((el) => {
    el.addEventListener("input", () => { state.f[el.dataset.f] = el.value; if (state.fe && state.fe[el.dataset.f]) { delete state.fe[el.dataset.f]; el.removeAttribute("aria-invalid"); const m = el.parentNode.querySelector(".err"); if (m) m.remove(); } });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" && el.tagName !== "TEXTAREA") { e.preventDefault(); const b = el.dataset.enter ? app.querySelector('[data-act="' + el.dataset.enter + '"]') : app.querySelector(".primary"); if (b) b.click(); } });
  });
  translateCard(app);
  // Told only when it changed: each report can make the host resize the frame.
  // 0.168.0 (phoneFix): in full screen the frame is the screen and the card scrolls inside it, so it does not tell the host
  // its whole height (a host that sized the full screen to it left the card nothing to scroll). It tells the height the
  // host allows, where the host says it, and its own height again once it is back in the chat.
  const fsFit = p().phoneFix && curMode() === "fullscreen";
  if (fsFit && !(Number((window.openai || {}).maxHeight) > 0)) return;
  const h = fsFit ? Math.round(Number(window.openai.maxHeight)) : document.body.scrollHeight;
  if (h !== state.toldH) { state.toldH = h; try { oa() && oa().notifyIntrinsicHeight && oa().notifyIntrinsicHeight(h); } catch (e) {} }
}

// 0.110.0 (eventsFirst): a plugin that lists events opens on that list: once, when the card first shows its menu.
// 0.112.0 (eventsMenu): the upcoming events on the menu itself, under its options: loaded once, the menu stays.
function menuEventsLoad() {
  const l = opt("lookup");
  if (state.menuEvDone || state.menuEv || !p().eventsMenu || !inCard() || !l || !l.tool) return;
  state.menuEvDone = true;
  callFirst(l.tool, withLang(Object.assign({}, biz()))).then((res) => {
    const sc = pickStructured(res);
    if (sc && sc.events && !state.data.events) { state.data.events = sc.events; render(); }
  }).catch(() => {});
}
function menuEvents() {
  const d = p().eventsMenu && !p().eventsHome && (state.menuEv || state.data.events);
  if (!d || !(d.events || []).length || d.monthLabel) return "";
  // Full screen: every event on the left, and an event's details open on the right. In the chat: the first eight.
  const l = opt("lookup"), shown = splitOn() ? d.events : d.events.slice(0, 8), all = d.count || d.events.length;
  // Details opens the event itself (its own screen, or the right side in full screen), not the list again.
  return '<div class="menuev"><div class="qlabel">' + esc(l ? l.title : "") + '</div><div class="erows">' + shown.map(evRow).join("").replace(/data-efly="/g, 'data-ev="') + "</div>" +
    // More opens the events screen with every event: the option itself, which loads the whole list.
    (all > shown.length && l ? '<div class="actions"><button class="btn" data-open="' + state.options.indexOf(l) + '">' + esc(tr("More")) + "</button></div>" : "") + "</div>";
}
function firstScreen() {
  menuEventsLoad();
  const l = opt("lookup");
  if (state.firstDone || !p().eventsFirst || state.view !== "menu" || !inCard() || !l || !l.tool) return;
  state.firstDone = true;
  run(l.tool, {}, "", () => {});
}
if (window.openai) {
  load();
  receive(oa().toolOutput);
  firstScreen();
  phoneFull();
  // ChatGPT sends this whenever any of its globals changes, many times while a card is open (its height, its
  // safe area, the card's own saved state). The card is drawn again only for what it reads: new tool output, the
  // theme, the language or full screen. Drawing it again for each of them made an open side panel repaint itself
  // about once a second while the chat had the focus.
  window.addEventListener("openai:set_globals", (e) => {
    const gl = (e && e.detail && e.detail.globals) || {};
    if (gl.displayMode) phoneMode(gl.displayMode);
    if (gl.toolOutput) { receive(gl.toolOutput); firstScreen(); phoneFull(); }
    else if ("theme" in gl || "locale" in gl || "displayMode" in gl) render();
  }, { passive: true });
}
// The layout depends on the width only (side by side from 640 px, split in full screen from 900 px); a change of
// height, as when the host resizes the frame to the height the card reported, only moves an open side panel.
let resizeT = 0, lastW = window.innerWidth;
window.addEventListener("resize", () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (!state.plugin) return;
    if (window.innerWidth !== lastW) { lastW = window.innerWidth; render(); } else placeSheet(document.querySelector(".fly .sheet"));
  }, 120);
}, { passive: true });
// A logo that fills its own square (opaque corners, e.g. a dark tile with the name in it) is drawn edge to edge in
// its rounded tile; one on a transparent background keeps the white tile, so a dark logo stays readable on the card.
// The logo route allows CORS (logo-response.ts), so its corners can be read; if not, nothing changes.
function fitLogo(img) {
  // Kept on state: the card draws its first screen before this part of the script has run.
  const logoFit = state.logoFit || (state.logoFit = {});
  const box = img.parentElement, src = img.currentSrc || img.src;
  const apply = () => { if (logoFit[src]) box.classList.add("full"); };
  if (logoFit[src] !== undefined) { apply(); return; }
  const test = () => {
    try {
      const c = document.createElement("canvas"); c.width = 16; c.height = 16;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0, 16, 16);
      const px = [[0, 0], [15, 0], [0, 15], [15, 15]].map(([a, b]) => x.getImageData(a, b, 1, 1).data);
      // Opaque corners that are not near white: the picture is its own tile.
      logoFit[src] = px.every((d) => d[3] > 235) && px.some((d) => d[0] + d[1] + d[2] < 690);
    } catch (e) { logoFit[src] = false; }
    apply();
  };
  if (img.complete && img.naturalWidth) test(); else img.addEventListener("load", test, { once: true });
}
// Where the last tap outside a side panel was, in the frame's own coordinates (placeSheet).
document.addEventListener("click", (e) => { if (!(e.target && e.target.closest && e.target.closest(".sheet"))) state.tapY = e.clientY; }, true);
function placeSheet(sh) {
  if (!sh) return;
  const tall = window.innerHeight > ((window.screen && window.screen.availHeight) || 900);
  if (!tall || !state.tapY) return;
  const top = Math.max(0, Math.min(state.tapY - 160, window.innerHeight - 560));
  sh.style.alignSelf = "flex-start"; sh.style.marginTop = top + "px"; sh.style.height = "auto"; sh.style.maxHeight = (window.innerHeight - top) + "px";
}
window.addEventListener("message", (e) => {
  const m = e.data;
  if (e.source !== window.parent || !m || m.jsonrpc !== "2.0") return;
  if (m.method === "ui/notifications/tool-result") { receive(m.params && m.params.structuredContent); firstScreen(); return; }
  if (window.openai) return;
  // An MCP Apps host: answers to the card's own requests, then what the host asks or tells.
  if (!m.method) {
    const w = waiting[m.id];
    if (!w) return;
    delete waiting[m.id];
    if (m.error) w.reject(new Error((m.error && m.error.message) || "That did not work.")); else w.resolve(m.result || {});
    return;
  }
  if (m.method === "ui/notifications/host-context-changed") { if (mcp && m.params && m.params.theme) { mcp.theme = m.params.theme === "light" ? "light" : "dark"; render(); } return; }
  if (m.id === undefined || m.id === null) return;
  if (m.method === "ping" || m.method === "ui/resource-teardown") post({ id: m.id, result: {} });
  else post({ id: m.id, error: { code: -32601, message: "Method not found" } });
});
// 0.35.0: a host that does not allow YouTube's player says so with this event; the picture and the link stay.
document.addEventListener("securitypolicyviolation", (e) => {
  if (state.view !== "video" || state.vidBlocked || !/youtube-nocookie\.com/.test(String(e.blockedURI || ""))) return;
  state.vidBlocked = true; render();
});
// 0.134.0: a host that does not allow the tour's frame says so with the same event; the popup keeps its link.
document.addEventListener("securitypolicyviolation", (e) => {
  if (!tourEl || !/^frame-src|^child-src/.test(String(e.effectiveDirective || e.violatedDirective || ""))) return;
  tourBlocked();
});
render();
// An MCP Apps host sends the tool's result only after this handshake. ChatGPT serves the card with window.openai.
if (!window.openai && window.parent !== window) {
  request("ui/initialize", { appInfo: { name: "BizPlug plugin card", version: "1.0.0" }, appCapabilities: {}, protocolVersion: "2026-01-26" }).then((init) => {
    mcp = mcpHost(init);
    post({ method: "ui/notifications/initialized" });
    flushCrashes();
    render();
    try { new ResizeObserver(tellHeight).observe(document.documentElement); } catch (e) {}
  }, () => {});
}
`;

/**
 * The card's HTML with a set of layout packages: the built-in ones (layouts.generated.ts) and those the team added
 * in /admin/portal (card-layouts-store.ts, checked with layout-check.ts before they get here). Each package runs in
 * its own function scope; layout-check.ts kept page access, events and timers out of it.
 *
 * 0.163.0: `games3d` is the card of a plugin with a 3D game switched on (GAMES_3D). It has GamezPlug's kit 2.6 in place of
 * 2.1, the painter for it, and the 3D games with their data and pictures. The card of every other plugin has none of it.
 */
function buildCard(packages: LayoutPackage[], games3d = false): string {
  const code = packages.map((l) => `LAYOUTS[${JSON.stringify(l.meta.id)}] = (function () {\n"use strict";\n${l.js}\nreturn { render: render, own: ${l.meta.ownHeader ? "true" : "false"}, foot: ${l.meta.ownFooter ? "true" : "false"}, inner: ${l.meta.inner ? "true" : "false"} };\n})();`).join("\n");
  // 0.122.0: the kit's runtime, then each activity's screen.js as a function of its own, strict, with nothing of the card in reach.
  // 0.139.0: GamezPlug's game kit first (pure helpers, no page access), which the runtime hands to every game as ctx.kit.
  const acts = `${games3d ? `${GAME_KIT_3D_JS}\n${GAME_3D_JS}` : GAME_KIT_JS}\n${ACTIVITY_RUNTIME_JS}\n` + BUILT_ACTIVITIES.filter((b) => b.js).map((b) => `ACT_SCREENS[${JSON.stringify(b.activity.id)}] = (function () {\n"use strict";\n${b.js}\nreturn render;\n})();`).join("\n") + "\n" + BUILT_ACTIVITIES.filter((b) => b.game && (games3d || !b.files)).map((b) => `${b.files ? `ACT_FILES[${JSON.stringify(b.activity.id)}] = ${JSON.stringify(b.files)};\n` : ""}ACT_GAMES[${JSON.stringify(b.activity.id)}] = (function () {\n"use strict";\n${b.game}\nreturn game;\n})();`).join("\n");
  const script = SCRIPT_SRC.replace("__LAYOUTS__", () => code).replace("__ACTIVITIES__", () => acts).replace("__ICONS__", JSON.stringify(ICONS)).replace("__MARK__", JSON.stringify(MARK)).replace("__MAIL__", JSON.stringify(`${siteConfig.url}/connect/email`)).replace("__UI_LANG__", () => JSON.stringify(CARD_UI)).replace("__BUILD__", () => JSON.stringify(BUILD));
  // 0.31.0: the layouts' own styles, each scoped under .lay-<id> (layout-check.ts), after the card's. A style
  // closing tag in a layout's CSS would end the style element, so it is taken out.
  const layoutCss = ".lay [hidden]{display:none!important}\n.lay svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}\n" + packages.map((l) => l.css.replace(/<\/style/gi, "")).join("\n");
  // 0.122.0: the activities' styles: the runtime's (.act…), then each activity's own, scoped under .act-<id> by the kit's checker.
  const activityCss = "\n.actwrap{display:grid;gap:10px}.actbox{padding:2px 0}\n" + [ACTIVITY_RUNTIME_CSS, ...BUILT_ACTIVITIES.map((b) => b.css)].join("\n").replace(/<\/style/gi, "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}${layoutCss}${activityCss}</style></head><body><div id="app"></div><script type="module">${script.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
}
const uriOf = (html: string) => `ui://bizplug/plugin-${createHash("sha256").update(html).digest("hex").slice(0, 12)}.html`;

let PLUGIN_HTML = buildCard(LAYOUT_PACKAGES);
let extraKey = "";
let inUse = LAYOUT_PACKAGES;
/** 0.163.0: the 3D games' card and its address, built when a plugin first asks for it, with the same layouts. */
let card3d: { html: string; uri: string } | null = null;
const games3dCard = () => {
  if (!card3d) {
    const html = buildCard(inUse, true);
    card3d = { html, uri: uriOf(html) };
  }
  return card3d;
};

export const pluginWidgetHtml = (frames: Frames = false) => (hasGames3d(frames) ? games3dCard().html : PLUGIN_HTML);
/**
 * Content-addressed: a changed card gets a new URI, so ChatGPT never shows a stale copy. It changes with a deploy
 * and when the layouts in use change (withLayouts); `let`, so importers read the current one.
 */
export let PLUGIN_WIDGET_URI = uriOf(PLUGIN_HTML);
/** Any plugin card URI ever published; ChatGPT keeps old URIs for hours and they read the current card. */
export const isPluginWidgetUri = (uri: unknown): uri is string => typeof uri === "string" && /^ui:\/\/bizplug\/plugin-[0-9a-z]+\.html$/.test(uri);

/**
 * 0.23.0: the same card under its own address for an MCP Apps host (Claude), which reads it as
 * text/html;profile=mcp-app. ChatGPT keeps the address above, so nothing changes there.
 */
export let PLUGIN_APP_URI = PLUGIN_WIDGET_URI.replace(/\.html$/, ".app.html");

/**
 * Builds the card again with exactly these layout packages, when they differ from the ones it has: the layouts at
 * least one business has selected (card-layouts-store.ts, `cardPackages`). A layout nobody selected is only a
 * listing; its code is not in the card. Called before the card or its address is used (plugin-mcp.ts serve).
 * Until the first call the card carries every built-in layout, so nothing depends on the call having happened.
 */
export function withLayouts(packages: LayoutPackage[]): void {
  const key = createHash("sha256").update(JSON.stringify(packages)).digest("hex");
  if (key === extraKey) return;
  extraKey = key;
  inUse = uniquePackages(packages);
  card3d = null;
  PLUGIN_HTML = buildCard(inUse);
  PLUGIN_WIDGET_URI = uriOf(PLUGIN_HTML);
  PLUGIN_APP_URI = PLUGIN_WIDGET_URI.replace(/\.html$/, ".app.html");
}
const uniquePackages = (packages: LayoutPackage[]) => packages.filter((l, i) => packages.findIndex((x) => x.meta.id === l.meta.id) === i);

let oneOff: { key: string; html: string } | null = null;
/**
 * The card with these packages, without changing the card plugins serve: for /preview/card, which draws a layout
 * that may not be in the card yet because nobody selected it. The last one built is kept.
 */
export function cardHtmlWith(packages: LayoutPackage[]): string {
  const key = createHash("sha256").update(JSON.stringify(packages)).digest("hex");
  if (key === extraKey) return PLUGIN_HTML;
  if (oneOff?.key !== key) oneOff = { key, html: buildCard(uniquePackages(packages)) };
  return oneOff.html;
}
export const isPluginAppUri = (uri: unknown): uri is string => typeof uri === "string" && /^ui:\/\/bizplug\/plugin-[0-9a-z]+\.app\.html$/.test(uri);

/**
 * 0.35.0: where YouTube's player comes from. A card may frame it only when its resource says so (frameDomains,
 * and frame_domains for ChatGPT's older key); nothing else is ever framed.
 */
export const VIDEO_FRAME_ORIGIN = "https://www.youtube-nocookie.com";
/**
 * The card's address. A plugin that may play videos (`frames`) reads the same card under its own address, because
 * a host keeps a card's permissions with its address: a plugin that starts to play videos must be read again.
 */
/**
 * 0.134.0: what a card may frame. `true` is YouTube's player alone (0.35.0); a list is every origin, which may hold
 * YouTube's and the origins of the business's own tours (`tourPopup`). `false` or an empty list frames nothing.
 */
export type Frames = boolean | readonly string[];
/**
 * 0.146.0: not an origin but the microphone, in the same list, because it too is a permission a host keeps with the
 * card's address: a card that asks for it has its own address ("m"), and its resource says so (ui.permissions).
 */
export const MICROPHONE = "permission:microphone";
/**
 * 0.163.0: not a permission but the card itself, in the same list because it too goes with the card's address: a plugin
 * with a 3D game switched on reads the card that can play it ("g"; buildCard `games3d`). It frames nothing.
 */
export const GAMES_3D = "card:games-3d";
const hasGames3d = (frames: Frames) => Array.isArray(frames) && frames.includes(GAMES_3D);
const asksMic = (frames: Frames) => Array.isArray(frames) && frames.includes(MICROPHONE);
const permissions = (frames: Frames) => (asksMic(frames) ? { permissions: { microphone: {} } } : {});
export const frameOrigins = (frames: Frames = false): string[] => (frames === true ? [VIDEO_FRAME_ORIGIN] : frames ? [...new Set(frames)].filter((o) => o !== MICROPHONE && o !== GAMES_3D) : []);
/** The part of the card's address that names what it may frame: "yt" for YouTube's player, "t" and a hash for tours. */
function frameTag(frames: Frames): string {
  const all = frameOrigins(frames), rest = all.filter((o) => o !== VIDEO_FRAME_ORIGIN).sort();
  let h = 0x811c9dc5;
  for (const c of rest.join(" ")) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return (hasGames3d(frames) ? "g" : "") + (asksMic(frames) ? "m" : "") + (all.includes(VIDEO_FRAME_ORIGIN) ? "yt" : "") + (rest.length ? "t" + h.toString(16).padStart(8, "0") : "");
}
const cardUri = (app: boolean, frames: Frames) => (hasGames3d(frames) ? (app ? games3dCard().uri.replace(/\.html$/, ".app.html") : games3dCard().uri) : app ? PLUGIN_APP_URI : PLUGIN_WIDGET_URI);
export const pluginCardUri = (app = false, frames: Frames = false) => cardUri(app, frames).replace(/^(ui:\/\/bizplug\/plugin-[0-9a-f]+)/, "$1" + frameTag(frames));

/** tools/list _meta for show_menu: the card it renders in. With `app`, the card for an MCP Apps host. */
export const pluginCardToolMeta = (app = false, frames: Frames = false) => ({
  ui: { resourceUri: pluginCardUri(app, frames) },
  "openai/outputTemplate": pluginCardUri(app, frames),
  "openai/widgetAccessible": true,
  "openai/toolInvocation/invoking": "Opening the menu",
  "openai/toolInvocation/invoked": "Menu ready",
});

/** tools/list _meta for a tool whose result the card draws (plugin version 0.3.0 and later). */
export const pluginResultToolMeta = (invoking: string, invoked: string, app = false, frames: Frames = false) => ({ ...pluginCardToolMeta(app, frames), "openai/toolInvocation/invoking": invoking, "openai/toolInvocation/invoked": invoked });
/** tools/list _meta for a tool the card may call but whose result stays in the chat. */
export const pluginCallableToolMeta = { "openai/widgetAccessible": true };

/**
 * Where the card may load images from: menu photos (CARD_IMAGE_ORIGINS) and, from 0.21.0, the business's banner,
 * which BizPlug's own site serves (card-banner.ts).
 */
const IMAGE_ORIGINS = [...CARD_IMAGE_ORIGINS, ...siteOrigins()];
/**
 * resources/read _meta: no network (images load from IMAGE_ORIGINS), links open outside; the description ChatGPT's
 * model sees with the card. With `frames` (0.35.0, a business whose social media has YouTube videos) the card may
 * also frame YouTube's player; from 0.134.0 the list may also hold the origins of the business's own tours
 * (`tourPopup`). It frames nothing else, and without `frames` the host allows no frame at all.
 */
export const pluginWidgetMeta = (frames: Frames = false) => ({
  ui: { prefersBorder: true, ...permissions(frames), csp: { connectDomains: [], resourceDomains: IMAGE_ORIGINS, ...(frameOrigins(frames).length ? { frameDomains: frameOrigins(frames) } : {}) } },
  "openai/widgetPrefersBorder": true,
  // 0.49.0: the card may float (picture-in-picture) while the assistant answers, or open full screen.
  "openai/ui": { availableDisplayModes: ["inline", "pip", "fullscreen"] },
  "openai/widgetDescription":
    "An interactive card for a business plugin: a menu with one button per thing the customer can do, short forms for their input, and the results (a price list, availability, open times, an estimate, a status, a sent request). The card already shows the menu or the result: do not repeat it in full; add one short next step at most.",
  "openai/widgetCSP": { connect_domains: [], resource_domains: IMAGE_ORIGINS, ...(frameOrigins(frames).length ? { frame_domains: frameOrigins(frames) } : {}), redirect_domains: ["https://wa.me", "https://api.whatsapp.com", new URL(siteConfig.url).origin, "https://checkout.stripe.com"] },
});
/** resources/read _meta for an MCP Apps host: a border, no network, images from IMAGE_ORIGINS only, as in ChatGPT. */
export const pluginAppMeta = (frames: Frames = false) => ({ ui: { prefersBorder: true, ...permissions(frames), csp: { connectDomains: [], resourceDomains: IMAGE_ORIGINS, ...(frameOrigins(frames).length ? { frameDomains: frameOrigins(frames) } : {}) } } });
