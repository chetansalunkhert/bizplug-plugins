// What a plugin can be bundled with: where its requests go, and the systems it can connect to. The client
// portal shows these on every plugin and lets a client choose the ones they want; the choice goes to the
// BizPlug team with the deploy request. Statuses must stay true (CLAUDE.md): only mark something "included"
// when the standard plan really does it. Custom integrations follow src/lib/integrations.ts: separate work,
// quoted before anything is built.
import type { Engine, Span } from "@/lib/industry-functions";
import { contractsFor } from "@/lib/partner-contracts";
import { CUSTOMER_LINKS, type CustomerLinkKey } from "@/lib/customer-links";
import { CONVEX_PATH, CONVEX_SECRET_ENV, CONVEX_TABLE } from "@/lib/convex-table";
import { SUPABASE_SQL, SUPABASE_TABLE } from "@/lib/supabase-table";

export type AddonStatus = "included" | "setup" | "custom";
export type AddonGroup = "requests" | "workflow" | "chat" | "website" | "pms" | "pos" | "tables" | "scheduling" | "jobs" | "activities" | "rentals" | "records" | "ticketing" | "forms" | "payments" | "calendars" | "reviews" | "social" | "access" | "card";

export type Addon = {
  id: string;
  name: string;
  group: AddonGroup;
  status: AddonStatus;
  /** One sentence: what the client gets. */
  what: string;
  /** What the business must have before it can switch this on, shown at the top of its panel. Short and concrete. */
  needs?: string[];
  /** One sentence for the public site: why it is worth having, in the business's terms. Must be true of `what`. */
  value?: string;
  /**
   * How the client sets it up or gets it switched on, step by step. The portal shows these under each option and
   * for everything the client has chosen. Like the statuses, they must describe what really happens.
   */
  steps: string[];
  /** Something to open while following the steps, e.g. the example webhook request or the how-to page. */
  link?: { label: string; href: string };
  /**
   * For work BizPlug does with the client: a way to get most of the result today with what the plan already
   * includes, written as steps the client can follow alone. Only what works today, with its limits said.
   */
  today?: { title: string; steps: string[]; note?: string };
  /** What the custom build adds over `today`. */
  adds?: string;
  /** What BizPlug asks before it can quote or connect, so the client can have it ready. */
  prepare?: string[];
};

export const ADDON_STATUS_LABEL: Record<AddonStatus, string> = {
  included: "Included",
  setup: "Set up with you",
  custom: "Custom integration",
};

export const ADDON_STATUS_NOTE: Record<AddonStatus, string> = {
  included: "Part of the standard plugin.",
  setup: "Part of the plan; BizPlug sets it up with you before it is switched on.",
  custom: "Separate work, quoted before anything is built. Consulting fees may apply.",
};

/** A line under a group's heading, where its tiles are easy to mistake for something else. */
export const ADDON_GROUP_HINT: Partial<Record<string, string>> = {
  "Where your customers' requests are sent": "When a customer sends a request from your plugin, a copy goes to every tool you switch on here. These tools receive requests only: they do not bring your own information into the plugin. That is done on the Data tab.",
  "Pass requests on with Zapier, Make or n8n": "Each of these three carries the same Webhook URL box: make the webhook in the tool you use, paste its URL there, and it is saved once for all three. They are separate products with their own plans, and some charge for webhooks or for the number of runs.",
  "Activities in your card": "Things your customers do in your card beyond asking: answer a poll, take a short check, watch your clips, tick off your steps. They come from BizPlug's open-source activities kit (ACTIVITIES.md in the public plugin repository). The ones marked Set up with you are ready; the ones marked Custom integration are ideas built for you on request.",
  "Property management systems (PMS)": "Your rooms or homes, open nights and prices read from your own booking system, through an integration a partner built for it. Each system that has one has its own tile below.",
};

export const ADDON_GROUP_LABEL: Record<AddonGroup, string> = {
  requests: "Where your customers' requests are sent",
  workflow: "Pass requests on with Zapier, Make or n8n",
  chat: "Chat with your customers",
  website: "Booking from your website",
  pms: "Property management systems (PMS)",
  pos: "Ordering and shop systems (POS, e-commerce)",
  tables: "Table reservation systems",
  scheduling: "Scheduling systems",
  jobs: "Job and quoting systems (field service)",
  activities: "Tour, ticket and activity booking systems",
  rentals: "Rental and booking systems",
  records: "Membership and records systems",
  ticketing: "Event-specific tools",
  forms: "Forms",
  payments: "Payment pages",
  calendars: "Calendars and booking pages",
  reviews: "Directions and reviews",
  social: "Social media",
  access: "Who can use your plugin",
  card: "Activities in your card",
};

// Offered on every plugin.
const ALWAYS: Addon[] = [
  {
    id: "email", name: "Email", group: "requests", status: "included",
    what: "Every order, booking or request is emailed to the inbox you choose.",
    needs: ["An inbox your team reads."],
    value: "Every request lands in the inbox your team already watches, with a button to reply to the customer, so there is no new tool to check.",
    steps: [
      "Enter the inbox that should receive requests and press Save. It applies to your test and live plugin at once. Left empty, requests go to the notify_email column of business.csv.",
      "Press Send a test email and check that inbox, and its spam folder.",
      "Each email has the request, the customer's contact details and a Reply to customer button. Use the button: a plain reply goes to BizPlug, not to the customer.",
    ],
  },
  {
    id: "google-sheets", name: "Google Sheets", group: "requests", status: "included",
    what: "A row per request in a sheet in your own Google Drive. You connect it yourself with Google sign-in.",
    needs: ["A Google account that should own the sheet.", "Your plugin live on test (request your test deploy first)."],
    value: "A running list of every order, booking and enquiry that you can sort, share and total, with nothing copied by hand.",
    steps: [
      "Your plugin must be live on test first: request your test deploy.",
      "Press Connect Google Sheets and sign in with the Google account that should own the sheet. BizPlug gets access to the one sheet it creates, not to the rest of your Drive.",
      "A sheet named BizPlug requests appears in your Drive, and every request adds a row. You can disconnect on the same page at any time; the sheet stays yours.",
      "Press Add a test row and look for it in the sheet.",
    ],
  },
  {
    id: "webhook", name: "Webhook", group: "requests", status: "included",
    what: "Each request is posted to a URL you give us, which is how Zapier, Make and n8n receive it.",
    needs: ["A system or tool that can receive a web request at an https:// address."],
    value: "Your own system gets each request as data the moment it is made, so it can go straight into the software you already run.",
    steps: [
      "Create the URL that will receive your requests. In Zapier: Webhooks by Zapier, Catch Hook. In Make: Webhooks, Custom webhook. In n8n: a Webhook node set to POST (use its production URL). The URL must start with https://.",
      "Paste the URL and press Save. It is stored encrypted and applies to your test and live plugin at once. Treat it like a password: anyone who has it can post to it.",
      "Press Send a test request. You see what your URL answered, or the error if it failed.",
      "Each request is posted once as JSON; the example request shows every field. A failed delivery is not retried, so keep the URL working.",
    ],
    link: { label: "Example request (JSON)", href: "/webhooks/example-request.json" },
  },
];

// Zapier, Make and n8n (integrations.ts `workflowTools`): the three workflow tools, in their own group. Each carries
// the same Webhook URL box, so the setup is right in the tile: it is the one URL the Webhook tile saves, and pasting
// a new one in any of them replaces it everywhere. Separate products with their own plans (integrations.ts
// `workflowNote`); BizPlug has no listed app inside them.
const WORKFLOW_SAVE =
  "Paste that URL into the Webhook URL box below and press Save. It is stored encrypted and applies to your test and live plugin at once. Treat it like a password: anyone who has it can post to it. The same URL serves the other two tiles and Webhook: it is saved once, and pasting a new one in any of them replaces it.";
const WORKFLOW_TEST = (tool: string) =>
  `Press Send a test request below: it arrives in ${tool} as a real request, so you can map its fields. From then on, every request a customer makes starts it.`;
const WORKFLOW_NOTE = "It is a separate product with its own plans, and some charge for webhooks or for the number of runs. BizPlug is not affiliated with it.";
const WORKFLOW_LINK = { label: "How to send requests to a webhook", href: "/how-to/requests/webhook" };
const ZAPIER: Addon = {
  id: "zapier", name: "Zapier", group: "workflow", status: "included",
  what: "Each request starts your Zap, which passes it on to the apps Zapier connects.",
  needs: ["A Zapier account, and a Zap started with the Webhooks by Zapier trigger, Catch Hook."],
  value: "Each request moves on to the apps you already use through Zapier, with no code and no custom build.",
  steps: [
    "In Zapier, start a Zap with the Webhooks by Zapier trigger, “Catch Hook”, and copy the URL it gives you.",
    WORKFLOW_SAVE,
    WORKFLOW_TEST("Zapier"),
    WORKFLOW_NOTE,
  ],
  link: WORKFLOW_LINK,
};
const MAKE: Addon = {
  id: "make", name: "Make", group: "workflow", status: "included",
  what: "Each request starts your scenario, which maps it into the modules for your other apps.",
  needs: ["A Make account, and a scenario started with a Custom webhook module."],
  value: "Each request moves on to the apps you already use through Make, with no code and no custom build.",
  steps: [
    "In Make, start a scenario with a “Custom webhook” module and copy its address.",
    WORKFLOW_SAVE,
    WORKFLOW_TEST("Make"),
    WORKFLOW_NOTE,
  ],
  link: WORKFLOW_LINK,
};
const N8N: Addon = {
  id: "n8n", name: "n8n", group: "workflow", status: "included",
  what: "Each request starts a workflow in your n8n: in n8n Cloud, or on your own server.",
  needs: ["n8n Cloud, or your own n8n server.", "A workflow started with a Webhook node set to POST (use its production URL)."],
  value: "Each request moves on to the apps you already use through n8n, in the cloud or hosted by you, with no code and no custom build.",
  steps: [
    "In n8n, start a workflow with a Webhook node set to POST and copy its production URL.",
    WORKFLOW_SAVE,
    WORKFLOW_TEST("n8n"),
    `Works in n8n Cloud or on your own server, if you host n8n yourself. ${WORKFLOW_NOTE}`,
  ],
  link: WORKFLOW_LINK,
};
const WORKFLOW_ADDONS = [ZAPIER, MAKE, N8N];

