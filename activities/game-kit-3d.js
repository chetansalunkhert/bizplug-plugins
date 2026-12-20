// GamezPlug's game kit 2.6, synced from msg2ai/gamezplug framework/kit.js at 3de46316dd2b6b3ff535a9c01fc40f7743b44041 (MIT). A 3D game gets it as ctx.kit (plugin 0.163.0). Do not edit here: change it in GamezPlug and sync again (pnpm games:sync --kit).
// The game kit: small pure helpers every game gets as `ctx.kit`. Nothing here touches the page, a timer, the clock or
// the network, so a game that uses the kit stays a pure function the checker can replay. The runtime (runtime.js) and
// the checker (check.ts) both load this file, so a game sees the same kit in the card, in the browser and in CI.
(function (root) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  /** Whether two boxes { x, y, w, h } overlap. */
  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  /** Whether a circle touches a box. */
  function circleBox(cx, cy, r, b) {
    var nx = clamp(cx, b.x, b.x + b.w);
    var ny = clamp(cy, b.y, b.y + b.h);
    return dist(cx, cy, nx, ny) <= r;
  }
  /** A grid of `w` by `h` cells, each `fill` (rows first: grid[y][x]). */
  function grid(w, h, fill) {
    var out = [];
    for (var y = 0; y < h; y++) {
      var row = [];
      for (var x = 0; x < w; x++) row.push(fill);
      out.push(row);
    }
    return out;
  }
  /** A whole number from lo to hi (both included), from the runtime's rand. */
  function int(rand, lo, hi) {
    return lo + Math.floor(rand() * (hi - lo + 1));
  }
  function pick(rand, list) {
    return list[Math.floor(rand() * list.length)];
  }
  /** A shuffled copy of the list (Fisher-Yates), from the runtime's rand. */
  function shuffle(rand, list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  }
  /** Steps in a number of seconds: a step is 1/60 of a second. */
  function steps(seconds) {
    return Math.round(seconds * 60);
  }
  /** A countdown kept in the state: timer(s, "t", 30) starts it, tick(s, "t") counts it down and says when it ran out. */
  function timer(state, key, seconds) {
    state[key] = steps(seconds);
    return state;
  }
  function tick(state, key) {
    if (state[key] > 0) state[key]--;
    return state[key] === 0;
  }
  /** The seconds left on a countdown, for the HUD: state.time = kit.secondsLeft(state, "t"). */
  function secondsLeft(state, key) {
    return Math.ceil((state[key] || 0) / 60);
  }

  // Shapes, as draw(state) returns them. These only build the lists; the runtime paints them.
  var shape = {
    rect: function (x, y, w, h, colour, radius) {
      return radius ? ["rect", x, y, w, h, colour, radius] : ["rect", x, y, w, h, colour];
    },
    circle: function (x, y, r, colour) {
      return ["circle", x, y, r, colour];
    },
    /** A soft light: the colour at its heart fading to nothing at r. `strength` is 0 to 1. */
    glow: function (x, y, r, colour, strength) {
      return ["glow", x, y, r, colour, strength === undefined ? 1 : strength];
    },
    /** A rect that fades from one colour at the top to another at the bottom. */
    grad: function (x, y, w, h, top, bottom, radius) {
      return radius ? ["grad", x, y, w, h, top, bottom, radius] : ["grad", x, y, w, h, top, bottom];
    },
    /**
     * A picture from the game's art folder, by its file name without the ending. `alpha` is 0 to 1. With a `part`
     * ({ x, y, w, h } in the picture's own pixels) only that piece is drawn: a frame of a sprite sheet.
     */
    image: function (name, x, y, w, h, alpha, part) {
      var out = ["image", String(name), x, y, w, h, alpha === undefined ? 1 : alpha];
      return part ? out.concat([part.x, part.y, part.w, part.h]) : out;
    },
    line: function (x1, y1, x2, y2, colour, width) {
      return ["line", x1, y1, x2, y2, colour, width || 1];
    },
    poly: function (colour, points) {
      return ["poly", colour].concat(points);
    },
    text: function (x, y, text, colour, size, align) {
      return ["text", x, y, String(text), colour, size || 10, align || "center"];
    },
    /** A bar that fills from the left: a track and a fill, `t` from 0 to 1. */
    bar: function (x, y, w, h, t, colour, track) {
      return [
        ["rect", x, y, w, h, track || "line", h / 2],
        ["rect", x, y, Math.max(0, Math.min(1, t)) * w, h, colour || "a1", h / 2],
      ];
    },
    /** A panel with a line of text in the middle: a message on the board. */
    banner: function (x, y, w, h, text, fill, ink, size) {
      return [
        ["rect", x, y, w, h, fill || "card", 6],
        ["text", x + w / 2, y + h / 2, String(text), ink || "fg", size || 12],
      ];
    },
  };

  // ---- 3D: a small software renderer that turns a scene into "poly" shapes ----
  //
  // A 3D game still returns shapes from draw(state): kit.d3.render(camera, meshes) projects the meshes, drops the faces
  // that look away, clips what is behind the camera, shades each face by a light and fades it into fog, and returns
  // the faces as "poly" shapes painted from far to near. It is pure arithmetic, so it runs the same in the card, the
  // browser and the checker. Axes: x to the right, y up, z away from the camera when its yaw is 0.

  var D3_MAX_FACES = 3000;
  var LIGHT = norm([-0.45, 0.8, -0.4]);

  function norm(v) {
    var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function rgb(c) {
    c = String(c || "");
    if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return null;
    if (c.length === 4) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  }
  function hex(r, g, b) {
    var p = function (v) {
      v = Math.round(clamp(v, 0, 255)).toString(16);
      return v.length < 2 ? "0" + v : v;
    };
    return "#" + p(r) + p(g) + p(b);
  }
  /** A hex colour made lighter (t > 0) or darker (t < 0), t from -1 to 1. Theme colour names come back unchanged. */
  function tint(c, t) {
    var v = rgb(c);
    if (!v) return c;
    var to = t > 0 ? 255 : 0;
    t = Math.abs(clamp(t, -1, 1));
    return hex(lerp(v[0], to, t), lerp(v[1], to, t), lerp(v[2], to, t));
  }
  /** A colour between two hex colours, t from 0 to 1. */
  function mix(a, b, t) {
    var x = rgb(a);
    var y = rgb(b);
    if (!x || !y) return t < 0.5 ? a : b;
    t = clamp(t, 0, 1);
    return hex(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t));
  }

  /** Points moved by an object's options: scale, roll (about z), pitch (about x), yaw (about y), then x, y, z. */
  function place(points, o) {
    o = o || {};
    var s = o.scale === undefined ? 1 : Number(o.scale);
    var cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0);
    var cp = Math.cos(o.pitch || 0), sp = Math.sin(o.pitch || 0);
    var cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0);
    var out = [];
    for (var i = 0; i < points.length; i++) {
      var x = points[i][0] * s, y = points[i][1] * s, z = points[i][2] * s, t;
      t = x * cr - y * sr; y = x * sr + y * cr; x = t;
      t = y * cp - z * sp; z = y * sp + z * cp; y = t;
      t = x * cy + z * sy; z = -x * sy + z * cy; x = t;
      out.push([x + (o.x || 0), y + (o.y || 0), z + (o.z || 0)]);
    }
    return out;
  }
  /**
   * A mesh: points [[x, y, z], ...] around its own centre, faces [[i, j, k, ...], ...] (indexes into points), a colour
   * or one colour per face (o.colours). Options: x, y, z (where it is), yaw, pitch, roll, scale; twoSided: true to show
   * both sides of every face (flat things); convex: true when the mesh is a convex solid (its faces then face out on
   * their own, whatever order their points are in).
   */
  function mesh(points, faces, colour, o) {
    o = o || {};
    return { p: place(points, o), f: faces, c: colour, fc: o.colours || null, two: Boolean(o.twoSided), convex: Boolean(o.convex), at: [o.x || 0, o.y || 0, o.z || 0] };
  }
  var BOX_P = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
  var BOX_F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
  /** A box w wide, h high and d deep, centred on x, y, z. */
  function box(x, y, z, w, h, d, colour, o) {
    var pts = BOX_P.map(function (p) {
      return [p[0] * w / 2, p[1] * h / 2, p[2] * d / 2];
    });
    return mesh(pts, BOX_F, colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** A pyramid with a w by d base and its tip h above, centred on x, y, z. */
  function pyramid(x, y, z, w, h, d, colour, o) {
    var pts = [[-w / 2, -h / 2, -d / 2], [w / 2, -h / 2, -d / 2], [w / 2, -h / 2, d / 2], [-w / 2, -h / 2, d / 2], [0, h / 2, 0]];
    return mesh(pts, [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** An upright cylinder (or a cone, with o.top a smaller radius), radius r and height h, centred on x, y, z. */
  function cylinder(x, y, z, r, h, colour, o) {
    o = o || {};
    var n = clamp(Math.round(o.sides || 10), 3, 32);
    var rt = o.top === undefined ? r : Number(o.top);
    var pts = [];
    var faces = [];
    var low = [];
    var high = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2;
      pts.push([Math.cos(a) * r, -h / 2, Math.sin(a) * r]);
      pts.push([Math.cos(a) * rt, h / 2, Math.sin(a) * rt]);
      low.push(2 * i);
      high.push(2 * i + 1);
      var j = (i + 1) % n;
      faces.push([2 * i, 2 * j, 2 * j + 1, 2 * i + 1]);
    }
    faces.push(low);
    if (rt > 0) faces.push(high);
    return mesh(pts, faces, colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** A ball of radius r centred on x, y, z; o.detail 1 to 4 sets how round it is. */
  function sphere(x, y, z, r, colour, o) {
    o = o || {};
    var d = clamp(Math.round(o.detail || 2), 1, 4);
    var rings = 2 + 2 * d;
    var segs = 4 + 4 * d;
    var pts = [];
    var faces = [];
    for (var i = 0; i <= rings; i++) {
      var v = (i / rings) * Math.PI;
      for (var j = 0; j < segs; j++) {
        var u = (j / segs) * Math.PI * 2;
        pts.push([Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r, Math.sin(v) * Math.sin(u) * r]);
      }
    }
    for (i = 0; i < rings; i++) {
      for (j = 0; j < segs; j++) {
        var a = i * segs + j;
        var b = i * segs + ((j + 1) % segs);
        if (i === 0) faces.push([a + segs, b + segs, a]);
        else if (i === rings - 1) faces.push([a, b, a + segs]);
        else faces.push([a, b, b + segs, a + segs]);
      }
    }
    return mesh(pts, faces, colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** A flat w by d rectangle lying on the ground plane at height y, centred on x, z; seen from both sides. */
  function plane(x, y, z, w, d, colour, o) {
    var pts = [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]];
    return mesh(pts, [[0, 1, 2, 3]], colour, extend(o, { x: x, y: y, z: z, twoSided: true }));
  }
  /** A ring standing upright and facing the camera's way (a hoop to fly through): radius r, tube thickness t. */
  function ring(x, y, z, r, t, colour, o) {
    o = o || {};
    var n = clamp(Math.round(o.sides || 12), 6, 32);
    var pts = [];
    var faces = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2;
      var c = Math.cos(a), s = Math.sin(a);
      pts.push([c * (r - t / 2), s * (r - t / 2), -t / 2], [c * (r + t / 2), s * (r + t / 2), -t / 2], [c * (r + t / 2), s * (r + t / 2), t / 2], [c * (r - t / 2), s * (r - t / 2), t / 2]);
    }
    for (i = 0; i < n; i++) {
      var p = 4 * i, q = 4 * ((i + 1) % n);
      faces.push([p, q, q + 1, p + 1], [p + 1, q + 1, q + 2, p + 2], [p + 2, q + 2, q + 3, p + 3], [p + 3, q + 3, q, p]);
    }
    return mesh(pts, faces, colour, extend(o, { x: x, y: y, z: z, twoSided: true }));
  }
  function extend(a, b) {
    var out = {};
    var k;
    for (k in a || {}) if (Object.hasOwn(a, k)) out[k] = a[k];
    for (k in b) if (out[k] === undefined) out[k] = b[k];
    return out;
  }

  /**
   * A camera at x, y, z, turned by yaw (to the right) and pitch (up), with a field of view in degrees, looking at a
   * board of width by height. near and far bound what it sees.
   */
  function camera(o) {
    o = o || {};
    return {
      x: o.x || 0, y: o.y || 0, z: o.z || 0, yaw: o.yaw || 0, pitch: o.pitch || 0,
      fov: clamp(Number(o.fov) || 70, 20, 140), near: Math.max(0.01, Number(o.near) || 0.1), far: Number(o.far) || 100,
      width: Number(o.width) || 240, height: Number(o.height) || 320,
    };
  }
  function viewOf(cam) {
    return { cy: Math.cos(cam.yaw), sy: Math.sin(cam.yaw), cp: Math.cos(cam.pitch), sp: Math.sin(cam.pitch), f: cam.height / 2 / Math.tan((cam.fov * Math.PI) / 360) };
  }
  function toView(cam, v, p) {
    var x = p[0] - cam.x, y = p[1] - cam.y, z = p[2] - cam.z;
    var x1 = x * v.cy - z * v.sy;
    var z1 = x * v.sy + z * v.cy;
    return [x1, y * v.cp - z1 * v.sp, y * v.sp + z1 * v.cp];
  }
  function rot(v, n) {
    var x1 = n[0] * v.cy - n[2] * v.sy;
    var z1 = n[0] * v.sy + n[2] * v.cy;
    return [x1, n[1] * v.cp - z1 * v.sp, n[1] * v.sp + z1 * v.cp];
  }
  /** Where a point in the world lands on the board: [x, y, depth], or null when it is behind the camera. */
  function project(cam, x, y, z) {
    var v = viewOf(cam);
    var q = toView(cam, v, [x, y, z]);
    if (q[2] < cam.near) return null;
    return [cam.width / 2 + (q[0] * v.f) / q[2], cam.height / 2 - (q[1] * v.f) / q[2], q[2]];
  }
  function r1(n) {
    return Math.round(n * 10) / 10;
  }

  /**
   * The meshes, seen by the camera, as "poly" shapes from far to near. Options: light ([x, y, z], the way light comes
   * from), ambient (0 to 1, how bright a face in shadow is), fog (a hex colour things fade into), fogStart and fogEnd
   * (distances), maxFaces. Shading and fog work on hex colours; a theme colour name is painted as it is.
   */
  function render(cam, meshes, o) {
    o = o || {};
    var v = viewOf(cam);
    var light = o.light ? norm(o.light) : LIGHT;
    var amb = o.ambient === undefined ? 0.45 : clamp(Number(o.ambient), 0, 1);
    var fogEnd = o.fogEnd === undefined ? cam.far : Number(o.fogEnd);
    var fogStart = o.fogStart === undefined ? fogEnd * 0.5 : Number(o.fogStart);
    var max = Math.min(D3_MAX_FACES, Number(o.maxFaces) || D3_MAX_FACES);
    var faces = [];
    var list = [];
    (Array.isArray(meshes) ? meshes : [meshes]).forEach(function add(m) {
      if (Array.isArray(m)) return m.forEach(add);
      if (m && m.p && m.f) list.push(m);
    });
    for (var mi = 0; mi < list.length && faces.length < max; mi++) {
      var m = list[mi];
      var vp = m.p.map(function (p) {
        return toView(cam, v, p);
      });
      for (var fi = 0; fi < m.f.length && faces.length < max; fi++) {
        var idx = m.f[fi];
        if (!idx || idx.length < 3) continue;
        var a = m.p[idx[0]], b = m.p[idx[1]], c = m.p[idx[2]];
        if (!a || !b || !c) continue;
        var n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
        if (m.convex) {
          var cx = 0, cy = 0, cz = 0;
          for (var k = 0; k < idx.length; k++) {
            cx += m.p[idx[k]][0];
            cy += m.p[idx[k]][1];
            cz += m.p[idx[k]][2];
          }
          if (n[0] * (cx / idx.length - m.at[0]) + n[1] * (cy / idx.length - m.at[1]) + n[2] * (cz / idx.length - m.at[2]) < 0) n = [-n[0], -n[1], -n[2]];
        }
        var va = vp[idx[0]];
        var nv = rot(v, n);
        var facing = nv[0] * va[0] + nv[1] * va[1] + nv[2] * va[2] < 0;
        if (!facing && !m.two) continue;
        // Clip the face to what is in front of the near plane.
        var poly = [];
        for (k = 0; k < idx.length; k++) {
          var p = vp[idx[k]], q = vp[idx[(k + 1) % idx.length]];
          if (!p || !q) continue;
          if (p[2] >= cam.near) poly.push(p);
          if (p[2] >= cam.near !== q[2] >= cam.near) {
            var t = (cam.near - p[2]) / (q[2] - p[2]);
            poly.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, cam.near]);
          }
        }
        if (poly.length < 3) continue;
        var depth = 0, nearest = Infinity;
        for (k = 0; k < poly.length; k++) {
          depth += poly[k][2];
          nearest = Math.min(nearest, poly[k][2]);
        }
        depth /= poly.length;
        if (nearest > cam.far) continue;
        var lit = n[0] * light[0] + n[1] * light[1] + n[2] * light[2];
        if (m.two && !facing) lit = -lit;
        var shade = amb + (1 - amb) * Math.max(0, lit);
        var col = (m.fc && m.fc[fi]) || m.c;
        var rc = rgb(col);
        if (rc) {
          col = hex(rc[0] * shade, rc[1] * shade, rc[2] * shade);
          if (o.fog && fogEnd > fogStart) col = mix(col, o.fog, (depth - fogStart) / (fogEnd - fogStart));
        }
        var pts = ["poly", col];
        for (k = 0; k < poly.length; k++) pts.push(r1(cam.width / 2 + (poly[k][0] * v.f) / poly[k][2]), r1(cam.height / 2 - (poly[k][1] * v.f) / poly[k][2]));
        faces.push({ d: depth, s: pts });
      }
    }
    faces.sort(function (x, y) {
      return y.d - x.d;
    });
    return faces.map(function (f) {
      return f.s;
    });
  }

  var d3 = Object.freeze({
    camera: camera,
    render: render,
    project: project,
    mesh: mesh,
    box: box,
    pyramid: pyramid,
    cylinder: cylinder,
    sphere: sphere,
    plane: plane,
    ring: ring,
    tint: tint,
    mix: mix,
    maxFaces: D3_MAX_FACES,
  });

  // ---- 3D by WebGL: a scene described the way Three.js describes one, as plain data ----
  //
  // kit.three is not the Three.js library, and a game never calls WebGL. It borrows that library's words (geometry,
  // material, mesh, light, camera) and hands the runtime one shape, ["three", x, y, w, h, frame], whose frame holds
  // numbers, colours and picture names and nothing else. The runtime draws it with WebGL, with shaders of its own:
  // light worked out for every pixel, shine, pictures on surfaces, fog, a depth buffer and the sun's shadows. Where
  // there is no WebGL (and for the still frame before Play), kit.three.shapes(view) gives the same scene as flat
  // "poly" shapes, and the runtime paints those. Axes are those of kit.d3: x to the right, y up, z away from the
  // camera when its yaw is 0. A face's points go the way a clock's hands do, seen from outside.

  var T_MAX_TRIS = 20000;
  var T_MAX_MESHES = 500;
  var T_MAX_POINTS = 65535;
  var T_MAX_LAMPS = 4;
  var T_MAX_VIEWS = 2;
  var T_FLAT = 5000;
  var T_TOKENS = { fg: 1, muted: 1, a1: 1, a2: 1, bg: 1, ink: 1, card: 1, card2: 1, line: 1 };
  var T_SUN = norm([-0.45, 0.8, -0.4]);

  function tNum(v, dflt) {
    v = Number(v);
    return isFinite(v) ? v : dflt;
  }
  function tColour(c, dflt) {
    return typeof c === "string" && (T_TOKENS[c] === 1 || rgb(c)) ? c : dflt;
  }
  function tSize(v, dflt) {
    return clamp(tNum(v, dflt), 0.0001, 100000);
  }

  function geo(p, n, uv, i, c) {
    var r = 0;
    for (var k = 0; k < p.length; k += 3) r = Math.max(r, p[k] * p[k] + p[k + 1] * p[k + 1] + p[k + 2] * p[k + 2]);
    return { kind: "geometry", p: p, n: n, uv: uv, i: i, c: c || null, r: Math.sqrt(r) };
  }
  /** Collects a geometry's points and triangles; a triangle is turned to face the way its points' normals do. */
  function geoBuilder() {
    var p = [], n = [], uv = [], i = [];
    return {
      p: p,
      point: function (x, y, z, nx, ny, nz, u, v) {
        p.push(x, y, z);
        n.push(nx, ny, nz);
        uv.push(u, v);
        return p.length / 3 - 1;
      },
      tri: function (a, b, c) {
        var ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
        var vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
        var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        if (cx * cx + cy * cy + cz * cz < 1e-18) return;
        var d = cx * (n[a * 3] + n[b * 3] + n[c * 3]) + cy * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) + cz * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]);
        if (d < 0) i.push(a, c, b);
        else i.push(a, b, c);
      },
      done: function () {
        return geo(p, n, uv, i, null);
      },
    };
  }
  // The same sizes give back the same geometry, so a game may ask for one inside draw and the runtime still keeps
  // one copy of it on the graphics card.
  var geoMemo = {};
  var geoMemoN = 0;
  function memo(key, make) {
    if (Object.hasOwn(geoMemo, key)) return geoMemo[key];
    if (geoMemoN >= 256) {
      geoMemo = {};
      geoMemoN = 0;
    }
    geoMemoN++;
    return (geoMemo[key] = make());
  }
  /** A flat rectangle facing along n, its picture upright along v: `dist` from the centre, hu by hv half sizes. */
  function quad(b, n, v, dist, hu, hv, cols, rows) {
    var u = cross(n, v);
    var first = b.p.length / 3;
    for (var r = 0; r <= rows; r++) {
      for (var c = 0; c <= cols; c++) {
        var s = (c / cols) * 2 - 1, t = (r / rows) * 2 - 1;
        b.point(n[0] * dist + u[0] * hu * s + v[0] * hv * t, n[1] * dist + u[1] * hu * s + v[1] * hv * t, n[2] * dist + u[2] * hu * s + v[2] * hv * t, n[0], n[1], n[2], c / cols, r / rows);
      }
    }
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        var a = first + r * (cols + 1) + c;
        b.tri(a, a + 1, a + cols + 2);
        b.tri(a, a + cols + 2, a + cols + 1);
      }
    }
  }
  /** A box geometry, w wide, h high and d deep, around its own centre. */
  function threeBox(w, h, d) {
    w = tSize(w, 1);
    h = tSize(h, w);
    d = tSize(d, w);
    return memo("box:" + w + ":" + h + ":" + d, function () {
      var b = geoBuilder();
      quad(b, [1, 0, 0], [0, 1, 0], w / 2, d / 2, h / 2, 1, 1);
      quad(b, [-1, 0, 0], [0, 1, 0], w / 2, d / 2, h / 2, 1, 1);
      quad(b, [0, 1, 0], [0, 0, 1], h / 2, w / 2, d / 2, 1, 1);
      quad(b, [0, -1, 0], [0, 0, 1], h / 2, w / 2, d / 2, 1, 1);
      quad(b, [0, 0, 1], [0, 1, 0], d / 2, w / 2, h / 2, 1, 1);
      quad(b, [0, 0, -1], [0, 1, 0], d / 2, w / 2, h / 2, 1, 1);
      return b.done();
    });
  }
  /** A flat w by d rectangle lying on the ground and facing up; o.cols and o.rows cut it into smaller squares. */
  function threePlane(w, d, o) {
    o = o || {};
    w = tSize(w, 1);
    d = tSize(d, w);
    var cols = clamp(Math.round(tNum(o.cols, 1)), 1, 64), rows = clamp(Math.round(tNum(o.rows, 1)), 1, 64);
    return memo("plane:" + w + ":" + d + ":" + cols + ":" + rows, function () {
      var b = geoBuilder();
      quad(b, [0, 1, 0], [0, 0, 1], 0, w / 2, d / 2, cols, rows);
      return b.done();
    });
  }
  /** A ball of radius r; detail 1 to 5 sets how round it is (3 when left out). */
  function threeSphere(r, detail) {
    r = tSize(r, 1);
    var dt = clamp(Math.round(tNum(detail, 3)), 1, 5);
    return memo("sphere:" + r + ":" + dt, function () {
      var rings = [0, 6, 10, 16, 24, 32][dt], segs = [0, 10, 16, 24, 36, 48][dt];
      var b = geoBuilder();
      for (var i = 0; i <= rings; i++) {
        var v = (i / rings) * Math.PI;
        for (var j = 0; j <= segs; j++) {
          // A picture's middle lands on the front (the side towards a camera that has not turned), its seam behind.
          var u = (j / segs) * Math.PI * 2 + Math.PI / 2;
          var x = Math.sin(v) * Math.cos(u), y = Math.cos(v), z = Math.sin(v) * Math.sin(u);
          b.point(x * r, y * r, z * r, x, y, z, j / segs, 1 - i / rings);
        }
      }
      for (i = 0; i < rings; i++) {
        for (j = 0; j < segs; j++) {
          var a = i * (segs + 1) + j;
          b.tri(a, a + 1, a + segs + 2);
          b.tri(a, a + segs + 2, a + segs + 1);
        }
      }
      return b.done();
    });
  }
  /**
   * An upright cylinder of radius r and height h. Options: top (the radius at the top: 0 makes a cone), sides (how
   * many, 20 when left out) and open: true to leave the two ends off.
   */
  function threeCylinder(r, h, o) {
    o = o || {};
    r = tSize(r, 1);
    h = tSize(h, 1);
    var rt = clamp(tNum(o.top, r), 0, 100000);
    var sides = clamp(Math.round(tNum(o.sides, 20)), 3, 64);
    var open = o.open === true;
    return memo("cyl:" + r + ":" + h + ":" + rt + ":" + sides + ":" + open, function () {
      var b = geoBuilder();
      var slope = (r - rt) / h;
      var l = Math.sqrt(1 + slope * slope);
      for (var j = 0; j <= sides; j++) {
        var a = (j / sides) * Math.PI * 2 + Math.PI / 2;
        var c = Math.cos(a), s = Math.sin(a);
        b.point(c * r, -h / 2, s * r, c / l, slope / l, s / l, j / sides, 0);
        b.point(c * rt, h / 2, s * rt, c / l, slope / l, s / l, j / sides, 1);
      }
      for (j = 0; j < sides; j++) {
        b.tri(2 * j, 2 * j + 1, 2 * j + 3);
        b.tri(2 * j, 2 * j + 3, 2 * j + 2);
      }
      var cap = function (y, rad, ny) {
        var mid = b.point(0, y, 0, 0, ny, 0, 0.5, 0.5);
        for (var k = 0; k <= sides; k++) {
          var t = (k / sides) * Math.PI * 2;
          b.point(Math.cos(t) * rad, y, Math.sin(t) * rad, 0, ny, 0, 0.5 + Math.cos(t) / 2, 0.5 + Math.sin(t) / 2);
        }
        for (k = 0; k < sides; k++) b.tri(mid, mid + 1 + k, mid + 2 + k);
      };
      if (!open) {
        cap(-h / 2, r, -1);
        if (rt > 0) cap(h / 2, rt, 1);
      }
      return b.done();
    });
  }
  /** A cone of radius r and height h, its tip up. */
  function threeCone(r, h, sides) {
    return threeCylinder(r, h, { top: 0, sides: sides });
  }
  /**
   * A ring like a hoop, standing upright and facing the camera's way: radius r to the middle of its tube, the tube
   * `tube` thick. Options: around (pieces round the ring, 24) and sides (pieces round the tube, 12).
   */
  function threeTorus(r, tube, o) {
    o = o || {};
    r = tSize(r, 1);
    tube = tSize(tube, r / 4);
    var around = clamp(Math.round(tNum(o.around, 24)), 3, 64), sides = clamp(Math.round(tNum(o.sides, 12)), 3, 32);
    return memo("torus:" + r + ":" + tube + ":" + around + ":" + sides, function () {
      var b = geoBuilder();
      for (var i = 0; i <= around; i++) {
        var a = (i / around) * Math.PI * 2;
        for (var j = 0; j <= sides; j++) {
          var t = (j / sides) * Math.PI * 2;
          var nx = Math.cos(t) * Math.cos(a), ny = Math.cos(t) * Math.sin(a), nz = Math.sin(t);
          b.point((r + tube * Math.cos(t)) * Math.cos(a), (r + tube * Math.cos(t)) * Math.sin(a), tube * nz, nx, ny, nz, i / around, j / sides);
        }
      }
      for (i = 0; i < around; i++) {
        for (j = 0; j < sides; j++) {
          var q = i * (sides + 1) + j;
          b.tri(q, q + 1, q + sides + 2);
          b.tri(q, q + sides + 2, q + sides + 1);
        }
      }
      return b.done();
    });
  }
  /**
   * A geometry of your own: points [[x, y, z], ...] around its centre and faces [[i, j, k, ...], ...] (indexes into
   * points, going the way a clock's hands do seen from outside). Options: smooth: true to round the edges off (light
   * then changes gently from face to face), convex: true when it is a convex solid (its faces then face out on their
   * own, whatever order their points are in), colours (one hex colour for each face) and uvs ([[u, v], ...], one for
   * each point, for a picture). Build it once, outside draw: a geometry is not changed after it is made.
   */
  function threeGeometry(points, faces, o) {
    o = o || {};
    points = Array.isArray(points) ? points : [];
    faces = Array.isArray(faces) ? faces : [];
    var P = points.map(function (q) {
      return [tNum(q && q[0], 0), tNum(q && q[1], 0), tNum(q && q[2], 0)];
    });
    var uvs = Array.isArray(o.uvs) ? o.uvs : null;
    var uvOf = function (k) {
      var q = uvs && uvs[k];
      return q ? [tNum(q[0], 0), tNum(q[1], 0)] : [0, 0];
    };
    var mid = [0, 0, 0];
    P.forEach(function (q) {
      mid[0] += q[0] / P.length;
      mid[1] += q[1] / P.length;
      mid[2] += q[2] / P.length;
    });
    // Each face as its triangles, turned to face out, with its normal.
    var tris = [];
    faces.forEach(function (f, fi) {
      if (!Array.isArray(f) || f.length < 3) return;
      for (var k = 0; k < f.length; k++) if (!P[f[k]]) return;
      var a = P[f[0]], b = P[f[1]], c = P[f[2]];
      var n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
      for (k = 3; k < f.length && n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-18; k++) {
        c = P[f[k]];
        n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
      }
      var back = false;
      if (o.convex) {
        var cx = 0, cy = 0, cz = 0;
        for (k = 0; k < f.length; k++) {
          cx += P[f[k]][0] / f.length;
          cy += P[f[k]][1] / f.length;
          cz += P[f[k]][2] / f.length;
        }
        back = n[0] * (cx - mid[0]) + n[1] * (cy - mid[1]) + n[2] * (cz - mid[2]) < 0;
      }
      var nn = norm(back ? [-n[0], -n[1], -n[2]] : n);
      var col = o.colours && rgb(o.colours[fi]);
      for (k = 1; k + 1 < f.length; k++) tris.push({ a: f[0], b: back ? f[k + 1] : f[k], c: back ? f[k] : f[k + 1], n: nn, col: col || null });
    });
    var p = [], n = [], uv = [], idx = [], c = o.colours ? [] : null;
    if (o.smooth) {
      // Shared points; a point's normal is the sum of the faces that meet at it. A face's colour goes to its points.
      var sum = P.map(function () {
        return [0, 0, 0];
      });
      var tint3 = P.map(function () {
        return null;
      });
      tris.forEach(function (t) {
        [t.a, t.b, t.c].forEach(function (k) {
          sum[k][0] += t.n[0];
          sum[k][1] += t.n[1];
          sum[k][2] += t.n[2];
          if (t.col && !tint3[k]) tint3[k] = t.col;
        });
        idx.push(t.a, t.b, t.c);
      });
      P.forEach(function (q, k) {
        var s = norm(sum[k]);
        var t2 = uvOf(k);
        p.push(q[0], q[1], q[2]);
        n.push(s[0], s[1], s[2]);
        uv.push(t2[0], t2[1]);
        if (c) c.push(tint3[k] ? tint3[k][0] / 255 : 1, tint3[k] ? tint3[k][1] / 255 : 1, tint3[k] ? tint3[k][2] / 255 : 1);
      });
    } else {
      tris.forEach(function (t) {
        [t.a, t.b, t.c].forEach(function (k) {
          var t2 = uvOf(k);
          idx.push(p.length / 3);
          p.push(P[k][0], P[k][1], P[k][2]);
          n.push(t.n[0], t.n[1], t.n[2]);
          uv.push(t2[0], t2[1]);
          if (c) c.push(t.col ? t.col[0] / 255 : 1, t.col ? t.col[1] / 255 : 1, t.col ? t.col[2] / 255 : 1);
        });
      });
    }
    return geo(p, n, uv, idx, c);
  }
  /**
   * Land: a grid of cols by rows squares, each `size` across, centred on its own middle. heights gives the height of
   * every corner: a function (col, row) or a list of (cols + 1) * (rows + 1) numbers, row after row. Options: colour, a
   * function (height, col, row) that gives a corner's hex colour, and facet: true for flat faces with hard edges.
   */
  function threeTerrain(cols, rows, size, heights, o) {
    o = o || {};
    cols = clamp(Math.round(tNum(cols, 8)), 1, 96);
    rows = clamp(Math.round(tNum(rows, 8)), 1, 96);
    size = tSize(size, 1);
    var at = function (c, r) {
      var v = typeof heights === "function" ? heights(c, r) : Array.isArray(heights) ? heights[r * (cols + 1) + c] : 0;
      return tNum(v, 0);
    };
    var hs = [];
    for (var r = 0; r <= rows; r++) for (var c = 0; c <= cols; c++) hs.push(at(c, r));
    var hAt = function (c2, r2) {
      return hs[clamp(r2, 0, rows) * (cols + 1) + clamp(c2, 0, cols)];
    };
    var p = [], n = [], uv = [], idx = [], col = typeof o.colour === "function" ? [] : null;
    for (r = 0; r <= rows; r++) {
      for (c = 0; c <= cols; c++) {
        var y = hAt(c, r);
        p.push((c - cols / 2) * size, y, (r - rows / 2) * size);
        var nn = norm([hAt(c - 1, r) - hAt(c + 1, r), 2 * size, hAt(c, r - 1) - hAt(c, r + 1)]);
        n.push(nn[0], nn[1], nn[2]);
        uv.push(c / cols, r / rows);
        if (col) {
          var k = rgb(o.colour(y, c, r));
          col.push(k ? k[0] / 255 : 1, k ? k[1] / 255 : 1, k ? k[2] / 255 : 1);
        }
      }
    }
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        var a = r * (cols + 1) + c;
        idx.push(a, a + cols + 1, a + cols + 2, a, a + cols + 2, a + 1);
      }
    }
    var g = geo(p, n, uv, idx, col);
    return o.facet ? threeFacet(g) : g;
  }
  /**
   * A model made in Blender (or any 3D program) and saved as a Wavefront .obj file, as a geometry. Give it the
   * file's text: keep it in the game's data.txt (npm run models puts it there) and read it with kit.part. Options:
   * mtl (the text of the .mtl file saved next to it: every material's colour is then painted on its faces), colours
   * ({ "material name": hex colour }, instead of the mtl or over it), object (the name of one object in the file;
   * left out, all of them together), scale (a number), centre: true (its middle moved to 0, 0, 0), floor: true (its
   * lowest point moved to height 0), smooth: true to round its edges off or false for flat faces (left out, the
   * file's own normals are used where it has them), and or (a geometry to use instead when the text holds no faces:
   * a game must still start on a host that has no data for it, and a geometry with nothing in it cannot be drawn).
   * Blender's export turns the model's up to y and its front to the camera, which is how the kit wants them: what
   * Blender shows in its front view is what a camera with yaw 0 sees. Colours painted on the points in Blender come
   * along too. Build it once, outside draw.
   */
  function threeObj(text, o) {
    o = o || {};
    var tints = {};
    var word = function (line) {
      return line.trim().split(/\s+/);
    };
    // Blender writes a material's colour as light, not as paint: the square root brings it back to what was picked.
    var paint = function (v) {
      v = clamp(tNum(v, 1), 0, 1);
      return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    };
    var name = null;
    String(o.mtl || "").split("\n").forEach(function (line) {
      var w = word(line);
      if (w[0] === "newmtl") name = w.slice(1).join(" ");
      else if (w[0] === "Kd" && name !== null) tints["$" + name] = [paint(w[1]), paint(w[2]), paint(w[3])];
    });
    if (o.colours && typeof o.colours === "object") {
      Object.keys(o.colours).forEach(function (k) {
        var c = rgb(o.colours[k]);
        if (c) tints["$" + k] = [c[0] / 255, c[1] / 255, c[2] / 255];
      });
    }
    var V = [], VC = [], VT = [], VN = [];
    var tris = [];
    var tint = null, on = true, coloured = false;
    var pick = function (i, n) {
      i = Math.floor(Number(i));
      return i > 0 ? i - 1 : i < 0 ? n + i : -1;
    };
    String(text || "").split("\n").forEach(function (line) {
      if (line.length < 3 || line.charAt(0) === "#") return;
      var w = word(line);
      // The file's z comes towards the viewer; the kit's goes away, so z is turned round (and each face with it).
      if (w[0] === "v") {
        V.push([tNum(w[1], 0), tNum(w[2], 0), -tNum(w[3], 0)]);
        VC.push(w.length >= 7 ? [clamp(tNum(w[4], 1), 0, 1), clamp(tNum(w[5], 1), 0, 1), clamp(tNum(w[6], 1), 0, 1)] : null);
      } else if (w[0] === "vt") VT.push([tNum(w[1], 0), tNum(w[2], 0)]);
      else if (w[0] === "vn") VN.push(norm([tNum(w[1], 0), tNum(w[2], 0), -tNum(w[3], 0)]));
      else if (w[0] === "o") on = o.object === undefined || w.slice(1).join(" ") === o.object;
      else if (w[0] === "usemtl") tint = tints["$" + w.slice(1).join(" ")] || null;
      else if (w[0] === "f" && on && tris.length < T_MAX_TRIS) {
        var cs = [];
        for (var k = 1; k < w.length; k++) {
          var q = w[k].split("/");
          var vi = pick(q[0], V.length);
          if (!V[vi]) return;
          var ti = q[1] ? pick(q[1], VT.length) : -1, ni = q[2] ? pick(q[2], VN.length) : -1;
          var col = VC[vi] || tint;
          if (col) coloured = true;
          cs.push({ v: vi, t: VT[ti] ? ti : -1, n: VN[ni] ? ni : -1, c: col });
        }
        for (k = 1; k + 1 < cs.length && tris.length < T_MAX_TRIS; k++) tris.push([cs[0], cs[k + 1], cs[k]]);
      }
    });
    // Where it sits and how big it is.
    var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    tris.forEach(function (t) {
      t.forEach(function (c) {
        for (var k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], V[c.v][k]);
          hi[k] = Math.max(hi[k], V[c.v][k]);
        }
      });
    });
    var s = tNum(o.scale, 1);
    var off = [o.centre ? (lo[0] + hi[0]) / 2 : 0, o.floor ? lo[1] : o.centre ? (lo[1] + hi[1]) / 2 : 0, o.centre ? (lo[2] + hi[2]) / 2 : 0];
    var at = function (vi) {
      return [(V[vi][0] - off[0]) * s, (V[vi][1] - off[1]) * s, (V[vi][2] - off[2]) * s];
    };
    var p = [], n = [], uv = [], idx = [], c = coloured ? [] : null;
    var seen = {};
    var sums = o.smooth === true ? {} : null;
    var add = function (cn, fn) {
      var own = o.smooth === undefined && cn.n >= 0;
      // A corner is shared when its place, its picture spot, its colour and its normal are all the same.
      var key = o.smooth === false || (!own && !sums) ? "" : cn.v + "/" + cn.t + "/" + (own ? cn.n : "") + "/" + (cn.c ? cn.c.join(",") : "");
      if (key && seen[key] !== undefined) {
        if (sums) sums[cn.v] = [sums[cn.v][0] + fn[0], sums[cn.v][1] + fn[1], sums[cn.v][2] + fn[2]];
        return seen[key];
      }
      var i = p.length / 3;
      if (i >= T_MAX_POINTS) return -1;
      var q = at(cn.v);
      var nn = own ? VN[cn.n] : fn;
      p.push(q[0], q[1], q[2]);
      n.push(nn[0], nn[1], nn[2]);
      uv.push(cn.t >= 0 ? VT[cn.t][0] : 0, cn.t >= 0 ? VT[cn.t][1] : 0);
      if (c) c.push(cn.c ? cn.c[0] : 1, cn.c ? cn.c[1] : 1, cn.c ? cn.c[2] : 1);
      if (key) seen[key] = i;
      if (sums) sums[cn.v] = sums[cn.v] ? [sums[cn.v][0] + fn[0], sums[cn.v][1] + fn[1], sums[cn.v][2] + fn[2]] : [fn[0], fn[1], fn[2]];
      return i;
    };
    var owner = [];
    tris.forEach(function (t) {
      var a = V[t[0].v], b = V[t[1].v], d = V[t[2].v];
      var fn = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]);
      if (fn[0] * fn[0] + fn[1] * fn[1] + fn[2] * fn[2] < 1e-18) return;
      // For rounded edges every face adds its own normal, by its size, to the points it touches.
      var unitN = norm(fn);
      var i0 = add(t[0], sums ? fn : unitN), i1 = add(t[1], sums ? fn : unitN), i2 = add(t[2], sums ? fn : unitN);
      if (i0 < 0 || i1 < 0 || i2 < 0) return;
      idx.push(i0, i1, i2);
      if (sums) {
        owner[i0] = t[0].v;
        owner[i1] = t[1].v;
        owner[i2] = t[2].v;
      }
    });
    if (sums) {
      for (var k = 0; k < owner.length; k++) {
        var m = norm(sums[owner[k]]);
        n[k * 3] = m[0];
        n[k * 3 + 1] = m[1];
        n[k * 3 + 2] = m[2];
      }
    }
    if (!idx.length && o.or && o.or.kind === "geometry") return o.or;
    return geo(p, n, uv, idx, c);
  }
  /** A copy of a geometry with flat faces and hard edges: the low-poly look. */
  function threeFacet(g) {
    if (geoProblem(g)) return g;
    var p = [], n = [], uv = [], idx = [], c = g.c ? [] : null;
    for (var t = 0; t + 2 < g.i.length && p.length / 3 + 3 <= T_MAX_POINTS; t += 3) {
      var a = g.i[t] * 3, b = g.i[t + 1] * 3, d = g.i[t + 2] * 3;
      var fn = norm(cross([g.p[b] - g.p[a], g.p[b + 1] - g.p[a + 1], g.p[b + 2] - g.p[a + 2]], [g.p[d] - g.p[a], g.p[d + 1] - g.p[a + 1], g.p[d + 2] - g.p[a + 2]]));
      [g.i[t], g.i[t + 1], g.i[t + 2]].forEach(function (k) {
        idx.push(p.length / 3);
        p.push(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]);
        n.push(fn[0], fn[1], fn[2]);
        uv.push(g.uv[k * 2], g.uv[k * 2 + 1]);
        if (c) c.push(g.c[k * 3], g.c[k * 3 + 1], g.c[k * 3 + 2]);
      });
    }
    return geo(p, n, uv, idx, c);
  }
  // What is wrong with a geometry ("" when nothing is), looked at once for each geometry.
  var geoSeen = typeof WeakMap === "function" ? new WeakMap() : null;
  function geoProblem(g) {
    if (!g || typeof g !== "object") return "it is not a geometry made by kit.three";
    if (geoSeen && geoSeen.has(g)) return geoSeen.get(g);
    var bad = "";
    var count = Array.isArray(g.p) ? g.p.length / 3 : 0;
    var finite = function (list) {
      for (var k = 0; k < list.length; k++) if (typeof list[k] !== "number" || !isFinite(list[k])) return false;
      return true;
    };
    if (g.kind !== "geometry" || !Array.isArray(g.p) || !Array.isArray(g.n) || !Array.isArray(g.uv) || !Array.isArray(g.i)) bad = "it is not a geometry made by kit.three";
    else if (count < 3 || count !== Math.floor(count)) bad = "it has no points";
    else if (count > T_MAX_POINTS) bad = "it has " + count + " points; at most " + T_MAX_POINTS;
    else if (g.n.length !== g.p.length || g.uv.length !== count * 2 || (g.c !== null && (!Array.isArray(g.c) || g.c.length !== g.p.length))) bad = "its lists are not the same length";
    else if (!g.i.length || g.i.length % 3) bad = "it has no triangles";
    else if (g.i.length / 3 > T_MAX_TRIS) bad = "it has " + g.i.length / 3 + " triangles; at most " + T_MAX_TRIS;
    else if (!finite(g.p) || !finite(g.n) || !finite(g.uv) || (g.c && !finite(g.c)) || !isFinite(g.r)) bad = "it holds something that is not a number";
    else {
      for (var k = 0; k < g.i.length; k++) {
        var v = g.i[k];
        if (typeof v !== "number" || v !== Math.floor(v) || v < 0 || v >= count) {
          bad = "a triangle points at a point that is not there";
          break;
        }
      }
    }
    if (geoSeen) geoSeen.set(g, bad);
    return bad;
  }

  /**
   * What a surface is like: colour (a hex colour or a theme colour name), shine (0 to 1: how glossy), glow (a colour
   * it gives off by itself, in the dark too), map (the name of a picture in images/ to wrap on it), repeat (how many
   * times the picture repeats: a number or [across, up]), alpha (0 to 1: see-through), twoSided: true (both sides of
   * every face show: flat things), unlit: true (its colour as it is, no light or shade).
   */
  function threeMaterial(o) {
    if (typeof o === "string") o = { colour: o };
    o = o && typeof o === "object" ? o : {};
    var rep = Array.isArray(o.repeat) ? o.repeat : o.repeat !== undefined ? [o.repeat, o.repeat] : [o.ru, o.rv];
    return {
      kind: "material",
      colour: tColour(o.colour, "#ffffff"),
      shine: clamp(tNum(o.shine, 0), 0, 1),
      glow: tColour(o.glow, null),
      map: typeof o.map === "string" ? o.map : null,
      ru: clamp(tNum(rep[0], 1), 0.001, 1000),
      rv: clamp(tNum(rep[1], 1), 0.001, 1000),
      alpha: clamp(tNum(o.alpha, 1), 0, 1),
      two: o.twoSided === true || o.two === true,
      unlit: o.unlit === true,
    };
  }
  /**
   * A geometry with a material (or just a colour), put in the world. Options: x, y, z (where its centre is), yaw,
   * pitch, roll (turns, as in kit.d3) and scale (a number, or [x, y, z] to stretch it). For a thing that stands on
   * a slope or a ball: up: [x, y, z], the way its own top points (in place of pitch and roll), and spin, a turn
   * about its own upright axis, or face: [x, y, z], the way its front looks (in place of spin; the front is the side
   * a picture's middle is on). Making a mesh is cheap: make them anew in every draw.
   */
  function threeMesh(geometry, material, o) {
    o = o || {};
    var s = Array.isArray(o.scale) ? o.scale : [o.scale, o.scale, o.scale];
    var pitch = tNum(o.pitch, 0), roll = tNum(o.roll, 0);
    if (Array.isArray(o.up)) {
      var u = norm([tNum(o.up[0], 0), tNum(o.up[1], 1), tNum(o.up[2], 0)]);
      roll = -Math.asin(clamp(u[0], -1, 1));
      pitch = Math.atan2(u[2], u[1]);
    }
    var spin = tNum(o.spin, 0);
    if (Array.isArray(o.face)) {
      // Its own x and z axes once it is tilted; the spin that brings its front round to the way asked.
      var cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch);
      var fx = tNum(o.face[0], 0), fy = tNum(o.face[1], 0), fz = tNum(o.face[2], 0);
      spin = Math.atan2(-(fx * cr + fy * sr * cp + fz * sr * sp), -(-fy * sp + fz * cp));
    }
    return {
      kind: "mesh", g: geometry, m: material && material.kind === "material" ? material : threeMaterial(material),
      x: tNum(o.x, 0), y: tNum(o.y, 0), z: tNum(o.z, 0), yaw: tNum(o.yaw, 0), pitch: pitch, roll: roll, spin: spin,
      sx: tNum(s[0], 1), sy: tNum(s[1], 1), sz: tNum(s[2], 1),
    };
  }
  /** A lamp: light from one point at x, y, z that fades to nothing at `reach`. A view lights with its 4 nearest. */
  function threeLamp(x, y, z, colour, reach, power) {
    return [tNum(x, 0), tNum(y, 0), tNum(z, 0), tColour(colour, "#ffffff"), clamp(tNum(reach, 8), 0.01, 100000), clamp(tNum(power, 1), 0, 8)];
  }
  /**
   * A camera at x, y, z. Either look: [x, y, z], the point it looks at, or yaw (a turn to the right) and pitch (up).
   * With look, up: [x, y, z] says which way is up on the screen (the sky, unless you say so): for a camera that
   * goes round a ball, or leans. fov is its field of view in degrees, up and down; near and far bound what it sees.
   */
  function threeCamera(o) {
    o = o || {};
    var x = tNum(o.x, 0), y = tNum(o.y, 0), z = tNum(o.z, 0);
    var yaw = tNum(o.yaw, 0), pitch = tNum(o.pitch, 0);
    if (Array.isArray(o.look)) {
      var dx = tNum(o.look[0], 0) - x, dy = tNum(o.look[1], 0) - y, dz = tNum(o.look[2], 0) - z;
      yaw = Math.atan2(dx, dz);
      pitch = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));
    }
    var near = clamp(tNum(o.near, 0.1), 0.01, 1000);
    var cam = { x: x, y: y, z: z, yaw: yaw, pitch: pitch, rot: null, fov: clamp(tNum(o.fov, 60), 20, 120), near: near, far: clamp(tNum(o.far, 200), near * 2, 100000) };
    if (Array.isArray(o.look) && Array.isArray(o.up)) {
      // The camera's own right, up and forward, as three rows: forward to the point, right across the given up.
      var f = norm([dx, dy, dz]);
      var r = cross([tNum(o.up[0], 0), tNum(o.up[1], 1), tNum(o.up[2], 0)], f);
      if (r[0] * r[0] + r[1] * r[1] + r[2] * r[2] > 1e-12) {
        r = norm(r);
        var u = cross(f, r);
        cam.rot = [r[0], r[1], r[2], u[0], u[1], u[2], f[0], f[1], f[2]];
      }
    }
    return cam;
  }
  /**
   * The shape that shows a scene on the board, in the box x, y, w, h: put it in the list draw returns, among the
   * other shapes (what comes before it is behind it, what comes after is in front). Options: sky (a colour, or [top,
   * bottom]; left out, the shapes behind show through), fog (a colour things fade into) with fogStart and fogEnd
   * (distances), ambient (light from everywhere: 0 to 1, a colour, or [from above, from below]), sun ({ from: [x, y,
   * z], colour, power, shadow: true } or false for none; shadow may be { x, y, z, size }, the middle and half width of
   * the ground that gets shadows) and lamps (a list of kit.three.lamp).
   */
  function threeView(x, y, w, h, camera, meshes, o) {
    o = o || {};
    var list = [];
    (function add(m) {
      if (Array.isArray(m)) m.forEach(add);
      else if (m && typeof m === "object") list.push(m);
    })(meshes);
    var sun = null;
    if (o.sun !== false) {
      var s = o.sun && typeof o.sun === "object" ? o.sun : {};
      var from = Array.isArray(s.from) ? norm([tNum(s.from[0], 0), tNum(s.from[1], 1), tNum(s.from[2], 0)]) : T_SUN;
      var sh = s.shadow && typeof s.shadow === "object" ? { x: tNum(s.shadow.x, 0), y: tNum(s.shadow.y, 0), z: tNum(s.shadow.z, 0), size: clamp(tNum(s.shadow.size, 12), 0.5, 2000) } : s.shadow === true ? true : null;
      sun = { from: from, colour: tColour(s.colour, "#ffffff"), power: clamp(tNum(s.power, 0.6), 0, 8), shadow: sh };
    }
    var amb = Array.isArray(o.ambient) ? o.ambient : [o.ambient, o.ambient];
    var ambOf = function (v) {
      return typeof v === "number" && isFinite(v) ? clamp(v, 0, 4) : tColour(v, 0.45);
    };
    var sky = Array.isArray(o.sky) ? [tColour(o.sky[0], null), tColour(o.sky[1], null)] : [tColour(o.sky, null), tColour(o.sky, null)];
    return ["three", tNum(x, 0), tNum(y, 0), tNum(w, 0), tNum(h, 0), {
      kind: "frame",
      cam: camera && typeof camera === "object" ? camera : threeCamera(),
      meshes: list,
      sky: sky[0] && sky[1] ? sky : null,
      fog: tColour(o.fog, null) ? [o.fog, tNum(o.fogStart, undefined), tNum(o.fogEnd, undefined)] : null,
      ambient: [ambOf(amb[0]), ambOf(amb[1])],
      sun: sun,
      lamps: (Array.isArray(o.lamps) ? o.lamps : []).filter(Array.isArray).slice(0, 64),
    }];
  }

  /** The camera of a view, cleaned, with the matrix that turns the world into what it sees (16 numbers, by column). */
  function threeEye(shape) {
    if (!Array.isArray(shape) || shape[0] !== "three") return null;
    var f = shape[5];
    var w = Number(shape[3]), h = Number(shape[4]);
    if (!f || typeof f !== "object" || !(w > 0) || !(h > 0) || !isFinite(w + h)) return null;
    var c = f.cam && typeof f.cam === "object" ? f.cam : {};
    var near = clamp(tNum(c.near, 0.1), 0.01, 1000);
    var cam = { x: tNum(c.x, 0), y: tNum(c.y, 0), z: tNum(c.z, 0), yaw: tNum(c.yaw, 0), pitch: tNum(c.pitch, 0), fov: clamp(tNum(c.fov, 60), 20, 120), near: near, far: clamp(tNum(c.far, 200), near * 2, 100000) };
    var cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var V = [cy, -sp * sy, cp * sy, 0, 0, cp, sp, 0, -sy, -sp * cy, cp * cy, 0, 0, 0, 0, 1];
    var q = c.rot;
    if (Array.isArray(q) && q.length === 9 && isFinite(q[0] + q[1] + q[2] + q[3] + q[4] + q[5] + q[6] + q[7] + q[8])) V = [q[0], q[3], q[6], 0, q[1], q[4], q[7], 0, q[2], q[5], q[8], 0, 0, 0, 0, 1];
    V[12] = -(V[0] * cam.x + V[4] * cam.y + V[8] * cam.z);
    V[13] = -(V[1] * cam.x + V[5] * cam.y + V[9] * cam.z);
    V[14] = -(V[2] * cam.x + V[6] * cam.y + V[10] * cam.z);
    var t = Math.tan((cam.fov * Math.PI) / 360);
    return { x: tNum(shape[1], 0), y: tNum(shape[2], 0), w: w, h: h, cam: cam, view: V, ty: t, tx: (t * w) / h, frame: f };
  }
  function turn(v, m) {
    var x = v[0], y = v[1], z = v[2], t;
    if (m.spin) {
      t = x * Math.cos(m.spin) + z * Math.sin(m.spin); z = -x * Math.sin(m.spin) + z * Math.cos(m.spin); x = t;
    }
    var cr = Math.cos(m.roll), sr = Math.sin(m.roll), cp = Math.cos(m.pitch), sp = Math.sin(m.pitch), cy = Math.cos(m.yaw), sy = Math.sin(m.yaw);
    t = x * cr - y * sr; y = x * sr + y * cr; x = t;
    t = y * cp - z * sp; z = y * sp + z * cp; y = t;
    t = x * cy + z * sy; z = -x * sy + z * cy; x = t;
    return [x, y, z];
  }
  /**
   * A view read for drawing, with everything cleaned and worked out: the camera and its matrices (view, and proj for
   * a depth of -1 to 1), the lights, and each mesh with its matrix (mat, 16 numbers by column), the matrix for its
   * normals (nm, 9 numbers), its material and how far it reaches (at, r). The runtime and kit.three.shapes read a
   * view with this; a game has no need to.
   */
  function threeRead(shape) {
    var e = threeEye(shape);
    if (!e) return null;
    var f = e.frame, cam = e.cam;
    var A = (cam.far + cam.near) / (cam.far - cam.near), B = (-2 * cam.far * cam.near) / (cam.far - cam.near);
    var proj = [1 / e.tx, 0, 0, 0, 0, 1 / e.ty, 0, 0, 0, 0, A, 1, 0, 0, B, 0];
    var meshes = [];
    var tris = 0;
    var list = Array.isArray(f.meshes) ? f.meshes : [];
    for (var k = 0; k < list.length && meshes.length < T_MAX_MESHES; k++) {
      var m = list[k];
      if (!m || typeof m !== "object" || geoProblem(m.g)) continue;
      var n = m.g.i.length / 3;
      if (tris + n > T_MAX_TRIS) continue;
      tris += n;
      var q = { spin: tNum(m.spin, 0), roll: tNum(m.roll, 0), pitch: tNum(m.pitch, 0), yaw: tNum(m.yaw, 0) };
      var sx = tNum(m.sx, 1) || 1e-6, sy = tNum(m.sy, 1) || 1e-6, sz = tNum(m.sz, 1) || 1e-6;
      var X = turn([sx, 0, 0], q), Y = turn([0, sy, 0], q), Z = turn([0, 0, sz], q);
      var NX = turn([1 / sx, 0, 0], q), NY = turn([0, 1 / sy, 0], q), NZ = turn([0, 0, 1 / sz], q);
      var at = [tNum(m.x, 0), tNum(m.y, 0), tNum(m.z, 0)];
      meshes.push({
        g: m.g, m: threeMaterial(m.m),
        mat: [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, at[0], at[1], at[2], 1],
        nm: [NX[0], NX[1], NX[2], NY[0], NY[1], NY[2], NZ[0], NZ[1], NZ[2]],
        at: at, r: tNum(m.g.r, 0) * Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)),
        // A mesh turned inside out (a scale below 0 on one axis) has its faces the other way round.
        flip: sx * sy * sz < 0,
      });
    }
    var s = f.sun && typeof f.sun === "object" ? f.sun : null;
    var sun = null;
    if (s) {
      var from = Array.isArray(s.from) ? norm([tNum(s.from[0], 0), tNum(s.from[1], 1), tNum(s.from[2], 0)]) : T_SUN;
      var sh = null;
      if (s.shadow) {
        // The ground that gets shadows: where the game says, or what lies in front of the camera.
        var o = typeof s.shadow === "object" ? s.shadow : null;
        var reach = Math.min(cam.far * 0.4, 14);
        sh = o
          ? { x: tNum(o.x, 0), y: tNum(o.y, 0), z: tNum(o.z, 0), size: clamp(tNum(o.size, 12), 0.5, 2000) }
          : { x: cam.x + e.view[2] * reach, y: cam.y + e.view[6] * reach, z: cam.z + e.view[10] * reach, size: reach * 1.2 };
      }
      sun = { from: from, colour: tColour(s.colour, "#ffffff"), power: clamp(tNum(s.power, 0.6), 0, 8), shadow: sh };
    }
    // The lamps nearest to what the camera looks at light the scene.
    var lamps = (Array.isArray(f.lamps) ? f.lamps : []).filter(Array.isArray).slice(0, 64).map(function (l) {
      return threeLamp(l[0], l[1], l[2], l[3], l[4], l[5]);
    });
    if (lamps.length > T_MAX_LAMPS) {
      var d2 = function (l) {
        return (l[0] - cam.x) * (l[0] - cam.x) + (l[1] - cam.y) * (l[1] - cam.y) + (l[2] - cam.z) * (l[2] - cam.z);
      };
      lamps = lamps
        .map(function (l) {
          return [d2(l), l];
        })
        .sort(function (a, b) {
          return a[0] - b[0];
        })
        .slice(0, T_MAX_LAMPS)
        .map(function (x) {
          return x[1];
        });
    }
    var amb = Array.isArray(f.ambient) ? f.ambient : [0.45, 0.45];
    var ambOf = function (v) {
      return typeof v === "number" && isFinite(v) ? clamp(v, 0, 4) : tColour(v, 0.45);
    };
    var fog = null;
    if (Array.isArray(f.fog) && tColour(f.fog[0], null)) {
      var fe = clamp(tNum(f.fog[2], cam.far), 0.01, 100000);
      fog = [f.fog[0], clamp(tNum(f.fog[1], fe * 0.5), 0, fe - 0.001), fe];
    }
    var sky = Array.isArray(f.sky) && tColour(f.sky[0], null) && tColour(f.sky[1], null) ? [f.sky[0], f.sky[1]] : null;
    return { x: e.x, y: e.y, w: e.w, h: e.h, cam: cam, view: e.view, proj: proj, tx: e.tx, ty: e.ty, meshes: meshes, tris: tris, sun: sun, lamps: lamps, amb: [ambOf(amb[0]), ambOf(amb[1])], fog: fog, sky: sky };
  }
  /** The part of a flat shape (points in the camera's space) where a * x + b * y + c * z + d is not below 0. */
  function clipPoly(poly, a, b, c, d) {
    var out = [];
    for (var k = 0; k < poly.length; k++) {
      var p = poly[k], q = poly[(k + 1) % poly.length];
      var dp = a * p[0] + b * p[1] + c * p[2] + d, dq = a * q[0] + b * q[1] + c * q[2] + d;
      if (dp >= 0) out.push(p);
      if (dp >= 0 !== dq >= 0) {
        var t = dp / (dp - dq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
      }
    }
    return out;
  }
  function hex2(v) {
    v = Math.round(clamp(v, 0, 1) * 255).toString(16);
    return v.length < 2 ? "0" + v : v;
  }
  /**
   * A view as flat shapes, for where there is no WebGL: its sky as a "grad", then its faces as "poly" shapes from
   * far to near, each one colour, lit by the same lights and faded by the same fog. No shadows, shine or pictures.
   * Options: max (how many faces at most: the largest are kept), colour (a function that turns a theme colour name
   * into a hex colour; without it a theme colour is painted as it is, unshaded) and picture (a function that gives
   * a picture's colour by its name). The runtime calls this by itself.
   */
  function threeShapes(shape, o) {
    o = o || {};
    var f = threeRead(shape);
    if (!f) return [];
    var max = clamp(Math.round(tNum(o.max, T_FLAT)), 1, T_MAX_TRIS);
    var res = typeof o.colour === "function" ? o.colour : null;
    var pic = typeof o.picture === "function" ? o.picture : null;
    var tone = function (c) {
      if (typeof c === "number") return [c, c, c];
      var v = rgb(res && T_TOKENS[c] === 1 ? res(c) : c);
      return v ? [v[0] / 255, v[1] / 255, v[2] / 255] : null;
    };
    var out = [];
    if (f.sky) out.push(["grad", f.x, f.y, f.w, f.h, f.sky[0], f.sky[1]]);
    var ambS = tone(f.amb[0]) || [0.45, 0.45, 0.45], ambG = tone(f.amb[1]) || ambS;
    var sunC = null, sunD = null;
    if (f.sun) {
      var sc = tone(f.sun.colour) || [1, 1, 1];
      sunC = [sc[0] * f.sun.power, sc[1] * f.sun.power, sc[2] * f.sun.power];
      sunD = f.sun.from;
    }
    var lamps = f.lamps.map(function (l) {
      var c = tone(l[3]) || [1, 1, 1];
      return [l[0], l[1], l[2], c[0] * l[5], c[1] * l[5], c[2] * l[5], l[4]];
    });
    var fogC = f.fog ? tone(f.fog[0]) : null;
    var V = f.view, cam = f.cam, tx = f.tx, ty = f.ty;
    var fl = f.h / 2 / ty;
    var ox = f.x + f.w / 2, oy = f.y + f.h / 2;
    var faces = [];
    var inside = function (p) {
      return p[2] >= cam.near && Math.abs(p[0]) <= tx * p[2] && Math.abs(p[1]) <= ty * p[2];
    };
    for (var mi = 0; mi < f.meshes.length; mi++) {
      var m = f.meshes[mi], g = m.g, M = m.mat, P = g.p, I = g.i, mt = m.m;
      var cz = V[2] * m.at[0] + V[6] * m.at[1] + V[10] * m.at[2] + V[14];
      if (cz + m.r < cam.near || cz - m.r > cam.far || mt.alpha <= 0) continue;
      var np = P.length / 3;
      var W = new Array(np * 3), E = new Array(np * 3);
      for (var k = 0; k < np; k++) {
        var px = P[k * 3], py = P[k * 3 + 1], pz = P[k * 3 + 2];
        var wx = M[0] * px + M[4] * py + M[8] * pz + M[12], wy = M[1] * px + M[5] * py + M[9] * pz + M[13], wz = M[2] * px + M[6] * py + M[10] * pz + M[14];
        W[k * 3] = wx; W[k * 3 + 1] = wy; W[k * 3 + 2] = wz;
        E[k * 3] = V[0] * wx + V[4] * wy + V[8] * wz + V[12];
        E[k * 3 + 1] = V[1] * wx + V[5] * wy + V[9] * wz + V[13];
        E[k * 3 + 2] = V[2] * wx + V[6] * wy + V[10] * wz + V[14];
      }
      var base = tone(mt.colour);
      var tint2 = mt.map && pic ? tone(pic(mt.map)) : null;
      if (base && tint2) base = [base[0] * tint2[0], base[1] * tint2[1], base[2] * tint2[2]];
      var glow = mt.glow ? tone(mt.glow) : null;
      var aHex = mt.alpha < 1 ? hex2(mt.alpha) : "";
      var flip = m.flip;
      for (var t = 0; t + 2 < I.length; t += 3) {
        var a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        var az = E[a + 2], bz = E[b + 2], c2z = E[c + 2];
        if ((az < cam.near && bz < cam.near && c2z < cam.near) || (az > cam.far && bz > cam.far && c2z > cam.far)) continue;
        // The face's own normal, in the world, and whether it looks at the camera.
        var e1x = W[b] - W[a], e1y = W[b + 1] - W[a + 1], e1z = W[b + 2] - W[a + 2];
        var e2x = W[c] - W[a], e2y = W[c + 1] - W[a + 1], e2z = W[c + 2] - W[a + 2];
        var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        var nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (nl < 1e-12) continue;
        if (flip) nl = -nl;
        nx /= nl; ny /= nl; nz /= nl;
        var facing = nx * (W[a] - cam.x) + ny * (W[a + 1] - cam.y) + nz * (W[a + 2] - cam.z) < 0;
        if (!facing) {
          if (!mt.two) continue;
          nx = -nx; ny = -ny; nz = -nz;
        }
        var poly = [[E[a], E[a + 1], az], [E[b], E[b + 1], bz], [E[c], E[c + 1], c2z]];
        if (!(inside(poly[0]) && inside(poly[1]) && inside(poly[2]))) {
          poly = clipPoly(poly, 0, 0, 1, -cam.near);
          if (poly.length >= 3) poly = clipPoly(poly, -1, 0, tx, 0);
          if (poly.length >= 3) poly = clipPoly(poly, 1, 0, tx, 0);
          if (poly.length >= 3) poly = clipPoly(poly, 0, -1, ty, 0);
          if (poly.length >= 3) poly = clipPoly(poly, 0, 1, ty, 0);
          if (poly.length < 3) continue;
        }
        var mx = (W[a] + W[b] + W[c]) / 3, my = (W[a + 1] + W[b + 1] + W[c + 1]) / 3, mz = (W[a + 2] + W[b + 2] + W[c + 2]) / 3;
        // Faces are painted by their farthest corner, so a wide face under small things (a floor, a sea) goes first.
        var depth = Math.max(az, bz, c2z);
        var col = mt.colour;
        if (base) {
          var r = base[0], gg = base[1], bb = base[2];
          if (g.c) {
            r *= (g.c[a] + g.c[b] + g.c[c]) / 3;
            gg *= (g.c[a + 1] + g.c[b + 1] + g.c[c + 1]) / 3;
            bb *= (g.c[a + 2] + g.c[b + 2] + g.c[c + 2]) / 3;
          }
          if (!mt.unlit) {
            var up = ny * 0.5 + 0.5;
            var lr = ambG[0] + (ambS[0] - ambG[0]) * up, lg = ambG[1] + (ambS[1] - ambG[1]) * up, lb = ambG[2] + (ambS[2] - ambG[2]) * up;
            if (sunC) {
              var sd = Math.max(0, nx * sunD[0] + ny * sunD[1] + nz * sunD[2]);
              lr += sunC[0] * sd; lg += sunC[1] * sd; lb += sunC[2] * sd;
            }
            // A lamp lights a face from the face's middle. A face much wider than the lamp reaches (a floor) would
            // get one flat patch of light with a hard edge, so it gets none.
            var wide = lamps.length ? Math.max((W[a] - mx) * (W[a] - mx) + (W[a + 1] - my) * (W[a + 1] - my) + (W[a + 2] - mz) * (W[a + 2] - mz), (W[b] - mx) * (W[b] - mx) + (W[b + 1] - my) * (W[b + 1] - my) + (W[b + 2] - mz) * (W[b + 2] - mz)) : 0;
            for (var li = 0; li < lamps.length; li++) {
              var L = lamps[li];
              if (wide > L[6] * L[6] * 0.25) continue;
              var dx = L[0] - mx, dy = L[1] - my, dz = L[2] - mz;
              var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
              var fall = clamp(1 - dl / L[6], 0, 1);
              var hit = Math.max(0, (nx * dx + ny * dy + nz * dz) / dl) * fall * fall;
              lr += L[3] * hit; lg += L[4] * hit; lb += L[5] * hit;
            }
            r *= lr; gg *= lg; bb *= lb;
          }
          if (glow) {
            r += glow[0]; gg += glow[1]; bb += glow[2];
          }
          if (fogC) {
            var far2 = Math.sqrt((mx - cam.x) * (mx - cam.x) + (my - cam.y) * (my - cam.y) + (mz - cam.z) * (mz - cam.z));
            var ft = clamp((far2 - f.fog[1]) / (f.fog[2] - f.fog[1]), 0, 1);
            r += (fogC[0] - r) * ft; gg += (fogC[1] - gg) * ft; bb += (fogC[2] - bb) * ft;
          }
          col = "#" + hex2(r) + hex2(gg) + hex2(bb) + aHex;
        }
        // On to the board; each point is pushed a hair out from the middle, so no gap shows between two faces.
        var pts = [];
        var sxm = 0, sym = 0;
        for (k = 0; k < poly.length; k++) {
          var qx = ox + (poly[k][0] * fl) / poly[k][2], qy = oy - (poly[k][1] * fl) / poly[k][2];
          pts.push(qx, qy);
          sxm += qx / poly.length;
          sym += qy / poly.length;
        }
        var area = 0;
        for (k = 0; k < poly.length; k++) {
          var j = (k + 1) % poly.length;
          area += pts[k * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[k * 2 + 1];
        }
        area = Math.abs(area) / 2;
        if (area < 0.02) continue;
        var sh = ["poly", col];
        for (k = 0; k < poly.length; k++) {
          var ex = pts[k * 2] - sxm, ey = pts[k * 2 + 1] - sym;
          var el = Math.sqrt(ex * ex + ey * ey) || 1;
          sh.push(r1(pts[k * 2] + (ex / el) * 0.35), r1(pts[k * 2 + 1] + (ey / el) * 0.35));
        }
        faces.push({ d: depth, a: area, s: sh });
      }
    }
    if (faces.length > max) {
      faces.sort(function (p, q) {
        return q.a - p.a;
      });
      faces.length = max;
    }
    faces.sort(function (p, q) {
      return q.d - p.d;
    });
    for (var fi = 0; fi < faces.length; fi++) out.push(faces[fi].s);
    return out;
  }
  /** Where a point in the world lands on the board in a view: [x, y, depth], or null when it is behind the camera. */
  function threeProject(shape, x, y, z) {
    var e = threeEye(shape);
    if (!e) return null;
    var V = e.view;
    var vx = V[0] * x + V[4] * y + V[8] * z + V[12], vy = V[1] * x + V[5] * y + V[9] * z + V[13], vz = V[2] * x + V[6] * y + V[10] * z + V[14];
    if (vz < e.cam.near) return null;
    var fl = e.h / 2 / e.ty;
    return [e.x + e.w / 2 + (vx * fl) / vz, e.y + e.h / 2 - (vy * fl) / vz, vz];
  }
  /**
   * The camera's line through a spot on the board (a tap), in a view's world: [x, y, z, dx, dy, dz], where it
   * starts (the camera) and the way it goes (one unit long). Follow it to find what was tapped.
   */
  function threeRay(shape, bx, by) {
    var e = threeEye(shape);
    if (!e) return null;
    var V = e.view;
    var fl = e.h / 2 / e.ty;
    var dx = (tNum(bx, 0) - e.x - e.w / 2) / fl, dy = -(tNum(by, 0) - e.y - e.h / 2) / fl;
    var d = norm([V[0] * dx + V[1] * dy + V[2], V[4] * dx + V[5] * dy + V[6], V[8] * dx + V[9] * dy + V[10]]);
    return [e.cam.x, e.cam.y, e.cam.z, d[0], d[1], d[2]];
  }
  /**
   * Where a spot on the board (a tap) meets the ground at `height` in a view's world: [x, z], or null when the
   * camera's line through that spot never reaches it.
   */
  function threeGround(shape, bx, by, height) {
    var r = threeRay(shape, bx, by);
    if (!r) return null;
    var t = (tNum(height, 0) - r[1]) / r[4];
    if (!isFinite(t) || t <= 0) return null;
    return [r[0] + r[3] * t, r[2] + r[5] * t];
  }
  /** What is wrong with a "three" shape ("" when nothing is): the checker asks this of every view a game draws. */
  function threeProblem(shape, pictures) {
    if (!Array.isArray(shape) || shape[0] !== "three") return "it is not a three view";
    for (var k = 1; k <= 4; k++) if (typeof shape[k] !== "number" || !isFinite(shape[k])) return "a three view needs x, y, a width and a height as numbers";
    if (!(shape[3] > 0) || !(shape[4] > 0)) return "a three view needs a width and a height above 0";
    var f = shape[5];
    if (!f || typeof f !== "object" || f.kind !== "frame" || !Array.isArray(f.meshes)) return "a three view's sixth value must come from kit.three.view";
    if (f.meshes.length > T_MAX_MESHES) return "a three view holds " + f.meshes.length + " meshes; at most " + T_MAX_MESHES;
    var tris = 0;
    var nums = ["x", "y", "z", "yaw", "pitch", "roll", "spin", "sx", "sy", "sz"];
    for (k = 0; k < f.meshes.length; k++) {
      var m = f.meshes[k];
      if (!m || typeof m !== "object" || m.kind !== "mesh") return "a three view's mesh " + k + " was not made by kit.three.mesh";
      var bad = geoProblem(m.g);
      if (bad) return "a three view's mesh " + k + ": " + bad;
      for (var q = 0; q < nums.length; q++) if (typeof m[nums[q]] !== "number" || !isFinite(m[nums[q]])) return "a three view's mesh " + k + " has a place, turn or scale that is not a number";
      if (!m.m || m.m.kind !== "material") return "a three view's mesh " + k + " has no material";
      if (m.m.map !== null && (!Array.isArray(pictures) || pictures.indexOf(m.m.map) < 0)) return "a three view's mesh " + k + " asks for a picture called " + JSON.stringify(String(m.m.map).slice(0, 40)) + ", and there is none in images/";
      tris += m.g.i.length / 3;
    }
    if (tris > T_MAX_TRIS) return "a three view holds " + tris + " triangles; at most " + T_MAX_TRIS;
    var c = f.cam;
    var camBad = function (n) {
      return typeof c[n] !== "number" || !isFinite(c[n]);
    };
    if (!c || typeof c !== "object" || ["x", "y", "z", "yaw", "pitch", "fov", "near", "far"].some(camBad)) return "a three view's camera must come from kit.three.camera";
    return "";
  }

  var three = Object.freeze({
    box: threeBox,
    sphere: threeSphere,
    cylinder: threeCylinder,
    cone: threeCone,
    plane: threePlane,
    torus: threeTorus,
    terrain: threeTerrain,
    geometry: threeGeometry,
    obj: threeObj,
    facet: threeFacet,
    material: threeMaterial,
    mesh: threeMesh,
    lamp: threeLamp,
    camera: threeCamera,
    view: threeView,
    project: threeProject,
    ray: threeRay,
    ground: threeGround,
    shapes: threeShapes,
    read: threeRead,
    problem: threeProblem,
    tint: tint,
    mix: mix,
    max: Object.freeze({ triangles: T_MAX_TRIS, meshes: T_MAX_MESHES, points: T_MAX_POINTS, lamps: T_MAX_LAMPS, views: T_MAX_VIEWS, flat: T_FLAT }),
  });

  // ---- Effects and sound: kept in the state, so a game stays pure ----
  //
  // kit.fx.pop / burst / flash / shake add an effect to state.effects; kit.fx.step(s) ages them (call it once in
  // every step); kit.fx.draw(s, shapes) adds them on top of a frame. A particle's path is worked out from where and
  // when it started, so nothing moves between steps but a counter. kit.sfx(s, "coin") asks the runtime for a sound:
  // the runtime plays each one once, made in the browser (no files), and only after the player has pressed Play.

  var FX_MAX = 48;
  var FX_BURST_MAX = 40;
  var SOUNDS = ["blip", "coin", "hit", "power", "jump", "shoot", "boom", "win", "lose", "tick"];

  function fxOf(s) {
    if (!s.effects || typeof s.effects !== "object") s.effects = { t: 0, n: 0, items: [], shake: null, flash: null, sounds: [] };
    return s.effects;
  }
  /** A number from 0 to 1 from a whole number: a particle's own randomness, the same on every replay. */
  function hash(n) {
    var f = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return f - Math.floor(f);
  }
  /** A hex colour at an opacity from 0 to 1; a theme colour stays as it is. */
  function fade(c, a) {
    c = String(c);
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) return c;
    var h6 = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
    var v = Math.round(clamp(a, 0, 1) * 255);
    return "#" + h6 + (v < 16 ? "0" : "") + v.toString(16);
  }
  function seconds(v, dflt, most) {
    var n = Number(v);
    return steps(clamp(isFinite(n) && n > 0 ? n : dflt, 0.05, most));
  }
  function addFx(s, item) {
    var e = fxOf(s);
    item.at = e.t;
    item.id = ++e.n;
    e.items.push(item);
    if (e.items.length > FX_MAX) e.items.splice(0, e.items.length - FX_MAX);
    return s;
  }

  var fx = {
    /** Ages the effects by one step. Call it once at the start of step(state, input). */
    step: function (s) {
      var e = fxOf(s);
      e.t++;
      e.items = e.items.filter(function (it) {
        return e.t - it.at < it.life;
      });
      if (e.shake && e.t - e.shake.at >= e.shake.life) e.shake = null;
      if (e.flash && e.t - e.flash.at >= e.flash.life) e.flash = null;
      return s;
    },
    /** Text that rises from x, y and fades: "+100", "Perfect". Options: colour, size, seconds, rise (pixels). */
    pop: function (s, x, y, text, o) {
      o = o || {};
      return addFx(s, { k: "pop", x: Number(x) || 0, y: Number(y) || 0, text: String(text).slice(0, 24), c: o.colour || "fg", size: clamp(Number(o.size) || 12, 6, 40), rise: clamp(Number(o.rise) || 22, 0, 120), life: seconds(o.seconds, 0.8, 3) });
    },
    /**
     * Particles that fly out from x, y. Options: colour (or colours, a list), count (at most 40), speed (pixels a
     * step), size, gravity (pixels a step, per step), seconds, spread (radians; a full circle by default) and angle
     * (the middle of the spread, 0 is right, -PI/2 is up).
     */
    burst: function (s, x, y, o) {
      o = o || {};
      var cols = Array.isArray(o.colours) && o.colours.length ? o.colours.slice(0, 6) : [o.colour || "a1"];
      return addFx(s, {
        k: "burst",
        x: Number(x) || 0,
        y: Number(y) || 0,
        cols: cols,
        count: clamp(Math.round(Number(o.count) || 12), 1, FX_BURST_MAX),
        speed: clamp(Number(o.speed) || 2, 0.1, 12),
        size: clamp(Number(o.size) || 2.2, 0.5, 10),
        g: clamp(Number(o.gravity) || 0, -1, 1),
        spread: clamp(o.spread === undefined ? Math.PI * 2 : Number(o.spread) || 0, 0, Math.PI * 2),
        angle: Number(o.angle) || 0,
        life: seconds(o.seconds, 0.6, 3),
      });
    },
    /** The whole board shakes, `strength` pixels at first (at most 12), for `seconds`. Off for reduced motion. */
    shake: function (s, strength, secs) {
      var e = fxOf(s);
      e.shake = { at: e.t, life: seconds(secs, 0.3, 2), p: clamp(Number(strength) || 4, 0, 12) };
      return s;
    },
    /** A colour over the board that fades out: a hit or a power-up. Kept faint (a third at most). */
    flash: function (s, colour, secs) {
      var e = fxOf(s);
      e.flash = { at: e.t, life: seconds(secs, 0.25, 1.5), c: colour || "#ffffff" };
      return s;
    },
    /** The effects' shapes added to `shapes` (a frame from draw), on top. Returns the list. */
    draw: function (s, shapes) {
      var out = Array.isArray(shapes) ? shapes : [];
      var e = s && s.effects;
      if (!e) return out;
      e.items.forEach(function (it) {
        var age = e.t - it.at;
        var t = age / it.life;
        if (it.k === "pop") {
          var ease = 1 - (1 - t) * (1 - t);
          out.push(["text", it.x, it.y - it.rise * ease, it.text, fade(it.c, t < 0.6 ? 1 : (1 - t) / 0.4), it.size * (t < 0.12 ? 0.7 + t * 2.5 : 1)]);
        } else if (it.k === "burst") {
          for (var i = 0; i < it.count; i++) {
            var a = it.spread >= Math.PI * 2 - 0.01 ? (i / it.count) * Math.PI * 2 + hash(it.id * 97 + i) * 0.6 : it.angle - it.spread / 2 + it.spread * ((i + hash(it.id * 97 + i)) / it.count);
            var v = it.speed * (0.45 + 0.8 * hash(it.id * 131 + i));
            var px = it.x + Math.cos(a) * v * age;
            var py = it.y + Math.sin(a) * v * age + 0.5 * it.g * age * age;
            var r = it.size * (1 - t * 0.7);
            out.push(["circle", px, py, r, fade(it.cols[i % it.cols.length], 1 - t * t)]);
          }
        }
      });
      if (e.flash) {
        var ft = (e.t - e.flash.at) / e.flash.life;
        out.push(["rect", -20, -20, 1000, 1000, fade(e.flash.c, 0.33 * (1 - ft))]);
      }
      return out;
    },
    /** How far the board is shaken now, [x, y] in pixels: the runtime moves the frame by it. */
    shift: function (s) {
      var e = s && s.effects;
      if (!e || !e.shake) return [0, 0];
      var age = e.t - e.shake.at;
      var p = e.shake.p * (1 - age / e.shake.life);
      return [Math.round((hash(e.t * 3 + 1) * 2 - 1) * p * 10) / 10, Math.round((hash(e.t * 7 + 2) * 2 - 1) * p * 10) / 10];
    },
  };

  /** Asks the runtime to play a sound: one of kit.sounds. Options: pitch (0.5 to 2). At most 4 a step. */
  function sfx(s, name, o) {
    if (SOUNDS.indexOf(name) < 0) return s;
    var e = fxOf(s);
    e.sounds.push([++e.n, name, clamp(Number(o && o.pitch) || 1, 0.5, 2)]);
    if (e.sounds.length > 4) e.sounds.splice(0, e.sounds.length - 4);
    return s;
  }

  // ---- Pointer: taps, drags and swipes on the board (for a game with pointer: true) ----

  /** Whether the pointer is over a box { x, y, w, h }. */
  function inside(p, b) {
    return Boolean(p && b) && p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h;
  }
  /**
   * What the player's finger just did: "left", "right", "up" or "down" for a swipe, "tap" for a press that hardly
   * moved, "" while nothing ended. Call it with input.pointer; `min` is how far a swipe travels, in the game's
   * units (12).
   */
  function swipe(p, min) {
    if (!p || !p.up) return "";
    var dx = p.x - p.fromX;
    var dy = p.y - p.fromY;
    min = Number(min) || 12;
    if (!(Math.abs(dx) >= min) && !(Math.abs(dy) >= min)) return "tap";
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
  }
  var pointer = Object.freeze({ inside: inside, swipe: swipe });

  // ---- Physics and tile maps: the vocabulary of Phaser's Arcade Physics and Kaplay, as arithmetic on plain data ----
  //
  // A body is an object in the game's state, a map is a list of strings. Speeds are in units a second, as in those
  // engines; physics.step moves a body by one step (1/60 s) and stops it against the map's solid tiles.

  /** A body: a box with a speed. Options: gravity (units a second, squared), maxFall, bounce (0 to 1). */
  function body(x, y, w, h, o) {
    o = o || {};
    return { x: x, y: y, w: w, h: h, vx: 0, vy: 0, gravity: Number(o.gravity) || 0, maxFall: Number(o.maxFall) || 0, bounce: clamp(Number(o.bounce) || 0, 0, 1), on: { left: false, right: false, up: false, down: false } };
  }
  /** A tile map from rows of characters, each tile `size` units. `solid` holds the characters a body cannot pass. */
  function tilemap(rows, size, solid) {
    var cols = 0;
    for (var i = 0; i < rows.length; i++) cols = Math.max(cols, rows[i].length);
    return { cells: rows, size: size, solid: solid === undefined ? "#" : String(solid), cols: cols, rows: rows.length, w: cols * size, h: rows.length * size };
  }
  /** The character at a cell; " " outside the map. */
  function tileAt(map, cx, cy) {
    var row = map.cells[cy];
    return (row && row[cx]) || " ";
  }
  // The sides of the map are walls; above and below it are open (a body can fall out of the bottom).
  function solidAt(map, cx, cy) {
    if (cx < 0 || cx >= map.cols) return true;
    if (cy < 0 || cy >= map.rows) return false;
    return map.solid.indexOf(tileAt(map, cx, cy)) >= 0;
  }
  function settle(b, map, axis) {
    var s = map.size;
    var x1 = Math.floor((b.x + b.w - 0.001) / s);
    var y1 = Math.floor((b.y + b.h - 0.001) / s);
    for (var cy = Math.floor(b.y / s); cy <= y1; cy++) {
      for (var cx = Math.floor(b.x / s); cx <= x1; cx++) {
        if (!solidAt(map, cx, cy)) continue;
        if (axis === "x") {
          if (b.vx > 0) { b.x = cx * s - b.w; b.on.right = true; }
          else if (b.vx < 0) { b.x = (cx + 1) * s; b.on.left = true; }
          else continue;
          b.vx = b.bounce ? -b.vx * b.bounce : 0;
        } else {
          if (b.vy > 0) { b.y = cy * s - b.h; b.on.down = true; }
          else if (b.vy < 0) { b.y = (cy + 1) * s; b.on.up = true; }
          else continue;
          b.vy = b.bounce ? -b.vy * b.bounce : 0;
        }
        return;
      }
    }
  }
  /** One step of a body: gravity, movement, and stopping against the map's solid tiles (map is optional). Sets body.on. */
  function bodyStep(b, map) {
    b.vy += b.gravity / 60;
    if (b.maxFall && b.vy > b.maxFall) b.vy = b.maxFall;
    b.on = { left: false, right: false, up: false, down: false };
    // No faster than a tile a step, so a body never passes through one.
    var cap = map ? map.size * 59 : Infinity;
    b.x += clamp(b.vx, -cap, cap) / 60;
    if (map) settle(b, map, "x");
    b.y += clamp(b.vy, -cap, cap) / 60;
    if (map) settle(b, map, "y");
    return b;
  }
  /** The boxes of a list that a body overlaps. */
  function hits(b, list) {
    return list.filter(function (o) {
      return overlap(b, o);
    });
  }
  /** Where a character is in the map: [{ x, y, cx, cy }], in units and in cells. */
  function tileFind(map, ch) {
    var out = [];
    for (var cy = 0; cy < map.rows; cy++) for (var cx = 0; cx < map.cols; cx++) if (tileAt(map, cx, cy) === ch) out.push({ x: cx * map.size, y: cy * map.size, cx: cx, cy: cy });
    return out;
  }
  /** The tiles a box touches: [{ ch, x, y, cx, cy }]. For hazards and pickups that are tiles. */
  function touching(b, map) {
    var s = map.size;
    var out = [];
    for (var cy = Math.floor(b.y / s); cy <= Math.floor((b.y + b.h - 0.001) / s); cy++) {
      for (var cx = Math.floor(b.x / s); cx <= Math.floor((b.x + b.w - 0.001) / s); cx++) {
        var ch = tileAt(map, cx, cy);
        if (ch !== " ") out.push({ ch: ch, x: cx * s, y: cy * s, cx: cx, cy: cy });
      }
    }
    return out;
  }
  /** The shapes of the tiles a camera at camX, camY sees: paint(ch, x, y, cx, cy) returns the shapes of one tile. */
  function tileView(map, camX, camY, w, h, paint) {
    var s = map.size;
    var out = [];
    for (var cy = Math.max(0, Math.floor(camY / s)); cy <= Math.min(map.rows - 1, Math.floor((camY + h) / s)); cy++) {
      for (var cx = Math.max(0, Math.floor(camX / s)); cx <= Math.min(map.cols - 1, Math.floor((camX + w) / s)); cx++) {
        var ch = tileAt(map, cx, cy);
        if (ch === " ") continue;
        var got = paint(ch, Math.round(cx * s - camX), Math.round(cy * s - camY), cx, cy);
        if (Array.isArray(got)) for (var i = 0; i < got.length; i++) out.push(got[i]);
      }
    }
    return out;
  }
  var physics = Object.freeze({ body: body, step: bodyStep, hits: hits });
  var tiles = Object.freeze({ map: tilemap, at: tileAt, find: tileFind, touching: touching, view: tileView });

  // ---- Pixel art: sprites written as text, painted as "rect" shapes (the way of PICO-8 and TIC-80) ----

  /** A sprite from rows of characters and a palette { character: colour }. Characters not in the palette are see-through. */
  function sprite(rows, palette) {
    var runs = [];
    var w = 0;
    for (var y = 0; y < rows.length; y++) {
      var row = String(rows[y]);
      w = Math.max(w, row.length);
      var x = 0;
      while (x < row.length) {
        var c = Object.hasOwn(palette, row[x]) ? palette[row[x]] : "";
        if (!c) { x++; continue; }
        var n = 1;
        while (x + n < row.length && row[x + n] === row[x]) n++;
        runs.push([x, y, n, c]);
        x += n;
      }
    }
    return { w: w, h: rows.length, runs: runs };
  }
  /** The shapes of a sprite with its corner at x, y. Options: scale (1), flip (mirrored left to right). */
  function spriteDraw(sp, x, y, o) {
    o = o || {};
    var k = Number(o.scale) || 1;
    return sp.runs.map(function (r) {
      var rx = o.flip ? sp.w - r[0] - r[2] : r[0];
      return ["rect", Math.round((x + rx * k) * 100) / 100, Math.round((y + r[1] * k) * 100) / 100, r[2] * k, k, r[3]];
    });
  }
  var pixel = Object.freeze({ sprite: sprite, draw: spriteDraw });

  /** The curves a tween uses, t from 0 to 1: kit.lerp(a, b, kit.ease.out(t)). */
  var ease = Object.freeze({
    in: function (t) { t = clamp(t, 0, 1); return t * t; },
    out: function (t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); },
    inOut: function (t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); },
    back: function (t) { t = clamp(t, 0, 1); return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); },
    bounce: function (t) {
      t = clamp(t, 0, 1);
      if (t < 1 / 2.75) return 7.5625 * t * t;
      if (t < 2 / 2.75) return 7.5625 * (t -= 1.5 / 2.75) * t + 0.75;
      if (t < 2.5 / 2.75) return 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375;
      return 7.5625 * (t -= 2.625 / 2.75) * t + 0.984375;
    },
  });

  // ---- Rules: grid puzzles written as rewrite rules, the way of PuzzleScript ----
  //
  // A puzzle is data: objects in collision layers, a legend for the level maps, rules such as
  // "[ > player | crate ] -> [ > player | > crate ]" and win conditions such as "all target on crate".
  // rules.compile reads it once; a board is plain data in the game's state; rules.move plays one turn.
  // It is a subset of PuzzleScript (framework/README.md says which parts), not the whole language.

  var WAYS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  var ROUND = ["up", "right", "down", "left"];
  var MODS = [">", "<", "^", "v", "up", "down", "left", "right", "action", "stationary", "moving", "no"];
  function rulesError(m) {
    throw new Error("kit.rules: " + m);
  }
  function quarter(dir, n) {
    return ROUND[(ROUND.indexOf(dir) + n + 4) % 4];
  }
  function facing(mod, d) {
    if (mod === ">") return d;
    if (mod === "<") return quarter(d, 2);
    if (mod === "^") return quarter(d, -1);
    if (mod === "v") return quarter(d, 1);
    return mod;
  }
  function patternsOf(text, c, where) {
    var out = [];
    String(text).replace(/\[([^\]]*)\]/g, function (all, innards) {
      out.push(innards.split("|").map(function (cell) {
        var terms = [];
        var mod = "";
        cell.trim().split(/\s+/).filter(Boolean).forEach(function (word) {
          var w = word.toLowerCase();
          if (MODS.indexOf(w) >= 0) {
            if (mod) rulesError('"' + mod + " " + w + '" has two modifiers in a row in ' + where);
            mod = w;
            return;
          }
          if (!c.names[w]) rulesError('"' + word + '" is not an object or a group, in ' + where);
          terms.push({ mod: mod, name: w });
          mod = "";
        });
        if (mod) rulesError('"' + mod + '" has no object after it in ' + where);
        return terms;
      }));
      return "";
    });
    return out;
  }
  function parseRule(text, c) {
    var where = 'the rule "' + text + '"';
    var parts = String(text).split("->");
    if (parts.length !== 2) rulesError(where + " needs one ->");
    var open = parts[0].indexOf("[");
    if (open < 0) rulesError(where + " needs a [ pattern ] before ->");
    var head = parts[0].slice(0, open).trim().toLowerCase().split(/\s+/).filter(Boolean);
    var dirs = ROUND;
    var late = false;
    head.forEach(function (w) {
      if (w === "late") late = true;
      else if (WAYS[w]) dirs = [w];
      else if (w === "horizontal") dirs = ["left", "right"];
      else if (w === "vertical") dirs = ["up", "down"];
      else rulesError('"' + w + '" is not late, a direction, horizontal or vertical, in ' + where);
    });
    var lhs = patternsOf(parts[0].slice(open), c, where);
    var rhs = patternsOf(parts[1], c, where);
    var cmds = parts[1].slice(parts[1].lastIndexOf("]") + 1).trim().toLowerCase().split(/\s+/).filter(Boolean);
    cmds.forEach(function (w) {
      if (w !== "cancel" && w !== "win" && SOUNDS.indexOf(w) < 0) rulesError('"' + w + '" is not cancel, win or a sound, in ' + where);
    });
    if (rhs.length && rhs.length !== lhs.length) rulesError(where + " needs as many [ patterns ] after -> as before it");
    var relative = false;
    var wide = false;
    lhs.forEach(function (p, i) {
      if (p.length > 1) wide = true;
      if (rhs.length && rhs[i].length !== p.length) rulesError(where + " needs as many cells after -> as before it");
      p.concat(rhs.length ? rhs[i] : []).forEach(function (cell, k) {
        cell.forEach(function (t) {
          if (/^[<>^v]$/.test(t.mod)) relative = true;
          // A group on the right stands for the object it matched on the left of the same cell.
          if (rhs.length && k >= p.length && t.mod !== "no" && c.names[t.name].length > 1 && !p[k - p.length].some(function (l) { return l.name === t.name && l.mod !== "no"; })) rulesError('the group "' + t.name + '" after -> must also be before it in the same cell, in ' + where);
        });
      });
    });
    // A rule of single cells with no relative arrows reads the same every way round.
    if (!wide && !relative && dirs.length > 1) dirs = ["right"];
    return { late: late, dirs: dirs, lhs: lhs, rhs: rhs, cmds: cmds };
  }
  function parseWin(text, c) {
    var m = /^\s*(all|some|no)\s+(\S+)(?:\s+on\s+(\S+))?\s*$/i.exec(String(text));
    if (!m) rulesError('the win condition "' + text + '" must read "all A on B", "some A", "some A on B", "no A" or "no A on B"');
    var a = m[2].toLowerCase();
    var b = m[3] ? m[3].toLowerCase() : "";
    if (!c.names[a] || (b && !c.names[b])) rulesError('the win condition "' + text + '" names something that is not an object or a group');
    if (m[1].toLowerCase() === "all" && !b) rulesError('the win condition "' + text + '" needs "on"');
    return { kind: m[1].toLowerCase(), a: a, b: b };
  }
  /**
   * Reads a puzzle: { layers: [[names...], ...] (bottom first; two objects of one layer never share a cell),
   * groups: { name: [objects] }, legend: { character: "objects in the cell" }, player: "player", rules: [...],
   * win: [...], levels: [[rows...], ...] }. Throws an Error that says what is wrong.
   */
  function rulesCompile(def) {
    def = def || {};
    var c = { layerOf: {}, names: {}, layers: 0, legend: {}, player: String(def.player || "player").toLowerCase(), rules: [], win: [], levels: [] };
    if (!Array.isArray(def.layers) || !def.layers.length) rulesError("layers is required: [[objects of the bottom layer], ...]");
    def.layers.forEach(function (layer, i) {
      (Array.isArray(layer) ? layer : [layer]).forEach(function (name) {
        name = String(name).toLowerCase();
        if (!/^[a-z][a-z0-9_]*$/.test(name) || MODS.indexOf(name) >= 0) rulesError('"' + name + '" cannot be an object name');
        if (c.names[name]) rulesError('"' + name + '" is in two layers');
        c.layerOf[name] = i;
        c.names[name] = [name];
      });
    });
    c.layers = def.layers.length;
    Object.keys(def.groups || {}).forEach(function (g) {
      var name = g.toLowerCase();
      if (c.names[name] || MODS.indexOf(name) >= 0) rulesError('the group "' + g + '" needs a name of its own');
      var list = def.groups[g].map(function (o) {
        o = String(o).toLowerCase();
        if (c.layerOf[o] === undefined) rulesError('the group "' + g + '" lists "' + o + '", which is not an object');
        return o;
      });
      c.names[name] = list;
    });
    if (!c.names[c.player]) rulesError('player "' + c.player + '" is not an object or a group');
    Object.keys(def.legend || {}).forEach(function (ch) {
      if (ch.length !== 1) rulesError('the legend key "' + ch + '" must be one character');
      c.legend[ch] = String(def.legend[ch]).toLowerCase().split(/\s+/).filter(Boolean).map(function (o) {
        if (c.layerOf[o] === undefined) rulesError('the legend "' + ch + '" lists "' + o + '", which is not an object');
        return o;
      });
    });
    c.rules = (def.rules || []).map(function (r) {
      return parseRule(r, c);
    });
    c.win = (def.win || []).map(function (w) {
      return parseWin(w, c);
    });
    c.levels = (def.levels || []).map(function (rows, n) {
      if (!Array.isArray(rows) || !rows.length) rulesError("level " + (n + 1) + " must be a list of rows");
      var w = String(rows[0]).length;
      rows.forEach(function (row) {
        if (String(row).length !== w) rulesError("level " + (n + 1) + " has rows of different lengths");
        String(row).split("").forEach(function (ch) {
          if (!c.legend[ch]) rulesError('level ' + (n + 1) + ' uses "' + ch + '", which is not in the legend');
        });
      });
      if (w > 40 || rows.length > 40) rulesError("level " + (n + 1) + " is larger than 40 by 40");
      return rows.map(String);
    });
    if (!c.levels.length) rulesError("levels is required");
    return c;
  }
  /** A board for a level (from 0), as plain data for the state. */
  function rulesLoad(c, level) {
    var rows = c.levels[clamp(Math.floor(Number(level) || 0), 0, c.levels.length - 1)];
    var b = { w: rows[0].length, h: rows.length, cells: [], moves: [], undo: [], won: false, turns: 0 };
    for (var y = 0; y < b.h; y++) {
      for (var x = 0; x < b.w; x++) {
        var cell = [];
        var move = [];
        for (var l = 0; l < c.layers; l++) { cell.push(""); move.push(""); }
        c.legend[rows[y][x]].forEach(function (o) {
          cell[c.layerOf[o]] = o;
        });
        b.cells.push(cell);
        b.moves.push(move);
      }
    }
    return b;
  }
  function held(c, b, i, name) {
    var list = c.names[name];
    for (var k = 0; k < list.length; k++) if (b.cells[i][c.layerOf[list[k]]] === list[k]) return list[k];
    return "";
  }
  // The objects a cell's terms matched, one per term ("" for a "no" term), or null when the cell does not match.
  function cellMatch(c, b, i, terms, d) {
    var got = [];
    for (var t = 0; t < terms.length; t++) {
      var term = terms[t];
      var o = held(c, b, i, term.name);
      if (term.mod === "no") {
        if (o) return null;
        got.push("");
        continue;
      }
      if (!o) return null;
      var m = b.moves[i][c.layerOf[o]];
      if (term.mod === "stationary" ? m : term.mod === "moving" ? !m || m === "action" : term.mod && m !== facing(term.mod, d)) return null;
      got.push(o);
    }
    return got;
  }
  function patternAt(c, b, x, y, pattern, d) {
    var cells = [];
    for (var k = 0; k < pattern.length; k++) {
      var cx = x + WAYS[d][0] * k;
      var cy = y + WAYS[d][1] * k;
      if (cx < 0 || cy < 0 || cx >= b.w || cy >= b.h) return null;
      var got = cellMatch(c, b, cy * b.w + cx, pattern[k], d);
      if (!got) return null;
      cells.push({ i: cy * b.w + cx, got: got });
    }
    return cells;
  }
  function patternAnywhere(c, b, pattern, d) {
    for (var y = 0; y < b.h; y++) for (var x = 0; x < b.w; x++) {
      var m = patternAt(c, b, x, y, pattern, d);
      if (m) return m;
    }
    return null;
  }
  function put(b, i, l, o, m) {
    if (b.cells[i][l] === o && (m === null || b.moves[i][l] === m)) return false;
    b.cells[i][l] = o;
    if (m !== null) b.moves[i][l] = m;
    return true;
  }
  // Rewrites the matched cells as the rule's right side says; true when the board changed.
  function rewrite(c, b, rule, found, d) {
    var changed = false;
    found.forEach(function (cells, p) {
      cells.forEach(function (cell, k) {
        var left = rule.lhs[p][k];
        var right = rule.rhs[p][k];
        left.forEach(function (t, n) {
          if (t.mod === "no" || right.some(function (r) { return r.name === t.name && r.mod !== "no"; })) return;
          if (put(b, cell.i, c.layerOf[cell.got[n]], "", "")) changed = true;
        });
        right.forEach(function (r) {
          if (r.mod === "no") {
            var gone = held(c, b, cell.i, r.name);
            if (gone && put(b, cell.i, c.layerOf[gone], "", "")) changed = true;
            return;
          }
          var o = r.name;
          var from = -1;
          left.forEach(function (t, n) { if (t.name === r.name && t.mod !== "no") from = n; });
          if (from >= 0) o = cell.got[from];
          var l = c.layerOf[o];
          var fresh = b.cells[cell.i][l] !== o;
          var m = r.mod === "stationary" ? "" : r.mod ? facing(r.mod, d) : fresh || (from >= 0 && left[from].mod) ? "" : null;
          if (put(b, cell.i, l, o, m)) changed = true;
        });
      });
    });
    return changed;
  }
  function runRules(c, b, late, cmds) {
    c.rules.forEach(function (rule) {
      if (rule.late !== late) return;
      for (var pass = 0; pass < 60; pass++) {
        var changed = false;
        for (var di = 0; di < rule.dirs.length; di++) {
          var d = rule.dirs[di];
          for (var y = 0; y < b.h; y++) for (var x = 0; x < b.w; x++) {
            var first = patternAt(c, b, x, y, rule.lhs[0], d);
            if (!first) continue;
            var found = [first];
            // Further patterns are conditions: each is matched wherever it first fits.
            for (var p = 1; p < rule.lhs.length && found; p++) {
              var more = patternAnywhere(c, b, rule.lhs[p], d);
              if (more) found.push(more);
              else found = null;
            }
            if (!found) continue;
            rule.cmds.forEach(function (w) { if (cmds.indexOf(w) < 0) cmds.push(w); });
            if (rule.rhs.length && rewrite(c, b, rule, found, d)) changed = true;
          }
        }
        if (!changed) break;
      }
    });
  }
  // Moves everything that wants to move and can: a cell of a layer holds one object, and the edge is a wall.
  function resolve(b) {
    var again = true;
    while (again) {
      again = false;
      for (var i = 0; i < b.cells.length; i++) {
        for (var l = 0; l < b.cells[i].length; l++) {
          var m = b.moves[i][l];
          if (!m || m === "action") continue;
          var x = (i % b.w) + WAYS[m][0];
          var y = Math.floor(i / b.w) + WAYS[m][1];
          if (x < 0 || y < 0 || x >= b.w || y >= b.h) { b.moves[i][l] = ""; continue; }
          var to = y * b.w + x;
          if (b.cells[to][l]) continue;
          b.cells[to][l] = b.cells[i][l];
          b.cells[i][l] = "";
          b.moves[i][l] = "";
          again = true;
        }
      }
    }
    b.moves.forEach(function (move) {
      for (var l = 0; l < move.length; l++) move[l] = "";
    });
  }
  function winMet(c, b, w) {
    var all = true;
    var some = false;
    for (var i = 0; i < b.cells.length; i++) {
      if (!held(c, b, i, w.a)) continue;
      if (!w.b || held(c, b, i, w.b)) some = true;
      else all = false;
    }
    return w.kind === "all" ? all : w.kind === "some" ? some : !some;
  }
  /**
   * One turn: the player goes "up", "down", "left" or "right" (or presses "action"), the rules run, things move, the
   * late rules run. Returns { moved, won, sounds }: whether anything changed, whether the level is won, and the sounds
   * the rules asked for (pass each to kit.sfx).
   */
  function rulesMove(c, b, dir) {
    var out = { moved: false, won: b.won, sounds: [] };
    if (b.won || (!WAYS[dir] && dir !== "action")) return out;
    var before = b.cells.map(function (cell) { return cell.slice(); });
    for (var i = 0; i < b.cells.length; i++) {
      var o = held(c, b, i, c.player);
      if (o) b.moves[i][c.layerOf[o]] = dir;
    }
    var cmds = [];
    runRules(c, b, false, cmds);
    resolve(b);
    runRules(c, b, true, cmds);
    resolve(b);
    var changed = b.cells.some(function (cell, n) {
      return cell.some(function (o, l) { return o !== before[n][l]; });
    });
    if (cmds.indexOf("cancel") >= 0) {
      b.cells = before;
      return out;
    }
    if (changed) {
      b.undo.push(before);
      if (b.undo.length > 100) b.undo.shift();
      b.turns++;
    }
    b.won = cmds.indexOf("win") >= 0 || (c.win.length > 0 && c.win.every(function (w) { return winMet(c, b, w); }));
    out.moved = changed;
    out.won = b.won;
    out.sounds = cmds.filter(function (w) { return SOUNDS.indexOf(w) >= 0; });
    return out;
  }
  /** Takes the last turn back; false when there is none. */
  function rulesUndo(b) {
    if (!b.undo.length) return false;
    b.cells = b.undo.pop();
    b.won = false;
    b.turns = Math.max(0, b.turns - 1);
    return true;
  }
  /** Calls fn(name, cx, cy, layer) for every object on the board, the bottom layer first: the order to draw in. */
  function rulesEach(b, fn) {
    var layers = b.cells.length ? b.cells[0].length : 0;
    for (var l = 0; l < layers; l++) for (var i = 0; i < b.cells.length; i++) if (b.cells[i][l]) fn(b.cells[i][l], i % b.w, Math.floor(i / b.w), l);
  }
  /** How many cells hold an object (or one of a group). */
  function rulesCount(c, b, name) {
    var n = 0;
    name = String(name).toLowerCase();
    if (!c.names[name]) return 0;
    for (var i = 0; i < b.cells.length; i++) if (held(c, b, i, name)) n++;
    return n;
  }
  var rules = Object.freeze({ compile: rulesCompile, load: rulesLoad, move: rulesMove, undo: rulesUndo, each: rulesEach, count: rulesCount });

  // ---- Story: interactive fiction written in a subset of Ink ----
  //
  // story.parse reads the lines once: knots (=== name ===), text, choices (* once, + every time, with a [label] and
  // an optional {condition}), diverts (-> knot, -> END, {condition: -> knot}), VAR and ~ for variables, and
  // {condition: text | other} or {variable} inside text. A tale is plain data in the game's state; story.choose moves it on.

  function storyError(m, line) {
    throw new Error("kit.story: " + m + (line ? ' (line "' + String(line).trim().slice(0, 60) + '")' : ""));
  }
  var OPS = [["||", "or"], ["&&", "and"], ["==", "!=", "<=", ">=", "<", ">"], ["+", "-"], ["*", "/", "%"]];
  // An expression as a tree: ["num", 2], ["var", "coins"], ["not", a], [">=", a, b].
  function parseExpr(text, line) {
    var toks = String(text).match(/\s*(\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|\|\||&&|==|!=|<=|>=|[-+*\/%<>!()])/g);
    if (!toks || toks.join("").replace(/\s+/g, "") !== String(text).replace(/\s+/g, "")) storyError('cannot read "' + text + '"', line);
    toks = toks.map(function (t) { return t.trim(); });
    var at = 0;
    function level(n) {
      if (n >= OPS.length) return unary();
      var a = level(n + 1);
      while (at < toks.length && OPS[n].indexOf(toks[at]) >= 0) {
        var op = toks[at++];
        a = [op === "or" ? "||" : op === "and" ? "&&" : op, a, level(n + 1)];
      }
      return a;
    }
    function unary() {
      var t = toks[at++];
      if (t === undefined) storyError('"' + text + '" ends too soon', line);
      if (t === "!" || t === "not") return ["not", unary()];
      if (t === "-") return ["-", ["num", 0], unary()];
      if (t === "(") {
        var a = level(0);
        if (toks[at++] !== ")") storyError('"' + text + '" is missing a )', line);
        return a;
      }
      if (/^\d/.test(t)) return ["num", Number(t)];
      if (t === "true") return ["num", 1];
      if (t === "false") return ["num", 0];
      if (/^[A-Za-z_]/.test(t)) return ["var", t];
      storyError('"' + t + '" is out of place in "' + text + '"', line);
    }
    var tree = level(0);
    if (at < toks.length) storyError('"' + toks[at] + '" is out of place in "' + text + '"', line);
    return tree;
  }
  // A variable's value, or how many times a knot of that name was visited (as in Ink).
  function valueOf(e, tale) {
    if (e[0] === "num") return e[1];
    if (e[0] === "var") return Object.hasOwn(tale.vars, e[1]) ? tale.vars[e[1]] : Object.hasOwn(tale.seen, e[1]) ? tale.seen[e[1]] : 0;
    if (e[0] === "not") return valueOf(e[1], tale) ? 0 : 1;
    var a = valueOf(e[1], tale);
    if (e[0] === "||") return a ? a : valueOf(e[2], tale);
    if (e[0] === "&&") return a ? valueOf(e[2], tale) : 0;
    var b = valueOf(e[2], tale);
    if (e[0] === "+") return a + b;
    if (e[0] === "-") return a - b;
    if (e[0] === "*") return a * b;
    if (e[0] === "/") return b ? a / b : 0;
    if (e[0] === "%") return b ? a % b : 0;
    if (e[0] === "==") return a === b ? 1 : 0;
    if (e[0] === "!=") return a !== b ? 1 : 0;
    if (e[0] === "<") return a < b ? 1 : 0;
    if (e[0] === ">") return a > b ? 1 : 0;
    if (e[0] === "<=") return a <= b ? 1 : 0;
    return a >= b ? 1 : 0;
  }
  // Text with {condition: this | that} and {value} in it, as parts to put together when it is shown.
  function parseText(text, line) {
    var parts = [];
    var rest = String(text);
    while (rest) {
      var open = rest.indexOf("{");
      if (open < 0) { parts.push(rest); break; }
      var close = rest.indexOf("}", open);
      if (close < 0) storyError("a { is never closed", line);
      if (open) parts.push(rest.slice(0, open));
      var inner = rest.slice(open + 1, close);
      var colon = inner.indexOf(":");
      if (colon < 0) parts.push(["val", parseExpr(inner, line)]);
      else {
        var sides = inner.slice(colon + 1).split("|");
        parts.push(["if", parseExpr(inner.slice(0, colon), line), sides[0], sides.length > 1 ? sides.slice(1).join("|") : ""]);
      }
      rest = rest.slice(close + 1);
    }
    return parts;
  }
  function showText(parts, tale) {
    return parts.map(function (p) {
      if (typeof p === "string") return p;
      if (p[0] === "val") return String(Math.round(valueOf(p[1], tale) * 100) / 100);
      return valueOf(p[1], tale) ? p[2] : p[3];
    }).join("").replace(/\s+/g, " ").trim();
  }
  /** Reads a story from its lines (or one text with line breaks). Throws an Error that says what is wrong. */
  function storyParse(lines) {
    if (!Array.isArray(lines)) lines = String(lines).split("\n");
    var st = { vars: {}, knots: {}, first: "" };
    var knot = null;
    var into = null; // the list that the next line is added to: the knot's own, or a choice's
    var diverts = [];
    var content = function (text, line) {
      // {condition: -> knot} on a line of its own goes there only when the condition holds.
      var when = /^\{([^:{}]+):\s*->\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}$/.exec(text.trim());
      if (when) {
        into.push(["go", when[2], parseExpr(when[1], line)]);
        diverts.push([when[2], line]);
        return;
      }
      var m = /^(.*?)\s*->\s*([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(text);
      var words = m ? m[1] : text;
      if (words.trim()) into.push(["text", parseText(words, line)]);
      if (m) {
        into.push(["go", m[2]]);
        diverts.push([m[2], line]);
      }
    };
    lines.forEach(function (raw) {
      var line = String(raw).replace(/\/\/.*$/, "").trim();
      if (!line) return;
      var m;
      if ((m = /^VAR\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line))) {
        st.vars[m[1]] = valueOf(parseExpr(m[2], line), { vars: st.vars, seen: {} });
        return;
      }
      if ((m = /^={2,}\s*([A-Za-z_][A-Za-z0-9_]*)\s*=*$/.exec(line))) {
        if (st.knots[m[1]] || m[1] === "END") storyError('the knot "' + m[1] + '" is there twice, or is END', line);
        knot = st.knots[m[1]] = { lines: [], choices: [] };
        into = knot.lines;
        if (!st.first) st.first = m[1];
        return;
      }
      if (!knot) storyError("the story must start with a knot: === name ===", line);
      if ((m = /^~\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line))) {
        into.push(["set", m[1], parseExpr(m[2], line)]);
        return;
      }
      if ((m = /^([*+])\s*(?:\{([^}]*)\}\s*)?(.*)$/.exec(line))) {
        var rest = m[3];
        var label = /^\[([^\]]*)\]\s*(.*)$/.exec(rest);
        var choice = { once: m[1] === "*", cond: m[2] ? parseExpr(m[2], line) : null, label: null, body: [] };
        knot.choices.push(choice);
        into = choice.body;
        if (label) {
          choice.label = parseText(label[1], line);
          content(label[2], line);
        } else {
          var plain = /^(.*?)\s*(->\s*[A-Za-z_][A-Za-z0-9_]*)?\s*$/.exec(rest);
          choice.label = parseText(plain[1], line);
          content(rest, line);
        }
        if (!choice.label.length) storyError("a choice needs words", line);
        return;
      }
      content(line, line);
    });
    if (!st.first) storyError("the story has no knots");
    diverts.forEach(function (d) {
      if (d[0] !== "END" && !st.knots[d[0]]) storyError('-> ' + d[0] + " goes to a knot that is not there", d[1]);
    });
    return st;
  }
  // Runs a list of lines; returns the knot to go to next, "END", or "" when the list ran out.
  function runLines(list, tale) {
    for (var i = 0; i < list.length; i++) {
      var op = list[i];
      if (op[0] === "text") {
        var t = showText(op[1], tale);
        if (t) tale.text.push(t);
      } else if (op[0] === "set") tale.vars[op[1]] = valueOf(op[2], tale);
      else if (op[0] === "go" && (!op[2] || valueOf(op[2], tale))) return op[1];
    }
    return "";
  }
  function offer(st, tale) {
    tale.choices = [];
    st.knots[tale.knot].choices.forEach(function (ch, i) {
      if (ch.once && tale.used[tale.knot + "/" + i]) return;
      if (ch.cond && !valueOf(ch.cond, tale)) return;
      tale.choices.push({ label: showText(ch.label, tale), i: i });
    });
    if (!tale.choices.length) tale.ended = true;
  }
  function goTo(st, tale, knot) {
    for (var hops = 0; hops < 50 && knot; hops++) {
      if (knot === "END") {
        tale.ended = true;
        tale.choices = [];
        return;
      }
      tale.knot = knot;
      tale.seen[knot] = (tale.seen[knot] || 0) + 1;
      knot = runLines(st.knots[knot].lines, tale);
    }
    offer(st, tale);
  }
  /** A tale at the start of a story: { text: [paragraphs], choices: [{ label }], vars, ended }, plain data for the state. */
  function storyBegin(st) {
    var tale = { knot: "", vars: {}, seen: {}, used: {}, text: [], choices: [], ended: false, turns: 0 };
    for (var k in st.vars) if (Object.hasOwn(st.vars, k)) tale.vars[k] = st.vars[k];
    goTo(st, tale, st.first);
    return tale;
  }
  /**
   * Takes choice n of tale.choices. The tale's text becomes what follows. A choice whose lines end without a divert
   * comes back to the same knot's remaining choices; the story ends at -> END or when no choice is left.
   */
  function storyChoose(st, tale, n) {
    var pick = tale.choices[n];
    if (tale.ended || !pick) return tale;
    var from = tale.knot;
    var ch = st.knots[from].choices[pick.i];
    if (ch.once) tale.used[from + "/" + pick.i] = true;
    tale.text = [];
    tale.turns++;
    var next = runLines(ch.body, tale);
    if (next) goTo(st, tale, next);
    else offer(st, tale);
    return tale;
  }
  /** Text broken into lines of at most `chars` characters, at spaces. */
  function wrap(text, chars) {
    chars = clamp(Math.floor(Number(chars) || 40), 4, 60);
    var out = [];
    var line = "";
    String(text).split(/\s+/).filter(Boolean).forEach(function (word) {
      while (word.length > chars) {
        if (line) { out.push(line); line = ""; }
        out.push(word.slice(0, chars));
        word = word.slice(chars);
      }
      if (line && line.length + 1 + word.length > chars) { out.push(line); line = word; }
      else line = line ? line + " " + word : word;
    });
    if (line) out.push(line);
    return out;
  }
  /**
   * A tale as a page: its text at the top of the box { x, y, w, h } and its choices as buttons at the bottom.
   * Options: size (11), pick (the highlighted choice), ink, muted, fill, accent (colours). Returns { shapes, boxes }:
   * boxes[n] is the button of choice n, for kit.pointer.inside.
   */
  function storyView(tale, box, o) {
    o = o || {};
    var size = Number(o.size) || 11;
    var chars = Math.floor((box.w - 16) / (size * 0.54));
    var lineH = Math.round(size * 1.45);
    var shapes = [];
    var boxes = [];
    var y = box.y + box.h;
    for (var n = tale.choices.length - 1; n >= 0; n--) {
      var lines = wrap(tale.choices[n].label, chars - 2).slice(0, 3);
      var h = lines.length * lineH + 10;
      y -= h + 6;
      boxes[n] = { x: box.x, y: y, w: box.w, h: h };
    }
    boxes.forEach(function (b, k) {
      var on = k === o.pick;
      shapes.push(["rect", b.x, b.y, b.w, b.h, on ? o.accent || "a1" : o.fill || "card2", 6]);
      wrap(tale.choices[k].label, chars - 2).slice(0, 3).forEach(function (line, r) {
        shapes.push(["text", b.x + 10, b.y + 5 + lineH * (r + 0.5), line, on ? o.onAccent || "ink" : o.ink || "fg", size, "left"]);
      });
    });
    var all = [];
    tale.text.forEach(function (para, k) {
      if (k) all.push("");
      wrap(para, chars).forEach(function (line) { all.push(line); });
    });
    var room = Math.max(1, Math.floor((y - box.y - 4) / lineH));
    if (all.length > room) all = all.slice(all.length - room);
    all.forEach(function (line, r) {
      if (line) shapes.push(["text", box.x + 4, box.y + lineH * (r + 0.5), line, o.ink || "fg", size, "left"]);
    });
    return { shapes: shapes, boxes: boxes };
  }
  var story = Object.freeze({ parse: storyParse, begin: storyBegin, choose: storyChoose, wrap: wrap, view: storyView });

  // ---- Music: a tune written as notes, played by the runtime on a loop ----

  var SCALE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var WAVES = ["triangle", "square", "sawtooth", "sine"];
  // "C4 E4 G4:2 -" as [[hertz, beats], ...]: a note is a letter, an optional # or b, an octave from 1 to 7 and an
  // optional :beats; "-" is a rest. Anything else is left out.
  var DRUMS = { kick: -1, snare: -2, hat: -3 };
  function voiceOf(text) {
    var out = [];
    String(text).trim().split(/\s+/).slice(0, 257).forEach(function (tok) {
      var drum = /^(kick|snare|hat)(?::(\d+(?:\.\d+)?))?$/.exec(tok);
      if (drum) return out.push([DRUMS[drum[1]], clamp(Number(drum[2]) || 1, 0.25, 16)]);
      var m = /^([A-Ga-g])([#b]?)([1-7])(?::(\d+(?:\.\d+)?))?$/.exec(tok);
      var rest = /^-(?::(\d+(?:\.\d+)?))?$/.exec(tok);
      if (m) {
        var semis = SCALE[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12 - 9;
        out.push([Math.round(440 * Math.pow(2, semis / 12) * 10) / 10, clamp(Number(m[4]) || 1, 0.25, 16)]);
      } else if (rest) out.push([0, clamp(Number(rest[1]) || 1, 0.25, 16)]);
    });
    return out;
  }
  /**
   * Asks the runtime to play a tune, over and over: kit.music(s, "C4 E4 G4:2 - A3"), or up to three voices as a list.
   * Options: tempo (beats a minute, 120), wave ("triangle", "square", "sawtooth" or "sine"), volume (0 to 1), loop
   * (false to play once). The same tune asked for again keeps playing; kit.music(s, null) stops it.
   */
  function music(s, tune, o) {
    var e = fxOf(s);
    o = o || {};
    var voices = tune ? (Array.isArray(tune) ? tune : [tune]).slice(0, 3).map(voiceOf).filter(function (v) { return v.length > 0; }) : [];
    if (!voices.length) {
      e.music = null;
      return s;
    }
    var key = JSON.stringify([tune, o.tempo, o.wave, o.volume, o.loop]);
    if (e.music && e.music.key === key) return s;
    // A voice that starts with ~square (or another wave) plays in that wave, whatever the tune's own is.
    var waves = (Array.isArray(tune) ? tune : [tune]).slice(0, 3).filter(function (v) { return voiceOf(v).length > 0; }).map(function (v) {
      var m = /^\s*~([a-z]+)\s/.exec(String(v));
      return m && WAVES.indexOf(m[1]) >= 0 ? m[1] : "";
    });
    e.music = { key: key, n: ++e.n, voices: voices, waves: waves, tempo: clamp(Number(o.tempo) || 120, 40, 240), wave: WAVES.indexOf(o.wave) >= 0 ? o.wave : "triangle", volume: o.volume === undefined ? 0.5 : clamp(Number(o.volume) || 0, 0, 1), loop: o.loop !== false };
    return s;
  }

  // ---- Paths and cells: finding ways and patterns on a grid ----

  var STEPS4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  var STEPS8 = STEPS4.concat([[1, 1], [-1, 1], [-1, -1], [1, -1]]);
  var PATH_MAX = 6400;
  /**
   * The shortest way across a grid of w by h cells, from [x, y] to [x, y], as a list of cells that starts after
   * `from` and ends on `to`; [] when they are the same cell, null when there is no way. blocked(x, y) says which
   * cells cannot be entered. Options: diagonal (true to step corner to corner).
   */
  function pathFind(w, h, from, to, blocked, o) {
    var steps = o && o.diagonal ? STEPS8 : STEPS4;
    w = Math.floor(w);
    h = Math.floor(h);
    if (!(w > 0 && h > 0) || w * h > PATH_MAX) return null;
    var inGrid = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h; };
    if (!inGrid(from[0], from[1]) || !inGrid(to[0], to[1])) return null;
    var start = from[1] * w + from[0];
    var goal = to[1] * w + to[0];
    if (start === goal) return [];
    var cost = {};
    var came = {};
    var open = [[0, start]];
    cost[start] = 0;
    while (open.length) {
      // The open list is small on a game's grid: the cheapest is found by a pass.
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      var at = open.splice(bi, 1)[0][1];
      if (at === goal) break;
      var ax = at % w;
      var ay = Math.floor(at / w);
      for (var k = 0; k < steps.length; k++) {
        var nx = ax + steps[k][0];
        var ny = ay + steps[k][1];
        if (!inGrid(nx, ny)) continue;
        var n = ny * w + nx;
        if (n !== goal && blocked && blocked(nx, ny)) continue;
        if (n === goal && blocked && blocked(nx, ny)) continue;
        var c = cost[at] + (k < 4 ? 1 : 1.414);
        if (cost[n] !== undefined && cost[n] <= c) continue;
        cost[n] = c;
        came[n] = at;
        var dx = Math.abs(nx - to[0]);
        var dy = Math.abs(ny - to[1]);
        open.push([c + (steps.length > 4 ? Math.max(dx, dy) + 0.414 * Math.min(dx, dy) : dx + dy), n]);
      }
    }
    if (came[goal] === undefined) return null;
    var out = [];
    for (var p = goal; p !== start; p = came[p]) out.unshift([p % w, Math.floor(p / w)]);
    return out;
  }
  /**
   * How many steps every cell is from a cell (or from the nearest of a list of cells): rows of numbers, -1 where
   * there is no way. For many chasers of one target: each steps to its neighbour with the lowest number.
   */
  function pathReach(w, h, from, blocked, max) {
    var dist = grid(w, h, -1);
    var queue = [];
    (Array.isArray(from[0]) ? from : [from]).forEach(function (c) {
      if (c[0] >= 0 && c[1] >= 0 && c[0] < w && c[1] < h && w * h <= PATH_MAX) {
        dist[c[1]][c[0]] = 0;
        queue.push(c);
      }
    });
    max = max === undefined ? Infinity : Number(max);
    for (var i = 0; i < queue.length; i++) {
      var d = dist[queue[i][1]][queue[i][0]];
      if (d >= max) continue;
      for (var k = 0; k < 4; k++) {
        var nx = queue[i][0] + STEPS4[k][0];
        var ny = queue[i][1] + STEPS4[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || dist[ny][nx] >= 0 || (blocked && blocked(nx, ny))) continue;
        dist[ny][nx] = d + 1;
        queue.push([nx, ny]);
      }
    }
    return dist;
  }
  /** The cells on a straight line between two cells, both included. */
  function pathLine(x0, y0, x1, y1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var out = [];
    var dx = Math.abs(x1 - x0);
    var dy = -Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1;
    var sy = y0 < y1 ? 1 : -1;
    var err = dx + dy;
    for (var n = 0; n < 2000; n++) {
      out.push([x0, y0]);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return out;
  }
  /** Whether nothing blocked stands between two cells (the two cells themselves do not count). */
  function pathSight(x0, y0, x1, y1, blocked) {
    var cells = pathLine(x0, y0, x1, y1);
    for (var i = 1; i < cells.length - 1; i++) if (blocked(cells[i][0], cells[i][1])) return false;
    return true;
  }
  var path = Object.freeze({ find: pathFind, reach: pathReach, line: pathLine, sight: pathSight });

  function blank(v, empty) {
    return v === empty || v === undefined || v === null;
  }
  /**
   * The rows and columns of `min` or more equal cells in a row (3 by default): [[[x, y], ...], ...]. For matching
   * games. `empty` is the value of a cell with nothing in it (0).
   */
  function cellRuns(g, min, empty) {
    min = Math.max(2, Math.floor(Number(min) || 3));
    if (empty === undefined) empty = 0;
    var out = [];
    var h = g.length;
    var w = h ? g[0].length : 0;
    var scan = function (len, at) {
      var run = [];
      for (var i = 0; i <= len; i++) {
        var c = i < len ? at(i) : null;
        if (c && run.length && g[c[1]][c[0]] === g[run[0][1]][run[0][0]] && !blank(g[c[1]][c[0]], empty)) { run.push(c); continue; }
        if (run.length >= min) out.push(run);
        run = c && !blank(g[c[1]][c[0]], empty) ? [c] : [];
      }
    };
    for (var y = 0; y < h; y++) scan(w, function (i) { return [i, y]; });
    for (var x = 0; x < w; x++) scan(h, function (i) { return [x, i]; });
    return out;
  }
  /** The cells joined to x, y that hold the same value, side by side: [[x, y], ...]. */
  function cellFlood(g, x, y) {
    var h = g.length;
    var w = h ? g[0].length : 0;
    if (x < 0 || y < 0 || x >= w || y >= h) return [];
    var v = g[y][x];
    var seen = {};
    var out = [[x, y]];
    seen[y * w + x] = true;
    for (var i = 0; i < out.length; i++) {
      for (var k = 0; k < 4; k++) {
        var nx = out[i][0] + STEPS4[k][0];
        var ny = out[i][1] + STEPS4[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx] || g[ny][nx] !== v) continue;
        seen[ny * w + nx] = true;
        out.push([nx, ny]);
      }
    }
    return out;
  }
  /** Lets every cell fall down into the empty cells below it. Changes the grid; returns how many cells moved. */
  function cellFall(g, empty) {
    if (empty === undefined) empty = 0;
    var moved = 0;
    var h = g.length;
    var w = h ? g[0].length : 0;
    for (var x = 0; x < w; x++) {
      var floor = h - 1;
      for (var y = h - 1; y >= 0; y--) {
        if (blank(g[y][x], empty)) continue;
        if (y !== floor) {
          g[floor][x] = g[y][x];
          g[y][x] = empty;
          moved++;
        }
        floor--;
      }
    }
    return moved;
  }
  /** The cells beside a cell that are on the grid: [[x, y], ...]; with `diagonal`, the corners too. */
  function cellAround(g, x, y, diagonal) {
    var h = g.length;
    var w = h ? g[0].length : 0;
    return (diagonal ? STEPS8 : STEPS4).map(function (s) { return [x + s[0], y + s[1]]; }).filter(function (c) { return c[0] >= 0 && c[1] >= 0 && c[0] < w && c[1] < h; });
  }
  var cells = Object.freeze({ runs: cellRuns, flood: cellFlood, fall: cellFall, around: cellAround });

  // ---- Think: an opponent for a two-player board game ----

  var THINK_MAX = 20000;
  /**
   * The best move for `player` (1 or 2) in a game of turns, by looking ahead. The game is described by functions:
   * moves(position, player) lists the moves, play(position, move, player) returns the NEW position (it must not
   * change the old one), score(position, player) says how good a position is for a player (higher is better; a won
   * game should score very high), and over(position) says whether the game has ended. Options: depth (how many turns
   * ahead, 4), rand (to pick among equally good moves). Returns { move, score }; move is null when there is none.
   * It stops looking after 20,000 positions, so a step stays quick: use a lower depth for a game with many moves.
   */
  function thinkBest(position, player, game, o) {
    o = o || {};
    var depth = clamp(Math.floor(Number(o.depth) || 4), 1, 12);
    var budget = { n: THINK_MAX };
    var other = function (p) { return p === 1 ? 2 : 1; };
    var look = function (pos, who, d, lo, hi) {
      budget.n--;
      if (d === 0 || budget.n <= 0 || game.over(pos)) return game.score(pos, who) - game.score(pos, other(who));
      var list = game.moves(pos, who);
      if (!list.length) return game.score(pos, who) - game.score(pos, other(who));
      var best = -Infinity;
      for (var i = 0; i < list.length; i++) {
        // A win sooner is better than the same win later.
        var v = -look(game.play(pos, list[i], who), other(who), d - 1, -hi, -lo) * 0.99;
        if (v > best) best = v;
        if (v > lo) lo = v;
        if (lo >= hi) break;
      }
      return best;
    };
    var list = game.over(position) ? [] : game.moves(position, player);
    var out = { move: null, score: 0 };
    var top = -Infinity;
    var ties = [];
    for (var i = 0; i < list.length; i++) {
      var v = -look(game.play(position, list[i], player), other(player), depth - 1, -Infinity, Infinity);
      if (v > top + 1e-9) { top = v; ties = [list[i]]; }
      else if (Math.abs(v - top) <= 1e-9) ties.push(list[i]);
    }
    if (ties.length) {
      out.move = o.rand ? ties[Math.floor(o.rand() * ties.length)] : ties[0];
      out.score = top;
    }
    return out;
  }
  var think = Object.freeze({ best: thinkBest, max: THINK_MAX });

  // ---- Cards: a deck, and a card as shapes ----

  var SUITS = ["spades", "hearts", "diamonds", "clubs"];
  var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  var PIPS = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" };
  /** The 52 cards in order: [{ rank: 1 to 13, suit: "spades" | "hearts" | "diamonds" | "clubs" }, ...]. Shuffle it with kit.shuffle. */
  function deck() {
    var out = [];
    SUITS.forEach(function (suit) {
      for (var rank = 1; rank <= 13; rank++) out.push({ rank: rank, suit: suit });
    });
    return out;
  }
  function cardRed(card) {
    return card.suit === "hearts" || card.suit === "diamonds";
  }
  /** A card's short name ("A", "10", "K") and its full one ("Ace of spades"). */
  function cardName(card, long) {
    var r = RANKS[clamp(Math.floor(card.rank), 1, 13) - 1];
    if (!long) return r;
    return ({ A: "Ace", J: "Jack", Q: "Queen", K: "King" }[r] || r) + " of " + card.suit;
  }
  /**
   * A card as shapes, w wide and h high with its corner at x, y. Options: down (true shows the back), lit (true puts
   * an accent edge round it, for the chosen card), back (the colour of the back). A card with no rank is an empty place.
   */
  function cardDraw(card, x, y, w, h, o) {
    o = o || {};
    var r = Math.max(2, w * 0.12);
    var out = [];
    if (o.lit) out.push(["rect", x - 2, y - 2, w + 4, h + 4, "a1", r + 2]);
    if (!card || !card.rank) return out.concat([["rect", x, y, w, h, "line", r], ["rect", x + 1.5, y + 1.5, w - 3, h - 3, "bg", r]]);
    if (o.down) return out.concat([["rect", x, y, w, h, "#f4f1ea", r], ["rect", x + 2.5, y + 2.5, w - 5, h - 5, o.back || "#3d6fd4", Math.max(1, r - 2)]]);
    var ink = cardRed(card) ? "#c8322d" : "#1c1f26";
    var pip = PIPS[card.suit] || "";
    out.push(["rect", x, y, w, h, "#f4f1ea", r]);
    out.push(["text", x + w * 0.24, y + h * 0.17, cardName(card), ink, Math.max(5, w * 0.3)]);
    out.push(["text", x + w * 0.24, y + h * 0.37, pip, ink, Math.max(5, w * 0.26)]);
    out.push(["text", x + w * 0.56, y + h * 0.66, pip, ink, Math.max(6, w * 0.56)]);
    return out;
  }
  var cards = Object.freeze({ deck: deck, red: cardRed, name: cardName, draw: cardDraw, suits: SUITS.slice() });

  // ---- Balls: round things that roll, bounce and knock each other ----

  /** A ball: { x, y, r, vx, vy, m }. Options: vx, vy, m (its weight, 1), still (true for a peg that never moves). */
  function ball(x, y, r, o) {
    o = o || {};
    return { x: x, y: y, r: r, vx: Number(o.vx) || 0, vy: Number(o.vy) || 0, m: Math.max(0.01, Number(o.m) || 1), still: Boolean(o.still) };
  }
  /**
   * One step for a list of balls. Options: gravity (units a second, squared), bounce (0 to 1: how much speed a hit
   * keeps, 0.9), drag (0 to 1: the share of speed lost each second, for a table: 0), bounds ({ x, y, w, h }: the
   * walls round them), boxes ([{ x, y, w, h }]: things that do not move). Returns the hits of this step,
   * [{ a, b, speed }]: a is a ball's place in the list; b is another ball's, or "wall" or "box".
   */
  function ballsStep(list, o) {
    o = o || {};
    var g = Number(o.gravity) || 0;
    var keep = o.bounce === undefined ? 0.9 : clamp(Number(o.bounce) || 0, 0, 1);
    var slow = Math.pow(1 - clamp(Number(o.drag) || 0, 0, 0.999), 1 / 120);
    var bounds = o.bounds;
    var boxes = o.boxes || [];
    var found = [];
    var n = Math.min(list.length, 120);
    // Two half steps, so fast balls meet instead of passing through.
    for (var half = 0; half < 2; half++) {
      for (var i = 0; i < n; i++) {
        var a = list[i];
        if (a.still) continue;
        a.vy += g / 120;
        a.vx *= slow;
        a.vy *= slow;
        var cap = a.r * 100;
        a.x += clamp(a.vx, -cap, cap) / 120;
        a.y += clamp(a.vy, -cap, cap) / 120;
        if (bounds) {
          var was = found.length;
          if (a.x - a.r < bounds.x && a.vx < 0) { a.x = bounds.x + a.r; found.push({ a: i, b: "wall", speed: -a.vx }); a.vx = -a.vx * keep; }
          if (a.x + a.r > bounds.x + bounds.w && a.vx > 0) { a.x = bounds.x + bounds.w - a.r; found.push({ a: i, b: "wall", speed: a.vx }); a.vx = -a.vx * keep; }
          if (a.y - a.r < bounds.y && a.vy < 0) { a.y = bounds.y + a.r; found.push({ a: i, b: "wall", speed: -a.vy }); a.vy = -a.vy * keep; }
          if (a.y + a.r > bounds.y + bounds.h && a.vy > 0) { a.y = bounds.y + bounds.h - a.r; found.push({ a: i, b: "wall", speed: a.vy }); a.vy = -a.vy * keep; }
          // A ball resting on the floor stays there instead of trembling.
          if (found.length > was && g && Math.abs(a.vy) < g / 40) a.vy = 0;
        }
        for (var k = 0; k < boxes.length; k++) {
          var bx = boxes[k];
          var px = clamp(a.x, bx.x, bx.x + bx.w);
          var py = clamp(a.y, bx.y, bx.y + bx.h);
          var ox = a.x - px;
          var oy = a.y - py;
          var d2 = ox * ox + oy * oy;
          if (d2 >= a.r * a.r) continue;
          var d = Math.sqrt(d2);
          var nx, ny;
          if (d > 0.0001) { nx = ox / d; ny = oy / d; }
          else {
            // The centre is inside the box: out by the nearest side.
            var l = a.x - bx.x, r = bx.x + bx.w - a.x, t = a.y - bx.y, u = bx.y + bx.h - a.y;
            var m = Math.min(l, r, t, u);
            nx = m === l ? -1 : m === r ? 1 : 0;
            ny = m === t ? -1 : m === u ? 1 : 0;
            if (nx) ny = 0;
            d = -m;
          }
          a.x += nx * (a.r - d);
          a.y += ny * (a.r - d);
          var vn = a.vx * nx + a.vy * ny;
          if (vn < 0) {
            a.vx -= (1 + keep) * vn * nx;
            a.vy -= (1 + keep) * vn * ny;
            found.push({ a: i, b: "box", speed: -vn });
          }
        }
      }
      for (i = 0; i < n; i++) {
        for (var j = i + 1; j < n; j++) {
          var p = list[i];
          var q = list[j];
          if (p.still && q.still) continue;
          var ddx = q.x - p.x;
          var ddy = q.y - p.y;
          var reach = p.r + q.r;
          var dd = ddx * ddx + ddy * ddy;
          if (dd >= reach * reach) continue;
          var dist2 = Math.sqrt(dd) || 0.0001;
          var ux = ddx / dist2;
          var uy = ddy / dist2;
          var wp = p.still ? 0 : 1 / p.m;
          var wq = q.still ? 0 : 1 / q.m;
          var push = (reach - dist2) / (wp + wq);
          p.x -= ux * push * wp;
          p.y -= uy * push * wp;
          q.x += ux * push * wq;
          q.y += uy * push * wq;
          var closing = (p.vx - q.vx) * ux + (p.vy - q.vy) * uy;
          if (closing <= 0) continue;
          var jolt = ((1 + keep) * closing) / (wp + wq);
          p.vx -= jolt * wp * ux;
          p.vy -= jolt * wp * uy;
          q.vx += jolt * wq * ux;
          q.vy += jolt * wq * uy;
          found.push({ a: i, b: j, speed: closing });
        }
      }
    }
    return found;
  }
  /** Whether every ball has all but stopped: the moment to let the player shoot again. */
  function ballsRest(list, speed) {
    speed = Number(speed) || 4;
    return list.every(function (b) { return b.still || Math.abs(b.vx) + Math.abs(b.vy) < speed; });
  }
  var balls = Object.freeze({ ball: ball, step: ballsStep, rest: ballsRest });

  // ---- UI: buttons on the board, for menus, level pickers and boards you tap ----

  /** n boxes of height h in a column inside a box, `gap` apart, from the top (or from the bottom with o.bottom). */
  function uiColumn(box, n, h, gap, o) {
    gap = gap === undefined ? 6 : gap;
    var y = o && o.bottom ? box.y + box.h - n * h - (n - 1) * gap : box.y;
    var out = [];
    for (var i = 0; i < n; i++) out.push({ x: box.x, y: y + i * (h + gap), w: box.w, h: h });
    return out;
  }
  /** cols by rows boxes filling a box, `gap` apart, row by row. */
  function uiGrid(box, cols, rows, gap) {
    gap = gap === undefined ? 6 : gap;
    var w = (box.w - gap * (cols - 1)) / cols;
    var h = (box.h - gap * (rows - 1)) / rows;
    var out = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) out.push({ x: box.x + c * (w + gap), y: box.y + r * (h + gap), w: w, h: h });
    return out;
  }
  /**
   * Which of the boxes the player chose this step, or -1. Arrows move a highlight kept in state.pick (o.cols says how
   * many boxes a row holds, so up and down move by a row), the action key takes it, and a tap takes the box under it.
   */
  function uiPick(s, input, boxes, o) {
    var n = boxes.length;
    if (!n) return -1;
    var cols = Math.max(1, Math.floor((o && o.cols) || 1));
    var at = clamp(Math.floor(Number(s.pick) || 0), 0, n - 1);
    if (cols === 1) {
      if (input.hit.down || input.hit.right) at = (at + 1) % n;
      if (input.hit.up || input.hit.left) at = (at + n - 1) % n;
    } else {
      if (input.hit.right) at = (at + 1) % n;
      if (input.hit.left) at = (at + n - 1) % n;
      if (input.hit.down && at + cols < n) at += cols;
      if (input.hit.up && at - cols >= 0) at -= cols;
    }
    s.pick = at;
    var p = input.pointer;
    if (p && p.hit) {
      for (var i = 0; i < n; i++) if (inside(p, boxes[i])) { s.pick = i; return i; }
    }
    return input.hit.a ? at : -1;
  }
  /** Buttons as shapes: one for each box, with its label; `pick` is the highlighted one. Options: size, fill, ink, accent, onAccent, radius. */
  function uiButtons(boxes, labels, pick, o) {
    o = o || {};
    var out = [];
    boxes.forEach(function (b, i) {
      var on = i === pick;
      out.push(["rect", b.x, b.y, b.w, b.h, on ? o.accent || "a1" : o.fill || "card2", o.radius === undefined ? 6 : o.radius]);
      var label = labels && labels[i] !== undefined ? String(labels[i]) : "";
      if (label) out.push(["text", b.x + b.w / 2, b.y + b.h / 2, label, on ? o.onAccent || "ink" : o.ink || "fg", o.size || Math.min(13, Math.max(7, b.h * 0.42))]);
    });
    return out;
  }
  var ui = Object.freeze({ column: uiColumn, grid: uiGrid, pick: uiPick, buttons: uiButtons });

  // ---- Tweens: a value that glides from one number to another, kept in the state ----

  var TWEEN_MAX = 64;
  /**
   * Starts a glide called `name` from one number to another over some seconds: kit.tween.to(s, "drop", 0, 120, 0.3,
   * "bounce"). The eases are those of kit.ease ("out" by default). It lives in s.tweens, so a replay shows the same.
   */
  function tweenTo(s, name, from, to, secs, how) {
    if (!s.tweens || typeof s.tweens !== "object") s.tweens = {};
    name = String(name);
    if (!Object.prototype.hasOwnProperty.call(s.tweens, name) && Object.keys(s.tweens).length >= TWEEN_MAX) return s;
    s.tweens[name] = { from: Number(from) || 0, to: Number(to) || 0, t: 0, d: Math.max(1, Math.round(clamp(Number(secs) || 0, 0, 30) * 60)), ease: typeof ease[how] === "function" ? how : "out" };
    return s;
  }
  /** Moves every glide on by one step: call it once in step. */
  function tweenStep(s) {
    var t = s.tweens;
    if (t) for (var k in t) if (Object.prototype.hasOwnProperty.call(t, k) && t[k].t < t[k].d) t[k].t++;
    return s;
  }
  /** Where a glide is now; `dflt` when there is none by that name. */
  function tweenAt(s, name, dflt) {
    var t = s.tweens && Object.prototype.hasOwnProperty.call(s.tweens, name) ? s.tweens[name] : null;
    if (!t) return dflt === undefined ? 0 : dflt;
    return t.from + (t.to - t.from) * ease[t.ease](t.t / t.d);
  }
  /** Whether a glide has arrived (or was never started). */
  function tweenDone(s, name) {
    var t = s.tweens && Object.prototype.hasOwnProperty.call(s.tweens, name) ? s.tweens[name] : null;
    return !t || t.t >= t.d;
  }
  /** Forgets a glide, or all of them without a name. */
  function tweenClear(s, name) {
    if (!s.tweens) return s;
    if (name === undefined) s.tweens = {};
    else delete s.tweens[name];
    return s;
  }
  var tween = Object.freeze({ to: tweenTo, step: tweenStep, at: tweenAt, done: tweenDone, clear: tweenClear });

  // ---- Scenes: skies, light and weather from a few shapes ----

  /** A hex colour as six digits, or null for a theme colour. */
  function hex6(c) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c));
    return m ? "#" + (m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]) : null;
  }
  /** A sky: a rect that fades from one colour at the top to another at the bottom. */
  function sceneSky(w, h, top, bottom) {
    return ["grad", 0, 0, w, h, top, bottom];
  }
  /** `count` stars over w by h that twinkle with the time t (in steps). The same stars for the same seed. */
  function sceneStars(w, h, count, t, colour, seed) {
    var out = [];
    seed = Number(seed) || 1;
    count = clamp(Math.floor(Number(count) || 0), 0, 120);
    for (var i = 0; i < count; i++) {
      var tw = 0.5 + 0.5 * Math.sin((Number(t) || 0) / 30 + hash(seed + i * 3.1) * 40);
      out.push(["circle", Math.round(hash(seed + i) * w * 10) / 10, Math.round(hash(seed + i + 0.5) * h * 10) / 10, 0.4 + hash(seed + i * 7.7) * 0.9 * (0.6 + 0.4 * tw), fade(colour || "#ffffff", 0.35 + 0.65 * tw)]);
    }
    return out;
  }
  /**
   * A ridge of hills as one shape, w wide, its top around `top` and its foot at `bottom`. `scroll` moves it sideways:
   * pass the camera's x times a factor below 1 and far hills move slower than near ones. Options: height (how tall
   * the hills are, 20), length (of a hill, 80), seed, step (the width of a segment, 8).
   */
  function sceneRidge(w, top, bottom, colour, scroll, o) {
    o = o || {};
    var amp = Number(o.height) || 20;
    var len = Math.max(8, Number(o.length) || 80);
    var seed = Number(o.seed) || 1;
    var step = clamp(Number(o.step) || 8, 2, 64);
    var pts = [0, bottom];
    for (var x = 0; x <= w + step; x += step) {
      var u = (x + (Number(scroll) || 0)) / len;
      var y = Math.sin(u * 1.0 + seed * 1.7) * 0.5 + Math.sin(u * 2.3 + seed * 4.1) * 0.3 + Math.sin(u * 4.7 + seed * 9.3) * 0.2;
      pts.push(Math.min(x, w), Math.round((top + amp * 0.5 - y * amp * 0.5) * 10) / 10);
    }
    pts.push(w, bottom);
    return ["poly", colour].concat(pts);
  }
  /** Rain as short lines that fall with the time t. Options: colour, slant (pixels sideways per fall, -3), length (7), speed (6), seed. */
  function sceneRain(w, h, count, t, o) {
    o = o || {};
    var out = [];
    var seed = Number(o.seed) || 1;
    var slant = o.slant === undefined ? -3 : Number(o.slant) || 0;
    var len = Number(o.length) || 7;
    var speed = Number(o.speed) || 6;
    count = clamp(Math.floor(Number(count) || 0), 0, 150);
    for (var i = 0; i < count; i++) {
      var fall = ((Number(t) || 0) * speed * (0.7 + hash(seed + i * 2.3) * 0.6) + hash(seed + i) * (h + 40)) % (h + 40);
      var x = (hash(seed + i * 5.9) * (w + 40) + (fall / len) * slant) % (w + 40) - 20;
      if (x < -20) x += w + 40;
      var y = fall - 20;
      out.push(["line", Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round((x + slant) * 10) / 10, Math.round((y + len) * 10) / 10, o.colour || "#9fb6d480", 1]);
    }
    return out;
  }
  /** A light: a soft halo with a brighter heart. `strength` is 0 to 1. For lamps, fires, moons and magic. */
  function sceneLight(x, y, r, colour, strength) {
    strength = strength === undefined ? 0.8 : clamp(Number(strength) || 0, 0, 1);
    return [["glow", x, y, r, colour, strength * 0.55], ["glow", x, y, r * 0.45, colour, strength]];
  }
  /** Darkness over the whole board, `amount` from 0 to 1: draw it before the lights. */
  function sceneDark(w, h, amount, colour) {
    return ["rect", 0, 0, w, h, fade(hex6(colour) || "#000814", clamp(Number(amount) || 0, 0, 1))];
  }
  var scene = Object.freeze({ sky: sceneSky, stars: sceneStars, ridge: sceneRidge, rain: sceneRain, light: sceneLight, dark: sceneDark });

  // ---- Bots: a player written in code, for demos and for proof that a game can be finished ----

  var BOT_KEYS = ["left", "right", "up", "down", "a", "back"];
  /**
   * Turns what a bot wants to hold into the input a step gets, the way a person's fingers would: a key that goes
   * down is a hit once, and a pointer that goes down, moves and comes up gives hit, fromX, fromY and up. `memory` is
   * an object kept between steps (start it as {}); `want` is { left, right, up, down, a, back, typed: "A", pointer: { x, y, down } }.
   * The runtime and the checker call this for a game's bot(state); a test can too.
   */
  function botInput(memory, want) {
    want = want && typeof want === "object" ? want : {};
    if (!memory.held) {
      memory.held = { left: false, right: false, up: false, down: false, a: false, back: false };
      memory.ptr = { x: 0, y: 0, down: false, fromX: 0, fromY: 0 };
    }
    var out = { hit: {} };
    BOT_KEYS.forEach(function (k) {
      var on = want[k] === true;
      out[k] = on;
      out.hit[k] = on && !memory.held[k];
      memory.held[k] = on;
    });
    var p = want.pointer && typeof want.pointer === "object" ? want.pointer : null;
    var q = memory.ptr;
    var was = q.down;
    if (p) {
      q.x = Number(p.x) || 0;
      q.y = Number(p.y) || 0;
    }
    q.down = Boolean(p && p.down === true);
    if (q.down && !was) {
      q.fromX = q.x;
      q.fromY = q.y;
    }
    out.pointer = { x: q.x, y: q.y, down: q.down, hit: q.down && !was, up: was && !q.down, fromX: q.fromX, fromY: q.fromY };
    // A game with letters: true: the bot types one letter a step, as `typed`.
    out.typed = typeof want.typed === "string" && /^[A-Za-z]$/.test(want.typed) ? want.typed.toUpperCase() : "";
    return out;
  }
  /**
   * For a bot that wants to press, not hold: gives `want` on one step and nothing on the next, so every press is a
   * new hit. It counts in state.botBeat, which the game must leave alone.
   */
  function botPulse(s, want) {
    s.botBeat = (Number(s.botBeat) || 0) + 1;
    return s.botBeat % 2 === 1 ? want : {};
  }
  var bot = Object.freeze({ input: botInput, pulse: botPulse, keys: BOT_KEYS.slice() });

  // ---- Days and word lists (2.4) ----
  // start(rand, saved, info) gets info.day: today on the player's own calendar, as a count of days since 1 January
  // 2000 (day 0). It is a number the page hands in, like the random seed, so a game stays a pure function and the
  // checker can play any day. kit.days turns it into a date and a day's own random numbers.
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  /** The date of a day number: { year, month (1 to 12), date, weekday (0 Monday to 6 Sunday) }. */
  function dayDate(day) {
    var z = Math.floor(Number(day) || 0) + 10957 + 719468; // days since 0000-03-01 (H. Hinnant's civil_from_days)
    var era = Math.floor(z / 146097);
    var doe = z - era * 146097;
    var yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
    var doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
    var mp = Math.floor((5 * doy + 2) / 153);
    var d = doy - Math.floor((153 * mp + 2) / 5) + 1;
    var m = mp < 10 ? mp + 3 : mp - 9;
    var y = yoe + era * 400 + (m <= 2 ? 1 : 0);
    var wd = (((Math.floor(Number(day) || 0) + 5) % 7) + 7) % 7; // 1 January 2000 was a Saturday
    return { year: y, month: m, date: d, weekday: wd };
  }
  /** The day number of a date: the other way round. */
  function dayOf(year, month, date) {
    var y = Math.floor(year) - (month <= 2 ? 1 : 0);
    var era = Math.floor(y / 400);
    var yoe = y - era * 400;
    var mp = (Math.floor(month) + 9) % 12;
    var doy = Math.floor((153 * mp + 2) / 5) + Math.floor(date) - 1;
    var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468 - 10957;
  }
  /** A short label: "Wed 16 Dec 2026". */
  function dayLabel(day) {
    var d = dayDate(day);
    return WEEKDAYS[d.weekday] + " " + d.date + " " + MONTHS[d.month - 1] + " " + d.year;
  }
  /** The random numbers of a day (and an optional salt): the same for every player, so a daily puzzle is shared. */
  function dayRand(day, salt) {
    var a = (Math.floor(Number(day) || 0) * 2654435761 + (Math.floor(Number(salt) || 0) + 1) * 40503) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** A streak kept in a save: { day, streak } after playing on `day`. Yesterday's goes on, an older one starts again. */
  function dayStreak(save, day) {
    var last = save && typeof save.day === "number" ? save.day : null;
    var n = save && typeof save.streak === "number" && save.streak >= 0 ? Math.floor(save.streak) : 0;
    if (last === day) return { day: day, streak: Math.max(1, n) };
    return { day: day, streak: last === day - 1 ? n + 1 : 1 };
  }
  var days = Object.freeze({ date: dayDate, of: dayOf, label: dayLabel, rand: dayRand, streak: dayStreak, weekdays: WEEKDAYS.slice(), months: MONTHS.slice() });

  /**
   * A word list from text (ctx.data, or a part of it): one word to a line, or separated by spaces; lines that start
   * with # are notes. Words are kept upper case. Returns { has(word), size, words }, where words is the list in its order, without repeats.
   */
  function wordSet(text, opts) {
    opts = opts || {};
    var min = opts.min || 1;
    var max = opts.max || 32;
    var seen = Object.create(null);
    var list = [];
    String(text || "").replace(/^[ \t]*#.*$/gm, "").split(/[\s,]+/).forEach(function (w) {
      if (!w) return;
      w = w.toUpperCase();
      if (w.length < min || w.length > max || !/^[A-Z]+$/.test(w) || seen[w]) return;
      seen[w] = true;
      list.push(w);
    });
    return Object.freeze({
      has: function (w) {
        return typeof w === "string" && seen[w.toUpperCase()] === true;
      },
      size: list.length,
      words: list,
    });
  }
  /** The text of a section of ctx.data: the lines after "[name]" up to the next "[...]" line. "" when there is none. */
  function dataPart(text, name) {
    var lines = String(text || "").split("\n");
    var out = [];
    var on = false;
    for (var i = 0; i < lines.length; i++) {
      var m = /^\[([A-Za-z0-9_-]{1,32})\]\s*$/.exec(lines[i]);
      if (m) {
        if (on) break;
        on = m[1] === name;
      } else if (on) out.push(lines[i]);
    }
    return out.join("\n");
  }

  var kit = {
    version: 2.6,
    days: days,
    words: wordSet,
    part: dataPart,
    fx: fx,
    sfx: sfx,
    pointer: pointer,
    physics: physics,
    tiles: tiles,
    pixel: pixel,
    ease: ease,
    rules: rules,
    story: story,
    music: music,
    scene: scene,
    bot: bot,
    tween: tween,
    path: path,
    cells: cells,
    think: think,
    cards: cards,
    balls: balls,
    ui: ui,
    sounds: SOUNDS.slice(),
    d3: d3,
    three: three,
    clamp: clamp,
    lerp: lerp,
    dist: dist,
    overlap: overlap,
    circleBox: circleBox,
    grid: grid,
    int: int,
    pick: pick,
    shuffle: shuffle,
    steps: steps,
    timer: timer,
    tick: tick,
    secondsLeft: secondsLeft,
    shape: shape,
  };
  root.GamesKit = Object.freeze(kit);
})(typeof globalThis !== "undefined" ? globalThis : this);
