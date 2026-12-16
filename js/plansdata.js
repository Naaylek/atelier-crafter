// Données par défaut de l'onglet 📐 Plans : dimensions du van (modèle 3D) et premier plan
// (le croquis éclairage + prises du 16/12/2026). Aucun import : store.js s'en sert
// pour créer ou migrer l'état, plans.js pour l'éditeur.
//
// Repère des plans, en mm :
//   X = distance à la paroi GAUCHE (côté conducteur), 0 → largeur
//   Y = hauteur depuis le plancher, 0 → hauteur
//   Z = distance à la CLOISON cabine, 0 → longueur
// Les dimensions du caisson viennent toujours de state.van (onglet Van 3D).

let _n = 0;
const pid = () => "p" + Date.now().toString(36) + (_n++).toString(36) + Math.random().toString(36).slice(2, 5);
const r10 = v => Math.round(v / 10) * 10;

// Fenêtres posées par Van Life School (devis 202611-93) : 1 latérale gauche et
// 2 sur les portes arrière, 457 × 382 mm. Lanterneau 400 × 400 mm.
export const WIN_W = 457, WIN_H = 382;

// Relevés sur le modèle 3D de la carrosserie (assets/crafter.glb), en mm, dans le
// repère du modèle AVANT le décalage « shell » réglé dans Caisson & carrosserie :
// hauteur du modèle = Y monde − shell.y, longueur = Z monde − shell.z.
//  - door : panneau extérieur de la porte coulissante (bord avant, bord arrière, haut) ;
//  - back : panneau extérieur des portes arrière (demi-largeur, haut) ;
//  - prof : demi-largeur extérieure de la caisse selon la hauteur (médiane de
//    5 coupes entre les passages de roues et la cloison). Sert au profil des parois.
// L'ouverture réelle est plus petite que le panneau : le cadre recouvre ≈ 100 mm
// de chaque côté de la porte coulissante et ≈ 60 mm autour des portes arrière.
export const GLB = {
  door: { front: 518, rear: -940, top: 2210, lap: 100, lapTop: 70 },
  back: { halfW: 840, top: 2250, lap: 60 },
  prof: [[620, 982], [920, 981], [1220, 980], [1320, 977], [1420, 964], [1520, 954], [1620, 946],
    [1720, 935], [1820, 921], [1920, 908], [2020, 892], [2120, 874], [2220, 866], [2270, 851], [2320, 807]],
};
const SHELL0 = { y: -570, z: 1040 };   // = SHELL_DEFAULT de data.js, si le van n'a pas de shell

function profAt(h) {
  const P = GLB.prof;
  if (h <= P[0][0]) return P[0][1];
  for (let i = 1; i < P.length; i++) {
    if (h <= P[i][0]) { const [h0, a] = P[i - 1], [h1, b] = P[i]; return a + (b - a) * (h - h0) / (h1 - h0); }
  }
  return P[P.length - 1][1];
}

// Réglages du plan : null = valeur automatique (data.js ou modèle 3D), un nombre =
// valeur saisie par Kélyan. Les fenêtres : c (centre le long de la paroi) et y
// (hauteur du centre) ; null = repris de l'aménagement du Van 3D s'il y en a un.
export function emptyMesures() {
  return {
    doorZ: null, doorW: null, doorH: null,   // porte coulissante
    backW: null, backH: null,                // ouverture des portes arrière
    wSol: null, w1m: null, wPlaf: null,      // largeur intérieure (les parois rentrent vers le haut)
    win: [{ s: "left", c: null, y: null }, { s: "back", c: null, y: null }, { s: "back", c: null, y: null }],
  };
}

// Valeurs automatiques et leur source.
export const MES_SRC = {
  doorZ: "modèle 3D", doorW: "modèle 3D", doorH: "modèle 3D",
  backW: "modèle 3D", backH: "modèle 3D",
  wSol: "caisson (data.js)", w1m: "modèle 3D", wPlaf: "modèle 3D",
};
export function mesDefaults(van) {
  const { L, W, H } = van;
  const sh = { ...SHELL0, ...(van.shell || {}) };
  const D = GLB.door, B = GLB.back;
  // porte : bord avant du panneau, compté depuis la cloison (Z = L/2 − z monde)
  const pz0 = L / 2 - (D.front + sh.z), pz1 = L / 2 - (D.rear + sh.z);
  const floor = -sh.y;                      // hauteur du plancher dans le modèle
  const ref = profAt(floor + 300);          // paroi droite, bas de caisse
  const wAt = y => r10(W - 2 * (ref - profAt(floor + y)));
  return {
    doorZ: Math.max(0, r10(pz0 + D.lap)),
    doorW: r10(pz1 - pz0 - 2 * D.lap),
    doorH: Math.min(H, r10(D.top - floor - D.lapTop)),
    backW: Math.min(W, r10(2 * (B.halfW - B.lap))),
    backH: Math.min(H, r10(B.top - floor - B.lap)),
    wSol: W, w1m: wAt(Math.min(1000, H - 1)), wPlaf: wAt(H),
  };
}

// Valeurs effectives. auto.win = fenêtres trouvées dans l'aménagement du Van 3D
// ({s, c, y} par emplacement), auto.lant = lanterneaux. Une fenêtre sans indice
// ni saisie n'est pas dessinée.
export function resolveMes(van, M, auto = {}) {
  const d = mesDefaults(van);
  const out = { set: new Set(), lant: auto.lant || [] };
  Object.keys(MES_SRC).forEach(k => {
    const v = M[k];
    if (v === null || v === undefined || v === "" || isNaN(+v)) out[k] = d[k];
    else { out[k] = +v; out.set.add(k); }
  });
  const aw = auto.win || [];
  out.slots = (M.win || []).map((w, i) => {
    const a = aw[i] && aw[i].s === (w.s || "left") ? aw[i] : null;
    const c = w.c !== null && w.c !== undefined ? +w.c : a ? a.c : null;
    const y = w.y !== null && w.y !== undefined ? +w.y : a ? a.y : null;
    if (c === null) return null;
    return { s: w.s || "left", c, y: y === null ? Math.min(1150, van.H - WIN_H / 2 - 60) : y, w: WIN_W, h: WIN_H, src: w.c !== null && w.c !== undefined ? "saisie" : a.src };
  });
  out.win = out.slots.filter(Boolean);
  return out;
}

