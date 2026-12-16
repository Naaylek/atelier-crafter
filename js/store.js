// Store central : état + persistance localStorage + export/import + historique undo/redo.
import { VAN, DEFAULT_TASKS, DEFAULT_BUDGET, DEFAULT_ELEC, DEFAULT_EAU, VS3D_LAYOUTS, PHASES, BUDGET_CATS, DATA_REV } from "./data.js";
import { defaultPlans, ensurePlans } from "./plansdata.js";

const KEY = "atelier-crafter-v1";
let _uid = Date.now() % 100000;
export const uid = () => "u" + (_uid++).toString(36) + Math.random().toString(36).slice(2, 6);

// alignement carrosserie mesuré sur le modèle 3D (essieux ↔ passages de roues)
export const SHELL_DEFAULT = { visible: true, x: 0, y: -570, z: 1040, scale: 10, opacity: 0.3 };

const DEFAULT_NOTES = [
  "Embrayage d'origine (208 500 km) → ~1 000 €",
  "Pare-brise fissuré → faire jouer le bris de glace",
  "Porte coulissante : pas de maintien ouvert",
  "Verrouillage auto bizarre → module de confort ?",
  "VASP → changer d'assurance (MAIF)",
];

function freshState() {
  const layouts = VS3D_LAYOUTS.map((l, i) => ({
    id: "layout" + i,
    label: l.label,
    items: l.items.map(it => ({ id: uid(), rot: 0, y: null, ...it })),
    measures: [],
  }));
  layouts.push({ id: "layout-custom", label: "Mon plan définitif", items: [], measures: [] });
  const van = { ...VAN, shell: { ...SHELL_DEFAULT } };
  return {
    version: 1,
    rev: DATA_REV,
    van,
    planning: { phases: PHASES.slice(), tasks: JSON.parse(JSON.stringify(DEFAULT_TASKS)) },
    budget: { max: 5000, cats: BUDGET_CATS.slice(), items: JSON.parse(JSON.stringify(DEFAULT_BUDGET)) },
    elec: JSON.parse(JSON.stringify(DEFAULT_ELEC)),
    eau: JSON.parse(JSON.stringify(DEFAULT_EAU)),
    notes: DEFAULT_NOTES.slice(),
    customLib: [],
    layouts,
    activeLayout: 0,
    plans: defaultPlans(van),
  };
}

// migration des états créés par d'anciennes versions
function migrate(s) {
  if (!s.planning.phases) s.planning.phases = PHASES.slice();
  if (!s.budget.cats) s.budget.cats = BUDGET_CATS.slice();
  if (!s.notes) s.notes = DEFAULT_NOTES.slice();
  if (!s.customLib) s.customLib = [];
  s.layouts.forEach(l => { if (!l.measures) l.measures = []; });
  // anciens décalages carrosserie par défaut → valeur mesurée sur les essieux
  if (s.van.shell && (s.van.shell.z === 180 || s.van.shell.z === 1100)) s.van.shell.z = SHELL_DEFAULT.z;
  if (!(s.rev >= 2)) migrateRev2(s);
  if (!(s.rev >= 3)) migrateRev3(s);
  if (!(s.rev >= 4)) migrateRev4(s);
  if (!(s.rev >= 5)) migrateRev5(s);
  if (!(s.rev >= 6)) migrateRev6(s);
  if (!(s.rev >= 7)) migrateRev7(s);
  if (!(s.rev >= 8)) migrateRev8(s);
  // onglet 📐 Plans : une sauvegarde qui n'en a pas reçoit le premier plan (croquis)
  ensurePlans(s);
  return s;
}

// rev 3 — les blocs des schémas ont grandi (nom complet sur 2 lignes) :
// on réétale les positions pour qu'ils ne se recouvrent plus. Seuls x et y
// bougent ; les valeurs, les câbles et les positions dans le van ne changent pas.
function respread(list, refs) {
  const byType = {};
  refs.forEach(r => (byType[r.type] = byType[r.type] || []).push(r));
  const seen = {};
  list.forEach(n => {
    const i = (seen[n.type] = (seen[n.type] || 0) + 1) - 1;
    const ref = (byType[n.type] || [])[i];
    if (ref) { n.x = ref.x; n.y = ref.y; }
  });
}

function migrateRev3(s) {
  respread(s.elec.nodes, DEFAULT_ELEC.nodes);
  respread(s.eau.nodes, DEFAULT_EAU.nodes);
  s.rev = 3;
}

