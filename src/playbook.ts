// Build your own playbook: personnel groupings, formations, and a library of pass and run concepts, each with
// when to call it and its progression (for a run, the back's read). The pass concepts are Beat the coverage's,
// drawn the same way; the runs are the common NFL schemes. A play is a concept (or a blank sheet) placed in a
// formation, with its paths moved to where each player lines up. Pure functions, no React or DOM access.
//
// Coordinates are in yards, as in coverage.ts: x across the field from the ball (negative is the offense's
// left), y downfield from the line of scrimmage.

import {
  PLAYER_IDS, type Motion, type Path, type PathKind, type PersonnelId, type Play, type PlaybookFormationId, type PlayerId,
} from "@situational-football/schemas";
import { CONCEPT_IDS, CONCEPTS, COVERAGES, COVERAGE_IDS, MATCHUPS, type ConceptId, type CoverageId, type Point } from "./coverage";

export type { Motion, Path, PathKind, PersonnelId, Play, PlaybookFormationId, PlayerId };

/** The five skill players; which are receivers, tight ends or backs depends on the personnel. */
export type SkillId = "X" | "H" | "Y" | "Z" | "RB";
export type Role = "WR" | "TE" | "FB" | "RB";

export interface Personnel {
  name: string;
  /** What's on the field, in words. */
  summary: string;
  roles: Readonly<Record<SkillId, Role>>;
}

export const PERSONNEL: Readonly<Record<PersonnelId, Personnel>> = {
  "10": { name: "10 personnel", summary: "1 back, no tight end, 4 receivers", roles: { X: "WR", H: "WR", Y: "WR", Z: "WR", RB: "RB" } },
  "11": { name: "11 personnel", summary: "1 back, 1 tight end, 3 receivers", roles: { X: "WR", H: "WR", Y: "TE", Z: "WR", RB: "RB" } },
  "12": { name: "12 personnel", summary: "1 back, 2 tight ends, 2 receivers", roles: { X: "WR", H: "TE", Y: "TE", Z: "WR", RB: "RB" } },
  "21": { name: "21 personnel", summary: "2 backs (a fullback), 1 tight end, 2 receivers", roles: { X: "WR", H: "FB", Y: "TE", Z: "WR", RB: "RB" } },
  "22": { name: "22 personnel", summary: "2 backs, 2 tight ends, 1 receiver", roles: { X: "TE", H: "FB", Y: "TE", Z: "WR", RB: "RB" } },
};

/** Where the five linemen line up. They don't move between formations. */
export const LINE_SPOTS: Readonly<Record<"LT" | "LG" | "C" | "RG" | "RT", Point>> = {
  LT: [-4, 0], LG: [-2, 0], C: [0, 0], RG: [2, 0], RT: [4, 0],
};

export interface Formation {
  name: string;
  /** As called in the huddle and written in a play's name; "{side}" is its strength, Right or Left (flipped). */
  call: string;
  /** The groupings it suits. */
  personnel: readonly PersonnelId[];
  qb: Point;
  spots: Readonly<Record<SkillId, Point>>;
}

/**
 * Off the line: a clear step behind the line of scrimmage, so it can't be mistaken for on it. Every formation
 * has seven on the line, the five linemen and the two end men; with a tight end on the line, the receiver on
 * his side is off it (the flanker), or the tight end would be covered up and ineligible.
 */
const OFF = -1.8;

export const PLAYBOOK_FORMATIONS: Readonly<Record<PlaybookFormationId, Formation>> = {
  "gun-doubles": {
    name: "Shotgun Doubles", call: "Gun Doubles", personnel: ["10", "11", "12"], qb: [0, -5],
    spots: { X: [-21, 0], H: [-13, OFF], Y: [13, OFF], Z: [21, 0], RB: [2, -5] },
  },
  "gun-trips": {
    name: "Shotgun Trips Right", call: "Gun Trips {side}", personnel: ["10", "11"], qb: [0, -5],
    spots: { X: [-21, 0], H: [9, OFF], Y: [15, OFF], Z: [22, 0], RB: [-2, -5] },
  },
  "gun-bunch": {
    name: "Shotgun Bunch Right", call: "Gun Bunch {side}", personnel: ["10", "11"], qb: [0, -5],
    spots: { X: [-21, 0], Y: [10.5, OFF], Z: [12, 0], H: [13.5, OFF], RB: [-2, -5] },
  },
  "gun-trey": {
    name: "Shotgun Trey Right", call: "Gun Trey {side}", personnel: ["11", "12"], qb: [0, -5],
    spots: { X: [-21, 0], Y: [6, 0], H: [13, OFF], Z: [21, OFF], RB: [-2, -5] },
  },
  "gun-empty": {
    name: "Shotgun Empty", call: "Gun Empty", personnel: ["10", "11"], qb: [0, -5],
    spots: { X: [-21, 0], RB: [-13, OFF], H: [9, OFF], Y: [15, OFF], Z: [22, 0] },
  },
  pistol: {
    name: "Pistol", call: "Pistol {side}", personnel: ["11", "12"], qb: [0, -4],
    spots: { X: [-21, 0], H: [-13, OFF], Y: [6, 0], Z: [21, OFF], RB: [0, -7] },
  },
  singleback: {
    name: "Singleback", call: "Singleback {side}", personnel: ["11", "12"], qb: [0, -2.3],
    spots: { X: [-21, 0], H: [-13, OFF], Y: [6, 0], Z: [21, OFF], RB: [0, -7] },
  },
  ace: {
    name: "Ace (twin tight ends)", call: "Ace", personnel: ["12"], qb: [0, -2.3],
    spots: { X: [-21, OFF], H: [-6, 0], Y: [6, 0], Z: [21, OFF], RB: [0, -7] },
  },
  wing: {
    name: "Wing Right", call: "Wing {side}", personnel: ["12"], qb: [0, -2.3],
    spots: { X: [-21, 0], Y: [6, 0], H: [8, OFF], Z: [21, OFF], RB: [0, -7] },
  },
  "i-form": {
    name: "I-Formation", call: "I-{side}", personnel: ["21"], qb: [0, -2.3],
    spots: { X: [-21, 0], Y: [6, 0], Z: [21, OFF], H: [0, -4.5], RB: [0, -7] },
  },
  "offset-i": {
    name: "Strong I (fullback offset right)", call: "Strong I {side}", personnel: ["21"], qb: [0, -2.3],
    spots: { X: [-21, 0], Y: [6, 0], Z: [21, OFF], H: [2, -4.5], RB: [0, -7] },
  },
  "heavy-i": {
    name: "Heavy I", call: "Heavy I", personnel: ["22"], qb: [0, -2.3],
    spots: { X: [-6, 0], Y: [6, 0], Z: [21, OFF], H: [0, -4.5], RB: [0, -7] },
  },
};

