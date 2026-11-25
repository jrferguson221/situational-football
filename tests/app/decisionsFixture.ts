// The decisions data for tests, read from disk instead of fetched and validated with the same schemas the
// site uses: the published files (rebuilt every week), and a frozen copy of week 8 for tests that check
// specific calls and wording, so a model change or a weekly rebuild can't break them.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { decisionIndexSchema, decisionWeekSchema } from "@situational-football/schemas";
import type { DecisionsData } from "../../src/decisionsData";

const fromDir = (dir: string): DecisionsData => ({
  index: async () => decisionIndexSchema.parse(JSON.parse(await readFile(join(dir, "index.json"), "utf8"))),
  week: async (season, week) =>
    decisionWeekSchema.parse(JSON.parse(await readFile(join(dir, String(season), `week-${String(week).padStart(2, "0")}.json`), "utf8"))),
});

/** The published data, as the site has it now. */
export const localDecisions = fromDir(join(import.meta.dir, "../../public/data/decisions"));

/** Week 8 of 2026 as built on 2026-11-10, frozen: its index lists weeks 1-9, but only week 8 is here. */
export const frozenDecisions = fromDir(join(import.meta.dir, "fixtures/decisions"));
