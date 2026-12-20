// The activity runtime: how the card draws an activity's screens and what it does when people tap. This is
// the open reference for the screens every activity can use without code (choices, bars, questions, score,
// player, form, steps-timer) and for the attributes a custom screen.js may put in its HTML:
//
//   data-act-go="<screen>"       open another of the activity's screens
//   data-act-call="<tool>"       call one of the activity's tools; with data-act-args='{"k":"v"}' for fixed
//                                inputs, data-act-form to send the inputs of the nearest [data-act-fields],
//                                and data-act-then="<screen>" to open a screen once it has answered
//   data-act-ui="key:value"      keep a small value for the screen (a tab, the open clip) and draw again;
//                                the value {now} keeps the time of the tap, in milliseconds;
//   data-act-clock="1765432100000"  a running clock: the runtime writes the minutes and seconds since that time
//                                (a value kept with {now}) into the element, every second;
//                                several with ";", an empty value clears it
//   data-act-front="open:;tab:"  anywhere on the screen: the small values to set when the card goes back to the activity's
//                                first page, written as in data-act-ui (0.165.0)
//   data-act-until="2027-01-31"  the days left until that day, written into the element ("12 days left", "Today");
//                                a day that has passed says "Closed" (0.162.0)
//   data-act-auto="7000"         on a button: the runtime presses it after that many milliseconds in view. It waits while
//                                a [data-act-hold] element is pressed, and never runs with reduced motion; the element
//                                with data-act-auto-bar fills up meanwhile (0.162.0)
//   data-act-drag                a card to drag sideways: let go far enough, it presses the button on the screen with
//                                data-act-swipe="left" or "right"; [data-act-drag-left] and -right show on the way (0.162.0)
//   data-act-seek="<seconds>"    jump the clip that is playing to that time
//   data-href="https://..."      open an address (with the host's permission)
//   data-ask="<text>"            send the text to the chat as the customer's question
//
// A game screen (kind "game", plugin 0.127.0) runs the activity's game.js: `function game(ctx)` returns the game's
// size, its controls and three pure functions, start(rand), step(state, input, rand) and draw(state). The runtime owns
// the frame loop (60 steps a second), the keyboard and the touch buttons, and paints what draw returns: a list of
// shapes (rect, circle, poly, line, text) in the game's own units. A game never touches the page, a timer or the network.
// From plugin 0.139.0 the card loads GamezPlug's game kit (game-kit.js) first, and every game gets it as ctx.kit: pure
// helpers for collisions, timers, shapes, effects and 3D. The runtime applies the kit's screen shake (not with reduced
// motion); the sounds a game asks for with kit.sfx are not played.
// From plugin 0.163.0 a game made with kit 2.6 (3D by WebGL) has game-kit-3d.js instead, and game-3d.js, which paints
// the shapes that kit adds: glow, grad, image and three. Such a game also gets its data.txt as ctx.data and its own
// pictures by name.
//
// render(state) is a pure function from the state to an HTML string, so it also runs in Node: the checker and
// the pictures use it. mount() adds the taps, the tool calls, the timer, the sound and the game loop.
(function (root) {
  "use strict";

  function h(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function at(obj, path) {
    return String(path).split(".").reduce(function (o, k) {
      return o && typeof o === "object" ? o[k] : undefined;
    }, obj);
  }
  // "Built in {_card.seconds} seconds" with values from the tools' results.
  function fill(text, results) {
    return String(text || "").replace(/\{([a-z0-9_.]+)\}/gi, function (_, p) {
      var v = at(results, p);
      return v === undefined || v === null ? "" : String(v);
    });
  }
  // What a custom screen returns is HTML from a contributor: scripts, frames, forms, styles and handlers go.
  function clean(html) {
    return String(html || "")
      .replace(/<\s*(script|iframe|object|embed|form|style|link|meta)\b[\s\S]*?(<\/\s*\1\s*>|$)/gi, "")
      .replace(/<\s*\/?\s*(script|iframe|object|embed|form|style|link|meta)\b[^>]*>/gi, "")
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/javascript:/gi, "");
  }
  function screenOf(activity, id) {
    return (activity.screens || []).filter(function (s) { return s.id === id; })[0] || null;
  }
  // The result a screen draws: the first of its `use` tools that has answered.
  function used(sc, results) {
    var names = [].concat(sc.use || sc.load || []);
    for (var i = 0; i < names.length; i++) if (results[names[i]]) return results[names[i]];
    return null;
  }
  var ICON = {
    back: '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4l-6 6 6 6"/></svg>',
    check: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>',
    play: '<svg viewBox="0 0 20 20" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M6 3.5v13l11-6.5z"/></svg>',
    lock: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 016 0V9"/></svg>',
    note: '<svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 15V4l8-1.5V13"/><circle cx="5.5" cy="15" r="2.5"/><circle cx="13.5" cy="13" r="2.5"/></svg>',
  };
  function clock(seconds) {
    var s = Math.max(0, Math.floor(seconds));
    return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
  }


  // ---- Games (kind "game", 0.127.0) ----

  // A small seeded random number generator (mulberry32): a game gets its randomness from the runtime, so the checker can replay it.
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var PAD = ["left", "up", "down", "right", "a"];
  var PAD_ICON = {
    left: '<svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M13 4v12L5 10z"/></svg>',
    right: '<svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 4v12l8-6z"/></svg>',
    up: '<svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M4 13h12L10 5z"/></svg>',
    down: '<svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M4 7h12l-6 8z"/></svg>',
  };
  var PAD_NAME = { left: "Left", right: "Right", up: "Up", down: "Down" };
  // A colour from a game: one of the card's tokens, or a hex colour. Anything else is not drawn.
  var TOKENS = { fg: 1, muted: 1, a1: 1, a2: 1, bg: 1, ink: 1, card: 1, card2: 1, line: 1 };
  function colour(c) {
    c = String(c || "");
    if (TOKENS[c]) return "var(--" + c + ")";
    return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c) ? c : "";
  }
  function num(v) {
    var n = Number(v);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  /** What draw(state) returned, as SVG shapes: the pictures, the checker and the frame before Play. At most 4000 shapes. */
  function shapesSvg(list, pics) {
    var out = "";
    var more = root.BizPlugGame3D;
    (Array.isArray(list) ? list : []).slice(0, 4000).forEach(function (c) {
      if (!Array.isArray(c)) return;
      if (c[0] === "rect") {
        var f = colour(c[5]);
        if (f) out += '<rect x="' + num(c[1]) + '" y="' + num(c[2]) + '" width="' + Math.max(0, num(c[3])) + '" height="' + Math.max(0, num(c[4])) + '"' + (c[6] ? ' rx="' + num(c[6]) + '"' : "") + ' style="fill:' + f + '"/>';
      } else if (c[0] === "circle") {
        var f2 = colour(c[4]);
        if (f2) out += '<circle cx="' + num(c[1]) + '" cy="' + num(c[2]) + '" r="' + Math.max(0, num(c[3])) + '" style="fill:' + f2 + '"/>';
      } else if (c[0] === "poly") {
        var f3 = colour(c[1]);
        var pts = c.slice(2).map(num);
        if (f3 && pts.length >= 6) {
          var ps = [];
          for (var i = 0; i + 1 < pts.length; i += 2) ps.push(pts[i] + "," + pts[i + 1]);
          out += '<polygon points="' + ps.join(" ") + '" style="fill:' + f3 + '"/>';
        }
      } else if (c[0] === "line") {
        var s = colour(c[5]);
        if (s) out += '<line x1="' + num(c[1]) + '" y1="' + num(c[2]) + '" x2="' + num(c[3]) + '" y2="' + num(c[4]) + '" style="stroke:' + s + ";stroke-width:" + Math.max(0.5, num(c[6]) || 1) + ';stroke-linecap:round"/>';
      } else if (c[0] === "text") {
        var f4 = colour(c[4]);
        var al = { left: "start", right: "end" }[c[6]] || "middle";
        if (f4) out += '<text x="' + num(c[1]) + '" y="' + num(c[2]) + '" text-anchor="' + al + '" dominant-baseline="middle" style="fill:' + f4 + ";font:700 " + Math.max(4, num(c[5]) || 10) + 'px ui-sans-serif,system-ui,sans-serif">' + h(String(c[3]).slice(0, 60)) + "</text>";
      } else if (more) out += more.svg(c, { colour: colour, num: num, pics: pics, list: function (l) { return shapesSvg(l, pics); } });
    });
    return out;
  }
  /** The game's instance for this screen, or null when it does not start. */
  function gameOf(st) {
    if (!st.game) return null;
    st.files = st.files || {};
    try {
      var g = st.game({ mode: st.mode, kit: root.GamesKit || undefined, data: st.files.data || "" });
      if (!g || typeof g.start !== "function" || typeof g.step !== "function" || typeof g.draw !== "function") return null;
      g.width = Math.min(480, Math.max(64, Number(g.width) || 240));
      g.height = Math.min(640, Math.max(64, Number(g.height) || 320));
      g.controls = (Array.isArray(g.controls) ? g.controls : PAD).filter(function (k) { return PAD.indexOf(k) >= 0; });
      return g;
    } catch {
      return null;
    }
  }
  function hud(gs, best) {
    gs = gs || {};
    return '<span data-act-game-score>Score <b>' + h(num(gs.score) || 0) + "</b></span>" + (gs.status ? "<span data-act-game-status>" + h(String(gs.status).slice(0, 40)) + "</span>" : "<span data-act-game-status></span>") + '<span data-act-game-best>' + (best ? "Best <b>" + h(best) + "</b>" : "") + "</span>";
  }

  // ---- The ready-made screens ----

  var KINDS = {
    choices: function (sc, st) {
      var r = used(sc, st.results);
      if (!r) return wait();
      return (
        '<p class="act-q">' + h(r.question) + "</p>" +
        '<div class="act-choices">' +
        (r.choices || []).map(function (c, i) {
          return '<button class="act-choice" data-act-call="' + h(sc.pick) + "\" data-act-args='" + h(JSON.stringify({ choice: i })) + "'" + (sc.then ? ' data-act-then="' + h(sc.then) + '"' : "") + ">" + h(c) + "</button>";
        }).join("") +
        "</div>"
      );
    },
    bars: function (sc, st) {
      var r = used(sc, st.results);
      if (!r || !r.totals) return wait();
      var total = r.total || 0;
      return (
        '<p class="act-q">' + h(r.question) + "</p>" +
        '<div class="act-bars">' +
        r.choices.map(function (c, i) {
          var pct = total ? Math.round((r.totals[i] / total) * 100) : 0;
          return (
            '<div class="act-bar' + (r.voted === i ? " mine" : "") + '"><div class="act-bar-top"><span>' + h(c) + (r.voted === i ? ' <em class="act-mine">' + ICON.check + " Your answer</em>" : "") + "</span><b>" + pct + '%</b></div><div class="act-track"><i style="width:' + pct + '%"></i></div></div>'
          );
        }).join("") +
        '</div><p class="act-note">' + total + (total === 1 ? " answer" : " answers") + (r.closed ? " · this poll is closed" : "") + "</p>"
      );
    },
    questions: function (sc, st) {
      var r = used(sc, st.results);
      if (!r) return wait();
      var qs = r.questions || [];
      var i = Math.min(Number(st.ui.q || 0), qs.length - 1);
      var q = qs[i];
      if (!q) return '<p class="act-note">There are no questions yet.</p>';
      var last = i === qs.length - 1;
      return (
        '<div class="act-progress"><span>Question ' + (i + 1) + " of " + qs.length + '</span><div class="act-track"><i style="width:' + Math.round((i / qs.length) * 100) + '%"></i></div></div>' +
        '<p class="act-q">' + h(q.text) + "</p>" +
        '<div class="act-choices">' +
        (r.scale || []).map(function (s) {
          var ui = "a_" + q.id + ":" + s.value + (last ? "" : ";q:" + (i + 1));
          return '<button class="act-choice' + (String(st.ui["a_" + q.id]) === String(s.value) ? " on" : "") + '" data-act-ui="' + h(ui) + '"' + (last ? ' data-act-call="' + h(sc.submit) + '" data-act-answers' + (sc.then ? ' data-act-then="' + h(sc.then) + '"' : "") : "") + ">" + h(s.label) + "</button>";
        }).join("") +
        "</div>" +
        (i > 0 ? '<button class="act-link" data-act-ui="q:' + (i - 1) + '">' + ICON.back + " Previous question</button>" : "")
      );
    },
    score: function (sc, st) {
      var r = used(sc, st.results);
      if (!r) return wait();
      var turn = Math.round((r.score / 100) * 283);
      return (
        '<div class="act-score"><svg viewBox="0 0 100 100" width="132" height="132" role="img" aria-label="' + h(r.score) + ' out of 100"><circle cx="50" cy="50" r="45" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="50" cy="50" r="45" fill="none" stroke="var(--a2)" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + turn + ' 283" transform="rotate(-90 50 50)"/><text x="50" y="57" text-anchor="middle" font-size="26" font-weight="700" fill="currentColor">' + h(r.score) + "</text></svg>" +
        '<div><div class="act-band">' + h(r.band) + '</div><p class="act-text">' + h(r.text) + "</p></div></div>" +
        (r.weakest && r.weakest.length ? '<div class="act-list"><div class="act-kicker">Where to start</div>' + r.weakest.map(function (w) { return "<div>" + h(w) + "</div>"; }).join("") + "</div>" : "")
      );
    },
    player: function (sc, st) {
      var r = used(sc, st.results);
      if (!r) return wait();
      var clips = r.clips || [];
      if (!clips.length) return '<p class="act-note">Nothing to play yet.</p>';
      var open = st.ui.clip !== undefined && st.ui.clip !== "" ? Number(st.ui.clip) : clips.length === 1 ? 0 : -1;
      if (open < 0 || !clips[open]) {
        return (
          '<div class="act-clips">' +
          clips.map(function (c, i) {
            return '<button class="act-clip" data-act-ui="clip:' + i + '"><span class="act-clip-ic">' + (c.kind === "audio" ? ICON.note : ICON.play) + "</span><span><b>" + h(c.title) + live(c) + "</b><small>" + h(c.about || (c.kind === "audio" ? "Audio" : "Video")) + "</small></span></button>";
          }).join("") +
          "</div>"
        );
      }
      var c = clips[open];
      var stage;
      // Nothing loads and nothing sounds until the person taps Play.
      if (st.ui.play !== "1") {
        stage = '<button class="act-stage ' + h(c.kind) + '" data-act-ui="play:1" aria-label="Play ' + h(c.title) + '">' + (c.poster ? '<img src="' + h(c.poster) + '" alt="">' : "") + '<span class="act-playbtn">' + (c.kind === "audio" ? ICON.note : ICON.play) + "</span></button>";
      } else if (c.kind === "embed") {
        // Another service's player, or BizPlug's player page: one frame, at the address the server built.
        stage = st.ui.blocked === "1"
          ? '<div class="act-stage ' + (c.audio ? "audio" : "") + '"><p class="act-note act-blocked">This chat does not allow the player here. Open it in your browser instead.</p></div>'
          : '<div class="act-stage on' + (c.audio ? " audio" : "") + '" data-act-embed="' + h(c.frame) + '" data-act-title="' + h(c.title) + '"></div>';
      } else if (c.kind === "youtube") {
        stage = '<div class="act-stage youtube" data-act-youtube="' + h(c.youtube) + '"></div>';
      } else if (c.kind === "audio") {
        stage = '<div class="act-stage audio on"><audio data-act-media controls autoplay src="' + h(c.src) + '"></audio></div>';
      } else {
        stage = '<div class="act-stage video on"><video data-act-media controls autoplay playsinline src="' + h(c.src) + '"' + (c.poster ? ' poster="' + h(c.poster) + '"' : "") + "></video></div>";
      }
      return (
        stage +
        '<div class="act-clip-title"><b>' + h(c.title) + live(c) + "</b>" + (c.about ? "<small>" + h(c.about) + "</small>" : "") + "</div>" +
        (c.chapters && c.chapters.length
          ? '<div class="act-chapters">' + c.chapters.map(function (ch) { return '<button class="act-chapter" data-act-seek="' + ch.t + '"><span>' + clock(ch.t) + "</span>" + h(ch.label) + "</button>"; }).join("") + "</div>"
          : "") +
        (c.kind === "youtube" ? '<button class="act-link" data-href="' + h(c.url) + '">Open on YouTube</button>' : "") +
        (c.kind === "embed" && c.url ? '<button class="act-link" data-href="' + h(c.url) + '">' + (c.provider ? "Open on " + h(c.provider) : "Open in browser") + "</button>" : "") +
        (clips.length > 1 ? '<button class="act-link" data-act-ui="clip:;play:;blocked:">' + ICON.back + " All clips</button>" : "")
      );
    },
    form: function (sc, st) {
      return (
        '<div class="act-fields" data-act-fields>' +
        (sc.fields || []).map(function (f) {
          var id = "act-f-" + h(f.key);
          var common = ' id="' + id + '" name="' + h(f.key) + '"' + (f.required ? " required" : "") + ' placeholder="' + h(f.placeholder || "") + '"';
          var value = st.ui["f_" + f.key] || "";
          return '<label for="' + id + '">' + h(f.label || f.key) + (f.required ? "" : " <small>optional</small>") + "</label>" + (f.type === "longtext" ? "<textarea" + common + ' rows="3">' + h(value) + "</textarea>" : "<input" + common + ' type="' + (f.type === "email" ? "email" : f.type === "number" ? "number" : "text") + '" value="' + h(value) + '">');
        }).join("") +
        '<button class="act-btn primary" data-act-call="' + h(sc.submit) + '" data-act-form' + formArgs(sc, st) + (sc.then ? ' data-act-then="' + h(sc.then) + '"' : "") + ">" + h(sc.submitLabel || "Continue") + "</button></div>"
      );
    },
    "steps-timer": function (sc, st) {
      var started = st.results[sc.start] || {};
      var now = st.results[sc.status] || started;
      var steps = now.steps || started.steps || [];
      var limit = started.limit_seconds;
      var firstOpen = steps.map(function (s) { return s.done; }).indexOf(false);
      return (
        '<div class="act-timer"><span data-act-timer' + (limit ? ' data-limit="' + h(limit) + '"' : "") + ">" + h(st.seconds || "0.0") + '</span><small>seconds' + (limit ? " · goal: " + h(limit) : "") + "</small></div>" +
        '<div class="act-steps">' +
        steps.map(function (s, i) {
          return '<div class="act-step' + (s.done ? " done" : i === firstOpen ? " now" : "") + '"><span class="act-dot">' + (s.done ? ICON.check : "") + "</span>" + h(s.name) + "</div>";
        }).join("") +
        "</div>"
      );
    },
    // A plain screen: its title, text and buttons say everything.
    note: function () {
      return "";
    },
    // 0.146.0: a test of the microphone, on this device alone. mount() listens, measures and plays it back.
    microphone: function (sc, st) {
      var m = st.mic || { step: "idle" };
      var says = {
        idle: "",
        asking: "Waiting for the microphone. If you are asked to allow it, choose Allow.",
        listening: "Listening: say something.",
        done: m.heard ? "It works: this card heard you." : "The microphone opened, but it heard nothing. Check that it is not muted and that the right one is chosen, then try again.",
        failed: m.why || "",
      }[m.step];
      var busy = m.step === "asking" || m.step === "listening";
      return (
        '<div class="act-mic ' + h(m.step) + (m.heard ? " heard" : "") + '"><div class="act-mic-level" role="meter" aria-label="Level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i data-act-level></i></div>' +
        '<p class="act-text" role="status">' + h(says) + ' <span data-act-left></span></p>' +
        '<div class="act-buttons">' +
        (busy ? "" : '<button class="act-btn primary" data-act-mic="start">' + (m.step === "idle" ? "Start" : "Try again") + "</button>") +
        (m.step === "done" && m.clip ? '<button class="act-btn" data-act-mic="play">Play it back</button>' : "") +
        "</div>" +
        (m.step === "done" || m.step === "failed" ? '<div class="act-list"><div class="act-kicker">What this chat says</div>' + (m.facts || []).map(function (f) { return "<div><b>" + h(f[0]) + ":</b> " + h(f[1]) + "</div>"; }).join("") + "</div>" : "") +
        "</div>"
      );
    },
    // 0.127.0: a game from the activity's game.js. Before Play it shows the game's first frame; mount() runs it.
    game: function (sc, st) {
      var g = gameOf(st);
      if (!g) return '<p class="act-note">This screen needs the activity\'s game.js.</p>';
      var first = null;
      try { first = g.start(seeded(1)); } catch { first = null; }
      var frame = "";
      try { frame = first ? shapesSvg(g.draw(first), st.files.images) : ""; } catch { frame = ""; }
      var best = st.ui["best_" + sc.id] || "";
      var a = g.action ? String(g.action).slice(0, 12) : "Go";
      var pad = g.controls.length
        ? '<div class="act-game-pad" aria-label="Controls">' + g.controls.map(function (k) {
            return '<button class="act-game-key act-game-' + k + '" data-act-pad="' + k + '" aria-label="' + h(k === "a" ? a : PAD_NAME[k]) + '">' + (k === "a" ? h(a) : PAD_ICON[k]) + "</button>";
          }).join("") + "</div>"
        : "";
      return (
        '<div class="act-game" data-act-game="' + h(sc.id) + '">' +
        '<div class="act-game-hud">' + hud(first, best) + "</div>" +
        '<div class="act-game-stage" tabindex="0" style="aspect-ratio:' + g.width + "/" + g.height + ";max-width:" + Math.round(g.width * 1.6) + 'px" aria-label="Game: use the arrow keys' + (g.controls.indexOf("a") >= 0 ? ", and space for " + h(a) : "") + '">' +
        '<svg data-act-game-frame viewBox="0 0 ' + g.width + " " + g.height + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + frame + "</svg>" +
        '<div class="act-game-over" data-act-game-over><button class="act-btn primary" data-act-play>' + ICON.play + "<span>" + (best ? "Play again" : "Play") + "</span></button>" +
        (g.help ? '<p class="act-note">' + h(String(g.help).slice(0, 160)) + "</p>" : "") + "</div>" +
        "</div>" + pad +
        "</div>"
      );
    },
    custom: function (sc, st) {
      if (!st.custom) return '<p class="act-note">This screen needs the activity\'s screen.js.</p>';
      // data-act-fresh is there only the first time a screen is drawn, so an entrance animation does not replay on every tap.
      return '<div class="act-' + h(st.activity.id) + '"' + (st.fresh ? " data-act-fresh" : "") + ">" + clean(st.custom({ screen: sc.id, results: st.results, ui: st.ui, business: st.business, mode: st.mode, classic: Boolean(st.activity.classic), h: h, fill: function (t) { return fill(t, st.results); }, icon: function (n) { return ICON[n] || ""; } })) + "</div>";
    },
  };
  // A form's fixed values sent with what the person typed, e.g. {"seconds": "{_card.exact}"}, filled from the results.
  function formArgs(sc, st) {
    if (!sc.args) return "";
    var a = {};
    Object.keys(sc.args).forEach(function (k) { a[k] = fill(sc.args[k], st.results); });
    return " data-act-args='" + h(JSON.stringify(a)) + "'";
  }
  function wait() {
    return '<div class="act-wait"><i></i><i></i><i></i></div>';
  }

  function buttons(list, st) {
    return (list || []).map(function (b) {
      var href = b.href ? fill(b.href, st.results) : "";
      // An https address only; the playground on your own computer is the one exception.
      if (b.href && !/^(https:\/\/|http:\/\/localhost[:/])/.test(href)) return "";
      var a = href ? ' data-href="' + h(href) + '"' : "";
      if (b.go) a += ' data-act-go="' + h(b.go) + '"';
      if (b.call) a += ' data-act-call="' + h(b.call) + '"' + (b.args ? " data-act-args='" + h(JSON.stringify(b.args)) + "'" : "") + (b.then ? ' data-act-then="' + h(b.then) + '"' : "");
      if (b.ask) a += ' data-ask="' + h(fill(b.ask, st.results)) + '"';
      return '<button class="act-btn' + (b.primary ? " primary" : "") + '"' + a + ">" + h(fill(b.label, st.results)) + "</button>";
    }).join("");
  }

  // A screen's badge, e.g. "Challenge completed in {_card.won} seconds": drawn only when every {value} in it is there.
  function badge(sc, st) {
    if (!sc.badge || st.activity.classic) return "";
    var missing = false;
    String(sc.badge).replace(/\{([a-z0-9_.]+)\}/gi, function (_, p) {
      var v = at(st.results, p);
      if (v === undefined || v === null || v === "") missing = true;
      return "";
    });
    return missing ? "" : '<div class="act-badge">' + ICON.check + "<span>" + h(fill(sc.badge, st.results)) + "</span></div>";
  }

  /** The whole activity card for one state, as HTML. */
  function render(st) {
    var a = st.activity;
    var sc = screenOf(a, st.screen || a.start);
    if (!sc) return '<div class="act"><p class="act-error">This activity has no screen "' + h(st.screen) + '".</p></div>';
    var body;
    if (st.confirm) {
      body =
        '<p class="act-q">Send this to ' + h(st.confirm.to || st.business.name) + '?</p><div class="act-summary">' +
        (st.confirm.summary || []).map(function (x) { return "<div><span>" + h(x.label) + "</span><b>" + h(x.value) + "</b></div>"; }).join("") +
        '</div><p class="act-note">Nothing is sent until you press Send.</p><div class="act-buttons"><button class="act-btn primary" data-act-confirm>Send</button><button class="act-btn" data-act-cancel>Not now</button></div>';
    } else {
      body = (sc.text ? '<p class="act-text">' + h(fill(sc.text, st.results)) + "</p>" : "") + (KINDS[sc.kind] ? KINDS[sc.kind](sc, st) : '<p class="act-error">Unknown screen kind "' + h(sc.kind) + '".</p>');
      var b = buttons(sc.buttons, st);
      if (b) body += '<div class="act-buttons">' + b + "</div>";
    }
    return (
      '<div class="act' + (st.busy ? " busy" : "") + '" data-screen="' + h(sc.id) + '">' +
      '<div class="act-head">' + (sc.id !== a.start ? '<button class="act-back" data-act-go="' + h(a.start) + '" aria-label="Back to the start">' + ICON.back + "</button>" : "") +
      '<div><div class="act-kicker">' + h(st.business.name) + "</div><h2>" + h(fill(sc.title || a.menu.title || a.name, st.results)) + "</h2></div></div>" +
      (st.confirm ? "" : badge(sc, st)) +
      (st.error ? '<p class="act-error" role="alert">' + h(st.error) + "</p>" : "") +
      body +
      "</div>"
    );
  }

  // ---- In the browser: taps, tool calls, the timer and the sound ----

  var REASONS = { unreachable: "We could not reach that website.", blocked_by_site: "That website asks robots not to read it.", not_a_web_page: "That address is not a web page.", not_https: "Give a website address that starts with https.", private_address: "Give a public website address.", too_large: "That page is too large to read.", needs_name: "That page does not state a business name.", too_many_today: "Too many builds today. Try again tomorrow." };

  // A row that says it is a live stream. It names what it is, not whether it is on air at this moment.
  function live(c) { return c.live ? ' <span class="act-live">Live stream</span>' : ""; }
  // The same player from another second: each service has its own word for it.
  function seekIn(src, sec) {
    var at = src.split("#")[0].replace(/([?&])(start|start-time|t)=\d+&?/, "$1").replace(/[?&]$/, "");
    if (/^https:\/\/player\.vimeo\.com\//.test(at)) return at + "#t=" + sec + "s";
    var key = /youtube-nocookie\.com\//.test(at) ? "start" : /^https:\/\/player\.mux\.com\//.test(at) ? "start-time" : "t";
    return at + (at.indexOf("?") < 0 ? "?" : "&") + key + "=" + sec;
  }
  function mount(el, opts) {
    var st = { activity: opts.activity, business: opts.business || { name: "" }, mode: opts.mode || "dark", custom: opts.custom || null, game: opts.game || null, files: opts.files || {}, screen: opts.activity.start, results: {}, ui: {}, error: "", confirm: null, busy: false, seconds: "0.0" };
    var startedAt = 0;
    var pollTimer = null;
    var tick = null;
    var refreshTimer = null;
    var onShow = null;
    var audio = null;

    function draw() {
      // A clip that is playing is left alone when the card draws again for something else.
      var playing = el.querySelector("[data-act-media], [data-act-youtube] iframe, [data-act-embed] iframe");
      if (playing && st.ui.play === "1" && st.keepStage) { st.keepStage = false; return; }
      // Leaving the microphone's screen closes it and forgets what it heard.
      if (st.mic && st.screen !== st.drawn) stopMic(true);
      st.fresh = st.screen !== st.drawn;
      st.drawn = st.screen;
      el.innerHTML = render(st);
      var yt = el.querySelector("[data-act-youtube]");
      if (yt && opts.youtube !== false) {
        var f = document.createElement("iframe");
        f.title = "YouTube video";
        f.allow = "autoplay; encrypted-media; picture-in-picture";
        f.referrerPolicy = "strict-origin-when-cross-origin";
        f.src = "https://www.youtube-nocookie.com/embed/" + yt.getAttribute("data-act-youtube") + "?playsinline=1&rel=0&autoplay=1";
        yt.appendChild(f);
      }
      var em = el.querySelector("[data-act-embed]");
      // Only an https address is framed (or this computer, while developing); the host allows only the origins the
      // plugin declared.
      if (em && opts.embeds !== false && /^(https:\/\/|http:\/\/localhost[:\/])/.test(em.getAttribute("data-act-embed"))) {
        var ef = document.createElement("iframe");
        ef.title = em.getAttribute("data-act-title") || "Player";
        ef.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        ef.referrerPolicy = "strict-origin-when-cross-origin";
        ef.src = em.getAttribute("data-act-embed");
        em.appendChild(ef);
      }
      clocks();
      wireAuto();
      wireDrag();
      var gsc = screenOf(st.activity, st.screen);
      if (gsc && gsc.kind === "game") wireGame(gsc);
      if (opts.onDraw) opts.onDraw(st);
    }
    // A stopwatch a screen started with {now}: its element shows the minutes and seconds since then.
    function clocks() {
      [].forEach.call(el.querySelectorAll("[data-act-clock]"), function (c) {
        var from = Number(c.getAttribute("data-act-clock"));
        if (from > 0) c.textContent = clock((Date.now() - from) / 1000);
      });
      [].forEach.call(el.querySelectorAll("[data-act-until]"), function (c) {
        var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(c.getAttribute("data-act-until"));
        if (!d) return;
        var now = new Date();
        var days = Math.round((Date.UTC(+d[1], d[2] - 1, +d[3]) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
        var says = days < 0 ? "Closed" : days === 0 ? "Today" : days === 1 ? "1 day left" : days + " days left";
        if (c.textContent !== says) c.textContent = says;
      });
    }
    // ---- 0.162.0: a button that presses itself, and a card to drag. Both only press a button that is on the screen. ----
    var auto = null;
    var calm = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    function wireAuto() {
      if (auto) clearInterval(auto);
      auto = null;
      var b = el.querySelector("[data-act-auto]");
      if (!b || calm.matches) return;
      var wait = Math.max(2000, Number(b.getAttribute("data-act-auto")) || 6000);
      var bar = el.querySelector("[data-act-auto-bar]");
      var hold = el.querySelector("[data-act-hold]");
      var held = false, gone = 0, last = Date.now();
      if (hold) {
        hold.addEventListener("pointerdown", function () { held = true; });
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) { hold.addEventListener(n, function () { held = false; }); });
      }
      var mine = (auto = setInterval(function () {
        var now = Date.now(), step = now - last;
        last = now;
        if (auto !== mine || !el.isConnected || !b.isConnected) return clearInterval(mine);
        if (held || document.hidden || st.busy) return;
        // A card that was asleep (another tab, a locked phone) goes on from where it was.
        gone += Math.min(step, 400);
        if (bar) bar.style.width = Math.min(100, (gone / wait) * 100) + "%";
        if (gone >= wait) { clearInterval(mine); b.click(); }
      }, 100));
    }
    function wireDrag() {
      var c = el.querySelector("[data-act-drag]");
      if (!c) return;
      var x = 0, dx = 0, on = false;
      var tag = function (n, v) { var t = c.querySelector("[data-act-drag-" + n + "]"); if (t) t.style.opacity = Math.max(0, Math.min(1, v)); };
      c.addEventListener("pointerdown", function (e) {
        if (e.button) return;
        on = true; x = e.clientX; dx = 0;
        c.style.transition = "none";
        if (c.setPointerCapture) try { c.setPointerCapture(e.pointerId); } catch { /* not captured */ }
      });
      c.addEventListener("pointermove", function (e) {
        if (!on) return;
        dx = e.clientX - x;
        c.style.transform = "translateX(" + dx + "px) rotate(" + dx / 18 + "deg)";
        tag("right", dx / 90); tag("left", -dx / 90);
      });
      var let_go = function (e) {
        if (!on) return;
        on = false;
        c.style.transition = calm.matches ? "none" : "transform .22s ease-out, opacity .22s";
        var b = e.type === "pointerup" && Math.abs(dx) > 80 ? el.querySelector('[data-act-swipe="' + (dx > 0 ? "right" : "left") + '"]') : null;
        if (!b) { c.style.transform = ""; tag("right", 0); tag("left", 0); return; }
        c.style.transform = "translateX(" + (dx > 0 ? 130 : -130) + "%) rotate(" + (dx > 0 ? 18 : -18) + "deg)";
        c.style.opacity = "0";
        setTimeout(function () { if (b.isConnected) b.click(); }, calm.matches ? 0 : 200);
      };
      c.addEventListener("pointerup", let_go);
      c.addEventListener("pointercancel", let_go);
    }
    // ---- The microphone test (0.146.0). What it hears is kept in this variable only and never leaves the device. ----
    var open = null;
    function stopMic(forget) {
      if (open) {
        clearInterval(open.timer);
        open.stream.getTracks().forEach(function (x) { x.stop(); });
        if (open.rec && open.rec.state !== "inactive") { open.rec.onstop = null; open.rec.stop(); }
        if (open.ctx) open.ctx.close();
        open = null;
      }
      if (forget) st.mic = null;
    }
    // Whether the chat's frame lets the card ask: the browser's own answer, where it gives one.
    function allowedHere() {
      var p = document.permissionsPolicy || document.featurePolicy;
      try { return p && p.allowsFeature ? p.allowsFeature("microphone") : null; } catch { return null; }
    }
    function facts(result) {
      var a = allowedHere();
      return [["May this card ask for the microphone", a === null ? "this browser does not say" : a ? "yes" : "no"], ["Result", result]];
    }
    async function listen() {
      stopMic(true);
      var mine = (st.mic = { step: "asking" });
      draw();
      var fail = function (why, name) { if (st.mic === mine) { st.mic = { step: "failed", why: why, facts: facts(name) }; draw(); } };
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail("There is no microphone for a card here.", "not offered to this card");
      var stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) {
        var name = (e && e.name) || "Error";
        if (name === "NotFoundError") return fail("No microphone was found on this device.", name);
        if (name !== "NotAllowedError") return fail("The microphone could not be opened. Another app may be using it.", name);
        return fail(allowedHere() === false ? "This chat does not let a card use the microphone." : "The microphone was not allowed: by the chat, by you, or by this device's settings.", name);
      }
      // The person left the screen while being asked: close it at once.
      if (st.mic !== mine || !el.isConnected) return stream.getTracks().forEach(function (x) { x.stop(); });
      var peak = 0, parts = [], started = Date.now(), seconds = 5;
      var now = (open = { stream: stream, ctx: null, rec: null, timer: null });
      mine.step = "listening";
      draw();
      try {
        now.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (now.ctx.state === "suspended") now.ctx.resume();
        var meter = now.ctx.createAnalyser(), wave = new Uint8Array(meter.fftSize);
        now.ctx.createMediaStreamSource(stream).connect(meter);
        if (window.MediaRecorder) {
          now.rec = new MediaRecorder(stream);
          now.rec.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
          now.rec.start();
        }
      } catch (e) {
        stopMic(false);
        return fail("The microphone opened, but this chat does not let the card listen to it.", (e && e.name) || "Error");
      }
      var finish = async function () {
        var clip = null;
        try { if (parts.length) clip = await new Blob(parts, { type: parts[0].type }).arrayBuffer(); } catch { clip = null; }
        if (open === now) stopMic(false);
        if (st.mic !== mine) return;
        // Below about one hundredth of full scale is the hiss of an open microphone, not a voice.
        st.mic = { step: "done", heard: peak >= 0.02, clip: clip, facts: facts("opened; loudest level " + Math.round(peak * 100) + " out of 100") };
        draw();
      };
      now.timer = setInterval(function () {
        if (open !== now) return;
        if (!el.isConnected) return stopMic(true);
        meter.getByteTimeDomainData(wave);
        var top = 0;
        for (var i = 0; i < wave.length; i++) top = Math.max(top, Math.abs(wave[i] - 128) / 128);
        peak = Math.max(peak, top);
        var bar = el.querySelector("[data-act-level]"), left = el.querySelector("[data-act-left]");
        if (bar) { bar.style.width = Math.min(100, Math.round(top * 100)) + "%"; bar.parentNode.setAttribute("aria-valuenow", Math.min(100, Math.round(top * 100))); }
        if (left) left.textContent = Math.max(1, Math.ceil(seconds - (Date.now() - started) / 1000)) + " s";
        if (Date.now() - started < seconds * 1000) return;
        clearInterval(now.timer);
        if (now.rec && now.rec.state !== "inactive") { now.rec.onstop = finish; now.rec.stop(); } else finish();
      }, 80);
    }
    async function playBack() {
      if (!st.mic || !st.mic.clip) return;
      try {
        var ctx = new (window.AudioContext || window.webkitAudioContext)();
        var sound = ctx.createBufferSource();
        sound.buffer = await ctx.decodeAudioData(st.mic.clip.slice(0));
        sound.connect(ctx.destination);
        sound.onended = function () { ctx.close(); };
        sound.start();
      } catch {
        st.mic.clip = null;
        st.mic.facts = (st.mic.facts || []).concat([["Playing it back", "this chat could not play it"]]);
        draw();
      }
    }
    // A host that does not allow the player's frame says so with this event: the screen then says it, with the link.
    document.addEventListener("securitypolicyviolation", function (e) {
      if (!el.isConnected || !el.querySelector("[data-act-embed] iframe") || !/^(frame|child)-src/.test(String(e.effectiveDirective || e.violatedDirective || ""))) return;
      st.ui.blocked = "1";
      draw();
    });
    var clockTick = setInterval(function () {
      if (el.isConnected === false) return clearInterval(clockTick);
      clocks();
    }, 1000);
    async function call(tool, args) {
      st.busy = true;
      st.error = "";
      var r;
      try {
        r = await opts.call(tool, args || {});
      } catch (e) {
        r = { error: String((e && e.message) || e) };
      }
      st.busy = false;
      if (!r || r.error) {
        st.error = (r && r.error) || "That did not work. Try again.";
        return null;
      }
      st.results[tool] = r;
      var t = st.activity.tools.filter(function (x) { return x.name === tool; })[0];
      if (t && t.capability === "job" && t.op === "start") {
        startedAt = Date.now();
        st.seconds = "0.0";
      }
      return r;
    }
    function stop() {
      stopGame();
      if (pollTimer) clearTimeout(pollTimer);
      if (tick) clearInterval(tick);
      if (refreshTimer) clearInterval(refreshTimer);
      if (onShow) document.removeEventListener("visibilitychange", onShow);
      pollTimer = tick = refreshTimer = onShow = null;
    }
    // A screen's refresh: its tool again, quietly, while the screen is open and the chat is in view, and at once when
    // the person comes back to it. The screen is drawn again only when the answer changed.
    function watch(sc) {
      var name = sc.refresh.tool;
      var asking = false;
      var ask = async function () {
        if (asking || st.screen !== sc.id || document.hidden || el.isConnected === false) return;
        asking = true;
        var r = null;
        try { r = await opts.call(name, {}); } catch { r = null; }
        asking = false;
        if (!r || r.error || st.screen !== sc.id) return;
        var same = JSON.stringify(r) === JSON.stringify(st.results[name]);
        st.results[name] = r;
        if (!same && !st.busy && !st.confirm) draw();
      };
      ask();
      refreshTimer = setInterval(ask, Math.max(15000, Number(sc.refresh.every) || 60000));
      onShow = function () { if (!document.hidden) ask(); };
      document.addEventListener("visibilitychange", onShow);
    }
    function keepUi(pairs) {
      pairs.split(";").forEach(function (pair) {
        var i = pair.indexOf(":");
        if (i < 1) return;
        var k = pair.slice(0, i);
        var v = pair.slice(i + 1);
        if (v === "") delete st.ui[k];
        else st.ui[k] = v === "{now}" ? String(Date.now()) : v;
      });
    }
    // Back to the activity's first page, keeping what the person chose (data-act-front says which values to clear).
    function front() {
      var f = el.querySelector("[data-act-front]");
      if (f) keepUi(f.getAttribute("data-act-front"));
      st.confirm = null;
      if (st.screen === st.activity.start) draw();
      else go(st.activity.start, false);
    }
    async function go(id, tapped) {
      stop();
      var sc = screenOf(st.activity, id);
      if (!sc) return;
      st.screen = id;
      st.confirm = null;
      draw();
      if (sc.load) {
        var r = await call(sc.load, {});
        if (st.screen !== id) return;
        // Someone who already answered goes straight to the result.
        if (sc.kind === "choices" && r && sc.then && ((r.voted !== null && r.voted !== undefined) || r.closed)) {
          if (sc.pick) st.results[sc.pick] = r;
          return go(sc.then, false);
        }
        draw();
      }
      if (sc.refresh && sc.refresh.tool) watch(sc);
      if (sc.kind === "steps-timer") follow(sc);
      if (sc.chime && tapped) chime();
    }
    function follow(sc) {
      if (!startedAt) startedAt = Date.now();
      tick = setInterval(function () {
        var span = el.querySelector("[data-act-timer]");
        if (!span) return;
        var s = (Date.now() - startedAt) / 1000;
        st.seconds = s.toFixed(1);
        span.textContent = st.seconds;
        var limit = Number(span.getAttribute("data-limit") || 0);
        if (limit && s > limit) span.className = "over";
      }, 100);
      var ask = async function () {
        var job = (st.results[sc.start] || {}).job;
        var r = await call(sc.status, { job: job });
        if (st.screen !== sc.id) return;
        if (!r) { stop(); draw(); return; }
        if (r.status === "ready") {
          // The card's own time is the one the person experienced.
          var took = (Date.now() - startedAt) / 1000;
          var goal = Number((st.results[sc.start] || {}).limit_seconds || 0);
          st.results._card = { seconds: Math.max(1, Math.round(took)), exact: took.toFixed(1) };
          // The goal was met: the time again, under a name only a build inside its limit has (a screen's badge reads it).
          if (goal && took <= goal) st.results._card.won = took.toFixed(1);
          startedAt = 0;
          return go(sc.then, true);
        }
        if (r.status === "failed") {
          startedAt = 0;
          var why = REASONS[r.reason] || "That did not work: " + r.reason;
          await go(sc.fail || st.activity.start, false);
          st.error = why;
          return draw();
        }
        draw();
        pollTimer = setTimeout(ask, sc.every || 1500);
      };
      ask();
    }

    // ---- 0.127.0: the game loop. The game's step runs 60 times a second while it is in view; the runtime paints. ----
    var run = null;
    // 0.163.0: what paints a 3D game's own shapes, kept from one round to the next (a page holds only a few WebGL contexts).
    var more = null;
    function stopGame() {
      if (!run) return;
      run.on = false;
      if (run.raf) cancelAnimationFrame(run.raf);
      if (run.onShow) document.removeEventListener("visibilitychange", run.onShow);
      run = null;
    }
    var KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", A: "left", D: "right", W: "up", S: "down", " ": "a", Enter: "a", x: "a", X: "a", z: "a", Z: "a" };
    function wireGame(sc) {
      var box = el.querySelector("[data-act-game]");
      if (!box || box.getAttribute("data-wired")) return;
      box.setAttribute("data-wired", "1");
      var stage = box.querySelector(".act-game-stage");
      var held = { left: false, right: false, up: false, down: false, a: false };
      var hit = { left: false, right: false, up: false, down: false, a: false };
      var press = function (k, on) {
        if (!(k in held)) return;
        if (on && !held[k]) hit[k] = true;
        held[k] = on;
      };
      stage.addEventListener("keydown", function (e) {
        if (e.key === "p" || e.key === "P" || e.key === "Escape") { if (run) { run.paused = !run.paused; } e.preventDefault(); e.stopPropagation(); return; }
        var k = KEYS[e.key];
        if (!k) return;
        e.preventDefault();
        e.stopPropagation();
        if (!run && (k === "a") && !e.repeat) return begin();
        press(k, true);
      });
      stage.addEventListener("keyup", function (e) {
        var k = KEYS[e.key];
        if (!k) return;
        e.preventDefault();
        e.stopPropagation();
        press(k, false);
      });
      stage.addEventListener("blur", function () { Object.keys(held).forEach(function (k) { held[k] = false; }); });
      [].forEach.call(box.querySelectorAll("[data-act-pad]"), function (b) {
        var k = b.getAttribute("data-act-pad");
        var up = function (e) { if (e) e.preventDefault(); press(k, false); b.classList.remove("on"); };
        b.addEventListener("pointerdown", function (e) {
          e.preventDefault();
          if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch { /* not captured */ }
          if (!run && k === "a") return begin();
          press(k, true);
          b.classList.add("on");
        });
        b.addEventListener("pointerup", up);
        b.addEventListener("pointercancel", up);
        b.addEventListener("lostpointercapture", up);
        b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      });
      box.querySelector("[data-act-play]").addEventListener("click", function (e) { e.stopPropagation(); begin(); });

      function begin() {
        stopGame();
        var g = gameOf(st);
        if (!g) return;
        var over = box.querySelector("[data-act-game-over]");
        var svg = box.querySelector("[data-act-game-frame]");
        var canvas = box.querySelector("canvas");
        if (!canvas) {
          canvas = document.createElement("canvas");
          stage.insertBefore(canvas, over);
        }
        if (svg) svg.remove();
        over.hidden = true;
        var dpr = Math.min(3, window.devicePixelRatio || 1);
        canvas.width = Math.round(g.width * dpr);
        canvas.height = Math.round(g.height * dpr);
        var c2 = canvas.getContext("2d");
        var css = getComputedStyle(stage);
        var tok = {};
        Object.keys(TOKENS).forEach(function (k) { tok[k] = css.getPropertyValue("--" + k).trim() || "#888"; });
        // 0.139.0: the kit's screen shake (kit.fx.shake), kept in the game's state; never with reduced motion.
        var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        var shiftOf = function (s) {
          var k = root.GamesKit;
          if (still || !k || !k.fx || typeof k.fx.shift !== "function") return [0, 0];
          try { var v = k.fx.shift(s); return [num(v && v[0]), num(v && v[1])]; } catch { return [0, 0]; }
        };
        if (!more && root.BizPlugGame3D) more = root.BizPlugGame3D.painter({ pics: st.files.images, webgl: opts.webgl });
        var views = 0;
        var paint = function (list, sh) {
          views = 0;
          c2.setTransform(dpr, 0, 0, dpr, 0, 0);
          c2.clearRect(0, 0, g.width, g.height);
          if (sh && (sh[0] || sh[1])) c2.setTransform(dpr, 0, 0, dpr, dpr * sh[0], dpr * sh[1]);
          (Array.isArray(list) ? list : []).slice(0, 4000).forEach(one);
        };
        var col = function (v) { v = String(v || ""); return TOKENS[v] ? tok[v] : /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? v : ""; };
        var one = function (c) {
          if (!Array.isArray(c)) return;
          var f;
          if (c[0] === "rect" && (f = col(c[5]))) {
            c2.fillStyle = f;
            if (c[6] && c2.roundRect) { c2.beginPath(); c2.roundRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])), num(c[6])); c2.fill(); }
            else c2.fillRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])));
          } else if (c[0] === "circle" && (f = col(c[4]))) {
            c2.fillStyle = f; c2.beginPath(); c2.arc(num(c[1]), num(c[2]), Math.max(0, num(c[3])), 0, Math.PI * 2); c2.fill();
          } else if (c[0] === "poly" && (f = col(c[1])) && c.length >= 8) {
            c2.fillStyle = f; c2.beginPath(); c2.moveTo(num(c[2]), num(c[3]));
            for (var i = 4; i + 1 < c.length; i += 2) c2.lineTo(num(c[i]), num(c[i + 1]));
            c2.closePath(); c2.fill();
          } else if (c[0] === "line" && (f = col(c[5]))) {
            c2.strokeStyle = f; c2.lineWidth = Math.max(0.5, num(c[6]) || 1); c2.lineCap = "round";
            c2.beginPath(); c2.moveTo(num(c[1]), num(c[2])); c2.lineTo(num(c[3]), num(c[4])); c2.stroke();
          } else if (c[0] === "text" && (f = col(c[4]))) {
            c2.fillStyle = f; c2.font = "700 " + Math.max(4, num(c[5]) || 10) + "px ui-sans-serif,system-ui,sans-serif";
            c2.textAlign = { left: "left", right: "right" }[c[6]] || "center"; c2.textBaseline = "middle";
            c2.fillText(String(c[3]).slice(0, 60), num(c[1]), num(c[2]));
          } else if (extra) extra(c, c[0] === "three" ? ++views : 0);
        };
        var extra = more ? more({ c2: c2, dpr: dpr, col: col, num: num, one: one }) : null;
        var rand = seeded((Date.now() ^ (Math.random() * 4294967296)) >>> 0);
        var gs;
        var key = "best_" + sc.id;
        var hudEl = box.querySelector(".act-game-hud");
        var shown = "";
        var showHud = function () {
          var t = hud(gs, st.ui[key] || "");
          if (t !== shown) { hudEl.innerHTML = t; shown = t; }
        };
        var fail = function (e) {
          stopGame();
          console.error("[game] " + st.activity.id, e);
          over.hidden = false;
          var note = over.querySelector(".act-game-final");
          if (!note) { note = document.createElement("p"); note.className = "act-game-final"; over.insertBefore(note, over.firstChild); }
          note.textContent = "This game stopped working.";
        };
        try { gs = g.start(rand); } catch (e) { return fail(e); }
        run = { on: true, paused: false, raf: 0, last: 0, acc: 0, slow: 0 };
        var me = run;
        run.onShow = function () { if (document.hidden && run) run.paused = true; };
        document.addEventListener("visibilitychange", run.onShow);
        stage.focus({ preventScroll: true });
        var STEP = 1000 / 60;
        var frame = function (t) {
          if (run !== me || !me.on) return;
          if (el.isConnected === false || !box.isConnected) return stopGame();
          if (!me.last) me.last = t;
          var dt = Math.min(250, t - me.last);
          me.last = t;
          if (me.paused) {
            showHud();
            hudEl.querySelector("[data-act-game-status]").textContent = "Paused · press P";
            me.raf = requestAnimationFrame(frame);
            return;
          }
          me.acc += dt;
          var n = 0;
          var t0 = Date.now();
          try {
            while (me.acc >= STEP && n < 5) {
              gs = g.step(gs, { left: held.left, right: held.right, up: held.up, down: held.down, a: held.a, back: false, typed: "", pointer: { x: 0, y: 0, down: false, hit: false, up: false, fromX: 0, fromY: 0 }, hit: { left: hit.left, right: hit.right, up: hit.up, down: hit.down, a: hit.a, back: false } }, rand) || gs;
              hit.left = hit.right = hit.up = hit.down = hit.a = false;
              me.acc -= STEP;
              n++;
              if (gs && gs.over) break;
            }
            if (n === 5) me.acc = 0;
            paint(g.draw(gs), shiftOf(gs));
          } catch (e) {
            return fail(e);
          }
          // A game whose steps take far too long is stopped, so the chat stays usable.
          me.slow = Date.now() - t0 > 100 ? me.slow + 1 : 0;
          if (me.slow > 30) return fail(new Error("too slow"));
          var score = num(gs && gs.score) || 0;
          if (gs && gs.over) {
            if (score > (Number(st.ui[key]) || 0)) st.ui[key] = String(score);
            st.results._game = { score: score, best: Number(st.ui[key]) || score };
            showHud();
            stopGame();
            over.hidden = false;
            over.querySelector("span").textContent = "Play again";
            var note = over.querySelector(".act-game-final");
            if (!note) { note = document.createElement("p"); note.className = "act-game-final"; over.insertBefore(note, over.firstChild); }
            note.textContent = "Game over · " + score;
            return;
          }
          showHud();
          me.raf = requestAnimationFrame(frame);
        };
        me.raf = requestAnimationFrame(frame);
      }
    }
    // Two soft notes, made in the page: no file to load. Browsers allow sound only after a tap.
    function chime() {
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        [660, 880].forEach(function (hz, i) {
          var o = audio.createOscillator();
          var g = audio.createGain();
          o.type = "sine";
          o.frequency.value = hz;
          var t0 = audio.currentTime + i * 0.12;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
          o.connect(g).connect(audio.destination);
          o.start(t0);
          o.stop(t0 + 0.4);
        });
      } catch {
        // No sound here: the screen says everything the sound does.
      }
    }

    el.addEventListener("click", async function (e) {
      var t = e.target.closest ? e.target.closest("[data-act-go],[data-act-call],[data-act-ui],[data-act-seek],[data-href],[data-ask],[data-act-confirm],[data-act-cancel],[data-act-mic]") : null;
      if (!t || !el.contains(t) || st.busy) return;
      if (t.hasAttribute("data-act-mic")) return t.getAttribute("data-act-mic") === "play" ? playBack() : listen();
      if (t.hasAttribute("data-act-seek")) {
        var media = el.querySelector("[data-act-media]");
        var frame = el.querySelector("[data-act-youtube] iframe");
        var embed = el.querySelector("[data-act-embed] iframe");
        var sec = Number(t.getAttribute("data-act-seek")) || 0;
        if (media) { media.currentTime = sec; media.play(); }
        else if (embed) embed.src = seekIn(embed.src, sec);
        else if (frame) frame.src = frame.src.replace(/[?&]start=\d+/, "").replace(/\?/, "?start=" + sec + "&");
        else { st.ui.play = "1"; draw(); var e2 = el.querySelector("[data-act-embed] iframe"); if (e2) e2.src = seekIn(e2.src, sec); var m = el.querySelector("[data-act-media]"); if (m) m.addEventListener("loadedmetadata", function () { m.currentTime = sec; }, { once: true }); }
        return;
      }
      if (t.hasAttribute("data-act-cancel")) { st.confirm = null; return draw(); }
      if (t.hasAttribute("data-act-confirm") && st.confirm) {
        var c = st.confirm;
        var sent = await call(c.tool, Object.assign({}, c.args, { confirmed: true }));
        st.confirm = null;
        if (sent && c.then) return go(c.then, true);
        return draw();
      }
      if (t.hasAttribute("data-act-ui")) {
        keepUi(t.getAttribute("data-act-ui"));
      }
      if (t.hasAttribute("data-href")) { if (opts.open) opts.open(t.getAttribute("data-href")); return; }
      if (t.hasAttribute("data-ask")) { if (opts.ask) opts.ask(t.getAttribute("data-ask")); return; }
      if (t.hasAttribute("data-act-call")) {
        var tool = t.getAttribute("data-act-call");
        var then = t.getAttribute("data-act-then");
        var args = {};
        try { args = JSON.parse(t.getAttribute("data-act-args") || "{}"); } catch { args = {}; }
        if (t.hasAttribute("data-act-form")) {
          var box = t.closest("[data-act-fields]") || el;
          [].forEach.call(box.querySelectorAll("input[name],textarea[name],select[name]"), function (i) {
            args[i.name] = i.type === "checkbox" ? i.checked : i.value.trim();
            st.ui["f_" + i.name] = i.value;
          });
        }
        if (t.hasAttribute("data-act-answers")) {
          args.answers = {};
          Object.keys(st.ui).forEach(function (k) { if (k.indexOf("a_") === 0) args.answers[k.slice(2)] = Number(st.ui[k]); });
        }
        st.busy = true;
        draw();
        var r = await call(tool, args);
        if (!r) return draw();
        if (r.confirm) { st.confirm = { tool: tool, args: args, then: then, summary: r.summary, to: r.to }; return draw(); }
        if (then) return go(then, true);
        return draw();
      }
      if (t.hasAttribute("data-act-go")) return go(t.getAttribute("data-act-go"), true);
      draw();
    });

    go(st.activity.start, false);
    return { state: st, go: go, draw: draw, front: front };
  }

  var api = { render: render, mount: mount, h: h, clean: clean, fill: fill, kinds: Object.keys(KINDS), seeded: seeded, shapesSvg: shapesSvg };
  root.BizPlugActivity = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