/**
 * How every custom integration goes, from ticking the box to live. The same for all of them, so it lives once;
 * it follows `integrationSteps` in integrations.ts. Nothing is built before the client agrees to a quote.
 */
export const CUSTOM_PROCESS = [
  "Open it under Integrations and press Request. Your plugin does not wait for it: the standard plugin can be tested and go live in the meantime.",
  "Request your deploy. Your choice goes to BizPlug with the request. Write what you already know (see Have this ready) in the box above the deploy button, Anything we should know.",
  "BizPlug, or one of its partners, emails you with any questions left and checks what the other system allows.",
  "You get a quote: what will be built, how long it takes and what it costs. The fee is separate from your plan. Nothing is built or charged until you agree.",
  "It is built and tested with you, then switched on for your plugin.",
];

// Posted by BizPlug itself to a Slack incoming webhook the client creates for their channel (business-notify.ts).
const SLACK: Addon = {
  id: "slack", name: "Slack", group: "requests", status: "included",
  what: "Every request posted to a channel in your Slack workspace, by BizPlug itself.",
  needs: ["A Slack workspace.", "Permission to add an app to it. In many workspaces only an admin can."],
  value: "The whole team sees a new request in its channel the moment it arrives, so the first person free can pick it up.",
  steps: [
    "In Slack, make an incoming webhook for the channel that should get your requests: at api.slack.com/apps create an app for your workspace, open Incoming Webhooks, switch it on, press Add New Webhook to Workspace and choose the channel. In many workspaces only an admin can add an app.",
    "Copy the webhook URL Slack gives you. It starts with https://hooks.slack.com/.",
    "Paste it into Slack webhook URL and press Save. It is stored encrypted and applies to your test and live plugin at once. Treat it like a password: anyone who has it can post to that channel.",
    "Press Send a test message and look for it in the channel. From then on every request is posted there, next to the email you already get.",
  ],
  link: { label: "How to get requests in Slack", href: "/how-to/requests/slack" },
};

// The business's own WhatsApp number: a link that opens a chat with it (wa.me). No WhatsApp service in between.
const WHATSAPP: Addon = {
  id: "whatsapp", name: "WhatsApp", group: "chat", status: "included",
  what: "A WhatsApp button to your business's own number, with your contact details and after each request.",
  needs: ["A phone number that is on WhatsApp or WhatsApp Business."],
  value: "Customers who would rather chat than wait for an email reach you on WhatsApp in one tap, with their message already started.",
  steps: [
    "Enter your business's WhatsApp number with its country code, and the message a customer starts with, then press Save. It applies to your test and live plugin at once.",
    "Press Open WhatsApp to test it: WhatsApp opens a chat with that number and your message filled in. Nothing is sent until you press send there.",
    "Customers get the same button with your contact details and after they send a request. Requests still reach you by email; the button is an extra way for a customer to reach you.",
    "The button shows from plugin version 0.5.0. If your plugin runs an older version, press Upgrade on your plugin page.",
  ],
  link: { label: "How WhatsApp works with your plugin", href: "/how-to/requests/whatsapp" },
};

const CONCIERGE_LINK = { label: "How WhatsApp works with your plugin", href: "/how-to/requests/whatsapp" };
// Ordering and booking on WhatsApp (0.81.0), set up by the client alone in one of two ways: its msg2ai assistant with
// its own API key (msg2ai-connect.ts), or a filled-in message to its own number (client-integrations.ts `handoff`).
const WHATSAPP_READY: Addon = {
  id: "whatsapp-concierge", name: "WhatsApp ordering and booking", group: "chat", status: "included",
  what: "Customers finish their order or booking with your business on WhatsApp: through your msg2ai assistant, or as a message to your own number.",
  needs: ["Either a msg2ai account with a WhatsApp assistant and an API key (scopes assistants:read and briefs:write), or a phone number that is on WhatsApp or WhatsApp Business."],
  value: "A customer who chose an order or a stay in ChatGPT or Claude continues with you on WhatsApp in one tap, with what they chose already there, and without giving a name or email first.",
  steps: [
    "With msg2ai: in msg2ai, create an API key with the scopes assistants:read and briefs:write and copy it. Paste it under Way 1 and press Check and save. BizPlug asks msg2ai whether the key holds both scopes and which of your assistants have a WhatsApp number, and saves the key, encrypted, only then. Pick the assistant that receives them. If you attach a WhatsApp number to an assistant in msg2ai later, press List my assistants again: it asks msg2ai with the saved key.",
    "Without msg2ai: enter your business's WhatsApp number with its country code under Way 2 and press Save. The customer then gets a WhatsApp link to that number with the order or booking written out, and sends it as a message.",
    "The way you saved last is the one in use. Press Try it with a sample to get the link a customer would get, and open it on your phone. Nothing is sent until you press send in WhatsApp.",
    "With msg2ai, the plugin hands your assistant what the customer chose (the items or the room, the dates, the party and the total; nothing about the customer) and gives the customer a code. When they send it, your assistant answers with what they chose, and you confirm it there. With a message, the text is the customer's own: check it against your list, since they can change it before sending.",
    "Either way the assistant asks for no name or email, no request is emailed to you for it, and nothing is ordered or booked until you confirm it on WhatsApp. msg2ai is a separate product with its own plan.",
    "It works from plugin version 0.81.0. If your plugin runs an older version, press Upgrade on its Overview tab.",
  ],
  link: CONCIERGE_LINK,
};
// The business's assistant in msg2ai, the WhatsApp service of the company behind BizPlug: the client enters the
// assistant's WhatsApp number and its join code, and the WhatsApp button opens that assistant (client-integrations.ts).
const MSG2AI_ASSISTANT: Addon = {
  id: "msg2ai-assistant", name: "Msg2ai WhatsApp assistant", group: "chat", status: "included",
  what: "The WhatsApp button opens your assistant in msg2ai, which continues with your customer on WhatsApp.",
  needs: ["A WhatsApp assistant in msg2ai, with its WhatsApp number and its join code."],
  steps: [
    "Enter the WhatsApp number of your assistant in msg2ai, with its country code, and the assistant's join code, then press Save. It applies to your test and live plugin at once.",
    "Press Open WhatsApp to test it: WhatsApp opens a chat with that number and the message Join followed by your code filled in. Nothing is sent until you press send there.",
    "Customers get the same button with your contact details and after they send a request. While an assistant is saved here, the button opens the assistant instead of the number saved under WhatsApp.",
    "Requests still reach you by email. msg2ai is a separate product with its own plan: BizPlug only opens the chat, and what the assistant says there is set up in msg2ai.",
    "The button shows from plugin version 0.5.0. If your plugin runs an older version, press Upgrade on your plugin page.",
  ],
  link: CONCIERGE_LINK,
};

