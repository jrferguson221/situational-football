import { describe, expect, it } from "bun:test";
import { playbookSchema } from "@situational-football/schemas";
import { canRun, formationsFor, libraryConcept, namePrefix, playKind } from "../src/playbook";
import { ALIGNMENT_OF, buildPlaybook, pickConcepts, runCount, type BuilderAnswers } from "../src/playbookBuilder";

const base: BuilderAnswers = { personnel: ["11"], alignments: ["shotgun", "under-center"], quarterback: "dual", scheme: "both", balance: "balanced", size: 20 };
const ids = (a: BuilderAnswers) => pickConcepts(a).map((c) => c.id);

describe("build me a playbook", () => {
  it("builds as many plays as asked, split between runs and passes by the balance", () => {
    for (const balance of ["run", "balanced", "pass"] as const) {
      const plays = buildPlaybook({ ...base, balance });
      // Each to the right and to the left.
      expect(plays).toHaveLength(40);
      expect(plays.filter((p) => p.flip)).toHaveLength(20);
      expect(plays.filter((p) => playKind(p) === "run" && !p.flip)).toHaveLength(runCount(20, balance));
    }
  });

  it("gives a mobile quarterback every read option, designed runs and three bootlegs; a pocket passer none and the waggle", () => {
    const mobile = ids({ ...base, quarterback: "mobile" });
    for (const id of ["zone-read", "inverted-veer", "speed-option", "qb-power", "qb-draw", "waggle", "naked-boot", "boot-leak"]) expect(mobile).toContain(id);
    const dual = ids(base);
    expect(dual).toContain("zone-read");
    expect(dual).not.toContain("speed-option");
    expect(dual.filter((id) => ["waggle", "naked-boot", "boot-leak"].includes(id))).toHaveLength(2);
    const pocket = ids({ ...base, quarterback: "pocket" });
    for (const id of ["zone-read", "inverted-veer", "speed-option", "qb-power", "qb-draw", "naked-boot", "boot-leak"]) expect(pocket).not.toContain(id);
    expect(pocket).toContain("waggle");
  });

  it("leaves out read options and quarterback runs when the quarterback is only under center", () => {
    const uc = ids({ ...base, quarterback: "mobile", alignments: ["under-center"] });
    for (const id of ["zone-read", "inverted-veer", "speed-option", "qb-power", "qb-draw"]) expect(uc).not.toContain(id);
  });

  it("keeps to the run scheme", () => {
    const zone = ids({ ...base, scheme: "zone", quarterback: "mobile" });
    for (const id of ["power", "counter", "trap", "iso", "inverted-veer", "qb-power"]) expect(zone).not.toContain(id);
    expect(zone).toContain("inside-zone");
    const gap = ids({ ...base, scheme: "gap" });
    for (const id of ["inside-zone", "outside-zone", "zone-read"]) expect(gap).not.toContain(id);
    expect(gap).toContain("power");
  });

  it("lines every play up in the offense's personnel and alignments, named for them", () => {
    const answers: BuilderAnswers = { ...base, personnel: ["12", "21"], alignments: ["pistol", "under-center"], quarterback: "mobile" };
    const plays = buildPlaybook(answers);
    expect(plays.length).toBeGreaterThan(10);
    for (const p of plays) {
      expect(answers.personnel).toContain(p.personnel);
      expect(answers.alignments).toContain(ALIGNMENT_OF[p.formation]);
      expect(formationsFor(p.personnel, null)).toContain(p.formation);
      if (playKind(p) === "run") expect(canRun(p.formation)).toBe(true);
      expect(p.name.startsWith(namePrefix(p))).toBe(true);
    }
    // Power is a 21 personnel I-formation play, and stays one.
    expect(plays.find((p) => p.concept === "power")).toMatchObject({ personnel: "21", formation: "i-form" });
    expect(playbookSchema.safeParse(plays).success).toBe(true);
  });

  it("an offense in the gun only still gets its runs, from a formation with a back in the backfield", () => {
    const plays = buildPlaybook({ ...base, alignments: ["shotgun"], balance: "run" });
    const power = plays.find((p) => p.concept === "power")!;
    expect(ALIGNMENT_OF[power.formation]).toBe("shotgun");
    expect(canRun(power.formation)).toBe(true);
    expect(libraryConcept(power.concept)?.kind).toBe("run");
  });

  it("puts each play's left-hand version right after it, named for its direction", () => {
    const plays = buildPlaybook(base);
    for (let i = 0; i < plays.length; i += 2) {
      const [r, l] = [plays[i]!, plays[i + 1]!];
      expect([r.concept, r.flip, l.flip]).toEqual([l.concept, false, true]);
      expect(l.name).toBe(r.name.replaceAll("Right", "Left"));
    }
  });

  it("gives every play its own id", () => {
    const plays = buildPlaybook({ ...base, size: 28 });
    expect(new Set(plays.map((p) => p.id)).size).toBe(plays.length);
  });
});
