// Sharing a playbook, with no server: a link that carries the plays themselves (compressed into the URL), and
// a file to download and import. Either way the plays are checked against the schema on the way back in, and
// get new ids so they never collide with the plays already saved.

import { playbookSchema, type Play } from "@situational-football/schemas";
import { newPlayId, playKind } from "./playbook";

/** The link's format: bumped if the encoding ever changes, so old links can still be read. */
const VERSION = "1";

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Plays as they're shared: the ids shortened, since the receiving end gives them new ones anyway. */
const portable = (plays: readonly Play[]) => plays.map((p, i) => ({ ...p, id: (i + 1).toString(36) }));

/** The plays, compressed for a link's `shared` parameter. */
export async function encodePlays(plays: readonly Play[]): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(portable(plays)));
  return VERSION + toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

/** The plays a link carries, with fresh ids; null if the link is damaged or isn't a playbook. */
export async function decodePlays(code: string): Promise<Play[] | null> {
  if (!code.startsWith(VERSION)) return null;
  try {
    const json = new TextDecoder().decode(await pipe(fromBase64Url(code.slice(VERSION.length)), new DecompressionStream("deflate-raw")));
    return checked(JSON.parse(json));
  } catch {
    return null;
  }
}

/** A share link to the playbook page, for the page at `href` (any hash on it is replaced). */
export function shareUrl(href: string, code: string): string {
  return `${href.split("#")[0]}#/playbook?shared=${code}`;
}

/** A call sheet: the play names, numbered, runs first and then passes, with no diagrams. */
export interface CallSheet {
  sections: { title: string; plays: { number: number; name: string }[] }[];
}

export function callSheet(plays: readonly Play[]): CallSheet {
  const groups: [string, (p: Play) => boolean][] = [
    ["Runs", (p) => playKind(p) === "run"],
    ["Passes", (p) => playKind(p) === "pass"],
    ["Other plays", (p) => playKind(p) === null],
  ];
  let number = 0;
  return {
    sections: groups
      .map(([title, inIt]) => ({ title, plays: plays.filter(inIt).map((p) => ({ number: ++number, name: p.name || "Untitled play" })) }))
      .filter((s) => s.plays.length > 0),
  };
}

/** The call sheet as a text file. */
export function callSheetText(plays: readonly Play[]): string {
  const sheet = callSheet(plays);
  const width = String(plays.length).length;
  return ["CALL SHEET", ...sheet.sections.flatMap((s) => ["", s.title.toUpperCase(), ...s.plays.map((p) => `${String(p.number).padStart(width)}. ${p.name}`)]), ""].join("\n");
}

/** The file a playbook downloads as: the plays, with a header saying what they are. */
export function exportFile(plays: readonly Play[]): string {
  return JSON.stringify({ app: "situational-football", kind: "playbook", version: 1, plays: portable(plays) }, null, 2);
}

/** The plays in an exported file (or a bare list of plays), with fresh ids; null if it isn't a playbook. */
export function parseFile(text: string): Play[] | null {
  try {
    const data: unknown = JSON.parse(text);
    const plays = data && typeof data === "object" && !Array.isArray(data) && "plays" in data ? data.plays : data;
    return checked(plays);
  } catch {
    return null;
  }
}

function checked(data: unknown): Play[] | null {
  const result = playbookSchema.safeParse(data);
  if (!result.success || result.data.length === 0) return null;
  return result.data.map((p) => ({ ...p, id: newPlayId() }));
}
