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
  g.HostCalc = { reprice, month, paydays, bridge, DAYS };
  if (typeof module !== "undefined") module.exports = g.HostCalc;
})(typeof window !== "undefined" ? window : globalThis);
