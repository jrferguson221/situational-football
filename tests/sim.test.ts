import { describe, expect, it } from "bun:test";
import {
  availableCalls, bestCall, bestScored, TIE, evaluateCallsAtSnap, PASS_ODDS, biggestSwing, noGainCalls, ranked, compression, coverageFor, goalLineRunChance, passOdds, recommend, wpOf, evaluateCalls, explain, fgMakeChance, FG_EXTRA_YARDS, seededRng, step, winProbability, evaluateTry, policy, runShape, snapDelay, FG_TIMEOUT_AT, DEFAULT_SIM, tryPolicy, CLOSE, SPECIAL_TEAMS, type GameState,
} from "../src/sim";

const base: GameState = {
  clock: 105, running: true, poss: "you", down: 1, toGo: 10, ytg: 75, margin: -3, timeouts: { you: 2, opp: 3 }, over: false,
};
const rng = () => seededRng(42);

describe("step", () => {
  it("a leading team's kneel drains the play clock, then the trailing defense calls timeout", () => {
    const r = step({ ...base, clock: 100, margin: 3 }, "kneel", rng());
    // 100 - 39 - 2
    expect(r.state).toMatchObject({ clock: 59, down: 2, running: false, timeouts: { you: 2, opp: 2 } });
  });

  it("the two-minute warning stops the clock before the snap, and no play runs", () => {
    const g = { ...base, clock: 150, margin: 3 };
    const r = step(g, "kneel", rng());
    expect(r.twoMinuteWarning).toBe(true);
    expect(r.text).toBe("Two-minute warning.");
    // Same down and spot, 2:00 on a stopped clock: the next play is called from there.
    expect(r.state).toEqual({ ...g, clock: 120, running: false });
  });

  it("a timeout stops the clock right away and uses one up", () => {
    const r = step(base, "timeout", rng());
    expect(r.state).toMatchObject({ clock: 105, running: false, timeouts: { you: 1, opp: 3 } });
  });

  it("a spike costs a down and stops the clock", () => {
    const r = step(base, "spike", rng());
    expect(r.state).toMatchObject({ clock: 94, down: 2, running: false }); // 105 - 10 - 1
  });

  it("ends the game when the clock runs out before the snap", () => {
    const r = step({ ...base, clock: 30, margin: 3, timeouts: { you: 3, opp: 0 } }, "kneel", rng());
    expect(r.state.over).toBe(true);
  });
});

describe("availableCalls", () => {
  it("offers a timeout only with one left, a spike only before 4th down, and kicks only from sensible spots", () => {
    // A kneel only when it ends the game: not trailing, and not tied or ahead with time left for the other team.
    expect(availableCalls({ ...base, timeouts: { you: 0, opp: 3 }, down: 4 })).toEqual(["run", "pass-screen", "pass-sideline", "pass-middle", "pass-play-action", "pass-deep", "punt"]);
    expect(availableCalls({ ...base, margin: 0 })).not.toContain("kneel");
    expect(availableCalls({ ...base, margin: 3 })).not.toContain("kneel");
    expect(availableCalls({ ...base, margin: 3, clock: 60, timeouts: { you: 2, opp: 0 } })).toContain("kneel");
    expect(availableCalls({ ...base, margin: 0, ytg: 80, clock: 25 })).toContain("kneel");
    expect(availableCalls({ ...base, ytg: 20 })).toContain("fg");
    expect(availableCalls({ ...base, ytg: 20 })).not.toContain("punt");
  });
});

describe("win probability", () => {
  it("is certain when kneel-downs run out the clock, and the best call is to kneel", () => {
    const g = { ...base, clock: 110, margin: 3, timeouts: { you: 3, opp: 0 } };
    const values = evaluateCalls(g, 200);
    expect(bestCall(values)).toBe("kneel");
    expect(wpOf(values, "kneel")).toBe(1);
  });

  it("is low for a two-score deficit with seconds left", () => {
    expect(winProbability({ ...base, clock: 20, margin: -9 }, 300)).toBeLessThan(0.02);
  });

  it("gives the same estimates for the same situation", () => {
    expect(evaluateCalls(base, 100)).toEqual(evaluateCalls(base, 100));
  });

  it("field goals get harder with distance", () => {
    expect(fgMakeChance(10)).toBeGreaterThan(0.95);
    expect(fgMakeChance(35)).toBeLessThan(fgMakeChance(25));
  });
});