// Les migrations plus anciennes que la rev 8 tournent sur un planning qui n'a
// pas encore la phase « Découpes » (insérée en position 1) : il faut ramener le
// numéro de phase des tâches par défaut à l'ancienne numérotation.
const preRev8Phase = p => (p >= 2 ? p - 1 : p);

// rev 8 — planning remis à jour. Nouvelle phase « Découpes & ouvertures »
// AVANT l'isolation : lanterneau + 3 fenêtres + passe-toit + percements du
// plancher se font dans la tôle nue, puis on traite, on rend étanche, on isole.
// Règles : on ne touche jamais une tâche faite ; une tâche dont tu as modifié
// les notes garde tes notes ; une tâche renommée par toi n'est pas reconnue,
// donc pas touchée.
const REV8_PHASE = "Découpes & ouvertures";
// anciennes tâches à DÉPLACER dans la nouvelle phase (id, date, statut gardés)
const REV8_MOVE = {
  "Découper + poser lanterneau MaxxFan dans le toit":
    { to: "Poser le lanterneau Maxxair", oldNotes: "La découpe qui fait peur — mesurer 3 fois" },
  "Poser fenêtre(s) latérale(s) si prévu":
    { to: "Poser les 3 fenêtres (partie extérieure)", oldNotes: "" },
  "Percer + poser passe-toit câbles panneaux solaires":
    { to: "Percer le passe-toit des câbles solaires", oldNotes: "Étanchéité Sikaflex 522 !" },
};
// tâches renommées sur place, et/ou dont la note par défaut est rafraîchie
const REV8_UPDATE = {
  "Câbler régulateur MPPT → batterie (10 mm², fusible 50 A)":
    { to: "Câbler régulateur MPPT 100/50 → batterie (16 mm², fusible 60 A)", oldNotes: "" },
  "Isoler parois (laine de bois / Armaflex 25mm)":
    { to: "Isoler parois (Armaflex 19 mm)", oldNotes: "Armaflex collé sur tôle, combler les corps creux" },
  "Isoler plafond (Armaflex 25mm)":
    { to: "Isoler plafond (Armaflex 19 mm)", oldNotes: "" },
  "Rideaux / occultants cabine et fenêtres":
    { to: "Rideaux / occultants cabine + 3 fenêtres", oldNotes: "" },
  "Poser plancher contreplaqué 15mm vissé": { oldNotes: "" },
  "Fixer 3 panneaux solaires sur le toit (rails + colle)":
    { oldNotes: "Grand côté en travers · 2010 mm pour 2065 mm dispo : mesurer avant de coller" },
  "Installer chauffage Webasto : piquage réservoir, échappement, silencieux":
    { oldNotes: "Homologué ECE R10/R122 → accepté en VASP. Faire poser si doute sur le piquage" },
  "Installer le gaz : caisson ventilé, détendeur 28 mbar, lyre INOX":
    { oldNotes: "Grille d'aération vers l'extérieur · NF EN 1949 et NF EN 721 · test à l'eau savonneuse" },
};
const REV8_HAB_NEW = "Poser les cadres intérieurs des 3 fenêtres + l'habillage du lanterneau";

