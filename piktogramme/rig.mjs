// Piktogramm-Rig, Stil B. Koordinaten: x rechts, y oben, Boden y=0, ViewBox 200x190.
const Y = y => +(180 - y).toFixed(1), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const dd = a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
const av = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k], f1 = n => +n.toFixed(1);
const ci = (p, r, f, x = "") => `<circle cx="${f1(p[0])}" cy="${Y(p[1])}" r="${r}" fill="${f}" ${x}/>`;
const el = (p, rx, ry, f) => `<ellipse cx="${f1(p[0])}" cy="${Y(p[1])}" rx="${rx}" ry="${ry}" fill="${f}"/>`;
const rc = (x0, y0, x1, y1, f, rx = 4) => `<rect x="${x0}" y="${Y(y1)}" width="${x1 - x0}" height="${y1 - y0}" rx="${rx}" fill="${f}"/>`;
const ln = (a, b, c, w) => `<line x1="${f1(a[0])}" y1="${Y(a[1])}" x2="${f1(b[0])}" y2="${Y(b[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
function cap(p0, r0, p1, r1, f) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1e-6, nx = -dy / L, ny = dx / L;
  const q = [[p0[0] + nx * r0, p0[1] + ny * r0], [p1[0] + nx * r1, p1[1] + ny * r1], [p1[0] - nx * r1, p1[1] - ny * r1], [p0[0] - nx * r0, p0[1] - ny * r0]];
  return `<polygon points="${q.map(p => f1(p[0]) + "," + Y(p[1])).join(" ")}" fill="${f}"/>` + ci(p0, r0, f) + ci(p1, r1, f);
}
const COL = { mov: "#FFD60A", fix: "#8E8E93", dark: "#48484A", mid: "#636366", stk: "#3A3A3C", cab: "#AEAEB2" };
const WHITE = "url(#gB)", YEL = "url(#gY)", ARM = "#B8B8C0", FAR = "#7C7C84";
const DEFS = `<defs><linearGradient id="gB" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="150"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C9C9CF"/></linearGradient><linearGradient id="gY" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="150"><stop offset="0" stop-color="#FFE45C"/><stop offset="1" stop-color="#FFC800"/></linearGradient></defs>`;
const wrap = (s, l) => `<svg viewBox="0 0 200 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${l}">${DEFS}${s}</svg>`;
const SHADOW = `<ellipse cx="100" cy="${Y(-1)}" rx="90" ry="5" fill="#232325"/>`;

function mix(a, b, t) {
  if (typeof a === "number") return lerp(a, typeof b === "number" ? b : a, t);
  if (Array.isArray(a)) return a.map((v, i) => mix(v, b && b[i] !== undefined ? b[i] : v, t));
  return a;
}
const pt = (s, J) => typeof s === "string" ? J[s] : typeof s[0] === "string" ? av(J[s[0]], [s[1] || 0, s[2] || 0]) : s;
function ik(sh, tg, sign, UA = 30, FA = 28) {
  const dx = tg[0] - sh[0], dy = tg[1] - sh[1], L = Math.hypot(dx, dy) || 1e-6, d = Math.min(L, UA + FA - .01);
  const a = (d * d + UA * UA - FA * FA) / (2 * d), h = Math.sqrt(Math.max(0, UA * UA - a * a)), ux = dx / L, uy = dy / L;
  return { e: [sh[0] + ux * a - uy * sign * h, sh[1] + uy * a + ux * sign * h], h: [sh[0] + ux * d, sh[1] + uy * d] };
}
function tok(k, J, P) {
  const c = x => COL[x] || x;
  switch (k[0]) {
    case "seat": { const m = (k[1] + k[2]) / 2, y = k[3]; return rc(k[1], y - 8, k[2], y, COL.mid, 5) + ln([m, y - 8], [m, 3], COL.dark, 6) + ln([m - 18, 2], [m + 18, 2], COL.dark, 6); }
    case "back": { const b = k[1], e = av(b, dd(k[2]), k[3]); return ln(b, e, COL.dark, 14) + ln(b, e, COL.mid, 9); }
    case "stack": { let s = rc(k[1], 0, k[2], k[3], COL.stk, 5) + rc(k[1] + 4, 8, k[2] - 4, k[3] * .5, COL.dark, 3);
      if (P.ws !== undefined) { const py = 8 + (k[3] - 34) * P.ws; s += rc(k[1] + 1, py, k[2] - 1, py + 9, COL.mov, 2); } return s; }
    case "ring": return ci(pt(k[1], J), k[2], "none", 'stroke="#fff" stroke-width="3"');
    case "bench": return rc(k[1], k[3] - 8, k[2], k[3], COL.mid, 4) + ln([k[1] + 10, k[3] - 8], [k[1] + 10, 0], COL.dark, 5) + ln([k[2] - 10, k[3] - 8], [k[2] - 10, 0], COL.dark, 5);
    case "rect": return rc(k[1], k[2], k[3], k[4], c(k[5]), k[6] ?? 4);
    case "ln": return ln(pt(k[1], J), pt(k[2], J), c(k[3]), k[4]);
    case "circ": return ci(pt(k[1], J), k[2], c(k[3]));
    case "plate": { const a = dd(P[k[2]] + 90), p = J[k[1]]; return ln(av(p, a, -k[3]), av(p, a, k[3]), COL.mov, 11); }
  }
  return "";
}
const layer = (arr, J, P) => (arr || []).map(k => tok(k, J, P)).join("");
const DB = p => ci(p, 8, "#2C2C2E", 'stroke="#FFD60A" stroke-width="3"');

