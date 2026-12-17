import { describe, expect, it } from "bun:test";
import { PERSONNEL_IDS, playbookSchema } from "@situational-football/schemas";
import {
  FORMATION_IDS, GAPS, LIBRARY, RUN_FRONT, lineup, playerLabel, PLAYBOOK_FORMATIONS, addMotionPoint, addPoint, blankPlay, bothSides, namePrefix, withAutoName, canRun, copyPlay, playMotion, removeMotionPoint, snapSpot, formationsFor, libraryConcept, movePaths,
  playFromConcept, playKind, playPaths, playProgression, readOrder, removeLastPoint, spotsOf, withFormation, withKind, withPersonnel,
} from "../src/playbook";

describe("the library", () => {
  it("has every pass concept from Beat the coverage and the common runs", () => {
    const names = LIBRARY.map((c) => c.name);
    for (const n of ["Smash", "Mesh", "Four Verticals", "Inside Zone", "Outside Zone", "Power", "Counter", "Duo", "Trap", "Iso", "Toss Sweep", "Draw"]) {
      expect(names).toContain(n);
    }
    expect(new Set(LIBRARY.map((c) => c.id)).size).toBe(LIBRARY.length);
  });

  it("gives each concept a use case and a progression whose players all have a path", () => {
    for (const c of LIBRARY) {
      expect(c.when.length).toBeGreaterThan(20);
      expect(c.progression.length).toBeGreaterThan(0);
      for (const s of c.progression) expect(c.paths[s.player]).toBeDefined();
      expect(PLAYBOOK_FORMATIONS[c.formation].personnel).toContain(c.personnel);
    }
  });

  it("gives each run a ball carrier, from a formation with a back in the backfield", () => {
    for (const c of LIBRARY.filter((c) => c.kind === "run")) {
      expect(Object.values(c.paths).some((p) => p.kind === "carry")).toBe(true);
      expect(canRun(c.formation)).toBe(true);
    }
  });

  it("names the coverages a pass concept beats, from its grades", () => {
    expect(libraryConcept("smash")?.beats).toContain("cover-2");
    expect(libraryConcept("four-verts")?.struggles).toContain("cover-4");
  });
});

describe("personnel and formations", () => {
  it("every grouping has formations, and a run never gets one without a back in the backfield", () => {
    for (const p of PERSONNEL_IDS) {
      expect(formationsFor(p, null).length).toBeGreaterThan(0);
      for (const f of formationsFor(p, "run")) expect(canRun(f)).toBe(true);
    }
    expect(formationsFor("11", "run")).not.toContain("gun-empty");
    expect(formationsFor("11", "pass")).toContain("gun-empty");
  });

  it("changing personnel moves the play to a formation that suits it", () => {
    const power = playFromConcept(libraryConcept("power")!, "p1");
    const twelve = withPersonnel(power, "12");
    expect(PLAYBOOK_FORMATIONS[twelve.formation].personnel).toContain("12");
    expect(canRun(twelve.formation)).toBe(true);
    // Same personnel: same formation.
    expect(withPersonnel(power, "21").formation).toBe("i-form");
  });
});

describe("moving paths between formations", () => {
  it("keeps each step from the player's spot, and mirrors a receiver who changes sides", () => {
    const smash = libraryConcept("smash")!;
    const moved = movePaths(smash.paths, "gun-doubles", "gun-trips");
    // H moves from the left slot to the right: his corner route now breaks to the right sideline.
    const end = (f: typeof FORMATION_IDS[number], paths: typeof moved) => {
      const [x, y] = spotsOf(f).H;
      const last = paths.H!.points.at(-1)!;
      return [x + last[0], y + last[1]];
    };
    expect(end("gun-doubles", smash.paths)[0]).toBeLessThan(0);
    expect(end("gun-trips", moved)[0]).toBeGreaterThan(0);
    // Nothing runs past the sideline.
    for (const [p, path] of Object.entries(moved)) {
      const [x] = spotsOf("gun-trips")[p as "H"];
      for (const [dx] of path.points) expect(Math.abs(x + dx)).toBeLessThanOrEqual(26);
    }
  });

  it("a fullback's lead block becomes a block on his man when he's split out", () => {
    const iso = libraryConcept("iso")!;
    const moved = movePaths(iso.paths, "i-form", "gun-doubles");
    expect(moved.H).toEqual({ kind: "block", points: [[0, 4]] });
  });

  it("drawn paths follow the players; a concept's are placed afresh", () => {
    const drawn = { ...blankPlay("b1"), paths: { Z: { kind: "route" as const, points: [[0, 10] as [number, number]] } } };
    const moved = withFormation(drawn, "gun-trips");
    expect(moved.paths?.Z?.points).toEqual([[0, 10]]);
    const concept = withFormation(playFromConcept(libraryConcept("mesh")!, "m1"), "gun-trips");
    expect(concept.paths).toBeNull();
    expect(playPaths(concept).H).toBeDefined();
  });
});