function migrateRev8(s) {
  const P = s.planning;
  const def = name => DEFAULT_TASKS.find(t => t.name === name);
  const notDone = t => t.status !== "done";
  const sameNotes = (t, old) => (t.notes || "") === (old || "");

  // 1. insérer la phase juste avant l'isolation (une seule fois)
  let cut = P.phases.findIndex(n => n.includes(REV8_PHASE));
  if (cut < 0) {
    const iso = P.phases.findIndex(n => /isolation/i.test(n));
    cut = iso >= 0 ? iso : Math.min(1, P.phases.length);
    P.phases.splice(cut, 0, cut + " · " + REV8_PHASE);
    P.tasks.forEach(t => { if (t.phase >= cut) t.phase++; });
    // renuméroter les noms de phase qui commencent par « N · »
    P.phases = P.phases.map((n, i) => n.replace(/^\d+\s*·\s*/, i + " · "));
  }
  const hab = P.phases.findIndex(n => /habillage/i.test(n));

  // 2. déplacer les anciennes tâches de découpe dans la nouvelle phase
  P.tasks.forEach(t => {
    const m = REV8_MOVE[t.name];
    if (!m || !notDone(t)) return;
    const d = def(m.to);
    t.name = m.to; t.phase = cut;
    if (sameNotes(t, m.oldNotes)) { t.notes = d.notes; t.dur = d.dur; }
  });

  // 3. renommages et notes rafraîchies
  P.tasks.forEach(t => {
    const u = REV8_UPDATE[t.name];
    if (!u || !notDone(t)) return;
    const d = def(u.to || t.name);
    if (u.to) t.name = u.to;
    if (d && sameNotes(t, u.oldNotes)) t.notes = d.notes;
  });

  // 4. ajouter ce qui manque (phase découpes + cadres intérieurs à l'habillage).
  //    Une ancienne tâche déjà FAITE n'a pas été déplacée : sa remplaçante
  //    ne doit pas être ajoutée, sinon elle apparaîtrait en double.
  const have = new Set(P.tasks.map(t => t.name));
  P.tasks.forEach(t => { if (REV8_MOVE[t.name] && !notDone(t)) have.add(REV8_MOVE[t.name].to); });
  const cutPhase = DEFAULT_TASKS.filter(t => t.phase === 1);
  cutPhase.forEach(d => {
    if (!have.has(d.name)) P.tasks.push({ ...JSON.parse(JSON.stringify(d)), id: uid(), phase: cut });
  });
  if (hab >= 0 && !have.has(REV8_HAB_NEW)) {
    P.tasks.push({ ...JSON.parse(JSON.stringify(def(REV8_HAB_NEW))), id: uid(), phase: hab, _after: "Habiller plafond" });
  }

  // 5. remettre de l'ordre : tri par phase (stable). Dans la phase découpes,
  //    ordre logique du chantier ; ailleurs, l'ordre existant est conservé.
  const canon = cutPhase.map(t => t.name);
  const pos = new Map(P.tasks.map((t, i) => [t, i]));
  const key = t => {
    if (t.phase === cut) {
      const c = canon.indexOf(t.name);
      return c >= 0 ? c : 1000 + pos.get(t);
    }
    if (t._after) {
      const ref = P.tasks.find(x => x.name === t._after && x.phase === t.phase);
      return ref ? pos.get(ref) + 0.5 : pos.get(t);
    }
    return pos.get(t);
  };
  P.tasks = P.tasks
    .map(t => [t, t.phase, key(t)])
    .sort((a, b) => (a[1] - b[1]) || (a[2] - b[2]))
    .map(([t]) => { delete t._after; return t; });

  s.rev = 8;
}

// rev 7 — le B2B repasse à 30 A, pleine capacité, sans bridage. La charge
// cumulée monte à ~66 A (0,22 C) : assumé, très loin des 200 A du BMS.
function migrateRev7(s) {
  const B = s.budget;
  B.items = B.items.filter(it =>
    !(it.name === "Fusibles de ligne B2B 50 A ×2 + porte-fusibles" && it.status !== "done"));
  const have = new Set(B.items.map(it => it.name));
  DEFAULT_BUDGET
    .filter(b => b.cat === "Électricité" && !have.has(b.name))
    .forEach(b => B.items.push({ ...JSON.parse(JSON.stringify(b)), id: uid() }));
  // le B2B garde son nom : on rafraîchit sa note (plus de bridage)
  const refB = DEFAULT_BUDGET.find(b => b.name.startsWith("Chargeur B2B Victron"));
  const mienB = B.items.find(it => it.name === refB.name);
  if (refB && mienB && mienB.status !== "done") mienB.notes = refB.notes;

  s.elec = JSON.parse(JSON.stringify(DEFAULT_ELEC));

  const refT = DEFAULT_TASKS.find(t => t.name === "Installer chargeur booster B2B sur alternateur");
  const mienT = s.planning.tasks.find(t => t.name === refT.name);
  if (refT && mienT && mienT.status !== "done") mienT.notes = refT.notes;
  s.rev = 7;
}

// rev 6 — le 3e panneau solaire est acté (600 W) : MPPT 100/50 à la place du
// 100/30, B2B bridé à 20 A, et le soleil d'hiver distingué de celui d'été.
const REV6_DROP = [
  "Panneau solaire 200W identiques ×2 (ex: ExtraSUN Noir)",
  "Rails + pattes + Sikaflex 252 (fixation panneaux)",
  "Régulateur MPPT Victron SmartSolar 100/30",
  "Câble MPPT → batterie 10 mm² + fusible 50 A",
];
const REV6_TASKS = {
  "Fixer 2 panneaux solaires sur le toit (rails + colle)":
    "Fixer 3 panneaux solaires sur le toit (rails + colle)",
};