/** On the line of scrimmage, as against off it: the linemen and the end men. */
export const ON_LINE_DEPTH = -0.5;
export const isOnLine = ([, y]: Point) => y > ON_LINE_DEPTH;

/** A formation as called, with its strength to the right, or to the left when the play is flipped. */
export const formationCall = (f: PlaybookFormationId, flip: boolean) =>
  PLAYBOOK_FORMATIONS[f].call.replace("{side}", flip ? "Left" : "Right");

/** The front of a play's name: its personnel and formation, as on a call sheet ("21 I-Right"). */
export const namePrefix = (play: Pick<Play, "personnel" | "formation" | "flip">) => `${play.personnel} ${formationCall(play.formation, play.flip)}`;

/** The direction a play goes, at the end of its name: right as drawn, left flipped. */
const playSide = (flip: boolean) => (flip ? "Left" : "Right");

/**
 * The play's name kept in step with a change: when the personnel, formation or flip changes, the prefix is
 * rewritten, and the direction at the end with the flip. A name that doesn't start with the prefix was
 * written by hand and is left alone; a change to the name itself is too.
 */
export function withAutoName(prev: Play, next: Play): Play {
  if (next.name !== prev.name) return next;
  let name = next.name;
  const from = namePrefix(prev), to = namePrefix(next);
  if (from !== to && (name === from || name.startsWith(`${from} `))) name = to + name.slice(from.length);
  if (prev.flip !== next.flip) {
    const a = ` ${playSide(prev.flip)}`, b = ` ${playSide(next.flip)}`;
    if (name.endsWith(a) && name.startsWith(to)) name = name.slice(0, -a.length) + b;
  }
  return name === next.name ? next : { ...next, name: name.slice(0, 60) };
}

/** What a run's read section is called: the quarterback's for an option, else the ball carrier's. */
export function readTitle(steps: readonly ProgressionStep[]): string {
  if (steps.some((s) => s.player === "QB")) return "The quarterback's read";
  return steps.every((s) => s.player === "RB") ? "The back's read" : "The ball carrier's read";
}

/** Who's on the line in a formation, and who's off it. */
export function lineup(f: PlaybookFormationId): { on: PlayerId[]; off: PlayerId[] } {
  const spots = spotsOf(f);
  const ids = Object.keys(spots) as PlayerId[];
  return { on: ids.filter((p) => isOnLine(spots[p])), off: ids.filter((p) => !isOnLine(spots[p])) };
}

export const FORMATION_IDS = Object.keys(PLAYBOOK_FORMATIONS) as PlaybookFormationId[];

/** In the backfield: behind the line, inside the tackles' reach. */
const inBackfield = ([x, y]: Point) => y <= -2 && Math.abs(x) <= 4;

/** A run needs a back in the backfield to hand off to. */
export const canRun = (f: PlaybookFormationId) => inBackfield(PLAYBOOK_FORMATIONS[f].spots.RB);

/** The formations a play can use: those that suit its personnel (and, for a run, have a back to hand to). */
export const formationsFor = (personnel: PersonnelId, kind: ConceptKind | null) =>
  FORMATION_IDS.filter((f) => PLAYBOOK_FORMATIONS[f].personnel.includes(personnel) && (kind !== "run" || canRun(f)));

/** The personnel groupings a play can use: those with at least one formation it can run from. */
export const personnelFor = (kind: ConceptKind | null) =>
  (Object.keys(PERSONNEL) as PersonnelId[]).filter((p) => formationsFor(p, kind).length > 0);

/** Where each of the eleven lines up in a formation. */
export function spotsOf(f: PlaybookFormationId): Record<PlayerId, Point> {
  const form = PLAYBOOK_FORMATIONS[f];
  return { ...LINE_SPOTS, QB: form.qb, ...form.spots };
}

/**
 * The letter in a player's circle, the way most NFL playbooks letter them: X, Y and Z, the F (the second back,
 * or the move player who lines up in his spot: a slot, a second tight end, the fullback), and the H, the
 * halfback. In 22 personnel the X spot is a third tight end, the U.
 */
export function playerLabel(p: PlayerId, personnel: PersonnelId): string {
  if (p === "QB") return "Q";
  if (p === "LT" || p === "LG" || p === "C" || p === "RG" || p === "RT") return p === "C" ? "C" : "";
  const role = PERSONNEL[personnel].roles[p];
  if (role === "RB") return "H";
  if (p === "H") return "F";
  if (role === "TE" && p === "X") return "U";
  return p;
}

// ---------------------------------------------------------------------------
// The library.

export type ConceptKind = "pass" | "run";

export interface ProgressionStep {
  player: PlayerId;
  /** The route or the read, in a line. */
  what: string;
}

export interface LibraryConcept {
  id: string;
  kind: ConceptKind;
  name: string;
  /** What it does, in a line. */
  idea: string;
  /** When to call it. */
  when: string;
  /** For a pass, the read order; for a run, the back's read. */
  progression: readonly ProgressionStep[];
  /** The formation and personnel it's drawn from. */
  formation: PlaybookFormationId;
  personnel: PersonnelId;
  /** Each player's path, from his spot in that formation (for the man in motion, from where he is at the snap). */
  paths: Partial<Record<PlayerId, Path>>;
  /** Pre-snap motion, if any. */
  motion?: Motion;
  /** For an option run: the defender left unblocked for the quarterback to read. */
  readKey?: FrontId;
  /** For a pass concept: the coverages it beats, and the ones that take it away. */
  beats?: readonly CoverageId[];
  struggles?: readonly CoverageId[];
}

