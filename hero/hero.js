/* The front page's hero: one whole project, played in the app's window.
   The idea is typed, one question is answered, three styles are sketched
   and one is picked, the model is built and checked, and then its Twist
   slider is moved: each step is a real rebuilt shape (hero/jug-<twist>.json,
   each one through the print check, its measured capacity on the chip).
   Under prefers-reduced-motion: one still picture of the checked model. */
(function () {
  "use strict";
  var win = document.querySelector(".hwWin");
  if (!win || !window.Toolpath || !window.fetch) return;
  var $ = function (s) { return win.querySelector(s); }, $$ = function (s) { return win.querySelectorAll(s); };
  var R = Toolpath.reduce;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, R ? 0 : ms); }); };
  function on(el, v) { el.classList.toggle("on", v); }
  function type(el, text, cps) {
    if (R) { el.textContent = text; return Promise.resolve(); }
    el.textContent = "";
    return new Promise(function (done) {
      var i = 0;
      (function next() {
        el.textContent = text.slice(0, ++i);
        if (i < text.length) setTimeout(next, 1000 / cps * (text[i - 1] === " " ? 1.4 : 1));
        else done();
      })();
    });
  }
  var STEPS = ["describe", "sketch", "build", "check", "shape"];
  function rail(s) {
    var k = STEPS.indexOf(s);
    $$(".hwRail li").forEach(function (li, i) {
      li.classList.toggle("on", i === k); li.classList.toggle("done", i < k);
    });
  }
  function scene(cls) {
    $$(".hwScene").forEach(function (sc) { on(sc, sc.classList.contains(cls)); });
  }

  var tp = new Toolpath($(".hwBuild canvas"), { tilt: 22, fit: .8, spin: .18 });
  var tiles = [].map.call($$(".hwTile"), function (t) {
    return { el: t, f: t.getAttribute("data-f"),
             tp: new Toolpath(t.querySelector("canvas"), { tilt: 20, fit: .9, plate: false, spin: .3, fps: 15 }) };
  });
  var say = $(".hwSay .t"), ask = $(".hwAsk"), reply = $(".hwReply"), tileBox = $(".hwTiles"),
      log = $(".hwLog"), checks = $$(".hwChecks li"), litres = $(".hwChecks .l"),
      slider = $(".hwSlider"), val = $(".hwSlider b"), file = $(".hwFile");
  var TWISTS = [45, 90, 135, 180], MAX = 300;     // the jug's Twist slider runs 0 to 300

  function setTwist(v) {
    slider.style.setProperty("--v", (v / MAX).toFixed(4));
    val.textContent = Math.round(v) + "\u00b0";
  }
  function setLitres(m) { litres.textContent = m.litres.toFixed(2); }
  function slide(a, b, ms) {
    if (R) { setTwist(b); return Promise.resolve(); }
    var t0 = performance.now();
    return new Promise(function (done) {
      (function step(now) {
        var k = Math.max(0, Math.min(1, (now - t0) / ms)), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        setTwist(a + (b - a) * e);
        if (k < 1) requestAnimationFrame(step); else done();
      })(t0);
    });
  }
  async function checksIn(gap) {
    checks.forEach(function (c) { on(c, false); });
    for (var i = 0; i < checks.length; i++) { await wait(gap); on(checks[i], true); }
  }

  async function play() {
    var jugs = await Promise.all(TWISTS.map(function (t) { return Toolpath.load("hero/jug-" + t + ".json"); }));
    var sk = await Promise.all(tiles.map(function (t) { return Toolpath.load(t.f); }));
    var model = jugs[0];
    setLitres(model);
    // first, one still picture: the finished, checked model. It plays from
    // the start on the visitor's first sign of life (a move, a scroll, a
    // touch, a key) - never on its own, so a page nobody is looking at
    // draws nothing - and under reduced motion it stays still.
    rail("check"); scene("hwBuild");
    tp.model = model; tp.progress = 1; tp.angle = -.45; tp.draw();
    log.textContent = "Checked";
    checks.forEach(function (c) { on(c, true); }); on(file, true);
    if (R) return;
    await new Promise(function (go) {
      var evs = ["pointermove", "scroll", "touchstart", "keydown"];
      function wake() { evs.forEach(function (t) { removeEventListener(t, wake); }); go(); }
      evs.forEach(function (t) { addEventListener(t, wake, { passive: true }); });
    });
    for (;;) {
      say.textContent = ""; on(ask, false); on(reply, false);
      tileBox.classList.remove("picked"); tiles.forEach(function (t) { t.el.classList.remove("pick"); });
      checks.forEach(function (c) { on(c, false); }); on(slider, false); on(file, false);
      setTwist(45); setLitres(jugs[0]);
      log.classList.remove("ok");
      tp.model = null; tp.flash = 0; tp.alpha = 1; tp.draw();

      // 1 describe
      rail("describe"); scene("hwChat");
      await wait(350);
      await type(say, "A watering jug for my plants, with a twist.", 32);
      await wait(300); on(ask, true);
      await wait(650); on(reply, true);
      await wait(900);

      // 2 sketch
      rail("sketch"); scene("hwSketch");
      tiles.forEach(function (t, i) {
        t.tp.model = sk[i]; t.tp.progress = 0; t.tp.angle = -.4; t.tp.alpha = 1; t.tp.turning = true;
        wait(100 + i * 120).then(function () { t.tp.to("progress", 1, 1000, function (k) { return k; }); });
      });
      await wait(1450);
      tileBox.classList.add("picked"); tiles[2].el.classList.add("pick");
      await wait(750);
      tiles.forEach(function (t) { t.tp.turning = false; });

      // 3 build
      rail("build"); scene("hwBuild");
      log.textContent = "Building in OpenSCAD";
      tp.model = jugs[0]; tp.progress = 0; tp.angle = -.75; tp.spin = .2; tp.turning = true; tp.wake();
      await tp.to("progress", 1, 1900, function (k) { return k; });

      // 4 check
      rail("check"); log.textContent = "Checking that it will print";
      await checksIn(140);
      on(file, true); log.textContent = "Print file ready";
      await wait(1150);

      // 5 shape: the camera holds still, so the only thing that moves is the shape
      rail("shape"); log.textContent = "Move the Twist slider";
      tp.turning = false;
      on(file, false); on(slider, true);
      await tp.to("angle", -.45, 450);
      for (var i = 1; i < TWISTS.length; i++) {
        await slide(TWISTS[i - 1], TWISTS[i], 520);
        tp.model = jugs[i]; tp.flash = 1; setLitres(jugs[i]);
        log.textContent = "Rebuilt and checked";
        checks.forEach(function (c) { c.classList.remove("ping"); void c.offsetWidth; c.classList.add("ping"); });
        tp.to("flash", 0, 520);
        await wait(300);
      }
      log.textContent = "Checked again"; log.classList.add("ok");
      tp.spin = .3; tp.turning = true;
      await wait(1700);
      await tp.to("alpha", 0, 380);
      tp.turning = false;
    }
  }
  play().catch(function (e) { if (window.console) console.error(e); });
})();