function migrateRev6(s) {
  const B = s.budget;
  B.items = B.items.filter(it => !(REV6_DROP.includes(it.name) && it.status !== "done"));
  const have = new Set(B.items.map(it => it.name));
  DEFAULT_BUDGET
    .filter(b => b.cat === "Électricité" && !have.has(b.name))
    .forEach(b => B.items.push({ ...JSON.parse(JSON.stringify(b)), id: uid() }));
  // le B2B garde son nom mais doit maintenant être bridé : on rafraîchit sa note
  const ref = DEFAULT_BUDGET.find(b => b.name.startsWith("Chargeur B2B Victron"));
  const mien = B.items.find(it => it.name === ref.name);
  if (ref && mien && mien.status !== "done") mien.notes = ref.notes;

  // schéma élec redéfini (3e panneau, MPPT 100/50, B2B à 20 A)
  s.elec = JSON.parse(JSON.stringify(DEFAULT_ELEC));

  s.planning.tasks.forEach(t => {
    if (t.status !== "done" && REV6_TASKS[t.name]) t.name = REV6_TASKS[t.name];
  });
  s.rev = 6;
}

// rev 5 — dossier électrique définitif (oct. 2026) : cuisson repassée au GAZ,
// onduleur 2200 W → 500 W, bilan conso recalculé été / hiver.
// Les lignes de budget déjà cochées « acheté » et les tâches faites sont gardées.
const REV5_DROP = [
  "Onduleur pur sinus 2000-2200 W isolation galvanique",
  "Câble batterie → onduleur 95 mm² (2 × 1,5 m) + cosses serties",
  "Fusible ANL 250 A + porte-fusible (batterie → onduleur)",
  "Coupe-circuit général 300 A",
  "Panneau solaire rigide 200W",
  "Régulateur MPPT Victron SmartSolar 100/30",
  "Câble solaire 6 mm² (10 m) + connecteurs MC4",
  "Plaque induction Brunner 2 foyers 2000 W",
];
const REV5_TASKS = {
  "Câbler onduleur (95 mm² + fusible ANL 250 A au ras du +)":
    "Câbler onduleur 500 W (16 mm² + fusible 60 A au ras du +)",
  "Poser plaque induction + son circuit 230V":
    "Poser plaque gaz 2 feux + découpe du plan de travail",
  "Monter dossier VASP (plans, attestation élec)":
    "Monter dossier VASP (plans, attestations élec ET gaz)",
};
const REV5_NEW_TASKS = [
  "Installer le gaz : caisson ventilé, détendeur 28 mbar, lyre INOX",
  "Poser le détecteur de gaz",
];

function migrateRev5(s) {
  const B = s.budget;
  if (!B.cats.includes("Gaz")) {
    const at = B.cats.indexOf("Chauffage");
    B.cats.splice(at >= 0 ? at + 1 : B.cats.length, 0, "Gaz");
  }
  B.items = B.items.filter(it => !(REV5_DROP.includes(it.name) && it.status !== "done"));
  const have = new Set(B.items.map(it => it.name));
  DEFAULT_BUDGET
    .filter(b => ["Électricité", "Gaz", "Cuisine"].includes(b.cat) && !have.has(b.name))
    .forEach(b => B.items.push({ ...JSON.parse(JSON.stringify(b)), id: uid() }));

  // le schéma élec est entièrement redéfini par le dossier
  s.elec = JSON.parse(JSON.stringify(DEFAULT_ELEC));

  const P = s.planning;
  P.tasks.forEach(t => {
    if (t.status !== "done" && REV5_TASKS[t.name]) t.name = REV5_TASKS[t.name];
  });
  const names = new Set(P.tasks.map(t => t.name));
  DEFAULT_TASKS
    .filter(t => REV5_NEW_TASKS.includes(t.name) && !names.has(t.name))
    .forEach(t => P.tasks.push({ ...JSON.parse(JSON.stringify(t)), id: uid(), phase: preRev8Phase(t.phase) }));

  s.rev = 5;
}