describe("explain", () => {
  it("prefers stopping the clock when you need to kick with time running out", () => {
    const g: GameState = { ...base, clock: 10, ytg: 20, toGo: 10, down: 2, margin: -1, timeouts: { you: 1, opp: 3 } };
    const values = evaluateCalls(g, 300);
    expect(bestCall(values)).toBe("timeout");
    const x = explain(g, "pass-middle", values);
    expect(x.verdict).toBe("worse");
    expect(x.headline).toContain("Timeout");
  });

  it("calls out a timeout wasted with the clock already stopped", () => {
    const g = { ...base, running: false, clock: 300, margin: 7 };
    const x = explain(g, "timeout", evaluateCalls(g, 200));
    expect(x.reasons.map((r) => r.text).join(" ")).toContain("already stopped");
  });
});

describe("biggestSwing", () => {
  it("finds the call with the largest gain or loss, counting the last call to the end of the drive", () => {
    // Calls: a 0.30 → 0.35 (+5), b 0.35 → 0.20 (-15), c 0.20 → 0.30 (+10)
    const steps = [{ item: "a", before: 0.3 }, { item: "b", before: 0.35 }, { item: "c", before: 0.2 }];
    expect(biggestSwing(steps, 0.3)).toMatchObject({ item: "b", index: 1, before: 0.35, after: 0.2 });
    expect(biggestSwing(steps, 0.9)).toMatchObject({ item: "c", index: 2, after: 0.9 });
    expect(biggestSwing([], 1)).toBeNull();
  });
});

describe("recommend", () => {
  it("recommends kneeling when kneel-downs end the game, and flags a pass to avoid", () => {
    const g: GameState = { ...base, clock: 110, margin: 3, timeouts: { you: 3, opp: 0 } };
    const r = recommend(g, evaluateCalls(g, 300));
    expect(r.best).toBe("kneel");
    expect(r.wp).toBe(1);
    expect(r.reason.text).toContain("run out the clock");
    expect(r.reason.section).toBe("running-out-the-clock");
  });

  it("lists clearly worse calls to avoid, with reasons", () => {
    const g: GameState = { ...base, clock: 10, ytg: 20, toGo: 10, down: 2, margin: -1, timeouts: { you: 1, opp: 3 } };
    const r = recommend(g, evaluateCalls(g, 300));
    expect(r.best).toBe("timeout");
    // A pass that can't reach the end zone or set up the kick in time is clearly worse.
    expect(r.avoid.length).toBeGreaterThan(0);
    for (const a of r.avoid) expect(a.reason.text.length).toBeGreaterThan(0);
  });
});

describe("deep pass", () => {
  it("is the best call on the last play when you need a touchdown from far out", () => {
    // With 3 seconds there's no time for a sideline throw to set up another play.
    const g: GameState = { ...base, clock: 3, running: false, ytg: 45, toGo: 10, margin: -5, timeouts: { you: 0, opp: 3 } };
    const values = evaluateCalls(g, 1000);
    expect(bestCall(values)).toBe("pass-deep");
    expect(explain(g, "pass-deep", values).reasons[0]?.text).toContain("one shot");
    expect(explain(g, "pass-deep", values).reasons[0]?.section).toBe("hail-mary");
    expect(["timeout", "spike"]).not.toContain(recommend(g, values).runnerUp?.call);
  });

  const completionRate = (g: GameState) => {
    let completions = 0;
    for (let i = 0; i < 4000; i++) {
      const r = step({ ...g, running: false, ytg: 99, toGo: 10 }, "pass-deep", seededRng(i));
      if (r.state.poss === "you" && 99 - r.state.ytg >= 20) completions++;
    }
    return completions / 4000;
  };

  it("completes about a third of the time against a normal defense", () => {
    const rate = completionRate({ ...base, clock: 600 });
    expect(rate).toBeGreaterThan(0.3);
    expect(rate).toBeLessThan(0.4);
  });

  it("completes less against a prevent defense (the defense leads in the last 4 minutes), as in real games", () => {
    // Real deep passes: about 36% complete normally, 28% against prevent (before the sacks counted here).
    const prevent = completionRate({ ...base, clock: 200, margin: -3 });
    const normal = completionRate({ ...base, clock: 600 });
    expect(prevent).toBeGreaterThan(0.24);
    expect(prevent).toBeLessThan(0.32);
    expect(prevent).toBeLessThan(normal - 0.02);
    // When you're the one ahead, the defense is chasing the game and doesn't play prevent.
    expect(completionRate({ ...base, clock: 200, margin: 3 })).toBeGreaterThan(0.3);
  });
});

