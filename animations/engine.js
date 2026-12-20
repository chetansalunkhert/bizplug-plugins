// The animation engine: draws an animation.json at any moment. An animation is data, never code: layers of shapes,
// and for each thing that moves a track over time (ANIMATIONS.md). Nothing is loaded and nothing runs from the file.
//
//   BizPlugAnimation.svg(doc, seconds, { texts, name })   the picture at that moment, as an SVG string
//   BizPlugAnimation.frame(doc, seconds, { ... })         the same as a tree of shapes (the checker and to-layout.ts use it)
//   BizPlugAnimation.mount(el, doc, { ... })              plays it in a page: pauses out of view, stands still with
//                                                         reduced motion, and has a pause button when it loops
//
// svg and frame are pure: the same file, moment and texts always give the same picture, so a pull request, a
// picture and a customer's card all show the same thing. Randomness comes from the file's own seed.
(function (root) {
  "use strict";

  var TOKENS = { fg: 1, muted: 1, a1: 1, a2: 1, bg: 1, ink: 1, card: 1, card2: 1, line: 1 };
  var MAX_NODES = 600;

  function h(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function own(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }
  function num(v, or) {
    var n = Number(v);
    return isFinite(n) ? n : or || 0;
  }
  function r2(v) {
    return Math.round(num(v) * 100) / 100;
  }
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

  // ---- Easing ----

  function bounceOut(p) {
    if (p < 1 / 2.75) return 7.5625 * p * p;
    if (p < 2 / 2.75) return 7.5625 * (p -= 1.5 / 2.75) * p + 0.75;
    if (p < 2.5 / 2.75) return 7.5625 * (p -= 2.25 / 2.75) * p + 0.9375;
    return 7.5625 * (p -= 2.625 / 2.75) * p + 0.984375;
  }
  var EASE = {
    linear: function (p) { return p; },
    in: function (p) { return p * p * p; },
    out: function (p) { return 1 - Math.pow(1 - p, 3); },
    inOut: function (p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; },
    back: function (p) { return 1 + 2.70158 * Math.pow(p - 1, 3) + 1.70158 * Math.pow(p - 1, 2); },
    bounce: bounceOut,
    elastic: function (p) { return p === 0 || p === 1 ? p : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1; },
    hold: function (p) { return p < 1 ? 0 : 1; },
  };

  // How far a spring has come after t seconds, from 0 to 1 and past it (mass 1, solved exactly, so any moment can be drawn).
  function spring(t, stiffness, damping) {
    if (t <= 0) return 0;
    var w = Math.sqrt(stiffness);
    var z = damping / (2 * w);
    if (z < 1) {
      var wd = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w * t) * (1 + w * t);
  }

  // ---- Paths: absolute M, L, C, Q and Z, so two of them can be blended and one can be followed ----

  function parsePath(d) {
    var out = [];
    String(d || "").replace(/([MLCQZ])([^MLCQZ]*)/g, function (_, c, rest) {
      out.push([c].concat((rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number)));
      return "";
    });
    return out;
  }
  function pathText(p) {
    return p.map(function (c) { return c[0] + c.slice(1).map(r2).join(" "); }).join("");
  }
  function samePath(a, b) {
    return a.length === b.length && a.every(function (c, i) { return c[0] === b[i][0] && c.length === b[i].length; });
  }
  function blendPath(a, b, p) {
    var x = parsePath(a), y = parsePath(b);
    if (!samePath(x, y)) return p < 1 ? a : b;
    return pathText(x.map(function (c, i) { return [c[0]].concat(c.slice(1).map(function (v, j) { return v + (y[i][j + 1] - v) * p; })); }));
  }
  var walked = {};
  // Points along a path at even distances, kept so a path is measured once.
  function walkPath(d) {
    if (own(walked, d)) return walked[d];
    var pts = [], at = [0, 0], first = [0, 0];
    parsePath(d).forEach(function (c) {
      var k = c[0], v = c.slice(1), i, t, u;
      if (k === "M") { at = first = [num(v[0]), num(v[1])]; pts.push(at); }
      else if (k === "L" || k === "Z") {
        var to = k === "Z" ? first : [num(v[0]), num(v[1])];
        pts.push(to); at = to;
      } else {
        var p0 = at;
        for (i = 1; i <= 40; i++) {
          t = i / 40; u = 1 - t;
          pts.push(k === "C"
            ? [u * u * u * p0[0] + 3 * u * u * t * v[0] + 3 * u * t * t * v[2] + t * t * t * v[4], u * u * u * p0[1] + 3 * u * u * t * v[1] + 3 * u * t * t * v[3] + t * t * t * v[5]]
            : [u * u * p0[0] + 2 * u * t * v[0] + t * t * v[2], u * u * p0[1] + 2 * u * t * v[1] + t * t * v[3]]);
        }
        at = pts[pts.length - 1];
      }
    });
    var len = [0];
    for (var j = 1; j < pts.length; j++) len.push(len[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
    return (walked[d] = { pts: pts, len: len });
  }
  function onPath(d, p) {
    var w = walkPath(d), n = w.pts.length;
    if (n < 2) return { x: n ? w.pts[0][0] : 0, y: n ? w.pts[0][1] : 0, angle: 0 };
    var goal = Math.min(1, Math.max(0, p)) * w.len[n - 1], i = 1;
    while (i < n - 1 && w.len[i] < goal) i++;
    var a = w.pts[i - 1], b = w.pts[i], span = w.len[i] - w.len[i - 1] || 1, q = (goal - w.len[i - 1]) / span;
    return { x: a[0] + (b[0] - a[0]) * q, y: a[1] + (b[1] - a[1]) * q, angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
  }

  // ---- Tracks: a value over time ----

  // [[seconds, value, ease?], ...], { spring: [from, to], at }, or { wave: [low, high], every }.
  function valueAt(track, t) {
    if (!Array.isArray(track)) {
      if (track && track.spring) return track.spring[0] + (track.spring[1] - track.spring[0]) * spring(t - num(track.at), num(track.stiffness, 170), num(track.damping, 14));
      if (track && track.wave) return track.wave[0] + (track.wave[1] - track.wave[0]) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t / num(track.every, 1) + num(track.phase))));
      return track;
    }
    if (!track.length) return undefined;
    if (t <= track[0][0]) return track[0][1];
    for (var i = 1; i < track.length; i++) {
      if (t <= track[i][0]) {
        var a = track[i - 1], b = track[i];
        var p = EASE[own(EASE, b[2]) ? b[2] : "inOut"]((t - a[0]) / (b[0] - a[0] || 1));
        return typeof a[1] === "string" ? blendPath(a[1], b[1], p) : a[1] + (b[1] - a[1]) * p;
      }
    }
    return track[track.length - 1][1];
  }

  // ---- A layer at a moment ----

  function textOf(layer, o, share) {
    return String(layer.text || "").replace(/\{([a-z][a-z0-9_]*)\}/g, function (_, k) {
      var v = k === "name" ? o.name : own(o.texts, k) ? o.texts[k] : "";
      v = String(v === undefined || v === null ? "" : v);
      // `count` runs a number up: its share of the number in the text, with the number's own decimals and commas.
      if (share === undefined) return v;
      return v.replace(/\d[\d,]*(?:\.\d+)?/, function (n) {
        var dec = (n.split(".")[1] || "").length;
        var x = (Number(n.replace(/,/g, "")) * Math.min(1, Math.max(0, share))).toFixed(dec);
        return n.indexOf(",") < 0 ? x : x.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      });
    });
  }
  function build(layers, t, o, key) {
    var out = [];
    (layers || []).forEach(function (layer, li) {
      var rep = layer.repeat || {}, count = Math.max(1, Math.floor(num(rep.count, 1))), rand = seeded(num(rep.seed, 1) + li * 101);
      for (var i = 0; i < count; i++) {
        var more = { delay: 0 }, at = key + li + (count > 1 ? "_" + i : "");
        // The same order of draws for every copy, so a copy keeps its place from one moment to the next.
        Object.keys(rep.spread || {}).sort().forEach(function (k) { more[k] = rep.spread[k][0] + (rep.spread[k][1] - rep.spread[k][0]) * rand(); });
        if (o.left-- <= 0) return;
        var local = t - num(rep.every) * i - more.delay;
        if (rep.wrap) local = ((local % o.seconds) + o.seconds) % o.seconds;
        var v = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, draw: 1 }, k;
        for (k in layer) if (own(layer, k) && k !== "move" && k !== "layers" && k !== "repeat") v[k] = layer[k];
        for (k in layer.move || {}) if (own(layer.move, k)) v[k] = valueAt(layer.move[k], local);
        v.x = num(v.x) + num(rep.dx) * i; v.y = num(v.y) + num(rep.dy) * i;
        for (k in more) if (k !== "delay") v[k] = k === "scale" || k === "opacity" ? num(v[k], 1) * more[k] : num(v[k]) + more[k];
        if (Array.isArray(rep.colors) && rep.colors.length) v.fill = rep.colors[i % rep.colors.length];
        if (layer.follow) {
          var spot = onPath(layer.follow, num(v.along));
          v.x += spot.x; v.y += spot.y;
          if (layer.turn) v.rotate += spot.angle;
        }
        v.drawn = Boolean(layer.move && layer.move.draw);
        var n = { key: at, shape: layer.shape, v: v };
        if (layer.shape === "text") {
          n.text = textOf(layer, o, layer.move && layer.move.count ? num(v.count) : undefined);
          if (layer.move && layer.move.type) n.text = Array.from(n.text).slice(0, Math.round(Array.from(n.text).length * Math.min(1, Math.max(0, num(v.type))))).join("");
        }
        if (layer.shape === "group") n.layers = build(layer.layers, local, o, at + "-");
        out.push(n);
      }
    });
    return out;
  }
  function options(doc, opts) {
    opts = opts || {};
    var texts = {};
    Object.keys(doc.texts || {}).forEach(function (k) {
      var given = opts.texts && own(opts.texts, k) ? opts.texts[k] : undefined;
      texts[k] = String(given === undefined || given === null || given === "" ? doc.texts[k].value : given).slice(0, num(doc.texts[k].max, 40));
    });
    return { texts: texts, name: String(opts.name || "Your business").slice(0, 60), seconds: num(doc.seconds, 1), left: MAX_NODES };
  }
  /** Every shape at `t` seconds: { key, shape, v (its values), text?, layers? }. */
  function frame(doc, t, opts) {
    return build(doc.layers, t, options(doc, opts), "n");
  }

  // ---- Shapes as SVG ----

  function colour(c, defs) {
    if (Array.isArray(c)) {
      var a = colour(c[0], defs), b = colour(c[1], defs);
      if (a === "none" || b === "none") return "none";
      var id = defs.id + "-g" + (c.join("-").replace(/[^a-z0-9-]/gi, "") || "0");
      defs.all[id] = '<linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:' + a + '"/><stop offset="1" style="stop-color:' + b + '"/></linearGradient>';
      return "url(#" + id + ")";
    }
    c = String(c || "");
    if (own(TOKENS, c)) return "var(--" + c + ")";
    return /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c) ? c : "none";
  }
  function transform(v) {
    var s = "translate(" + r2(v.x) + " " + r2(v.y) + ")";
    if (r2(v.rotate)) s += " rotate(" + r2(v.rotate) + ")";
    var sx = v.scaleX === undefined ? num(v.scale, 1) : num(v.scale, 1) * num(v.scaleX, 1);
    var sy = v.scaleY === undefined ? num(v.scale, 1) : num(v.scale, 1) * num(v.scaleY, 1);
    if (r2(sx) !== 1 || r2(sy) !== 1) s += " scale(" + Math.round(sx * 1000) / 1000 + (sx === sy ? "" : " " + Math.round(sy * 1000) / 1000) + ")";
    return s;
  }
  function draw(nodes, defs, mark) {
    return nodes.map(function (n) {
      var v = n.v, op = Math.min(1, Math.max(0, num(v.opacity, 1)));
      // Nothing to see. to-layout.ts (mark) needs every shape, because it may show at another moment.
      if (!mark && op <= 0) return "";
      var a = ' transform="' + transform(v) + '"' + (op < 1 ? ' opacity="' + Math.round(op * 1000) / 1000 + '"' : "") + (mark ? mark(n) : "");
      if (n.shape === "group") return "<g" + a + ">" + draw(n.layers, defs, mark) + "</g>";
      // Both are always said: the card gives every svg an outline for its icons, which a shape would take over.
      var fill = v.fill === undefined ? (v.stroke === undefined ? "fg" : "none") : v.fill;
      a += ' style="fill:' + colour(fill, defs) + (v.stroke !== undefined ? ";stroke:" + colour(v.stroke, defs) + ";stroke-width:" + r2(num(v.width, 2)) + ";stroke-linecap:round;stroke-linejoin:round" : ";stroke:none") + '"';
      // `draw` from 0 to 1 is how much of the line is there.
      if (n.shape !== "text" && (mark || num(v.draw, 1) < 1) && v.stroke !== undefined && (mark ? v.drawn : true)) a += ' pathLength="1" stroke-dasharray="1.001 1.001" stroke-dashoffset="' + Math.round((1 - Math.min(1, Math.max(0, num(v.draw, 1)))) * 1000) / 1000 + '"' + (num(v.draw, 1) <= 0 && !mark ? ' visibility="hidden"' : "");
      if (n.shape === "rect") return "<rect" + a + ' x="' + r2(-num(v.w) / 2) + '" y="' + r2(-num(v.h) / 2) + '" width="' + Math.max(0, r2(v.w)) + '" height="' + Math.max(0, r2(v.h)) + '" rx="' + Math.max(0, r2(v.radius)) + '"/>';
      if (n.shape === "circle") return "<circle" + a + ' r="' + Math.max(0, r2(v.r)) + '"/>';
      if (n.shape === "path") return "<path" + a + ' d="' + pathText(parsePath(v.d)) + '"/>';
      if (n.shape === "text") return "<text" + a + ' text-anchor="' + ({ left: "start", right: "end" }[v.align] || "middle") + '" dominant-baseline="middle" font-size="' + r2(num(v.size, 20)) + '" font-weight="' + (v.bold === false ? 500 : 700) + '" font-family="ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif">' + h(n.text) + "</text>";
      return "";
    }).join("");
  }
  /** An SVG string. `opts.id` keeps two animations on one page apart; `opts.mark(node)` adds attributes (to-layout.ts). */
  function svg(doc, t, opts) {
    opts = opts || {};
    var defs = { id: "ani-" + String(opts.id || doc.id || "x").replace(/[^a-z0-9-]/gi, ""), all: {} };
    var body = draw(frame(doc, t, opts), defs, opts.mark);
    var d = Object.keys(defs.all).map(function (k) { return defs.all[k]; }).join("");
    var alt = textOf({ text: doc.alt }, options(doc, opts));
    return '<svg viewBox="0 0 ' + r2(doc.width) + " " + r2(doc.height) + '" role="img" aria-label="' + h(alt) + '" style="display:block;width:100%;height:auto;overflow:hidden">' + (d ? "<defs>" + d + "</defs>" : "") + body + "</svg>";
  }

  // ---- In the browser ----

  function mount(el, doc, opts) {
    opts = opts || {};
    var quiet = opts.still !== undefined ? Boolean(opts.still) : Boolean(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var at = quiet ? num(doc.still) : 0, last = 0, raf = 0, seen = true, paused = quiet, over = false, gone = false;
    var stage = document.createElement("div"), btn = null;
    el.textContent = "";
    el.style.position = "relative";
    el.appendChild(stage);
    function paint() { stage.innerHTML = svg(doc, at, opts); }
    function stop() { if (raf) root.cancelAnimationFrame(raf); raf = 0; last = 0; }
    function go() { if (!raf && !gone && !paused && !over && seen && !document.hidden) raf = root.requestAnimationFrame(step); }
    function step(now) {
      raf = 0;
      // A long gap (another tab, a busy phone) continues where it was instead of jumping.
      if (last) at += Math.min(0.1, (now - last) / 1000) * num(opts.speed, 1);
      last = now;
      if (at >= doc.seconds) { if (doc.loop) at %= doc.seconds; else { at = doc.seconds; over = true; } }
      paint();
      if (over) { last = 0; if (opts.done) opts.done(); } else go();
    }
    function label() { if (btn) { btn.textContent = paused ? "\u25B6" : "\u275A\u275A"; btn.setAttribute("aria-label", paused ? "Play the animation" : "Pause the animation"); } }
    // Motion that goes on longer than five seconds needs a way to stop it (WCAG 2.2.2); a loop goes on for ever.
    if (doc.loop && opts.controls !== false) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.style.cssText = "position:absolute;right:8px;bottom:8px;width:40px;height:40px;border:0;border-radius:20px;background:var(--card2);color:var(--fg);font-size:11px;cursor:pointer;opacity:.75";
      btn.onclick = function () { if (paused) api.play(); else api.pause(); };
      el.appendChild(btn);
    }
    var io = root.IntersectionObserver ? new root.IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen) go(); else stop(); }) : null;
    if (io) io.observe(el);
    function vis() { if (document.hidden) stop(); else go(); }
    document.addEventListener("visibilitychange", vis);
    var api = {
      play: function () { paused = false; if (over) { over = false; at = 0; } label(); go(); },
      pause: function () { paused = true; stop(); label(); },
      seek: function (s) { at = Math.min(doc.seconds, Math.max(0, num(s))); over = false; paint(); },
      time: function () { return at; },
      destroy: function () { gone = true; stop(); if (io) io.disconnect(); document.removeEventListener("visibilitychange", vis); el.textContent = ""; },
    };
    label(); paint(); go();
    return api;
  }

  root.BizPlugAnimation = { svg: svg, frame: frame, mount: mount, valueAt: valueAt, parsePath: parsePath, samePath: samePath, transform: transform, EASE: Object.keys(EASE), TOKENS: Object.keys(TOKENS), MAX_NODES: MAX_NODES };
})(typeof globalThis !== "undefined" ? globalThis : this);
