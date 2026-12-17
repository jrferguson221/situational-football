// A play on the whiteboard: all eleven on offense, each player's path (a route, a block or the ball carrier's
// run), and the progression's order. With onPlayer and onField it's the drawing board: tap a player to pick
// him, then tap the field to add points to his path.

import { useId, useRef, type PointerEvent } from "react";
import type { Point } from "./coverage";
import { GAPS, PERSONNEL, PLAYER_IDS, RUN_FRONT, isOnLine, playerLabel, spotsOf, type FrontId, type Path, type PersonnelId, type PlaybookFormationId, type PlayerId } from "./playbook";

const SIDELINE = 26.7;
/** Half the field's width shown when zoomed to the box: the line, the backs and the tight ends. */
export const BOX_SPAN = 9.5;
const LINEMEN = new Set<PlayerId>(["LT", "LG", "C", "RG", "RT"]);
/** How far short of a defender a block on him stops, in yards: clear of his letter. */
const DEFENDER_CLEARANCE = 1;
/**
 * The defender a block is on: the one its end is nearest, if he's within 2 yards. Plays saved before the front was
 * spread out still end their blocks near the right man.
 */
const blockedMan = ([x, y]: Point) => {
  let best: (typeof RUN_FRONT)[FrontId] | undefined, bestD = 2;
  for (const man of Object.values(RUN_FRONT)) {
    const d = Math.hypot(man.at[0] - x, man.at[1] - y);
    if (d < bestD) { best = man; bestD = d; }
  }
  return best;
};

export interface PlaybookArtProps {
  formation: PlaybookFormationId;
  personnel: PersonnelId;
  paths: Partial<Record<PlayerId, Path>>;
  /** Mirrored: the play run to the left. */
  flip?: boolean;
  /** Numbers for the progression: each player's place in the read order. */
  order?: Partial<Record<PlayerId, number>> | undefined;
  /** The player being drawn for. */
  selected?: PlayerId | null;
  onPlayer?: (p: PlayerId) => void;
  /** A tap on the field: where, in yards on the field (as if not flipped). */
  onField?: (at: Point) => void;
  /** Downfield yards shown; by default enough for the deepest path. */
  depth?: number | undefined;
  /** Zoomed in on the box (for runs), instead of the whole field: the line, the backs and the linebackers, with the gaps named. */
  box?: boolean;
  /** The defense a run is blocked against. */
  defense?: boolean;
  label: string;
  className?: string;
}

