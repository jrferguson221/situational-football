import { describe, expect, it } from "bun:test";
import { LIBRARY, addPoint, blankPlay, libraryConcept, playFromConcept } from "../src/playbook";
import { callSheet, callSheetText, decodePlays, encodePlays, exportFile, parseFile, shareUrl } from "../src/playbookShare";

const plays = [
  ...LIBRARY.map((c, i) => playFromConcept(c, `c${i}`)),
  { ...blankPlay("d1"), name: "Double move", notes: "After two hitches.", flip: true, paths: addPoint({}, "Z", [0, 12], "route"),
    progression: [{ player: "Z" as const, what: "Sluggo: if the corner bites" }] },
];
const strip = (ps: { id: string }[]) => ps.map(({ id: _, ...rest }) => rest);

describe("share links", () => {
  it("carry the whole playbook, short enough to paste anywhere", async () => {
    const code = await encodePlays(plays);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(code.length).toBeLessThan(1500);
    const back = await decodePlays(code);
    expect(strip(back!)).toEqual(strip(plays));
  });

  it("give the plays fresh ids, so they don't collide with the ones already saved", async () => {
    const back = await decodePlays(await encodePlays(plays));
    const ids = new Set(back!.map((p) => p.id));
    expect(ids.size).toBe(plays.length);
    for (const p of plays) expect(ids.has(p.id)).toBe(false);
  });

  it("read a damaged or foreign link as nothing", async () => {
    const code = await encodePlays(plays);
    expect(await decodePlays(code.slice(0, -20))).toBeNull();
    expect(await decodePlays("9" + code.slice(1))).toBeNull();
    expect(await decodePlays("1")).toBeNull();
  });

  it("point at the playbook page, keeping the site's address", () => {
    expect(shareUrl("https://example.org/situational-football/#/playbook?play=abc", "1xyz"))
      .toBe("https://example.org/situational-football/#/playbook?shared=1xyz");
  });
});

describe("files", () => {
  it("round-trip through export and import", () => {
    expect(strip(parseFile(exportFile(plays))!)).toEqual(strip(plays));
    // A bare list of plays works too.
    expect(parseFile(JSON.stringify(plays))?.length).toBe(plays.length);
  });

  it("refuse anything that isn't a playbook", () => {
    expect(parseFile("not json")).toBeNull();
    expect(parseFile(JSON.stringify({ plays: [{ name: "x" }] }))).toBeNull();
    expect(parseFile(JSON.stringify({ plays: [] }))).toBeNull();
  });
});

describe("the call sheet", () => {
  const sheet = [
    playFromConcept(libraryConcept("smash")!, "s1"),
    playFromConcept(libraryConcept("power")!, "s2"),
    { ...blankPlay("s3"), name: "" },
    playFromConcept(libraryConcept("inside-zone")!, "s4"),
  ];

  it("numbers the play names, runs first, then passes, then anything not yet drawn", () => {
    expect(callSheet(sheet).sections).toEqual([
      { title: "Runs", plays: [{ number: 1, name: "21 I-Right Power Right" }, { number: 2, name: "11 Singleback Right Inside Zone Right" }] },
      { title: "Passes", plays: [{ number: 3, name: "11 Gun Doubles Smash Right" }] },
      { title: "Other plays", plays: [{ number: 4, name: "Untitled play" }] },
    ]);
  });

  it("downloads as text with no diagrams", () => {
    expect(callSheetText(sheet)).toBe([
      "CALL SHEET", "", "RUNS", "1. 21 I-Right Power Right", "2. 11 Singleback Right Inside Zone Right",
      "", "PASSES", "3. 11 Gun Doubles Smash Right", "", "OTHER PLAYS", "4. Untitled play", "",
    ].join("\n"));
  });
});
