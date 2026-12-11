// Easter egg: keep scrolling once you've reached the end of the page and the little face wakes up;
// its arms then swing left and right with the mouse, together, like windshield wipers.
(function () {
  var face = document.querySelector('.work-more__face');
  if (!face) return;

  var MAX = 42;        // degrees each way
  var WAKE_AT = 240;   // how far (in wheel/touch px) you have to push past the end
  var pushed = 0, awake = false, target = 0, angle = 0, vel = 0, raf = 0;
  var SPREAD = 12;     // px between characters at full pull
  var pull = 0, spread = 0, spreadVel = 0, releaseTimer = 0;

  function atEnd() {
    // generous slack: phone toolbars change the viewport height as you scroll
    var h = Math.min(window.innerHeight, document.documentElement.clientHeight || window.innerHeight);
    return h + window.scrollY >= document.documentElement.scrollHeight - 40;
  }

  function wake() {
    if (awake) return;
    awake = true;
    face.classList.add('is-awake');
    // a little hello wiggle so you notice it came alive
    vel = 260;
    tick();
  }

  function sleep() {
    pushed = 0;
    if (!awake) return;
    awake = false;
    face.classList.remove('is-awake');
    target = 0;
    tick();
  }

  function push(dy) {
    if (dy > 0 && atEnd()) {
      pushed += dy;
      // the further you pull past the end, the wider the face spreads; let go and it snaps back
      // the faint tail of trackpad momentum doesn't count, so it lets go as the page settles
      if (dy >= 3 || touchY !== null) pull += Math.min(dy, 120);
      // a finger holds the stretch until it lifts; a wheel or trackpad lets go once it goes quiet
      clearTimeout(releaseTimer);
      if (touchY === null) releaseTimer = setTimeout(release, 160);
      tick();
      if (pushed > WAKE_AT) wake();
    } else if (dy < 0) {
      pushed = 0;
    }
  }

  function release() { pull = 0; tick(); }

  // a springy follow, so the arms overshoot a touch and settle like wiper blades
  var last = 0;
  function step(now) {
    var dt = Math.min((now - (last || now)) / 1000, 1 / 30);
    last = now;
    var force = (target - angle) * 170 - vel * 13;
    vel += force * dt;
    angle += vel * dt;
    face.style.setProperty('--wipe', angle.toFixed(2) + 'deg');
    // the pull leaks away like the page's own rubber band, so as the page settles back to its end
    // (trackpad momentum fading out included) the face settles back with it; a finger holds it
    if (touchY === null) pull *= Math.exp(-dt / 0.1);
    // eases out toward 12px as you pull, then a bouncy spring back to tight when you let go
    var goal = SPREAD * (1 - Math.exp(-pull / 150));
    spreadVel += ((goal - spread) * 520 - spreadVel * 13.5) * dt;
    spread = Math.max(-2, spread + spreadVel * dt);
    face.style.setProperty('--spread', spread.toFixed(2) + 'px');
    if (Math.abs(target - angle) < 0.05 && Math.abs(vel) < 0.05 &&
        pull < 1 && Math.abs(goal - spread) < 0.02 && Math.abs(spreadVel) < 0.05) {
      pull = 0;
      face.style.setProperty('--spread', '0px');
      raf = 0; last = 0;
      return;
    }
    raf = requestAnimationFrame(step);
  }
  function tick() { if (!raf) raf = requestAnimationFrame(step); }

  window.addEventListener('wheel', function (e) { push(e.deltaY); }, { passive: true });

  var touchY = null;
  window.addEventListener('touchstart', function (e) {
    touchY = e.touches[0].clientY;
    follow(e.touches[0].clientX);
  }, { passive: true });
  window.addEventListener('touchend', function () { touchY = null; release(); }, { passive: true });
  window.addEventListener('touchmove', function (e) {
    var y = e.touches[0].clientY;
    if (touchY !== null) push(touchY - y);
    touchY = y;
  }, { passive: true });

  window.addEventListener('scroll', function () { if (!atEnd()) sleep(); }, { passive: true });

  function follow(x) {
    if (!awake) return;
    var r = face.getBoundingClientRect();
    var t = (x - (r.left + r.width / 2)) / (window.innerWidth / 2.5);
    t = Math.max(-1, Math.min(1, t));
    // mouse to the right swings the blades right (counter-clockwise from their top pivots)
    target = -t * MAX;
    tick();
  }
  window.addEventListener('pointermove', function (e) { follow(e.clientX); }, { passive: true });
  window.addEventListener('touchmove', function (e) { follow(e.touches[0].clientX); }, { passive: true });
})();
