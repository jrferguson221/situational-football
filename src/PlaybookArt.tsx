// A play on the whiteboard: all eleven on offense, each player's path (a route, a block or the ball carrier's
// run), and the progression's order. With onPlayer and onField it's the drawing board: tap a player to pick
// him, then tap the field to add points to his path.

import { useId, useRef, useState } from "react";
import type { Point } from "./coverage";
import { GAPS, PERSONNEL, PLAYER_IDS, RUN_FRONT, isOnLine, playerLabel, snapSpot, spotsOf, type FrontId, type Motion, type Path, type PersonnelId, type PlaybookFormationId, type PlayerId } from "./playbook";

const SIDELINE = 26.7;
/** Half the field's width shown when zoomed to the box: the line, the backs and the tight ends. */
export const BOX_SPAN = 9.5;
const LINEMEN = new Set<PlayerId>(["LT", "LG", "C", "RG", "RT"]);
/** While drawing, a tap this close to a defender (in yards) lands on him. */
const SNAP_RADIUS = 1.2;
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
  /** On an option run, the defender left unblocked for the quarterback to read: circled and labeled. */
  readKey?: FrontId | undefined;
  /** While drawing, a tap near a defender lands right on him (for drawing blocks). */
  snapToDefense?: boolean;
  /** Pre-snap motion: a zigzag from where the player lines up to where he is at the snap, where his path starts. */
  motion?: Motion | null | undefined;
  /** Drawing the selected player's motion rather than his path. */
  drawingMotion?: boolean;
  label: string;
  className?: string;
}