export default function PlaybookArt({
  formation, personnel, paths, flip = false, order, selected = null, onPlayer, onField, depth, box = false, defense = false, label, className,
}: PlaybookArtProps) {
  const X1 = box ? BOX_SPAN : SIDELINE, X0 = -X1;
  const id = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const spots = spotsOf(formation);
  const fx = (x: number) => (flip ? -x : x);
  const absolute = (p: PlayerId, path: Path): Point[] => {
    const [sx, sy] = spots[p];
    return [[sx, sy], ...path.points.map(([dx, dy]) => [sx + dx, sy + dy] as Point)];
  };
  const deepest = Math.max(box ? 5 : 10, ...(Object.entries(paths) as [PlayerId, Path][]).flatMap(([p, path]) => absolute(p, path).map(([, y]) => y)));
  // The box shows from just behind the deepest back to just past the linebackers; downfield doesn't matter there.
  const BOTTOM = box ? -8.3 : -10;
  const top = box ? 10 : depth ?? Math.min(32, Math.ceil((deepest + 3) / 5) * 5);
  const height = top - BOTTOM;
  const at = ([x, y]: Point) => ({ x: fx(x) - X0, y: top - y });
  const pts = (ps: readonly Point[]) => ps.map((p) => { const c = at(p); return `${c.x.toFixed(2)},${c.y.toFixed(2)}`; }).join(" ");
  const yardLines = Array.from({ length: Math.floor(top / 5) + 1 }, (_, i) => i * 5).filter((y) => y > 0 && y < top);
  const drawing = onField !== undefined;

  const fieldTap = (e: PointerEvent<SVGRectElement>) => {
    if (!onField || !svg.current) return;
    const ctm = svg.current.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    // To yards, unflipped, to the nearest half yard.
    const half = (n: number) => Math.round(n * 2) / 2;
    onField([half(fx(p.x + X0)), half(top - p.y)]);
  };

  return (
    <svg
      ref={svg} viewBox={`0 0 ${X1 - X0} ${height}`} role="img" aria-label={label}
      className={`play-art playbook-art ${box ? "box" : ""} ${drawing ? "drawing" : ""} ${className ?? ""}`} preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        {(["route", "carry"] as const).map((k) => (
          <marker key={k} id={`${id}-${k}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className={`pb-head ${k}`} />
          </marker>
        ))}
      </defs>
      <rect x={0} y={0} width={X1 - X0} height={height} className="pa-field" onClick={drawing ? fieldTap : undefined} />
      {yardLines.map((y) => <line key={y} x1={0} x2={X1 - X0} y1={top - y} y2={top - y} className="pa-yardline" />)}
      <g className="pa-hash">
        {Array.from({ length: Math.floor(top - BOTTOM) }, (_, i) => Math.ceil(BOTTOM) + i).map((y) => (
          <g key={y}>
            <line x1={-3.1 - X0 - 0.5} x2={-3.1 - X0 + 0.5} y1={top - y} y2={top - y} />
            <line x1={3.1 - X0 - 0.5} x2={3.1 - X0 + 0.5} y1={top - y} y2={top - y} />
          </g>
        ))}
      </g>
      <line x1={0} x2={X1 - X0} y1={top} y2={top} className="pa-los" />
      {/* Yards past the line of scrimmage, on both sides, so every route's depth can be read off. */}
      <g className={`pb-yards${box ? " box" : ""}`} aria-hidden>
        {[[0, "LOS"] as const, ...yardLines.map((y) => [y, String(y)] as const)].map(([y, text]) => (
          [0.25, X1 - X0 - 0.25].map((x, side) => (
            <text key={`${y}-${side}`} x={x} y={top - y} dominantBaseline="central" textAnchor={side ? "end" : "start"}>{text}</text>
          ))
        ))}
      </g>

      {/* Paths: blocks under routes, the ball carrier on top. */}
      {(["block", "route", "carry"] as const).flatMap((kind) => (Object.entries(paths) as [PlayerId, Path][])
        .filter(([, path]) => path.kind === kind)
        .map(([p, path]) => {
          const line = absolute(p, path);
          const cls = `pb-path ${kind}${selected === p ? " selected" : ""}`;
          if (kind !== "block") return <polyline key={`${kind}${p}`} points={pts(line)} className={cls} markerEnd={`url(#${id}-${kind})`} />;
          // A block on a defender runs right at him and stops just short, so his letter stays clear; it ends in a bar
          // across the last leg.
          const man = defense ? blockedMan(line.at(-1)!) : undefined;
          if (man) line[line.length - 1] = man.at;
          const target = at(line[line.length - 1]!), prev = at(line[line.length - 2]!);
          const len = Math.hypot(target.x - prev.x, target.y - prev.y) || 1;
          const ux = (target.x - prev.x) / len, uy = (target.y - prev.y) / len;
          const back = man ? Math.max(0, Math.min(DEFENDER_CLEARANCE, len - 0.3)) : 0;
          const end = { x: target.x - ux * back, y: target.y - uy * back };
          const drawnLine = [...line.slice(0, -1).map(at), end].map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(" ");
          const nx = -uy * 0.75, ny = ux * 0.75;
          return (
            <g key={`${kind}${p}`} className={cls}>
              <polyline points={drawnLine} />
              <line x1={end.x - nx} y1={end.y - ny} x2={end.x + nx} y2={end.y + ny} />
            </g>
          );
        }))}

      {/* The offense. */}
      {PLAYER_IDS.map((p) => {
        const c = at(spots[p]);
        const text = playerLabel(p, personnel);
        const isSelected = selected === p;
        // A skill player on the line is drawn solid; one off it, open.
        const online = !LINEMEN.has(p) && p !== "QB" && isOnLine(spots[p]);
        const shape = LINEMEN.has(p)
          ? <rect x={c.x - 0.7} y={c.y - 0.7} width={1.4} height={1.4} className={`pa-lineman${isSelected ? " selected" : ""}`} />
          : <circle cx={c.x} cy={c.y} r={1.05} className={`pa-player${online ? " on-line" : ""}${isSelected ? " selected" : ""}`} />;
        return (
          <g key={p}>
            {shape}
            {text && <text x={c.x} y={c.y} className={`pb-label${online && !isSelected ? " on-line" : ""}`} dominantBaseline="central">{text}</text>}
            {onPlayer && (
              <circle
                cx={c.x} cy={c.y} r={LINEMEN.has(p) ? 1 : 1.8} className="pb-hit" role="button" tabIndex={0}
                aria-label={`${playerName(p, personnel)}${isSelected ? " (drawing)" : ""}`} aria-pressed={isSelected}
                onClick={() => onPlayer(p)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPlayer(p); } }}
              />
            )}
          </g>
        );
      })}

      {/* The gaps, named just behind the line. */}
      {box && (
        <g className="pb-gaps" aria-hidden>
          {GAPS.map((g) => <text key={g.x} x={at([g.x, -1.05]).x} y={at([g.x, -1.05]).y} dominantBaseline="central">{g.label}</text>)}
        </g>
      )}

      {/* The defense, where it lines up. */}
      {defense && (
        <g className={`pb-defense${box ? " box" : ""}`}>
          {Object.entries(RUN_FRONT).map(([d, man]) => {
            const c = at(man.at);
            return <text key={d} x={c.x} y={c.y} dominantBaseline="central"><title>{man.name}</title>{man.label}</text>;
          })}
        </g>
      )}

      {/* The read order, at the end of each read's path. */}
      {order && (Object.entries(order) as [PlayerId, number][]).map(([p, n]) => {
        const path = paths[p];
        const end = at(path ? absolute(p, path).at(-1)! : spots[p]);
        const x = Math.min(Math.max(end.x + 1.6, 1.2), X1 - X0 - 1.2);
        const y = Math.min(Math.max(end.y - 1.4, 1.2), height - 1.2);
        return (
          <g key={`n${p}`} className="pb-order">
            <circle cx={x} cy={y} r={1.1} />
            <text x={x} y={y} dominantBaseline="central">{n}</text>
          </g>
        );
      })}
    </svg>
  );
}

const NAMES: Partial<Record<PlayerId, string>> = {
  LT: "Left tackle", LG: "Left guard", C: "Center", RG: "Right guard", RT: "Right tackle", QB: "Quarterback",
};
const ROLE_NAMES = { WR: "receiver", TE: "tight end", FB: "fullback", RB: "running back" } as const;

/** A player's name for a screen reader, e.g. "Y tight end" or "Running back". */
export function playerName(p: PlayerId, personnel: PersonnelId): string {
  const fixed = NAMES[p];
  if (fixed) return fixed;
  const role = PERSONNEL[personnel].roles[p as keyof typeof PERSONNEL["11"]["roles"]];
  if (role === "RB" || role === "FB") return ROLE_NAMES[role][0]!.toUpperCase() + ROLE_NAMES[role].slice(1);
  return `${playerLabel(p, personnel)} ${ROLE_NAMES[role]}`;
}
