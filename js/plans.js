// Onglet 📐 Plans : plans cotés au millimètre pour l'éclairage et les prises
// (à remettre à Van Life School). Indépendant de l'onglet Électricité.
//
// Repère (mm) : X depuis la paroi gauche (conducteur), Y hauteur depuis le
// plancher, Z depuis la cloison cabine. Chaque objet a une position 3D et une
// surface de rattachement (sol, plafond, paroi gauche/droite, fond, cloison).
// Chaque vue le dessine en plein (de face), en repère sur la paroi (de profil)
// ou pas du tout (surface opposée, dans le dos de celui qui regarde).
import { state, save, uid, toast, fmt } from "./store.js";
import { esc } from "./planning.js";
import { makeResizable } from "./ui.js";
import { zoomStep } from "./diagram.js";
import { itemAABB } from "./van3d.js";
import { resolveMes, mesDefaults, MES_SRC, WIN_W, WIN_H } from "./plansdata.js";

// ------------------------------------------------------------------ catalogue
const INK = "#2b2620";
const SYM = {
  light: { name: "Lumière", w: 100 },
  hold: { name: "Lumière de soute", w: 100 },
  p230: { name: "Prise 230 V", w: 80 },
  p12: { name: "Prise 12 V allume-cigare", w: 80 },
  usb: { name: "USB A/C", w: 80 },
  sw: { name: "Interrupteur", w: 70 },
};
const SHAPE = {
  circle: { name: "Cercle", w: 300, h: 300 },
  rect: { name: "Rectangle", w: 400, h: 250 },
  line: { name: "Trait" },
  arrow: { name: "Flèche" },
  text: { name: "Texte", w: 0, h: 0 },
  zone: { name: "Zone", w: 600, h: 400 },
  dim: { name: "Cote" },
};
const TNAME = t => (SYM[t] || SHAPE[t] || { name: t }).name;
const TWO_PT = new Set(["line", "arrow", "dim"]);
const LIGHTS = new Set(["light", "hold"]);
const DEF_Y = { hold: 400, p230: 300, p12: 300, usb: 300, sw: 1100 };
const CMD_COLORS = ["#c0392b", "#2e7d32", "#8e44ad", "#2456a6", "#d35400", "#00897b", "#6d4c41", "#c2185b"];

const SURF = {
  floor: "Sol", ceiling: "Plafond",
  left: "Paroi gauche (conducteur)", right: "Paroi droite (passager)",
  back: "Fond (portes arrière)", front: "Cloison cabine",
};
const SURF_SHORT = { floor: "sol", ceiling: "plafond", left: "paroi G", right: "paroi D", back: "fond", front: "cloison" };
const NORMAL = { floor: { y: 1 }, ceiling: { y: -1 }, left: { x: 1 }, right: { x: -1 }, back: { z: -1 }, front: { z: 1 } };

const VIEWS = {
  top: { label: "Dessus", face: ["floor", "ceiling"], hide: [], home: "floor",
    desc: "Vue de dessus · avant (cabine) en bas, comme le croquis" },
  left: { label: "Côté gauche", face: ["left"], hide: ["right"], home: "left",
    desc: "Paroi gauche (côté conducteur) vue de l'intérieur · cabine à droite" },
  right: { label: "Côté droit", face: ["right"], hide: ["left"], home: "right",
    desc: "Paroi droite (côté passager, porte coulissante) vue de l'intérieur · cabine à gauche" },
  back: { label: "Arrière", face: ["back"], hide: ["front"], home: "back",
    desc: "Paroi du fond (portes arrière) vue de l'intérieur" },
  front: { label: "Avant", face: ["front"], hide: ["back"], home: "front",
    desc: "Cloison cabine vue de l'intérieur" },
  ceiling: { label: "Plafond", face: ["ceiling"], hide: ["floor"], home: "ceiling",
    desc: "Plafond, dessiné dans le même sens que la vue de dessus (avant en bas)" },
};
const VIEW_ORDER = ["top", "left", "right", "back", "front", "ceiling"];

const FONT = "Helvetica, Arial, sans-serif";
const SW = 6;   // épaisseur de trait des objets, en mm réels (0,3 mm imprimé au 1:20)
const PAD = [900, 450]; // marge autour du caisson à l'écran, [côtés, haut/bas], mm réels :
                        // large sur les côtés pour y écrire des notes
const PAD_PRINT = 380; // la même, resserrée pour l'impression

// ------------------------------------------------------------------ état local
let rootEl = null, sideEl = null, canvasEl = null, svgEl = null, ro = null;
let view = VIEWS[localStorage.getItem("ac-plans-view")] ? localStorage.getItem("ac-plans-view") : "top";
let tool = "select", selId = null, linkFor = null;
let drag = null, guides = [], preview = null;
const zooms = {};
const prefs = Object.assign({ furn: true, snap: true, dims: true, grid: true, legend: false, hts: false },
  JSON.parse(localStorage.getItem("ac-plans-prefs") || "{}"));
const savePrefs = () => localStorage.setItem("ac-plans-prefs", JSON.stringify(prefs));
const expo = Object.assign({ fmt: "A4", ori: "auto", scale: "20", pages: "view" },
  JSON.parse(localStorage.getItem("ac-plans-export") || "{}"));
const saveExpo = () => localStorage.setItem("ac-plans-export", JSON.stringify(expo));

const P = () => state.plans;
const objs = () => P().objects;
const byId = id => objs().find(o => o.id === id);
const van = () => state.van;
const mes = () => resolveMes(van(), P().mesures, layoutAuto());