// Other systems BizPlug posts each request to itself (request-destinations.ts). The client enters what the
// system needs and tests it; the fields and their hints are on the card.
const destLink = { label: "How to send requests to your other tools", href: "/how-to/requests/team-tools" };
const DEST_END = "It is stored encrypted and applies to your test and live plugin at once. Requests still reach you by email as well.";
const TEAMS: Addon = {
  id: "teams", name: "Microsoft Teams", group: "requests", status: "included",
  what: "Every request posted to a channel in Microsoft Teams, by BizPlug itself.",
  needs: ["A Microsoft Teams channel.", "The Workflows app in Teams, to make the webhook."],
  value: "A new request appears in your Teams channel the moment it arrives, so nobody has to watch an inbox for it.",
  steps: [
    "In Teams, open the channel, choose More options, then Workflows, and pick the template Send webhook alerts to a channel. Save it and copy the webhook URL it gives you.",
    `Paste the URL into Teams webhook URL and press Save. ${DEST_END}`,
    "Press Send a test message and look for it in the channel.",
  ],
  link: destLink,
};
const HUBSPOT: Addon = {
  id: "hubspot", name: "HubSpot", group: "requests", status: "included",
  what: "Every request sent to HubSpot as a form submission, which creates or updates the customer's contact.",
  needs: ["A HubSpot account (the free one is enough).", "A form in it with the fields Email, First name, Last name, Phone number and Message, and CAPTCHA off."],
  value: "Every customer who asks through ChatGPT or Claude becomes a contact in your CRM, so follow-up starts from a complete list.",
  steps: [
    "In HubSpot, make a form with the fields Email, First name, Last name, Phone number and Message, and switch CAPTCHA off for it. The form does not need to be on a page.",
    "Open the form's embed code and copy the two values in it: portalId (your Hub ID) and formId.",
    `Enter them and press Save. ${DEST_END}`,
    "Press Send a test contact and look for the submission on the form, and for the contact BizPlug test in your contacts. If HubSpot rejects a field, the card shows which one.",
  ],
  link: destLink,
};
const TWENTY: Addon = {
  id: "twenty", name: "Twenty CRM", group: "requests", status: "included",
  what: "Every request filed in your own Twenty CRM: the customer as a person (found by email, else added) and a note with the request, tagged with the event or plugin and the date and time.",
  needs: ["A Twenty workspace (cloud or self-hosted) and an API key from Settings, APIs & Webhooks."],
  value: "Every customer who asks through ChatGPT or Claude lands in your CRM with the event and the time, ready to follow up.",
  steps: [
    "In Twenty, open Settings, APIs & Webhooks, and create an API key. Copy it.",
    `Paste it here; leave the address empty for Twenty's cloud, or give your own https address if you host Twenty yourself. Press Save: BizPlug checks the key with Twenty first. ${DEST_END}`,
    "Press Add a test person and look for BizPlug test in your People, with a note on it.",
    "From then on each request adds or finds the person by email and adds a note titled with the event or plugin, the request and the date and time. Attendees who share their LinkedIn profile (My registration) get it on their person and in a note.",
  ],
  link: destLink,
};
const SUPABASE: Addon = {
  id: "supabase", name: "Supabase", group: "requests", status: "included",
  what: "Every request added as a row in a table of your own Supabase database.",
  needs: [`A Supabase project with the table ${SUPABASE_TABLE} (the SQL is on this card).`, "The project URL and an API key: a publishable key with the insert policy, or a secret key."],
  value: "Each request lands in your own Postgres database, where your app, your agents and your reports can read it.",
  steps: [
    `In Supabase, open the SQL editor of your project and run: ${SUPABASE_SQL.replace(/\n/g, " ")} It makes the table and lets the publishable key add rows only, never read or change them.`,
    "Open Project Settings: copy the Project URL (Data API) and the publishable key (API Keys). A secret key also works without the policy, but it can read and change your whole database.",
    `Paste them here; name another table if you made one with the same columns. Press Save: BizPlug checks the key and the table with Supabase first. ${DEST_END}`,
    `Press Add a test row and look for it in the Table editor, in ${SUPABASE_TABLE}.`,
  ],
  link: destLink,
};
const CONVEX: Addon = {
  id: "convex", name: "Convex", group: "requests", status: "included",
  what: "Every request added as a document in a table of your own Convex project.",
  needs: [`A Convex project where you can add a file and deploy (the code is on the how-to page).`, `A secret of your own, set on the deployment as ${CONVEX_SECRET_ENV}.`],
  value: "Each request lands in your own Convex database, live in every query your app already runs.",
  steps: [
    `Add the file convex/bizplug.ts and the route ${CONVEX_PATH} in convex/http.ts to your Convex project: copy both from the how-to page (link below). With a convex/schema.ts, add the table ${CONVEX_TABLE} there too.`,
    `Set a secret of at least 16 characters on the deployment: npx convex env set ${CONVEX_SECRET_ENV} <your secret> (add --prod for production), then deploy with npx convex deploy.`,
    `Paste the HTTP Actions URL (Settings, URL & Deploy Key, ending in .convex.site) and the same secret here. Press Save: BizPlug checks the route and the secret first, and writes nothing. ${DEST_END}`,
    `Press Add a test document and look for it in the dashboard's Data tab, in ${CONVEX_TABLE}.`,
  ],
  link: destLink,
};
const OBSIDIAN: Addon = {
  id: "obsidian", name: "Obsidian", group: "requests", status: "included",
  what: "Every request added as a note in your Obsidian vault, with its details in the note's properties.",
  needs: ["Obsidian with the community plugin Local REST API, on a computer that stays on.", "A tunnel (Cloudflare Tunnel, ngrok or Tailscale Funnel) that gives the plugin a public https address."],
  value: "Each request becomes a note next to the rest of your notes, ready to link, tag and follow up.",
  steps: [
    "In Obsidian, open Settings, Community plugins, Browse, and install and enable Local REST API. Copy the API key from its settings.",
    "Obsidian runs on your computer, so BizPlug can only reach it through a tunnel. Point Cloudflare Tunnel, ngrok or Tailscale Funnel at the plugin (https://127.0.0.1:27124, or the non-encrypted http://127.0.0.1:27123 if you switch it on) and copy the https address the tunnel gives you.",
    `Paste the address and the key, and name a folder or leave it empty for BizPlug requests. Press Save: BizPlug checks with the plugin that the key is accepted. ${DEST_END}`,
    "Press Add a test note and look for it in the folder.",
    "A note is added only while that computer, Obsidian and the tunnel are running. A request at another time is not added there, so keep your requests inbox or another channel on as well.",
    "This sends your customers' requests into your vault. To fill your plugin's lists from your notes, the other way round, use Your Obsidian vault on the Data tab: it reads the vault from GitHub and needs no computer left on.",
  ],
  link: destLink,
};
// A text message to the business's own phone for every request, through its own Twilio or Vonage account
// (sms-destinations.ts). The business pays its provider for each message; BizPlug sends from its saved number.
const smsLink = { label: "How to get requests by text message", href: "/how-to/requests/text-messages" };
const SMS_END = "Each message is sent from your own account and paid by it at your provider's price.";
const TWILIO: Addon = {
  id: "twilio", name: "Twilio", group: "requests", status: "included",
  what: "Every request sent as a text message to your phone: by WhatsApp from your approved WhatsApp sender, by RCS from your approved RCS sender, or by SMS from a number on your own Twilio account.",
  needs: ["A Twilio account with a phone number that can send SMS, or an approved RCS or WhatsApp sender.", "For US numbers, A2P 10DLC registration or toll-free verification in Twilio."],
  value: "A new request reaches your phone the moment it arrives, so you can answer the customer quickly, even away from your inbox.",
  steps: [
    "In the Twilio Console, copy your Account SID and Auth Token from Account Info on the home page.",
    "Under Phone Numbers, pick the number that sends the texts (it needs SMS). For RCS, use the Messaging Service that holds your approved RCS sender (its SID starts with MG), or the RCS sender ID. For WhatsApp, use the number or Messaging Service that Twilio has approved for WhatsApp.",
    `Enter them with the mobile numbers that receive the requests (up to three) and press Save. BizPlug checks the Account SID and Auth Token with Twilio and that the numbers are on your account. ${DEST_END}`,
    `Press Send a test text and look for it on your phone. With a WhatsApp sender saved, the text goes by WhatsApp first; when Twilio refuses it, by RCS, and by SMS when RCS is refused too. ${SMS_END}`,
  ],
  link: smsLink,
};
const VONAGE: Addon = {
  id: "vonage", name: "Vonage", group: "requests", status: "included",
  what: "Every request sent as a text message to your phone: by WhatsApp from your WhatsApp-enabled number, by RCS from your approved RCS agent, or by SMS from a number on your own Vonage account.",
  needs: ["A Vonage API account with a number that can send SMS, or an approved RCS agent or WhatsApp number.", "For US numbers, 10DLC registration or toll-free verification in Vonage."],
  value: "A new request reaches your phone the moment it arrives, so you can answer the customer quickly, even away from your inbox.",
  steps: [
    "In the Vonage API Dashboard, copy your API key and API secret from the top of the page.",
    "Under Numbers, pick the number that sends the texts (it needs SMS). For RCS, copy the ID of your approved RCS agent. For WhatsApp, use the number Vonage has enabled for WhatsApp.",
    `Enter them with the mobile numbers that receive the requests (up to three) and press Save. BizPlug checks the API key and secret with Vonage and that the numbers are on your account. ${DEST_END}`,
    `Press Send a test text and look for it on your phone. With a WhatsApp number saved, the text goes by WhatsApp first; when Vonage refuses it, by RCS, and by SMS when RCS is refused too. ${SMS_END}`,
  ],
  link: smsLink,
};
// WhatsApp from BizPlug's own number (whatsapp-direct.ts): the tile is the business's opt-in, and BizPlug's
// registered Meta app does the sending, so there is nothing of the business's to set up or pay.
const WHATSAPP_DIRECT: Addon = {
  id: "whatsapp-direct", name: "WhatsApp", group: "requests", status: "included",
  what: "Every request sent to your WhatsApp as a message from BizPlug's own WhatsApp number. You only enter your number.",
  needs: ["Your WhatsApp number, with its country code."],
  value: "Requests reach your WhatsApp the moment they arrive, with no messaging account of yours to set up and nothing for your provider to charge.",
  steps: [
    "Under Integrations, open WhatsApp and enter your WhatsApp number, with its country code. Press Save.",
    "The message arrives as BizPlug's approved WhatsApp template, with your business's name and the request filled in — WhatsApp requires a template for a message to a number that has not written to the sender first.",
    `Press Send a test WhatsApp to see it arrive. Whether a number can receive it shows there first: one that cannot is named in the error. ${DEST_END}`,
  ],
  link: smsLink,
};
const NOTION: Addon = {
  id: "notion", name: "Notion", group: "requests", status: "included",
  what: "Every request added as a page in a Notion database.",
  needs: ["A Notion workspace where you can create a connection.", "A database for the requests, shared with that connection."],
  value: "Each request becomes a page in the database where you already plan your work, ready to assign and track.",
  steps: [
    "In Notion, make a database for your requests, or pick one you have. BizPlug fills in its title column and writes the request in the page.",
    "Make an internal connection in Notion's developer settings and copy its token. Then open the database, choose Add connections and add that connection.",
    `Paste the token and the link to the database and press Save. BizPlug checks both at once and tells you if Notion refuses them. ${DEST_END}`,
    "Press Add a test page and look for it in the database.",
  ],
  link: destLink,
};
const TRELLO: Addon = {
  id: "trello", name: "Trello", group: "requests", status: "included",
  what: "Every request added as a card on a Trello list.",
  needs: ["A Trello account with a board and a list for the requests.", "An API key and a token from Trello's Power-Up admin page."],
  value: "Each request becomes a card at the top of your list and moves through your board like any other job.",
  steps: [
    "At trello.com/apps/admin, make a Power-Up for your workspace, open its API key page and generate an API key. Use the Token link next to it and press Allow to get a token.",
    `Paste the key, the token and the link to your board. Name the list the cards should go to, or leave it empty for the first list. Press Save: BizPlug looks the list up at once. ${DEST_END}`,
    "Press Add a test card and look for it at the top of the list.",
    "The token can read and change your whole Trello account, so keep it secret. You can revoke it in Trello at any time.",
  ],
  link: destLink,
};
const AIRTABLE: Addon = {
  id: "airtable", name: "Airtable", group: "requests", status: "included",
  what: "Every request added as a record in an Airtable table.",
  needs: ["An Airtable base with a table that has the columns Reference, Request, Summary, Notes, Customer, Email, Phone and Received.", "A personal access token that can write records to that base."],
  value: "Each request becomes a record you can filter, group and report on next to the rest of your operations.",
  steps: [
    "In your table, make these text columns, spelled exactly: Reference, Request, Summary, Notes, Customer, Email, Phone, Received. Other columns are left alone.",
    "At airtable.com/create/tokens, make a personal access token with the scope data.records:write and add your base to it.",
    `Paste the token and the link to the table and press Save. ${DEST_END}`,
    "Press Add a test record and look for it in the table. If a column is missing, the card shows what Airtable answered.",
  ],
  link: destLink,
};