describe("call values", () => {
  it("are never empty while the game is on, and evaluating a finished game is an error", () => {
    expect(evaluateCalls(base, 10).length).toBeGreaterThan(0);
    expect(() => evaluateCalls({ ...base, over: true }, 10)).toThrow(RangeError);
  });

  it("can't look up a call that wasn't available", () => {
    const values = evaluateCalls({ ...base, timeouts: { you: 0, opp: 3 } }, 10);
    expect(() => wpOf(values, "timeout")).toThrow(RangeError);
  });
});

describe("tie-breaking", () => {
  it("prefers a punt to going for it when they're tied", () => {
    expect(bestCall([{ call: "pass-middle", wp: 0.766 }, { call: "punt", wp: 0.7663 }, { call: "run", wp: 0.7 }])).toBe("punt");
  });

  it("still picks a clearly better call over a preferred one", () => {
    expect(bestCall([{ call: "kneel", wp: 0.5 }, { call: "pass-deep", wp: 0.6 }])).toBe("pass-deep");
  });
});

describe("timeouts", () => {
  const trailing: GameState = { ...base, running: false, clock: 105, ytg: 75, margin: -3, timeouts: { you: 2, opp: 3 } };

  it("are worth something when trailing: more timeouts never means a lower win probability", () => {
    const wp = (you: number) => bestScored(evaluateCalls({ ...trailing, timeouts: { you, opp: 3 } }, 500)).wp;
    const [three, two, one, zero] = [wp(3), wp(2), wp(1), wp(0)];
    expect(three).toBeGreaterThanOrEqual(two);
    expect(two).toBeGreaterThanOrEqual(one);
    expect(one).toBeGreaterThan(zero);
  });

  it("taking one with the clock stopped costs a timeout: it scores the same best play with one fewer, never more", () => {
    const values = evaluateCalls(trailing, 500);
    const oneFewer = bestScored(evaluateCalls({ ...trailing, timeouts: { you: 1, opp: 3 } }, 500)).wp;
    // It's the best play from here, run with one fewer timeout: at most what one fewer is worth, and close to it.
    // (The best call prefers the one that spends least among calls within TIE of the top, so allow that much.)
    expect(wpOf(values, "timeout")).toBeLessThanOrEqual(oneFewer + TIE);
    expect(oneFewer - wpOf(values, "timeout")).toBeLessThan(0.02);
    expect(wpOf(values, "timeout")).toBeLessThan(bestScored(values).wp);
  });

  it("a wasted timeout is called out as a mistake, even when it only costs a point or two", () => {
    const values = evaluateCalls(trailing, 500);
    const x = explain(trailing, "timeout", values);
    expect(x.verdict).toBe("worse");
    expect(x.reasons.map((r) => r.text).join(" ")).toContain("already stopped");
    expect(recommend(trailing, values).avoid.map((a) => a.call)).toContain("timeout");
  });
});