const PASS_NOTES: Readonly<Record<ConceptId, { when: string; progression: readonly ProgressionStep[] }>> = {
  "four-verts": {
    when: "Long yardage, the two-minute drill and shot plays: more deep routes than most coverages have deep defenders.",
    progression: [
      { player: "Y", what: "Seam: the one away from the deep middle safety" },
      { player: "H", what: "Seam on the other side" },
      { player: "Z", what: "Go: the outside receiver, one-on-one" },
      { player: "RB", what: "Check-down" },
    ],
  },
  smash: {
    when: "Second and medium, and against Cover 2: a high-low on the cornerback. The hitch is a safe throw on any down.",
    progression: [
      { player: "H", what: "Corner route: if the cornerback sits on the hitch" },
      { player: "X", what: "Hitch: if the cornerback drops" },
      { player: "RB", what: "Check-down" },
    ],
  },
  flood: {
    when: "Rollouts and play-action, and against Cover 3: three receivers at three depths on one side.",
    progression: [
      { player: "Z", what: "Go: only against a squatting cornerback" },
      { player: "Y", what: "Out at 12: the main throw, behind the flat defender" },
      { player: "RB", what: "Flat: if the flat defender drops under the out" },
    ],
  },
  mesh: {
    when: "Third and short to medium, and against man coverage: the crossers rub defenders off each other. Against zone they sit in the holes.",
    progression: [
      { player: "H", what: "Shallow cross: the receiver who comes free from the rub" },
      { player: "Y", what: "Shallow cross the other way" },
      { player: "RB", what: "Flat" },
    ],
  },
  drive: {
    when: "Second and medium and third and medium: a high-low on the middle linebacker.",
    progression: [
      { player: "H", what: "Shallow: if the linebacker drops to the dig" },
      { player: "Y", what: "Dig at 12: if the linebacker comes up for the shallow" },
      { player: "RB", what: "Check-down" },
    ],
  },
  "y-cross": {
    when: "Second and long, and against Cover 3 and other single-high looks.",
    progression: [
      { player: "X", what: "Post: if the middle of the field opens" },
      { player: "Y", what: "Deep cross: behind the linebackers" },
      { player: "RB", what: "Flat" },
    ],
  },
  dagger: {
    when: "Second and long and third and long against two-high safeties: the dig comes open behind the linebackers once the seam clears them.",
    progression: [
      { player: "Y", what: "Seam: if the safety doesn't carry it" },
      { player: "Z", what: "Dig at 15: the main throw" },
      { player: "RB", what: "Check-down" },
    ],
  },
  stick: {
    when: "Third and short (3 to 5 yards) and the quick game against zone.",
    progression: [
      { player: "RB", what: "Flat: if the flat defender stays inside" },
      { player: "Y", what: "Stick at 5: if he widens with the back" },
      { player: "X", what: "Slant on the back side, against a pressing cornerback" },
    ],
  },
  "slant-flat": {
    when: "Against the blitz and on third and short: the quickest throws in the book.",
    progression: [
      { player: "X", what: "Slant: if the flat defender widens" },
      { player: "H", what: "Flat: if he sits on the slant" },
    ],
  },
  "curl-flat": {
    when: "Second and medium against Cover 3 and other zones: a high-low on the flat defender.",
    progression: [
      { player: "Z", what: "Curl at 12: if the flat defender widens" },
      { player: "Y", what: "Flat: if he sinks under the curl" },
      { player: "RB", what: "Check-down" },
    ],
  },
  levels: {
    when: "Second and medium against zone: a high-low on the hook defender.",
    progression: [
      { player: "Z", what: "Dig at 12: if the hook defender comes up" },
      { player: "Y", what: "In at 5: if he drops" },
      { player: "X", what: "Go on the back side, one-on-one" },
    ],
  },
  snag: {
    when: "The red zone and third and short to medium: a triangle stretch that works against man and zone.",
    progression: [
      { player: "Y", what: "Corner: if the cornerback sits low" },
      { player: "Z", what: "Snag at 5: if the flat defender widens" },
      { player: "RB", what: "Flat" },
    ],
  },
  "post-wheel": {
    when: "A shot play against man coverage and Cover 3, best off play-action.",
    progression: [
      { player: "X", what: "Post: if the safety stays wide" },
      { player: "H", what: "Wheel up the sideline: the shot against man" },
      { player: "Z", what: "Curl: the safe throw" },
    ],
  },
  mills: {
    when: "Against quarters and two-high safeties: the dig pulls the safety down and the post runs past him.",
    progression: [
      { player: "Z", what: "Post: if the safety jumps the dig" },
      { player: "Y", what: "Dig: if the safety stays deep" },
      { player: "X", what: "Hitch" },
    ],
  },
  spacing: {
    when: "Third and short and against zone: five receivers spread across the field, one in every hole.",
    progression: [
      { player: "Y", what: "Sit at 5, in the middle of the zone" },
      { player: "Z", what: "Hitch outside" },
      { player: "RB", what: "Flat" },
    ],
  },
};

/** A path from absolute points (the first is where the player lines up) to steps from that spot. */
function relative(kind: PathKind, points: readonly Point[]): Path {
  const [start, ...rest] = points;
  return { kind, points: rest.map(([x, y]) => [round(x - start![0]), round(y - start![1])]) };
}
const round = (n: number) => Math.round(n * 10) / 10;

function passConcept(id: ConceptId): LibraryConcept {
  const c = CONCEPTS[id];
  const paths: Partial<Record<PlayerId, Path>> = {};
  for (const [p, route] of Object.entries(c.routes) as [SkillId, readonly Point[]][]) paths[p] = relative("route", route);
  const graded = COVERAGE_IDS.map((cov) => ({ cov, grade: MATCHUPS[id][cov].grade }));
  return {
    id, kind: "pass", name: c.name, idea: c.idea, ...PASS_NOTES[id],
    formation: "gun-doubles", personnel: "11", paths,
    beats: graded.filter((g) => g.grade === 3).map((g) => g.cov),
    struggles: graded.filter((g) => g.grade === 0).map((g) => g.cov),
  };
}

// ---------------------------------------------------------------------------
// The defense a run is drawn against: a 4-3 with its strength to the tight end's side (the right; flipped
// with the play), and the strong safety down in the box. Drawn a little farther off the ball than they'd line up, so
// every block has room to show. A library block ends on one of these men, by name.

export type FrontId = "WDE" | "NT" | "DT" | "SDE" | "WILL" | "MIKE" | "SAM" | "SS" | "FS";