describe("drawing", () => {
  it("adds and takes off points, and a drawn play's kind follows its paths", () => {
    let paths = addPoint({}, "RB", [3, 4], "carry");
    paths = addPoint(paths, "RB", [5, 8], "route");
    expect(paths.RB).toEqual({ kind: "carry", points: [[3, 4], [5, 8]] });
    expect(playKind({ concept: null, formation: "gun-doubles", paths })).toBe("run");
    paths = removeLastPoint(removeLastPoint(paths, "RB"), "RB");
    expect(paths.RB).toBeUndefined();
    expect(playKind({ concept: null, formation: "gun-doubles", paths })).toBeNull();
  });

  it("a play can be made a run or a pass, whatever it started as", () => {
    const smash = playFromConcept(libraryConcept("smash")!, "k1");
    expect(playKind(smash)).toBe("pass");
    const run = withKind(smash, "run");
    expect(playKind(run)).toBe("run");
    expect(playKind(withKind(run, "pass"))).toBe("pass");
    // A run needs a back in the backfield: an empty set moves to a formation that has one.
    const empty = { ...blankPlay("k2"), formation: "gun-empty" as const };
    expect(canRun(empty.formation)).toBe(false);
    expect(canRun(withKind(empty, "run").formation)).toBe(true);
    expect(canRun(withKind(blankPlay("k3"), "run").formation)).toBe(true);
    expect(playbookSchema.safeParse([run]).success).toBe(true);
    expect(playbookSchema.safeParse([{ ...run, kind: "punt" }]).success).toBe(false);
  });

  it("copies a play with a new id and everything else kept", () => {
    const orig = { ...withKind(playFromConcept(libraryConcept("smash")!, "c1"), "pass"), notes: "Hot vs blitz", flip: true };
    const c = copyPlay(orig, "c2");
    expect(c).toEqual({ ...orig, id: "c2", name: "11 Gun Doubles Smash Right (copy)" });
    expect(copyPlay({ ...orig, name: "x".repeat(60) }, "c3").name).toHaveLength(60);
  });

  it("a new drawn play starts in the chosen personnel, in a formation they can line up in", () => {
    for (const p of PERSONNEL_IDS) {
      const play = blankPlay("n1", p);
      if (formationsFor(p, null).length === 0) continue;
      expect(play.personnel).toBe(p);
      expect(formationsFor(p, null)).toContain(play.formation);
    }
    expect(blankPlay("n2").personnel).toBe("11");
  });

  it("a saved playbook passes its schema", () => {
    const plays = [playFromConcept(LIBRARY[0]!, "a1"), { ...blankPlay("a2"), paths: addPoint({}, "X", [0, 12], "route") }];
    expect(playbookSchema.safeParse(JSON.parse(JSON.stringify(plays))).success).toBe(true);
    expect(playbookSchema.safeParse([{ ...plays[0], formation: "wishbone" }]).success).toBe(false);
  });
});

describe("editing the progression", () => {
  it("uses the concept's until it's edited, and the edited one after", () => {
    const smash = playFromConcept(libraryConcept("smash")!, "s1");
    expect(playProgression(smash)).toEqual(libraryConcept("smash")!.progression);
    const edited = { ...smash, progression: [{ player: "X" as const, what: "Hitch first" }, { player: "H" as const, what: "Corner" }] };
    expect(playProgression(edited).map((s) => s.player)).toEqual(["X", "H"]);
    expect(readOrder(playProgression(edited))).toEqual({ X: 1, H: 2 });
    // Reset: back to the concept's.
    expect(playProgression({ ...edited, progression: null })).toEqual(libraryConcept("smash")!.progression);
  });

  it("numbers each player by his first read, and a drawn play starts with none", () => {
    expect(readOrder([{ player: "RB", what: "" }, { player: "Y", what: "" }, { player: "RB", what: "" }])).toEqual({ RB: 1, Y: 2 });
    expect(playProgression(blankPlay("b2"))).toEqual([]);
  });

  it("plays saved before progressions could be edited still load", () => {
    const { progression: _, ...old } = playFromConcept(LIBRARY[0]!, "o1");
    expect(playbookSchema.safeParse([old]).success).toBe(true);
    const withSteps = { ...old, progression: [{ player: "Z", what: "Go" }] };
    expect(playbookSchema.safeParse([withSteps]).success).toBe(true);
    expect(playbookSchema.safeParse([{ ...old, progression: [{ player: "LB", what: "?" }] }]).success).toBe(false);
  });
});

