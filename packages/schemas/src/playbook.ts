// Build your own playbook: the plays a visitor saves (in the browser's storage) and the page's URL.

import * as z from "zod/mini";

/** Personnel groupings, named the NFL way: running backs, then tight ends (the rest are wide receivers). */
export const PERSONNEL_IDS = ["10", "11", "12", "21", "22"] as const;
export const personnelSchema = z.enum(PERSONNEL_IDS);
export type PersonnelId = z.output<typeof personnelSchema>;

export const PLAYBOOK_FORMATION_IDS = [
  "gun-doubles", "gun-trips", "gun-bunch", "gun-trey", "gun-empty", "pistol", "singleback", "ace", "wing", "i-form", "offset-i", "heavy-i",
] as const;
export const playbookFormationSchema = z.enum(PLAYBOOK_FORMATION_IDS);
export type PlaybookFormationId = z.output<typeof playbookFormationSchema>;

/** The eleven on offense: five linemen, the quarterback, and five skill players. */
export const PLAYER_IDS = ["LT", "LG", "C", "RG", "RT", "QB", "X", "H", "Y", "Z", "RB"] as const;
export const playerIdSchema = z.enum(PLAYER_IDS);
export type PlayerId = z.output<typeof playerIdSchema>;

/** A pass route (an arrow), a block (a line ending in a bar), or the ball carrier's path. */
export const PATH_KINDS = ["route", "block", "carry"] as const;
export const pathKindSchema = z.enum(PATH_KINDS);
export type PathKind = z.output<typeof pathKindSchema>;

const yards = z.number().check(z.minimum(-40), z.maximum(60));
const pointSchema = z.tuple([yards, yards]);

/** A player's path, in yards from where he lines up: x across the field, y downfield. */
export const pathSchema = z.object({
  kind: pathKindSchema,
  points: z.array(pointSchema).check(z.minLength(1), z.maxLength(20)),
});
export type Path = z.output<typeof pathSchema>;

/** One read in a progression: whose route (or, for a run, the back), and what he's looking for. */
export const progressionStepSchema = z.object({
  player: playerIdSchema,
  what: z.string().check(z.maxLength(200)),
});
export type ProgressionStepInput = z.output<typeof progressionStepSchema>;

/** The skill players: the only ones who can go in motion. */
export const SKILL_IDS = ["X", "H", "Y", "Z", "RB"] as const;

/**
 * Pre-snap motion: one skill player (only one can be moving at the snap), and the points he moves through, in
 * yards from where he lines up. The last is where he is at the snap, and his path starts there.
 */
export const motionSchema = z.object({
  player: z.enum(SKILL_IDS),
  points: z.array(pointSchema).check(z.minLength(1), z.maxLength(4)),
});
export type Motion = z.output<typeof motionSchema>;

export const playIdSchema = z.string().check(z.regex(/^[a-z0-9]{1,16}$/));

export const playSchema = z.object({
  id: playIdSchema,
  name: z.string().check(z.maxLength(60)),
  /** The library concept it started from; null for a play drawn from scratch. */
  concept: z.nullable(z.string().check(z.maxLength(40))),
  personnel: personnelSchema,
  formation: playbookFormationSchema,
  /** Run to the left: everything mirrored. */
  flip: z.boolean(),
  /** The paths as drawn, from each player's spot in the formation; null keeps the concept's own. */
  paths: z.nullable(z.partialRecord(playerIdSchema, pathSchema)),
  notes: z.string().check(z.maxLength(2000)),
  /** The read order as edited; missing or null keeps the concept's own. Plays saved before it existed have none. */
  progression: z.optional(z.nullable(z.array(progressionStepSchema).check(z.maxLength(12)))),
  /** Run or pass, as chosen in the editor; missing or null goes by the concept, or by what's drawn. */
  kind: z.optional(z.nullable(z.enum(["pass", "run"]))),
  /** Pre-snap motion; missing or null keeps the concept's own (a play drawn from scratch has none). */
  motion: z.optional(z.nullable(motionSchema)),
});
export type Play = z.output<typeof playSchema>;

export const playbookSchema = z.array(playSchema).check(z.maxLength(200));

export const playbookSearchSchema = z.object({
  /** The play open in the editor. Missing: the playbook and the library. */
  play: z.catch(z.optional(playIdSchema), undefined),
  /** The library's shelf. Missing: pass concepts. */
  shelf: z.catch(z.optional(z.enum(["pass", "run"])), undefined),
  /** A shared playbook, compressed into the link (see src/playbookShare.ts). */
  shared: z.catch(z.optional(z.string().check(z.regex(/^[A-Za-z0-9_-]{2,60000}$/))), undefined),
});
export type PlaybookSearch = z.output<typeof playbookSearchSchema>;
