/* The front page's moving picture: a real model drawn the way a printer
   builds it - one layer of filament at a time - and turned. The layers are
   cut from real print files (src/hero_layers.py -> hero/<id>.json); nothing
   here is a drawing of a model. No library: one canvas, redrawn only while
   it is on screen and something moves, and a still picture under
   prefers-reduced-motion. Its colours are the page's: --tp-lo, --tp-mid,
   --tp-tip and --tp-plate on the canvas (site.css). */
(function () {
  "use strict";
  var DPR_MAX = 2;
  var reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  function rgb(c, fallback) {
    c = (c || "").trim() || fallback;
    if (c[0] === "#") {
      if (c.length === 4) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
      var n = parseInt(c.slice(1, 7), 16);
      return [n >> 16 & 255, n >> 8 & 255, n & 255];
    }
    var m = c.match(/[\d.]+/g) || [0, 0, 0];
    return [+m[0], +m[1], +m[2]];
  }
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rgba(c, a) {
    return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a.toFixed(3) + ")";
  }

  /* A model file -> per layer: z (mm) and loops as Float32Array [x, y, ...] mm. */
  function prepare(data) {
    var q = data.q, R = 0, layers = [];
    data.layers.forEach(function (L) {
      var loops = [];
      for (var i = 1; i < L.length; i++) {
        var src = L[i], a = new Float32Array(src.length);
        for (var j = 0; j < src.length; j++) {
          a[j] = src[j] * q;
          if (j & 1) R = Math.max(R, Math.hypot(a[j - 1], a[j]));
        }
        loops.push(a);
      }
      layers.push({ z: L[0] * q, loops: loops });
    });
    return { id: data.id, size: data.size, litres: data.litres, R: R, H: data.size[2], layers: layers };
  }

  var cache = {};
  function load(url) {
    if (!cache[url]) {
      cache[url] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error(url + ": " + r.status);
        return r.json();
      }).then(prepare);
    }
    return cache[url];
  }

  function Toolpath(canvas, opts) {
    opts = opts || {};
    this.c = canvas;
    this.x = canvas.getContext("2d");
    this.tilt = (opts.tilt == null ? 22 : opts.tilt) * Math.PI / 180;
    this.fit = opts.fit || .84;
    this.plate = opts.plate !== false;
    this.spin = opts.spin == null ? .35 : opts.spin;      // rad/s while turning
    this.model = null;         // what is drawn
    this.progress = 1;         // 0..1 of the layers printed
    this.angle = -0.4;
    this.alpha = 1;
    this.flash = 0;            // 0..1: a rebuilt shape lights up, then settles
    this.turning = false;
    this.visible = true;
    this._tweens = 0;
    this._last = 0;
    this._raf = 0;
    this.colours();
    var self = this;
    this._loop = function (t) { self._tick(t); };
    if (window.ResizeObserver) new ResizeObserver(function () { self.resize(); }).observe(canvas);
    else window.addEventListener("resize", function () { self.resize(); });
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (e) {
        self.visible = e[0].isIntersecting;
        self.wake();
      }).observe(canvas);
    }
    document.addEventListener("visibilitychange", function () { self.wake(); });
    this.resize();
  }

  Toolpath.load = load;
  Toolpath.reduce = reduce;

  /* The line colours, from the page's stylesheet. */
  Toolpath.prototype.colours = function () {
    var s = getComputedStyle(this.c);
    this.lo = rgb(s.getPropertyValue("--tp-lo"), "#4253F0");
    this.mid = rgb(s.getPropertyValue("--tp-mid"), "#A3AFFF");
    this.tip = rgb(s.getPropertyValue("--tp-tip"), "#7FE0FF");
    this.plateC = rgb(s.getPropertyValue("--tp-plate"), "#A3AFFF");
  };

  Toolpath.prototype.resize = function () {
    var r = this.c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, DPR_MAX);
    this.w = r.width; this.h = r.height;
    this.c.width = Math.max(1, Math.round(r.width * d));
    this.c.height = Math.max(1, Math.round(r.height * d));
    this.x.setTransform(d, 0, 0, d, 0, 0);
    this.draw();
  };

  /* Keep redrawing while something moves and the canvas can be seen. */
  Toolpath.prototype.wake = function () {
    if (!this._raf && this.visible && !document.hidden) {
      this._last = 0;
      this._raf = requestAnimationFrame(this._loop);
    }
  };
  Toolpath.prototype._tick = function (t) {
    this._raf = 0;
    var dt = this._last ? Math.min(.05, (t - this._last) / 1000) : 0;
    this._last = t;
    if (this.turning && !reduce) this.angle += this.spin * dt;
    this.draw();
    if ((this.turning || this._tweens) && this.visible && !document.hidden && !reduce) {
      this._raf = requestAnimationFrame(this._loop);
    }
  };

  /* Move a number to a value over ms; resolves when there. Under reduced
     motion it lands at once. */
  Toolpath.prototype.to = function (prop, value, ms, ease) {
    var self = this, from = this[prop];
    if (reduce || !ms) { this[prop] = value; this.draw(); return Promise.resolve(); }
    ease = ease || function (k) { return k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
    this._tweens++;
    return new Promise(function (done) {
      var t0 = performance.now();
      (function step(now) {
        var k = Math.min(1, (now - t0) / ms);
        self[prop] = from + (value - from) * ease(k);
        if (k < 1) requestAnimationFrame(step);
        else { self._tweens--; self.draw(); done(); }
      })(t0);
      self.wake();
    });
  };

  Toolpath.prototype.draw = function () {
    var x = this.x, w = this.w, h = this.h, m = this.model;
    x.clearRect(0, 0, w, h);
    if (!m || this.alpha <= 0) return;
    var e = this.tilt, ce = Math.cos(e), se = Math.sin(e);
    var projH = m.H * ce + 2 * m.R * se;
    var s = Math.min(w * this.fit / (2 * m.R), h * this.fit / projH);
    var cx = w / 2, cy = h / 2 + (m.H * ce) * s / 2;
    var ca = Math.cos(this.angle), sa = Math.sin(this.angle);
    var lo = this.lo, mid = this.mid, tip = this.tip, fl = this.flash;
    x.save();
    x.globalAlpha = this.alpha;
    x.lineJoin = "round"; x.lineCap = "round";

    function px(X, Y) { return cx + (X * ca - Y * sa) * s; }
    function py(X, Y, Z) { return cy - Z * ce * s - (X * sa + Y * ca) * se * s; }

    // the build plate: a 256 mm grid that fades out around the model
    if (this.plate) {
      var P = 128, step = 32, pr = Math.max(m.R * 1.6, 90);
      var g = x.createRadialGradient(cx, cy, 0, cx, cy, pr * s);
      g.addColorStop(0, rgba(this.plateC, .34)); g.addColorStop(1, rgba(this.plateC, 0));
      x.strokeStyle = g; x.lineWidth = 1;
      x.beginPath();
      for (var i = -P; i <= P; i += step) {
        x.moveTo(px(i, -P), py(i, -P, 0)); x.lineTo(px(i, P), py(i, P, 0));
        x.moveTo(px(-P, i), py(-P, i, 0)); x.lineTo(px(P, i), py(P, i, 0));
      }
      x.stroke();
    }

    x.globalCompositeOperation = "lighter";
    var n = m.layers.length, done = this.progress * n, full = Math.floor(done), part = done - full;
    var head = null;
    for (var li = 0; li < Math.min(n, full + 1); li++) {
      var frac = li < full ? 1 : part;
      if (frac <= 0) continue;
      var t = li / Math.max(1, n - 1);
      var col = t < .7 ? mix(lo, mid, t / .7) : mix(mid, tip, (t - .7) / .3);
      if (fl > 0) col = mix(col, tip, fl);
      if (li === full) col = tip;
      head = strokeLayer(m.layers[li], frac, col) || head;
    }
    // the nozzle: where the line is being laid right now
    if (head && this.progress < 1) {
      var r = 13, gl = x.createRadialGradient(head[0], head[1], 0, head[0], head[1], r);
      gl.addColorStop(0, rgba(tip, .95)); gl.addColorStop(.25, rgba(tip, .45)); gl.addColorStop(1, rgba(tip, 0));
      x.fillStyle = gl;
      x.beginPath(); x.arc(head[0], head[1], r, 0, 7); x.fill();
    }
    x.restore();

    function strokeLayer(L, frac, col) {
      var total = 0, i, k, lp, last = null;
      if (frac < 1) {
        for (i = 0; i < L.loops.length; i++) {
          lp = L.loops[i];
          for (k = 2; k <= lp.length; k += 2) {
            var a = k % lp.length;
            total += Math.hypot(lp[a] - lp[k - 2], lp[a + 1] - lp[k - 1]);
          }
        }
      }
      var budget = frac < 1 ? total * frac : Infinity;
      // the far side faint; the near side lit from the left, in four steps,
      // so each face of the model reads as a band (and a twist as a spiral)
      var back = new Path2D(), lit = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      for (i = 0; i < L.loops.length && budget > 0; i++) {
        lp = L.loops[i];
        var X0 = lp[0], Y0 = lp[1], sx = px(X0, Y0), sy = py(X0, Y0, L.z);
        for (k = 2; k <= lp.length && budget > 0; k += 2) {
          var j = k % lp.length, X = lp[j], Y = lp[j + 1];
          var dx = X - X0, dy = Y - Y0, seg = Math.hypot(dx, dy);
          if (seg > budget) { var u = budget / seg; X = X0 + dx * u; Y = Y0 + dy * u; }
          budget -= seg;
          var ex = px(X, Y), ey = py(X, Y, L.z), P;
          if ((X0 + X) * sa + (Y0 + Y) * ca < 0 && seg > 0) {
            // the face's normal as seen: across the screen (nh) and toward the viewer (nd)
            var nh = (dy * ca + dx * sa) / seg, nd = (dy * sa - dx * ca) / seg;
            if (nd > 0) nh = -nh;
            P = lit[Math.max(0, Math.min(3, Math.floor((.55 - .5 * nh) * 4)))];
          } else P = back;
          P.moveTo(sx, sy); P.lineTo(ex, ey);
          sx = ex; sy = ey; X0 = X; Y0 = Y;
          last = [ex, ey];
        }
      }
      x.lineWidth = 1;
      x.strokeStyle = rgba(col, .2 + .2 * fl); x.stroke(back);
      for (i = 0; i < 4; i++) {
        var a2 = [.42, .62, .82, 1][i];
        x.lineWidth = 3.2; x.strokeStyle = rgba(col, (.05 + .1 * fl) * a2); x.stroke(lit[i]);
        x.lineWidth = 1.15; x.strokeStyle = rgba(col, .95 * a2); x.stroke(lit[i]);
      }
      return frac < 1 ? last : null;
    }
  };

  window.Toolpath = Toolpath;
})();
