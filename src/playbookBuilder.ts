// Build me a playbook: a few questions about the offense (its personnel, where the quarterback lines up, what
// kind of quarterback he is, its run schemes, run or pass first, and how many plays) and a playbook of library
// concepts to match, each placed in a formation the offense uses. Pure functions, no React or DOM access.

import {
  LIBRARY, bothSides, formationsFor, playFromConcept, withAutoName, withFormation,
  type LibraryConcept, type PersonnelId, type Play, type PlaybookFormationId,
} from "./playbook";

/** Where the quarterback lines up. */
export type Alignment = "shotgun" | "pistol" | "under-center";
/** A quarterback who runs, one who can, or one who stays in the pocket. */
export type Quarterback = "mobile" | "dual" | "pocket";
export type Scheme = "zone" | "gap" | "both";
export type Balance = "run" | "balanced" | "pass";

export interface BuilderAnswers {
  /** The base personnel first, then any others the offense uses. */
  personnel: readonly PersonnelId[];
  alignments: readonly Alignment[];
  quarterback: Quarterback;
  scheme: Scheme;
  balance: Balance;
  size: number;
}

export const SIZES = [12, 20, 28] as const;

export const ALIGNMENT_OF: Readonly<Record<PlaybookFormationId, Alignment>> = {
  "gun-doubles": "shotgun", "gun-trips": "shotgun", "gun-bunch": "shotgun", "gun-trey": "shotgun", "gun-empty": "shotgun",
  pistol: "pistol",
  singleback: "under-center", ace: "under-center", wing: "under-center", "i-form": "under-center", "offset-i": "under-center", "heavy-i": "under-center",
};

/** Read options, by how much the quarterback runs. */
const READ_OPTIONS: Readonly<Record<Quarterback, readonly string[]>> = {
  mobile: ["zone-read", "inverted-veer", "speed-option"],
  dual: ["zone-read", "inverted-veer"],
  pocket: [],
};
/** Designed quarterback runs. */
const QB_RUNS: Readonly<Record<Quarterback, readonly string[]>> = {
  mobile: ["qb-power", "qb-draw"],
  dual: ["qb-draw"],
  pocket: [],
};
/** Bootlegs and rollouts: all three for a quarterback who runs, only the protected waggle for one who doesn't. */
const BOOTS: Readonly<Record<Quarterback, readonly string[]>> = {
  mobile: ["waggle", "naked-boot", "boot-leak"],
  dual: ["waggle", "naked-boot"],
  pocket: ["waggle"],
};
/** Runs that need the quarterback in the gun or the pistol, deep enough to read or carry. */
const NEEDS_DEPTH = new Set(["zone-read", "inverted-veer", "speed-option", "qb-power", "qb-draw"]);

/** Each run's blocking scheme; the rest go with either. */
const SCHEME_OF: Readonly<Record<string, "zone" | "gap">> = {
  "inside-zone": "zone", "outside-zone": "zone", "zone-read": "zone", "speed-option": "zone",
  power: "gap", counter: "gap", trap: "gap", iso: "gap", duo: "gap", "inverted-veer": "gap", "qb-power": "gap",
};

/** The order runs and passes are picked in: the base plays first. */
const RUN_ORDER = [
  "inside-zone", "power", "outside-zone", "counter", "duo", "trap", "iso", "toss", "jet-sweep", "draw",
];
const PASS_ORDER = [
  "stick", "slant-flat", "smash", "mesh", "flood", "curl-flat", "four-verts", "y-cross", "drive", "dagger",
  "snag", "levels", "spacing", "mills", "post-wheel",
];

/** Where each kind of play would rather line up, when its own formation isn't one the offense uses. */
const PREFERRED: Readonly<Record<"run" | "pass" | "boot", readonly PlaybookFormationId[]>> = {
  run: ["singleback", "i-form", "offset-i", "ace", "wing", "heavy-i", "pistol", "gun-trey", "gun-doubles", "gun-trips"],
  pass: ["gun-doubles", "gun-trips", "gun-trey", "gun-bunch", "pistol", "singleback", "ace", "i-form", "wing", "offset-i", "heavy-i", "gun-empty"],
  boot: ["i-form", "singleback", "ace", "wing", "offset-i", "heavy-i", "pistol", "gun-trey", "gun-doubles"],
};