describe("tied late in your own end", () => {
  const tied: GameState = { ...base, margin: 0, ytg: 75, toGo: 10, down: 1, timeouts: { you: 2, opp: 2 } };

  it("a kneel with under 30 seconds left takes it to overtime: the team keeps kneeling", () => {
    expect(wpOf(evaluateCalls({ ...tied, clock: 25, running: false }, 500), "kneel")).toBe(0.5);
    expect(policy({ ...tied, clock: 28, running: true, down: 2 })).toBe("kneel");
  });

  it("plays on with 0:30 to 1:00 left, as real tied teams do (and win about 59%)", () => {
    expect(policy({ ...tied, clock: 55, running: false, down: 1 })).not.toBe("kneel");
    expect(bestScored(evaluateCalls({ ...tied, clock: 55, running: false }, 1500)).wp).toBeGreaterThan(0.53);
  });

  it("punts on 4th down instead of kneeling it over on downs", () => {
    expect(policy({ ...tied, clock: 40, running: true, down: 4, toGo: 11 })).toBe("punt");
    expect(policy({ ...tied, clock: 200, running: false, down: 4, toGo: 6, ytg: 70 })).toBe("punt");
  });

  it("a free clock stop doesn't cost a tied team win probability", () => {
    // With the clock stopped instead of running, the team could still kneel: more time can't hurt much.
    // It can hurt a little: tied, the time a stopped clock saves is there for the other team too, and both
    // teams use spare time well. At 1:10 from your own 25, a stopped clock costs about 3.5 points (at 6,000
    // games): the snap comes at 1:10 instead of 0:52.
    for (const clock of [35, 50, 70]) {
      const running = bestScored(evaluateCalls({ ...tied, clock, running: true }, 1500)).wp;
      const stopped = bestScored(evaluateCalls({ ...tied, clock, running: false }, 1500)).wp;
      expect(stopped).toBeGreaterThan(running - 0.05);
    }
  });
});

describe("needing a touchdown in range", () => {
  it("more time never costs much: the team throws at the end zone from 0:45 in", () => {
    const g: GameState = { ...base, running: false, ytg: 30, margin: -4, timeouts: { you: 1, opp: 2 } };
    const wp = (clock: number) => bestScored(evaluateCalls({ ...g, clock }, 1500)).wp;
    expect(policy({ ...g, clock: 44 })).toBe("pass-deep");
    // A little lower with more time: a touchdown with 0:40 left gives them time to answer with a field goal.
    expect(wp(50)).toBeGreaterThan(wp(32) - 0.035);
  });
});

describe("Hail Mary", () => {
  it("a last-play heave scores about 1 in 25 from 45 yards and about 1 in 11 from 25, as in 2022-26", () => {
    const rate = (ytg: number) => {
      let tds = 0;
      for (let i = 0; i < 4000; i++) {
        const r = step({ ...base, clock: 3, running: false, ytg, toGo: 10, margin: -5 }, "pass-deep", seededRng(i));
        if (r.driveEnded === "Touchdown") tds++;
      }
      return tds / 4000;
    };
    expect(rate(45)).toBeGreaterThan(0.02);
    expect(rate(45)).toBeLessThan(0.06);
    expect(rate(25)).toBeGreaterThan(0.06);
    expect(rate(25)).toBeLessThan(0.12);
  });
});

describe("field position", () => {
  const goalToGo = (ytg: number): GameState => ({ ...base, clock: 600, running: false, down: 1, toGo: Math.min(10, ytg), ytg, margin: 0 });
  const tdRate = (ytg: number, call: "run" | "pass-middle" | "pass-deep") => {
    let tds = 0;
    for (let i = 0; i < 6000; i++) if (step(goalToGo(ytg), call, seededRng(i)).driveEnded === "Touchdown") tds++;
    return tds / 6000;
  };

  it("runs near the goal line score about as often as in the NFL: ~60% from the 1, ~35% from the 3", () => {
    expect(tdRate(1, "run")).toBeGreaterThan(0.5);
    expect(tdRate(1, "run")).toBeLessThan(0.66);
    expect(tdRate(3, "run")).toBeGreaterThan(0.28);
    expect(tdRate(3, "run")).toBeLessThan(0.4);
  });

  it("the explainer's goal-line run chance matches the simulation", () => {
    for (const ytg of [1, 3, 5]) expect(Math.abs(goalLineRunChance(ytg) - tdRate(ytg, "run"))).toBeLessThan(0.03);
  });

  it("pass completions get harder the closer you get, and deep passes become end-zone throws", () => {
    expect(compression(45)).toBe(1);
    expect(compression(10)).toBeLessThan(compression(15));
    expect(compression(1)).toBeCloseTo(0.6, 10);
    expect(passOdds("normal", "pass-middle", 3).complete).toBeLessThan(passOdds("normal", "pass-middle", 45).complete);
    expect(passOdds("normal", "pass-deep", 20).complete).toBeCloseTo(0.25, 10);
    expect(tdRate(3, "pass-deep")).toBeLessThan(tdRate(3, "pass-middle"));
  });

  it("a defense doesn't play prevent in the red zone: there's no deep field to protect", () => {
    const late: GameState = { ...base, clock: 100, margin: -3 };
    expect(coverageFor({ ...late, ytg: 40 }, 100)).toBe("prevent");
    // Still an obvious passing situation, trailing late, but not prevent.
    expect(coverageFor({ ...late, ytg: 15 }, 100)).toBe("obvious");
  });
});

