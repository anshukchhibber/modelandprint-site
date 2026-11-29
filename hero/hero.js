/* The front page's hero: one whole project, played in the app's window.
   The idea is typed, one question is answered, three styles are sketched
   and one is picked, the model is built and checked, and then its Twist
   slider is moved: each step is a real rebuilt shape (hero/jug-<twist>.json,
   each one through the print check, its measured capacity on the chip).
   A tap on a step's name in the window's rail shows that step.
   Under prefers-reduced-motion: one still picture of the checked model (a
   tapped step is shown as it ends, held still). */
(function () {
  "use strict";
  var win = document.querySelector(".hwWin");
  if (!win || !window.Toolpath || !window.fetch) return;
  var $ = function (s) { return win.querySelector(s); }, $$ = function (s) { return win.querySelectorAll(s); };
  var R = Toolpath.reduce;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, R ? 0 : ms); }); };
  function on(el, v) { el.classList.toggle("on", v); }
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
  async function checksIn(gap, my) {
    checks.forEach(function (c) { on(c, false); });
    for (var i = 0; i < checks.length; i++) { await W(my, gap); on(checks[i], true); }
  }

  // The film is five stages, and any one can be asked for: a tap on its name
  // in the window's rail draws the stages before it as they end, then plays
  // it and goes on from there (the owner, 2026-11-28: "someone can tap either
  // of those stages"). A newer ask stops the one before it where it is.
  var gen = 0, STOP = {}, jugs, sk;
  function live(my) { if (my !== gen) throw STOP; }
  async function W(my, ms) { await wait(ms); live(my); }
  async function typeIn(my, el, text, cps) {
    if (R) { el.textContent = text; return; }
    el.textContent = "";
    for (var i = 1; i <= text.length; i++) {
      el.textContent = text.slice(0, i);
      await W(my, 1000 / cps * (text[i - 1] === " " ? 1.4 : 1));
    }
  }
  function halt() {
    tp.stop(); tiles.forEach(function (t) { t.tp.stop(); });
  }
  function reset() {
    halt();
    say.textContent = ""; on(ask, false); on(reply, false);
    tileBox.classList.remove("picked"); tiles.forEach(function (t) { t.el.classList.remove("pick"); });
    checks.forEach(function (c) { on(c, false); c.classList.remove("ping"); }); on(slider, false); on(file, false);
    setTwist(45); setLitres(jugs[0]);
    log.classList.remove("ok");
    tp.model = null; tp.flash = 0; tp.alpha = 1; tp.turning = false; tp.draw();
  }
  var SCENE = { describe: "hwChat", sketch: "hwSketch", build: "hwBuild", check: "hwBuild", shape: "hwBuild" };
  // each stage as it ends, drawn at once
  var ENDED = {
    describe: function () {
      say.textContent = "A watering jug for my plants, with a twist."; on(ask, true); on(reply, true);
    },
    sketch: function () {
      tiles.forEach(function (t, i) {
        t.tp.model = sk[i]; t.tp.progress = 1; t.tp.angle = -.4; t.tp.alpha = 1; t.tp.turning = false; t.tp.draw();
      });
      tileBox.classList.add("picked"); tiles[2].el.classList.add("pick");
    },
    build: function () {
      tp.model = jugs[0]; tp.progress = 1; tp.angle = -.45; tp.alpha = 1; tp.turning = false; tp.draw();
      log.textContent = "Built in OpenSCAD";
    },
    check: function () {
      checks.forEach(function (c) { on(c, true); }); on(file, true); log.textContent = "Print file ready";
    },
    shape: function () {
      on(file, false); on(slider, true); setTwist(TWISTS[TWISTS.length - 1]);
      tp.model = jugs[jugs.length - 1]; setLitres(jugs[jugs.length - 1]); tp.draw();
      log.textContent = "Checked again"; log.classList.add("ok");
    },
  };
  var PLAY = {
    describe: async function (my) {
      await W(my, 350);
      await typeIn(my, say, "A watering jug for my plants, with a twist.", 32);
      await W(my, 300); on(ask, true);
      await W(my, 650); on(reply, true);
      await W(my, 900);
    },
    sketch: async function (my) {
      tiles.forEach(function (t, i) {
        t.tp.model = sk[i]; t.tp.progress = 0; t.tp.angle = -.4; t.tp.alpha = 1; t.tp.turning = true;
        wait(100 + i * 120).then(function () { if (my === gen) t.tp.to("progress", 1, 1000, function (k) { return k; }); });
      });
      await W(my, 1450);
      tileBox.classList.add("picked"); tiles[2].el.classList.add("pick");
      await W(my, 750);
      tiles.forEach(function (t) { t.tp.turning = false; });
    },
    build: async function (my) {
      log.textContent = "Building in OpenSCAD";
      tp.model = jugs[0]; tp.progress = 0; tp.angle = -.75; tp.spin = .2; tp.turning = true; tp.wake();
      await tp.to("progress", 1, 1900, function (k) { return k; }); live(my);
    },
    check: async function (my) {
      log.textContent = "Checking that it will print";
      await checksIn(140, my);
      on(file, true); log.textContent = "Print file ready";
      await W(my, 1150);
    },
    // the camera holds still, so the only thing that moves is the shape
    shape: async function (my) {
      log.textContent = "Move the Twist slider";
      tp.turning = false;
      on(file, false); on(slider, true);
      await tp.to("angle", -.45, 450); live(my);
      for (var i = 1; i < TWISTS.length; i++) {
        await slide(TWISTS[i - 1], TWISTS[i], 520); live(my);
        tp.model = jugs[i]; tp.flash = 1; setLitres(jugs[i]);
        log.textContent = "Rebuilt and checked";
        checks.forEach(function (c) { c.classList.remove("ping"); void c.offsetWidth; c.classList.add("ping"); });
        tp.to("flash", 0, 520);
        await W(my, 300);
      }
      log.textContent = "Checked again"; log.classList.add("ok");
      tp.spin = .3; tp.turning = true;
      await W(my, 1700);
      await tp.to("alpha", 0, 380); live(my);
      tp.turning = false;
    },
  };
  // show one stage: the ones before it as they end, then it - played, and the
  // film goes on from there; under reduced motion, it as it ends, held still
  async function film(from) {
    var my = ++gen, k = STEPS.indexOf(from);
    reset();
    for (var i = 0; i < k; i++) ENDED[STEPS[i]]();
    try {
      if (R) { rail(from); scene(SCENE[from]); ENDED[from](); return; }
      for (;;) {
        for (var j = k; j < STEPS.length; j++) {
          rail(STEPS[j]); scene(SCENE[STEPS[j]]);
          await PLAY[STEPS[j]](my);
        }
        reset(); k = 0;
      }
    } catch (e) { if (e !== STOP) throw e; }
  }

  async function play() {
    jugs = await Promise.all(TWISTS.map(function (t) { return Toolpath.load("hero/jug-" + t + ".json"); }));
    sk = await Promise.all(tiles.map(function (t) { return Toolpath.load(t.f); }));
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
    // on a phone the first screen keeps the finished jug the caption speaks
    // of: a scroll or a touch elsewhere is reading, not asking to watch - a
    // tap on the window plays the film (a scroll used to empty it, 2026-11-28)
    var phone = matchMedia("(max-width: 640px)").matches;
    var evs = R || phone ? [] : ["pointermove", "scroll", "touchstart", "keydown"];
    var started = false;
    function start(step) {
      if (!started) {
        started = true;
        evs.forEach(function (t) { removeEventListener(t, wake); });
        win.removeEventListener("click", wake);
      }
      film(step).catch(function (e) { if (window.console) console.error(e); });
    }
    function wake() { if (!started) start("describe"); }
    evs.forEach(function (t) { addEventListener(t, wake, { passive: true }); });
    if (!R) win.addEventListener("click", wake);
    // a stage's name in the rail shows that stage
    $$(".hwRail button").forEach(function (b) {
      b.addEventListener("click", function (ev) { ev.stopPropagation(); start(b.getAttribute("data-step")); });
    });
  }
  play().catch(function (e) { if (window.console) console.error(e); });
})();
