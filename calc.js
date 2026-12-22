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
  g.HostCalc = { reprice, month, DAYS };
  if (typeof module !== "undefined") module.exports = g.HostCalc;
})(typeof window !== "undefined" ? window : globalThis);