// rev 4 — les éléments du circuit d'eau n'avaient pas de place définie dans le
// van : sans elle, la longueur des tuyaux ne peut pas se calculer. On ne
// remplit que ceux qui n'en ont jamais eu, pour ne rien déplacer.
function migrateRev4(s) {
  const byType = {};
  DEFAULT_EAU.nodes.forEach(r => (byType[r.type] = byType[r.type] || []).push(r));
  const seen = {};
  s.eau.nodes.forEach(n => {
    const i = (seen[n.type] = (seen[n.type] || 0) + 1) - 1;
    const ref = (byType[n.type] || [])[i];
    if (ref && n.vz === undefined) { n.vz = ref.vz; n.vx = ref.vx; }
  });
  s.rev = 4;
}

// rev 2 — refonte électricité : batterie 300Ah, onduleur 2200W, chauffage
// Webasto, chauffe-eau 12V, plaque induction à la place du gaz.
// Tout ce qui est déjà coché « acheté » est conservé tel quel.
const REV2_DROP = [
  "Batterie LiFePO4 100Ah 12V", "Panneau solaire rigide 200W",
  "Régulateur MPPT Victron 100/30", "Chargeur B2B 12V 30A (Renogy/Victron)",
  "Convertisseur pur sinus 1000W", "Boîte 12 fusibles + bornier masse",
  "Câble 16mm² rouge/noir (au mètre)", "Câble 2.5/4/6mm² + gaines",
  "Fusibles, porte-fusibles, cosses, manchons", "Coupe-circuit + shunt/moniteur batterie",
  "Passe-toit étanche + Sikaflex 522", "Spots LED 12V ×6 + variateur",
  "Prises USB-C / allume-cigare ×3", "Interrupteurs 12V",
  "Plaque gaz 2 feux + bouteille 2.75kg + détendeur + lyre",
  "Vanne + caisson gaz ventilé (VASP)",
  "Frigo compression 12V (Alpicool CF35 ou tiroir)",
];
// anciens libellés de tâches → nouveaux (seulement si la tâche est encore à faire)
const REV2_TASKS = {
  "Installer batterie auxiliaire + coupe-circuit": "Installer batterie 300Ah + coupe-circuit 300 A + SmartShunt",
  "Câbler régulateur MPPT → batterie (fusibles)": "Câbler régulateur MPPT → batterie (10 mm², fusible 50 A)",
  "Poser boîte à fusibles 12V + bornier de masse": "Poser boîte à fusibles 12V + borniers + / −",
  "Câbler convertisseur 230V + prise": "Câbler onduleur (95 mm² + fusible ANL 250 A au ras du +)",
  "Installer gaz : bouteille, détendeur, vanne, test savon": "Poser plaque induction + son circuit 230V",
  "Monter dossier VASP (plans, attestation gaz/élec)": "Monter dossier VASP (plans, attestation élec)",
};

function migrateRev2(s) {
  const B = s.budget;
  // "Eau & gaz" n'a plus de gaz
  if (B.cats.includes("Eau & gaz")) {
    B.cats = B.cats.map(c => (c === "Eau & gaz" ? "Eau" : c));
    B.items.forEach(it => { if (it.cat === "Eau & gaz") it.cat = "Eau"; });
  }
  if (!B.cats.includes("Chauffage")) {
    const at = B.cats.indexOf("Électricité");
    B.cats.splice(at >= 0 ? at + 1 : B.cats.length, 0, "Chauffage");
  }
  // on ne jette que les lignes jamais achetées
  B.items = B.items.filter(it => !(REV2_DROP.includes(it.name) && it.status !== "done"));
  const have = new Set(B.items.map(it => it.name));
  DEFAULT_BUDGET
    .filter(b => ["Électricité", "Chauffage", "Eau", "Cuisine"].includes(b.cat) && !have.has(b.name))
    .forEach(b => B.items.push({ ...JSON.parse(JSON.stringify(b)), id: uid() }));

  // schéma élec entièrement remplacé (il était pré-rempli par défaut)
  s.elec = JSON.parse(JSON.stringify(DEFAULT_ELEC));

  // planning : les quelques lignes devenues fausses
  const P = s.planning;
  const iGaz = P.phases.findIndex(p => p === "5 · Eau & gaz");
  if (iGaz >= 0) P.phases[iGaz] = "5 · Eau & chauffage";
  P.tasks.forEach(t => {
    if (t.status !== "done" && REV2_TASKS[t.name]) t.name = REV2_TASKS[t.name];
  });
  const names = new Set(P.tasks.map(t => t.name));
  DEFAULT_TASKS
    .filter(t => !names.has(t.name) && [
      "Poser différentiel 30 mA + prise 230V intérieure",
      "Installer chauffe-eau 12V Elgena + câble 6 mm² / fusible 25 A",
      "Installer chauffage Webasto : piquage réservoir, échappement, silencieux",
    ].includes(t.name))
    .forEach(t => P.tasks.push({ ...JSON.parse(JSON.stringify(t)), id: uid(), phase: preRev8Phase(t.phase) }));

  s.rev = 2;
}