// ---------------- Seitenansicht ----------------
function side(E, t) {
  const A = E.p[0], B = Object.assign({}, A, E.p[1]), P = {};
  for (const k in A) P[k] = mix(A[k], B[k], t);
  const hl = E.hl || "arms", legC = hl === "legs" ? YEL : WHITE, armC = hl === "arms" ? YEL : ARM, torC = hl === "trunk" ? YEL : WHITE;
  let hip, kn, an;
  if (P.ankle) { an = P.ankle; kn = av(an, dd(P.sh), -40); hip = av(kn, dd(P.th), -40); } else { hip = P.hip; kn = av(hip, dd(P.th), 40); an = av(kn, dd(P.sh), 40); }
  const toe = av(an, dd(P.foot || 0), 11), sho = av(hip, dd(P.torso), 58), nk = P.neck ?? P.torso, fw = dd(P.torso - 90);
  const waist = av(av(hip, dd(P.torso), 22), fw, .4), ribs = av(av(hip, dd(P.torso), 34), fw, 1.4), chest = av(av(hip, dd(P.torso), 45), fw, 1.8);
  let elb, hnd;
  if (P.hand) { const r = ik(sho, P.hand, P.hand[2]); elb = r.e; hnd = r.h; } else { elb = av(sho, dd(P.arm[0]), 30); hnd = av(elb, dd(P.arm[1]), 28); }
  const J = { hip, knee: kn, ankle: an, toe, sho, elbow: elb, hand: hnd, head: av(sho, dd(nk), 21) };
  let s = SHADOW + layer(E.props, J, P);
  if (P.leg2) { const k2 = av(hip, dd(P.leg2[0]), 40), a2 = av(k2, dd(P.leg2[1]), 40); s += cap(hip, 8, k2, 6, FAR) + cap(k2, 6, a2, 4, FAR) + cap(a2, 4, av(a2, dd(P.foot2 || 0), 11), 3.2, FAR); }
  if (P.hand2) { const r = ik(sho, P.hand2, P.hand2[2]); s += cap(sho, 5, r.e, 4.2, FAR) + cap(r.e, 4.2, r.h, 3.4, FAR); }
  s += cap(hip, 9.2, kn, 6.2, legC) + cap(kn, 6, an, 4.2, legC) + cap(an, 4.2, toe, 3.4, legC);
  s += ci(av(hip, dd(P.torso + 180), 1.5), 10.4, torC) + cap(hip, 10, waist, 8.2, torC) + cap(waist, 8.2, ribs, 9.8, torC) + cap(ribs, 9.8, chest, 10.4, torC) + cap(chest, 10.4, sho, 8, torC);
  s += cap(av(sho, dd(P.torso), 3), 4.6, av(sho, dd(nk), 11), 4.2, WHITE) + el(J.head, 9.6, 10.8, WHITE);
  s += layer(E.mid, J, P);
  s += cap(sho, 5.6, elb, 4.5, armC) + cap(elb, 4.5, hnd, 3.6, armC) + ci(hnd, 5, armC);
  if (E.db) s += DB(hnd);
  s += layer(E.over, J, P);
  return wrap(s, E.nm);
}

