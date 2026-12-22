/* Small QR code maker: byte mode, error correction M, versions 1-10. Written for Calm Studio; nothing leaves the page. */
(function (g) {
  const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346], EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
    BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
    ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  function divisor(n) {
    const r = Array(n).fill(0); r[n - 1] = 1; let root = 1;
    for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { r[j] = mul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; } root = mul(root, 2); }
    return r;
  }
  function remainder(data, div) {
    const r = div.map(() => 0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
    return r;
  }
  function codewords(bytes) {
    let v = 1;
    for (; v <= 10; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= (TOTAL[v] - EC[v] * BLOCKS[v]) * 8) break;
    if (v > 10) return null;
    const cap = TOTAL[v] - EC[v] * BLOCKS[v], bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    for (let p = 0xec; data.length < cap; p ^= 0xec ^ 0x11) data.push(p);
    const nb = BLOCKS[v], short = Math.floor(cap / nb), long = cap % nb, div = divisor(EC[v]), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k += short + (i >= nb - long ? 1 : 0)); blocks.push([d, remainder(d, div)]); }
    const out = [];
    for (let i = 0; i <= short; i++) for (const [d] of blocks) if (i < d.length) out.push(d[i]);
    for (let i = 0; i < EC[v]; i++) for (const [, e] of blocks) out.push(e[i]);
    return { v, out };
  }
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  function draw({ v, out }, mask) {
    const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(false)), fn = m.map(r => r.slice());
    const set = (x, y, b) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = !!b; fn[y][x] = true; } };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }
    const a = ALIGN[v], z = a.length - 1;
    a.forEach((cx, i) => a.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === z) || (i === z && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    let rem = mask; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((mask << 10) | rem) ^ 0x5412, bit = i => (f >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const w = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const b = (w >>> i) & 1, p = n - 11 + i % 3, q = Math.floor(i / 3); set(p, q, b); set(q, p, b); }
    }
    let k = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - i : i;
        if (fn[y][x]) continue;
        let b = k < out.length * 8 ? (out[k >>> 3] >>> (7 - (k & 7))) & 1 : 0; k++;
        if (MASKS[mask](x, y) === 0) b ^= 1;
        m[y][x] = !!b;
      }
    }
    return m;
  }
  function penalty(m) {
    const n = m.length; let p = 0, dark = 0;
    for (const at of [(i, j) => m[i][j], (i, j) => m[j][i]]) for (let i = 0; i < n; i++) {
      let run = 0, s = "";
      for (let j = 0; j < n; j++) { const c = at(i, j); s += c ? 1 : 0; run = j && c === at(i, j - 1) ? run + 1 : 1; if (run === 5) p += 3; else if (run > 5) p++; }
      for (let j = 0; j + 11 <= n; j++) { const w = s.substr(j, 11); if (w === "10111010000" || w === "00001011101") p += 40; }
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (m[y][x]) dark++; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3; }
    return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }
  /* text -> rows of true/false, or null when the text is too long */
  function make(text) {
    const cw = codewords([...new TextEncoder().encode(text)]); if (!cw) return null;
    let best = null, low = Infinity;
    for (let k = 0; k < 8; k++) { const m = draw(cw, k), p = penalty(m); if (p < low) { low = p; best = m; } }
    return best;
  }
  function svg(text, title) {
    const m = make(text); if (!m) return null;
    let d = ""; m.forEach((r, y) => r.forEach((b, x) => { if (b) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
    const s = m.length + 8;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" role="img" aria-label="${title}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${s}v${s}H0z"/><path fill="#000" d="${d}"/></svg>`;
  }
  const esc = s => s.replace(/([\\;,:"])/g, "\\$1");
  const wifi = (ssid, pass) => pass ? `WIFI:T:WPA;S:${esc(ssid)};P:${esc(pass)};;` : `WIFI:T:nopass;S:${esc(ssid)};;`;
  g.HostQR = { make, svg, wifi };
  if (typeof module !== "undefined") module.exports = g.HostQR;
})(typeof window !== "undefined" ? window : globalThis);
