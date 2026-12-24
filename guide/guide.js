// Shared by the installation guide (setup.html) and the user guide (use.html).
// Everything is loaded with the page, so it keeps working on the unit's setup Wi-Fi, without internet.
(function () {
  var G = window.G = {};
  var KEY = 'irisdyne_guide';

  G.N = 16;
  G.GREEN = '#00ff00'; G.AMBER = '#ff8c00'; G.RED = '#ff0000'; G.BLUE = '#2060ff'; G.PURPLE = '#9a30ff'; G.CYAN = '#00e5ff';
  G.reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  G.$ = function (id) { return document.getElementById(id); };
  G.q = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  // ---- Progress, unit and stop point: kept while this tab is open (the menu page clears them) ----
  var s = G.state = { at: 0, seen: 0, agreed: false, unit: 'in', stop: 450 };
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    s.at = saved.at | 0;
    s.seen = saved.seen | 0;
    s.agreed = saved.agreed === true;
    if (['cm', 'in', 'ft_in', 'ft'].indexOf(saved.unit) >= 0) s.unit = saved.unit;
    if (saved.stop >= 150 && saved.stop <= 2500) s.stop = Number(saved.stop);
  } catch (e) { }
  G.save = function () { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } };

  // ---- Units, as the dashboard formats them (the car display shows whole inches for FT + IN) ----
  G.fmt = function (mm, onDisplay) {
    if (s.unit === 'in') return (mm / 25.4).toFixed(1) + ' in';
    if (s.unit === 'ft') return (mm / 304.8).toFixed(2) + ' ft';
    if (s.unit === 'ft_in') {
      var all = mm / 25.4, ft = Math.floor(all / 12), rest = Number((all - ft * 12).toFixed(onDisplay ? 0 : 1));
      if (rest >= 12) { ft += 1; rest = 0; }
      return ft + "' " + rest + '"';
    }
    var cm = Math.round(mm / 10);
    return cm >= 100 ? (cm / 100).toFixed(2) + ' m' : cm + ' cm';
  };
  // A distance inside a sentence: inches, with centimetres in parentheses
  G.both = function (mm) { return Math.round(mm / 25.4) + ' in (' + Math.round(mm / 10) + ' cm)'; };
  // Where the warning starts: 1.2 m, moved up like SET STOP HERE does when the stop point is close to it
  G.warnAt = function () { return s.stop + 200 >= 1200 ? Math.min(3800, s.stop + 600) : 1200; };

  G.unitButtons = function (after) {
    G.q('.units button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-u') === s.unit ? 'true' : 'false');
      b.onclick = function () { s.unit = b.getAttribute('data-u'); G.save(); G.unitButtons(after); after(); };
    });
  };

  // ---- Light strips ----
  G.buildStrip = function (el) {
    var leds = [];
    for (var i = 0; i < G.N; i++) { var d = document.createElement('span'); d.className = 'led'; el.appendChild(d); leds.push(d); }
    return leds;
  };
  G.paint = function (leds, fn) {
    for (var i = 0; i < G.N; i++) {
      var c = fn(i);
      leds[i].style.background = c ? c[0] : '#1a2130';
      leds[i].style.opacity = c ? c[1] : 1;
    }
  };
  function all(c, a) { return function () { return [c, a]; }; }
  function off() { return null; }
  G.blink = function (c) { return function (t) { return (t % 2) < 1 ? all(c, 1) : off; }; };
  function breathe(c, period) {
    return function (t) { return all(c, G.reduce ? 1 : 0.1 + 0.9 * (0.5 - 0.5 * Math.cos(2 * Math.PI * t / period))); };
  }
  G.bar = function (c, period) {
    return function (t) {
      var lit = G.reduce ? G.N / 2 : 1 + Math.floor((t % period) / period * G.N);
      return function (i) { return i < lit ? [c, 1] : null; };
    };
  };

  var signals = [
    ['Solid green', G.GREEN, 'SAFE: a car is there and still far from the stop point. The green grows brighter as the car comes closer.', function () { return all(G.GREEN, 1); }],
    ['Amber filling up', G.AMBER, 'WARN: getting close. The more amber, the closer to the stop point.', G.bar(G.AMBER, 4)],
    ['Solid red', G.RED, 'STOP: stop the car now.', function () { return all(G.RED, 1); }],
    ['Dim green', G.GREEN, 'Working, no warning right now. It does NOT mean the space is clear.', function () { return all(G.GREEN, 0.18); }],
    ['Slow red blink', G.RED, 'Sensor problem. Unplug the unit and plug it in again. If it stays, tell us.', G.blink(G.RED)],
    ['Blue bar filling', G.BLUE, 'Starting up. Takes about 10 seconds.', G.bar(G.BLUE, 5)],
    ['One green pulse', G.GREEN, 'Ready. Shown once after starting.', breathe(G.GREEN, 3)],
    ['Slow blue blink', G.BLUE, 'No home Wi-Fi saved yet. Do the setup.', G.blink(G.BLUE)],
    ['Slow purple blink', G.PURPLE, 'Cannot reach the saved home Wi-Fi.', G.blink(G.PURPLE)],
    ['Blue breathing', G.BLUE, 'The car display pairing window is open.', breathe(G.BLUE, 2)],
    ['Solid purple', G.PURPLE, 'Calibrating the distance.', function () { return all(G.PURPLE, 1); }],
    ['Cyan bar, updating', G.CYAN, 'Software update. Do NOT unplug the unit.', G.bar(G.CYAN, 8)],
    ['Blue ends', G.BLUE, 'The first and last light: a new version is waiting. Shown only while no car is moving.',
      function () { return function (i) { return i === 0 || i === G.N - 1 ? [G.BLUE, 1] : [G.GREEN, 0.18]; }; }]
  ];

  // Builds the light signal chooser inside el. Returns the painter to call with the time in seconds.
  G.lights = function (el) {
    el.className = 'stage';
    var strip = document.createElement('div'); strip.className = 'strip'; strip.setAttribute('aria-hidden', 'true');
    var cap = document.createElement('p'); cap.className = 'cap'; cap.setAttribute('aria-live', 'polite');
    var box = document.createElement('div'); box.className = 'signals';
    el.appendChild(strip); el.appendChild(cap); el.appendChild(box);
    var leds = G.buildStrip(strip), sig = 0;
    function pick(n) {
      sig = n;
      cap.textContent = signals[n][2];
      Array.prototype.forEach.call(box.children, function (b, i) { b.setAttribute('aria-pressed', i === n ? 'true' : 'false'); });
    }
    signals.forEach(function (sg, n) {
      var b = document.createElement('button');
      b.type = 'button';
      var dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = sg[1];
      if (sg[0] === 'Dim green') dot.style.opacity = 0.35;
      b.appendChild(dot);
      b.appendChild(document.createTextNode(sg[0]));
      b.addEventListener('click', function () { pick(n); });
      box.appendChild(b);
    });
    pick(0);
    return function (t) { G.paint(leds, signals[sig][3](t)); };
  };

  // ---- "parking.local does not open", one text for both guides ----
  var LOCAL = '<details><summary>parking.local does not open</summary><ol>' +
    '<li>Type it in full, with <code>http://</code> in front: <code>http://parking.local</code>. Without it the browser may search the web instead.</li>' +
    '<li>Stay on your home Wi-Fi. Turn off mobile data and any VPN.</li>' +
    '<li><strong>Android:</strong> names ending in <code>.local</code> need Android 12 or newer. If yours is newer and it still fails, try turning Private DNS off.</li>' +
    '<li><strong>iPhone or iPad:</strong> try Safari. For another browser, allow it under Settings &gt; (the browser) &gt; Local Network.</li>' +
    '<li><strong>Windows:</strong> turn off the VPN.</li>' +
    '<li><strong>It worked before and suddenly does not (for example on the computer, while the phone still opens it)?</strong> Wait 5 to 10 minutes: the router sometimes answers this name wrongly for a while, and it normally recovers by itself. If it does not, restart the unit: unplug its USB power for 10 seconds and plug it back in. The address <code>http://parking.local</code> works again a minute after it starts. Still nothing: restart the computer or phone you are using.</li>' +
    '<li><strong>Always works: the IP address.</strong> Open your router\'s list of connected devices and find the unit: its name starts with <code>esp32</code> and ends with your unit code, the same 4 characters as in <code>Base-Unit-Setup-XXXX</code> (digits and letters, for example <code>371C</code>). Type its address, for example <code>http://192.168.1.23</code>, and save it as a bookmark.</li>' +
    '</ol></details>';
  G.q('[data-local]').forEach(function (el) { el.innerHTML = LOCAL; });
})();