export const RUN_FRONT: Readonly<Record<FrontId, { label: string; name: string; at: Point }>> = {
  WDE: { label: "E", name: "Weak-side end", at: [-4.9, 2.6] },
  NT: { label: "N", name: "Nose tackle (1-technique)", at: [-0.9, 2.6] },
  DT: { label: "T", name: "Defensive tackle (3-technique)", at: [2.9, 2.6] },
  SDE: { label: "E", name: "Strong-side end", at: [5.1, 2.6] },
  WILL: { label: "W", name: "Will linebacker", at: [-3.5, 6.2] },
  MIKE: { label: "M", name: "Mike linebacker", at: [0.6, 6.2] },
  SAM: { label: "S", name: "Sam linebacker", at: [7.9, 3.6] },
  SS: { label: "$", name: "Strong safety", at: [8.4, 8.9] },
  FS: { label: "FS", name: "Free safety", at: [-2, 12] },
};


/** Paths from a formation's spots: each entry's first point is the player's spot. A block can end on a defender, named. */
function drawn(
  f: PlaybookFormationId, paths: Partial<Record<PlayerId, [PathKind, ...(Point | FrontId)[]]>>, motion: Motion | null = null,
): Partial<Record<PlayerId, Path>> {
  const spots = spotsOf(f);
  const out: Partial<Record<PlayerId, Path>> = {};
  for (const [p, [kind, ...pts]] of Object.entries(paths) as [PlayerId, [PathKind, ...(Point | FrontId)[]]][]) {
    out[p] = relative(kind, [snapSpot(spots[p], p, motion), ...pts.map((q) => (typeof q === "string" ? RUN_FRONT[q].at : q))]);
  }
  return out;
}

/** The receivers block their men downfield on a run. */
const stalks = (f: PlaybookFormationId, players: readonly SkillId[]) =>
  Object.fromEntries(players.map((p) => {
    const [x, y] = PLAYBOOK_FORMATIONS[f].spots[p];
    return [p, ["block", [x, y + 4]]];
  })) as Partial<Record<PlayerId, [PathKind, ...Point[]]>>;

/** Jet motion for the slot: across the formation, at full speed just outside the guard at the snap. */
const JET: Motion = { player: "H", points: [[9.5, -0.6]] };