// Indices tirés de l'aménagement du Van 3D choisi pour ce plan (P().layout, ou
// l'aménagement actif du Van 3D si aucun choix ou s'il a été supprimé) : meubles
// en grisé, fenêtres (position le long de la paroi et hauteur) et lanterneau(x).
const isWin = it => /fen[eê]tre/i.test(it.name || "") && it.place !== "roof";
function activeLayout() {
  const Ls = state.layouts || [], id = P().layout;
  return (id && Ls.find(l => l.id === id)) || Ls[state.activeLayout] || Ls[0];
}
const layoutName = l => (l && (l.label || l.name)) || "sans nom";
function layoutAuto() {
  const lay = activeLayout(), out = { win: [], lant: [] };
  if (!lay || !Array.isArray(lay.items)) return out;
  const { L, W } = van();
  const lat = [], back = [];
  lay.items.forEach(it => {
    const n = it.name || "";
    let bb;
    try { bb = itemAABB(it); } catch (e) { return; }
    const X = W / 2 - (bb.minX + bb.maxX) / 2, Z = L / 2 - (bb.minZ + bb.maxZ) / 2, Y = (bb.minY + bb.maxY) / 2;
    if (it.place === "roof" && /lanterneau|maxx/i.test(n)) {
      out.lant.push({ x: Math.round(X / 10) * 10, z: Math.round(Z / 10) * 10, w: rnd(bb.maxX - bb.minX), l: rnd(bb.maxZ - bb.minZ), name: n });
    } else if (isWin(it)) {
      if (L - Z < Math.min(X, W - X)) back.push({ c: X, y: Y }); else lat.push({ c: Z, y: Y });
    }
  });
  const r10 = v => Math.round(v / 10) * 10, src = "aménagement de base";
  // devis Van Life School : 1 fenêtre latérale, côté gauche ; 2 sur les portes arrière
  if (lat[0]) out.win[0] = { s: "left", c: r10(lat[0].c), y: r10(lat[0].y), src };
  back.sort((a, b) => a.c - b.c).slice(0, 2).forEach((w, i) => { out.win[i + 1] = { s: "back", c: r10(w.c), y: r10(w.y), src }; });
  return out;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = v => Math.round(v);
const num = v => (isFinite(+v) ? +v : 0);
const natural = (a, b) => String(a).localeCompare(String(b), "fr", { numeric: true });

// ------------------------------------------------------------------ géométrie
// Profil des parois : elles rentrent vers le haut. Largeur intérieure au sol,
// à 1 m et au plafond (relevées sur le modèle 3D, modifiables dans le panneau).
function widthAt(y, M = mes()) {
  const H = van().H, y1 = Math.min(1000, H - 1);
  if (y <= y1) return M.wSol + (M.w1m - M.wSol) * (y / y1);
  return M.w1m + (M.wPlaf - M.w1m) * ((y - y1) / Math.max(1, H - y1));
}
const xL = (y, M) => (van().W - widthAt(y, M)) / 2;
const xR = (y, M) => (van().W + widthAt(y, M)) / 2;

// Passage vue ↔ 3D. u vers la droite de l'écran, v vers le bas, en mm.
// Chaque axe : [coordonnée 3D, signe, origine] → u = origine + signe × P[coord].
function vm(v = view) {
  const { L, W, H } = van();
  switch (v) {
    case "left": return { u: ["z", -1, L], v: ["y", -1, H], eu: L, ev: H };
    case "right": return { u: ["z", 1, 0], v: ["y", -1, H], eu: L, ev: H };
    case "back": return { u: ["x", -1, W], v: ["y", -1, H], eu: W, ev: H };
    case "front": return { u: ["x", 1, 0], v: ["y", -1, H], eu: W, ev: H };
    default: return { u: ["x", -1, W], v: ["z", -1, L], eu: W, ev: L }; // top, ceiling
  }
}
const toV = (m, p) => ({ u: m.u[2] + m.u[1] * p[m.u[0]], v: m.v[2] + m.v[1] * p[m.v[0]] });
function fromV(m, u, v, p0) {
  const p = { ...p0 };
  p[m.u[0]] = (u - m.u[2]) / m.u[1];
  p[m.v[0]] = (v - m.v[2]) / m.v[1];
  return p;
}
const dirV = (m, d) => ({ u: m.u[1] * (d[m.u[0]] || 0), v: m.v[1] * (d[m.v[0]] || 0) });

// ramène un point sur sa surface. Les symboles (prises, lumières…) restent dans
// le caisson ; les annotations (texte, formes, flèches, cotes, zones) peuvent
// sortir du dessin, dans les marges, jusqu'à FREE mm autour.
const FREE = 4000;
function normP(s, p, M, t) {
  const { L, W, H } = van();
  const f = t && !SYM[t] ? FREE : 0;
  const q = { x: clamp(num(p.x), -f, W + f), y: clamp(num(p.y), -f, H + f), z: clamp(num(p.z), -f, L + f) };
  if (s === "floor") q.y = 0;
  else if (s === "ceiling") q.y = H;
  else if (s === "back") q.z = L;
  else if (s === "front") q.z = 0;
  else if (s === "left") q.x = xL(clamp(q.y, 0, H), M);
  else if (s === "right") q.x = xR(clamp(q.y, 0, H), M);
  return q;
}
const pos = (o, M) => normP(o.s, o, M, o.t);
const pos2 = (o, M) => normP(o.s, { x: o.x2, y: o.y2, z: o.z2 }, M, o.t);

// cadre d'une vue : le caisson + pad, agrandi pour les annotations posées en marge
function contentBox(v, pad) {
  const m = vm(v), M = mes();
  const [pu, pv] = Array.isArray(pad) ? pad : [pad, pad];
  let u0 = -pu, v0 = -pv, u1 = m.eu + pu, v1 = m.ev + pv;
  const add = (a, b) => { u0 = Math.min(u0, a - 120); u1 = Math.max(u1, a + 120); v0 = Math.min(v0, b - 120); v1 = Math.max(v1, b + 120); };
  objs().forEach(o => {
    if (SYM[o.t] || !shown(o) || modeOf(v, o.s) !== "face") return;
    const c = toV(m, pos(o, M));
    if (TWO_PT.has(o.t)) { const b = toV(m, pos2(o, M)); add(c.u, c.v); add(b.u, b.v); return; }
    let w = o.w || 0, h = o.h || 0;
    if (o.t === "text") {
      const fs = o.fs || 80, lines = String(o.text || "Texte").split("\n");
      w = Math.max(...lines.map(l => l.length)) * fs * 0.55; h = lines.length * fs * 1.2;
    }
    add(c.u - w / 2, c.v - h / 2); add(c.u + w / 2, c.v + h / 2);
  });
  return { u0, v0, u1, v1, w: u1 - u0, h: v1 - v0 };
}
function setP(o, p) { o.x = rnd(p.x); o.y = rnd(p.y); o.z = rnd(p.z); }
function setP2(o, p) { o.x2 = rnd(p.x); o.y2 = rnd(p.y); o.z2 = rnd(p.z); }
const center = () => ({ x: van().W / 2, y: van().H / 2, z: van().L / 2 });

function modeOf(v, s) {
  const V = VIEWS[v];
  if (V.face.includes(s)) return "face";
  if (V.hide.includes(s)) return "hide";
  return "side";
}
const grpOf = o => P().groups.find(g => g.id === o.g);
const shown = o => { const g = grpOf(o); return !g || g.show !== false; };
const colOf = o => o.color || (grpOf(o) && grpOf(o).color) || (o.t === "zone" ? "#4d94cc" : INK);
const switches = () => objs().filter(o => o.t === "sw");
const lightsOf = sw => (sw.ctl || []).map(byId).filter(Boolean);
const ctlBy = light => switches().filter(s => (s.ctl || []).includes(light.id));
function swLabel(sw) {
  if (sw.label) return sw.label;
  return lightsOf(sw).map(l => l.label).filter(Boolean).sort(natural).join("+");
}
const dispLabel = o => (o.t === "sw" ? swLabel(o) : o.label || "");
const objName = o => {
  const l = dispLabel(o);
  if (o.t === "zone" || o.t === "text") return `${TNAME(o.t)} « ${(o.text || "").split("\n")[0]} »`;
  return TNAME(o.t) + (l ? " " + l : "");
};

// ------------------------------------------------------------------ dessin : primitives
const f1 = n => Math.round(n * 10) / 10;
function txt(u, v, s, fs, col, opt = {}) {
  const anchor = opt.anchor || "middle";
  const lines = String(s).split("\n");
  const rot = opt.rot ? ` transform="rotate(${opt.rot} ${f1(u)} ${f1(v)})"` : "";
  const halo = opt.halo === false ? "" : ` paint-order="stroke" stroke="#fff" stroke-width="${f1(fs * 0.28)}" stroke-linejoin="round"`;
  const w = opt.bold ? ` font-weight="700"` : "";
  const op = opt.op ? ` opacity="${opt.op}"` : "";
  const dy0 = -(lines.length - 1) * fs * 0.6;
  return `<text x="${f1(u)}" y="${f1(v)}" font-size="${f1(fs)}" font-family="${FONT}" fill="${col}" text-anchor="${anchor}"${w}${op}${halo}${rot}>` +
    lines.map((l, i) => `<tspan x="${f1(u)}" dy="${f1(i === 0 ? dy0 + fs * 0.35 : fs * 1.2)}">${esc(l)}</tspan>`).join("") + `</text>`;
}
const line = (a, b, c, d, col, w, extra = "") =>
  `<line x1="${f1(a)}" y1="${f1(b)}" x2="${f1(c)}" y2="${f1(d)}" stroke="${col}" stroke-width="${f1(w)}" ${extra}/>`;

// Symboles de la légende de Kélyan, centrés en (cx, cy), rayon r.
export function sym(t, cx, cy, r, col, sw = SW, fill = "#fff") {
  const c = (rr, f = "none", w = sw) => `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(rr)}" fill="${f}" stroke="${col}" stroke-width="${f1(w)}"/>`;
  const L = (x1, y1, x2, y2, w = sw) => line(cx + x1 * r, cy + y1 * r, cx + x2 * r, cy + y2 * r, col, w, `stroke-linecap="round"`);
  let s = c(r, fill);
  if (t === "light" || t === "hold") s += L(-0.7, -0.7, 0.7, 0.7) + L(-0.7, 0.7, 0.7, -0.7);
  if (t === "hold") s += `<text x="${f1(cx + r * 0.95)}" y="${f1(cy - r * 0.62)}" font-size="${f1(r * 0.95)}" font-family="${FONT}" font-weight="700" fill="${col}" paint-order="stroke" stroke="#fff" stroke-width="${f1(r * 0.22)}">S</text>`;
  if (t === "p230") s += `<circle cx="${f1(cx - r * 0.36)}" cy="${f1(cy)}" r="${f1(r * 0.15)}" fill="${col}"/><circle cx="${f1(cx + r * 0.36)}" cy="${f1(cy)}" r="${f1(r * 0.15)}" fill="${col}"/>`;
  if (t === "p12") s += c(r * 0.4);
  if (t === "usb") s += L(-0.5, -0.2, 0.5, -0.2) + L(-0.5, 0.2, 0.5, 0.2);
  if (t === "sw") s += `<circle cx="${f1(cx)}" cy="${f1(cy - r * 0.45)}" r="${f1(r * 0.12)}" fill="${col}"/>` + L(0, -0.15, 0, 0.55);
  return s;
}

// cote horizontale (h) ou verticale (v) entre a et b, ligne en `at`
function dimLine(axis, a, b, at, label, col, fs, ext = null) {
  const w = 3.5, t = fs * 0.45;
  let s = "";
  if (axis === "h") {
    if (ext) ext.forEach(([u, v]) => { s += line(u, v, u, at + Math.sign(at - v || 1) * t * 0.6, col, 2.5); });
    s += line(a, at, b, at, col, w);
    [a, b].forEach(u => { s += line(u - t * 0.5, at + t * 0.5, u + t * 0.5, at - t * 0.5, col, w + 1.5); });
    s += txt((a + b) / 2, at - fs * 0.55, label, fs, col);
  } else {
    if (ext) ext.forEach(([u, v]) => { s += line(u, v, at + Math.sign(at - u || 1) * t * 0.6, v, col, 2.5); });
    s += line(at, a, at, b, col, w);
    [a, b].forEach(v => { s += line(at - t * 0.5, v + t * 0.5, at + t * 0.5, v - t * 0.5, col, w + 1.5); });
    s += txt(at - fs * 0.55, (a + b) / 2, label, fs, col, { rot: -90 });
  }
  return s;
}

// ------------------------------------------------------------------ dessin : le caisson
function drawGrid(b, print) {
  if (!prefs.grid) return "";
  let s = `<g pointer-events="none">`;
  const c1 = print ? "#eeeae2" : "#ebe5d9", c2 = print ? "#ddd6c9" : "#d9d0bf";
  const fl = x => Math.floor(x / 100) * 100, ce = x => Math.ceil(x / 100) * 100;
  const u0 = fl(b.u0), u1 = ce(b.u1), v0 = fl(b.v0), v1 = ce(b.v1);
  for (let u = u0; u <= u1; u += 100) s += line(u, v0, u, v1, u % 500 === 0 ? c2 : c1, u % 500 === 0 ? 2.5 : 1.4);
  for (let v = v0; v <= v1; v += 100) s += line(u0, v, u1, v, v % 500 === 0 ? c2 : c1, v % 500 === 0 ? 2.5 : 1.4);
  return s + `</g>`;
}

function drawShell(v, m, M) {
  const { L, W, H, rearToArch, archL, archW, archH } = van();
  const wall = "#5d554a", fill = "#fffdf8", arch = "#d8d1c4";
  const green = "#2e7d32", blue = "#2f7fc1";
  let s = `<g pointer-events="none">`;
  const lab = (u, vv, t, rot) => txt(u, vv, t, 62, "#8a8175", { rot, bold: true });
  if (v === "top" || v === "ceiling") {
    s += `<rect x="0" y="0" width="${W}" height="${L}" fill="${fill}" stroke="${wall}" stroke-width="12"/>`;
    // largeur au plafond (parois inclinées)
    const uL = W - xL(H, M), uR = W - xR(H, M);
    if (Math.abs(uL - W) > 2) {
      s += line(uL, 0, uL, L, wall, 4, `stroke-dasharray="40 25"`) + line(uR, 0, uR, L, wall, 4, `stroke-dasharray="40 25"`);
    }
    // passages de roues (au sol)
    const a0 = rearToArch, a1 = rearToArch + archL;
    const op = v === "ceiling" ? ` opacity=".35" stroke-dasharray="30 20"` : "";
    s += `<rect x="${W - archW}" y="${a0}" width="${archW}" height="${archL}" fill="${arch}" stroke="${wall}" stroke-width="4"${op}/>`;
    s += `<rect x="0" y="${a0}" width="${archW}" height="${archL}" fill="${arch}" stroke="${wall}" stroke-width="4"${op}/>`;
    // porte coulissante : paroi droite = côté gauche de l'écran
    const d0 = L - M.doorZ - M.doorW, d1 = L - M.doorZ;
    s += line(0, d0, 0, d1, green, 22, `stroke-linecap="butt"`);
    s += txt(-60, (d0 + d1) / 2, "porte coulissante", 50, green, { rot: -90 });
    // portes arrière : en haut
    s += line(W / 2 - M.backW / 2, 0, W / 2 + M.backW / 2, 0, green, 22);
    s += txt(W / 2, -50, "portes arrière", 50, green);
    // fenêtres
    M.win.forEach((w, i) => {
      if (w.s === "back") s += line(W - w.c - w.w / 2, 0, W - w.c + w.w / 2, 0, blue, 34);
      else { const u = w.s === "left" ? W : 0; s += line(u, L - w.c - w.w / 2, u, L - w.c + w.w / 2, blue, 34); }
    });
    // lanterneau(x) : découpe dans le toit
    M.lant.forEach(t => {
      const amber = "#b07d12";
      s += `<rect x="${f1(W - t.x - t.w / 2)}" y="${f1(L - t.z - t.l / 2)}" width="${t.w}" height="${t.l}" fill="${amber}" fill-opacity=".07" stroke="${amber}" stroke-width="6" stroke-dasharray="26 16"/>`;
      s += txt(W - t.x, L - t.z + t.l / 2 + 60, `lanterneau ${t.w} × ${t.l}`, 40, amber);
    });
    s += lab(W / 2, L + 260, "AVANT · cloison cabine");
    s += lab(W / 2, -260, "ARRIÈRE · portes");
    s += lab(W + 300, L / 2, "GAUCHE · conducteur", 90);
    s += lab(-300, L / 2, "DROITE · passager", -90);
  } else if (v === "left" || v === "right") {
    s += `<rect x="0" y="0" width="${L}" height="${H}" fill="${fill}" stroke="${wall}" stroke-width="12"/>`;
    const za = L - rearToArch - archL, zb = L - rearToArch;
    const ua = toV(m, { x: 0, y: 0, z: za }).u, ub = toV(m, { x: 0, y: 0, z: zb }).u;
    s += `<rect x="${Math.min(ua, ub)}" y="${H - archH}" width="${archL}" height="${archH}" fill="${arch}" stroke="${wall}" stroke-width="4"/>`;
    if (v === "right") {
      const u0 = M.doorZ;
      s += `<rect x="${u0}" y="${H - M.doorH}" width="${M.doorW}" height="${M.doorH}" fill="${green}" fill-opacity=".06" stroke="${green}" stroke-width="6" stroke-dasharray="40 22"/>`;
      s += txt(u0 + M.doorW / 2, H - M.doorH + 90, `porte coulissante ${M.doorW} × ${M.doorH}`, 50, green);
    }
    M.win.filter(w => w.s === v).forEach(w => {
      const c = toV(m, { x: 0, y: w.y, z: w.c });
      s += `<rect x="${c.u - w.w / 2}" y="${c.v - w.h / 2}" width="${w.w}" height="${w.h}" fill="${blue}" fill-opacity=".10" stroke="${blue}" stroke-width="6"/>`;
      s += txt(c.u, c.v, `fenêtre ${WIN_W} × ${WIN_H}`, 40, blue);
    });
    const frontU = v === "left" ? L : 0, rearU = L - frontU;
    s += lab(frontU + (v === "left" ? 1 : -1) * 120, H / 2, "AVANT", v === "left" ? 90 : -90);
    s += lab(rearU + (v === "left" ? -1 : 1) * 120, H / 2, "ARRIÈRE", v === "left" ? -90 : 90);
    s += lab(L / 2, -260, v === "left" ? "PAROI GAUCHE · conducteur" : "PAROI DROITE · passager");
  } else {
    // arrière / avant : profil de la paroi, plus étroit en haut
    const ys = [0, Math.min(1000, H - 1), H];
    const pl = ys.map(y => toV(m, { x: xL(y, M), y, z: 0 })), pr = ys.map(y => toV(m, { x: xR(y, M), y, z: 0 }));
    const pts = [...pl, ...pr.reverse()].map(p => `${f1(p.u)},${f1(p.v)}`).join(" ");
    s += `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#cfc6b6" stroke-width="3" stroke-dasharray="30 20"/>`;
    s += `<polygon points="${pts}" fill="${fill}" stroke="${wall}" stroke-width="12"/>`;
    s += `<rect x="0" y="${H - archH}" width="${archW}" height="${archH}" fill="${arch}" stroke="${wall}" stroke-width="4"/>`;
    s += `<rect x="${W - archW}" y="${H - archH}" width="${archW}" height="${archH}" fill="${arch}" stroke="${wall}" stroke-width="4"/>`;
    if (v === "back") {
      s += `<rect x="${W / 2 - M.backW / 2}" y="${H - M.backH}" width="${M.backW}" height="${M.backH}" fill="none" stroke="${green}" stroke-width="6" stroke-dasharray="40 22"/>`;
      s += line(W / 2, H - M.backH, W / 2, H, green, 4, `stroke-dasharray="20 14"`);
      // libellé à mi-hauteur, sous les fenêtres : le haut de l'ouverture porte les lumières du plafond
      s += txt(W / 2, H - Math.min(M.backH - 150, 780), `ouverture portes arrière ${M.backW} × ${M.backH}`, 45, green);
      M.win.filter(w => w.s === "back").forEach(w => {
        const c = toV(m, { x: w.c, y: w.y, z: L });
        s += `<rect x="${c.u - w.w / 2}" y="${c.v - w.h / 2}" width="${w.w}" height="${w.h}" fill="${blue}" fill-opacity=".10" stroke="${blue}" stroke-width="6"/>`;
        s += txt(c.u, c.v, `fenêtre\n${WIN_W} × ${WIN_H}`, 38, blue);
      });
    }
    const gU = toV(m, { x: 0, y: 0, z: 0 }).u;
    s += lab(gU < W / 2 ? -150 : W + 150, H / 2, "GAUCHE", gU < W / 2 ? -90 : 90);
    s += lab(gU < W / 2 ? W + 150 : -150, H / 2, "DROITE", gU < W / 2 ? 90 : -90);
    s += lab(W / 2, -260, v === "back" ? "FOND · portes arrière" : "CLOISON CABINE");
  }
  return s + `</g>`;
}

function drawVanDims(v, m, M) {
  if (!prefs.dims) return "";
  const { L, W, H, rearToArch, archL } = van();
  const col = "#7a7064", fs = 55;
  let s = `<g pointer-events="none">`;
  if (v === "top" || v === "ceiling") {
    s += dimLine("h", 0, W, -150, `${fmt(W)}`, col, fs);
    s += dimLine("v", 0, L, W + 160, `${fmt(L)}`, col, fs);
    // passage de roue (côté conducteur, à droite de l'écran)
    s += dimLine("v", 0, rearToArch, W + 90, `${fmt(rearToArch)}`, "#4d94cc", 45);
    s += dimLine("v", rearToArch, rearToArch + archL, W + 90, `roue ${fmt(archL)}`, "#4d94cc", 45);
    // porte coulissante depuis la cloison (côté passager, à gauche)
    const d1 = L - M.doorZ, d0 = d1 - M.doorW;
    s += dimLine("v", d1, L, -160, `${fmt(M.doorZ)}`, "#2e7d32", 45);
    s += dimLine("v", d0, d1, -160, `${fmt(M.doorW)}`, "#2e7d32", 45);
  } else if (v === "left" || v === "right") {
    s += dimLine("h", 0, L, H + 330, `${fmt(L)}`, col, fs);
    const za = L - rearToArch - archL;
    const ua = toV(m, { x: 0, y: 0, z: L }).u, ub = toV(m, { x: 0, y: 0, z: L - rearToArch }).u, uc = toV(m, { x: 0, y: 0, z: za }).u;
    s += dimLine("h", ua, ub, H + 160, `${fmt(rearToArch)}`, "#4d94cc", 45);
    s += dimLine("h", ub, uc, H + 160, `roue ${fmt(archL)}`, "#4d94cc", 45);
    const hu = v === "left" ? -160 : L + 160;
    s += dimLine("v", 0, H, hu, `${fmt(H)}`, col, fs);
    if (v === "right") {
      s += dimLine("h", 0, M.doorZ, -150, `${fmt(M.doorZ)}`, "#2e7d32", 45);
      s += dimLine("h", M.doorZ, M.doorZ + M.doorW, -150, `${fmt(M.doorW)}`, "#2e7d32", 45);
    }
  } else {
    s += dimLine("v", 0, H, W + 300, `${fmt(H)}`, col, fs);
    // largeur intérieure à 3 hauteurs
    [[0, "wSol", "au sol"], [Math.min(1000, H - 1), "w1m", "à 1 m"], [H, "wPlaf", "au plafond"]].forEach(([y, k, lbl], i) => {
      const a = toV(m, { x: xL(y, M), y, z: 0 }).u, b = toV(m, { x: xR(y, M), y, z: 0 }).u;
      // sous le dessin (sol, 1 m) et au-dessus (plafond) : rien ne barre la paroi
      const vv = i === 0 ? H + 170 : i === 2 ? -150 : H + 320;
      s += dimLine("h", Math.min(a, b), Math.max(a, b), vv, `${fmt(M[k])} ${lbl}`, col, 45);
    });
  }
  return s + `</g>`;
}

// ------------------------------------------------------------------ dessin : meubles en grisé
function furnBoxes(v) {
  const lay = activeLayout();
  if (!lay) return [];
  const { L, W, H } = van();
  const out = [];
  lay.items.forEach(it => {
    if (it.place === "roof" || isWin(it)) return;
    let bb;
    try { bb = itemAABB(it); } catch (e) { return; }
    // Van 3D : x+ = gauche ; plans : X depuis la paroi gauche
    const X0 = W / 2 - bb.maxX, X1 = W / 2 - bb.minX, Z0 = L / 2 - bb.maxZ, Z1 = L / 2 - bb.minZ;
    if (bb.minY >= H) return;
    const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    // vues de paroi : seulement la moitié du van côté paroi regardée (sinon tout se superpose)
    if (v === "left" && cx > W / 2) return;
    if (v === "right" && cx < W / 2) return;
    if (v === "back" && cz < L / 2) return;
    if (v === "front" && cz > L / 2) return;
    const m = vm(v);
    const cs = [];
    for (const x of [X0, X1]) for (const y of [bb.minY, Math.min(H, bb.maxY)]) for (const z of [Z0, Z1]) cs.push(toV(m, { x, y, z }));
    const u0 = Math.min(...cs.map(c => c.u)), u1 = Math.max(...cs.map(c => c.u));
    const v0 = Math.min(...cs.map(c => c.v)), v1 = Math.max(...cs.map(c => c.v));
    out.push({ name: it.name, u0, u1, v0, v1, top: bb.maxY });
  });
  // vue de dessus : les plus hauts par-dessus
  if (v === "top" || v === "ceiling") out.sort((a, b) => a.top - b.top);
  return out;
}
function drawFurn(v) {
  if (!prefs.furn) return "";
  let s = `<g pointer-events="none">`;
  furnBoxes(v).forEach(b => {
    s += `<rect x="${f1(b.u0)}" y="${f1(b.v0)}" width="${f1(b.u1 - b.u0)}" height="${f1(b.v1 - b.v0)}" fill="#8a8175" fill-opacity=".09" stroke="#8a8175" stroke-opacity=".55" stroke-width="4"/>`;
    const fs = Math.min(48, (b.u1 - b.u0) / Math.max(4, b.name.length) * 1.7);
    if (fs > 18) s += txt((b.u0 + b.u1) / 2, b.v0 + fs * 1.1, b.name, fs, "#8a8175", { halo: false, op: 0.9 });
  });
  return s + `</g>`;
}

// ------------------------------------------------------------------ dessin : objets
// Calcule où chaque symbole se dessine dans la vue : de face (plein), ou en
// repère sur la ligne de sa paroi (de profil), décalé vers l'intérieur.
function layoutSyms(v, m, M) {
  const at = {};
  objs().forEach(o => {
    if (!SYM[o.t] || !shown(o)) return;
    const mode = modeOf(v, o.s);
    if (mode === "hide") return;
    let p = pos(o, M);
    // vue de dessus / plafond : le contour dessiné est celui du sol. Une paroi
    // latérale rentre vers le haut, mais un symbole posé dessus se dessine collé
    // au trait de la paroi, quelle que soit sa hauteur (sinon il paraît décollé).
    if ((v === "top" || v === "ceiling") && (o.s === "left" || o.s === "right")) p = { ...p, x: o.s === "left" ? 0 : van().W };
    const c = toV(m, p), r = (o.w || SYM[o.t].w) / 2;
    if (mode === "face") { at[o.id] = { u: c.u, v: c.v, r, mode, wall: c }; return; }
    const n = dirV(m, NORMAL[o.s]), k = Math.hypot(n.u, n.v) || 1;
    const nu = n.u / k, nv = n.v / k, rr = r * 0.85;
    at[o.id] = { u: c.u + nu * (rr + 18), v: c.v + nv * (rr + 18), r: rr, mode, wall: c, nu, nv };
  });
  return at;
}

function drawSymbol(o, a, v, sel) {
  const col = colOf(o);
  let s = `<g data-id="${o.id}" style="cursor:move"${a.mode === "side" ? ` opacity=".88"` : ""}>`;
  if (a.mode === "side") {
    // repère : petit trait sur la paroi + liaison vers le symbole
    const pu = -a.nv, pv = a.nu;
    s += line(a.wall.u - pu * a.r, a.wall.v - pv * a.r, a.wall.u + pu * a.r, a.wall.v + pv * a.r, col, 14, `stroke-linecap="round"`);
    s += line(a.wall.u, a.wall.v, a.u - a.nu * a.r, a.v - a.nv * a.r, col, 4);
  }
  // anneaux de la couleur de chaque interrupteur qui commande cette lumière
  if (LIGHTS.has(o.t)) ctlBy(o).forEach((sw, i) => {
    s += `<circle cx="${f1(a.u)}" cy="${f1(a.v)}" r="${f1(a.r + 16 + i * 14)}" fill="none" stroke="${colOf(sw)}" stroke-width="9" opacity=".75"/>`;
  });
  s += sym(o.t, a.u, a.v, a.r, col, a.mode === "side" ? SW * 0.8 : SW);
  const lab = dispLabel(o);
  const fs = o.fs || Math.max(48, a.r * 1.05);
  const lcol = o.t === "sw" ? colOf(o) : col;
  if (a.mode === "face") {
    if (lab) s += txt(a.u - a.r * 0.75, a.v + a.r + fs * 0.95, lab, fs, lcol, { anchor: "end", bold: true });
  } else {
    // de profil : étiquette (et hauteur, en vue de dessus) au-delà du symbole, vers l'intérieur
    const hgt = prefs.hts && (v === "top" || v === "ceiling") ? `h ${fmt(pos(o).y)}` : "";
    const fh = fs * 0.62;
    if (Math.abs(a.nu) > Math.abs(a.nv)) {
      const anchor = a.nu > 0 ? "start" : "end", u = a.u + Math.sign(a.nu) * (a.r + 12);
      if (lab) s += txt(u, a.v - (hgt ? fs * 0.25 : -fs * 0.05), lab, fs, lcol, { anchor, bold: true });
      if (hgt) s += txt(u, a.v + (lab ? fs * 0.7 : fh * 0.3), hgt, fh, "#7a7064", { anchor });
    } else {
      const sg = Math.sign(a.nv) || 1;
      let vv = a.v + sg * (a.r + 14);
      if (lab) { s += txt(a.u, vv + sg * fs * 0.45, lab, fs, lcol, { bold: true }); vv += sg * fs * 0.95; }
      if (hgt) s += txt(a.u, vv + sg * fh * 0.5, hgt, fh, "#7a7064");
    }
  }
  if (sel) s += `<circle cx="${f1(a.u)}" cy="${f1(a.v)}" r="${f1(a.r + 26)}" fill="none" stroke="#c96f2f" stroke-width="7" stroke-dasharray="18 12"/>`;
  return s + `</g>`;
}

function dimGeom(o, m, M) {
  const A = toV(m, pos(o, M)), B = toV(m, pos2(o, M));
  let axis = o.axis || "auto";
  if (axis === "auto") axis = Math.abs(B.u - A.u) >= Math.abs(B.v - A.v) ? "h" : "v";
  const off = num(o.off);
  let val;
  if (axis === "h") val = Math.abs(B.u - A.u);
  else if (axis === "v") val = Math.abs(B.v - A.v);
  else val = Math.hypot(B.u - A.u, B.v - A.v);
  return { A, B, axis, off, val };
}

function drawShape(o, m, M, hs) {
  const col = colOf(o);
  const c = toV(m, pos(o, M));
  const w = num(o.w), h = num(o.h);
  let s = `<g data-id="${o.id}" style="cursor:move">`;
  const hit = (a, b, cc, d) => line(a, b, cc, d, "#000", 40, `stroke-opacity="0" stroke-linecap="round"`);
  let handles = [], bbox = null;
  if (o.t === "zone" || o.t === "rect") {
    const zone = o.t === "zone";
    s += `<rect x="${f1(c.u - w / 2)}" y="${f1(c.v - h / 2)}" width="${f1(w)}" height="${f1(h)}" fill="${col}" fill-opacity="${zone ? 0.15 : 0.001}" stroke="${col}" stroke-width="${zone ? 7 : SW}"${zone ? ` stroke-dasharray="32 18"` : ""}/>`;
    const label = zone ? (o.text || o.label || "Zone") : o.label;
    if (label) s += txt(c.u, c.v, label, o.fs || (zone ? 90 : 60), col, { bold: zone });
    handles.push(["wh", c.u + w / 2, c.v + h / 2]);
    bbox = [c.u - w / 2, c.v - h / 2, w, h];
  } else if (o.t === "circle") {
    s += `<ellipse cx="${f1(c.u)}" cy="${f1(c.v)}" rx="${f1(w / 2)}" ry="${f1(h / 2)}" fill="#fff" fill-opacity="0.001" stroke="${col}" stroke-width="${SW}"/>`;
    if (o.label) s += txt(c.u, c.v, o.label, o.fs || 60, col);
    handles.push(["wh", c.u + w / 2, c.v + h / 2]);
    bbox = [c.u - w / 2, c.v - h / 2, w, h];
  } else if (o.t === "text") {
    const fs = o.fs || 80;
    s += txt(c.u, c.v, o.text || "Texte", fs, col, { bold: !!o.bold });
    const lines = String(o.text || "Texte").split("\n");
    const tw = Math.max(...lines.map(l => l.length)) * fs * 0.55, th = lines.length * fs * 1.2;
    s += `<rect x="${f1(c.u - tw / 2)}" y="${f1(c.v - th / 2)}" width="${f1(tw)}" height="${f1(th)}" fill="#fff" fill-opacity="0.001"/>`;
    bbox = [c.u - tw / 2, c.v - th / 2, tw, th];
  } else if (o.t === "line" || o.t === "arrow") {
    const B = toV(m, pos2(o, M));
    s += hit(c.u, c.v, B.u, B.v) + line(c.u, c.v, B.u, B.v, col, SW, `stroke-linecap="round"`);
    if (o.t === "arrow") {
      const ang = Math.atan2(B.v - c.v, B.u - c.u), al = 70, aw = 0.42;
      const p1 = [B.u - al * Math.cos(ang - aw), B.v - al * Math.sin(ang - aw)], p2 = [B.u - al * Math.cos(ang + aw), B.v - al * Math.sin(ang + aw)];
      s += `<polygon points="${f1(B.u)},${f1(B.v)} ${f1(p1[0])},${f1(p1[1])} ${f1(p2[0])},${f1(p2[1])}" fill="${col}"/>`;
    }
    if (o.label) s += txt((c.u + B.u) / 2, (c.v + B.v) / 2 - 40, o.label, o.fs || 55, col);
    handles.push(["a", c.u, c.v], ["b", B.u, B.v]);
  } else if (o.t === "dim") {
    const g = dimGeom(o, m, M), fs = o.fs || 60;
    const label = (o.label ? o.label + " " : "") + fmt(g.val);
    const dcol = o.color || (grpOf(o) && grpOf(o).color) || "#b5651d";
    if (g.axis === "h") {
      const at = g.A.v + g.off;
      s += hit(g.A.u, at, g.B.u, at) + dimLine("h", g.A.u, g.B.u, at, label, dcol, fs, [[g.A.u, g.A.v], [g.B.u, g.B.v]]);
      handles.push(["off", (g.A.u + g.B.u) / 2, at]);
    } else if (g.axis === "v") {
      const at = g.A.u + g.off;
      s += hit(at, g.A.v, at, g.B.v) + dimLine("v", g.A.v, g.B.v, at, label, dcol, fs, [[g.A.u, g.A.v], [g.B.u, g.B.v]]);
      handles.push(["off", at, (g.A.v + g.B.v) / 2]);
    } else {
      const dx = g.B.u - g.A.u, dy = g.B.v - g.A.v, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len * g.off, ny = dx / len * g.off;
      const a = [g.A.u + nx, g.A.v + ny], b = [g.B.u + nx, g.B.v + ny];
      let ang = Math.atan2(dy, dx) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      s += hit(a[0], a[1], b[0], b[1]) + line(g.A.u, g.A.v, a[0], a[1], dcol, 2.5) + line(g.B.u, g.B.v, b[0], b[1], dcol, 2.5) + line(a[0], a[1], b[0], b[1], dcol, 3.5);
      [a, b].forEach(p => { s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="9" fill="${dcol}"/>`; });
      const mu = (a[0] + b[0]) / 2, mv = (a[1] + b[1]) / 2, rad = ang * Math.PI / 180;
      s += txt(mu + Math.sin(rad) * fs * 0.6, mv - Math.cos(rad) * fs * 0.6, label, fs, dcol, { rot: ang });
      handles.push(["off", mu, mv]);
    }
    handles.push(["a", g.A.u, g.A.v], ["b", g.B.u, g.B.v]);
  }
  s += `</g>`;
  if (hs) {
    if (bbox) s += `<rect x="${f1(bbox[0] - 14)}" y="${f1(bbox[1] - 14)}" width="${f1(bbox[2] + 28)}" height="${f1(bbox[3] + 28)}" fill="none" stroke="#c96f2f" stroke-width="${f1(1.5 / hs.s)}" stroke-dasharray="${f1(6 / hs.s)} ${f1(4 / hs.s)}" pointer-events="none"/>`;
    const hr = 7 / hs.s;
    handles.forEach(([w2, hu, hv]) => {
      s += `<rect data-h="${o.id}" data-w="${w2}" x="${f1(hu - hr)}" y="${f1(hv - hr)}" width="${f1(2 * hr)}" height="${f1(2 * hr)}" fill="#fff" stroke="#c96f2f" stroke-width="${f1(2 / hs.s)}" style="cursor:${w2 === "wh" ? "nwse-resize" : "crosshair"}"/>`;
    });
  }
  return s;
}

function drawLinks(at) {
  let s = `<g pointer-events="none">`;
  switches().forEach(sw => {
    const a = at[sw.id];
    if (!a || !shown(sw)) return;
    lightsOf(sw).forEach(l => {
      const b = at[l.id];
      if (!b) return;
      const du = b.u - a.u, dv = b.v - a.v, len = Math.hypot(du, dv) || 1;
      const k = Math.min(260, len * 0.18);
      const cu = (a.u + b.u) / 2 - dv / len * k, cv = (a.v + b.v) / 2 + du / len * k;
      s += `<path d="M${f1(a.u)},${f1(a.v)} Q${f1(cu)},${f1(cv)} ${f1(b.u)},${f1(b.v)}" fill="none" stroke="${colOf(sw)}" stroke-width="6" stroke-dasharray="26 16" opacity=".8"/>`;
    });
  });
  return s + `</g>`;
}

// Le dessin complet d'une vue, en mm réels. Sert à l'écran ET à l'export.
function sheet(v, opt = {}) {
  const m = vm(v), M = mes();
  const gb = contentBox(v, opt.print ? PAD_PRINT - 80 : PAD[0] + 2500);
  let s = drawGrid(gb, opt.print) + drawShell(v, m, M) + drawFurn(v) + drawVanDims(v, m, M);
  const list = objs().filter(shown);
  const hs = opt.screen ? { s: opt.s } : null;
  const order = { zone: 0, rect: 1, circle: 1, line: 2, arrow: 2, text: 4, dim: 5 };
  const shapes = list.filter(o => !SYM[o.t] && modeOf(v, o.s) === "face").sort((a, b) => order[a.t] - order[b.t]);
  shapes.filter(o => order[o.t] < 3).forEach(o => { s += drawShape(o, m, M, hs && selId === o.id ? hs : null); });
  const at = layoutSyms(v, m, M);
  s += drawLinks(at);
  list.filter(o => at[o.id]).forEach(o => { s += drawSymbol(o, at[o.id], v, hs && selId === o.id); });
  shapes.filter(o => order[o.t] >= 3).forEach(o => { s += drawShape(o, m, M, hs && selId === o.id ? hs : null); });
  if (opt.screen) {
    if (preview) s += preview;
    guides.forEach(g => {
      s += g.u !== undefined
        ? line(g.u, -400, g.u, m.ev + 400, "#2e9a4a", 1.5 / opt.s, `stroke-dasharray="${f1(5 / opt.s)} ${f1(4 / opt.s)}" pointer-events="none"`)
        : line(-400, g.v, m.eu + 400, g.v, "#2e9a4a", 1.5 / opt.s, `stroke-dasharray="${f1(5 / opt.s)} ${f1(4 / opt.s)}" pointer-events="none"`);
    });
  }
  return s;
}

// ------------------------------------------------------------------ légende
function legendData(views) {
  const M = mes();
  const vis = o => shown(o) && views.some(v => modeOf(v, o.s) !== "hide" && (SYM[o.t] || modeOf(v, o.s) === "face"));
  const list = objs().filter(vis);
  const syms = Object.keys(SYM).map(t => ({ t, n: list.filter(o => o.t === t).length })).filter(x => x.n);
  const gids = new Set(list.map(o => o.g).filter(Boolean));
  const groups = P().groups.filter(g => gids.has(g.id));
  const zones = list.filter(o => o.t === "zone");
  const cmds = list.filter(o => o.t === "sw").map(sw => ({
    color: colOf(sw), label: swLabel(sw) || "?",
    lights: lightsOf(sw).map(l => (l.t === "hold" ? "soute " : "") + (l.label || "?")).sort(natural),
    note: sw.note || "",
  }));
  return { syms, groups, zones, cmds, note: P().note || "" };
}

function legendHTML(views) {
  const d = legendData(views);
  const ic = t => `<svg viewBox="-12 -12 24 24" width="20" height="20">${sym(t, 0, 0, 9, INK, 1.6)}</svg>`;
  let h = `<div class="pl-leg-h">Légende · ${views.length > 1 ? "toutes les vues" : VIEWS[views[0]].label}</div>`;
  h += d.syms.map(x => `<div class="pl-leg-i">${ic(x.t)} ${esc(SYM[x.t].name)} <span class="muted">×${x.n}</span></div>`).join("");
  if (d.groups.length) h += `<div class="pl-leg-s">Groupes</div>` + d.groups.map(g => `<div class="pl-leg-i"><span class="pl-sw" style="background:${g.color}"></span>${esc(g.name)}</div>`).join("");
  if (d.cmds.length) h += `<div class="pl-leg-s">Commandes</div>` + d.cmds.map(c => `<div class="pl-leg-i"><span class="pl-sw" style="background:${c.color}"></span>Inter ${esc(c.label)} → ${c.lights.length ? "lumières " + esc(c.lights.join(", ")) : "<em>aucune lumière</em>"}</div>`).join("");
  return h;
}

// ------------------------------------------------------------------ rendu de l'onglet
export function render(root) {
  rootEl = root;
  root.innerHTML = `
    <div class="editor-wrap" id="pl-wrap">
      <div class="editor-side" id="pl-side"></div>
      <div class="editor-canvas" id="pl-canvas">
        <div id="pl-bar">
          <div class="pl-row" id="pl-views">${VIEW_ORDER.map(v => `<button data-v="${v}">${VIEWS[v].label}</button>`).join("")}</div>
          <div class="pl-row" id="pl-tools">${toolButtons()}</div>
        </div>
        <svg id="pl-svg" xmlns="http://www.w3.org/2000/svg"></svg>
        <div id="pl-legend" hidden></div>
        <div id="pl-hint"></div>
      </div>
    </div>`;
  sideEl = root.querySelector("#pl-side");
  canvasEl = root.querySelector("#pl-canvas");
  svgEl = root.querySelector("#pl-svg");
  makeResizable(sideEl, "ac-side-plans");
  root.querySelectorAll("#pl-views [data-v]").forEach(b => b.onclick = () => setView(b.dataset.v));
  root.querySelectorAll("#pl-tools [data-tool]").forEach(b => b.onclick = () => setTool(b.dataset.tool));
  root.querySelectorAll("#pl-tools [data-pref]").forEach(b => b.onclick = () => {
    const k = b.dataset.pref;
    if (k === "fit") { delete zooms[view]; draw(); return; }
    prefs[k] = !prefs[k]; savePrefs(); refreshBar(); draw();
  });
  bindCanvas();
  if (ro) ro.disconnect();
  ro = new ResizeObserver(() => draw());
  ro.observe(canvasEl);
  if (selId && !byId(selId)) selId = null;
  if (linkFor && !byId(linkFor)) linkFor = null;
  refreshBar();
  renderSide();
  draw();
}

const TOOL_LIST = [
  ["select", "✋", "Sélection : clic pour choisir, glisser pour déplacer (glisser le fond = déplacer la vue)"],
  ...Object.keys(SYM).map(t => [t, null, SYM[t].name]),
  ["circle", "◯", "Cercle (glisser pour dessiner)"], ["rect", "▭", "Rectangle (glisser)"],
  ["line", "╱", "Trait (glisser)"], ["arrow", "➝", "Flèche (glisser)"], ["text", "T", "Texte"],
  ["zone", "▦", "Zone nommée et colorée (glisser)"], ["dim", "↔", "Cote : glisser d'un point à l'autre, elle s'aimante aux parois et aux objets"],
];
function toolButtons() {
  const ic = t => `<svg viewBox="-12 -12 24 24" width="20" height="20">${sym(t, 0, 0, 9, INK, 1.6)}</svg>`;
  return TOOL_LIST.map(([t, e, tip]) => `<button data-tool="${t}" title="${esc(tip)}">${e || ic(t)}</button>`).join("") +
    `<span class="pl-sep"></span>` +
    [["furn", "🪑", "Meubles du Van 3D en grisé"], ["snap", "🧲", "Aimant : grille de 10 mm, parois et objets"],
      ["dims", "📐", "Cotes du caisson"], ["hts", "h", "Hauteurs (« h 300 ») à côté des symboles posés sur une paroi, en vue de dessus et au plafond"],
      ["grid", "#", "Grille en mm (100 / 500 mm)"], ["legend", "🗂", "Légende"],
      ["fit", "⤢", "Recadrer la vue"]]
      .map(([k, e, tip]) => `<button data-pref="${k}" title="${esc(tip)}">${e}</button>`).join("");
}

function refreshBar() {
  if (!rootEl) return;
  rootEl.querySelectorAll("#pl-views [data-v]").forEach(b => b.classList.toggle("active", b.dataset.v === view));
  rootEl.querySelectorAll("#pl-tools [data-tool]").forEach(b => b.classList.toggle("active", b.dataset.tool === tool));
  rootEl.querySelectorAll("#pl-tools [data-pref]").forEach(b => b.classList.toggle("on", !!prefs[b.dataset.pref]));
  svgEl.classList.toggle("placing", tool !== "select" || !!linkFor);
}

function setView(v) {
  view = v;
  localStorage.setItem("ac-plans-view", v);
  guides = []; preview = null;
  refreshBar(); renderSide(); draw();
}
function setTool(t) {
  tool = t; linkFor = null;
  refreshBar(); draw();
  if (t !== "select") hint(SYM[t]
    ? (view === "top" && t !== "light" ? `${SYM[t].name} : clique près d'une paroi, il s'y accroche à ${DEF_Y[t]} mm du sol` : `${SYM[t].name} : clique sur le plan pour le poser`)
    : `${TNAME(t)} : ${t === "text" ? "clique pour poser" : "glisse pour dessiner (ou clique pour une taille par défaut)"}`);
}

let hintTimer = null;
function hint(msg) {
  const el = rootEl && rootEl.querySelector("#pl-hint");
  if (!el) return;
  el.textContent = msg || VIEWS[view].desc;
  clearTimeout(hintTimer);
  hintTimer = msg ? setTimeout(() => { hintTimer = null; hint(); }, 6000) : null;
}

function curZoom() {
  if (zooms[view]) return zooms[view];
  const w = canvasEl.clientWidth || 800, h = canvasEl.clientHeight || 600;
  const bar = rootEl.querySelector("#pl-bar");
  const top = (bar ? bar.offsetHeight : 70) + 14, bottom = 34;
  const b = contentBox(view, w < 600 ? [450, 450] : PAD);   // téléphone : marge étroite
  const s = Math.max(0.01, Math.min((w - 20) / b.w, (h - top - bottom) / b.h));
  return { s, tx: (w - b.w * s) / 2 - b.u0 * s, ty: top + (h - top - bottom - b.h * s) / 2 - b.v0 * s, fit: s, auto: true };
}
function ensureZoom() {
  if (!zooms[view]) { const z = curZoom(); zooms[view] = { s: z.s, tx: z.tx, ty: z.ty, fit: z.fit }; }
  return zooms[view];
}
function zoomAt(cx, cy, f) {
  const z = ensureZoom(), r = svgEl.getBoundingClientRect();
  const s = clamp(z.s * f, z.fit * 0.3, z.fit * 40);
  const px = cx - r.left, py = cy - r.top;
  z.tx = px - (px - z.tx) * (s / z.s);
  z.ty = py - (py - z.ty) * (s / z.s);
  z.s = s;
  draw();
}
function toMM(ev) {
  const z = curZoom(), r = svgEl.getBoundingClientRect();
  return { u: (ev.clientX - r.left - z.tx) / z.s, v: (ev.clientY - r.top - z.ty) / z.s };
}

function draw() {
  if (!svgEl || !rootEl || !rootEl.isConnected) return;
  const z = curZoom();
  svgEl.innerHTML = `<g transform="translate(${f1(z.tx)},${f1(z.ty)}) scale(${z.s})">${sheet(view, { screen: true, s: z.s })}</g>`;
  const lg = rootEl.querySelector("#pl-legend");
  lg.hidden = !prefs.legend;
  if (prefs.legend) lg.innerHTML = legendHTML([view]);
  if (!hintTimer) hint();
}

// ------------------------------------------------------------------ aimantation
function snapCands(exceptId) {
  const m = vm(), M = mes(), { L, W, H, rearToArch, archL, archW, archH } = van();
  const us = [0, m.eu], vs = [0, m.ev];
  const add3 = p => { const c = toV(m, p); us.push(c.u); vs.push(c.v); };
  if (view === "top" || view === "ceiling") {
    us.push(archW, W - archW, W - xL(H, M), W - xR(H, M));
    vs.push(rearToArch, rearToArch + archL, L - M.doorZ, L - M.doorZ - M.doorW, L / 2);
    us.push(W / 2);
  } else if (view === "left" || view === "right") {
    add3({ x: 0, y: archH, z: L - rearToArch }); add3({ x: 0, y: 0, z: L - rearToArch - archL });
    if (view === "right") { us.push(M.doorZ, M.doorZ + M.doorW); vs.push(H - M.doorH); }
    M.win.filter(w => w.s === view).forEach(w => {
      const c = toV(m, { x: 0, y: w.y, z: w.c });
      us.push(c.u - w.w / 2, c.u + w.w / 2); vs.push(c.v - w.h / 2, c.v + w.h / 2);
    });
  } else {
    [0, Math.min(1000, H - 1), H].forEach(y => { add3({ x: xL(y, M), y, z: 0 }); add3({ x: xR(y, M), y, z: 0 }); });
    us.push(archW, W - archW, W / 2); vs.push(H - archH);
    if (view === "back") {
      us.push(W / 2 - M.backW / 2, W / 2 + M.backW / 2); vs.push(H - M.backH);
      M.win.filter(w => w.s === "back").forEach(w => {
        const c = toV(m, { x: w.c, y: w.y, z: L });
        us.push(c.u - w.w / 2, c.u + w.w / 2); vs.push(c.v - w.h / 2, c.v + w.h / 2);
      });
    }
  }
  objs().forEach(o => {
    if (o.id === exceptId || !shown(o) || modeOf(view, o.s) === "hide") return;
    if (!SYM[o.t] && modeOf(view, o.s) !== "face") return;
    const c = toV(m, pos(o, M));
    us.push(c.u); vs.push(c.v);
    if (TWO_PT.has(o.t)) { const b = toV(m, pos2(o, M)); us.push(b.u); vs.push(b.v); }
    else if (o.t === "zone" || o.t === "rect" || o.t === "circle") {
      us.push(c.u - o.w / 2, c.u + o.w / 2); vs.push(c.v - o.h / 2, c.v + o.h / 2);
    }
  });
  return { us, vs };
}
function snapPoint(p, exceptId) {
  guides = [];
  if (!prefs.snap) return { u: p.u, v: p.v };
  const tol = 9 / curZoom().s;
  const { us, vs } = snapCands(exceptId);
  const best = (val, arr) => arr.reduce((b, x) => (Math.abs(x - val) < Math.abs(b - val) ? x : b), Infinity);
  let u = best(p.u, us), v = best(p.v, vs);
  if (Math.abs(u - p.u) <= tol) guides.push({ u }); else u = Math.round(p.u / 10) * 10;
  if (Math.abs(v - p.v) <= tol) guides.push({ v }); else v = Math.round(p.v / 10) * 10;
  return { u, v };
}

// ------------------------------------------------------------------ souris / doigts
function bindCanvas() {
  const svg = svgEl;
  svg.style.touchAction = "none";
  const touches = new Map();
  let pinch = null;
  const dist = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const mid = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const stopNative = ev => { if (!ev.touches || ev.touches.length > 1) ev.preventDefault(); };
  svg.addEventListener("touchstart", stopNative, { passive: false });
  svg.addEventListener("touchmove", stopNative, { passive: false });
  ["gesturestart", "gesturechange", "gestureend"].forEach(t => svg.addEventListener(t, e => e.preventDefault(), { passive: false }));
  svg.addEventListener("wheel", ev => { ev.preventDefault(); zoomAt(ev.clientX, ev.clientY, zoomStep(ev)); }, { passive: false });

  svg.addEventListener("pointerdown", ev => {
    touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (touches.size === 2) {
      if (drag && drag.moved && (drag.kind === "move" || drag.kind === "handle")) commit(drag);
      drag = null; preview = null; guides = [];
      pinch = { d: dist() };
      draw();
      return;
    }
    if (touches.size > 2 || ev.button > 0) return;
    try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* rien */ }
    startPointer(ev);
  });
  svg.addEventListener("pointermove", ev => {
    if (touches.has(ev.pointerId)) touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && touches.size === 2) {
      const d = dist(), m = mid();
      zoomAt(m.x, m.y, d / pinch.d);
      pinch.d = d;
      return;
    }
    if (drag) movePointer(ev);
  });
  const up = ev => {
    touches.delete(ev.pointerId);
    if (touches.size < 2) pinch = null;
    if (drag && touches.size === 0) endPointer(ev);
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
}

const snap = o => JSON.parse(JSON.stringify(o));

function startPointer(ev) {
  const p = toMM(ev);
  const t = ev.target;
  const hEl = t.closest && t.closest("[data-h]"), oEl = t.closest && t.closest("[data-id]");
  const base = { cx: ev.clientX, cy: ev.clientY, p0: p, moved: false };
  if (linkFor) {
    if (oEl) toggleLink(oEl.dataset.id);
    else { linkFor = null; refreshBar(); renderSide(); hint(); }
    return;
  }
  if (tool !== "select") { drag = { ...base, kind: "create", p }; return; }
  if (hEl) { const o = byId(hEl.dataset.h); drag = { ...base, kind: "handle", which: hEl.dataset.w, id: o.id, orig: snap(o) }; return; }
  if (oEl) {
    const o = byId(oEl.dataset.id);
    if (!o) return;
    if (selId !== o.id) { selId = o.id; renderSide(); draw(); }
    drag = { ...base, kind: "move", id: o.id, orig: snap(o) };
    return;
  }
  const z = ensureZoom();
  drag = { ...base, kind: "pan", tx: z.tx, ty: z.ty };
}

function movePointer(ev) {
  if (!drag.moved && Math.hypot(ev.clientX - drag.cx, ev.clientY - drag.cy) < 4) return;
  drag.moved = true;
  const p = toMM(ev);
  if (drag.kind === "pan") {
    const z = ensureZoom();
    z.tx = drag.tx + ev.clientX - drag.cx; z.ty = drag.ty + ev.clientY - drag.cy;
    draw(); return;
  }
  if (drag.kind === "create") { drag.p = p; preview = createPreview(drag); draw(); return; }
  const o = byId(drag.id);
  if (!o) return;
  if (drag.kind === "move") moveObj(o, drag.orig, p.u - drag.p0.u, p.v - drag.p0.v, true);
  else dragHandle(o, drag, p);
  draw();
}

function endPointer() {
  const d = drag;
  drag = null;
  if (d.kind === "create") { preview = null; guides = []; createFrom(d); return; }
  guides = [];
  if (d.kind === "pan" && !d.moved && selId) { selId = null; renderSide(); }
  if ((d.kind === "move" || d.kind === "handle") && d.moved) commit(d);
  draw();
}

function commit(d) {
  const o = byId(d.id);
  save("plans", d.kind === "move" ? `Plan : ${objName(o)} déplacé` : `Plan : ${objName(o)} modifié`);
  renderSide();
}

// déplace un objet de (du, dv) mm dans la vue courante, en gardant sa surface
function moveObj(o, orig, du, dv, snapIt) {
  const m = vm(), M = mes();
  const p0 = pos(orig, M), c0 = toV(m, p0);
  let t = { u: c0.u + du, v: c0.v + dv };
  if (snapIt) t = snapPoint(t, o.id);
  // vue de dessus / plafond : un symbole de paroi passe sur la paroi la plus
  // proche de l'endroit où on le glisse (comme à la pose), à la même hauteur
  if (SYM[orig.t] && (view === "top" || view === "ceiling") && ["left", "right", "back", "front"].includes(orig.s)) {
    const { L, W } = van(), q = fromV(m, t.u, t.v, p0);
    const d = { left: q.x, right: W - q.x, back: L - q.z, front: q.z };
    const s = Object.keys(d).reduce((b, k) => (d[k] < d[b] ? k : b), orig.s);
    o.s = s;
    setP(o, normP(s, { ...q, y: p0.y }, M, orig.t));
    return;
  }
  const p = normP(orig.s, fromV(m, t.u, t.v, p0), M, orig.t);
  setP(o, p);
  if (TWO_PT.has(o.t)) {
    const q0 = pos2(orig, M);
    setP2(o, normP(orig.s, { x: q0.x + p.x - p0.x, y: q0.y + p.y - p0.y, z: q0.z + p.z - p0.z }, M, orig.t));
  }
}

function dragHandle(o, d, p) {
  const m = vm(), M = mes();
  if (d.which === "wh") {
    const c = toV(m, pos(d.orig, M));
    const sp = snapPoint(p, o.id);
    o.w = Math.max(20, rnd(2 * Math.abs(sp.u - c.u)));
    o.h = Math.max(20, rnd(2 * Math.abs(sp.v - c.v)));
  } else if (d.which === "a" || d.which === "b") {
    const sp = snapPoint(p, o.id);
    const base = d.which === "a" ? pos(d.orig, M) : pos2(d.orig, M);
    const q = normP(o.s, fromV(m, sp.u, sp.v, base), M, o.t);
    d.which === "a" ? setP(o, q) : setP2(o, q);
  } else if (d.which === "off") {
    const g = dimGeom(o, m, M);
    if (g.axis === "h") o.off = rnd(p.v - g.A.v);
    else if (g.axis === "v") o.off = rnd(p.u - g.A.u);
    else {
      const dx = g.B.u - g.A.u, dy = g.B.v - g.A.v, len = Math.hypot(dx, dy) || 1;
      o.off = rnd(((p.u - g.A.u) * -dy + (p.v - g.A.v) * dx) / len);
    }
  }
}

// ------------------------------------------------------------------ création
function nextLightNum() {
  const n = objs().filter(o => LIGHTS.has(o.t)).map(o => parseInt(o.label, 10)).filter(x => !isNaN(x));
  return String((n.length ? Math.max(...n) : 0) + 1);
}
function newObj(t, s, p, extra = {}) {
  const o = { id: uid(), t, s, x: 0, y: 0, z: 0, w: 100, h: 100, label: "", text: "", g: null, color: null, note: "", ...extra };
  setP(o, normP(s, p, undefined, t));
  if (SYM[t]) { o.w = o.h = SYM[t].w; }
  if (LIGHTS.has(t)) { o.label = nextLightNum(); const g = P().groups.find(g => /éclair/i.test(g.name)); if (g) o.g = g.id; }
  if (["p230", "p12", "usb"].includes(t)) { const g = P().groups.find(g => /prise/i.test(g.name)); if (g) o.g = g.id; }
  if (t === "sw") { o.ctl = []; o.color = CMD_COLORS[switches().length % CMD_COLORS.length]; }
  return o;
}

// surface d'accroche d'un nouvel objet selon la vue (et la paroi la plus proche en vue de dessus)
function placeSurface(t, a) {
  const m = vm(), { L, W } = van();
  if (view === "ceiling") return { s: "ceiling", p: fromV(m, a.u, a.v, center()) };
  if (view !== "top") return { s: view, p: fromV(m, a.u, a.v, center()) };
  const p = fromV(m, a.u, a.v, center());
  if (t === "light") return { s: "ceiling", p };
  if (!SYM[t]) return { s: "floor", p };
  const d = { left: p.x, right: W - p.x, back: L - p.z, front: p.z };
  const s = Object.keys(d).reduce((b, k) => (d[k] < d[b] ? k : b), "left");
  return { s, p: { ...p, y: DEF_Y[t] || 1000 } };
}

function createPreview(d) {
  const a = d.p0, b = d.p;
  if (SYM[tool] || tool === "text") return "";
  const s = `stroke="#c96f2f" stroke-width="${f1(2 / curZoom().s)}" fill="none" stroke-dasharray="${f1(6 / curZoom().s)} ${f1(4 / curZoom().s)}" pointer-events="none"`;
  const sb = snapPoint(b);
  if (TWO_PT.has(tool)) return `<line x1="${f1(a.u)}" y1="${f1(a.v)}" x2="${f1(sb.u)}" y2="${f1(sb.v)}" ${s}/>`;
  if (tool === "circle") return `<ellipse cx="${f1((a.u + sb.u) / 2)}" cy="${f1((a.v + sb.v) / 2)}" rx="${f1(Math.abs(sb.u - a.u) / 2)}" ry="${f1(Math.abs(sb.v - a.v) / 2)}" ${s}/>`;
  return `<rect x="${f1(Math.min(a.u, sb.u))}" y="${f1(Math.min(a.v, sb.v))}" width="${f1(Math.abs(sb.u - a.u))}" height="${f1(Math.abs(sb.v - a.v))}" ${s}/>`;
}

function createFrom(d) {
  const t = tool, m = vm();
  const a = snapPoint(d.p0), b = d.moved ? snapPoint(d.p) : null;
  guides = [];
  let o;
  if (SYM[t] || t === "text") {
    const { s, p } = placeSurface(t, a);
    o = newObj(t, s, p, t === "text" ? { text: "Texte", fs: 80, w: 0, h: 0 } : {});
  } else if (TWO_PT.has(t)) {
    const bb = b && Math.hypot(b.u - a.u, b.v - a.v) > 20 ? b : { u: a.u + 500, v: a.v };
    const { s, p } = placeSurface(t, a);
    o = newObj(t, s, p, { w: 0, h: 0, axis: "auto", off: t === "dim" ? -120 : 0, fs: t === "dim" ? 60 : undefined });
    const q = normP(s, fromV(m, bb.u, bb.v, p), undefined, t);
    setP2(o, q);
  } else {
    let c = a, w = SHAPE[t].w, h = SHAPE[t].h;
    if (b && Math.abs(b.u - a.u) > 20 && Math.abs(b.v - a.v) > 20) {
      c = { u: (a.u + b.u) / 2, v: (a.v + b.v) / 2 }; w = rnd(Math.abs(b.u - a.u)); h = rnd(Math.abs(b.v - a.v));
    }
    const { s, p } = placeSurface(t, c);
    o = newObj(t, s, p, { w, h });
    if (t === "zone") { o.text = "Zone"; o.color = "#4d94cc"; const g = P().groups.find(g => /zone/i.test(g.name)); if (g) o.g = g.id; }
  }
  if (o.fs === undefined) delete o.fs;
  objs().push(o);
  selId = o.id;
  tool = "select";
  save("plans", `Plan : ${TNAME(o.t)} ajouté`);
  refreshBar();
  renderSide();
  draw();
  const focus = sideEl.querySelector(o.t === "text" || o.t === "zone" ? "#po-text" : "#po-label");
  if (focus && window.innerWidth > 900) { focus.focus(); focus.select && focus.select(); }
  if (o.s !== VIEWS[view].home && modeOf(view, o.s) === "side") hint(`Posé sur : ${SURF[o.s]}, à ${fmt(o.y)} mm du sol (réglable dans le panneau)`);
}

function toggleLink(id) {
  const sw = byId(linkFor), l = byId(id);
  if (!sw || !l) return;
  if (!LIGHTS.has(l.t)) { toast("Clique une lumière (ou le fond pour terminer)"); return; }
  sw.ctl = sw.ctl || [];
  const i = sw.ctl.indexOf(id);
  i >= 0 ? sw.ctl.splice(i, 1) : sw.ctl.push(id);
  save("plans", `Plan : commande de l'inter ${swLabel(sw) || ""} modifiée`);
  renderSide(); draw();
}

function deleteObj(o) {
  P().objects = objs().filter(x => x.id !== o.id);
  switches().forEach(s => { if (s.ctl) s.ctl = s.ctl.filter(id => id !== o.id); });
  if (selId === o.id) selId = null;
  if (linkFor === o.id) linkFor = null;
  save("plans", `Plan : ${objName(o)} supprimé`);
  renderSide(); draw();
}
function duplicateObj(o) {
  const c = snap(o);
  c.id = uid();
  if (LIGHTS.has(c.t)) c.label = nextLightNum();
  if (c.t === "sw") { c.ctl = []; c.label = ""; c.color = CMD_COLORS[switches().length % CMD_COLORS.length]; }
  objs().push(c);
  const mode = modeOf(view, c.s);
  if (mode !== "hide") moveObj(c, snap(c), 150, mode === "face" ? 150 : 0, false);
  else { c.z = clamp(c.z + 150, 0, van().L); }
  selId = c.id;
  save("plans", `Plan : ${objName(o)} dupliqué`);
  renderSide(); draw();
}

// clavier : seulement quand l'onglet est affiché et qu'on n'écrit pas dans un champ
window.addEventListener("keydown", ev => {
  if (!rootEl || !rootEl.classList.contains("active")) return;
  const a = document.activeElement;
  if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT")) return;
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const o = selId && byId(selId);
  if (ev.key === "Escape") { tool = "select"; linkFor = null; selId = null; refreshBar(); renderSide(); draw(); hint(); return; }
  if (!o) return;
  if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); deleteObj(o); return; }
  if (ev.key === "d" || ev.key === "D") { ev.preventDefault(); duplicateObj(o); return; }
  const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if (k && modeOf(view, o.s) !== "hide") {
    ev.preventDefault();
    const st = ev.shiftKey ? 100 : 10;
    moveObj(o, snap(o), k[0] * st, k[1] * st, false);
    save("plans", `Plan : ${objName(o)} déplacé`);
    renderSide(); draw();
  }
});

// ------------------------------------------------------------------ panneau latéral
const AX = {
  floor: [["z", "Depuis la cloison"], ["x", "Depuis la paroi gauche"]],
  ceiling: [["z", "Depuis la cloison"], ["x", "Depuis la paroi gauche"]],
  left: [["z", "Depuis la cloison"], ["y", "Hauteur"]],
  right: [["z", "Depuis la cloison"], ["y", "Hauteur"]],
  back: [["x", "Depuis la paroi gauche"], ["y", "Hauteur"]],
  front: [["x", "Depuis la paroi gauche"], ["y", "Hauteur"]],
};
const SIZE_LBL = s => (s === "floor" || s === "ceiling") ? ["En travers", "Dans la longueur"] : ["Largeur", "Hauteur"];
const nIn = (id, val, extra = "") => `<input type="number" id="${id}" value="${val === null || val === undefined || val === "" ? "" : rnd(val)}" step="10" ${extra}>`;

// Choix de l'aménagement du Van 3D sur lequel le plan se base
function layoutRow() {
  const Ls = state.layouts || [], id = P().layout;
  const act = Ls[state.activeLayout] || Ls[0];
  const lost = id && !Ls.some(l => l.id === id);
  const opts = [`<option value="" ${!id || lost ? "selected" : ""}>Actif du Van 3D (${esc(layoutName(act))})</option>`]
    .concat(Ls.map(l => `<option value="${esc(l.id)}" ${l.id === id ? "selected" : ""}>${esc(layoutName(l))}</option>`));
  return `<div class="row"><label title="Meubles en grisé, fenêtres et lanterneau viennent de cet aménagement">Aménagement</label>
    <select id="pl-layout" style="flex:1;min-width:0">${opts.join("")}</select></div>
    ${lost ? `<p class="muted" style="font-size:11px">L'aménagement choisi a été supprimé du Van 3D : l'aménagement actif est utilisé.</p>` : ""}`;
}

function renderSide() {
  if (!sideEl) return;
  const o = selId && byId(selId);
  const M = mes();
  sideEl.innerHTML = `
    <h3>📐 Plans</h3>
    <div class="props" style="border:none;margin:0;padding:0">
      <div class="row"><label>Titre</label><input type="text" id="pl-title" value="${esc(P().title)}" style="flex:1"></div>
      ${layoutRow()}
    </div>
    <p class="pl-desc">${esc(VIEWS[view].desc)}.</p>
    ${o ? propsHTML(o, M) : `<p class="muted pl-tip">Choisis un symbole dans la barre au-dessus du plan, puis clique sur le plan.
      En vue de dessus, une prise ou un interrupteur s'accroche à la paroi la plus proche ; une lumière va au plafond.</p>`}
    <fieldset><legend>🎨 Groupes & catégories</legend>
      <div id="pl-groups">${P().groups.map(groupRow).join("") || `<p class="muted">Aucun groupe.</p>`}</div>
      <button class="btn small secondary" id="pl-gadd">+ Groupe</button>
    </fieldset>
    <fieldset><legend>💡 Commandes (interrupteur → lumières)</legend>
      ${switches().map(s => `<div class="item-row" data-sel="${s.id}"><span class="dot" style="background:${colOf(s)};border-radius:50%"></span>
        <span class="nm">Inter ${esc(swLabel(s) || "?")} → ${lightsOf(s).length ? esc(lightsOf(s).map(l => l.label || "?").sort(natural).join(", ")) : "<em>aucune</em>"}</span></div>`).join("") || `<p class="muted">Pose un interrupteur pour commencer.</p>`}
    </fieldset>
    <fieldset><legend>📋 Objets (${objs().length})</legend>
      <div class="pl-objlist">${objs().slice().sort((a, b) => natural(TNAME(a.t) + dispLabel(a), TNAME(b.t) + dispLabel(b))).map(x => {
        const mode = modeOf(view, x.s);
        return `<div class="item-row ${x.id === selId ? "sel" : ""}" data-sel="${x.id}" style="${mode === "hide" || (!SYM[x.t] && mode !== "face") ? "opacity:.55" : ""}">
          ${SYM[x.t] ? `<svg viewBox="-12 -12 24 24" width="16" height="16">${sym(x.t, 0, 0, 9, colOf(x), 1.8)}</svg>` : `<span class="dot" style="background:${colOf(x)}"></span>`}
          <span class="nm">${esc(objName(x))}</span><span class="muted" style="font-size:11px">${SURF_SHORT[x.s]}</span></div>`;
      }).join("")}</div>
    </fieldset>
    ${mesHTML(M)}
    <fieldset><legend>🖨 Export PDF / image</legend>
      <div class="props" style="border:none;margin:0;padding:0">
        <div class="row"><label>Papier</label>
          <select id="px-fmt">${["A4", "A3"].map(f => `<option ${expo.fmt === f ? "selected" : ""}>${f}</option>`).join("")}</select>
          <select id="px-ori">${[["auto", "orientation auto"], ["portrait", "portrait"], ["landscape", "paysage"]].map(([k, l]) => `<option value="${k}" ${expo.ori === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div class="row"><label>Échelle</label>
          <select id="px-scale">${["10", "15", "20", "25", "30", "40", "50"].map(n => `<option value="${n}" ${expo.scale === n ? "selected" : ""}>1:${n}</option>`).join("")}
            <option value="fit" ${expo.scale === "fit" ? "selected" : ""}>ajustée à la page</option></select></div>
        <div class="row"><label>PDF</label>
          <select id="px-pages"><option value="view" ${expo.pages === "view" ? "selected" : ""}>vue affichée</option>
            <option value="all" ${expo.pages === "all" ? "selected" : ""}>les 6 vues (6 pages)</option></select></div>
      </div>
      <div class="toolrow" style="margin:6px 0 4px"><button class="btn small" id="px-pdf">📄 PDF</button><button class="btn small secondary" id="px-png">🖼 PNG (vue affichée)</button></div>
      <p class="muted" style="font-size:11px">Imprime à 100 % (« taille réelle ») pour garder l'échelle ; la barre « 1 m » permet de vérifier.</p>
    </fieldset>`;
  bindSide(o);
}

function propsHTML(o, M) {
  const p = pos(o, M), { L, W } = van();
  const isSym = !!SYM[o.t], two = TWO_PT.has(o.t);
  const ax = AX[o.s];
  const ptRow = (lbl, pfx, pp) => ax.map(([k, l]) => `<div class="row"><label>${lbl ? lbl + " · " : ""}${esc(l)}</label>${nIn(pfx + k, pp[k])} mm</div>`).join("");
  const info = [];
  const H = van().H;
  const out = !isSym && (p.x < 0 || p.x > W || p.z < 0 || p.z > L || p.y < 0 || p.y > H);
  if (out) info.push("dans la marge, hors du van");
  else if (o.s === "floor" || o.s === "ceiling") info.push(`à ${fmt(L - p.z)} mm des portes arrière`, `à ${fmt(W - p.x)} mm de la paroi droite`);
  else if (o.s === "left" || o.s === "right") info.push(`à ${fmt(L - p.z)} mm des portes arrière`);
  else if (o.s === "back" || o.s === "front") info.push(`à ${fmt(W - p.x)} mm de la paroi droite`);
  if (isSym) info.push("cote au centre du symbole");
  let h = `<fieldset class="sel-props"><legend>${isSym ? `<svg viewBox="-12 -12 24 24" width="16" height="16" style="vertical-align:-3px">${sym(o.t, 0, 0, 9, colOf(o), 1.8)}</svg> ` : ""}${esc(TNAME(o.t))}</legend><div class="props" style="border:none;margin:0;padding:0">`;
  if (isSym) h += `<div class="row"><label>Symbole</label><select id="po-t">${Object.keys(SYM).map(t => `<option value="${t}" ${t === o.t ? "selected" : ""}>${esc(SYM[t].name)}</option>`).join("")}</select></div>`;
  if (o.t === "text" || o.t === "zone") h += `<div class="row"><label>${o.t === "zone" ? "Nom" : "Texte"}</label><textarea id="po-text" rows="${o.t === "zone" ? 1 : 2}" style="flex:1">${esc(o.text || "")}</textarea></div>`;
  if (o.t !== "text" && o.t !== "zone") h += `<div class="row"><label>${o.t === "sw" ? "Repère" : "N° / étiquette"}</label><input type="text" id="po-label" value="${esc(o.label || "")}" placeholder="${o.t === "sw" ? esc(swLabel({ ...o, label: "" }) || "auto") : ""}" style="flex:1"></div>`;
  h += `<div class="row"><label>Posé sur</label><select id="po-s">${Object.keys(SURF).map(s => `<option value="${s}" ${s === o.s ? "selected" : ""}>${esc(SURF[s])}</option>`).join("")}</select></div>`;
  if (two) { h += ptRow("A", "po-a", p) + ptRow("B", "po-b", pos2(o, M)); }
  else h += ptRow("", "po-p", p);
  h += `<div class="pl-info">${esc(info.join(" · "))}</div>`;
  if (isSym) h += `<div class="row"><label>Diamètre</label>${nIn("po-w", o.w)} mm</div>`;
  if (["rect", "zone", "circle"].includes(o.t)) {
    const [a, b] = SIZE_LBL(o.s);
    h += `<div class="row"><label>${a}</label>${nIn("po-w", o.w)} <label style="min-width:0">${b}</label>${nIn("po-h", o.h)}</div>`;
  }
  if (o.t === "dim") h += `<div class="row"><label>Sens</label><select id="po-axis">${[["auto", "auto"], ["h", "horizontale"], ["v", "verticale"], ["a", "alignée"]].map(([k, l]) => `<option value="${k}" ${(o.axis || "auto") === k ? "selected" : ""}>${l}</option>`).join("")}</select>
    <label style="min-width:0">décalage</label>${nIn("po-off", o.off || 0)}</div>`;
  if (["text", "dim", "zone"].includes(o.t) || isSym) h += `<div class="row"><label>Taille du texte</label>${nIn("po-fs", o.fs || "", `placeholder="auto" step="5"`)} mm</div>`;
  h += `<div class="row"><label>Groupe</label><select id="po-g"><option value="">— aucun —</option>${P().groups.map(g => `<option value="${g.id}" ${g.id === o.g ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></div>`;
  h += `<div class="row"><label>${o.t === "sw" ? "Couleur de commande" : "Couleur"}</label><input type="color" id="po-color" value="${colOf(o)}">
    ${o.color && o.t !== "sw" ? `<button class="btn small secondary" id="po-color0" title="Reprendre la couleur du groupe">↺</button>` : ""}</div>`;
  if (o.t === "sw") {
    const lights = objs().filter(x => LIGHTS.has(x.t)).sort((a, b) => natural(a.label, b.label));
    h += `<div class="row"><label>Allume</label><div class="pl-checks">${lights.map(l => `<label><input type="checkbox" data-ctl="${l.id}" ${(o.ctl || []).includes(l.id) ? "checked" : ""}> ${esc(TNAME(l.t))} ${esc(l.label || "?")}</label>`).join("") || `<span class="muted">aucune lumière posée</span>`}</div></div>
      <div class="row"><button class="btn small ${linkFor === o.id ? "" : "secondary"}" id="po-link">${linkFor === o.id ? "✅ Terminer" : "🔗 Choisir les lumières sur le plan"}</button></div>`;
  }
  if (LIGHTS.has(o.t)) {
    const by = ctlBy(o);
    h += `<div class="pl-info">${by.length ? "Commandée par : " + by.map(s => `<span style="color:${colOf(s)};font-weight:600">inter ${esc(swLabel(s) || "?")}</span>`).join(", ") : "Aucun interrupteur ne la commande encore."}</div>`;
  }
  h += `<div class="row"><label>Note</label><textarea id="po-note" rows="2" style="flex:1">${esc(o.note || "")}</textarea></div>`;
  h += `<div class="toolrow" style="margin:6px 0 0"><button class="btn small secondary" id="po-dup">⧉ Dupliquer (D)</button><button class="btn small danger" id="po-del">🗑 Supprimer</button></div>`;
  return h + `</div></fieldset>`;
}

function groupRow(g) {
  const n = objs().filter(o => o.g === g.id).length;
  return `<div class="pl-grp" data-g="${g.id}">
    <span class="cat-swatch" style="--cc:${g.color}"><input type="color" value="${g.color}" data-gc></span>
    <input type="text" value="${esc(g.name)}" data-gn style="flex:1;min-width:0">
    <button class="btn small secondary" data-gs title="${g.show === false ? "Afficher" : "Masquer"} ce groupe">${g.show === false ? "🙈" : "👁"}</button>
    <span class="muted" style="font-size:11px;min-width:18px;text-align:right">${n}</span>
    <button class="btn small secondary" data-gd title="Supprimer le groupe (les objets restent)">✕</button></div>`;
}

const MES_FIELDS = [
  ["doorZ", "Porte coul. : depuis la cloison"], ["doorW", "Porte coul. : largeur"], ["doorH", "Porte coul. : hauteur"],
  ["backW", "Portes arrière : largeur"], ["backH", "Portes arrière : hauteur"],
  ["wSol", "Largeur int. au sol"], ["w1m", "Largeur int. à 1 m"], ["wPlaf", "Largeur int. au plafond"],
];
function mesHTML(M) {
  const raw = P().mesures, d = mesDefaults(van());
  const tag = (set, src) => set ? `<span class="pl-unk" title="Valeur saisie ici">modifiée</span>` : `<span class="pl-ax" title="Valeur automatique">${esc(src)}</span>`;
  const reset = (on, attr) => on ? `<button class="btn small secondary" ${attr} title="Revenir à la valeur automatique">↺</button>` : "";
  const given = v => v !== null && v !== undefined;
  const wins = (raw.win || []).map((w, i) => {
    const r = M.slots[i], set = given(w.c) || given(w.y);
    return `<div class="row pl-win"><label>Fenêtre ${i + 1} (${WIN_W} × ${WIN_H}) ${r ? tag(set, r.src) : `<span class="pl-ax">pas d'indice : non dessinée</span>`}</label>
      <select data-ws="${i}">${[["left", "paroi G"], ["right", "paroi D"], ["back", "fond"]].map(([k, l]) => `<option value="${k}" ${w.s === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      <span class="pl-ax">${w.s === "back" ? "centre depuis paroi G" : "centre depuis cloison"}</span>${nIn("pw-c" + i, w.c, `placeholder="${r ? r.c : ""}" data-wc="${i}" step="5"`)}
      <span class="pl-ax">hauteur du centre</span>${nIn("pw-y" + i, w.y, `placeholder="${r ? r.y : ""}" data-wy="${i}" step="5"`)} ${reset(set, `data-w0="${i}"`)}</div>`;
  }).join("");
  const lant = M.lant.length
    ? M.lant.map(t => `<div class="row"><label>${esc(t.name || "Lanterneau")} ${t.w} × ${t.l}</label><span class="pl-ax">centre à ${fmt(t.x)} de la paroi G et ${fmt(t.z)} de la cloison (aménagement de base)</span></div>`).join("")
    : `<div class="row"><span class="pl-ax">Aucun lanterneau dans l'aménagement de base.</span></div>`;
  return `<fieldset><legend>📏 Dimensions du van</legend>
    <p class="muted" style="font-size:11px;margin-bottom:6px">Le caisson (longueur, largeur, hauteur, passages de roues) vient du Van 3D, « Caisson & carrosserie ».
    Les ouvertures et le profil des parois sont relevés sur le modèle 3D de la carrosserie ; fenêtres et lanterneau viennent de l'aménagement de base (choisi sous le titre).
    Une valeur saisie ici remplace la valeur automatique (↺ pour y revenir).</p>
    <div class="props" style="border:none;margin:0;padding:0">
    ${MES_FIELDS.map(([k, l]) => `<div class="row"><label>${esc(l)}</label>${nIn("pm-" + k, raw[k], `placeholder="${d[k]}" data-mk="${k}" step="5"`)} mm ${tag(M.set.has(k), MES_SRC[k])}
      ${reset(M.set.has(k), `data-m0="${k}"`)}</div>`).join("")}
    ${wins}
    ${lant}
    </div></fieldset>`;
}

function bindSide(o) {
  const $ = s => sideEl.querySelector(s);
  const $$ = s => sideEl.querySelectorAll(s);
  $("#pl-title").onchange = e => { P().title = e.target.value; save("plans", "Plan : titre"); };
  $("#pl-layout").onchange = e => {
    P().layout = e.target.value || null;
    save("plans", "Plan : aménagement de base"); renderSide(); draw();
  };
  $$("[data-sel]").forEach(el => el.onclick = () => {
    const x = byId(el.dataset.sel);
    if (!x) return;
    selId = x.id;
    const mode = modeOf(view, x.s);
    if (mode === "hide" || (!SYM[x.t] && mode !== "face")) setView(Object.keys(VIEWS).find(v => VIEWS[v].home === x.s) || "top");
    else { renderSide(); draw(); }
  });

  // groupes
  $("#pl-gadd").onclick = () => {
    const cols = ["#c96f2f", "#2e7d32", "#8e44ad", "#00897b", "#c0392b", "#6d4c41"];
    P().groups.push({ id: uid(), name: "Nouveau groupe", color: cols[P().groups.length % cols.length], show: true });
    save("plans", "Plan : groupe ajouté"); renderSide(); draw();
  };
  $$(".pl-grp").forEach(row => {
    const g = P().groups.find(x => x.id === row.dataset.g);
    row.querySelector("[data-gc]").oninput = e => { g.color = e.target.value; row.querySelector(".cat-swatch").style.setProperty("--cc", g.color); save("plans", "Plan : couleur du groupe"); draw(); };
    row.querySelector("[data-gc]").onchange = () => renderSide();
    row.querySelector("[data-gn]").onchange = e => { g.name = e.target.value || "Groupe"; save("plans", "Plan : groupe renommé"); renderSide(); draw(); };
    row.querySelector("[data-gs]").onclick = () => { g.show = g.show === false; save("plans", "Plan : groupe " + (g.show ? "affiché" : "masqué")); renderSide(); draw(); };
    row.querySelector("[data-gd]").onclick = () => {
      if (!confirm(`Supprimer le groupe « ${g.name} » ? Ses objets restent, sans groupe.`)) return;
      P().groups = P().groups.filter(x => x !== g);
      objs().forEach(x => { if (x.g === g.id) x.g = null; });
      save("plans", "Plan : groupe supprimé"); renderSide(); draw();
    };
  });

  // mesures
  $$("[data-mk]").forEach(inp => inp.onchange = () => {
    const k = inp.dataset.mk;
    P().mesures[k] = inp.value === "" ? null : rnd(+inp.value);
    save("plans", "Plan : dimension du van"); renderSide(); draw();
  });
  $$("[data-m0]").forEach(b => b.onclick = () => { P().mesures[b.dataset.m0] = null; save("plans", "Plan : dimension automatique"); renderSide(); draw(); });
  const win = i => { const W = P().mesures.win; while (W.length <= i) W.push({ s: "left", c: null, y: null }); return W[i]; };
  $$("[data-ws]").forEach(sel => sel.onchange = () => { const w = win(+sel.dataset.ws); w.s = sel.value; w.c = null; save("plans", "Plan : fenêtre"); renderSide(); draw(); });
  $$("[data-wc]").forEach(inp => inp.onchange = () => { win(+inp.dataset.wc).c = inp.value === "" ? null : rnd(+inp.value); save("plans", "Plan : fenêtre"); renderSide(); draw(); });
  $$("[data-wy]").forEach(inp => inp.onchange = () => { win(+inp.dataset.wy).y = inp.value === "" ? null : rnd(+inp.value); save("plans", "Plan : fenêtre"); renderSide(); draw(); });
  $$("[data-w0]").forEach(b => b.onclick = () => { const w = win(+b.dataset.w0); w.c = null; w.y = null; save("plans", "Plan : fenêtre automatique"); renderSide(); draw(); });

  // export
  $("#px-fmt").onchange = e => { expo.fmt = e.target.value; saveExpo(); };
  $("#px-ori").onchange = e => { expo.ori = e.target.value; saveExpo(); };
  $("#px-scale").onchange = e => { expo.scale = e.target.value; saveExpo(); };
  $("#px-pages").onchange = e => { expo.pages = e.target.value; saveExpo(); };
  $("#px-pdf").onclick = () => exportPDF(expo.pages === "all" ? VIEW_ORDER : [view]);
  $("#px-png").onclick = () => exportPNG(view);

  if (!o) return;
  const lbl = `Plan : ${TNAME(o.t)} modifié`;
  const live = () => { save("plans", lbl); draw(); };
  const tIn = $("#po-t");
  if (tIn) tIn.onchange = () => {
    o.t = tIn.value;
    if (o.t === "sw") { o.ctl = o.ctl || []; if (!o.color) o.color = CMD_COLORS[switches().length % CMD_COLORS.length]; }
    else if (!LIGHTS.has(o.t)) switches().forEach(s => { if (s.ctl) s.ctl = s.ctl.filter(id => id !== o.id); });
    live(); renderSide();
  };
  const bindTxt = (sel, key) => { const el = $(sel); if (el) { el.oninput = () => { o[key] = el.value; live(); }; el.onchange = () => renderSide(); } };
  bindTxt("#po-text", "text"); bindTxt("#po-label", "label"); bindTxt("#po-note", "note");
  $("#po-s").onchange = e => {
    const s = e.target.value, p = pos(o);
    // un objet qui passe du sol/plafond à une paroi garde sa place dans la longueur
    if ((o.s === "floor" || o.s === "ceiling") && s !== "floor" && s !== "ceiling") p.y = DEF_Y[o.t] || 1000;
    o.s = s; setP(o, normP(s, p, undefined, o.t));
    if (TWO_PT.has(o.t)) setP2(o, normP(s, { ...pos2(o), y: p.y }, undefined, o.t));
    save("plans", lbl); renderSide();
    if (modeOf(view, s) === "hide" || (!SYM[o.t] && modeOf(view, s) !== "face")) setView(Object.keys(VIEWS).find(v => VIEWS[v].home === s));
    else draw();
  };
  const bindPt = (pfx, getter, setter) => AX[o.s].forEach(([k]) => {
    const el = $(`#${pfx}${k}`);
    if (!el) return;
    el.oninput = () => { if (el.value === "") return; const p = getter(); p[k] = +el.value; setter(normP(o.s, p, undefined, o.t)); live(); };
    el.onchange = () => renderSide();
  });
  bindPt("po-p", () => pos(o), p => setP(o, p));
  bindPt("po-a", () => pos(o), p => setP(o, p));
  bindPt("po-b", () => pos2(o), p => setP2(o, p));
  [["#po-w", "w"], ["#po-h", "h"], ["#po-off", "off"]].forEach(([sel, k]) => {
    const el = $(sel);
    if (el) el.oninput = () => { if (el.value === "") return; o[k] = k === "off" ? rnd(+el.value) : Math.max(10, rnd(+el.value)); live(); };
  });
  const fs = $("#po-fs");
  if (fs) fs.oninput = () => { if (fs.value === "" || +fs.value <= 0) delete o.fs; else o.fs = Math.max(10, +fs.value); live(); };
  const axis = $("#po-axis");
  if (axis) axis.onchange = () => { o.axis = axis.value; o.off = 0; live(); renderSide(); };
  $("#po-g").onchange = e => { o.g = e.target.value || null; if (o.t !== "sw" && o.t !== "zone") o.color = null; live(); renderSide(); };
  $("#po-color").oninput = e => { o.color = e.target.value; live(); };
  $("#po-color").onchange = () => renderSide();
  const c0 = $("#po-color0");
  if (c0) c0.onclick = () => { o.color = null; live(); renderSide(); };
  $$("[data-ctl]").forEach(cb => cb.onchange = () => {
    o.ctl = o.ctl || [];
    const id = cb.dataset.ctl;
    if (cb.checked && !o.ctl.includes(id)) o.ctl.push(id);
    if (!cb.checked) o.ctl = o.ctl.filter(x => x !== id);
    save("plans", `Plan : commande de l'inter ${swLabel(o) || ""} modifiée`); renderSide(); draw();
  });
  const lk = $("#po-link");
  if (lk) lk.onclick = () => {
    linkFor = linkFor === o.id ? null : o.id;
    tool = "select";
    refreshBar(); renderSide(); draw();
    hint(linkFor ? "Clique les lumières que cet interrupteur allume (re-clic pour retirer) · clic sur le fond pour terminer" : "");
  };
  $("#po-dup").onclick = () => duplicateObj(o);
  $("#po-del").onclick = () => deleteObj(o);
}

// ------------------------------------------------------------------ export PDF / PNG
const PAPER = { A4: [210, 297], A3: [297, 420] };
const SCALES = [10, 15, 20, 25, 30, 40, 50, 75, 100];
const MARGIN = 10, HEAD = 17;
const RH = 5.2, CH = 4.2, NH = 3.8; // hauteurs de ligne de la légende (mm papier)

// répartit la légende en lignes (mm papier) pour une largeur donnée
function legendLayout(views, width) {
  const d = legendData(views);
  const cells = [
    ...d.syms.map(x => ({ k: "sym", t: x.t, text: `${SYM[x.t].name} ×${x.n}` })),
    ...d.groups.map(g => ({ k: "sw", color: g.color, text: g.name })),
  ];
  const cw = 47, per = Math.max(1, Math.floor(width / cw));
  const lines = [];
  d.cmds.forEach(c => lines.push({ k: "cmd", color: c.color, text: `Inter ${c.label} → ${c.lights.length ? "lumières " + c.lights.join(", ") : "aucune lumière"}` }));
  const wrap = (s, n) => { const out = []; let cur = ""; s.split(" ").forEach(w => { if ((cur + " " + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += " " + w; }); if (cur.trim()) out.push(cur.trim()); return out; };
  const nChar = Math.floor(width / 1.38);
  const notes = [];
  if (d.note) wrap(d.note, nChar).forEach(t => notes.push({ t }));
  const rows = Math.ceil(cells.length / per);
  const cmdLines = lines.map(l => ({ ...l, parts: wrap(l.text, nChar - 6) }));
  const h = 5.5 + rows * RH + cmdLines.reduce((a, l) => a + l.parts.length * CH, 0) + notes.length * NH + 2;
  return { cells, per, cw, rows, cmdLines, notes, h };
}

function legendSVG(lay, x0, y0) {
  let s = `<text x="${x0}" y="${y0 + 3.6}" font-size="3.6" font-weight="700" font-family="${FONT}" fill="${INK}">Légende</text>`;
  let y = y0 + 5.5;
  lay.cells.forEach((c, i) => {
    const cx = x0 + (i % lay.per) * lay.cw, cy = y + Math.floor(i / lay.per) * RH + 2.4;
    if (c.k === "sym") s += sym(c.t, cx + 2.4, cy, 2.1, INK, 0.3);
    else if (c.k === "zone") s += `<rect x="${cx}" y="${cy - 2}" width="5" height="4" fill="${c.color}" fill-opacity=".2" stroke="${c.color}" stroke-width=".35" stroke-dasharray="1 .6"/>`;
    else s += `<rect x="${cx}" y="${cy - 2}" width="5" height="4" rx=".8" fill="${c.color}"/>`;
    s += `<text x="${cx + 7}" y="${cy + 1.1}" font-size="3" font-family="${FONT}" fill="${INK}">${esc(c.text)}</text>`;
  });
  y += lay.rows * RH;
  lay.cmdLines.forEach(l => {
    s += line(x0, y + 1.6, x0 + 5, y + 1.6, l.color, 0.7, `stroke-dasharray="1.4 .9"`);
    l.parts.forEach((t, i) => { s += `<text x="${x0 + 7}" y="${y + 2.7 + i * CH}" font-size="3" font-family="${FONT}" fill="${INK}"${i === 0 ? ` font-weight="600"` : ""}>${esc(t)}</text>`; });
    y += l.parts.length * CH;
  });
  lay.notes.forEach(n => { s += `<text x="${x0}" y="${y + 3}" font-size="2.7" font-family="${FONT}" fill="${n.warn ? "#b5651d" : "#6b6252"}">${esc(n.t)}</text>`; y += NH; });
  return s;
}

// compose une page (mm papier) : en-tête, dessin à l'échelle, légende
function buildPage(v) {
  const bx0 = contentBox(v, PAD_PRINT);
  const cw = bx0.w, ch = bx0.h;
  const oris = expo.ori === "auto" ? ["portrait", "landscape"] : [expo.ori];
  let best = null;
  oris.forEach(ori => {
    const [a, b] = PAPER[expo.fmt] || PAPER.A4;
    const [pw, ph] = ori === "portrait" ? [a, b] : [b, a];
    const lay = legendLayout([v], pw - 2 * MARGIN);
    const aw = pw - 2 * MARGIN, ah = ph - 2 * MARGIN - HEAD - lay.h - 3;
    const nFit = Math.max(cw / aw, ch / ah);
    if (!best || nFit < best.nFit) best = { ori, pw, ph, lay, aw, ah, nFit };
  });
  let N, warn = "";
  if (expo.scale === "fit") N = Math.ceil(best.nFit);
  else {
    N = +expo.scale;
    if (N < best.nFit) {
      const n2 = SCALES.find(s => s >= best.nFit) || Math.ceil(best.nFit);
      warn = `${VIEWS[v].label} : ne tient pas au 1:${N} sur ${expo.fmt}, passée au 1:${n2}`;
      N = n2;
    }
  }
  const { pw, ph, lay, aw, ah } = best;
  const ox = MARGIN + (aw - cw / N) / 2 - bx0.u0 / N, oy = MARGIN + HEAD + (ah - ch / N) / 2 - bx0.v0 / N;
  const date = new Date().toLocaleDateString("fr-FR");
  const bar = 1000 / N;
  const bx = pw - MARGIN - bar - 2, by = MARGIN + 13;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}mm" height="${ph}mm" viewBox="0 0 ${pw} ${ph}">
    <rect width="${pw}" height="${ph}" fill="#fff"/>
    <rect x="${MARGIN - 3}" y="${MARGIN - 3}" width="${pw - 2 * MARGIN + 6}" height="${ph - 2 * MARGIN + 6}" fill="none" stroke="#b7ac9c" stroke-width=".3"/>
    <text x="${MARGIN}" y="${MARGIN + 5}" font-size="5.2" font-weight="700" font-family="${FONT}" fill="${INK}">${esc(P().title || "Plan")} · ${esc(VIEWS[v].label)}</text>
    <text x="${MARGIN}" y="${MARGIN + 9.5}" font-size="2.9" font-family="${FONT}" fill="#6b6252">VW Crafter 35 L2H1 · ${esc(VIEWS[v].desc)}${prefs.furn ? ` · meubles : ${esc(layoutName(activeLayout()))}` : ""}</text>
    <text x="${MARGIN}" y="${MARGIN + 13.3}" font-size="2.6" font-family="${FONT}" fill="#8a8175">Cotes en mm · hauteurs depuis le plancher · positions au centre des symboles</text>
    <text x="${pw - MARGIN}" y="${MARGIN + 5}" font-size="3.4" font-family="${FONT}" fill="${INK}" text-anchor="end">Échelle 1:${N} · ${expo.fmt} · ${date}</text>
    <g font-family="${FONT}" font-size="2.6" fill="${INK}">
      <rect x="${bx}" y="${by}" width="${bar / 2}" height="1.6" fill="${INK}"/><rect x="${bx + bar / 2}" y="${by}" width="${bar / 2}" height="1.6" fill="#fff" stroke="${INK}" stroke-width=".25"/>
      <text x="${bx}" y="${by - 0.8}" text-anchor="middle">0</text><text x="${bx + bar / 2}" y="${by - 0.8}" text-anchor="middle">0,5</text><text x="${bx + bar}" y="${by - 0.8}" text-anchor="middle">1 m</text>
    </g>
    <line x1="${MARGIN}" y1="${MARGIN + HEAD - 2}" x2="${pw - MARGIN}" y2="${MARGIN + HEAD - 2}" stroke="#d9d0bf" stroke-width=".3"/>
    <g transform="translate(${f1(ox * 100) / 100},${f1(oy * 100) / 100}) scale(${1 / N})">${sheet(v, { print: true })}</g>
    <line x1="${MARGIN}" y1="${ph - MARGIN - lay.h - 1}" x2="${pw - MARGIN}" y2="${ph - MARGIN - lay.h - 1}" stroke="#d9d0bf" stroke-width=".3"/>
    ${legendSVG(lay, MARGIN, ph - MARGIN - lay.h + 1)}
  </svg>`;
  return { svg, pw, ph, N, warn };
}

function rasterize(page, dpi) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const w = Math.round(page.pw / 25.4 * dpi), h = Math.round(page.ph / 25.4 * dpi);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      res(c);
    };
    img.onerror = () => rej(new Error("rendu de l'image impossible"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(page.svg);
  });
}

const fileBase = v => `plan-${(P().title || "plan").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\W+/g, "-").toLowerCase()}-${v}`;
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function exportPNG(v) {
  try {
    const page = buildPage(v);
    if (page.warn) toast("⚠️ " + page.warn);
    const c = await rasterize(page, 200);
    c.toBlob(b => { download(b, `${fileBase(v)}-1-${page.N}.png`); if (!page.warn) toast("🖼 Image exportée"); }, "image/png");
  } catch (e) { toast("❌ Export impossible : " + e.message); }
}

async function deflate(bytes) {
  const cs = new CompressionStream("deflate");
  const stream = new Blob([bytes]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// PDF minimal écrit à la main : une image par page, posée à la taille exacte du
// papier → imprimé à 100 %, l'échelle est juste. Pas de bibliothèque externe.
async function exportPDF(views) {
  toast("⏳ Préparation du PDF…");
  try {
    const pages = [], warns = [];
    for (const v of views) {
      const page = buildPage(v);
      if (page.warn) warns.push(page.warn);
      const c = await rasterize(page, 200);
      const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      const rgb = new Uint8Array(c.width * c.height * 3);
      for (let i = 0, j = 0; i < data.length; i += 4, j += 3) { rgb[j] = data[i]; rgb[j + 1] = data[i + 1]; rgb[j + 2] = data[i + 2]; }
      let img, filter = "/FlateDecode";
      if (typeof CompressionStream !== "undefined") img = await deflate(rgb);
      else { // repli : JPEG haute qualité
        const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.95));
        img = new Uint8Array(await b.arrayBuffer()); filter = "/DCTDecode";
      }
      pages.push({ w: c.width, h: c.height, pw: page.pw * 72 / 25.4, ph: page.ph * 72 / 25.4, img, filter });
    }
    const enc = new TextEncoder(), chunks = [], offs = [];
    let len = 0;
    const put = x => { const b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put(`\nendobj\n`); };
    put("%PDF-1.4\n%âãÏÓ\n");
    const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
    obj(1, () => put(`<< /Type /Catalog /Pages 2 0 R >>`));
    obj(2, () => put(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`));
    pages.forEach((p, i) => {
      const n = 3 + i * 3, pw = p.pw.toFixed(2), ph = p.ph.toFixed(2);
      const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
      obj(n, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`));
      obj(n + 1, () => put(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
      obj(n + 2, () => {
        put(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter ${p.filter} /Length ${p.img.length} >>\nstream\n`);
        put(p.img); put(`\nendstream`);
      });
    });
    const nObj = 3 + pages.length * 3;
    const xref = len;
    put(`xref\n0 ${nObj}\n0000000000 65535 f \n`);
    for (let i = 1; i < nObj; i++) put(String(offs[i]).padStart(10, "0") + " 00000 n \n");
    put(`trailer\n<< /Size ${nObj} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    download(new Blob(chunks, { type: "application/pdf" }), `${fileBase(views.length > 1 ? "6-vues" : views[0])}.pdf`);
    toast(warns.length ? "⚠️ " + warns.join(" · ") : "📄 PDF exporté");
  } catch (e) { console.error(e); toast("❌ PDF impossible : " + e.message); }
}

// pour les tests et le débogage depuis la console
export const _debug = { sheet, buildPage, legendData, legendLayout, mes, vm, toV, pos };
