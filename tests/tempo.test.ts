import { describe, expect, it } from "bun:test";
import { availableCalls, evaluateCalls, playUntilYourBall, policy, scoreCallAtTempo, seededRng, step, wpOf, type GameState } from "../src/sim";

// Down 2 at the opponent's 20, 1:30 left and the clock running: a field goal wins.
const inRange: GameState = { clock: 90, running: true, poss: "you", down: 1, toGo: 10, ytg: 20, margin: -2, timeouts: { you: 2, opp: 1 }, over: false };

describe("kneel", () => {
  it("in field-goal range, only when kneel-downs can run the clock down to a kick that ties or wins", () => {
    // 1:30 left and the defense out of timeouts: three kneels drain it to the kick.
    const drain = { ...inRange, timeouts: { you: 2, opp: 0 } };
    expect(availableCalls(drain)).toContain("kneel");
    expect(availableCalls({ ...drain, margin: -3 })).toContain("kneel");
    // With all three of their timeouts, kneels can't get there: the kick would leave them time, so no kneel.
    expect(availableCalls({ ...inRange, timeouts: { you: 2, opp: 3 } })).not.toContain("kneel");
    // Down 7, a field goal doesn't help; out of range, there's no kick to set up.
    expect(availableCalls({ ...drain, margin: -7 })).not.toContain("kneel");
    expect(availableCalls({ ...drain, ytg: 60 })).not.toContain("kneel");
  });
});

describe("tempo", () => {
  it("drains the play clock to 1 second, or hurries, before the snap", () => {
    // A 4-second run from 1:00: snapped at 0:21 when draining (39 seconds off), 0:47 when hurrying (13).
    const g = { ...inRange, clock: 60, margin: -7 };
    const run = { yards: 3, seconds: 4, outOfBounds: false, incomplete: false };
    expect(step(g, "run", seededRng(1), undefined, run, "drain").state.clock).toBe(17);
    expect(step(g, "run", seededRng(1), undefined, run, "hurry").state.clock).toBe(43);
  });

  it("leaves the model's own pace alone on auto", () => {
    for (const call of ["run", "pass-sideline", "spike", "kneel"] as const) {
      expect(step(inRange, call, seededRng(3), undefined, undefined, "auto")).toEqual(step(inRange, call, seededRng(3)));
    }
    expect(scoreCallAtTempo(inRange, "run", "auto", 200)).toBeCloseTo(wpOf(evaluateCalls(inRange, 200), "run"), 10);
  });

  it("calls a drained timeout with 1 second on the play clock, or at 0:03 if that comes first", () => {
    const at = (clock: number, tempo: "drain" | "hurry") => step({ ...inRange, clock }, "timeout", seededRng(1), undefined, undefined, tempo).state.clock;
    expect(at(90, "drain")).toBe(51);
    expect(at(30, "drain")).toBe(3);
    expect(at(2, "drain")).toBe(2);
    // Draining past 2:00 stops at the two-minute warning.
    expect(at(140, "drain")).toBe(120);
    // A hurried timeout stops it right now, even when the model would wait for 0:03.
    expect(at(15, "hurry")).toBe(15);
    expect(step({ ...inRange, clock: 15 }, "timeout", seededRng(1)).state.clock).toBe(3);
  });

  it("down 2 in field-goal range: draining the clock on a run beats hurrying it", () => {
    const drain = scoreCallAtTempo(inRange, "run", "drain", 400);
    const hurry = scoreCallAtTempo(inRange, "run", "hurry", 400);
    expect(drain).toBeGreaterThan(hurry);
  });
});

describe("needing a touchdown at the goal line late", () => {
  // Down 7 with 1:01 left, 2nd & 1 at the opponent's 5, your three timeouts against none of theirs.
  const atTheFive: GameState = { clock: 61, running: true, poss: "you", down: 2, toGo: 1, ytg: 5, margin: -7, timeouts: { you: 3, opp: 0 }, over: false };

  it("doesn't call timeout: scoring right away would only leave them time to answer", () => {
    const values = evaluateCalls(atTheFive, 1500);
    const best = [...values].sort((a, b) => b.wp - a.wp)[0]!;
    expect(best.call).not.toBe("timeout");
    expect(wpOf(values, "run")).toBeGreaterThan(wpOf(values, "timeout"));
  });

  it("plays the goal line instead of throwing at the end zone every down", () => {
    const at = (ytg: number, timeouts: number, clock = 17): GameState =>
      ({ ...atTheFive, clock, running: false, down: 1, toGo: ytg, ytg, timeouts: { you: timeouts, opp: 0 } });
    expect(policy(at(1, 2))).toBe("run");
    expect(policy(at(2, 1))).toBe("run");
    expect(policy(at(2, 0))).toBe("pass-middle");
    expect(policy(at(8, 2))).toBe("pass-middle");
    expect(policy(at(14, 2))).toBe("pass-play-action");
    expect(policy(at(25, 2))).toBe("pass-deep");
  });
});

describe("playing it out after your drive", () => {
  it("stops when the ball comes back to you, or when the game ends", () => {
    // Your punt from midfield, up 3 with 4:00 left: they get the ball.
    const afterPunt: GameState = { clock: 240, running: false, poss: "opp", down: 1, toGo: 10, ytg: 80, margin: 3, timeouts: { you: 2, opp: 2 }, over: false };
    let back = 0, over = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { lines, state } = playUntilYourBall(afterPunt, seededRng(seed));
      expect(lines.length).toBeGreaterThan(0);
      if (state.over) over++;
      else { expect(state.poss).toBe("you"); back++; }
    }
    // With 4:00 left, sometimes you get it back, and sometimes they run out the clock or score late.
    expect(back).toBeGreaterThan(0);
    expect(over).toBeGreaterThan(0);
  });
});