const RUNS: readonly LibraryConcept[] = [
  {
    id: "inside-zone", kind: "run", name: "Inside Zone", formation: "singleback", personnel: "11",
    idea: "Every lineman steps to the play side and blocks whoever shows up in his gap; the back picks the crease.",
    when: "Any down and distance: the base run of most NFL offenses. Best against a light box (six or fewer) and even fronts.",
    progression: [
      { player: "RB", what: "Aim for the play-side guard's outside hip" },
      { player: "RB", what: "Read the first down lineman past the center: bang it front side, bend it back, or bounce it outside" },
    ],
    paths: drawn("singleback", {
      LT: ["block", [-3.8, 1.5], "WILL"], LG: ["block", "NT"], C: ["block", [0.2, 1.5], "MIKE"],
      RG: ["block", "DT"], RT: ["block", "SDE"], Y: ["block", "SAM"],
      RB: ["carry", [1.2, -3], [1.9, 4.6]],
      ...stalks("singleback", ["X", "H", "Z"]),
    }),
  },
  {
    id: "outside-zone", kind: "run", name: "Outside Zone", formation: "singleback", personnel: "11",
    idea: "The whole line reaches to the play side, stretching the defense sideline to sideline; the back makes one cut.",
    when: "First and second down, against a fast-flowing defense or wide ends. It sets up play-action bootlegs off the same look.",
    progression: [
      { player: "RB", what: "Aim for the tight end's outside hip" },
      { player: "RB", what: "Read the end man on the line: if he's reached, bounce it; if he widens, plant and cut up inside him" },
      { player: "RB", what: "One cut and go: no dancing" },
    ],
    paths: drawn("singleback", {
      LT: ["block", [-2.8, 1.2], "WILL"], LG: ["block", [-0.6, 1.2], "MIKE"], C: ["block", "NT"],
      RG: ["block", "DT"], RT: ["block", "SDE"], Y: ["block", "SAM"],
      RB: ["carry", [4, -5], [8, -1.5], [9.5, 4]],
      ...stalks("singleback", ["X", "H", "Z"]),
    }),
  },
  {
    id: "duo", kind: "run", name: "Duo", formation: "ace", personnel: "12",
    idea: "Two double-teams on the down linemen, driving them straight back, with the linebackers left for the back to read.",
    when: "Short yardage and the four-minute offense: downhill, with no pullers. Good against a 4-3 with two linebackers in the box.",
    progression: [
      { player: "RB", what: "Press the A-gap between the center and the play-side guard" },
      { player: "RB", what: "Read the middle linebacker: go where he doesn't fill" },
    ],
    paths: drawn("ace", {
      LT: ["block", "WDE"], H: ["block", [-5.2, 1.5], "WILL"], LG: ["block", "NT"], C: ["block", "NT"],
      RG: ["block", "DT"], RT: ["block", "DT"], Y: ["block", "SDE"],
      RB: ["carry", [0.5, -3], [1, 3.5]],
      ...stalks("ace", ["X", "Z"]),
    }),
  },
  {
    id: "power", kind: "run", name: "Power", formation: "i-form", personnel: "21",
    idea: "The play side blocks down, the fullback kicks out the end, and the back-side guard pulls through the hole for the linebacker.",
    when: "Short yardage and the red zone: a gap-scheme run with an extra blocker at the point of attack.",
    progression: [
      { player: "RB", what: "Follow the pulling guard through the hole" },
      { player: "RB", what: "The fullback kicks out the end: cut inside his block and get downhill" },
    ],
    paths: drawn("i-form", {
      LT: ["block", "WDE"], LG: ["block", [-2, -1.5], [3.5, -1.5], [4.4, 1.5], "MIKE"],
      C: ["block", [-1, 1.5], "WILL"], RG: ["block", "NT"], RT: ["block", "DT"], Y: ["block", "SDE"],
      H: ["block", [3, -2.5], "SAM"],
      RB: ["carry", [2.5, -3], [4, 0.5], [4, 4.8]],
      ...stalks("i-form", ["X", "Z"]),
    }),
  },
  {
    id: "counter", kind: "run", name: "Counter", formation: "singleback", personnel: "11",
    idea: "The back steps away to freeze the linebackers, then follows two pullers from the back side: the guard kicks out, the tackle wraps up.",
    when: "Against fast-flowing linebackers and zone defenses that over-pursue; second and medium.",
    progression: [
      { player: "RB", what: "Jab step away from the play to pull the linebackers the wrong way" },
      { player: "RB", what: "Follow the pulling tackle; cut up inside the guard's kick-out" },
    ],
    paths: drawn("singleback", {
      LG: ["block", [-2, -1.5], [5, -1.5], "SAM"], LT: ["block", [-4, -2.5], [3, -2.5], [6.2, 1.8], "MIKE"],
      C: ["block", [-1, 1.5], "WILL"], RG: ["block", "NT"], RT: ["block", "DT"], Y: ["block", "SDE"],
      RB: ["carry", [-1.5, -6.3], [1, -4], [3.9, -0.5], [4, 4.8]],
      ...stalks("singleback", ["X", "H", "Z"]),
    }),
  },
  {
    id: "trap", kind: "run", name: "Trap", formation: "singleback", personnel: "11",
    idea: "A defensive tackle is let through on purpose, then trapped by the back-side guard; the play-side linemen climb to the linebackers.",
    when: "Against an aggressive, penetrating defensive tackle; quick-hitting, good on second and medium.",
    progression: [
      { player: "RB", what: "Hit the hole fast, right behind the trapping guard" },
      { player: "RB", what: "Run off the guard's block: the tackle he traps was left unblocked on purpose" },
    ],
    paths: drawn("singleback", {
      LG: ["block", [-2, -1], [2.2, -0.6], "DT"], C: ["block", "NT"], RG: ["block", [1.8, 1.6], "MIKE"],
      RT: ["block", "SDE"], LT: ["block", [-3.6, 1.5], "WILL"], Y: ["block", "SAM"],
      RB: ["carry", [0.6, -2], [1.2, 4.6]],
      ...stalks("singleback", ["X", "H", "Z"]),
    }),
  },
  {
    id: "iso", kind: "run", name: "Iso", formation: "i-form", personnel: "21",
    idea: "Man blocking up front, and the fullback leads up the hole on the linebacker: one-on-one, isolated.",
    when: "Short yardage and the goal line: a lead blocker on the linebacker, straight downhill.",
    progression: [
      { player: "RB", what: "Follow the fullback into the B-gap" },
      { player: "RB", what: "Cut off his block on the linebacker, whichever way he takes him" },
    ],
    paths: drawn("i-form", {
      LT: ["block", "WDE"], LG: ["block", [-2.4, 1.5], "WILL"], C: ["block", "NT"], RG: ["block", "DT"],
      RT: ["block", "SDE"], Y: ["block", "SAM"],
      H: ["block", [3.4, -0.8], [3.4, 1.8], "MIKE"],
      RB: ["carry", [2, -3], [3.9, 0.5], [3.8, 4.8]],
      ...stalks("i-form", ["X", "Z"]),
    }),
  },
  {
    id: "toss", kind: "run", name: "Toss Sweep", formation: "i-form", personnel: "21",
    idea: "A pitch to the back running at the sideline, with the line reaching and the fullback leading around the edge.",
    when: "Against a defense crowding the middle; first and second down. Avoid it against a fast edge.",
    progression: [
      { player: "RB", what: "Catch the pitch running toward the sideline" },
      { player: "RB", what: "Get outside the fullback's block and turn upfield; if the edge is sealed, cut up inside it" },
    ],
    paths: drawn("i-form", {
      LT: ["block", [-2.6, 1.2], "WILL"], LG: ["block", [0, 1.5], "MIKE"], C: ["block", "NT"],
      RG: ["block", "DT"], RT: ["block", "SDE"], Y: ["block", "SAM"],
      H: ["block", [5, -3], [8.6, 1.5], "SS"],
      RB: ["carry", [5, -6.5], [8.5, -2], [9, 4]],
      ...stalks("i-form", ["X", "Z"]),
    }),
  },
  {
    id: "draw", kind: "run", name: "Draw", formation: "gun-doubles", personnel: "11",
    idea: "It looks like a pass: the line sets to protect and the quarterback drops, then hands off behind the rushers.",
    when: "Third and long, and against a pass rush that's pinning its ears back: an answer to dime packages and light boxes.",
    progression: [
      { player: "RB", what: "Sell pass protection for a count, then take the handoff" },
      { player: "RB", what: "Run to daylight up the middle, past the rushers who ran themselves upfield" },
    ],
    paths: drawn("gun-doubles", {
      LT: ["block", [-5, -1], "WDE"], LG: ["block", [-2.2, -1], "NT"], C: ["block", [0, -1], "MIKE"],
      RG: ["block", [2.2, -1], "DT"], RT: ["block", [5, -1], "SDE"],
      RB: ["carry", [1, -5.5], [0.5, -2], [1, 4]],
      X: ["route", [-21, 15]], Z: ["route", [21, 15]], H: ["route", [-13, 10]], Y: ["route", [13, 10]],
    }),
  },
  {
    id: "jet-sweep", kind: "run", name: "Jet Sweep", formation: "singleback", personnel: "11",
    motion: JET,
    idea: "The slot runs in jet motion across the formation and takes the handoff at full speed, outrunning the defense to the edge.",
    when: "First and second down against a slow-flowing defense or a light edge. The same motion sets up a fake to him with an inside run.",
    progression: [
      { player: "H", what: "Time the motion to be behind the guard at the snap, and take the handoff without slowing down" },
      { player: "H", what: "Stay on the edge: get past the end and turn upfield outside the tight end's block" },
    ],
    paths: drawn("singleback", {
      LT: ["block", [-2.8, 1.2], "WILL"], LG: ["block", [-0.6, 1.2], "MIKE"], C: ["block", "NT"],
      RG: ["block", "DT"], RT: ["block", "SDE"], Y: ["block", "SAM"],
      RB: ["block", [-2, -5.5], [-3.6, -1.6]],
      H: ["carry", [0.5, -3.2], [6, -2.7], [9, -0.5], [9.3, 4]],
      ...stalks("singleback", ["X", "Z"]),
    }, JET),
  },
  // Quarterback runs: the quarterback is the ball carrier, with the back as a blocker.
  {
    id: "qb-power", kind: "run", name: "QB Power", formation: "gun-trey", personnel: "11",
    idea: "Power with the quarterback carrying: the back kicks out the end, and the back-side guard pulls through the hole for the linebacker.",
    when: "Short yardage, the goal line and two-point tries: the quarterback is an extra blocker's worth of numbers in the run game.",
    progression: [
      { player: "QB", what: "Follow the pulling guard; the back kicks out the end" },
      { player: "QB", what: "Cut up inside the kick-out and get downhill" },
    ],
    paths: drawn("gun-trey", {
      LT: ["block", "WDE"], LG: ["block", [-2, -1.5], [3.4, -1.5], [4.3, 1], "MIKE"],
      C: ["block", [-1, 1.5], "WILL"], RG: ["block", "NT"], RT: ["block", "DT"], Y: ["block", "SAM"],
      RB: ["block", [1, -4.2], [4.2, -0.5], "SDE"],
      QB: ["carry", [1.6, -3.2], [3.9, 0.8], [3.9, 4.8]],
      ...stalks("gun-trey", ["X", "H", "Z"]),
    }),
  },
  {
    id: "qb-draw", kind: "run", name: "QB Draw", formation: "gun-doubles", personnel: "11",
    idea: "The line sets to pass protect and the receivers clear out; the quarterback sells the drop, then runs up the middle behind the rushers.",
    when: "Third and medium to long against man coverage, when the defenders turn their backs to chase receivers.",
    progression: [
      { player: "QB", what: "Sell the pass: drop a step and look downfield" },
      { player: "QB", what: "Run it up the middle, past the rushers who ran themselves upfield" },
    ],
    paths: drawn("gun-doubles", {
      LT: ["block", [-5, -1], "WDE"], LG: ["block", [-2.2, -1], "NT"], C: ["block", [0, -1], "MIKE"],
      RG: ["block", [2.2, -1], "DT"], RT: ["block", [5, -1], "SDE"],
      RB: ["block", [1.2, -2.6]],
      QB: ["carry", [0, -6], [0.4, -2.5], [1, 4.4]],
      X: ["route", [-21, 15]], Z: ["route", [21, 15]], H: ["route", [-13, 10]], Y: ["route", [13, 10]],
    }),
  },
  // Read options: one defender is left unblocked, and the quarterback reads him to give or keep.
  {
    id: "zone-read", kind: "run", name: "Zone Read", formation: "gun-trey", personnel: "11", readKey: "WDE",
    idea: "Inside zone to the right with the back-side end left unblocked: the quarterback reads him to hand off or keep it around him.",
    when: "Any down against an even front, and against a back-side end who chases the back. It makes the defense account for the quarterback.",
    progression: [
      { player: "QB", what: "Read the back-side end: if he stays home or widens, hand it off" },
      { player: "QB", what: "If he crashes down on the back, pull it and run around him" },
      { player: "RB", what: "On the give, read it like inside zone: the first down lineman past the center" },
    ],
    paths: drawn("gun-trey", {
      LT: ["block", [-3.6, 1.5], "WILL"], LG: ["block", "NT"], C: ["block", [0.2, 1.5], "MIKE"],
      RG: ["block", "DT"], RT: ["block", "SDE"], Y: ["block", "SAM"],
      RB: ["carry", [1, -3.8], [2, 4.6]],
      QB: ["carry", [-1.5, -5.2], [-6.5, -2], [-7.5, 4.5]],
      ...stalks("gun-trey", ["X", "H", "Z"]),
    }),
  },
  {
    id: "inverted-veer", kind: "run", name: "Inverted Veer", formation: "gun-trey", personnel: "11", readKey: "SDE",
    idea: "Power blocking with the guard pulling, and the play-side end left unblocked: the back sweeps outside and the quarterback keeps it inside.",
    when: "Short yardage and the red zone with a running quarterback: a power run that makes the end pick one of two runners. Also called Power Read.",
    progression: [
      { player: "QB", what: "Read the play-side end: if he widens with the back, keep it inside behind the pulling guard" },
      { player: "QB", what: "If he sits or squeezes inside, hand it to the back on the sweep" },
      { player: "RB", what: "On the give, get to the edge fast and turn upfield" },
    ],
    paths: drawn("gun-trey", {
      LT: ["block", "WDE"], LG: ["block", [-2, -1.5], [3.4, -1.5], [4.3, 1], "MIKE"],
      C: ["block", [-1, 1.5], "WILL"], RG: ["block", "NT"], RT: ["block", "DT"], Y: ["block", "SAM"],
      RB: ["carry", [1.5, -5.5], [6.5, -3.5], [9, 3]],
      QB: ["carry", [2.6, -2.5], [3.9, 0.8], [3.9, 4.8]],
      ...stalks("gun-trey", ["X", "H", "Z"]),
    }),
  },
  {
    id: "speed-option", kind: "run", name: "Speed Option", formation: "pistol", personnel: "11", readKey: "SDE",
    idea: "The quarterback runs at the play-side end with the back trailing to pitch to: whoever the end takes, the other one gets the ball.",
    when: "First and second down against a defense that crowds the box: it gets two runners to the edge against one defender.",
    progression: [
      { player: "QB", what: "Attack the end's outside shoulder" },
      { player: "QB", what: "If he takes you, pitch it; if he takes the back, cut up inside him" },
      { player: "RB", what: "Stay four yards outside and a yard behind the quarterback: the pitch relationship" },
    ],
    paths: drawn("pistol", {
      LT: ["block", "WDE"], LG: ["block", [-1.6, 1.4], "WILL"], C: ["block", "NT"],
      RG: ["block", "DT"], RT: ["block", [4.5, 1.4], "MIKE"], Y: ["block", "SAM"],
      RB: ["carry", [4, -6.5], [8.6, -3], [9, 3]],
      QB: ["carry", [3.5, -3], [4.7, -0.4], [3.8, 4.6]],
      ...stalks("pistol", ["X", "H", "Z"]),
    }),
  },
];