describe("a timeout with the clock stopped", () => {
  // Up 3 with 2:20 left, 1st & 10 at your 30, clock stopped: a timeout changes nothing, so it can't be best.
  const g: GameState = { ...base, clock: 140, running: false, down: 1, toGo: 10, ytg: 70, margin: 3, timeouts: { you: 3, opp: 3 } };
  const values = evaluateCalls(g, 500);

  it("never ranks above the play it can only match, even when it costs nothing", () => {
    const order = ranked(values).map((v) => v.call);
    expect(bestCall(values)).not.toBe("timeout");
    expect(order.indexOf("timeout")).toBeGreaterThan(order.indexOf(bestCall(values)));
  });

  it("is always on the list of calls to avoid, with why", () => {
    const avoid = recommend(g, values).avoid.find((a) => a.call === "timeout");
    expect(avoid?.reason.text).toContain("already stopped");
  });

  it("is tagged as a no-gain call, along with a spike, only while the clock is stopped", () => {
    expect(noGainCalls(g)).toEqual(["timeout", "spike"]);
    expect(noGainCalls({ ...g, running: true })).toEqual([]);
  });
});

describe("calibrated pass odds", () => {
  const perThrow = (call: "pass-sideline" | "pass-middle" | "pass-deep" | "pass-play-action" | "pass-screen", coverage: "normal" | "obvious" | "prevent") => {
    const o = PASS_ODDS[coverage][call];
    return { completion: o.complete / (1 - o.sack), yardsPerCatch: o.minYards + o.extraYards, outOfBounds: o.outOfBounds, sack: o.sack };
  };

  it("match the 2025-26 NFL rates they were fitted to", () => {
    // Per throw, as in scripts/calibrate/passes.ts: completion %, yards per catch and catches out of bounds.
    expect(perThrow("pass-sideline", "normal").completion).toBeCloseTo(0.664, 2);
    expect(perThrow("pass-sideline", "normal").outOfBounds).toBeCloseTo(0.26, 2);
    expect(perThrow("pass-middle", "normal").completion).toBeCloseTo(0.695, 2);
    expect(perThrow("pass-deep", "normal").completion).toBeCloseTo(0.357, 2);
    expect(perThrow("pass-play-action", "normal").completion).toBeCloseTo(0.631, 2);
    expect(perThrow("pass-play-action", "normal").yardsPerCatch).toBeCloseTo(13, 0);
    expect(perThrow("pass-screen", "normal").completion).toBeCloseTo(0.864, 2);
  });

  it("make every pass harder when a pass is obvious, and play-action keeps only about half its edge", () => {
    for (const call of ["pass-sideline", "pass-middle", "pass-deep"] as const) {
      expect(perThrow(call, "obvious").sack).toBeGreaterThan(perThrow(call, "normal").sack);
      expect(perThrow(call, "obvious").completion).toBeLessThan(perThrow(call, "normal").completion);
    }
    // Yards per dropback, sacks costing about 7 yards: play-action's edge over a middle throw shrinks.
    const ypd = (call: "pass-middle" | "pass-play-action", c: "normal" | "obvious") => {
      const o = PASS_ODDS[c][call];
      return o.complete * (o.minYards + o.extraYards) - o.sack * 7;
    };
    const normalEdge = ypd("pass-play-action", "normal") - ypd("pass-middle", "normal");
    const obviousEdge = ypd("pass-play-action", "obvious") - ypd("pass-middle", "obvious");
    expect(normalEdge).toBeGreaterThan(0);
    expect(obviousEdge).toBeLessThan(normalEdge * 0.75);
    expect(obviousEdge).toBeGreaterThan(0);
  });

  it("knows an obvious passing situation: 3rd & long, or trailing or tied late", () => {
    expect(coverageFor({ ...base, clock: 900, down: 3, toGo: 8, margin: 3 }, 900)).toBe("obvious");
    expect(coverageFor({ ...base, clock: 250, down: 1, toGo: 10, margin: 0 }, 250)).toBe("obvious");
    expect(coverageFor({ ...base, clock: 900, down: 1, toGo: 10, margin: 0 }, 900)).toBe("normal");
  });
});

