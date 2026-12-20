// What the card of a plugin with a 3D game has beside the runtime (plugin 0.163.0, flag `gameKitWebgl`): the shapes that
// GamezPlug's kit 2.6 draws with (glow, grad, image and three) and the WebGL painter behind ctx.kit.three. The card
// loads it, with game-kit-3d.js in place of game-kit.js, only where the plugin has such a game switched on; runtime.js
// asks for BizPlugGame3D when a game draws a shape it does not know.
//
// A game never gets a canvas, a WebGL context or a shader: it returns plain data, and everything here is the card's own.
// The painter is taken from GamezPlug's framework/runtime.js (github.com/msg2ai/gamezplug at 3de4631, MIT): change it
// there first, then here.
//
//   BizPlugGame3D.svg(shape, o)    the shape as SVG, for the frame before Play, the pictures and the checker (pure)
//   BizPlugGame3D.painter(o)       paints one shape on the board: function (shape), used by the running game
(function (root) {
  "use strict";

  var PICTURE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
  var own = function (o, k) { return Boolean(o) && Object.prototype.hasOwnProperty.call(o, k); };
  function kitOf() {
    var k = root.GamesKit;
    return k && k.three ? k : null;
  }
  function unit(v, dflt) {
    var n = Number(v);
    return isFinite(n) ? Math.min(1, Math.max(0, n)) : dflt;
  }
  /** A colour with no opacity at all, for the far end of a glow. */
  function clearOf(f) {
    var m = /^#([0-9a-f]{3,8})$/i.exec(f);
    if (!m || m[1].length === 5 || m[1].length === 7) return "rgba(0,0,0,0)";
    var x = m[1].length <= 4 ? m[1].slice(0, 3).replace(/./g, "$&$&") : m[1].slice(0, 6);
    return "#" + x + "00";
  }

  var ids = 0;
  /** One shape as SVG. o: colour (a game's colour as CSS), num, pics ({ name: a data: address }), list (draws a list of shapes). */
  function svg(c, o) {
    var num = o.num, colour = o.colour, f, box = ' x="' + num(c[1]) + '" y="' + num(c[2]) + '" width="' + Math.max(0, num(c[3])) + '" height="' + Math.max(0, num(c[4])) + '"';
    if (c[0] === "glow" && (f = colour(c[4]))) {
      var g = "act-g" + ++ids;
      return '<radialGradient id="' + g + '"><stop offset="0" style="stop-color:' + f + '"/><stop offset="1" style="stop-color:' + f + ';stop-opacity:0"/></radialGradient><circle cx="' + num(c[1]) + '" cy="' + num(c[2]) + '" r="' + Math.max(0, num(c[3])) + '" style="fill:url(#' + g + ");opacity:" + unit(c[5], 1) + '"/>';
    }
    if (c[0] === "grad" && (f = colour(c[5])) && colour(c[6])) {
      var l = "act-g" + ++ids;
      return '<linearGradient id="' + l + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + f + '"/><stop offset="1" style="stop-color:' + colour(c[6]) + '"/></linearGradient><rect' + box + (c[7] ? ' rx="' + num(c[7]) + '"' : "") + ' style="fill:url(#' + l + ')"/>';
    }
    if (c[0] === "image" && own(o.pics, c[1]) && PICTURE.test(o.pics[c[1]]) && c.length < 11) {
      return '<image href="' + o.pics[c[1]] + '" x="' + num(c[2]) + '" y="' + num(c[3]) + '" width="' + Math.max(0, num(c[4])) + '" height="' + Math.max(0, num(c[5])) + '" preserveAspectRatio="none"' + (unit(c[6], 1) < 1 ? ' opacity="' + unit(c[6], 1) + '"' : "") + "/>";
    }
    var kit = kitOf();
    if (c[0] === "three" && kit) {
      // Before Play a 3D view is shown as flat faces; the board paints it by WebGL once the game runs.
      var v = kit.three.read(c);
      if (v) return '<svg x="' + num(v.x) + '" y="' + num(v.y) + '" width="' + num(v.w) + '" height="' + num(v.h) + '" viewBox="' + num(v.x) + " " + num(v.y) + " " + num(v.w) + " " + num(v.h) + '">' + o.list(kit.three.shapes(c, { max: 1500 })) + "</svg>";
    }
    return "";
  }

  // ---- 3D by WebGL: paints a kit.three view ----
  //
  // The shaders below are the runtime's own and are the same for every game: a game gives a view's numbers, colours
  // and picture names (kit.three), never code for the graphics card. A view is drawn on a hidden WebGL canvas and
  // copied onto the board at its place in the list of shapes. Where WebGL is missing, or is lost while a game runs,
  // the board paints kit.three.shapes(view) instead: the same scene as flat faces.

  var THREE_SHADOW = 1024;
  var THREE_PIXELS = 1600000;
  var THREE_VS = [
    "attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUv; attribute vec3 aCol;",
    "uniform mat4 uModel; uniform mat3 uNormal; uniform mat4 uViewProj;",
    "varying vec3 vPos; varying vec3 vNor; varying vec2 vUv; varying vec3 vCol;",
    "void main() {",
    "  vec4 w = uModel * vec4(aPos, 1.0);",
    "  vPos = w.xyz; vNor = uNormal * aNor; vUv = aUv; vCol = aCol;",
    "  gl_Position = uViewProj * w;",
    "}",
  ].join("\n");
  var THREE_HEAD = ["#ifdef GL_FRAGMENT_PRECISION_HIGH", "precision highp float;", "#else", "precision mediump float;", "#endif"].join("\n") + "\n";
  var THREE_FS =
    THREE_HEAD +
    [
      "varying vec3 vPos; varying vec3 vNor; varying vec2 vUv; varying vec3 vCol;",
      "uniform vec3 uEye; uniform vec3 uColour; uniform float uAlpha; uniform float uShine; uniform vec3 uGlow;",
      "uniform float uUnlit; uniform float uUseMap; uniform sampler2D uMap; uniform vec2 uRepeat; uniform float uFract;",
      "uniform vec3 uAmbSky; uniform vec3 uAmbGround; uniform vec3 uSunDir; uniform vec3 uSunCol;",
      "uniform vec3 uLampPos[4]; uniform vec3 uLampCol[4]; uniform float uLampReach[4];",
      "uniform vec3 uFogCol; uniform vec2 uFog;",
      "uniform float uShadowOn; uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform vec3 uShadowSet;",
      "float unpack(vec4 c) { return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }",
      "float lit(vec2 uv, float d) { return step(d, unpack(texture2D(uShadow, uv))); }",
      "void main() {",
      "  vec4 base = vec4(uColour * vCol, uAlpha);",
      "  if (uUseMap > 0.5) {",
      "    vec2 uv = vUv * uRepeat;",
      "    if (uFract > 0.5) uv = fract(uv);",
      "    vec4 t = texture2D(uMap, uv);",
      "    if (t.a < 0.5) discard;",
      "    base.rgb *= t.rgb;",
      "  }",
      "  vec3 col = base.rgb;",
      "  if (uUnlit < 0.5) {",
      "    vec3 n = normalize(vNor);",
      "    if (!gl_FrontFacing) n = -n;",
      "    vec3 v = normalize(uEye - vPos);",
      "    vec3 light = mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5);",
      "    vec3 spec = vec3(0.0);",
      "    float e = mix(12.0, 120.0, uShine);",
      "    float ndl = max(dot(n, uSunDir), 0.0);",
      "    float sh = 1.0;",
      "    if (uShadowOn > 0.5 && ndl > 0.0) {",
      "      vec4 sc = uShadowMat * vec4(vPos + n * uShadowSet.x, 1.0);",
      "      vec3 s = sc.xyz * 0.5 + 0.5;",
      "      if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) {",
      "        float d = s.z - uShadowSet.y;",
      "        float px = uShadowSet.z;",
      "        sh = 0.0;",
      "        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sh += lit(s.xy + vec2(float(i), float(j)) * px, d);",
      "        sh /= 9.0;",
      "        vec2 edge = min(s.xy, 1.0 - s.xy);",
      "        sh = mix(1.0, sh, clamp(min(edge.x, edge.y) * 12.0, 0.0, 1.0));",
      "      }",
      "    }",
      "    light += uSunCol * ndl * sh;",
      "    spec += uSunCol * pow(max(dot(n, normalize(uSunDir + v)), 0.0), e) * sh * step(0.0001, ndl);",
      "    for (int k = 0; k < 4; k++) {",
      "      vec3 d = uLampPos[k] - vPos;",
      "      float len = max(length(d), 0.0001);",
      "      float a = clamp(1.0 - len / uLampReach[k], 0.0, 1.0);",
      "      a *= a;",
      "      vec3 l = d / len;",
      "      float nl = max(dot(n, l), 0.0);",
      "      light += uLampCol[k] * nl * a;",
      "      spec += uLampCol[k] * pow(max(dot(n, normalize(l + v)), 0.0), e) * a * step(0.0001, nl);",
      "    }",
      "    col = col * light + spec * uShine;",
      "  }",
      "  col += uGlow;",
      "  float f = uFog.y > uFog.x ? clamp((distance(vPos, uEye) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0) : 0.0;",
      "  col = mix(col, uFogCol, f);",
      "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);",
      "}",
    ].join("\n");
  var THREE_DEPTH_VS = [
    "attribute vec3 aPos; attribute vec2 aUv;",
    "uniform mat4 uModel; uniform mat4 uShadowMat;",
    "varying vec2 vUv;",
    "void main() { vUv = aUv; gl_Position = uShadowMat * (uModel * vec4(aPos, 1.0)); }",
  ].join("\n");
  var THREE_DEPTH_FS =
    THREE_HEAD +
    [
      "varying vec2 vUv;",
      "uniform float uUseMap; uniform sampler2D uMap; uniform vec2 uRepeat; uniform float uFract;",
      "void main() {",
      "  if (uUseMap > 0.5) {",
      "    vec2 uv = vUv * uRepeat;",
      "    if (uFract > 0.5) uv = fract(uv);",
      "    if (texture2D(uMap, uv).a < 0.5) discard;",
      "  }",
      "  vec4 e = fract(gl_FragCoord.z * vec4(1.0, 255.0, 65025.0, 16581375.0));",
      "  e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);",
      "  gl_FragColor = e;",
      "}",
    ].join("\n");

  function m4mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }

  /**
   * A painter of kit.three views for one player, or null where there is no WebGL. `picEls`: the game's pictures.
   * draw(c2, view, dpr, rgbOf) paints a view (as kit.three.read gave it) onto the 2D context and says whether it
   * did; free() gives the graphics card's memory back.
   */
  function threePainter(picEls) {
    var cv, gl;
    var opts = { alpha: true, depth: true, antialias: true, premultipliedAlpha: true, stencil: false, preserveDrawingBuffer: false };
    try {
      cv = document.createElement("canvas");
      cv.width = cv.height = 16;
      gl = cv.getContext("webgl", opts) || cv.getContext("experimental-webgl", opts);
    } catch {
      gl = null;
    }
    if (!gl) return null;
    var lost = false;
    var broken = false;
    var S = null;
    cv.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      lost = true;
      S = null;
    });
    cv.addEventListener("webglcontextrestored", function () {
      lost = false;
    });

    function program(vs, fs, attrs) {
      var p = gl.createProgram();
      [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ].forEach(function (x) {
        var s = gl.createShader(x[0]);
        gl.shaderSource(s, x[1]);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("shader: " + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      });
      attrs.forEach(function (a, i) {
        if (a) gl.bindAttribLocation(p, i, a);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("program: " + gl.getProgramInfoLog(p));
      var u = {};
      return {
        p: p,
        u: function (name) {
          if (!(name in u)) u[name] = gl.getUniformLocation(p, name);
          return u[name];
        },
      };
    }
    function init() {
      var s = { tick: 0, geos: new WeakMap(), live: [], points: 0, tex: {}, bound: null, shadow: null };
      s.main = program(THREE_VS, THREE_FS, ["aPos", "aNor", "aUv", "aCol"]);
      s.depth = program(THREE_DEPTH_VS, THREE_DEPTH_FS, ["aPos", null, "aUv"]);
      s.aniso = gl.getExtension("EXT_texture_filter_anisotropic");
      s.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
      // A white dot stands in where a mesh has no picture and where there are no shadows.
      s.white = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, s.white);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      // Shadows need exact depths: only where the graphics card works in high precision.
      var hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (hp && hp.precision > 0) {
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, THREE_SHADOW, THREE_SHADOW, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, THREE_SHADOW, THREE_SHADOW);
        var fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) s.shadow = { fb: fb, tex: tex };
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      return s;
    }
    function buffer(kind, data) {
      var b = gl.createBuffer();
      gl.bindBuffer(kind, b);
      gl.bufferData(kind, data, gl.STATIC_DRAW);
      return b;
    }
    function drop(e) {
      e.ok = false;
      S.points -= e.points;
      [e.pos, e.nor, e.uv, e.col, e.idx].forEach(function (b) {
        if (b) gl.deleteBuffer(b);
      });
    }
    /** Geometries no view has asked for in a while leave the graphics card. */
    function sweep(age) {
      S.live = S.live.filter(function (e) {
        if (S.tick - e.used <= age) return true;
        drop(e);
        return false;
      });
    }
    function geoOf(g) {
      var e = S.geos.get(g);
      if (e && e.ok) {
        e.used = S.tick;
        return e;
      }
      if (S.points > 1500000 || S.live.length > 1500) sweep(1);
      e = {
        ok: true, used: S.tick, n: g.i.length, points: g.p.length / 3,
        pos: buffer(gl.ARRAY_BUFFER, new Float32Array(g.p)),
        nor: buffer(gl.ARRAY_BUFFER, new Float32Array(g.n)),
        uv: buffer(gl.ARRAY_BUFFER, new Float32Array(g.uv)),
        col: g.c ? buffer(gl.ARRAY_BUFFER, new Float32Array(g.c)) : null,
        idx: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i)),
      };
      S.bound = null;
      S.points += e.points;
      S.geos.set(g, e);
      S.live.push(e);
      return e;
    }
    function bind(e) {
      if (S.bound === e) return;
      S.bound = e;
      gl.bindBuffer(gl.ARRAY_BUFFER, e.pos);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, e.nor);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, e.uv);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
      if (e.col) {
        gl.bindBuffer(gl.ARRAY_BUFFER, e.col);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
      } else {
        gl.disableVertexAttribArray(3);
        gl.vertexAttrib3f(3, 1, 1, 1);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e.idx);
    }
    /** A picture as a texture, once it has loaded; null until then, and for a name the game does not have. */
    function texOf(name) {
      if (!name || !Object.prototype.hasOwnProperty.call(picEls, name)) return null;
      if (S.tex[name]) return S.tex[name];
      var im = picEls[name];
      if (!im.complete || !im.naturalWidth || im.naturalWidth > S.maxTex || im.naturalHeight > S.maxTex) return null;
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      } catch {
        gl.deleteTexture(t);
        return null;
      }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      var two = function (n) {
        return (n & (n - 1)) === 0;
      };
      var pot = two(im.naturalWidth) && two(im.naturalHeight);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (pot) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (S.aniso) gl.texParameterf(gl.TEXTURE_2D, S.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(S.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1));
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      return (S.tex[name] = { t: t, pot: pot });
    }
    /** What a mesh's picture needs set, the same for both programs. */
    function wearMap(P, m) {
      var t = m.m.map ? texOf(m.m.map) : null;
      gl.uniform1f(P.u("uUseMap"), t ? 1 : 0);
      gl.bindTexture(gl.TEXTURE_2D, t ? t.t : S.white);
      if (!t) return;
      gl.uniform2f(P.u("uRepeat"), m.m.ru, m.m.rv);
      gl.uniform1f(P.u("uFract"), t.pot ? 0 : 1);
    }
    function cull(m) {
      if (m.m.two) gl.disable(gl.CULL_FACE);
      else {
        gl.enable(gl.CULL_FACE);
        gl.frontFace(m.flip ? gl.CCW : gl.CW);
      }
    }

    function draw(c2, f, dpr, rgbOf) {
      if (lost || broken || gl.isContextLost()) return false;
      if (!S) S = init();
      S.tick++;
      if (S.tick % 120 === 0) sweep(240);
      var scale = Math.min(dpr, Math.sqrt(THREE_PIXELS / (f.w * f.h)));
      var pw = Math.max(1, Math.round(f.w * scale)), ph = Math.max(1, Math.round(f.h * scale));
      if (cv.width < pw || cv.height < ph) {
        cv.width = Math.max(cv.width, pw);
        cv.height = Math.max(cv.height, ph);
      }
      var cam = f.cam;
      var solid = [], clear = [];
      f.meshes.forEach(function (m) {
        if (m.m.alpha <= 0) return;
        (m.m.alpha < 1 ? clear : solid).push(m);
      });
      // See-through meshes are painted last, the farthest first.
      var V = f.view;
      var deep = function (m) {
        return V[2] * m.at[0] + V[6] * m.at[1] + V[10] * m.at[2] + V[14];
      };
      clear.sort(function (a, b) {
        return deep(b) - deep(a);
      });
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);

      // The sun's shadows: the scene's depths as the sun sees them, kept in a texture.
      var sun = f.sun;
      var shadowMat = null;
      if (sun && sun.shadow && S.shadow) {
        var L = sun.from, sh = sun.shadow;
        var F = [-L[0], -L[1], -L[2]];
        var up = Math.abs(L[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
        var R = [up[1] * F[2] - up[2] * F[1], up[2] * F[0] - up[0] * F[2], up[0] * F[1] - up[1] * F[0]];
        var rl = Math.sqrt(R[0] * R[0] + R[1] * R[1] + R[2] * R[2]) || 1;
        R = [R[0] / rl, R[1] / rl, R[2] / rl];
        var U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
        var size = sh.size, zr = size * 4, texel = (2 * size) / THREE_SHADOW;
        // The middle moves a whole dot of the shadow texture at a time, so shadows do not shimmer as it moves.
        var cx = Math.round((sh.x * R[0] + sh.y * R[1] + sh.z * R[2]) / texel) * texel;
        var cy = Math.round((sh.x * U[0] + sh.y * U[1] + sh.z * U[2]) / texel) * texel;
        var cz = sh.x * F[0] + sh.y * F[1] + sh.z * F[2];
        shadowMat = new Float32Array([R[0] / size, U[0] / size, F[0] / zr, 0, R[1] / size, U[1] / size, F[1] / zr, 0, R[2] / size, U[2] / size, F[2] / zr, 0, -cx / size, -cy / size, -cz / zr, 1]);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, S.white);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, S.shadow.fb);
        gl.viewport(0, 0, THREE_SHADOW, THREE_SHADOW);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.CULL_FACE);
        var D = S.depth;
        gl.useProgram(D.p);
        gl.uniformMatrix4fv(D.u("uShadowMat"), false, shadowMat);
        gl.uniform1i(D.u("uMap"), 0);
        solid.forEach(function (m) {
          if (m.m.unlit) return;
          gl.uniformMatrix4fv(D.u("uModel"), false, m.mat);
          wearMap(D, m);
          var e = geoOf(m.g);
          bind(e);
          gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_SHORT, 0);
        });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      gl.viewport(0, 0, pw, ph);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var P = S.main;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u("uViewProj"), false, m4mul(f.proj, f.view));
      gl.uniform3f(P.u("uEye"), cam.x, cam.y, cam.z);
      gl.uniform3fv(P.u("uAmbSky"), rgbOf(f.amb[0]));
      gl.uniform3fv(P.u("uAmbGround"), rgbOf(f.amb[1]));
      var sc = sun ? rgbOf(sun.colour) : [0, 0, 0];
      var sp = sun ? sun.power : 0;
      gl.uniform3fv(P.u("uSunDir"), sun ? sun.from : [0, 1, 0]);
      gl.uniform3f(P.u("uSunCol"), sc[0] * sp, sc[1] * sp, sc[2] * sp);
      var lp = new Float32Array(12), lc = new Float32Array(12), lr = new Float32Array([1, 1, 1, 1]);
      f.lamps.forEach(function (l, i) {
        var c = rgbOf(l[3]);
        lp.set([l[0], l[1], l[2]], i * 3);
        lc.set([c[0] * l[5], c[1] * l[5], c[2] * l[5]], i * 3);
        lr[i] = l[4];
      });
      gl.uniform3fv(P.u("uLampPos[0]"), lp);
      gl.uniform3fv(P.u("uLampCol[0]"), lc);
      gl.uniform1fv(P.u("uLampReach[0]"), lr);
      gl.uniform3fv(P.u("uFogCol"), f.fog ? rgbOf(f.fog[0]) : [0, 0, 0]);
      gl.uniform2f(P.u("uFog"), f.fog ? f.fog[1] : 0, f.fog ? f.fog[2] : 0);
      gl.uniform1i(P.u("uMap"), 0);
      gl.uniform1i(P.u("uShadow"), 1);
      gl.uniform1f(P.u("uShadowOn"), shadowMat ? 1 : 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shadowMat ? S.shadow.tex : S.white);
      gl.activeTexture(gl.TEXTURE0);
      if (shadowMat) {
        gl.uniformMatrix4fv(P.u("uShadowMat"), false, shadowMat);
        // How far a point is nudged along its normal, how much nearer it is taken to be, and one dot of the texture.
        gl.uniform3f(P.u("uShadowSet"), ((2 * sun.shadow.size) / THREE_SHADOW) * 1.5, 0.0006, 1 / THREE_SHADOW);
      }
      var mesh = function (m) {
        var mt = m.m;
        var c = rgbOf(mt.colour);
        var gw = mt.glow ? rgbOf(mt.glow) : [0, 0, 0];
        gl.uniformMatrix4fv(P.u("uModel"), false, m.mat);
        gl.uniformMatrix3fv(P.u("uNormal"), false, m.nm);
        gl.uniform3f(P.u("uColour"), c[0], c[1], c[2]);
        gl.uniform1f(P.u("uAlpha"), mt.alpha);
        gl.uniform1f(P.u("uShine"), mt.shine);
        gl.uniform3f(P.u("uGlow"), gw[0], gw[1], gw[2]);
        gl.uniform1f(P.u("uUnlit"), mt.unlit ? 1 : 0);
        wearMap(P, m);
        cull(m);
        var e = geoOf(m.g);
        bind(e);
        gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_SHORT, 0);
      };
      solid.forEach(mesh);
      if (clear.length) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        clear.forEach(mesh);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (gl.isContextLost()) return false;
      c2.drawImage(cv, 0, cv.height - ph, pw, ph, f.x, f.y, f.w, f.h);
      return true;
    }

    return {
      draw: function (c2, f, dpr, rgbOf) {
        try {
          return draw(c2, f, dpr, rgbOf);
        } catch (e) {
          // A graphics card that cannot run this is not asked again: the board paints flat faces from here on.
          broken = true;
          if (root.console) console.warn("[game] 3D by WebGL stopped; painting flat faces instead.", e);
          return false;
        }
      },
      free: function () {
        broken = true;
        S = null;
        try {
          var x = gl.getExtension("WEBGL_lose_context");
          if (x) x.loseContext();
        } catch {
          /* the page lets go of it by itself */
        }
      },
    };
  }

  /** The game's pictures, loaded once: { name: an image }. Only data: addresses of PNG, WebP and JPEG pictures. */
  function load(pics) {
    var out = {};
    Object.keys(pics || {}).forEach(function (n) {
      if (!/^[a-z0-9-]{1,32}$/.test(n) || !PICTURE.test(pics[n])) return;
      var im = new Image();
      im.decoding = "async";
      im.src = pics[n];
      out[n] = im;
    });
    return out;
  }

  /**
   * What paints kit 2.6's shapes for one mounted game. It is kept from one round to the next, because a page may hold
   * only a few WebGL contexts. o: pics, and webgl: false (flat faces on purpose, to try a device without WebGL).
   * on({ c2, dpr, col, num, one }) gives the function that paints a shape on a board.
   */
  function painter(o) {
    var picEls = load(o.pics);
    var gl3 = o.webgl === false ? false : null;
    var k0 = kitOf();
    var flatMax = k0 ? k0.three.max.flat : 0;
    return function on(b) {
      var c2 = b.c2, dpr = b.dpr, col = b.col, num = b.num, one = b.one, kit = kitOf();
      var known = Object.create(null);
      var probe = null;
      /** The colour of one dot after `ink` has painted on it: red, green and blue from 0 to 1. */
      var dot = function (ink) {
        if (!probe) {
          var pc = document.createElement("canvas");
          pc.width = pc.height = 1;
          probe = pc.getContext("2d", { willReadFrequently: true });
        }
        probe.clearRect(0, 0, 1, 1);
        ink(probe);
        var d = probe.getImageData(0, 0, 1, 1).data;
        return [d[0] / 255, d[1] / 255, d[2] / 255];
      };
      var hexOf3 = function (v) {
        return (
          "#" +
          v
            .map(function (n) {
              n = Math.round(n * 255).toString(16);
              return n.length < 2 ? "0" + n : n;
            })
            .join("")
        );
      };
      /** A game's colour (a theme colour name or a hex colour) or a level of grey, as red, green and blue from 0 to 1. */
      var rgbOf = function (v) {
        if (typeof v === "number") return [v, v, v];
        var s = col(v);
        if (!s) return [1, 1, 1];
        if (!known[s]) {
          try {
            known[s] = dot(function (p) {
              p.fillStyle = "#000";
              p.fillStyle = s;
              p.fillRect(0, 0, 1, 1);
            });
          } catch {
            known[s] = [1, 1, 1];
          }
        }
        return known[s];
      };
      var tones = Object.create(null);
      /** A picture's colours mixed into one: what a mesh that wears the picture is painted in without WebGL. */
      var toneOf = function (name) {
        if (tones[name]) return tones[name];
        var im = Object.prototype.hasOwnProperty.call(picEls, name) ? picEls[name] : null;
        if (!im || !im.complete || !im.naturalWidth) return "#ffffff";
        try {
          tones[name] = hexOf3(
            dot(function (p) {
              p.drawImage(im, 0, 0, 1, 1);
            })
          );
        } catch {
          tones[name] = "#ffffff";
        }
        return tones[name];
      };
      /** `nth`: how many 3D views the frame has had, this one included. */
      var threeOn = function (c, nth) {
        if (!kit || nth > kit.three.max.views) return;
        var v = kit.three.read(c);
        if (!v) return;
        c2.save();
        c2.beginPath();
        c2.rect(v.x, v.y, v.w, v.h);
        c2.clip();
        if (v.sky) one(["grad", v.x, v.y, v.w, v.h, v.sky[0], v.sky[1]]);
        if (gl3 === null) gl3 = threePainter(picEls) || false;
        if (!gl3 || !gl3.draw(c2, v, dpr, rgbOf)) {
          // No WebGL here: the same scene as flat faces, fewer of them where this device paints them slowly.
          var t0 = Date.now();
          var flat = kit.three.shapes(c, { max: flatMax, colour: function (name) { return hexOf3(rgbOf(name)); }, picture: toneOf });
          for (var i = v.sky ? 1 : 0; i < flat.length; i++) one(flat[i]);
          var took = Date.now() - t0;
          flatMax = took > 24 ? Math.max(600, Math.round(flatMax * 0.75)) : took < 9 ? Math.min(kit.three.max.flat, Math.round(flatMax * 1.1)) : flatMax;
        }
        c2.restore();
      };
      return function (c, nth) {
        var f;
        if (c[0] === "three") threeOn(c, nth);
        else if (c[0] === "glow" && (f = col(c[4]))) {
          var gx = num(c[1]), gy = num(c[2]), gr = Math.max(0.01, num(c[3]));
          var rg = c2.createRadialGradient(gx, gy, 0, gx, gy, gr);
          rg.addColorStop(0, f);
          rg.addColorStop(1, clearOf(f));
          c2.globalAlpha = unit(c[5], 1);
          c2.fillStyle = rg;
          c2.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
          c2.globalAlpha = 1;
        } else if (c[0] === "grad" && (f = col(c[5])) && col(c[6])) {
          var lg = c2.createLinearGradient(0, num(c[2]), 0, num(c[2]) + Math.max(0.01, num(c[4])));
          lg.addColorStop(0, f);
          lg.addColorStop(1, col(c[6]));
          c2.fillStyle = lg;
          if (c[7] && c2.roundRect) {
            c2.beginPath();
            c2.roundRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])), num(c[7]));
            c2.fill();
          } else c2.fillRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])));
        } else if (c[0] === "image") {
          var im = own(picEls, c[1]) ? picEls[c[1]] : null;
          if (!im || !im.complete || !im.naturalWidth) return;
          c2.globalAlpha = unit(c[6], 1);
          try {
            if (c.length >= 11) c2.drawImage(im, num(c[7]), num(c[8]), Math.max(1, num(c[9])), Math.max(1, num(c[10])), num(c[2]), num(c[3]), Math.max(0, num(c[4])), Math.max(0, num(c[5])));
            else c2.drawImage(im, num(c[2]), num(c[3]), Math.max(0, num(c[4])), Math.max(0, num(c[5])));
          } catch {
            // A picture that cannot be drawn is left out.
          }
          c2.globalAlpha = 1;
        }
      };
    };
  }

  root.BizPlugGame3D = Object.freeze({ svg: svg, painter: painter });
})(typeof globalThis !== "undefined" ? globalThis : this);
