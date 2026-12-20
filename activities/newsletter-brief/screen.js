// Newsletter brief: the stories of the latest issues, drawn from get_stories (and get_dates) alone.
// What the person does is kept in ctx.ui only, in this card and this chat: who they are (who), the tab, the open
// story (open), the issue that plays (play) and the place in it (at), the swiping (deck, n) and, for story i,
// k<i> (kept) or x<i> (skipped). The runtime handles the drag (data-act-drag), moving on by itself (data-act-auto)
// and the days left (data-act-until).
function render(ctx) {
  var h = ctx.h;
  var ui = ctx.ui;
  var P = "act-newsletter-brief-";
  var got = ctx.results.get_stories;
  if (!got) return '<p class="' + P + 'note">One moment…</p>';
  var rows = got.rows || [];
  if (!rows.length) return '<p class="' + P + 'note">No stories are published yet.</p>';
  var dates = (ctx.results.get_dates && ctx.results.get_dates.rows) || [];
  var https = function (u) { return /^https:\/\//.test(u || ""); };
  var split = function (s) { return String(s || "").split("|").map(function (x) { return x.trim(); }).filter(Boolean); };

  // The issues in the stories' order, and up to six kinds of reader, the one with the most stories first.
  var issues = [];
  var people = [];
  var count = {};
  rows.forEach(function (r) {
    if (issues.indexOf(r.issue) < 0) issues.push(r.issue);
    split(r.readers).forEach(function (p) {
      if (people.indexOf(p) < 0) people.push(p);
      count["_" + p] = (count["_" + p] || 0) + 1;
    });
  });
  people = people.sort(function (a, b) { return count["_" + b] - count["_" + a]; }).slice(0, 6);
  var who = people[Number(ui.who) - 1] || "";
  var fits = function (i) { return Boolean(who) && split(rows[i].readers).indexOf(who) >= 0; };
  var all = rows.map(function (_, i) { return i; });
  var order = all.filter(fits).concat(all.filter(function (i) { return !fits(i); }));
  var kept = all.filter(function (i) { return ui["k" + i] === "1"; });
  var sorted = kept.length + all.filter(function (i) { return ui["x" + i] === "1"; }).length;

  var pic = function (u, cls, alt) {
    // An https address, or the kit's own sample pictures and this computer while developing.
    return https(u) || /^(media\/|http:\/\/localhost[:\/])/.test(u || "") ? '<img class="' + P + cls + '" src="' + h(u) + '" alt="' + h(alt || "") + '">' : '<span class="' + P + cls + " " + P + 'blank"></span>';
  };
  var btn = function (label, attrs, main) { return '<button class="act-btn' + (main ? " primary" : "") + '" ' + attrs + ">" + h(label) + "</button>"; };
  var keepBtn = function (i) { return ui["k" + i] === "1" ? btn("On your list", 'data-act-ui="k' + i + ':" aria-pressed="true"') : btn("Keep for later", 'data-act-ui="k' + i + ":1;x" + i + ':" aria-pressed="false"'); };
  var line = function (i) { return h(rows[i].issue) + (rows[i].topic ? " · " + h(rows[i].topic) : "") + (fits(i) ? ' · <b class="' + P + 'you">for you</b>' : ""); };
  var row = function (i, why) {
    var r = rows[i];
    return '<button class="' + P + 'row" data-act-ui="open:' + (i + 1) + '">' + pic(r.picture, "thumb") + "<span><small>" + line(i) + "</small><b>" + h(r.title) + "</b>" + (why && r.why ? "<em>" + h(r.why) + "</em>" : "") + "</span></button>";
  };
  var wrap = function (body, cls) { return '<div class="' + P + "in " + P + "who" + (people.indexOf(who) + 1) + (cls ? " " + P + cls : "") + '" data-act-front="open:;play:;at:;deck:;n:;tab:;f:">' + body + "</div>"; };
  var back = function (label, attrs) { return '<button class="act-link" ' + attrs + ">" + ctx.icon("back") + " " + h(label) + "</button>"; };

  // ---- One story ----
  var open = Number(ui.open) - 1;
  if (rows[open]) {
    var s = rows[open];
    return wrap(
      back("Back", 'data-act-ui="open:"') + pic(s.picture, "wide") +
      '<p class="' + P + 'line">' + line(open) + "</p><h3>" + h(s.title) + '</h3><p class="' + P + 'text">' + h(s.summary) + "</p>" +
      (s.why ? '<div class="' + P + 'why"><b>Why it matters</b>' + h(s.why) + "</div>" : "") +
      '<div class="act-buttons">' + (https(s.link) ? btn("Read the full story", 'data-href="' + h(s.link) + '"', true) : "") + keepBtn(open) + btn("Ask about it", 'data-ask="' + h("Tell me more about this story from " + ctx.business.name + ": " + s.title) + '"') + "</div>"
    );
  }

  // ---- An issue as photo stories. It starts on a tap; each moves on by itself, or on a tap. ----
  var play = Number(ui.play) - 1;
  if (issues[play]) {
    var list = order.filter(function (i) { return rows[i].issue === issues[play]; });
    var at = Math.max(0, Math.min(Number(ui.at) || 0, list.length - 1));
    var c = rows[list[at]];
    var next = at + 1 < list.length ? "at:" + (at + 1) : play + 1 < issues.length ? "play:" + (play + 2) + ";at:" : "play:;at:";
    var prev = at > 0 ? "at:" + (at - 1) : play > 0 ? "play:" + play + ";at:" : "at:";
    return wrap(
      '<div class="' + P + 'stage" data-act-hold>' + pic(c.picture, "photo") +
      '<div class="' + P + 'bars">' + list.map(function (_, i) { return "<i" + (i < at ? ' class="' + P + 'full"' : "") + "><b" + (i === at ? " data-act-auto-bar" : "") + "></b></i>"; }).join("") + "</div>" +
      '<span class="' + P + 'from">' + h(c.issue) + '</span><button class="' + P + 'x" data-act-ui="play:;at:" aria-label="Close">✕</button>' +
      '<button class="' + P + "zone " + P + 'prev" data-act-ui="' + prev + '" aria-label="Previous story"></button>' +
      '<button class="' + P + "zone " + P + 'next" data-act-ui="' + next + '" data-act-auto="7000" aria-label="Next story"></button>' +
      "</div><h3>" + h(c.title) + '</h3><p class="' + P + 'text">' + h(c.summary) + "</p>" +
      '<div class="act-buttons">' + (https(c.link) ? btn("Read", 'data-href="' + h(c.link) + '"', true) : "") + keepBtn(list[at]) + "</div>",
      "play"
    );
  }

  // ---- Swiping: up to eight stories that are neither kept nor skipped ----
  var left = order.filter(function (i) { return ui["k" + i] !== "1" && ui["x" + i] !== "1"; });
  if (ui.deck === "1") {
    var n = Number(ui.n) || 0;
    var total = Math.min(8, n + left.length);
    if (n < 8 && left.length) {
      var d = left[0];
      var step = "n:" + (n + 1);
      return wrap(
        '<div class="' + P + 'count"><b>Keep or skip?</b><span>' + (n + 1) + " of " + total + '</span></div><div class="' + P + 'pile">' +
        (left[1] !== undefined && n + 1 < total ? '<div class="' + P + "card " + P + 'under" aria-hidden="true">' + pic(rows[left[1]].picture, "photo") + "</div>" : "") +
        '<div class="' + P + 'card" data-act-drag><span class="' + P + "tag " + P + 'yes" data-act-drag-right>Keep</span><span class="' + P + "tag " + P + 'no" data-act-drag-left>Skip</span>' + pic(rows[d].picture, "photo") +
        "<div><h3>" + h(rows[d].title) + '</h3><p class="' + P + 'text">' + h(rows[d].why || rows[d].summary) + "</p></div></div></div>" +
        '<div class="act-buttons ' + P + 'mid">' + btn("Skip", 'data-act-swipe="left" data-act-ui="x' + d + ":1;" + step + '"') + btn("Keep", 'data-act-swipe="right" data-act-ui="k' + d + ":1;" + step + '"', true) + btn("Stop", 'data-act-ui="deck:;n:"') + "</div>"
      );
    }
    return wrap(
      "<h3>" + (kept.length ? kept.length + (kept.length === 1 ? " story" : " stories") + " to read" : "Nothing kept this time") + '</h3><p class="' + P + 'text">' + (kept.length ? "Tap one to open it. Your list stays in this card." : "You can also keep a story from its own page.") + "</p>" +
      '<div class="' + P + 'list">' + kept.map(function (i) { return row(i); }).join("") + '</div><div class="act-buttons">' +
      (kept.length ? btn("Send my list to the chat", 'data-ask="' + h("Give me the links to these stories from " + ctx.business.name + ": " + kept.map(function (i) { return rows[i].title; }).join("; ")) + '"', true) : "") +
      (left.length ? btn("More stories", 'data-act-ui="n:"') : "") + btn("Done", 'data-act-ui="deck:;n:"') + "</div>"
    );
  }

  // ---- The front page ----
  var dated = function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(r.date || ""); };
  var date = function (r) {
    var link = https(r.link) ? btn(r.button || "Open", 'data-href="' + h(r.link) + '"', true) : "";
    if (!dated(r)) return '<div class="' + P + 'plain"><div><b>' + h(r.title) + "</b>" + (r.text ? '<p class="' + P + 'text">' + h(r.text) + "</p>" : "") + "</div>" + link + "</div>";
    var day = r.date.replace(/-/g, "");
    // An all-day entry ends on the first day that is not in it.
    var p = r.date.split("-").map(Number);
    var after = new Date(Date.UTC(p[0], p[1] - 1, p[2] + 1)).toISOString().slice(0, 10).replace(/-/g, "");
    var cal = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(ctx.business.name + ": " + r.title) + "&dates=" + day + "/" + after + "&details=" + encodeURIComponent((r.text ? r.text + " " : "") + (r.link || ""));
    return '<div class="' + P + 'date">' + pic(r.picture, "wide") + '<div><span class="' + P + 'left" data-act-until="' + h(r.date) + '">' + h(r.date) + "</span><h3>" + h(r.title) + "</h3>" + (r.text ? '<p class="' + P + 'text">' + h(r.text) + "</p>" : "") + '<div class="act-buttons">' + link + btn("Add to calendar", 'data-href="' + h(cal) + '"') + "</div></div></div>";
  };
  var tab = ui.tab || "brief";
  var TABS = [["brief", "Brief"], ["all", "All stories"]].concat(dates.length ? [["dates", "Dates"]] : []);
  var body;
  if (tab === "all") {
    var f = issues[Number(ui.f) - 1];
    var mine = ui.f === "kept";
    var shown = order.filter(function (i) { return mine ? ui["k" + i] === "1" : !f || rows[i].issue === f; });
    body =
      '<div class="' + P + 'chips">' + [["", "All " + rows.length]].concat(issues.map(function (x, i) { return [String(i + 1), x]; }), [["kept", "My list, " + kept.length]]).map(function (x) {
        return '<button class="' + P + 'chip" data-act-ui="f:' + x[0] + '" aria-pressed="' + ((ui.f || "") === x[0] ? "true" : "false") + '">' + h(x[1]) + "</button>";
      }).join("") + "</div>" +
      (shown.length ? '<div class="' + P + 'list">' + shown.map(function (i) { return row(i); }).join("") + "</div>" : '<p class="' + P + 'text">Nothing on your list yet. Swipe through a few stories, or open one and keep it.</p>');
  } else if (tab === "dates") {
    body = dates.map(date).join("");
  } else {
    var lead = order[0];
    var soon = dates.filter(dated)[0];
    body =
      '<button class="' + P + 'lead" data-act-ui="open:' + (lead + 1) + '">' + pic(rows[lead].picture, "photo") + "<span><small>" + line(lead) + "</small><b>" + h(rows[lead].title) + "</b>" + (rows[lead].why ? "<em>" + h(rows[lead].why) + "</em>" : "") + "</span></button>" +
      '<div class="' + P + 'rings">' + issues.slice(0, 5).map(function (x, i) {
        var first = order.filter(function (k) { return rows[k].issue === x; })[0];
        return '<button class="' + P + 'ring" data-act-ui="play:' + (i + 1) + ";at:;s" + i + ':1" aria-label="Play the stories of ' + h(x) + '"><span' + (ui["s" + i] === "1" ? ' class="' + P + 'seen"' : "") + ">" + pic(rows[first].picture, "round") + "</span><b>" + h(x) + "</b></button>";
      }).join("") + "</div>" +
      '<div class="' + P + 'list">' + order.slice(1, 4).map(function (i) { return row(i, true); }).join("") + "</div>" +
      (left.length ? '<button class="' + P + 'swipe" data-act-ui="deck:1;n:"><span class="' + P + 'fan">' + left.slice(0, 3).map(function (i) { return pic(rows[i].picture, "mini"); }).join("") + "</span><span><b>Build your reading list by swiping</b><small>Right to keep, left to skip." + (sorted ? " " + sorted + " of " + rows.length + " sorted." : "") + "</small></span></button>" : "") +
      (soon ? date(soon) : "");
  }
  return wrap(
    (people.length ? '<div class="' + P + 'chips" role="group" aria-label="Who are you?">' + ["Just browsing"].concat(people).map(function (p, i) { return '<button class="' + P + 'chip" data-act-ui="who:' + (i || "") + '" aria-pressed="' + ((Number(ui.who) || 0) === i ? "true" : "false") + '">' + h(p) + "</button>"; }).join("") + "</div>" : "") +
    '<div class="' + P + 'tabs" role="tablist">' + TABS.map(function (t) { return '<button role="tab" data-act-ui="tab:' + t[0] + '" aria-selected="' + (t[0] === tab ? "true" : "false") + '">' + t[1] + "</button>"; }).join("") + "</div>" + body
  );
}