export default function PlaybookArt({
  formation, personnel, paths, flip = false, order, selected = null, onPlayer, onField, depth, box = false, defense = false,
  snapToDefense = false, readKey, motion = null, drawingMotion = false, label, className,
}: PlaybookArtProps) {
  const X1 = box ? BOX_SPAN : SIDELINE, X0 = -X1;
  const id = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const spots = spotsOf(formation);
  const fx = (x: number) => (flip ? -x : x);
  /** A path in yards on the field: it starts where the player is at the snap. */
  const absolute = (p: PlayerId, path: Path): Point[] => {
    const [sx, sy] = snapSpot(spots[p], p, motion);
    return [[sx, sy], ...path.points.map(([dx, dy]) => [sx + dx, sy + dy] as Point)];
  };
  /** The motion in yards on the field, from where he lines up. */
  const motionLine: Point[] | null = motion
    ? [spots[motion.player], ...motion.points.map(([dx, dy]) => [spots[motion.player][0] + dx, spots[motion.player][1] + dy] as Point)]
    : null;
  const deepest = Math.max(box ? 5 : 10, ...(Object.entries(paths) as [PlayerId, Path][]).flatMap(([p, path]) => absolute(p, path).map(([, y]) => y)));
  // The box shows from just behind the deepest back to just past the strong safety; downfield doesn't matter there.
  const backs = PLAYER_IDS.filter((p) => !LINEMEN.has(p) && Math.abs(spots[p][0]) <= X1).map((p) => spots[p][1]);
  const BOTTOM = box ? Math.min(-4, ...backs) - 1.25 : -10;
  const top = box ? 9.6 : depth ?? Math.min(32, Math.ceil((deepest + 3) / 5) * 5);
  const height = top - BOTTOM;
  const at = ([x, y]: Point) => ({ x: fx(x) - X0, y: top - y });
  const pts = (ps: readonly Point[]) => ps.map((p) => { const c = at(p); return `${c.x.toFixed(2)},${c.y.toFixed(2)}`; }).join(" ");
  const yardLines = Array.from({ length: Math.floor(top / 5) + 1 }, (_, i) => i * 5).filter((y) => y > 0 && y < top);
  const drawing = onField !== undefined;
  const [hover, setHover] = useState<{ at: Point; man: FrontId | null } | null>(null);

  /** Where a pointer lands, in yards on the field (unflipped): the nearest half yard, or a defender it's close to. */
  const landing = (e: { clientX: number; clientY: number }): { at: Point; man: FrontId | null } | null => {
    if (!svg.current) return null;
    const ctm = svg.current.getScreenCTM();
    if (!ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const raw: Point = [fx(p.x + X0), top - p.y];
    if (defense && snapToDefense) {
      const near = (Object.entries(RUN_FRONT) as [FrontId, (typeof RUN_FRONT)[FrontId]][])
        .map(([d, man]) => [d, Math.hypot(man.at[0] - raw[0], man.at[1] - raw[1])] as const)
        .sort((a, b) => a[1] - b[1])[0];
      if (near && near[1] < SNAP_RADIUS) return { at: RUN_FRONT[near[0]].at, man: near[0] };
    }
    const half = (n: number) => Math.round(n * 2) / 2;
    return { at: [half(raw[0]), half(raw[1])], man: null };
  };
  const fieldTap = (e: { clientX: number; clientY: number }) => {
    const land = onField && landing(e);
    if (land) onField!(land.at);
  };
  // The selected player's path so far, to show its points and where the next one would go.
  const selectedPath = !selected ? null
    : drawingMotion ? (motion?.player === selected && motionLine ? motionLine : [spots[selected]])
    : absolute(selected, paths[selected] ?? { kind: "route", points: [] });
  const gridX = Array.from({ length: Math.floor(X1) * 2 + 1 }, (_, i) => i - Math.floor(X1));
  const gridY = Array.from({ length: Math.floor(top) - Math.ceil(BOTTOM) + 1 }, (_, i) => Math.ceil(BOTTOM) + i);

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
      <rect
        x={0} y={0} width={X1 - X0} height={height} className="pa-field" onClick={drawing ? fieldTap : undefined}
        onPointerMove={drawing && selected ? (e) => setHover(landing(e)) : undefined} onPointerLeave={() => setHover(null)}
      />
      {/* A yard grid to draw on, in the box. */}
      {drawing && box && (
        <g className="pb-grid" aria-hidden>
          {gridX.map((x) => <line key={`gx${x}`} x1={x - X0} x2={x - X0} y1={0} y2={height} />)}
          {gridY.map((y) => <line key={`gy${y}`} x1={0} x2={X1 - X0} y1={top - y} y2={top - y} />)}
        </g>
      )}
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

      {/* The motion, under the paths: a zigzag to where he'll be at the snap. */}
      {motionLine && (
        <polyline points={zigzag(motionLine.map(at))} className={`pb-motion${selected === motion?.player && drawingMotion ? " selected" : ""}`} />
      )}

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

      {/* The man in motion again where he'll be at the snap, dashed. */}
      {motion && motionLine && (() => {
        const c = at(motionLine.at(-1)!);
        const text = playerLabel(motion.player, personnel);
        return (
          <g className="pb-motion-end" aria-hidden>
            <circle cx={c.x} cy={c.y} r={1.05} />
            {text && <text x={c.x} y={c.y} dominantBaseline="central">{text}</text>}
          </g>
        );
      })()}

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

      {/* While drawing: the selected player's points so far, under the defense's letters. */}
      {drawing && selectedPath && (
        <g className="pb-points" aria-hidden>
          {selectedPath.slice(1).map((p, i) => { const c = at(p); return <circle key={i} cx={c.x} cy={c.y} r={0.32} />; })}
        </g>
      )}
      {/* The option's read key, circled under his letter. */}
      {defense && readKey && (() => {
        const c = at(RUN_FRONT[readKey].at);
        return (
          <g className="pb-read-key" aria-hidden>
            <circle cx={c.x} cy={c.y} r={1.05} />
            <text x={c.x} y={c.y - 1.65} dominantBaseline="central">READ</text>
          </g>
        );
      })()}

      {/* The defense, where it lines up. */}
      {defense && (
        <g className={`pb-defense${box ? " box" : ""}`}>
          {Object.entries(RUN_FRONT).map(([d, man]) => {
            const c = at(man.at);
            return <text key={d} x={c.x} y={c.y} dominantBaseline="central"><title>{man.name}</title>{man.label}</text>;
          })}
        </g>
      )}

      {/* Where the next tap would put a point. */}
      {drawing && selectedPath && hover && (() => {
        const from = at(selectedPath.at(-1)!), to = at(hover.at);
        const depth = hover.at[1];
        const text = hover.man ? RUN_FRONT[hover.man].name.replace(/ \(.*\)$/, "") : depth === 0 ? "On the line" : `${Math.abs(depth)} yd ${depth > 0 ? "downfield" : "behind"}`;
        // Centered above the point, kept on the board (a character is about half a yard wide).
        const half = text.length * 0.27 + 0.3;
        const tx = Math.min(Math.max(to.x, half), X1 - X0 - half);
        const ty = Math.max(to.y - (hover.man ? 1.7 : 1), 1);
        return (
          <g className="pb-preview" aria-hidden>
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
            <circle cx={to.x} cy={to.y} r={hover.man ? 1.15 : 0.4} className={hover.man ? "snap" : ""} />
            <text x={tx} y={ty} textAnchor="middle">{text}</text>
          </g>
        );
      })()}

      {/* The read order, at the end of each read's path. */}
      {order && (Object.entries(order) as [PlayerId, number][]).map(([p, n]) => {
        const path = paths[p];
        const end = at(path ? absolute(p, path).at(-1)! : snapSpot(spots[p], p, motion));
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

/** A zigzag along a line (in the drawing's units, yards), as motion is drawn on a whiteboard. */
function zigzag(line: readonly { x: number; y: number }[]): string {
  const out: { x: number; y: number }[] = [line[0]!];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.01) continue;
    const n = Math.max(2, Math.round(len / 0.7));
    const nx = -(b.y - a.y) / len * 0.35, ny = (b.x - a.x) / len * 0.35;
    for (let k = 1; k < n; k++) {
      const t = k / n, side = k % 2 ? 1 : -1;
      out.push({ x: a.x + (b.x - a.x) * t + nx * side, y: a.y + (b.y - a.y) * t + ny * side });
    }
    out.push(b);
  }
  return out.map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(" ");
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
