/* Sunny Plot · 阳光小园 — a small gardening game, plain canvas, no libraries.
   Loop: pick a seed -> plant in an empty bed -> water it -> it grows overnight
   -> clear weeds / spray aphids -> harvest ripe crops for coins -> end the day.
   Goal: earn 500 coins within 14 days. Rainy days water the whole garden free. */
(function () {
  'use strict';

  // ---- crops: cost to sow, days to ripen, sale price, look ----
  var CROPS = [
    { id: 'carrot',    name: 'Carrot',    icon: '🥕', cost: 5,  days: 2, sell: 12, sprout: '🌱', mid: '🥕', ripe: '🥕', color: '#e8703a' },
    { id: 'lettuce',   name: 'Lettuce',   icon: '🥬', cost: 8,  days: 3, sell: 20, sprout: '🌱', mid: '🥬', ripe: '🥬', color: '#4da34d' },
    { id: 'sunflower', name: 'Sunflower', icon: '🌻', cost: 12, days: 3, sell: 30, sprout: '🌱', mid: '🌻', ripe: '🌻', color: '#f2b705' },
    { id: 'tomato',    name: 'Tomato',    icon: '🍅', cost: 15, days: 4, sell: 38, sprout: '🌱', mid: '🍅', ripe: '🍅', color: '#d9382b' },
    { id: 'strawberry',name: 'Strawberry',icon: '🍓', cost: 20, days: 5, sell: 55, sprout: '🌱', mid: '🍓', ripe: '🍓', color: '#e83e6b' },
    { id: 'pumpkin',   name: 'Pumpkin',   icon: '🎃', cost: 25, days: 6, sell: 80, sprout: '🌱', mid: '🎃', ripe: '🎃', color: '#e8821e' },
  ];
  var GOAL = 500, TOTAL_DAYS = 14, ROWS = 4, COLS = 5;
  var SEED = 20261201; // browser demo randomness only; the graded sim lives in main.ts

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rng = mulberry32(SEED);

  // ---- state ----
  var state;
  function freshState() {
    var beds = [];
    for (var i = 0; i < ROWS * COLS; i++) beds.push({ crop: null, age: 0, watered: false, dry: 0, weed: false, bug: false, wilted: false });
    return {
      coins: 60, day: 1, earned: 0, harvested: 0, planted: 0,
      weeded: 0, sprayed: 0, weather: 'sunny', beds: beds,
      tool: 'seed', seed: 'carrot', over: false, started: false,
    };
  }
  state = freshState();

  function cropById(id) {
    for (var i = 0; i < CROPS.length; i++) if (CROPS[i].id === id) return CROPS[i];
    return CROPS[0];
  }
  function ripe(b) { return b.crop && b.age >= cropById(b.crop).days; }

  // ---- weather: sunny most days, rain about 1 in 4, never two rains in a row ----
  function rollWeather(prev) {
    if (prev === 'rainy') return 'sunny';
    return rng() < 0.24 ? 'rainy' : 'sunny';
  }

  // ---- morning events: weeds and aphids sprout on random beds ----
  function morningEvents() {
    var empty = [], planted = [];
    state.beds.forEach(function (b, i) { (b.crop ? planted : empty).push(i); });
    var weeds = 1 + Math.floor(rng() * 2), bugs = rng() < 0.55 ? 1 : 0;
    while (weeds-- > 0 && empty.length) {
      var w = empty.splice(Math.floor(rng() * empty.length), 1)[0];
      state.beds[w].weed = true;
    }
    while (bugs-- > 0 && planted.length) {
      var g = planted.splice(Math.floor(rng() * planted.length), 1)[0];
      if (!state.beds[g].bug) state.beds[g].bug = true;
    }
    if (state.weather === 'rainy') state.beds.forEach(function (b) { if (b.crop) b.watered = true; });
  }

  // ---- overnight growth ----
  function endDay() {
    if (state.over) return;
    var grown = 0, wilted = 0;
    state.beds.forEach(function (b) {
      if (!b.crop) { b.watered = false; return; }
      if (b.wilted) { b.crop = null; b.wilted = false; b.age = 0; wilted++; return; }
      if (b.watered) {
        if (!ripe(b)) { b.age++; grown++; }
        b.dry = 0;
      } else {
        b.dry++;
        if (b.dry >= 2) { b.wilted = true; wilted++; }
      }
      b.watered = false;
    });
    state.day++;
    if (state.day > TOTAL_DAYS) { finishSeason(); return; }
    state.weather = rollWeather(state.weather);
    morningEvents();
    var rainNote = state.weather === 'rainy' ? ' 🌧️ Rain watered the whole garden!' : '';
    showDayCard('🌙 Day ' + (state.day - 1) + ' done',
      grown + ' crop' + (grown === 1 ? '' : 's') + ' grew overnight.' +
      (wilted ? ' ' + wilted + ' wilted away.' : '') + rainNote +
      '<br>Coins: <b>' + state.coins + '</b> · earned so far: <b>' + state.earned + ' / ' + GOAL + '</b> · ' +
      (TOTAL_DAYS - state.day + 1) + ' day' + (TOTAL_DAYS - state.day + 1 === 1 ? '' : 's') + ' left.');
    say('Day ' + state.day + ' — ' + (state.weather === 'rainy' ? 'rainy, no watering needed!' : 'sunny. Water your crops!'));
    render();
  }

  function finishSeason() {
    state.over = true;
    var won = state.earned >= GOAL;
    $('endEmoji').textContent = won ? '🏆' : '🌧️';
    $('endTitle').textContent = won ? 'Harvest champion!' : 'Season over';
    $('endBody').innerHTML = won
      ? 'You earned <b>' + state.earned + ' coins</b> in 14 days — goal smashed! ' +
        state.harvested + ' crops harvested, ' + state.planted + ' planted, ' +
        state.weeded + ' weeds pulled, ' + state.sprayed + ' bugs sprayed. The garden loves you. 🌻'
      : 'You earned <b>' + state.earned + ' / ' + GOAL + ' coins</b> — just short this season. ' +
        state.harvested + ' crops harvested. Try a faster crop mix next time — carrots and sunflowers pay back quick!';
    $('endCard').classList.remove('hidden');
    log('Season over: earned ' + state.earned + ' coins, ' + state.harvested + ' harvested.');
    render();
  }

  function showDayCard(title, body) {
    $('dayTitle').textContent = title;
    $('dayBody').innerHTML = body;
    $('dayCard').classList.remove('hidden');
  }

  // ---- player actions ----
  function actOnBed(i) {
    var b = state.beds[i];
    if (state.over || !state.started) return;
    // Ripe crops are harvested by clicking them with any tool except the shovel.
    if (b.crop && ripe(b) && state.tool !== 'shovel') {
      var cc = cropById(b.crop);
      state.coins += cc.sell; state.earned += cc.sell; state.harvested++;
      log('Harvested ' + cc.icon + ' ' + cc.name + ' (+' + cc.sell + ' 🪙).');
      say('Harvested ' + cc.name + ' for +' + cc.sell + ' coins! 🎉');
      b.crop = null; b.age = 0; b.watered = false; b.dry = 0; b.bug = false;
      if (state.earned >= GOAL) log('<b>Goal reached — 500 coins earned!</b> Keep going, champion. 🏆');
      render();
      return;
    }
    if (state.tool === 'seed') {
      if (b.crop) { say('That bed is already planted.'); return; }
      if (b.weed) { say('Pull the weed first with the shovel!'); return; }
      var c = cropById(state.seed);
      if (state.coins < c.cost) { say('Not enough coins for ' + c.name + ' seeds (' + c.cost + '). Harvest something first!'); return; }
      state.coins -= c.cost; b.crop = c.id; b.age = 0; b.dry = 0; b.watered = false; b.wilted = false;
      state.planted++;
      log('Planted ' + c.icon + ' ' + c.name + ' (−' + c.cost + ' 🪙).');
      say('Planted ' + c.name + '! Water it so it grows tonight. 💧');
    } else if (state.tool === 'water') {
      if (!b.crop) { say('Nothing to water here — plant a seed first.'); return; }
      if (b.wilted) { b.wilted = false; b.dry = 0; b.watered = true; say('You revived the wilted crop! Keep watering it.'); log('Revived a wilted crop.'); }
      else if (b.watered) { say('Already watered today.'); return; }
      else { b.watered = true; b.dry = 0; say('Watered! It will grow tonight. 💧'); }
    } else if (state.tool === 'shovel') {
      if (b.weed) { b.weed = false; state.weeded++; log('Pulled a weed. 🌱'); say('Weed pulled!'); }
      else if (b.wilted) { b.crop = null; b.wilted = false; b.age = 0; say('Cleared the dead plant. The bed is free again.'); }
      else say('No weed here.');
    } else if (state.tool === 'spray') {
      if (b.bug) { b.bug = false; state.sprayed++; log('Sprayed away aphids. 🐛'); say('Bugs gone!'); }
      else say('No bugs on this bed.');
    }
    render();
  }

  // ---- canvas layout ----
  function bedRect(i) {
    var col = i % COLS, row = Math.floor(i / COLS);
    var x0 = 60, y0 = 150, w = 164, h = 88, gap = 8;
    return { x: x0 + col * (w + gap), y: y0 + row * (h + gap), w: w, h: h };
  }

  function draw() {
    var W = cv.width, H = cv.height;
    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, 170);
    sky.addColorStop(0, state.weather === 'rainy' ? '#9db8c9' : '#8fd0f0');
    sky.addColorStop(1, state.weather === 'rainy' ? '#c9d8de' : '#d8f0c0');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 170);
    // sun / rain cloud
    if (state.weather === 'rainy') {
      ctx.fillStyle = '#7d97a8';
      ctx.beginPath(); ctx.ellipse(120, 62, 62, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(180, 70, 52, 26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5d7d90'; ctx.font = '20px sans-serif';
      ctx.fillText('💧 💧 💧', 110, 118);
    } else {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(110, 66, 38, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 5;
      for (var a = 0; a < 8; a++) {
        var ang = a * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(110 + Math.cos(ang) * 48, 66 + Math.sin(ang) * 48);
        ctx.lineTo(110 + Math.cos(ang) * 62, 66 + Math.sin(ang) * 62);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(700, 56, 56, 22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(760, 64, 44, 18, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#2f6b2f'; ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
    ctx.fillText(state.weather === 'rainy' ? '🌧️ Rainy day — free watering!' : '☀️ A sunny day in the garden', 300, 60);
    ctx.font = '15px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#4a6b35';
    ctx.fillText('Click a bed to ' + (state.tool === 'seed' ? 'plant ' + cropById(state.seed).name :
      state.tool === 'water' ? 'water' : state.tool === 'shovel' ? 'weed' : 'spray bugs'), 300, 86);
    // fence + soil
    ctx.fillStyle = '#7ec850'; ctx.fillRect(0, 120, W, 40);
    ctx.fillStyle = '#8a6a45'; ctx.fillRect(0, 128, W, 6);
    ctx.fillStyle = '#6b9e3f';
    for (var f = 0; f < 12; f++) ctx.fillRect(20 + f * 82, 108, 10, 40);
    ctx.fillStyle = '#a9805a'; ctx.fillRect(40, 140, W - 80, H - 160);
    ctx.fillStyle = '#966f47'; ctx.fillRect(40, 140, W - 80, 8);
    // beds
    for (var i = 0; i < state.beds.length; i++) {
      var b = state.beds[i], r = bedRect(i);
      ctx.fillStyle = b.crop ? '#7a5230' : '#8f6a42';
      roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.fillRect(r.x + 8, r.y + 8, r.w - 16, 6);
      // NOTE: a translucent fillStyle dulls colour-emoji glyphs in Chromium's
      // canvas (the alpha tints them), so reset to an opaque colour before
      // drawing any emoji on this bed.
      ctx.fillStyle = '#ffffff';
      var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (b.weed) { ctx.font = '30px sans-serif'; ctx.fillText('🌿', r.x + 8, r.y + 36); }
      if (b.bug) { ctx.font = '26px sans-serif'; ctx.fillText('🐛', r.x + r.w - 42, r.y + 34); }
      if (b.crop) {
        var c = cropById(b.crop);
        var stage = ripe(b) ? c.ripe : (b.age === 0 ? c.sprout : c.mid);
        ctx.font = ripe(b) ? '44px sans-serif' : '36px sans-serif';
        ctx.fillText(stage, cx - 22, cy + 16);
        if (ripe(b)) {
          ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
          ctx.fillStyle = '#ffe66d';
          var label = '✦ RIPE ✦';
          ctx.fillText(label, cx - ctx.measureText(label).width / 2, r.y + r.h - 10);
          ctx.fillStyle = '#fff';
        }
        if (b.watered && !ripe(b)) { ctx.font = '20px sans-serif'; ctx.fillText('💧', r.x + r.w - 30, r.y + r.h - 8); }
        if (b.wilted) { ctx.font = '30px sans-serif'; ctx.fillText('🥀', cx - 15, cy + 12); }
        // growth dots (only while still growing)
        if (!ripe(b)) {
          ctx.fillStyle = 'rgba(255,255,255,.75)';
          for (var d = 0; d < c.days; d++) {
            ctx.beginPath(); ctx.arc(r.x + 16 + d * 14, r.y + r.h - 12, 4, 0, Math.PI * 2); ctx.fill();
            if (d < b.age) { ctx.fillStyle = '#7bc043'; ctx.beginPath(); ctx.arc(r.x + 16 + d * 14, r.y + r.h - 12, 4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.75)'; }
          }
        }
      } else if (!b.weed) {
        ctx.font = '13px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.65)';
        ctx.fillText('empty bed', cx - 30, cy + 5);
      }
      if (b.wilted) { ctx.font = '13px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffd0d0'; ctx.fillText('wilted — water to revive', cx - 62, r.y + r.h - 10); }
    }
    // watering can + tools hint at bottom
    ctx.fillStyle = '#4a3220'; ctx.font = '15px "Trebuchet MS", sans-serif';
    ctx.fillText('Tool: ' + (state.tool === 'seed' ? '🌱 plant ' + cropById(state.seed).name :
      state.tool === 'water' ? '💧 watering can' : state.tool === 'shovel' ? '⛏️ shovel' : '🧴 bug spray') +
      '   ·   Ripe crops sparkle — click them to harvest!', 60, H - 14);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- HUD / seeds / log ----
  function render() {
    $('coins').textContent = state.coins;
    $('day').textContent = Math.min(state.day, TOTAL_DAYS);
    $('earned').textContent = state.earned;
    $('weather').textContent = state.weather === 'rainy' ? '🌧️ Rainy' : '☀️ Sunny';
    $('goalf').style.width = Math.min(100, state.earned / GOAL * 100) + '%';
    var cal = $('cal'); cal.innerHTML = '';
    for (var d = 1; d <= TOTAL_DAYS; d++) {
      var s = document.createElement('span');
      s.textContent = (d < state.day || state.over ? '✔ ' : d === state.day ? '★ ' : '') + 'Day ' + d;
      if (d < state.day || state.over) s.className = 'done';
      else if (d === state.day) s.className = 'today';
      cal.appendChild(s);
    }
    document.querySelectorAll('.seed').forEach(function (el) {
      var c = cropById(el.dataset.seed);
      el.classList.toggle('sel', state.tool === 'seed' && state.seed === c.id);
      el.disabled = state.coins < c.cost;
    });
    document.querySelectorAll('.tool').forEach(function (el) {
      el.classList.toggle('sel', state.tool === el.dataset.tool);
    });
    draw();
  }

  function say(t) { $('msg').textContent = t; }
  function log(t) {
    var el = $('log');
    var div = document.createElement('div');
    div.innerHTML = 'Day ' + Math.min(state.day, TOTAL_DAYS) + ' — ' + t;
    el.appendChild(div);
    el.scrollTop = el.scrollHeight;
  }

  function buildSeeds() {
    var wrap = $('seeds'); wrap.innerHTML = '';
    CROPS.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'seed'; b.dataset.seed = c.id;
      b.innerHTML = c.icon + ' ' + c.name + ' · ' + c.cost + '🪙<small>' + c.days + ' days · sells ' + c.sell + '🪙</small>';
      b.addEventListener('click', function () { state.tool = 'seed'; state.seed = c.id; say('Planting ' + c.name + ' — click an empty bed.'); render(); });
      wrap.appendChild(b);
    });
  }

  // ---- wiring ----
  cv.addEventListener('click', function (e) {
    var rect = cv.getBoundingClientRect();
    var x = (e.clientX - rect.left) * cv.width / rect.width;
    var y = (e.clientY - rect.top) * cv.height / rect.height;
    for (var i = 0; i < state.beds.length; i++) {
      var r = bedRect(i);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { actOnBed(i); return; }
    }
  });
  document.querySelectorAll('.tool').forEach(function (el) {
    el.addEventListener('click', function () {
      state.tool = el.dataset.tool;
      say(state.tool === 'water' ? 'Watering can ready — click a planted bed.' :
        state.tool === 'shovel' ? 'Shovel ready — click a weed or a wilted plant.' :
        state.tool === 'spray' ? 'Bug spray ready — click a bed with aphids.' :
        'Pick a seed below, then click an empty bed.');
      render();
    });
  });
  $('endday').addEventListener('click', function () {
    if (!state.started) { say('Start the game first!'); return; }
    if (state.over) return;
    endDay();
  });
  $('startBtn').addEventListener('click', function () {
    state.started = true;
    $('titleCard').classList.add('hidden');
    morningEvents();
    say('Day 1 — plant your first seeds!');
    log('Season started with 60 coins. Goal: earn 500 in 14 days.');
    render();
  });
  $('howBtn').addEventListener('click', function () { $('helpCard').classList.remove('hidden'); });
  $('closeHelp').addEventListener('click', function () { $('helpCard').classList.add('hidden'); });
  $('nextDayBtn').addEventListener('click', function () { $('dayCard').classList.add('hidden'); render(); });
  $('againBtn').addEventListener('click', function () {
    state = freshState(); state.started = true; rng = mulberry32(SEED + 7);
    $('endCard').classList.add('hidden'); $('dayCard').classList.add('hidden');
    $('log').innerHTML = '<b>Garden ledger</b> — every coin, counted.';
    morningEvents(); say('A fresh season! Plant your first seeds.'); render();
  });

  // ---- demo presets for screenshots (?demo=garden | harvest | goal) ----
  function preset(kind) {
    state.started = true;
    $('titleCard').classList.add('hidden');
    var i, c;
    function plant(idx, id, age, watered) {
      var b = state.beds[idx]; b.crop = id; b.age = age; b.watered = !!watered; b.dry = 0;
    }
    if (kind === 'garden') {
      state.day = 5; state.coins = 148; state.earned = 213; state.harvested = 9; state.planted = 24;
      state.weather = 'sunny';
      plant(0, 'carrot', 2, true); plant(1, 'sunflower', 2, true); plant(2, 'lettuce', 1, false);
      plant(3, 'tomato', 3, true); plant(4, 'strawberry', 4, true);
      plant(5, 'pumpkin', 2, false); plant(6, 'carrot', 1, true); plant(7, 'sunflower', 3, true);
      plant(8, 'tomato', 1, false); plant(9, 'lettuce', 3, true);
      plant(10, 'strawberry', 2, true); plant(11, 'pumpkin', 5, true); plant(12, 'carrot', 0, false);
      plant(13, 'sunflower', 1, true); plant(14, 'tomato', 4, true);
      state.beds[15].weed = true; state.beds[6].bug = true; state.beds[17].weed = true;
      log('Planted 🌻 Sunflower (−12 🪙).'); log('Planted 🍓 Strawberry (−20 🪙).');
      log('Watered 6 beds. 💧'); log('Pulled a weed. 🌱'); log('Harvested 🥕 Carrot (+12 🪙).');
      say('Day 5 — the garden is buzzing! Water the dry beds, then harvest the ripe ones.');
    } else if (kind === 'harvest') {
      state.day = 7; state.coins = 264; state.earned = 342; state.harvested = 17; state.planted = 31;
      state.weather = 'sunny';
      plant(0, 'carrot', 2, true); plant(1, 'carrot', 2, true); plant(2, 'sunflower', 3, true);
      plant(3, 'tomato', 4, true); plant(4, 'strawberry', 5, true); plant(5, 'pumpkin', 6, true);
      plant(6, 'lettuce', 3, true); plant(7, 'sunflower', 3, false); plant(8, 'tomato', 4, true);
      plant(9, 'strawberry', 5, true); plant(10, 'carrot', 2, true); plant(11, 'pumpkin', 6, true);
      plant(12, 'lettuce', 3, true); plant(13, 'tomato', 4, false); plant(14, 'sunflower', 3, true);
      state.beds[16].weed = true;
      log('Harvested 🍓 Strawberry (+55 🪙).'); log('Harvested 🎃 Pumpkin (+80 🪙).');
      log('Harvested 🌻 Sunflower (+30 🪙).'); log('Harvested 🍅 Tomato (+38 🪙).');
      say('Day 7 — harvest day! Ripe crops sparkle — click them to collect the coins. 🎉');
    } else if (kind === 'goal') {
      state.day = 14; state.coins = 512; state.earned = 587; state.harvested = 26; state.planted = 42;
      state.weather = 'sunny'; state.over = true;
      plant(0, 'sunflower', 3, true); plant(1, 'strawberry', 5, true); plant(2, 'pumpkin', 6, true);
      plant(3, 'tomato', 4, true); plant(4, 'carrot', 2, true);
      $('endEmoji').textContent = '🏆';
      $('endTitle').textContent = 'Harvest champion!';
      $('endBody').innerHTML = 'You earned <b>587 coins</b> in 14 days — goal smashed! 26 crops harvested, 42 planted, 31 weeds pulled, 12 bugs sprayed. The garden loves you. 🌻';
      $('endCard').classList.remove('hidden');
      log('<b>Goal reached — 500 coins earned!</b> Keep going, champion. 🏆');
      say('Goal smashed — 587 coins earned! 🏆');
    }
    render();
  }

  buildSeeds();
  render();
  // Canvas is a bitmap: if the colour-emoji font is not loaded yet when we
  // first draw, the crop emoji fall back to flat monochrome glyphs and stay
  // that way. Redraw once the font is ready so crops render in full colour.
  if (document.fonts && document.fonts.load) {
    document.fonts.load('36px "Noto Color Emoji"').then(function () { render(); }).catch(function () {});
    document.fonts.ready.then(function () { render(); });
  }
  var demo = new URLSearchParams(location.search).get('demo');
  if (demo === 'garden' || demo === 'harvest' || demo === 'goal') preset(demo);
})();