// ---------------------------------------------------------------------------
// Bootlegs: a run fake one way, and the quarterback rolls out the other with receivers flooding his side.

const BOOTS: readonly LibraryConcept[] = [
  {
    id: "waggle", kind: "pass", name: "Waggle", formation: "i-form", personnel: "21",
    idea: "A run fake to the right, and the quarterback boots left behind a pulling guard; the fullback runs to the flat and the tight end crosses behind the linebackers.",
    when: "First and second down after the run has the linebackers biting, and on the goal line: a run-pass option for the quarterback on the edge.",
    progression: [
      { player: "Y", what: "Deep cross: behind the linebackers who stepped up for the fake" },
      { player: "H", what: "Flat: if the flat defender sinks under the cross" },
      { player: "QB", what: "Nobody open and the edge is clear: run it" },
      { player: "X", what: "Go: clears out the cornerback, the shot if he bites on the flat" },
    ],
    paths: drawn("i-form", {
      LT: ["block", [-3.6, 1]], LG: ["block", [-2.4, -1.4], [-4.6, -2.2], [-6.4, -0.8], "WDE"], C: ["block", "NT"],
      RG: ["block", "DT"], RT: ["block", "SDE"],
      RB: ["block", [1.6, -4.5], [2.4, -1.8]],
      QB: ["carry", [1.2, -3.3], [-3.5, -6], [-9, -4.5]],
      H: ["route", [-3, -3.5], [-11, 1.5]],
      Y: ["route", [5.5, 5], [-13, 11]],
      X: ["route", [-21, 22]],
      Z: ["route", [21, 10], [13, 20]],
    }),
  },
  {
    id: "naked-boot", kind: "pass", name: "Naked Boot", formation: "singleback", personnel: "11",
    idea: "An outside zone fake to the right with the whole line reaching that way; the quarterback boots left with no one to block for him.",
    when: "After outside zone has the defense flowing hard, and on the goal line: the back-side end is left for the quarterback to beat.",
    progression: [
      { player: "Y", what: "Drag across to the boot side: the first look, and the throw right away if the end comes" },
      { player: "H", what: "Corner at 12: if the cornerback comes up for the drag" },
      { player: "QB", what: "If the end chases the fake, run it" },
    ],
    paths: drawn("singleback", {
      LT: ["block", [-3.2, 1]], LG: ["block", "NT"], C: ["block", [1, 1]], RG: ["block", "DT"], RT: ["block", "SDE"],
      RB: ["block", [3.5, -5.5], [6.5, -1.5]],
      QB: ["carry", [2, -3], [-3, -6], [-8.5, -4]],
      Y: ["route", [4, 4], [-12, 6]],
      H: ["route", [-13, 9], [-19, 14]],
      X: ["route", [-21, 22]],
      Z: ["route", [21, 12], [13, 20]],
    }),
  },
  {
    id: "boot-leak", kind: "pass", name: "Boot Leak", formation: "ace", personnel: "12",
    idea: "A boot to the right with receivers flooding that side, while the left tight end sells a block and leaks the other way, behind the defense.",
    when: "The red zone and short yardage, once the defense has seen the boot and runs to the flood: the leak comes open where everyone left.",
    progression: [
      { player: "H", what: "The leak: the tight end who blocked, now alone on the back side" },
      { player: "Y", what: "Corner at 12 on the boot side" },
      { player: "RB", what: "Flat on the boot side" },
      { player: "QB", what: "Run it if the edge is clear" },
    ],
    paths: drawn("ace", {
      LT: ["block", "WDE"], LG: ["block", "NT"], C: ["block", [-1, 1]], RG: ["block", "DT"], RT: ["block", "SDE"],
      RB: ["route", [-2, -6], [-3, -3.5], [3, -2], [11, 1.5]],
      QB: ["carry", [-1.5, -3.5], [4, -6], [9, -4.5]],
      H: ["route", [-5.5, 1.3], [-8, 3], [-16, 12]],
      Y: ["route", [7, 9], [15, 13]],
      Z: ["route", [21, 20]],
      X: ["route", [-21, 10], [-12, 18]],
    }),
  },
];