// Buttons to the business's own pages (client-integrations.ts CUSTOMER_LINKS): one add-on per tool, so each has
// its own tile and logo. The client pastes a link, the customer gets a button. BizPlug only opens the link;
// whatever happens on that page is the business's own tool.
const LINK_VALUE: Record<string, (name: string) => string> = {
  payments: (n) => `A customer who is ready can pay a deposit or the full amount right after the request, on your own ${n} page.`,
  calendars: (n) => `Customers who want a confirmed slot go straight to your ${n} page, instead of waiting for a reply.`,
  reviews: (n) => (n === "Google Maps" ? "Customers find their way to you in one tap." : `Happy customers are one tap from leaving you a review on ${n}.`),
  social: (n) => `Customers can open your ${n} from ChatGPT or Claude in one tap, and follow what you post.`,
};
const LINK_NOTE: Record<string, string> = {
  payments: "The button shows after a customer sends a request. BizPlug takes no payment and is not told whether the customer paid: check payments in your payment tool, and confirm the request yourself.",
  calendars: "The button shows with your contact details. The booking is made on that page, in your booking tool. Your plugin does not read its free times: the availability it shows still comes from the files you upload.",
  reviews: "The button shows with your contact details.",
  social: "The button shows with your contact details.",
};
export const linkAddonId = (key: string) => `link-${key}`;
const LINK_ADDONS: Addon[] = (Object.keys(CUSTOMER_LINKS) as CustomerLinkKey[]).map((key) => {
  const d = CUSTOMER_LINKS[key];
  const other = d.name.startsWith("Other ");
  return {
    id: linkAddonId(key), name: d.name, group: d.group, status: "included",
    what: other ? `A ${d.label} button to a page of your own.` : `A ${d.label} button to your ${d.name} page.`,
    ...(other ? {} : { value: LINK_VALUE[d.group](d.name) }),
    needs: [other ? "A public page of your own, at an https:// address." : `Your own ${d.name} page or account, and the link to it.`],
    steps: [
      `Copy the link to your ${other ? "page" : `${d.name} page`}, paste it and press Save. It applies to your test and live plugin at once.`,
      "Press Open to check that it opens the right page.",
      LINK_NOTE[d.group],
      "The buttons show from plugin version 0.6.0. If your plugin runs an older version, press Upgrade on your plugin page.",
    ],
    link: { label: "How to add buttons to your own pages", href: "/how-to/requests/customer-buttons" },
  };
});

// Offered where the plugin is about availability.
const calendarLimit = "Your plugin does not read your calendar: it works from the availability in the files you upload, and your business confirms every request itself.";
// 0.32.0: the business's own forms (form-links.ts), set up by the client alone in one tile.
const FORMS: Addon = {
  id: "forms", name: "Forms", group: "forms", status: "included",
  what: "Your own forms (Google Forms, Microsoft Forms, Typeform, Jotform, Tally and more) on your card and offered by the assistant, opened with what the customer already said filled in.",
  needs: ["A form in a form tool, and its share or prefilled link"],
  value: "Applications, registrations and surveys start from the chat, already filled in with what the customer said.",
  steps: [
    "Make the form in your form tool as usual, and copy its share link.",
    "To have answers filled in, use the form's prefilled link and put {name}, {email}, {phone}, {date} or {details} where an answer goes (in Google Forms: Get pre-filled link; Typeform: hidden fields; Tally, Jotform and Fillout: the field name after ?).",
    "Add it here with a name and when to offer it, and press Open to try it. Your plugin offers it from version 0.32.0.",
  ],
  link: { label: "How to add your forms", href: "/how-to/plug-in/forms" },
};

const calendarLink = { label: "How to connect a calendar or booking tool", href: "/how-to/requests/calendars" };
const CALENDARS: Addon[] = [
  {
    id: "google-calendar", name: "Google Calendar", group: "calendars", status: "included",
    what: "Every booking request added as an event to a BizPlug requests calendar in your own Google Calendar.",
    needs: ["A Google account whose calendar you use.", "Your plugin live on test (request your test deploy first)."],
    value: "Booking requests show up in your calendar on the right day and time, where you already plan your day.",
    steps: [
      "Your plugin must be live on test first: request your test deploy.",
      "Press Connect Google Calendar and sign in with the Google account whose calendar you use. BizPlug gets access to the one calendar it creates, not to your other calendars or events.",
      "A calendar named BizPlug requests appears in your Google Calendar. Each booking request is added there on its day, and at its time for an appointment, with the customer's details and the reference.",
      "Press Add a test event and look for it on today's date.",
      "Each event is a request, marked tentative and not blocking your time: you still confirm it with the customer. " + calendarLimit,
    ],
    link: calendarLink,
  },
];

// Checkout on the business's own payment account (checkout/index.ts, plugin version 0.9.0). Offered where a request
// carries a firm price. No `value` yet: live payments need BizPlug's approval per business, so the public site does not
// list them.
const CHECKOUT_COMMON = [
  "After a customer sends an order or booking with a price, your plugin opens a checkout page in your business's name, with the price from your published files. You are the merchant: the money goes to your account, never through BizPlug.",
  "Your plugin confirms the payment with the provider: on the page the customer returns to, when the customer asks for the status with their reference, and (for Stripe and SkipCash) from the provider's own notifications. You get an email when an order is paid. You still confirm the request itself.",
  "Paid orders are listed under Payments on your plugin page, where you can refund one in full or in part.",
  "It starts in test mode: no real money. Live payments are switched on per business once BizPlug has approved yours; then connect your live account the same way.",
  "Checkout shows from plugin version 0.9.0. If your plugin runs an older version, press Upgrade on your plugin page.",
];
const STRIPE_CHECKOUT: Addon = {
  id: "stripe-checkout", name: "Stripe checkout", group: "payments", status: "included",
  what: "Customers pay for an order or booking on a Stripe checkout page in your name, on your own Stripe account, right after the request.",
  needs: ["A Stripe account in your business's name."],
  steps: [
    "Press Sign in with Stripe and approve BizPlug in Stripe. Or, in Stripe's test mode, create a restricted key under Developers, API keys with Checkout Sessions: Write, Account: Read and Webhook Endpoints: Write, paste it and press Connect. A key is stored encrypted and not shown again; save the empty field to disconnect.",
    ...CHECKOUT_COMMON,
    "Test it with Stripe's test card 4242 4242 4242 4242, any future date and any CVC.",
  ],
  link: { label: "How checkout works", href: "/how-to/requests/stripe-checkout" },
};
const CHECKOUT_COM: Addon = {
  id: "checkout-com", name: "Checkout.com", group: "payments", status: "included",
  what: "Customers pay for an order or booking on a Checkout.com payment page, on your own Checkout.com account. For businesses Stripe does not serve, such as in Qatar.",
  needs: ["A Checkout.com account in your business's name.", "A sandbox secret key (sk_sbox_) with the Payments scopes, and your processing channel id if your account has one."],
  steps: [
    "In the Checkout.com dashboard, open Developers, Keys, and create a secret key with the Payments scopes. Note your processing channel id (pc_…) and, for a newer account, the prefix of your API address (the part before .api.checkout.com).",
    "Paste them, with your billing country (for example QA), and press Save. The key is stored encrypted and not shown again; save the fields empty to disconnect.",
    "If Stripe is connected too, choose Checkout.com as your payment provider when you add or open the plugin.",
    ...CHECKOUT_COMMON,
    "Test it with Checkout.com's test card 4242 4242 4242 4242, any future date and CVC 100.",
  ],
  link: { label: "How checkout works", href: "/how-to/requests/stripe-checkout" },
};

const XENDIT: Addon = {
  id: "xendit", name: "Xendit", group: "payments", status: "included",
  what: "Customers pay for an order or booking on a Xendit payment page, on your own Xendit account. For businesses in Indonesia, the Philippines, Vietnam, Thailand, Singapore and Malaysia.",
  needs: ["A Xendit account in your business's name.", "A test secret key (xnd_development_) with Write permission for money-in products."],
  steps: [
    "In the Xendit dashboard, switch to test mode, open Settings, Developers, API keys, and generate a secret key with Write permission for money-in products.",
    "Paste it and press Save. If your prices are in US dollars, add your country too (ID, PH, VN, TH, SG or MY); for the other currencies it follows from the currency. The key is stored encrypted and not shown again; save the fields empty to disconnect.",
    "If another provider is connected too, choose Xendit as your payment provider when you add or open the plugin.",
    CHECKOUT_COMMON[0],
    "Your plugin confirms the payment with Xendit: on the page the customer returns to, and when the customer asks for the status with their reference. You get an email when an order is paid. You still confirm the request itself.",
    "Paid orders are listed under Payments on your plugin page, where you can refund one. Xendit decides which payment methods can be refunded, and whether in part; a refund it cannot make there is made in your Xendit dashboard.",
    "Keep your published prices in a currency Xendit takes: IDR, PHP, VND, THB, SGD, MYR or USD. A stay held in a connected booking system is paid with Xendit only where that system's integration accepts it.",
    CHECKOUT_COMMON[3],
    CHECKOUT_COMMON[4],
  ],
  link: { label: "How checkout works", href: "/how-to/requests/stripe-checkout" },
};

const SKIPCASH: Addon = {
  id: "skipcash", name: "SkipCash", group: "payments", status: "included",
  what: "Customers pay for an order or booking on a SkipCash payment page, on your own SkipCash account. For businesses in Qatar, with prices in Qatari riyals. Sandbox only for now.",
  needs: ["A SkipCash merchant account in your business's name.", "Its sandbox Client ID, Key ID, Key Secret and Webhook Key."],
  steps: [
    "In the SkipCash merchant portal, enable Sandbox under Online Payments and copy the Client ID, Key ID, Key Secret and Webhook Key.",
    "Paste all four and press Save. They are stored encrypted and not shown again; save the fields empty to disconnect.",
    "If another provider is connected too, choose SkipCash as your payment provider when you add or open the plugin.",
    "After a customer sends an order or booking with a price, the Pay now link asks for their name, email and phone, which SkipCash requires, and then opens SkipCash's payment page. You are the merchant: the money goes to your account, never through BizPlug.",
    CHECKOUT_COMMON[1],
    "Paid orders are listed under Payments on your plugin page. Refund them in the SkipCash merchant portal.",
    "Sandbox only: no real money. Keep your published prices in Qatari riyals (QAR). A stay held in a connected booking system is paid with SkipCash only where that system's integration accepts it.",
    CHECKOUT_COMMON[4],
  ],
  link: { label: "How checkout works", href: "/how-to/requests/stripe-checkout" },
};

