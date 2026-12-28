/* Pure sums for the host tools. Runs in the browser and in node (tests). */
(function (g) {
  const DAYS = 365 / 12;
  /* Price that keeps the same payout when the host fee changes. Fees are fractions (0.155). */
  function reprice(price, oldFee, newFee) {
    const kept = price * (1 - oldFee), next = kept / (1 - newFee);
    return { kept, same: price * (1 - newFee), next, change: price ? next / price - 1 : (1 - oldFee) / (1 - newFee) - 1 };
  }
  /* One month of a rental. occ and fee are fractions; stay is the average number of nights. */
  function month(v) {
    const nights = DAYS * v.occ, stays = v.stay > 0 ? nights / v.stay : 0;
    const gross = nights * v.rate + stays * v.cleanFee, fees = gross * v.fee, turn = stays * (v.cleanCost + v.supplies);
    const perStay = v.cleanFee * (1 - v.fee) - v.cleanCost - v.supplies;
    const perNight = v.rate * (1 - v.fee) + (v.stay > 0 ? perStay / v.stay : 0);
    const needNights = perNight > 0 ? v.fixed / perNight : Infinity;
    return { nights, stays, gross, fees, turn, fixed: v.fixed, profit: gross - fees - turn - v.fixed, perNight,
      breakOcc: needNights / DAYS, breakNights: needNights,
      breakRate: nights > 0 && v.fee < 1 ? Math.max(0, (v.fixed / nights - perStay / v.stay) / (1 - v.fee)) : Infinity };
  }
  /* Every payday of a year for weekly or two-weekly pay. any = [y, m, d] of one payday; returns 12 lists of days. */
  function paydays(any, step, year) {
    const D = 864e5, t0 = Date.UTC(any[0], any[1] - 1, any[2]) / D, out = Array.from({ length: 12 }, () => []);
    for (let t = Date.UTC(year, 0, 1) / D; t < Date.UTC(year + 1, 0, 1) / D; t++) if ((((t - t0) % step) + step) % step === 0) { const d = new Date(t * D); out[d.getUTCMonth()].push(d.getUTCDate()); }
    return out;
  }
  /* From the gross amount on a 1099-K down to the money that should have reached the bank. */
  function bridge(v) {
    const expected = v.gross - v.fees - v.refunds - v.cohost - v.other;
    return { expected, gap: v.bank - expected };
  }
  /* CSV text to rows of cells. Handles quotes, commas inside quotes, line breaks inside quotes and a byte order mark. */
  function csv(text) {
    const rows = [[""]]; let q = false, s = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < s.length; i++) {
      const c = s[i], r = rows[rows.length - 1];
      if (q) { if (c !== '"') r[r.length - 1] += c; else if (s[i + 1] === '"') { r[r.length - 1] += c; i++; } else q = false; }
      else if (c === '"') q = true;
      else if (c === ",") r.push("");
      else if (c === "\n") rows.push([""]);
      else if (c !== "\r") r[r.length - 1] += c;
    }
    return rows.filter(r => r.some(x => x.trim()));
  }
  /* "1,234.50", "-$50.00", "($50.00)" to whole cents. Empty is 0, anything else unreadable is NaN. */
  function cents(x) {
    const t = String(x || "").trim().replace(/\u2212/g, "-"); if (!t) return 0;
    const m = /^(\()?(-)?\$?(-)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(\))?$/.exec(t); if (!m || !m[1] !== !m[5]) return NaN;
    return Math.round(parseFloat(m[4].replace(/,/g, "")) * 100) * (m[1] || m[2] || m[3] ? -1 : 1);
  }
  /* The earnings CSV a host downloads from Airbnb, added up the way help article 414 describes. Money in, money out in dollars.
     Payout rows are bank transfers. Every other row is an earning: Amount is after the host fee, and the fee is its own column. */
  function airbnbFile(text, wantYear) {
    const rows = csv(text), head = (rows.shift() || []).map(x => x.trim().toLowerCase()), at = (...n) => n.map(x => head.indexOf(x)).find(i => i >= 0) ?? -1;
    const C = { type: at("type"), amount: at("amount"), fee: at("host fee", "service fee", "host service fee"), paid: at("paid out"), fast: at("fast pay fee"), cur: at("currency"), year: at("earnings year"), date: at("date") };
    if (C.type < 0 || C.amount < 0 || C.fee < 0 || (C.year < 0 && C.date < 0)) return { error: "columns", found: head.filter(Boolean) };
    const get = (r, i) => i < 0 ? "" : (r[i] || "").trim(), own = r => +(/^(20\d\d)$/.exec(get(r, C.year)) || /^\d{1,2}\/\d{1,2}\/(20\d\d)$/.exec(get(r, C.date)) || /^(20\d\d)-\d\d-\d\d$/.exec(get(r, C.date)) || [])[1] || 0;
    const isPay = r => get(r, C.type).toLowerCase() === "payout", ys = rows.map(own);
    /* A payout row has no earnings year of its own: use the one of the stay listed under it on the same date. */
    rows.forEach((r, i) => { if (isPay(r) && !/^20\d\d$/.test(get(r, C.year)) && i + 1 < rows.length && !isPay(rows[i + 1]) && get(r, C.date) === get(rows[i + 1], C.date) && ys[i + 1]) ys[i] = ys[i + 1]; });
    const count = f => rows.reduce((m, r) => { const k = f(r); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
    const years = Object.keys(count(own)).map(Number).sort((a, b) => b - a), money = count(r => get(r, C.cur).toUpperCase());
    /* Files show the host fee as plus or as minus. Read the sign from ordinary stays, so that a fee given back is not counted as a fee. */
    const fs = rows.filter((r, i) => ys[i] && cents(get(r, C.amount)) > 0 && /^reserv/i.test(get(r, C.type))).map(r => Math.sign(cents(get(r, C.fee)) || 0)), sign = fs.filter(x => x < 0).length > fs.filter(x => x > 0).length ? -1 : 1;
    if (!years.length) return { error: "rows", found: head.filter(Boolean) };
    const currencies = Object.keys(money).sort((a, b) => (b === "USD") - (a === "USD") || money[b] - money[a]), currency = currencies[0] || "USD";
    const year = years.includes(+wantYear) ? +wantYear : years[0], kinds = {}, o = { gross: 0, fees: 0, adjust: 0, cohost: 0, fast: 0, paid: 0, unread: 0, rows: 0 };
    for (const [i, r] of rows.entries()) {
      const y = ys[i]; if (!y) { o.unread++; continue; }
      if (y !== year || (get(r, C.cur) && get(r, C.cur).toUpperCase() !== currency)) continue;
      const type = get(r, C.type), low = type.toLowerCase(), payout = isPay(r), a = cents(get(r, C.amount)), f = sign * cents(get(r, C.fee)), p = cents(get(r, C.paid)) || (payout ? Math.abs(a) : 0), q = Math.abs(cents(get(r, C.fast)));
      if (!type || [a, f, p, q].some(Number.isNaN)) { o.unread++; continue; }
      o.rows++; o.fast += q;
      const inForm = !payout && low !== "resolution adjustment" && a >= 0, k = type + "|" + inForm, t = kinds[k] = kinds[k] || { type, inForm, payout, n: 0, amount: 0, fee: 0 };
      t.n++; t.amount += payout ? p : a; t.fee += payout ? 0 : f;
      if (payout) o.paid += p; else if (inForm) { o.gross += a + f; o.fees += f; } else if (a < 0 && /co-?host/.test(low)) o.cohost -= a; else o.adjust += a;
    }
    const d = x => x / 100;
    return { year, years, currency, currencies, rows: o.rows, unread: o.unread, gross: d(o.gross), fees: d(o.fees), adjust: d(o.adjust), cohost: d(o.cohost), fast: d(o.fast), paid: d(o.paid), hasPaid: o.paid > 0,
      kinds: Object.values(kinds).map(t => ({ ...t, amount: d(t.amount), fee: d(t.fee) })) };
  }
  g.HostCalc = { reprice, month, paydays, bridge, csv, cents, airbnbFile, DAYS };
  if (typeof module !== "undefined") module.exports = g.HostCalc;
})(typeof window !== "undefined" ? window : globalThis);