describe("3rd and 4th & short", () => {
  const conversions = (call: "run" | "pass-middle", toGo: number) => {
    let converted = 0;
    for (let i = 0; i < 4000; i++) {
      const g: GameState = { ...base, clock: 900, running: false, down: 3, toGo, ytg: 60, margin: 0 };
      if (step(g, call, seededRng(i)).state.down === 1) converted++;
    }
    return converted / 4000;
  };

  it("runs and passes convert at about the 2025-26 NFL rates", () => {
    // Real: runs 74% / 61% / 55% on 1 / 2 / 3 to go; passes 56% / 57% / 54%.
    expect(Math.abs(conversions("run", 1) - 0.74)).toBeLessThan(0.05);
    expect(Math.abs(conversions("run", 3) - 0.55)).toBeLessThan(0.05);
    expect(Math.abs(conversions("pass-middle", 2) - 0.57)).toBeLessThan(0.05);
  });
});

describe("field goals and long yardage, as calibrated", () => {
  it("make kicks at the 2022-26 NFL rates: about 73% from 50-54, 65% from 55-59", () => {
    expect(fgMakeChance(52 - FG_EXTRA_YARDS)).toBeCloseTo(0.732, 3);
    expect(fgMakeChance(57 - FG_EXTRA_YARDS)).toBeCloseTo(0.648, 3);
    expect(fgMakeChance(54 - FG_EXTRA_YARDS)).toBeGreaterThan(fgMakeChance(57 - FG_EXTRA_YARDS));
    expect(fgMakeChance(54 - FG_EXTRA_YARDS)).toBeLessThan(fgMakeChance(52 - FG_EXTRA_YARDS));
    expect(fgMakeChance(1)).toBeGreaterThan(0.99);
  });

  it("4th & 8 up 3 with 2:36 left: kicking a 54-yarder is close to going for it, not a costly mistake", () => {
    const g: GameState = { ...base, clock: 156, running: false, down: 4, toGo: 8, ytg: 36, margin: 3, timeouts: { you: 2, opp: 2 } };
    const v = evaluateCallsAtSnap(g, 1500);
    const best = bestScored(v).wp;
    expect(best - wpOf(v, "fg")).toBeLessThan(0.06);
  });

  it("middle throws on 3rd & long convert about as often as real ones (41% of throws on 3rd/4th & 7-10)", () => {
    let converted = 0;
    for (let i = 0; i < 4000; i++) {
      const g: GameState = { ...base, clock: 900, running: false, down: 3, toGo: 8, ytg: 60, margin: 0 };
      if (step(g, "pass-middle", seededRng(i)).state.down === 1) converted++;
    }
    // Per snap, so sacks (about 10% here) count against it: 41% of throws is about 37% of snaps.
    expect(Math.abs(converted / 4000 - 0.37)).toBeLessThan(0.05);
  });
});