// Customer sign-in with the business's own Clerk application (customer-sign-in.ts, plugin version 0.16.0).
const CLERK_SIGN_IN: Addon = {
  id: "clerk-sign-in", name: "Clerk sign-in", group: "access", status: "included",
  what: "Only your own customers or members can use your plugin: ChatGPT or Claude asks them to sign in with your Clerk application first.",
  value: "Keep a plugin for your members or existing customers only, with the sign-in you already run on Clerk.",
  needs: ["A Clerk application of your own (clerk.com), with the customers or members who may use the plugin as its users.", "Your plugin live on test, on version 0.16.0 or later."],
  steps: [
    "In the Clerk Dashboard, open your application and the instance your customers sign in to: Production for real customers, Development to try it first.",
    "Open Agents, then MCP servers, and press Add MCP server. Enter your plugin's test address and press Add server; do the same for its production address. Both addresses are shown on this panel. Tick Allow public clients to connect, so ChatGPT and Claude can register themselves.",
    "Open API keys and copy the publishable key (pk_…). That is enough: sign-ins are checked with your instance's public keys and nothing secret is stored. Copy the secret key (sk_…) of the same instance too only if you switched Clerk to opaque access tokens.",
    "Paste the key (or both keys) here and press Save. BizPlug checks them with Clerk before saving. A secret key is stored encrypted and not shown again; save both fields empty to switch sign-in off.",
    "Press Check sign-in. It checks your Clerk instance, your keys and your plugin's version, and says what is still missing. It sends nothing to anyone.",
    "Add your plugin again in ChatGPT or Claude (remove the old connector first): it now opens your Clerk sign-in page. Sign in with a user of your application, and the plugin answers as before.",
    "From the moment you save, your plugin answers only signed-in customers, on test and in production. Customers who added it before must add it again and sign in.",
    "BizPlug checks each customer's sign-in with your Clerk application on every request. It keeps none of their account details, and requests reach you as before. Who may sign in is up to you, in Clerk.",
  ],
  link: { label: "Set up customer sign-in", href: "/how-to/plug-in/customer-sign-in" },
};

/** The add-ons with their own how-to page, for src/lib/how-to.ts: the pages are written from the same steps. */
// Password sign-in (password-sign-in.ts, plugin version 0.24.0): BizPlug signs customers in from the business's own list.
const PASSWORD_SIGN_IN: Addon = {
  id: "password-sign-in", name: "Password sign-in", group: "access", status: "included",
  what: "Parts of your plugin that only the people on your list can use, after they sign in with an email and password you give them.",
  value: "Keep member prices, a member directory or request status for the people you choose, without running a sign-in system of your own.",
  needs: ["The email address of each person who may use the restricted parts, and a password for each.", "Your plugin on version 0.24.0 or later."],
  steps: [
    "Under Restricted parts, tick what only signed-in people may use, and press Save. Everything you leave unticked stays open to anyone.",
    "Add the people: an email address and a password each, one by one (Generate makes a strong password), or as a CSV file with the columns email and password.",
    "Give each person their email and password yourself. BizPlug stores only a one-way hash of each password and never shows it again.",
    "Try it: in ChatGPT or Claude, use a restricted part. A BizPlug sign-in page with your business's name opens; sign in with an email and password from your list.",
    "To end someone's access, remove them or give them a new password. Their sign-in stops working at once.",
  ],
  link: { label: "How password sign-in works", href: "/how-to/plug-in/password-sign-in" },
};

// The business's own booking site (plugin 0.105.0, booking-site.ts): booked by the night only.
const BOOKING_SITE: Addon = {
  id: "booking-site", name: "Your booking site", group: "website", status: "included",
  what: "A guest who chose a home and dates in your plugin opens the site where you already take bookings, with the dates filled in, and books and pays there.",
  needs: ["The address of the page on your own booking site where a guest books: your booking engine's page, or each home's own page."],
  steps: [
    "Enter the address of your booking page and press Save. It must start with https://.",
    "To open your site on the guest's dates, put placeholders where your site expects them: {check_in} and {check_out} (as 2027-01-10), {adults}, {children}, {guests} and {unit} (the home's id in your inventory.csv). For example https://book.example.com/rooms?startdate={check_in}&enddate={check_out}&adults={adults}. Your booking software's help says which names its links take.",
    "Where each home has its own page, add one line per home under Addresses per home: the home's id, then its address. A home without a line uses the address above.",
    "Your card then shows Book online for each home, and the assistant gives the same link. Nothing is booked, held or paid in your plugin, it asks the guest for no name or email, and no request is sent to you: the booking arrives in your booking system as any direct booking does. The rates in your plugin are a guide; the price on your site is the price.",
    "It applies to your test and live plugin at once, from plugin version 0.105.0. If your plugin runs an older version, press Upgrade on its Overview tab. It is not used while a booking system is connected under Property management systems.",
    "To switch it off, clear both fields and save.",
  ],
  link: { label: "How your booking site works", href: "/how-to/plug-in/booking-site" },
};

// Direct offers by the Vacation Rental Protocol (plugin 0.46.0, vrp.ts): booked by the night only.
const DIRECT_OFFERS: Addon = {
  id: "vrp", name: "Vacation Rental Protocol", group: "website", status: "included",
  what: "Your plugin asks your own website for the exact price of the dates a guest gives, with your terms and your booking link, and the guest books and pays on your site.",
  needs: ["A website on your own domain that publishes signed offers by the Vacation Rental Protocol (vacationrentalprotocol.com), set up by your booking software or your developer."],
  steps: [
    "Enter your website's domain, for example villa-example.se, and press Check and save. BizPlug asks your site for a real offer for sample dates (two nights, two guests, about six weeks ahead) and saves the domain only if the offer checks out: signed with the keys your site publishes, for those exact dates, with a booking link on your own domain. A signed \"not available\" counts too.",
    "Press Check my site at any time to run the same check again. Only the dates and the number of guests are sent to your site.",
    "It applies to your test and live plugin at once, from plugin version 0.46.0. From 0.47.0 your card also gets a Price for your dates button. If your plugin runs an older version, press Upgrade on its Overview tab.",
    "To switch it off, clear the field and save.",
  ],
  link: { label: "How direct offers work", href: "/how-to/plug-in/direct-offers" },
};