/** The gaps, each side of the ball: A between center and guard, B guard and tackle, C tackle and tight end, D outside him. */
export const GAPS: readonly { label: string; x: number }[] = [1, 3, 5, 7].flatMap((x, i) => {
  const label = "ABCD"[i]!;
  return [{ label, x: -x }, { label, x }];
});

export const LIBRARY: readonly LibraryConcept[] = [...CONCEPT_IDS.map(passConcept), ...BOOTS, ...RUNS];
const BY_ID = new Map(LIBRARY.map((c) => [c.id, c]));
export const libraryConcept = (id: string | null | undefined) => (id == null ? undefined : BY_ID.get(id));

export const coverageName = (c: CoverageId) => COVERAGES[c].name;

// ---------------------------------------------------------------------------
// Plays: a concept (or nothing) placed in a formation.

const SIDELINE = 26;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Paths moved from one formation to another. Each path keeps its steps from the player's spot, so it follows
 * him to his new one; a receiver who changes sides runs the mirror image; a back who leads from the backfield
 * and ends up split out blocks his man instead. Nothing runs past the sideline.
 */
export function movePaths(paths: Partial<Record<PlayerId, Path>>, from: PlaybookFormationId, to: PlaybookFormationId): Partial<Record<PlayerId, Path>> {
  if (from === to) return paths;
  const a = spotsOf(from), b = spotsOf(to);
  const out: Partial<Record<PlayerId, Path>> = {};
  for (const [p, path] of Object.entries(paths) as [PlayerId, Path][]) {
    const [ax] = a[p], [bx, by] = b[p];
    if (path.kind === "block" && inBackfield(a[p]) && !inBackfield(b[p])) {
      out[p] = { kind: "block", points: [[0, 4]] };
      continue;
    }
    const mirror = Math.abs(ax) > 7 && Math.abs(bx) > 7 && Math.sign(ax) !== Math.sign(bx);
    out[p] = {
      kind: path.kind,
      points: path.points.map(([dx, dy]) => {
        const x = clamp(bx + (mirror ? -dx : dx), -SIDELINE, SIDELINE);
        return [round(x - bx), round(clamp(by + dy, -10, 40) - by)];
      }),
    };
  }
  return out;
}