describe("3rd and 4th down by yards to go, as calibrated", () => {
  const rate = (call: "run" | "pass-middle" | "pass-sideline", toGo: number) => {
    let converted = 0;
    for (let i = 0; i < 4000; i++) {
      const g: GameState = { ...base, clock: 900, running: false, down: 3, toGo, ytg: 60, margin: 0 };
      if (step(g, call, seededRng(i)).state.down === 1) converted++;
    }
    return converted / 4000;
  };

  it("on 3rd/4th & 4-6, runs and passes convert at the real rates, not the open-field ones", () => {
    // Real: runs 44% / 34% / 27% on 4 / 5 / 6 to go; middle throws about 58% and sideline 51% of throws.
    expect(Math.abs(rate("run", 4) - 0.44)).toBeLessThan(0.05);
    expect(Math.abs(rate("run", 6) - 0.27)).toBeLessThan(0.05);
    expect(Math.abs(rate("pass-middle", 5) / 0.94 - 0.58)).toBeLessThan(0.05);
    expect(Math.abs(rate("pass-sideline", 5) / 0.94 - 0.51)).toBeLessThan(0.05);
  });

  it("no prevent on 3rd or 4th and short: the defense guards the sticks", () => {
    const late: GameState = { ...base, clock: 181, running: false, down: 4, toGo: 5, ytg: 67, margin: -4 };
    expect(coverageFor(late, 181)).toBe("obvious");
    expect(coverageFor({ ...late, down: 1, toGo: 10 }, 181)).toBe("prevent");
    expect(coverageFor({ ...late, down: 3, toGo: 12 }, 181)).toBe("prevent");
  });
});

describe("kick or go for two", () => {
  const after = (margin: number, clock: number): GameState => ({
    clock, running: false, poss: "you", down: 1, toGo: 10, ytg: 75, margin, timeouts: { you: 2, opp: 2 }, over: false,
  });

  it("goes for two down 2 or up 1, and kicks tied or down 1", () => {
    for (const clock of [300, 120, 30]) {
      expect(evaluateTry(after(-2, clock)).best).toBe("two");
      expect(evaluateTry(after(1, clock)).best).toBe("two");
      expect(evaluateTry(after(0, clock)).best).toBe("kick");
    }
    for (const clock of [180, 120, 30]) expect(evaluateTry(after(-1, clock)).best).toBe("kick");
    // Down 1 with 5:00 left it's a toss-up.
    const early = evaluateTry(after(-1, 300));
    expect(Math.abs(early.two - early.kick)).toBeLessThan(0.01);
  });

  it("the simulations' rule agrees with the evaluator wherever the edge is clear", () => {
    for (let m = -12; m <= 12; m++) {
      for (const clock of [300, 120]) {
        const v = evaluateTry(after(m, clock), 2000);
        if (Math.abs(v.two - v.kick) >= CLOSE) expect(`${m}@${clock}:${tryPolicy(m)}`).toBe(`${m}@${clock}:${v.best}`);
      }
    }
    // 50 situations at 2,000 games each: a few seconds here, longer than Bun's 5-second default on a CI runner.
  }, 30_000);

  it("break-even conversion rate sits on the right side of the league rate", () => {
    const two = evaluateTry(after(-2, 120));
    const kick = evaluateTry(after(0, 120));
    expect(two.breakEven).not.toBeNull();
    expect(two.breakEven ?? 1).toBeLessThan(SPECIAL_TEAMS.twoPoint);
    expect(kick.breakEven ?? 1).toBeGreaterThan(SPECIAL_TEAMS.twoPoint);
  });

  it("with no time left, only the try decides the game", () => {
    const v = evaluateTry(after(-2, 0));
    expect(v.byPoints).toEqual([0, 0, 0.5]);
    expect(v.two).toBeCloseTo(SPECIAL_TEAMS.twoPoint * 0.5, 5);
  });
});