// ---------------- Frontansicht ----------------
function front(E, t) {
  const A = E.p[0], B = Object.assign({}, A, E.p[1]), P = {};
  for (const k in A) P[k] = mix(A[k], B[k], t);
  const st = P.base === "stand", dy = st ? 34 : 0, hl = E.hl || "arms", legC = hl === "legs" ? YEL : WHITE, armC = hl === "arms" ? YEL : ARM;
  const kn = P.kn || (st ? [111, 47] : [115, 41]), an = P.an || (st ? [111, 9] : [115, 9]), m = p => [200 - p[0], p[1]];
  const J = { handR: P.h, handL: m(P.h), elbowR: P.e, elbowL: m(P.e), kneeR: kn, kneeL: m(kn), ankleR: an, ankleL: m(an) };
  let s = SHADOW;
  if (!st && !E.noseat) s += rc(91, 0, 109, 38, COL.dark, 4) + rc(62, 36, 138, 46, COL.mid, 5);
  s += layer(E.props, J, P);
  const prof = [[100, 100, 15.5], [100, 89, 14], [100, 77, 11.8], [100, 67, 13.5], [100, 60, 16]];
  for (let i = 0; i < 4; i++) s += cap([prof[i][0], prof[i][1] + dy], prof[i][2], [prof[i + 1][0], prof[i + 1][1] + dy], prof[i + 1][2], WHITE);
  s += rc(83, 47 + dy, 117, 62 + dy, WHITE, 8);
  for (const sx of [-1, 1]) {
    const hp = [100 + 9.5 * sx, 51 + dy], k = sx > 0 ? kn : m(kn), a = sx > 0 ? an : m(an);
    s += cap(hp, 9.6, k, 7.2, legC) + cap(k, 7, a, 4.8, legC) + cap([a[0], 8], 4.6, [a[0] + 11 * sx, 7], 3.6, legC);
  }
  s += layer(E.mid, J, P);
  for (const sx of [-1, 1]) s += cap([100, 111 + dy], 4.6, [100 + 15 * sx, 104 + dy], 6.4, WHITE) + ci([100 + 15 * sx, 103 + dy], 7, WHITE);
  s += cap([100, 112 + dy], 4.8, [100, 119 + dy], 4.6, WHITE) + el([100, 128.5 + dy], 9.4, 11.4, WHITE);
  for (const sx of [-1, 1]) {
    const e = sx > 0 ? P.e : m(P.e), h = sx > 0 ? P.h : m(P.h);
    s += cap([100 + 15 * sx, 103 + dy], 6.2, e, 4.9, armC) + cap(e, 4.9, h, 3.9, armC) + ci(h, 5.4, armC);
    if (E.db) s += DB(h);
  }
  s += layer(E.over, J, P);
  return wrap(s, E.nm);
}

// ---------------- Draufsicht ----------------
function topView(E, t) {
  const A = E.p[0], B = Object.assign({}, A, E.p[1]), P = {};
  for (const k in A) P[k] = mix(A[k], B[k], t);
  const hl = E.hl || "arms", armC = hl === "arms" ? YEL : ARM, torC = hl === "trunk" ? YEL : WHITE, m = p => [200 - p[0], p[1]];
  const J = { handR: P.h, handL: m(P.h), elbowR: P.e, elbowL: m(P.e) };
  let s = SHADOW.replace(/cy="[^"]*"/, 'cy="' + Y(2) + '"') + layer(E.props, J, P);
  let g = cap([100, 62], 11, [100, 40], 9.5, torC) + cap([78, 64], 7, [122, 64], 7, torC) + el([100, 80], 10, 11, WHITE);
  for (const sx of [-1, 1]) {
    const e = sx > 0 ? P.e : m(P.e), h = sx > 0 ? P.h : m(P.h), sh = [100 + 22 * sx, 64];
    g += cap(sh, 5.8, e, 4.6, armC) + cap(e, 4.6, h, 3.8, armC) + ci(h, 5.6, armC);
  }
  s += `<g transform="rotate(${f1(P.rot || 0)} 100 ${Y(55)})">${g}</g>` + layer(E.over, J, P);
  return wrap(s, E.nm);
}
const RENDER = { side, front, top: topView };
const draw = (E, t) => RENDER[E.v](E, t);
export { draw, ease };