describe("runs against the defense", () => {
  it("every block on a run ends on a defender, so it's clear who blocks whom", () => {
    const front = Object.values(RUN_FRONT).map((d) => d.at);
    for (const c of LIBRARY.filter((c) => c.kind === "run" && c.id !== "draw")) {
      const spots = spotsOf(c.formation);
      for (const [p, path] of Object.entries(c.paths)) {
        if (path.kind !== "block" || !["LT", "LG", "C", "RG", "RT", "Y", "H"].includes(p) || Math.abs(spots[p as "Y"][0]) > 10) continue;
        const [x, y] = spots[p as "Y"], [dx, dy] = path.points.at(-1)!;
        const near = Math.min(...front.map(([fx, fy]) => Math.hypot(x + dx - fx, y + dy - fy)));
        expect(`${c.id} ${p}: ${near.toFixed(1)}`).toBe(`${c.id} ${p}: ${Math.min(near, 1).toFixed(1)}`);
      }
    }
  });

  it("an option run leaves its read key unblocked, and gives the quarterback a keep", () => {
    const options = LIBRARY.filter((c) => c.readKey);
    expect(options.map((c) => c.name)).toEqual(["Zone Read", "Inverted Veer", "Speed Option"]);
    for (const c of options) {
      const spots = spotsOf(c.formation);
      const key = RUN_FRONT[c.readKey!].at;
      for (const [p, path] of Object.entries(c.paths)) {
        if (path.kind !== "block") continue;
        const [x, y] = spots[p as "Y"], [dx, dy] = path.points.at(-1)!;
        expect(`${c.id} ${p} ${Math.hypot(x + dx - key[0], y + dy - key[1]) > 1}`).toBe(`${c.id} ${p} true`);
      }
      expect(c.paths.QB?.kind).toBe("carry");
    }
  });

  it("has bootlegs, each with the quarterback rolling out", () => {
    for (const id of ["waggle", "naked-boot", "boot-leak"]) {
      const c = libraryConcept(id)!;
      expect(c.kind).toBe("pass");
      expect(c.paths.QB?.kind).toBe("carry");
    }
  });

  it("names the A to D gaps on both sides of the ball", () => {
    expect(GAPS.map((g) => g.label).join("")).toBe("AABBCCDD");
  });
});

describe("play names", () => {
  it("start with the personnel and formation, and end with the direction", () => {
    expect(playFromConcept(libraryConcept("power")!, "p1").name).toBe("21 I-Right Power Right");
    expect(playFromConcept(libraryConcept("smash")!, "p2").name).toBe("11 Gun Doubles Smash Right");
    expect(blankPlay("p3", "12").name).toBe("12 Gun Doubles");
    expect(namePrefix({ personnel: "11", formation: "gun-trips", flip: true })).toBe("11 Gun Trips Left");
  });

  it("a play added from the library comes to the right and to the left", () => {
    let n = 0;
    const [right, left] = bothSides(playFromConcept(libraryConcept("smash")!, "s1"), () => `s${++n + 1}`);
    expect([right.name, right.flip]).toEqual(["11 Gun Doubles Smash Right", false]);
    expect([left.name, left.flip, left.id]).toEqual(["11 Gun Doubles Smash Left", true, "s2"]);
    const [, trips] = bothSides({ ...playFromConcept(libraryConcept("flood")!, "t1"), formation: "gun-trips", name: "11 Gun Trips Right Flood Right" });
    expect(trips.name).toBe("11 Gun Trips Left Flood Left");
  });

  it("follow the personnel, formation and flip, and leave a name written by hand alone", () => {
    const power = playFromConcept(libraryConcept("power")!, "p4");
    const flipped = withAutoName(power, { ...power, flip: true });
    expect(flipped.name).toBe("21 I-Left Power Left");
    const strong = withAutoName(flipped, withFormation(flipped, "offset-i"));
    expect(strong.name).toBe("21 Strong I Left Power Left");
    const own = { ...power, name: "Goal-line power" };
    expect(withAutoName(own, { ...own, flip: true }).name).toBe("Goal-line power");
    // Typing in the name is never undone.
    expect(withAutoName(power, { ...power, name: "21 I-Right Power Right Tag" }).name).toBe("21 I-Right Power Right Tag");
  });
});

