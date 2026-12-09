// Easter egg: keep scrolling once you've reached the end of the page and the little face wakes up;
// its arms then swing left and right with the mouse, together, like windshield wipers.
(function () {
  var face = document.querySelector('.work-more__face');
  if (!face) return;

  var MAX = 42;        // degrees each way
  var WAKE_AT = 240;   // how far (in wheel/touch px) you have to push past the end
  var pushed = 0, awake = false, target = 0, angle = 0, vel = 0, raf = 0;
  var squish = 0, squishVel = 0;   // 0 = round, 1 = fully squashed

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
      // each push past the end squashes the face a little; it springs back once you stop
      squish = Math.min(1, squish + Math.min(dy, 120) / 500);
      tick();
      if (pushed > WAKE_AT) wake();
    } else if (dy < 0) {
      pushed = 0;
    }
  }

  // a springy follow, so the arms overshoot a touch and settle like wiper blades
  var last = 0;
  function step(now) {
    var dt = Math.min((now - (last || now)) / 1000, 1 / 30);
    last = now;
    var force = (target - angle) * 170 - vel * 13;
    vel += force * dt;
    angle += vel * dt;
    face.style.setProperty('--wipe', angle.toFixed(2) + 'deg');
    // a loose spring: it overshoots into a tall stretch and jiggles a few times before settling round
    squishVel += (-squish * 320 - squishVel * 10.5) * dt;
    squish += squishVel * dt;
    face.style.setProperty('--squish', squish.toFixed(3));
    if (Math.abs(target - angle) < 0.05 && Math.abs(vel) < 0.05 &&
        Math.abs(squish) < 0.002 && Math.abs(squishVel) < 0.01) {
      face.style.setProperty('--squish', '0');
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
  window.addEventListener('touchend', function () { touchY = null; }, { passive: true });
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
