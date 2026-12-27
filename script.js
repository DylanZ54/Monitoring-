/* Innora Rent Watch
   Tracks money in and money out per month, compares what's left with the
   office rent, and explains the result in plain language.
   Data is saved in this browser (localStorage). */

(() => {
  "use strict";

  // ---------- settings and labels ----------
  const STORAGE_KEY = "innora-rent-watch.v1";
  const DEFAULTS = { monthlyRent: 833333, comfort: 1.5, reserve: 0 }; // $10M a year
  const CATS = {
    revenue: ["Product sales", "Services", "Subscriptions", "Other income"],
    expense: ["Salaries", "Software & cloud", "Marketing", "Equipment", "Utilities", "Travel", "Other costs"]
  };
  const STATUS = {
    safe:   { pill: "Covered",          head: "Rent is covered" },
    tight:  { pill: "Covered, barely",  head: "Rent is covered, but only just" },
    danger: { pill: "Can't cover rent", head: "Warning: rent can't be covered" }
  };

  // Example months shown on first visit. Each row: month, [product, services], [salaries, software, marketing, other].
  const EXAMPLES = [
    ["2026-07", [62e6, 22e6],   [52e6, 11e6, 9e6, 5e6]],
    ["2026-08", [60.5e6, 22e6], [52e6, 11.5e6, 9.5e6, 5.5e6]],
    ["2026-09", [58e6, 22e6],   [53.5e6, 12e6, 10e6, 5.5e6]],
    ["2026-10", [59e6, 22e6],   [54e6, 12e6, 8.5e6, 5.6e6]],
    ["2026-11", [63e6, 23e6],   [54e6, 12e6, 8e6, 5.5e6]],
    ["2026-12", [61e6, 22e6],   [55e6, 12.5e6, 9e6, 5.9e6]]
  ];

  // ---------- state ----------
  let entries = [];
  let settings = { ...DEFAULTS };
  let kind = "revenue";
  let listMonth = null;
  let storageOk = true;

  // ---------- storage ----------
  function makeId() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function exampleEntries() {
    const out = [];
    for (const [month, ins, outs] of EXAMPLES) {
      ins.forEach((amount, i) => out.push({ id: `ex-${month}-in${i}`, month, kind: "revenue", category: ["Product sales", "Services"][i], amount, note: "", example: true }));
      outs.forEach((amount, i) => out.push({ id: `ex-${month}-out${i}`, month, kind: "expense", category: ["Salaries", "Software & cloud", "Marketing", "Other costs"][i], amount, note: "", example: true }));
    }
    return out;
  }
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { storageOk = false; }
    if (raw) {
      try {
        const data = JSON.parse(raw);
        entries = Array.isArray(data.entries) ? data.entries.filter(isValidEntry) : [];
        settings = { ...DEFAULTS, ...(data.settings || {}) };
        return;
      } catch (e) { /* fall through to examples */ }
    }
    entries = exampleEntries();
    settings = { ...DEFAULTS, reserve: 25e6 };
    save();
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ entries, settings }));
      return true;
    } catch (e) {
      storageOk = false;
      note("This browser isn't saving your numbers (a private window can block it). Changes will be lost when you close the page.");
      return false;
    }
  }
  function isValidEntry(e) {
    return e && /^\d{4}-\d{2}$/.test(e.month) && typeof e.amount === "number" && (e.kind === "revenue" || e.kind === "expense");
  }

  // ---------- helpers ----------
  const $ = id => document.getElementById(id);
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : String(c));
    return n;
  }
  const b = t => el("b", null, t);

  function parseAmount(s) {
    s = String(s || "").trim().toLowerCase().replace(/[$,\s]/g, "");
    const m = s.match(/^(\d*\.?\d+)([kmb])?$/);
    if (!m) return NaN;
    return Math.round(parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2]] || 1));
  }
  function money(n) {
    const a = Math.abs(n);
    let s;
    if (a >= 1e9) s = (a / 1e9).toFixed(2).replace(/\.?0+$/, "") + "B";
    else if (a >= 1e6) s = (a / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M";
    else if (a >= 1e3) s = Math.round(a / 1e3) + "K";
    else s = String(Math.round(a));
    return (n < 0 ? "−$" : "$") + s;
  }
  function monthLabel(ym, short) {
    const [y, m] = ym.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", {
      month: short ? "short" : "long", year: short ? undefined : "numeric", timeZone: "UTC"
    });
  }
  function nextMonth(ym) {
    let [y, m] = ym.split("-").map(Number);
    m++; if (m > 12) { m = 1; y++; }
    return y + "-" + String(m).padStart(2, "0");
  }
  function thisMonth() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }
  function note(text) { const n = $("status-note"); n.textContent = text; n.hidden = !text; }

  // ---------- the money logic ----------
  function computeMonths() {
    const by = {};
    for (const e of entries) {
      const m = by[e.month] || (by[e.month] = { month: e.month, inflow: 0, other: 0 });
      if (e.kind === "revenue") m.inflow += e.amount; else m.other += e.amount;
    }
    const rent = settings.monthlyRent, comfort = settings.comfort;
    return Object.values(by).sort((a, c) => (a.month < c.month ? -1 : 1)).map(m => {
      m.left = m.inflow - m.other;           // money left before rent
      m.rent = rent;
      m.cushion = m.left - rent;             // money left after rent
      m.cover = rent > 0 ? m.left / rent : Infinity;
      m.status = m.left < rent ? "danger" : m.left < rent * comfort ? "tight" : "safe";
      return m;
    });
  }

  // Returns a plain-language explanation as text and <b> parts.
  function explain(m) {
    const { left, rent, cushion } = m, reserve = settings.reserve;
    if (m.status === "danger") {
      const gap = rent - left;
      const parts = left < 0
        ? ["Innora spent ", b(money(-left)), " more than it earned, before rent. The full ", money(rent), " rent has to come from somewhere else."]
        : ["After paying all other bills, only ", b(money(left)), " is left. That's ", b(money(gap)), " short of the ", money(rent), " rent."];
      if (reserve > 0) {
        const n = Math.floor(reserve / gap);
        parts.push(n >= 1
          ? [" Savings of ", money(reserve), " could cover a gap this size for about ", b(n + (n === 1 ? " month" : " months")), "."]
          : [" Savings of ", money(reserve), " are not enough to cover this gap even once."]);
      } else {
        parts.push(" Cut costs, bring in more money, or plan to use savings.");
      }
      return parts;
    }
    if (m.status === "tight") {
      return ["Rent is paid, but after paying it Innora keeps only ", b(money(cushion)), ". A small drop in income or a surprise bill would mean rent can't be covered."];
    }
    return ["Rent is covered ", b(m.cover.toFixed(1) + " times over"), ". After paying it, Innora keeps ", b(money(cushion)), "."];
  }

  // ---------- rendering ----------
  function render() {
    $("chip-rent").textContent = money(settings.monthlyRent);
    const months = computeMonths();
    $("example-note").hidden = !entries.some(e => e.example);
    renderVerdict(months);
    renderChart(months.slice(-12));
    renderMonthList(months);
    renderEntryList(months);
  }

  function renderVerdict(months) {
    const v = $("verdict");
    if (!months.length) {
      v.dataset.status = "";
      $("v-eyebrow").textContent = "Nothing recorded yet";
      $("v-head").textContent = "Add this month's numbers to get started";
      $("v-say").textContent = "Enter money in (sales, services) and money out (salaries, software, marketing) for a month. Rent Watch subtracts the costs, compares what's left with the rent, and warns you if it falls short.";
      $("v-meter").hidden = $("v-figs").hidden = $("v-outlook").hidden = true;
      return;
    }
    const m = months[months.length - 1];
    v.dataset.status = m.status;
    $("v-eyebrow").textContent = "Latest month · " + monthLabel(m.month);
    $("v-head").textContent = STATUS[m.status].head;
    $("v-say").replaceChildren(...explain(m).flat());

    // Meter: how much is left, with marks at the rent and the comfort level
    const comfortAmt = m.rent * settings.comfort;
    const max = Math.max(m.left, comfortAmt) * 1.15 || 1;
    const pct = x => Math.max(0, Math.min(100, (x / max) * 100));
    $("v-fill").style.width = pct(m.left) + "%";
    $("v-mark-rent").style.left = pct(m.rent) + "%";
    $("v-mark-comfort").style.left = pct(comfortAmt) + "%";
    $("v-lab-rent").style.left = pct(m.rent) + "%";
    $("v-lab-rent").textContent = "Rent " + money(m.rent);
    $("v-lab-comfort").style.left = pct(comfortAmt) + "%";
    $("v-lab-comfort").textContent = pct(comfortAmt) - pct(m.rent) < 18 ? "" : "Comfort " + money(comfortAmt);
    $("v-meter").hidden = false;

    const fig = (label, val, noteText) => el("div", { class: "figure" },
      el("div", { class: "eyebrow", text: label }),
      el("div", { class: "v num", text: val }),
      noteText ? el("div", { class: "note", text: noteText }) : null);
    $("v-figs").replaceChildren(
      fig("Money in", money(m.inflow)),
      fig("Other costs", money(m.other), "everything except rent"),
      fig("Left before rent", money(m.left)),
      fig("Left after rent", money(m.cushion))
    );
    $("v-figs").hidden = false;

    // Looking ahead + earlier months that needed attention
    const out = [];
    const recent = months.slice(-3);
    if (recent.length >= 2) {
      const slope = (recent[recent.length - 1].left - recent[0].left) / (recent.length - 1);
      const proj = m.left + slope;
      const verdict = proj < m.rent
        ? ["That would ", b("not cover rent"), ", falling short by ", money(m.rent - proj), "."]
        : proj < m.rent * settings.comfort
          ? ["That would cover rent, ", b("but only just"), "."]
          : ["That would ", b("cover rent comfortably"), "."];
      out.push(el("div", { class: "eyebrow", text: "Looking ahead" }));
      out.push(el("p", null,
        `If the trend of the last ${recent.length} months continues, ${monthLabel(nextMonth(m.month))} would leave about `,
        b(money(proj)), " before rent. ", ...verdict.flat(),
        el("span", { class: "muted", text: " This is a rough estimate from recent months, not a forecast." })));
    }
    const earlier = months.slice(-12, -1).filter(x => x.status !== "safe");
    if (earlier.length) {
      const bad = earlier.filter(x => x.status === "danger").length;
      out.push(el("p", null, `In the past year, ${earlier.length} other ${earlier.length === 1 ? "month" : "months"} needed attention` + (bad ? ` (${bad} couldn't cover rent):` : ":")));
      out.push(el("ul", { class: "alerts" }, earlier.map(x => el("li", null,
        el("span", { class: "pill " + x.status, text: STATUS[x.status].pill }), " ", monthLabel(x.month), " · ",
        x.status === "danger" ? "short by " + money(x.rent - x.left) : "only " + money(x.cushion) + " left after rent"))));
    }
    $("v-outlook").replaceChildren(...out);
    $("v-outlook").hidden = !out.length;
  }

  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }

  function renderChart(months) {
    const box = $("chart");
    if (!months.length) {
      box.replaceChildren(el("p", { class: "empty", text: "The chart appears once you've added a month's numbers." }));
      return;
    }
    const W = 640, H = 230, L = 58, R = 14, T = 14, B = 30;
    const rent = settings.monthlyRent;
    let lo = Math.min(0, ...months.map(m => m.left));
    let hi = Math.max(rent * settings.comfort, ...months.map(m => m.left));
    const step = niceStep((hi - lo) / 4 || 1);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    if (hi === lo) hi = lo + step;
    const y = v => T + ((hi - v) / (hi - lo)) * (H - T - B);
    const band = (W - L - R) / months.length, bw = Math.min(42, band * 0.6);

    const NS = "http://www.w3.org/2000/svg";
    const s = (tag, a, text) => {
      const n = document.createElementNS(NS, tag);
      for (const k in a) n.setAttribute(k, a[k]);
      if (text != null) n.textContent = text;
      return n;
    };
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Money left before rent each month, compared with the monthly rent" });

    for (let v = lo; v <= hi + step / 2; v += step) {
      svg.append(s("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "var(--line)", "stroke-width": v === 0 ? 1.5 : 1 }));
      svg.append(s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end", fill: "var(--muted)", "font-size": 11, "font-family": "var(--font-num)" }, money(v)));
    }
    months.forEach((m, i) => {
      const cx = L + band * i + band / 2;
      const top = y(Math.max(m.left, 0)), bot = y(Math.min(m.left, 0));
      const r = s("rect", { x: cx - bw / 2, y: top, width: bw, height: Math.max(1, bot - top), rx: 3, fill: `var(--${m.status})` });
      r.append(s("title", {}, `${monthLabel(m.month)}: ${money(m.left)} left before rent (${STATUS[m.status].pill})`));
      svg.append(r);
      svg.append(s("text", { x: cx, y: H - 10, "text-anchor": "middle", fill: "var(--muted)", "font-size": 11 }, monthLabel(m.month, true)));
    });
    svg.append(s("line", { x1: L, x2: W - R, y1: y(rent), y2: y(rent), stroke: "var(--ink)", "stroke-width": 1.5, "stroke-dasharray": "5 4" }));
    svg.append(s("text", { x: W - R, y: y(rent) - 5, "text-anchor": "end", fill: "var(--ink)", "font-size": 11, "font-weight": 600 }, "Rent " + money(rent)));
    box.replaceChildren(svg);
  }

  function renderMonthList(months) {
    const list = $("months");
    if (!months.length) {
      list.replaceChildren(el("p", { class: "empty", text: "No months yet. Each month you add shows here with a one-line verdict." }));
      return;
    }
    list.replaceChildren(...months.slice().reverse().map(m => el("div", { class: "month" },
      el("div", { class: "month-head" },
        el("h4", { text: monthLabel(m.month) }),
        el("span", { class: "pill " + m.status, text: STATUS[m.status].pill })),
      el("p", { class: "sentence" }, ...explain(m).flat()),
      el("div", { class: "mini" },
        el("span", null, "In ", el("span", { class: "num", text: money(m.inflow) })),
        el("span", null, "Other costs ", el("span", { class: "num", text: money(m.other) })),
        el("span", null, "Left before rent ", el("span", { class: "num", text: money(m.left) })),
        el("span", null, "Rent ", el("span", { class: "num", text: money(m.rent) })))
    )));
  }

  function renderEntryList(months) {
    const sel = $("list-month");
    const all = [...new Set([...months.map(m => m.month), $("f-month").value].filter(Boolean))].sort().reverse();
    if (!listMonth || !all.includes(listMonth)) listMonth = all[0] || thisMonth();
    sel.replaceChildren(...all.map(mm => {
      const o = el("option", { value: mm, text: monthLabel(mm) });
      if (mm === listMonth) o.selected = true;
      return o;
    }));

    const ul = $("entries");
    const rows = entries.filter(e => e.month === listMonth)
      .sort((a, c) => (a.kind === c.kind ? c.amount - a.amount : a.kind === "revenue" ? -1 : 1));
    if (!rows.length) {
      ul.replaceChildren(el("li", { class: "empty-row" }, el("span", { class: "empty", text: "No entries for " + monthLabel(listMonth) + " yet." })));
      return;
    }
    ul.replaceChildren(...rows.map(e => {
      const del = el("button", { type: "button", class: "link", "aria-label": "Remove " + e.category + " " + money(e.amount) }, "Remove");
      del.addEventListener("click", () => removeEntry(e));
      return el("li", null,
        el("span", { class: "cat" }, e.category,
          e.example ? el("span", { class: "tag", text: "example" }) : null,
          e.note ? el("small", { text: e.note }) : null),
        el("span", { class: "num " + (e.kind === "revenue" ? "amt-in" : ""), text: (e.kind === "revenue" ? "+" : "−") + money(e.amount) }),
        del);
    }));
  }

  // ---------- actions ----------
  function setKind(k) {
    kind = k;
    $("k-in").setAttribute("aria-pressed", String(k === "revenue"));
    $("k-out").setAttribute("aria-pressed", String(k === "expense"));
    $("f-cat").replaceChildren(...CATS[k].map(c => el("option", { value: c, text: c })));
  }

  function addEntry(ev) {
    ev.preventDefault();
    const err = $("add-err");
    err.textContent = "";
    const month = $("f-month").value;
    const amount = parseAmount($("f-amount").value);
    if (!/^\d{4}-\d{2}$/.test(month)) { err.textContent = "Pick a month."; return; }
    if (!(amount > 0)) {
      err.textContent = "Enter an amount above zero, like 62M, 850K or 1200000.";
      $("f-amount").focus();
      return;
    }
    entries.push({
      id: makeId(), month, kind, category: $("f-cat").value, amount,
      note: $("f-note").value.trim().slice(0, 120), example: false, createdAt: Date.now()
    });
    save();
    toast(`Added ${kind === "revenue" ? "money in" : "money out"} of ${money(amount)} to ${monthLabel(month)}`);
    $("f-amount").value = "";
    $("f-note").value = "";
    listMonth = month;
    render();
  }

  function removeEntry(e) {
    entries = entries.filter(x => x.id !== e.id);
    save();
    toast(`Removed ${e.category} (${money(e.amount)})`);
    render();
  }

  const exBtn = $("ex-remove");
  function askRemoveExamples() {
    const n = entries.filter(e => e.example).length;
    const acts = $("example-actions");
    const yes = el("button", { type: "button", class: "danger" }, `Yes, remove ${n} example entries`);
    const no = el("button", { type: "button" }, "Cancel");
    no.addEventListener("click", () => acts.replaceChildren(exBtn));
    yes.addEventListener("click", () => {
      entries = entries.filter(e => !e.example);
      save();
      acts.replaceChildren(exBtn);
      toast("Example data removed. Add your first real month on the right.");
      render();
    });
    acts.replaceChildren(yes, no);
  }

  function saveSettings(ev) {
    ev.preventDefault();
    const err = $("set-err");
    err.textContent = "";
    const rent = parseAmount($("s-rent").value);
    const reserveRaw = $("s-reserve").value.trim();
    const reserve = reserveRaw ? parseAmount(reserveRaw) : 0;
    if (!(rent > 0)) { err.textContent = "Enter the monthly rent, like 833K."; return; }
    if (!(reserve >= 0)) { err.textContent = "Enter savings as an amount, like 25M, or leave it empty."; return; }
    settings = { monthlyRent: rent, comfort: Number($("s-comfort").value), reserve };
    save();
    toast("Settings saved");
    fillSettingsForm();
    render();
  }

  function fillSettingsForm() {
    $("s-rent").value = money(settings.monthlyRent).replace("$", "");
    $("s-rent-year").textContent = money(settings.monthlyRent * 12) + " a year";
    $("s-comfort").value = String(settings.comfort);
    $("s-reserve").value = settings.reserve ? money(settings.reserve).replace("$", "") : "";
  }

  // ---------- start ----------
  $("k-in").addEventListener("click", () => setKind("revenue"));
  $("k-out").addEventListener("click", () => setKind("expense"));
  $("list-month").addEventListener("change", e => { listMonth = e.target.value; render(); });
  $("f-month").addEventListener("change", e => { if (e.target.value) { listMonth = e.target.value; render(); } });
  $("add-form").addEventListener("submit", addEntry);
  $("set-form").addEventListener("submit", saveSettings);
  exBtn.addEventListener("click", askRemoveExamples);
  $("s-rent").addEventListener("input", () => {
    const v = parseAmount($("s-rent").value);
    $("s-rent-year").textContent = v > 0 ? money(v * 12) + " a year" : "";
  });

  load();
  if (!storageOk) note("This browser isn't saving your numbers (a private window can block it). Changes will be lost when you close the page.");
  $("f-month").value = thisMonth();
  setKind("revenue");
  fillSettingsForm();
  render();
})();