export const DEFAULT_GROUPS = () => [
  { id: "g-light", name: "Éclairage", color: "#c98a12", show: true },
  { id: "g-plug", name: "Prises & USB", color: "#2456a6", show: true },
  { id: "g-zone", name: "Zones techniques", color: "#6b6252", show: true },
];

// Premier plan : le croquis à main levée du 16/12/2026, repris au plus juste.
// Les positions sont lues en proportion de la feuille (le croquis n'est pas à
// l'échelle), puis arrondies à 10 mm. Les hauteurs ne figurent pas sur un croquis
// vu de dessus : valeurs d'usage, à valider (notées sur chaque objet).
export function defaultPlans(van) {
  const { L, W } = van;
  const o = (t, s, x, y, z, extra = {}) => ({
    id: pid(), t, s, x: r10(x), y: r10(y), z: r10(z), w: 100, h: 100,
    label: "", text: "", g: null, color: null, note: "", ...extra,
  });
  const HN = "Hauteur indicative, à valider.";
  const l1 = o("light", "ceiling", W / 2, 0, L * 0.78, { label: "1", g: "g-light" });
  const l2 = o("light", "ceiling", W / 2, 0, L * 0.47, { label: "2", g: "g-light" });
  const l3 = o("light", "ceiling", W * 0.11, 0, L * 0.25, { label: "3", g: "g-light" });
  const l4 = o("light", "ceiling", W * 0.64, 0, L * 0.06, { label: "4", g: "g-light" });
  const l5 = o("hold", "left", 0, 400, L - 100, { label: "5", g: "g-light", note: "Soute, coin arrière gauche. " + HN });
  const l6 = o("hold", "right", W, 400, L - 100, { label: "6", g: "g-light", note: "Soute, coin arrière droit. " + HN });
  const sw = (s, x, z, ctl, color, extra) => o("sw", s, x, 1100, z, { w: 70, h: 70, ctl, color, note: HN, ...extra });
  const plug = (t, s, x, y, z, note = HN) => o(t, s, x, y, z, { w: 80, h: 80, g: "g-plug", note });
  const objects = [
    l1, l2, l3, l4, l5, l6,
    sw("left", 0, L * 0.38, [l1.id, l2.id], "#c0392b"),
    sw("front", W * 0.81, 0, [l3.id, l4.id], "#2e7d32",
      { note: "Croquis : près de la porte coulissante, ≈ 30 cm derrière la cloison. " + HN }),
    sw("left", 0, L - 280, [l5.id, l6.id], "#8e44ad",
      { note: "* Allumage à l'ouverture des portes arrière ? " + HN }),
    plug("p230", "left", 0, 300, L * 0.45),
    plug("p230", "right", W, 300, L * 0.51),
    plug("usb", "front", W * 0.53, 300, 0, "Groupe avant USB + 12 V + 230 V. " + HN),
    plug("p12", "front", W * 0.47, 300, 0, "Groupe avant USB + 12 V + 230 V. " + HN),
    plug("p230", "front", W * 0.41, 300, 0, "Groupe avant USB + 12 V + 230 V. " + HN),
    plug("usb", "left", 0, 800, L - 480, "Près du lit. Hauteur à caler sur le matelas."),
    plug("usb", "left", 0, 800, L * 0.70, "Près du lit. Hauteur à caler sur le matelas."),
    o("zone", "floor", W * 0.86, 0, L * 0.735, { w: r10(W * 0.28), h: r10(L * 0.33), text: "Eau", color: "#4d94cc", g: "g-zone" }),
    o("zone", "floor", W * 0.16, 0, L * 0.06, { w: r10(W * 0.32), h: r10(L * 0.12), text: "Élec", color: "#e6a23c", g: "g-zone" }),
    o("text", "floor", W * 0.27, 0, L * 0.93, { w: 0, h: 0, fs: 70, text: "* allumage\nà l'ouverture ?" }),
  ];
  return {
    rev: 1,
    title: "Éclairage & prises",
    note: "Repris du croquis à main levée du 16/12/2026 : positions approximatives, hauteurs à définir avec Van Life School.",
    layout: null,   // id de l'aménagement du Van 3D utilisé ; null = l'aménagement actif
    mesures: emptyMesures(),
    groups: DEFAULT_GROUPS(),
    objects,
  };
}

// Complète un état « plans » ancien ou partiel sans rien écraser.
export function ensurePlans(s) {
  if (!s.plans || typeof s.plans !== "object") { s.plans = defaultPlans(s.van); return; }
  const P = s.plans;
  if (!Array.isArray(P.objects)) P.objects = [];
  if (!Array.isArray(P.groups)) P.groups = [];
  if (typeof P.title !== "string") P.title = "Plan";
  if (typeof P.note !== "string") P.note = "";
  if (!("layout" in P)) P.layout = null;
  const def = emptyMesures();
  if (!P.mesures || typeof P.mesures !== "object") P.mesures = def;
  Object.keys(def).forEach(k => { if (!(k in P.mesures)) P.mesures[k] = def[k]; });
  if (!Array.isArray(P.mesures.win)) P.mesures.win = def.win;
}