/** A play's paths as they'd be drawn: the ones drawn for it, or its concept's moved to its formation. */
export function playPaths(play: Pick<Play, "concept" | "formation" | "paths">): Partial<Record<PlayerId, Path>> {
  if (play.paths) return play.paths;
  const c = libraryConcept(play.concept);
  return c ? movePaths(c.paths, c.formation, play.formation) : {};
}

/** A play's progression: as edited, or its concept's, or none for a drawn play no one has written one for. */
export function playProgression(play: Pick<Play, "concept" | "progression">): readonly ProgressionStep[] {
  return play.progression ?? libraryConcept(play.concept)?.progression ?? [];
}

/** The read order by player, for numbering the art: each player's first read. */
export function readOrder(steps: readonly ProgressionStep[]): Partial<Record<PlayerId, number>> {
  const order: Partial<Record<PlayerId, number>> = {};
  steps.forEach((s, i) => { order[s.player] ??= i + 1; });
  return order;
}

/** The play's motion: as drawn (null for none), or if it's never been touched, its concept's. */
export function playMotion(play: Pick<Play, "concept" | "motion">): Motion | null {
  return play.motion !== undefined ? play.motion : libraryConcept(play.concept)?.motion ?? null;
}

/** Where a player is at the snap: his spot, moved by his motion if he's the man in motion. */
export function snapSpot(spot: Point, player: PlayerId, motion: Motion | null): Point {
  const end = motion?.player === player ? motion.points.at(-1) : undefined;
  return end ? [spot[0] + end[0], spot[1] + end[1]] : spot;
}

/** A point added to the motion: for the same player, after his others; for another, replacing it (one man in motion). */
export function addMotionPoint(motion: Motion | null, player: Motion["player"], step: Point): Motion {
  const point: [number, number] = [round(step[0]), round(step[1])];
  return motion?.player === player ? { player, points: [...motion.points, point].slice(-4) } : { player, points: [point] };
}

/** The motion's last point taken off (and the motion with it, once it's empty). */
export function removeMotionPoint(motion: Motion | null): Motion | null {
  if (!motion || motion.points.length <= 1) return null;
  return { ...motion, points: motion.points.slice(0, -1) };
}

/** The kind of play: as chosen, or its concept's, or for one drawn from scratch, a run if it has a carrier and a pass if it has a route. */
export function playKind(play: Pick<Play, "concept" | "formation" | "paths" | "kind">): ConceptKind | null {
  if (play.kind) return play.kind;
  const c = libraryConcept(play.concept);
  if (c) return c.kind;
  const paths = Object.values(playPaths(play));
  if (paths.some((p) => p.kind === "carry")) return "run";
  return paths.some((p) => p.kind === "route") ? "pass" : null;
}

/** A short random id for a new play. */
export function newPlayId(rng: () => number = Math.random): string {
  return Array.from({ length: 10 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rng() * 36)]).join("");
}

/** A new play from a library concept, in its own formation. */
export function playFromConcept(c: LibraryConcept, id = newPlayId()): Play {
  const play: Play = { id, name: "", concept: c.id, personnel: c.personnel, formation: c.formation, flip: false, paths: null, notes: "" };
  return { ...play, name: `${namePrefix(play)} ${c.name} ${playSide(false)}` };
}

/** A blank sheet, nothing drawn: in shotgun doubles, or the personnel's first formation if they can't line up in it. */
export function blankPlay(id = newPlayId(), personnel: PersonnelId = "11"): Play {
  const options = formationsFor(personnel, null);
  const formation = options.includes("gun-doubles") ? "gun-doubles" : options[0] ?? "gun-doubles";
  const play: Play = { id, name: "", concept: null, personnel: options.length > 0 ? personnel : "11", formation, flip: false, paths: {}, notes: "" };
  return { ...play, name: namePrefix(play) };
}

/** A play and its mirror image: to the right as drawn, and flipped to the left, each named for its direction. */
export function bothSides(play: Play, newId: () => string = newPlayId): [Play, Play] {
  const left = { ...play, id: newId() };
  return [play, withAutoName(left, { ...left, flip: !play.flip })];
}

/** A copy of a play, everything kept but its id, and named as a copy. */
export function copyPlay(play: Play, id = newPlayId()): Play {
  return { ...play, id, name: `${play.name || "Untitled play"} (copy)`.slice(0, 60) };
}

/**
 * The play made a run or a pass. A run needs a back in the backfield: from a formation without one it moves to the
 * first that has one for the same personnel, or else to the first personnel that has one.
 */
export function withKind(play: Play, kind: ConceptKind): Play {
  const next = { ...play, kind };
  if (kind !== "run" || canRun(play.formation)) return next;
  const options = formationsFor(play.personnel, "run");
  return options.length > 0 ? withFormation(next, options[0]!) : withPersonnel(next, personnelFor("run")[0]!);
}

/** The play with new personnel: its formation kept if it suits them, otherwise the first that does. */
export function withPersonnel(play: Play, personnel: PersonnelId): Play {
  const options = formationsFor(personnel, playKind(play) === "run" ? "run" : null);
  const formation = options.includes(play.formation) ? play.formation : options[0] ?? play.formation;
  return withFormation({ ...play, personnel }, formation);
}

/** The play in a new formation: drawn paths follow the players there; a concept's are placed afresh. */
export function withFormation(play: Play, formation: PlaybookFormationId): Play {
  return { ...play, formation, paths: play.paths ? movePaths(play.paths, play.formation, formation) : null };
}

/** A point added to a player's path (starting one of the given kind if he has none). */
export function addPoint(paths: Partial<Record<PlayerId, Path>>, player: PlayerId, step: Point, kind: PathKind): Partial<Record<PlayerId, Path>> {
  const path = paths[player];
  const point: [number, number] = [round(step[0]), round(step[1])];
  return { ...paths, [player]: path ? { ...path, points: [...path.points, point].slice(-20) } : { kind, points: [point] } };
}

/** The last point of a player's path taken off (and the path with it, once it's empty). */
export function removeLastPoint(paths: Partial<Record<PlayerId, Path>>, player: PlayerId): Partial<Record<PlayerId, Path>> {
  const path = paths[player];
  if (!path) return paths;
  const { [player]: _, ...rest } = paths;
  return path.points.length <= 1 ? rest : { ...rest, [player]: { ...path, points: path.points.slice(0, -1) } };
}

export { PLAYER_IDS };