export let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.version === 1) return migrate(s);
    }
  } catch (e) { console.warn("load failed", e); }
  return freshState();
}

// ---------------- historique (undo / redo) ----------------
const HISTORY_MAX = 100;
let history = [{ label: "État initial", time: Date.now(), snap: JSON.stringify(state) }];
let hPointer = 0;

export const canUndo = () => hPointer > 0;
export const canRedo = () => hPointer < history.length - 1;
export const getHistory = () => history.map((h, i) => ({ label: h.label, time: h.time, current: i === hPointer, i }));

function pushHistory(label) {
  const snap = JSON.stringify(state);
  if (snap === history[hPointer].snap) return;
  history = history.slice(0, hPointer + 1);
  const last = history[history.length - 1];
  // regroupe les modifications rapprochées de même nature (sliders, saisie…)
  if (last.label === label && Date.now() - last.time < 800) {
    last.snap = snap; last.time = Date.now();
  } else {
    history.push({ label, time: Date.now(), snap });
    if (history.length > HISTORY_MAX) history.shift();
  }
  hPointer = history.length - 1;
}

function applySnapshot(i) {
  hPointer = Math.max(0, Math.min(history.length - 1, i));
  state = migrate(JSON.parse(history[hPointer].snap));
  persist();
  window.dispatchEvent(new CustomEvent("history-restored"));
}

export function undo() { if (canUndo()) { applySnapshot(hPointer - 1); toast("↩️ " + history[hPointer + 1].label + " annulé"); } }
export function redo() { if (canRedo()) { applySnapshot(hPointer + 1); toast("↪️ Rétabli : " + history[hPointer].label); } }
export function jumpTo(i) { applySnapshot(i); toast("🕘 Retour à : " + history[hPointer].label); }

// ---------------- sauvegarde ----------------
const LABELS = {
  planning: "Planning modifié", budget: "Budget modifié", elec: "Schéma élec modifié",
  eau: "Circuit d'eau modifié", van: "Aménagement 3D modifié", plans: "Plan modifié", notes: "Notes modifiées", "": "Modification",
};

let saveTimer = null;
export function save(section = "", label = "") {
  pushHistory(label || LABELS[section] || LABELS[""]);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 250);
  window.dispatchEvent(new CustomEvent("store-changed", { detail: section }));
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { console.error("save failed", e); toast("⚠️ Sauvegarde impossible : " + e.message); }
}

// Remplace tout l'état (utilisé par la synchro) sans perdre l'historique undo.
export function setState(newState) {
  state = migrate(newState);
  persist();
  pushHistory("Données récupérées en ligne");
  window.dispatchEvent(new CustomEvent("history-restored"));
}

export function resetAll() {
  if (!confirm("Tout réinitialiser aux valeurs par défaut ? Tes données actuelles seront perdues (exporte-les avant si besoin).")) return;
  state = freshState();
  localStorage.setItem(KEY, JSON.stringify(state));
  location.reload();
}

export function exportJSON() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  const d = new Date().toISOString().slice(0, 10);
  a.download = `atelier-crafter-${d}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("💾 Données exportées");
}

export function importJSON(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const s = JSON.parse(r.result);
      if (!s || s.version !== 1) throw new Error("format inconnu");
      state = migrate(s);
      localStorage.setItem(KEY, JSON.stringify(state));
      location.reload();
    } catch (e) { toast("❌ Import impossible : " + e.message); }
  };
  r.readAsText(file);
}

export function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2500);
}

export const fmt = (n, dec = 0) =>
  (Math.round(n * 10 ** dec) / 10 ** dec).toLocaleString("fr-FR", { maximumFractionDigits: dec });
export const eur = n => fmt(n, 2).replace(/[,.]00$/, "") + " €";