describe("draining for a field goal", () => {
  const inRange: GameState = { ...base, clock: 55, running: true, down: 1, toGo: 10, ytg: 25, margin: -2, timeouts: { you: 1, opp: 3 } };

  it("spreads the clock over the downs left instead of burning it all before one snap", () => {
    // 55 seconds, three snaps before a 4th-down kick: about 8 seconds a snap, not 35 before the first.
    expect(snapDelay(inRange, "run")).toBeLessThanOrEqual(10);
    expect(snapDelay({ ...inRange, down: 3, clock: 30 }, "run")).toBe(10);
  });

  it("lets the clock run down to 0:03 before its last timeout, at the kick", () => {
    const atKick = step({ ...inRange, clock: 14, down: 2 }, "timeout", seededRng(1));
    expect(atKick.state.clock).toBe(FG_TIMEOUT_AT);
    // Earlier, a timeout stops the clock where it is.
    expect(step(inRange, "timeout", seededRng(1)).state.clock).toBe(55);
  });

  it("keeps its timeout and drains rather than stopping the clock early", () => {
    const values = evaluateCalls(inRange, 1500);
    expect(wpOf(values, "run")).toBeGreaterThan(wpOf(values, "timeout") - 0.01);
    expect(wpOf(values, "fg")).toBeLessThan(wpOf(values, "run") - 0.05);
  });
});

describe("a defense facing a field-goal drain", () => {
  const draining: GameState = { ...base, clock: 70, running: false, down: 1, toGo: 10, ytg: 20, margin: -2, timeouts: { you: 2, opp: 3 } };
  /** The defense's timeouts after one in-bounds run, from a situation. */
  const afterRun = (g: GameState) => step(g, "run", seededRng(3), DEFAULT_SIM, { yards: 2, seconds: 5, outOfBounds: false, incomplete: false }).state;

  it("stops the clock to save time for its answer when the kick would beat it", () => {
    const s = afterRun(draining);
    expect(s.timeouts.opp).toBe(2);
    expect(s.running).toBe(false);
    expect(afterRun({ ...draining, margin: 0 }).timeouts.opp).toBe(2);
  });

  it("keeps its timeouts when the kick would only tie", () => {
    const s = afterRun({ ...draining, margin: -3 });
    expect(s.timeouts.opp).toBe(3);
    expect(s.running).toBe(true);
  });
});

describe("a run the defense expects", () => {
  it("gains less when the offense is ahead late: about 4 yards, more often stuffed", () => {
    const usual = runShape("normal", 75);
    const expected = runShape("normal", 75, null, true);
    expect(expected.mean).toBeLessThan(usual.mean);
    expect(expected.breakaway).toBeLessThan(usual.breakaway);
    // Near the goal line, the packed-line shape is the same for everyone.
    expect(runShape("normal", 3, null, true)).toEqual(runShape("normal", 3));
  });

  it("applies to a leading team in the last five minutes, and not to a trailing one", () => {
    const avg = (margin: number, clock: number) => {
      let yards = 0;
      for (let i = 0; i < 4000; i++) {
        const g: GameState = { ...base, clock, running: false, margin, ytg: 70, down: 1, toGo: 10 };
        const res = step(g, "run", seededRng(i));
        yards += res.state.poss === "you" ? 70 - res.state.ytg : 0;
      }
      return yards / 4000;
    };
    expect(avg(4, 200)).toBeLessThan(avg(-4, 200) - 0.6);
    expect(avg(4, 200)).toBeLessThan(avg(4, 400) - 0.6);
  });
});

describe("kneels and punts", () => {
  it("a tied team's kneel lets the play clock run, so two kneels from 0:57 end regulation", () => {
    const tied: GameState = { ...base, clock: 57, running: false, margin: 0, ytg: 90, down: 1, toGo: 10, timeouts: { you: 0, opp: 2 } };
    let s = step(tied, "kneel", seededRng(1)).state;
    s = step(s, "kneel", seededRng(2)).state;
    expect(s.over || s.clock <= 15).toBe(true);
    expect(step(s, "kneel", seededRng(3)).state.over).toBe(true);
  });

  it("offers a punt only on 4th down", () => {
    const at = { ...base, ytg: 60, running: false };
    expect(availableCalls({ ...at, down: 3 })).not.toContain("punt");
    expect(availableCalls({ ...at, down: 4 })).toContain("punt");
  });
});