const isBoot = (c: LibraryConcept) => (BOOTS.mobile as readonly string[]).includes(c.id);

/**
 * Where a concept lines up for this offense: in its own personnel and formation if the offense uses them,
 * otherwise in the base personnel (or the next grouping that has a formation for it), in the formation its
 * kind would rather use. Undefined if the offense has nothing it can run from.
 */
export function placement(c: LibraryConcept, a: BuilderAnswers): { personnel: PersonnelId; formation: PlaybookFormationId } | undefined {
  const alignments = new Set<Alignment>(NEEDS_DEPTH.has(c.id) ? a.alignments.filter((x) => x !== "under-center") : a.alignments);
  const fits = (p: PersonnelId) => formationsFor(p, c.kind).filter((f) => alignments.has(ALIGNMENT_OF[f]));
  const groupings = a.personnel.includes(c.personnel)
    ? [c.personnel, ...a.personnel.filter((p) => p !== c.personnel)]
    : a.personnel;
  for (const personnel of groupings) {
    const options = fits(personnel);
    if (options.length === 0) continue;
    if (personnel === c.personnel && options.includes(c.formation)) return { personnel, formation: c.formation };
    const order = PREFERRED[isBoot(c) ? "boot" : c.kind];
    const formation = order.find((f) => options.includes(f)) ?? options[0]!;
    return { personnel, formation };
  }
  return undefined;
}

/** Whether a concept suits the offense's run schemes. */
const schemeFits = (c: LibraryConcept, scheme: Scheme) => scheme === "both" || !SCHEME_OF[c.id] || SCHEME_OF[c.id] === scheme;

/** How many runs, out of the plays. */
export const runCount = (size: number, balance: Balance) => Math.round(size * { run: 0.6, balanced: 0.45, pass: 0.3 }[balance]);

/**
 * The concepts for the offense, in the order they'd be listed: the quarterback's (read options, designed runs
 * and bootlegs, which his answer sets the number of) always, then the base runs and passes to fill the rest.
 */
export function pickConcepts(a: BuilderAnswers): LibraryConcept[] {
  const usable = (id: string) => {
    const c = LIBRARY.find((x) => x.id === id);
    return c && schemeFits(c, a.scheme) && placement(c, a) ? c : undefined;
  };
  const pick = (ids: readonly string[]) => ids.map(usable).filter((c): c is LibraryConcept => c !== undefined);
  const qbRuns = pick([...READ_OPTIONS[a.quarterback], ...QB_RUNS[a.quarterback]]);
  const boots = pick(BOOTS[a.quarterback]);
  const runs = pick(RUN_ORDER);
  const passes = pick(PASS_ORDER);

  let wantRuns = Math.max(runCount(a.size, a.balance), qbRuns.length);
  let wantPasses = Math.max(a.size - wantRuns, boots.length);
  // Short of one kind, make it up with the other.
  const runSupply = qbRuns.length + runs.length, passSupply = boots.length + passes.length;
  if (wantRuns > runSupply) { wantPasses += wantRuns - runSupply; wantRuns = runSupply; }
  if (wantPasses > passSupply) { wantRuns = Math.min(runSupply, wantRuns + wantPasses - passSupply); wantPasses = passSupply; }

  return [
    ...runs.slice(0, Math.max(0, wantRuns - qbRuns.length)), ...qbRuns,
    ...passes.slice(0, Math.max(0, wantPasses - boots.length)), ...boots,
  ];
}

/**
 * The playbook: each concept placed for the offense, named for its personnel and formation, and run both ways,
 * to the right as drawn and flipped to the left, one after the other.
 */
export function buildPlaybook(a: BuilderAnswers, newId?: () => string): Play[] {
  return pickConcepts(a).flatMap((c) => {
    const where = placement(c, a);
    if (!where) return [];
    const play = playFromConcept(c, newId?.());
    const placed = withAutoName(play, withFormation({ ...play, personnel: where.personnel }, where.formation));
    return newId ? bothSides(placed, newId) : bothSides(placed);
  });
}