describe("pre-snap motion", () => {
  it("puts one player in motion at a time, and his path starts where the motion ends", () => {
    let m = addMotionPoint(null, "Z", [-6, 0]);
    m = addMotionPoint(m, "Z", [-9, -1]);
    expect(m).toEqual({ player: "Z", points: [[-6, 0], [-9, -1]] });
    expect(snapSpot([21, -1.8], "Z", m)).toEqual([12, -2.8]);
    expect(snapSpot([-21, 0], "X", m)).toEqual([-21, 0]);
    // Another player: the motion moves to him.
    expect(addMotionPoint(m, "H", [3, 0])).toEqual({ player: "H", points: [[3, 0]] });
    expect(removeMotionPoint(removeMotionPoint(m))).toBeNull();
  });

  it("keeps a concept's motion until it's changed, and none once it's erased", () => {
    const jet = playFromConcept(libraryConcept("jet-sweep")!, "m1");
    expect(playMotion(jet)?.player).toBe("H");
    expect(playMotion({ ...jet, motion: null })).toBeNull();
    expect(playMotion(blankPlay("m2"))).toBeNull();
  });

  it("only a skill player can go in motion, and a play with motion passes its schema", () => {
    const play = { ...blankPlay("m3"), motion: { player: "Z" as const, points: [[-6, 0] as [number, number]] } };
    expect(playbookSchema.safeParse([play]).success).toBe(true);
    expect(playbookSchema.safeParse([{ ...play, motion: { player: "LT", points: [[1, 0]] } }]).success).toBe(false);
    expect(playbookSchema.safeParse([{ ...play, motion: { player: "Z", points: [] } }]).success).toBe(false);
  });

  it("the jet sweep's carrier takes the ball from where his motion ends", () => {
    const c = libraryConcept("jet-sweep")!;
    const start = snapSpot(spotsOf(c.formation).H, "H", c.motion!);
    const [dx, dy] = c.paths.H!.points[0]!;
    expect(Math.hypot(start[0] + dx - 0.5, start[1] + dy + 3.2)).toBeLessThan(0.01);
  });
});

describe("player letters", () => {
  it("the back is the H and the second back or move player is the F, in every personnel grouping", () => {
    for (const p of PERSONNEL_IDS) {
      expect(playerLabel("RB", p)).toBe("H");
      expect(playerLabel("H", p)).toBe("F");
      expect(playerLabel("Y", p)).toBe("Y");
      expect(playerLabel("Z", p)).toBe("Z");
    }
    expect(playerLabel("X", "11")).toBe("X");
    // 22 personnel: the X spot is a third tight end.
    expect(playerLabel("X", "22")).toBe("U");
  });
});

describe("on and off the line", () => {
  it("every formation has seven on the line: the five linemen and the two end men", () => {
    for (const f of FORMATION_IDS) {
      const { on } = lineup(f);
      expect(`${f}: ${on.length}`).toBe(`${f}: 7`);
      for (const p of ["LT", "LG", "C", "RG", "RT"] as const) expect(on).toContain(p);
      // The two skill players on the line are its end men, one on each side: neither is covered up.
      const spots = spotsOf(f);
      const ends = on.filter((p) => !["LT", "LG", "C", "RG", "RT"].includes(p)).map((p) => spots[p][0]);
      expect(ends.some((x) => x < -4) && ends.some((x) => x > 4)).toBe(true);
    }
  });

  it("puts every player off the line a clear step behind it", () => {
    for (const f of FORMATION_IDS) {
      for (const p of lineup(f).off) expect(spotsOf(f)[p][1]).toBeLessThanOrEqual(-1.8);
    }
  });
});