// Partner integrations (plugin 0.77.0, stay-provider.ts): plugins booked by the night. One tile for every listing in
// the two public repositories (integration-listings.ts); the panel lists them, so a new partner needs no change here.
const PARTNER_STAYS: Addon = {
  id: "partner-stays", name: "Partner integrations", group: "pms", status: "included",
  what: "Your rooms or homes, open nights and nightly prices straight from your booking system, through an integration a partner built for it. Before a guest books, your booking system signs the exact price.",
  needs: ["A partner integration listed for your booking system (property management system). Some are free and open source; a paid one is billed to you by its partner, not by BizPlug."],
  steps: [
    "Pick the integration for your booking system and press Connect. Depending on the partner, you sign in on its own page or fill in the fields it asks for here; either way, what you enter goes to the partner, and BizPlug keeps only the connection token the partner answers.",
    "Press Check the connection: it shows what your booking system calls the account and the rooms or homes it gives.",
    "Choose how guests book: on the booking link the integration gives, on your own checkout with the signed total (needs a payment account under Integrations, and the BizPlug team's approval for live payments), or as a request you confirm in your booking system.",
    "It applies to your test and live plugin at once, from plugin version 0.77.0. If your plugin runs an older version, press Upgrade on its Overview tab.",
    "To stop, press Disconnect: your plugin uses your published rooms or homes again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};

// Partner integrations for orders (plugin 0.99.0, order-provider.ts): plugins that take orders (the order engine).
// The same panel as PARTNER_STAYS, listing order/1 integrations (integration-listings.ts, span "orders").
const PARTNER_ORDERS: Addon = {
  id: "partner-orders", name: "Partner integrations", group: "pos", status: "included",
  what: "Your menu or products, prices, options and sizes straight from your own ordering system (a POS, or your online shop), through an integration a partner built for it. Before an order is sent, your system signs the exact total, and the order arrives in your system for you to confirm.",
  needs: ["A partner integration listed for your system (for example a restaurant POS such as Tilby, or Shopify or WooCommerce). Some are free and open source; a paid one is billed to you by its partner, not by BizPlug."],
  steps: [
    "Pick the integration for your system and press Connect. Depending on the partner, you sign in on its own page or fill in the fields it asks for here; either way, what you enter goes to the partner, and BizPlug keeps only the connection token the partner answers.",
    "Press Check the connection: it shows what your system calls the account, the location and the items it gives.",
    "Orders are sent to your system as orders you confirm. You take payment yourself; nothing is charged in the chat.",
    "Where an integration gives a link to your own checkout page instead, your customer finishes and pays there (from plugin version 0.124.0). The integration's tile says which of the two it does.",
    "It applies to your test and live plugin at once, from plugin version 0.99.0. If your plugin runs an older version, press Upgrade on its Overview tab.",
    "To stop, press Disconnect: your plugin uses your published menu or products again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};

// Partner integrations for the other contracts (partner-contracts.ts, docs/partner-integrations.md): the same panel as
// PARTNER_STAYS, listing the integrations of the one contract the plugin's industry connects. appt/1 is used by the
// plugin from 0.100.0 (appt-provider.ts); quote/1, activity/1, rental/1 and track/1 from 0.101.0 (quote-,
// activity-, rental- and track-provider.ts).
const CONNECT_STEP = "Pick the integration for your system and press Connect. Depending on the partner, you sign in on its own page or fill in the fields it asks for here; either way, what you enter goes to the partner, and BizPlug keeps only the connection token the partner answers.";
const VERSION_STEP = (v: string) => `It applies to your test and live plugin at once, from plugin version ${v}. If your plugin runs an older version, press Upgrade on its Overview tab.`;
const PARTNER_APPOINTMENTS: Addon = {
  id: "partner-appointments", name: "Partner integrations", group: "scheduling", status: "included",
  what: "Your services and real open times straight from your own scheduling system (for example Cal.com), through an integration a partner built for it. Before an appointment is made, your system signs the exact time, and the appointment is made in your system.",
  needs: ["A partner integration listed for your scheduling system. Some are free and open source; a paid one is billed to you by its partner, not by BizPlug."],
  steps: [
    CONNECT_STEP,
    "Press Check the connection: it shows what your system calls the account and the services it gives.",
    "Choose how customers book, among the ways the integration offers: booked at once in your scheduling system, as a request you confirm there, or on the booking link the integration gives.",
    "It applies to your test and live plugin at once, from plugin version 0.100.0. If your plugin runs an older version, press Upgrade on its Overview tab.",
    "To stop, press Disconnect: your plugin uses your published services and opening hours again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};
const PARTNER_QUOTES: Addon = {
  id: "partner-quotes", name: "Partner integrations", group: "jobs", status: "included",
  what: "Your services and how each is priced straight from your own job or quoting system (for example Jobber), through an integration a partner built for it. Your system signs an estimate of the job the customer describes, and the request arrives there for you to price and confirm. An estimate is never a final price.",
  needs: ["A partner integration listed for your job or quoting system. Some are free and open source; a paid one is billed to you by its partner, not by BizPlug."],
  steps: [
    CONNECT_STEP,
    "Press Check the connection: it shows what your system calls the account and the services it gives.",
    "Requests are sent to your system for you to review, price and confirm. Nothing is charged in the chat.",
    VERSION_STEP("0.101.0"),
    "To stop, press Disconnect: your plugin uses your published price list again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};
const PARTNER_ACTIVITIES: Addon = {
  id: "partner-activities", name: "Partner integrations", group: "activities", status: "included",
  what: "Your products, open dates, start times and places left straight from your own tour, ticket or activity booking system (for example Bókun), through an integration a partner built for it. Before a booking, your system signs the exact price of the tickets, and the booking is made in your system.",
  needs: ["A partner integration listed for your booking system. Some are free and open source; a paid one is billed to you by its partner, not by BizPlug."],
  steps: [
    CONNECT_STEP,
    "Press Check the connection: it shows what your system calls the account and the products it gives.",
    "Choose how customers book, among the ways the integration offers: booked at once in your booking system, as a request you confirm there, or on the booking link the integration gives.",
    VERSION_STEP("0.101.0"),
    "To stop, press Disconnect: your plugin uses your published dates and prices again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};
const PARTNER_RENTALS: Addon = {
  id: "partner-rentals", name: "Partner integrations", group: "rentals", status: "included",
  what: "What you rent out and what is free straight from your own rental or booking system (for example Booqable), through an integration a partner built for it. Before a booking, your system signs the exact price for the days asked, and the booking is made in your system.",
  needs: ["A partner integration listed for your rental or booking system. Some are free and open source; a paid one is billed to you by its partner, not by BizPlug."],
  steps: [
    CONNECT_STEP,
    "Press Check the connection: it shows what your system calls the account and what it rents out.",
    "Choose how customers book, among the ways the integration offers: booked at once in your system, as a request you confirm there, or on the booking link the integration gives.",
    VERSION_STEP("0.101.0"),
    "To stop, press Disconnect: your plugin uses your published rates again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};
const PARTNER_RECORDS: Addon = {
  id: "partner-records", name: "Partner integrations", group: "records", status: "included",
  what: "Look-ups of a member's or customer's record in your own membership or records system (for example Wild Apricot), through an integration a partner built for it: by its reference and the email on it, showing its status only. Requests arrive in your system for you to review, and where the integration offers it, your member search lists the members you publish there.",
  needs: ["A partner integration listed for your membership or records system. Some are free and open source; a paid one is billed to you by its partner, not by BizPlug."],
  steps: [
    CONNECT_STEP,
    "Press Check the connection: it shows what your system calls the account and what can be looked up and asked for.",
    "Requests are sent to your system for you to review. Nothing is approved or charged in the chat.",
    VERSION_STEP("0.101.0"),
    "To stop, press Disconnect: your plugin uses your published information again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};

// 0.102.0 (table-provider.ts): a second tile for an industry that takes table reservations (restaurants), beside its
// ordering system's: the restaurant's own reservation system by the table/1 contract, connected on its own.
const PARTNER_TABLES: Addon = {
  id: "partner-tables", name: "Partner integrations", group: "tables", status: "included",
  what: "Your real open times for a table straight from your own reservation system (for example resOS), through an integration a partner built for it. When a guest asks for a table, the day, time and party size are checked against them; your system signs the time, and the reservation is sent there.",
  needs: ["A partner integration listed for your reservation system. Some are free and open source; a paid one is billed to you by its partner, not by BizPlug. It is separate from the integration for your ordering system: you can connect either, or both."],
  steps: [
    CONNECT_STEP,
    "Press Check the connection: it shows what your system calls the account, your location and the areas or tables it gives.",
    "Choose how reservations arrive, among the ways the integration offers: as a request you confirm in your reservation system, or booked at once there. Nothing is charged in the chat.",
    VERSION_STEP("0.102.0"),
    "To stop, press Disconnect: reservation requests are sent to you by email again.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};

// A payment system behind a partner's adapter (checkout/payment-provider.ts, the payment/1 DRAFT contract): the same
// panel as the other Partner integrations tiles, under Payments. Test mode only.
const PARTNER_PAYMENTS: Addon = {
  id: "partner-payments", name: "Partner integrations", group: "payments", status: "included",
  what: "Customers pay for an order or booking on your own payment system's page, through an integration a partner built for it. For a payment system BizPlug has no tile for. Test mode only for now: no real money is taken.",
  needs: ["A partner integration listed for your payment system. Some are free and open source; a paid one is billed to you by its partner, not by BizPlug.", "An account with that payment system in your business's name, in its test mode."],
  steps: [
    "Pick the integration for your payment system and press Connect. Depending on the partner, you sign in on its own page or fill in the fields it asks for here; either way, what you enter goes to the partner, and BizPlug keeps only the connection token the partner answers.",
    "Press Check the connection: it shows what your payment system calls the account, and where its payment pages are.",
    "It is used when no other payment account (Stripe, Checkout.com, SkipCash, Xendit) is connected on this plugin.",
    "After a request with a firm price, your customer gets a Pay now link. They pay on your payment system's own page; nothing is charged in the chat, and none of the customer's details are sent to the integration by BizPlug.",
    "Your plugin confirms the payment by asking the integration for a signed receipt: on the page the customer returns to, and when the customer asks for the status with their reference. The integration's own word is what says an order is paid, so check your payment account before you hand anything over.",
    "Paid orders are listed under Payments on your plugin page, where you can refund one if the integration offers refunds.",
    "To stop, press Disconnect. Confirm or refund open orders first: after disconnecting they can only be settled in your payment account.",
  ],
  link: { label: "How partner integrations work", href: "/how-to/plug-in/partner-integrations" },
};

const PARTNER_TILE: Record<string, Addon> = { "stay/1": PARTNER_STAYS, "order/1": PARTNER_ORDERS, "appt/1": PARTNER_APPOINTMENTS, "quote/1": PARTNER_QUOTES, "activity/1": PARTNER_ACTIVITIES, "rental/1": PARTNER_RENTALS, "track/1": PARTNER_RECORDS, "table/1": PARTNER_TABLES, "payment/1": PARTNER_PAYMENTS };

/**
 * The Partner integrations tiles of a plugin, by its engine and span: the one contract its engine sells by, and from
 * 0.102.0 a second for table reservations where the industry takes them (partner-contracts.ts `contractsFor`).
 */
function partnerAddon(engine: Engine, span?: Span, reservations?: boolean, show?: boolean): Addon[] {
  return contractsFor(engine, span, { reservations, show }).map((c) => PARTNER_TILE[c]).filter(Boolean);
}

// Ticket Tailor (plugin 0.54.0, ticket-tailor.ts): events plugins only, under Event-specific tools (shown only there).
// Humanitix (plugin 0.56.0, humanitix.ts): events plugins only, under Event-specific tools.
// 0.58.0 (registration-self-service.ts): attendees open and correct their own registration from the card.
const MY_REGISTRATION: Addon = {
  id: "my-registration", name: "My registration", group: "ticketing", status: "included",
  what: "Attendees open their own registration from your card with a code sent to their email, and correct their name, email or phone. You are told of every change.",
  needs: ["Ticket Tailor or Humanitix connected here."],
  steps: [
    "Connect Ticket Tailor or Humanitix first (the tiles next to this one).",
    "Switch My registration on. From plugin version 0.58.0 your card offers it; if your plugin runs an older version, press Upgrade on its Overview tab.",
    "An attendee types the email they registered with and gets a 6-digit code there. Nothing is shown before the right code, and the card answers the same way whether or not the email has a registration.",
    "They then see only their own tickets and can change the name, email or phone. Humanitix transfers the ticket and emails it; Ticket Tailor changes the order's buyer details when they bought it, and anything else comes to you as a request.",
    "Every change and request reaches you through your requests inbox and the other channels you set up here.",
  ],
  link: { label: "How My registration works", href: "/how-to/plug-in/my-registration" },
};

// 0.59.0 (linkedin-apify.ts): attendees' LinkedIn profiles, looked up on the business's own Apify account.
const LINKEDIN_APIFY: Addon = {
  id: "linkedin-apify", name: "LinkedIn profiles (Apify)", group: "ticketing", status: "included",
  what: "Attendees can add their LinkedIn address in My registration. When they agree, their public profile (headline, location, about, experience, education, skills) is looked up on your own Apify account and sent to your CRM and inbox, tagged with the event and the date and time.",
  needs: ["My registration switched on.", "An Apify account and its API token (Settings > API & Integrations). Apify charges you about $4 per 1,000 profiles."],
  steps: [
    "In Apify, open Settings > API & Integrations and copy your API token (it starts with apify_api_).",
    "Paste it here and press Check and save. BizPlug checks it with Apify and saves it, encrypted. It is never shown again.",
    "From plugin version 0.59.0, My registration offers a LinkedIn address field and a box the attendee ticks to agree. Nothing is looked up without the tick.",
    "Each profile goes to your channels under Integrations: with Twenty CRM connected, onto the person and in a note; otherwise to your requests inbox. BizPlug keeps none of it.",
    "To disconnect, clear the field and save, then revoke the token in Apify.",
  ],
  link: { label: "How My registration works", href: "/how-to/plug-in/my-registration" },
};

const HUMANITIX: Addon = {
  id: "humanitix", name: "Humanitix", group: "ticketing", status: "included",
  what: "Your plugin shows your upcoming Humanitix events and tickets with your page to buy them, and your Registrations page lists your tickets, where you can check people in and correct an attendee.",
  needs: ["A Humanitix account, and an API key made in its console under Account > Advanced > API keys (account owners only), with Events, Orders and Tickets read, and Check in tickets and Transfer tickets allowed."],
  steps: [
    "In the Humanitix console, open Account > Advanced > API keys and create a named key. Give it read access to events, orders and tickets, and allow Check in tickets and Transfer tickets. Copy the key (it starts with hx_live_).",
    "Paste it here and press Check and save. BizPlug asks Humanitix for your events with it and saves it, encrypted, only if Humanitix accepts it. It is never shown again.",
    "Your plugin then shows your published, public, upcoming events and ticket types with your Humanitix page to buy them, from plugin version 0.56.0; if your plugin runs an older version, press Upgrade on its Overview tab.",
    "Open Registrations to see your tickets per event, check people in or out, and correct an attendee (Humanitix transfers the ticket and emails it). Creating events, changing tickets and refunds stay in Humanitix.",
    "To disconnect, clear the field and save, then revoke the key in Humanitix.",
  ],
  link: { label: "How Humanitix works with your plugin", href: "/how-to/plug-in/humanitix" },
};

const WA_SURVEYS: Addon = {
  id: "wa-surveys", name: "WA Surveys", group: "chat", status: "included",
  what: "Your card offers one of your WA Surveys: a customer gives their own WhatsApp number and agrees, and your WA Surveys account sends them the survey on WhatsApp.",
  needs: ["A WA Surveys account with a survey sent on WhatsApp (its WhatsApp template approved), and an API key made in it with the surveys:read and surveys:send scopes."],
  steps: [
    "In WA Surveys, create an API key with the surveys:read and surveys:send scopes. WA Surveys shows it once: copy it.",
    "Paste it here and press Check and save. BizPlug asks WA Surveys for your surveys with it and saves it, encrypted, only if WA Surveys accepts it. It is never shown again.",
    "Pick the survey your card offers and, if you like, the button's title (Take our survey by default).",
    "Your card then offers it, from plugin version 0.74.0; if your plugin runs an older version, press Upgrade on its Overview tab. A customer types their own WhatsApp number with its country code, ticks that they agree to receive it, checks what will happen and presses Send. Only then does your WA Surveys account send the survey, at its usual cost. Replies and results are in WA Surveys; BizPlug keeps none of them.",
    "A number gets the survey at most twice a day from your plugin, and your plugin sends at most 30 an hour. To disconnect, clear the field and save, then revoke the key in WA Surveys.",
  ],
  link: { label: "How WA Surveys works with your plugin", href: "/how-to/plug-in/wa-surveys" },
};

// Meetings and My calendar on an event guide (0.84.0, event-meetings.ts): the event's own msg2ai account, used as it is.
const EVENT_MEETINGS: Addon = {
  id: "event-meetings", name: "Meetings and My calendar (msg2ai)", group: "chat", status: "included",
  what: "Visitors ask an exhibitor for a meeting from your card, attendees ask each other, and each attendee opens their own calendar of saved sessions and accepted meetings. The requests and calendars live in your msg2ai account, and your msg2ai assistant sends the WhatsApp messages.",
  needs: ["A msg2ai account with your event's WhatsApp assistant, and an API key made in it with the scopes assistants:read, meetings:write and audiences:read. For My calendar and for meetings between attendees, Enhanced Agenda switched on for that assistant in msg2ai. For meeting requests to exhibitors, exhibitors listed with a phone number that starts with + and the country code."],
  value: "A visitor who found the right exhibitor in ChatGPT or Claude asks for a meeting in the same card, at one of your free meeting times, and an attendee sees what is next on their own calendar.",
  steps: [
    "In msg2ai, create an API key with the scopes assistants:read, meetings:write and audiences:read. Tick meetings:write yourself, in the Meetings group (it can show as Manage meeting requests): msg2ai leaves it off, and meetings:read is not enough. msg2ai shows the key once: copy it.",
    "Paste it here and press Check and save. BizPlug asks msg2ai whether the key holds the three scopes and which of your assistants have a WhatsApp number, and saves the key, encrypted, only then. It is never shown again.",
    "Pick your event's assistant. Meeting requests are saved with it, and My calendar opens its agenda. If you attach a WhatsApp number to an assistant in msg2ai later, press List my assistants again: it asks msg2ai with the saved key.",
    "Request a meeting, with an exhibitor: a visitor picks an exhibitor whose listed phone number starts with + and its country code, gives their own name and WhatsApp number, ticks that they agree, checks what will be sent and presses Send. Only then is the request saved in your msg2ai account. msg2ai then has your assistant message the exhibitor and confirm to the visitor on WhatsApp, with the meeting templates of that assistant, at your account's usual cost. The exhibitor answers on WhatsApp.",
    "Meeting times: when you set up meeting times and tables in msg2ai, the card offers the free ones, and msg2ai holds the chosen one for the request. With none set up, the visitor writes when they are free.",
    "My calendar: an attendee pastes their own agenda link from your event's WhatsApp chat. The card then shows the sessions they saved and the meetings both sides accepted, lets them save or remove a session, shows a reminder when one starts within the hour, and gives a calendar file that alerts 15 minutes before in their own calendar app. Everything is read from and saved in msg2ai; BizPlug stores none of it. It works while Enhanced Agenda is on for the assistant and the event has not ended.",
    "Attendees: inside My calendar, an attendee sees the other attendees who switched on meeting requests in msg2ai, by name, with their role, company and bio, and can ask one for a meeting the same way. Their phone numbers are never shown: BizPlug's server reads the number from msg2ai only to hand the request back to msg2ai. Only someone who opened My calendar with their own agenda link sees attendees, and the assistant never does.",
    "From one WhatsApp number, a person can send 5 requests a day and one a day to the same exhibitor or attendee; your plugin sends at most 40 an hour. To disconnect, clear the field and save, then revoke the key in msg2ai. A msg2ai key expires: replace it here before it does.",
    "It works from plugin version 0.84.0. If your plugin runs an older version, press Upgrade on its Overview tab.",
  ],
  link: { label: "How meetings and My calendar work with your plugin", href: "/how-to/plug-in/event-meetings" },
};

const TICKET_TAILOR: Addon = {
  id: "ticket-tailor", name: "Ticket Tailor", group: "ticketing", status: "included",
  what: "Your plugin shows your upcoming Ticket Tailor events and tickets with your page to buy them, and your Registrations page lists who registered, where you can correct details, check people in and void tickets.",
  needs: ["A Ticket Tailor box office, and an API key made in it under Settings > API. To use Registrations, give the key access to orders, issued tickets and check-ins, and to customer data to search by name or email."],
  steps: [
    "In Ticket Tailor, open Settings > API and create an API key. Ticket Tailor shows it once: copy it.",
    "Paste it here and press Check and save. BizPlug asks Ticket Tailor for your events with it and saves it, encrypted, only if Ticket Tailor accepts it. It is never shown again, here or anywhere.",
    "Your plugin then answers questions about your upcoming published events: dates, ticket types, prices, whether they are on sale and what is left when you show that to buyers, with your Ticket Tailor page to buy them. Tickets are bought and paid for on Ticket Tailor. This works on test and production at once, from plugin version 0.54.0; if your plugin runs an older version, press Upgrade on its Overview tab.",
    "Open Registrations (the link below the key) to see who registered for each event, search them, correct a buyer's details, check people in or out, and void a ticket. Each page asks Ticket Tailor live; BizPlug keeps none of it.",
    "To disconnect, clear the field and save, then delete the key in Ticket Tailor.",
  ],
  link: { label: "How Ticket Tailor works with your plugin", href: "/how-to/plug-in/ticket-tailor" },
};

export const GUIDED_ADDONS = { eventMeetings: EVENT_MEETINGS, passwordSignIn: PASSWORD_SIGN_IN, clerkSignIn: CLERK_SIGN_IN, stripeCheckout: STRIPE_CHECKOUT, checkoutCom: CHECKOUT_COM, skipcash: SKIPCASH, xendit: XENDIT, slack: SLACK, whatsapp: WHATSAPP, whatsappReady: WHATSAPP_READY, msg2aiAssistant: MSG2AI_ASSISTANT, googleCalendar: CALENDARS[0], teams: TEAMS, hubspot: HUBSPOT, twenty: TWENTY, notion: NOTION, trello: TRELLO, airtable: AIRTABLE, convex: CONVEX, supabase: SUPABASE, obsidian: OBSIDIAN, twilio: TWILIO, vonage: VONAGE, whatsappDirect: WHATSAPP_DIRECT, calendarLimit };

// 0.122.0 (activities.ts): BizPlug's own activities in the card, from the open-source activities kit. The business
// sets each one up itself in its tile on the Integrations tab (card-activities.ts, activity-panel.tsx), with no publish; a team push may still keep a
// profile's `activities`. Build mine is left out: it builds previews of BizPlug plugins, so it belongs to BizPlug's own.
const ACTIVITIES_KIT = { label: "How activities work (ACTIVITIES.md)", href: "https://github.com/msg2ai/bizplug-plugins/blob/main/ACTIVITIES.md" };
const activitySteps = (content: string, extra: string) => [
  `In its tile on the Integrations tab, tick it, fill in ${content} and press Save.`,
  "Within a minute it is an option in your card's menu in ChatGPT and Claude, on test and production, with no publish. Change or switch it off there at any time.",
  extra,
  "It shows from plugin version 0.122.0. If your plugin runs an older version, press Upgrade on its Overview tab.",
];
const ACTIVITY_ADDONS: Addon[] = [
  {
    id: "activity-quick-poll", name: "Quick poll", group: "card", status: "included",
    what: "One question with a few answers in your card's menu. A customer answers and sees what everyone else said, as bars.",
    needs: ["Your question and two to six answers."],
    value: "Customers tell you what they think in one tap, and see they are not alone.",
    steps: activitySteps("your question and its answers", "One answer counts per chat. A customer's answer reaches you only if they choose to send it and press Send."),
    link: ACTIVITIES_KIT,
  },
  {
    id: "activity-readiness-check", name: "Readiness check", group: "card", status: "included",
    what: "A few statements a customer rates, a score out of 100 with a band, and the three points to start with. They can share the score or send it to you.",
    needs: ["Three to twelve statements about your field, and how much each one counts."],
    value: "A customer sees where they stand in a few minutes, and you hear from the ones who want help.",
    steps: activitySteps("your statements and their weights", "The score is worked out from your weights; nothing is made up. A score reaches you only if the customer sends it and presses Send. A shared page is not listed anywhere and is gone after 7 days."),
    link: ACTIVITIES_KIT,
  },
  {
    id: "activity-watch-and-listen", name: "Watch and listen", group: "card", status: "included",
    what: "Your own clips and live streams in your card: YouTube, Vimeo or Mux, or video, audio and streams at your own https address, with chapters.",
    needs: ["Up to eight clips: YouTube, Vimeo or Mux links, or video, audio or live streams (.m3u8) at https addresses."],
    value: "Customers watch your how-tos, tours and live events without leaving the chat.",
    steps: activitySteps("your clips, a line about each and their chapters", "A clip plays only when the customer taps it, in YouTube's, Vimeo's or Mux's own player, or in BizPlug's for your own files. Live streams, Vimeo and Mux need plugin version 0.145.0."),
    link: ACTIVITIES_KIT,
  },
  {
    id: "activity-newsletter-brief", name: "Newsletter brief", group: "card", status: "included",
    what: "Your newsletter's latest issues as photo stories in your card, with a pick for each kind of reader, a reading list built by swiping and your next deadline counted down.",
    needs: ["Your stories: the issue, a headline, a short summary, a link and a picture."],
    value: "Readers catch up in the chat and land on the stories that suit them.",
    steps: activitySteps("your stories and the dates your readers should not miss", "Readers read, apply and subscribe on your own pages. What they keep stays in their card; BizPlug keeps none of it. Needs plugin version 0.162.0."),
    link: ACTIVITIES_KIT,
  },
  {
    id: "activity-step-by-step", name: "Step by step", group: "card", status: "included",
    what: "Your steps, with a link and the minutes each takes, that a customer ticks off in your card.",
    needs: ["Up to twelve steps, each with an optional link and minutes."],
    value: "Customers get through your sign-up, first visit or setup without calling you.",
    steps: activitySteps("your steps, their links and minutes", "What a customer ticks stays in their card; BizPlug keeps none of it."),
    link: ACTIVITIES_KIT,
  },
  // 0.143.0 (market-provider.ts): the business picks the markets in this tile; a market/1 adapter reads them.
  {
    id: "activity-market-outlook", name: "Market outlook", group: "card", status: "included",
    what: "What prediction markets expect on up to four questions you choose, such as the next rate decision or inflation, read from the source when a customer opens it.",
    needs: ["The markets you want to show, found by a search in this tile, and a line on why each matters to your customers."],
    value: "Customers see what a market expects on the question behind their decision, with the source and the time, and can ask you about it.",
    steps: [
      "In its tile on the Integrations tab, tick Market outlook. Search for a market or paste its address, and add up to four.",
      "Choose how each one is shown, add your line and a button if you want one, look at the preview and press Save. Within a minute it is an option in your card's menu in ChatGPT and Claude, on test and production, with no publish.",
      "Nothing can be traded from your card, and sports, election, politics and crypto markets are left out. The card says the figures are market prices, not your advice or forecast.",
      "It shows from plugin version 0.143.0. If your plugin runs an older version, press Upgrade on its Overview tab.",
    ],
    link: ACTIVITIES_KIT,
  },
  // 0.127.0 (card-games.ts): switched on by the business itself in this tile; no content needed.
  {
    id: "activity-games", name: "Games", group: "card", status: "included",
    what: "Short games in your card's menu: Firefly Maze (a maze chase), Cargo Drop (a falling-crates puzzle), Comet Watch (a space shooter), Property Ladder (a home-merging puzzle) and Canyon Glide (a 3D flight through a canyon).",
    value: "Customers have something to play while they wait or browse, without leaving the chat.",
    steps: [
      "In the Games tile on the Integrations tab, tick the games you want and press Save.",
      "Within a minute each one is an option in your card's menu in ChatGPT and Claude, on test and production, from plugin version 0.127.0. Upgrade an older plugin first.",
      "A game starts only when a customer presses Play. Nothing is stored or sent: the score stays in the card.",
    ],
    link: ACTIVITIES_KIT,
  },
];
// Ideas for activities (community/ideas_list.md in the public plugin repository): not built, so each is custom work.
const ACTIVITY_IDEAS_LINK = { label: "The ideas list (ideas_list.md)", href: "https://github.com/msg2ai/bizplug-plugins/blob/main/community/ideas_list.md" };
const idea = (id: string, name: string, what: string, prepare: string[]): Addon => ({ id: `activity-idea-${id}`, name, group: "card", status: "custom", what, prepare, steps: CUSTOM_PROCESS, link: ACTIVITY_IDEAS_LINK });
const ACTIVITY_IDEAS: Addon[] = [
  idea("visible-to-ai", "Visible to AI check", "A visitor gives their website and gets a score for how well an AI assistant can read it (name, contact details, hours, prices, answers), with what is missing.", ["Who you offer it to, and what you want to hear from the ones who score low."]),
  idea("build-and-claim", "Build-and-claim for members", "A member gives their website, sees a preview of their own plugin card, and starts it with a one-time code.", ["Your member list, and where your members sign up."]),
  idea("finder", "Right for me finder", "A few short questions, and the one of your options that fits best, with why. One tap sends the answers to you.", ["Your options, and the questions and answers that tell them apart."]),
  idea("saved-checklist", "Saved checklist", "A list of steps a customer ticks off and finds again the next time, with how much is left.", ["Your steps, and whether you want to know where people stop."]),
  idea("own-system", "Check with your own system", "A customer asks for something only your system knows (a repair status, a trip, a quote) and watches it happen step by step.", ["The system, and an https address of yours that answers a job."]),
  idea("short-course", "Short course", "A few clips, the steps that go with them, and a short quiz with a score to share.", ["Your clips, steps and quiz questions."]),
  idea("waitlist", "Tell me when", "A waitlist for something sold out or not open yet. The request reaches you; you confirm each place yourself.", ["What people wait for, and what you tell them when it opens."]),
];

/** The add-ons offered for a plugin, by what its engine does. */
export function addonsFor(engine: Engine, span?: Span, show?: boolean, reservations?: boolean): Addon[] {
  // Slack, the WhatsApp button and the msg2ai assistant's number and join code are set up by the client alone. Ordering and booking on WhatsApp (msg2ai) already
  // runs for pickup orders and room nights; for other plugin types it needs building.
  const concierge = engine === "order" || (engine === "stay" && span === "nights") ? WHATSAPP_READY : MSG2AI_ASSISTANT;
  // Checkout where a request carries a firm price: an order, a booked service, or a stay (stripe-checkout.ts).
  // Events take no payment for now (show; client-integrations.ts keeps payments off for them too).
  const checkout = !show && (engine === "order" || engine === "appt" || engine === "stay") ? [STRIPE_CHECKOUT, CHECKOUT_COM, SKIPCASH, XENDIT] : [];
  const links = show ? LINK_ADDONS.filter((a) => a.group !== "payments") : LINK_ADDONS;
  const direct = [...(engine === "stay" && span === "nights" ? [BOOKING_SITE, DIRECT_OFFERS] : []), ...partnerAddon(engine, span, reservations, show)];
  // Events (industry-functions.ts \`show\`): their own Ticket Tailor box office.
  const ticketing = show ? [EVENT_MEETINGS, TICKET_TAILOR, HUMANITIX, MY_REGISTRATION, LINKEDIN_APIFY] : [];
  const base = [...ALWAYS, ...WORKFLOW_ADDONS, ...ACTIVITY_ADDONS, ...ACTIVITY_IDEAS, SLACK, TEAMS, HUBSPOT, TWENTY, NOTION, TRELLO, AIRTABLE, SUPABASE, CONVEX, OBSIDIAN, TWILIO, VONAGE, WHATSAPP_DIRECT, WHATSAPP, concierge, WA_SURVEYS, ...direct, ...ticketing, FORMS, ...checkout, ...links, PASSWORD_SIGN_IN, CLERK_SIGN_IN];
  return engine === "appt" || engine === "stay" ? [...base, ...CALENDARS] : base;
}

/** The id of every add-on tile, on any plugin: a partner listing may not take one (integration-listings.ts). */
export function allAddonIds(): string[] {
  const engines: Engine[] = ["order", "stay", "appt", "quote", "track"];
  return [...new Set(engines.flatMap((e) => [...addonsFor(e, "nights", true, true), ...addonsFor(e, "days", true, true), ...addonsFor(e, "single", true, true)]).map((a) => a.id))];
}

export const addonGroups = (list: Addon[]) => (Object.keys(ADDON_GROUP_LABEL) as AddonGroup[]).map((g) => ({ group: g, label: ADDON_GROUP_LABEL[g], addons: list.filter((a) => a.group === g) })).filter((g) => g.addons.length);

/** Every add-on that is part of the plan and set up by the client alone, once each, for the public site. */
export function includedAddons(): Addon[] {
  const seen = new Map<string, Addon>();
  for (const a of [...addonsFor("order"), ...addonsFor("appt")]) if (a.status === "included" && a.value && !seen.has(a.id)) seen.set(a.id, a);
  return [...seen.values()];
}
