(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const LOCALE = (navigator.languages && navigator.languages[0]) || navigator.language || 'en-US';
  const STORE_KEY = 'tipsplit.prefs.v1';
  const TIP_PRESETS = [0, 10, 12.5, 15, 18, 20, 25];
  const MAX_PEOPLE = 50;

  const CURRENCIES = [
    'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'CAD', 'AUD', 'NZD', 'CHF',
    'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'TRY', 'BRL', 'MXN', 'ARS',
    'CLP', 'COP', 'ZAR', 'KRW', 'SGD', 'HKD', 'TWD', 'THB', 'IDR', 'MYR',
    'PHP', 'VND', 'AED', 'SAR', 'ILS', 'EGP', 'NGN', 'KES'
  ];

  const REGION_CURRENCY = {
    US: 'USD', PR: 'USD', EC: 'USD', SV: 'USD', PA: 'USD',
    GB: 'GBP', IM: 'GBP', JE: 'GBP', GG: 'GBP',
    JP: 'JPY', CN: 'CNY', IN: 'INR', CA: 'CAD', AU: 'AUD', NZ: 'NZD',
    CH: 'CHF', LI: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN',
    CZ: 'CZK', HU: 'HUF', TR: 'TRY', CY: 'EUR', BR: 'BRL', MX: 'MXN',
    AR: 'ARS', CL: 'CLP', CO: 'COP', ZA: 'ZAR', KR: 'KRW', SG: 'SGD',
    HK: 'HKD', TW: 'TWD', TH: 'THB', ID: 'IDR', MY: 'MYR', PH: 'PHP',
    VN: 'VND', AE: 'AED', SA: 'SAR', IL: 'ILS', EG: 'EGP', NG: 'NGN', KE: 'KES'
  };
  ['AT', 'BE', 'HR', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU',
   'MT', 'NL', 'PT', 'SK', 'SI', 'ES', 'MC', 'SM', 'VA', 'AD', 'ME', 'XK']
    .forEach((r) => { REGION_CURRENCY[r] = 'EUR'; });

  // ---------- storage (never trusted to work) ----------

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) || {} : {};
    } catch (e) { return {}; }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        tip: state.tip, custom: state.custom, currency: state.currency, rounding: state.rounding
      }));
    } catch (e) { /* storage unavailable: fine */ }
  }

  // ---------- number helpers ----------

  const decimalSep = (() => {
    try {
      const p = new Intl.NumberFormat(LOCALE).formatToParts(1.5).find((x) => x.type === 'decimal');
      return p ? p.value : '.';
    } catch (e) { return '.'; }
  })();

  function parseNum(str) {
    if (str == null) return NaN;
    let s = String(str).replace(/[\s  ']/g, '').replace(/[^\d.,-]/g, '');
    if (!s) return NaN;
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastDot > -1 && lastComma > -1) {
      const dec = lastDot > lastComma ? '.' : ',';
      const thou = dec === '.' ? ',' : '.';
      s = s.split(thou).join('').replace(dec, '.');
    } else if (lastComma > -1) {
      const after = s.length - lastComma - 1;
      const multiple = s.indexOf(',') !== lastComma;
      if (multiple || (after === 3 && decimalSep !== ',')) s = s.split(',').join('');
      else s = s.replace(',', '.');
    } else if (lastDot > -1 && s.indexOf('.') !== lastDot) {
      s = s.split('.').join('');
    }
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : NaN;
  }

  const pos = (v) => { const n = parseNum(v); return Number.isFinite(n) && n > 0 ? n : 0; };

  let moneyFmt;
  let fractionDigits = 2;
  function setFormatter() {
    try {
      moneyFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: state.currency });
      fractionDigits = moneyFmt.resolvedOptions().maximumFractionDigits;
    } catch (e) {
      moneyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
      fractionDigits = 2;
    }
  }
  const money = (v) => moneyFmt.format(Math.abs(v) < 1e-9 ? 0 : v);

  const pctFmt = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 });
  const pct = (v) => pctFmt.format((v || 0) / 100);

  function currencySymbol() {
    try {
      const parts = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: state.currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0);
      const c = parts.find((p) => p.type === 'currency');
      return c ? c.value : state.currency;
    } catch (e) { return state.currency; }
  }

  // Rounding steps scale with the currency's minor unit: 1 / 0.50 / 0.10, or 100 / 10 / 1 for whole-unit currencies.
  function roundingSteps() {
    return fractionDigits === 0 ? [100, 10, 1] : [1, 0.5, 0.1];
  }

  function roundUp(v, step) {
    if (!step) return v;
    return Math.ceil(v / step - 1e-9) * step;
  }

  // Exact (unrounded) money: settle to the currency's minor unit for display stability.
  const toMinor = (v) => Math.round(v * Math.pow(10, fractionDigits)) / Math.pow(10, fractionDigits);

  // ---------- currency detection ----------

  function detectCurrency() {
    let region = '';
    try {
      if (Intl.Locale) {
        const loc = new Intl.Locale(LOCALE);
        region = loc.region || (loc.maximize ? loc.maximize().region : '') || '';
      }
    } catch (e) { /* ignore */ }
    if (!region) {
      const m = /[-_]([A-Za-z]{2})\b/.exec(LOCALE);
      region = m ? m[1].toUpperCase() : '';
    }
    const cur = REGION_CURRENCY[region];
    return cur && CURRENCIES.includes(cur) ? cur : 'USD';
  }

  // ---------- state ----------

  const prefs = loadPrefs();
  const state = {
    bill: '',
    tip: Number.isFinite(prefs.tip) ? prefs.tip : 15,
    custom: !!prefs.custom,
    people: 2,
    tax: '',
    taxMode: 'pre',
    rounding: ['none', 0, 1, 2].includes(prefs.rounding) ? prefs.rounding : 'none',
    currency: CURRENCIES.includes(prefs.currency) ? prefs.currency : detectCurrency(),
    uneven: false,
    persons: []
  };

  // Optional prefill via URL, e.g. ?bill=84&tip=18&people=4&tax=8&cur=EUR
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('bill')) state.bill = q.get('bill');
    if (q.has('tip')) {
      const t = parseNum(q.get('tip'));
      if (Number.isFinite(t) && t >= 0) { state.tip = t; state.custom = !TIP_PRESETS.includes(t); }
    }
    if (q.has('people')) {
      const n = Math.round(parseNum(q.get('people')));
      if (n >= 1) state.people = Math.min(MAX_PEOPLE, n);
    }
    if (q.has('tax')) state.tax = q.get('tax');
    const c = (q.get('cur') || '').toUpperCase();
    if (CURRENCIES.includes(c)) state.currency = c;
  } catch (e) { /* ignore */ }

  setFormatter();

  // ---------- DOM refs ----------

  const el = {
    date: $('date'), time: $('time'),
    currency: $('currency'), bill: $('bill'), billSym: $('billSym'),
    chips: $('chips'), customWrap: $('customWrap'), customTip: $('customTip'), tipHint: $('tipHint'),
    minus: $('minus'), plus: $('plus'), people: $('people'),
    evenBox: $('evenBox'), each: $('each'), eachNote: $('eachNote'),
    unevenBox: $('unevenBox'), shares: $('shares'), unevenWarn: $('unevenWarn'),
    lBill: $('lBill'), lTaxRow: $('lTaxRow'), lTaxLabel: $('lTaxLabel'), lTax: $('lTax'),
    lTipLabel: $('lTipLabel'), lTip: $('lTip'), lTotal: $('lTotal'),
    lTipEachRow: $('lTipEachRow'), lTipEach: $('lTipEach'),
    roundBox: $('roundBox'), rLabel: $('rLabel'), rEach: $('rEach'), rTotal: $('rTotal'), rTip: $('rTip'),
    shareBtn: $('shareBtn'), copyBtn: $('copyBtn'), resetBtn: $('resetBtn'),
    tax: $('tax'), taxMode: $('taxMode'), rounding: $('rounding'),
    unevenSwitch: $('unevenSwitch'), persons: $('persons'), addPerson: $('addPerson'),
    toast: $('toast')
  };

  // ---------- build static controls ----------

  function buildCurrencySelect() {
    let names = null;
    try { names = new Intl.DisplayNames([LOCALE, 'en'], { type: 'currency' }); } catch (e) { /* old browser */ }
    const opts = CURRENCIES.map((code) => {
      let name = code;
      try { name = names ? names.of(code) : code; } catch (e) { /* ignore */ }
      return { code, name };
    }).sort((a, b) => a.code.localeCompare(b.code));
    el.currency.innerHTML = '';
    opts.forEach(({ code, name }) => {
      const o = document.createElement('option');
      o.value = code;
      o.textContent = code + ' ' + name;
      el.currency.appendChild(o);
    });
    el.currency.value = state.currency;
  }

  function buildChips() {
    el.chips.innerHTML = '';
    const nf = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
    TIP_PRESETS.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.tip = String(p);
      b.textContent = nf.format(p) + '%';
      b.setAttribute('aria-label', 'Tip ' + nf.format(p) + ' percent');
      el.chips.appendChild(b);
    });
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'chip custom-chip';
    c.dataset.tip = 'custom';
    c.textContent = 'Custom';
    el.chips.appendChild(c);
  }

  function buildRounding() {
    const steps = roundingSteps();
    el.rounding.innerHTML = '';
    const mk = (val, text, aria) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.v = String(val);
      b.textContent = text;
      if (aria) b.setAttribute('aria-label', aria);
      el.rounding.appendChild(b);
    };
    mk('none', 'Exact', 'No rounding');
    steps.forEach((s, i) => mk(i, money(s), 'Round up to the nearest ' + money(s)));
  }

  // ---------- uneven persons ----------

  function newPerson() { return { name: '', mode: 'share', value: '1' }; }

  function syncPersons() {
    while (state.persons.length < state.people) state.persons.push(newPerson());
    if (state.persons.length > state.people) state.persons.length = state.people;
  }

  function personLabel(p, i) { return (p.name || '').trim() || 'Person ' + (i + 1); }

  function renderPersons() {
    el.persons.innerHTML = '';
    state.persons.forEach((p, i) => {
      const li = document.createElement('li');
      li.className = 'person';
      li.dataset.i = String(i);
      li.innerHTML =
        '<input class="p-name" type="text" autocomplete="off" maxlength="40" enterkeyhint="next">' +
        '<output class="p-pay mono"></output>' +
        '<div class="p-ctrl">' +
          '<div class="seg" role="group">' +
            '<button type="button" data-mode="share">Shares</button>' +
            '<button type="button" data-mode="fixed">Fixed</button>' +
          '</div>' +
          '<input class="p-val small-input mono" type="text" inputmode="decimal" autocomplete="off">' +
          '<button type="button" class="p-del">&times;</button>' +
        '</div>';
      const name = li.querySelector('.p-name');
      name.value = p.name;
      name.placeholder = 'Person ' + (i + 1);
      name.setAttribute('aria-label', 'Name of person ' + (i + 1));
      const seg = li.querySelector('.seg');
      seg.setAttribute('aria-label', 'How person ' + (i + 1) + ' pays');
      seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === p.mode)));
      const val = li.querySelector('.p-val');
      val.value = p.value;
      val.placeholder = p.mode === 'share' ? '1' : '0';
      val.setAttribute('aria-label', p.mode === 'share' ? 'Shares for person ' + (i + 1) : 'Fixed amount for person ' + (i + 1));
      const del = li.querySelector('.p-del');
      del.setAttribute('aria-label', 'Remove person ' + (i + 1));
      del.disabled = state.persons.length <= 1;
      el.persons.appendChild(li);
    });
  }

  // ---------- core calculation ----------

  function compute() {
    const bill = pos(state.bill);
    const taxRate = pos(state.tax);
    const tax = bill * taxRate / 100;
    const base = state.taxMode === 'post' ? bill + tax : bill;
    const tip = base * state.tip / 100;
    const total = bill + tax + tip;
    const n = Math.max(1, state.people);
    const step = state.rounding === 'none' ? 0 : roundingSteps()[state.rounding];

    const r = { bill, taxRate, tax, base, tip, total, n, step, uneven: state.uneven };

    if (!state.uneven) {
      r.exactEach = total / n;
      r.payEach = step ? roundUp(r.exactEach, step) : r.exactEach;
      r.collected = step ? r.payEach * n : total;
      r.tipEach = tip / n;
    } else {
      let fixedSum = 0;
      let weightSum = 0;
      state.persons.forEach((p) => {
        if (p.mode === 'fixed') fixedSum += pos(p.value);
        else { const w = parseNum(p.value); weightSum += Number.isFinite(w) && w > 0 ? w : (p.value.trim() === '' ? 1 : 0); }
      });
      const remainder = total - fixedSum;
      r.fixedSum = fixedSum;
      r.remainder = remainder;
      r.weightSum = weightSum;
      r.pays = state.persons.map((p) => {
        if (p.mode === 'fixed') return { fixed: true, exact: pos(p.value), pay: pos(p.value) };
        const raw = parseNum(p.value);
        const w = Number.isFinite(raw) && raw > 0 ? raw : (p.value.trim() === '' ? 1 : 0);
        const exact = remainder > 0 && weightSum > 0 ? remainder * w / weightSum : 0;
        return { fixed: false, weight: w, exact, pay: step ? roundUp(exact, step) : exact };
      });
      r.collected = r.pays.reduce((a, b) => a + b.pay, 0);
    }
    r.effTip = base > 0 ? (r.collected - bill - tax) / base * 100 : 0;
    return r;
  }

  // ---------- render ----------

  let last = null;

  function render() {
    const r = compute();
    last = r;
    const tipLabel = 'Tip ' + pct(state.tip) + (r.taxRate > 0 ? (state.taxMode === 'post' ? ' after tax' : ' before tax') : '');

    el.lBill.textContent = money(r.bill);
    el.lTaxRow.hidden = r.taxRate <= 0;
    el.lTaxLabel.textContent = 'Tax/service ' + pct(r.taxRate);
    el.lTax.textContent = money(r.tax);
    el.lTipLabel.textContent = tipLabel;
    el.lTip.textContent = money(r.tip);
    el.lTotal.textContent = money(r.total);
    el.tipHint.textContent = r.bill > 0 ? '+' + money(r.tip) : '';

    el.evenBox.hidden = r.uneven;
    el.unevenBox.hidden = !r.uneven;
    el.lTipEachRow.hidden = r.uneven;

    if (!r.uneven) {
      const shown = money(r.payEach);
      el.each.textContent = shown;
      fitEach(shown);
      el.lTipEach.textContent = money(r.tipEach);
      if (r.bill <= 0) {
        el.eachNote.textContent = 'Enter the bill to start';
      } else if (r.step && toMinor(r.payEach) !== toMinor(r.exactEach)) {
        el.eachNote.textContent = 'Exact share ' + money(r.exactEach);
      } else {
        el.eachNote.textContent = r.n === 1 ? 'Just you, tip included' : 'Split ' + r.n + ' ways, tip included';
      }
    } else {
      renderShares(r);
    }

    const showRound = !!r.step && r.bill > 0;
    el.roundBox.hidden = !showRound;
    if (showRound) {
      el.rLabel.textContent = 'Rounded up to ' + money(r.step);
      el.rEach.textContent = r.uneven ? 'each share' : money(r.payEach) + ' each';
      el.rTotal.textContent = money(r.collected);
      el.rTip.textContent = pct(r.effTip);
    }
  }

  function fitEach(text) {
    const len = text.length;
    const size = len <= 8 ? 64 : len <= 10 ? 54 : len <= 12 ? 46 : len <= 15 ? 38 : 30;
    el.each.style.setProperty('--each-size', size + 'px');
  }

  function renderShares(r) {
    el.shares.innerHTML = '';
    r.pays.forEach((p, i) => {
      const li = document.createElement('li');
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = personLabel(state.persons[i], i);
      const lead = document.createElement('span');
      lead.className = 'lead';
      const v = document.createElement('span');
      v.className = 'v';
      v.textContent = money(p.pay);
      li.append(n, lead, v);
      el.shares.appendChild(li);
    });
    // per-row amounts in the editor
    el.persons.querySelectorAll('.person').forEach((li, i) => {
      const out = li.querySelector('.p-pay');
      if (out && r.pays[i]) out.textContent = money(r.pays[i].pay);
    });

    let warn = '';
    const unassigned = r.total - r.collected;
    if (r.bill > 0 && r.fixedSum > r.total + 1e-9) {
      warn = 'Fixed amounts are ' + money(r.fixedSum - r.total) + ' more than the total. Lower one of them.';
    } else if (r.bill > 0 && r.weightSum <= 0 && toMinor(unassigned) > 0) {
      warn = money(unassigned) + ' is not assigned to anyone. Give someone shares.';
    }
    el.unevenWarn.textContent = warn;
    el.unevenWarn.hidden = !warn;
  }

  function renderTipControls() {
    el.chips.querySelectorAll('.chip').forEach((b) => {
      const isCustom = b.dataset.tip === 'custom';
      const on = isCustom ? state.custom : (!state.custom && Number(b.dataset.tip) === state.tip);
      b.setAttribute('aria-pressed', String(on));
    });
    el.customWrap.hidden = !state.custom;
    if (state.custom && document.activeElement !== el.customTip) {
      el.customTip.value = state.tip ? String(state.tip) : '';
    }
  }

  function renderSeg(container, value) {
    container.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.v === String(value)));
    });
  }

  function renderPeople() {
    el.people.textContent = String(state.people);
    el.minus.disabled = state.people <= 1;
    el.plus.disabled = state.people >= MAX_PEOPLE;
  }

  function renderUneven() {
    el.unevenSwitch.setAttribute('aria-checked', String(state.uneven));
    el.persons.hidden = !state.uneven;
    el.addPerson.hidden = !state.uneven;
    if (state.uneven) renderPersons();
  }

  function renderAll() {
    el.billSym.textContent = currencySymbol();
    el.bill.placeholder = (0).toFixed(fractionDigits).replace('.', decimalSep);
    renderTipControls();
    renderPeople();
    renderSeg(el.taxMode, state.taxMode);
    buildRounding();
    renderSeg(el.rounding, state.rounding);
    renderUneven();
    render();
  }

  // ---------- summary / share ----------

  function summaryText() {
    const r = last || compute();
    const W = 28;
    const line = (label, value) => {
      const gap = Math.max(1, W - label.length - value.length);
      return label + ' ' + '.'.repeat(gap) + ' ' + value;
    };
    const out = ['Tipsplit'];
    out.push(line('Bill', money(r.bill)));
    if (r.taxRate > 0) out.push(line('Tax/service ' + pct(r.taxRate), money(r.tax)));
    out.push(line('Tip ' + pct(state.tip), money(r.tip)));
    out.push(line('Total', money(r.total)));
    out.push('');
    if (!r.uneven) {
      if (r.n === 1) out.push('You pay ' + money(r.payEach));
      else out.push('Split ' + r.n + ' ways: ' + money(r.payEach) + ' each');
      if (r.n > 1) out.push('(includes ' + money(r.tipEach) + ' tip each)');
    } else {
      out.push('Who pays what:');
      r.pays.forEach((p, i) => {
        const label = personLabel(state.persons[i], i) + (p.fixed ? ' (fixed)' : '');
        out.push(line(label, money(p.pay)));
      });
    }
    if (r.step && r.bill > 0) {
      out.push('');
      out.push('Rounded up to ' + money(r.step) + ': ' + money(r.collected) + ' collected, effective tip ' + pct(r.effTip));
    }
    return out.join('\n');
  }

  let toastTimer;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  async function onCopy() {
    if (!(last && last.bill > 0)) { toast('Enter the bill amount first'); el.bill.focus(); return; }
    const ok = await copyText(summaryText());
    toast(ok ? 'Summary copied' : 'Copy is blocked in this browser');
  }

  async function onShare() {
    if (!(last && last.bill > 0)) { toast('Enter the bill amount first'); el.bill.focus(); return; }
    const text = summaryText();
    try {
      await navigator.share({ title: 'Tipsplit', text });
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      const ok = await copyText(text);
      toast(ok ? 'Sharing unavailable, summary copied' : 'Sharing is blocked in this browser');
    }
  }

  // ---------- events ----------

  function setPeople(n) {
    state.people = Math.max(1, Math.min(MAX_PEOPLE, n));
    syncPersons();
    renderPeople();
    if (state.uneven) renderPersons();
    render();
  }

  el.currency.addEventListener('change', () => {
    state.currency = el.currency.value;
    setFormatter();
    savePrefs();
    renderAll();
  });

  el.bill.addEventListener('input', () => { state.bill = el.bill.value; render(); });
  el.bill.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.bill.blur(); });

  el.chips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    if (b.dataset.tip === 'custom') {
      state.custom = true;
      renderTipControls();
      el.customTip.focus();
      el.customTip.select();
    } else {
      state.custom = false;
      state.tip = Number(b.dataset.tip);
      renderTipControls();
    }
    savePrefs();
    render();
  });

  el.customTip.addEventListener('input', () => {
    const v = parseNum(el.customTip.value);
    state.tip = Number.isFinite(v) && v >= 0 ? Math.min(v, 1000) : 0;
    savePrefs();
    render();
  });

  el.minus.addEventListener('click', () => setPeople(state.people - 1));
  el.plus.addEventListener('click', () => setPeople(state.people + 1));

  el.tax.addEventListener('input', () => { state.tax = el.tax.value; render(); });

  el.taxMode.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    state.taxMode = b.dataset.v;
    renderSeg(el.taxMode, state.taxMode);
    render();
  });

  el.rounding.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    state.rounding = b.dataset.v === 'none' ? 'none' : Number(b.dataset.v);
    renderSeg(el.rounding, state.rounding);
    savePrefs();
    render();
  });

  el.unevenSwitch.addEventListener('click', () => {
    state.uneven = !state.uneven;
    syncPersons();
    renderUneven();
    render();
  });

  el.addPerson.addEventListener('click', () => {
    if (state.people >= MAX_PEOPLE) return;
    setPeople(state.people + 1);
    const inputs = el.persons.querySelectorAll('.p-name');
    if (inputs.length) inputs[inputs.length - 1].focus();
  });

  el.persons.addEventListener('input', (e) => {
    const li = e.target.closest('.person');
    if (!li) return;
    const p = state.persons[Number(li.dataset.i)];
    if (!p) return;
    if (e.target.classList.contains('p-name')) p.name = e.target.value;
    else if (e.target.classList.contains('p-val')) p.value = e.target.value;
    render();
  });

  el.persons.addEventListener('click', (e) => {
    const li = e.target.closest('.person');
    if (!li) return;
    const i = Number(li.dataset.i);
    const p = state.persons[i];
    if (!p) return;
    const modeBtn = e.target.closest('[data-mode]');
    if (modeBtn && modeBtn.dataset.mode !== p.mode) {
      p.mode = modeBtn.dataset.mode;
      p.value = p.mode === 'share' ? '1' : '';
      renderPersons();
      render();
      const val = el.persons.querySelectorAll('.p-val')[i];
      if (val && p.mode === 'fixed') val.focus();
      return;
    }
    if (e.target.closest('.p-del') && state.persons.length > 1) {
      state.persons.splice(i, 1);
      state.people = state.persons.length;
      renderPeople();
      renderPersons();
      render();
    }
  });

  el.copyBtn.addEventListener('click', onCopy);
  el.shareBtn.addEventListener('click', onShare);

  el.resetBtn.addEventListener('click', () => {
    state.bill = '';
    state.tax = '';
    state.taxMode = 'pre';
    state.people = 2;
    state.uneven = false;
    state.persons = [];
    el.bill.value = '';
    el.tax.value = '';
    renderAll();
    toast('Cleared. Your tip, currency and rounding are kept.');
    el.bill.focus();
  });

  // ---------- init ----------

  function stampDate() {
    const now = new Date();
    try {
      el.date.textContent = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(now);
      el.time.textContent = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' }).format(now);
    } catch (e) {
      el.date.textContent = now.toLocaleDateString();
      el.time.textContent = now.toLocaleTimeString();
    }
  }

  if (typeof navigator.share === 'function') {
    el.shareBtn.hidden = false;
  } else {
    el.copyBtn.classList.add('primary');
    el.copyBtn.parentElement.classList.add('no-share');
  }

  buildCurrencySelect();
  buildChips();
  if (!state.custom && !TIP_PRESETS.includes(state.tip)) state.custom = true;
  el.bill.value = state.bill;
  el.tax.value = state.tax;
  syncPersons();
  stampDate();
  setInterval(stampDate, 30000);
  renderAll();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support unavailable */ });
    });
  }
})();
