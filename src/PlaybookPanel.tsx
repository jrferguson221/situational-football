// Build your own playbook: pick pass and run concepts from the library (each with when to call it and its
// progression), change a play's personnel and formation, and draw plays of your own. The playbook is saved
// in the browser; drawn plays aren't graded.

import { useMemo, useState, type ReactNode } from "react";
import {
  Alert, Badge, Button, Card, Group, List, NativeSelect, SegmentedControl, SimpleGrid, Stack, Switch, Text, TextInput, Textarea, Title,
  UnstyledButton,
} from "@mantine/core";
import { getRouteApi } from "@tanstack/react-router";
import {
  LIBRARY, PERSONNEL, PLAYBOOK_FORMATIONS, addPoint, lineup, playerLabel, blankPlay, copyPlay, coverageName, formationsFor, libraryConcept, personnelFor,
  addMotionPoint, bothSides, readTitle, playFromConcept, playKind, playMotion, playPaths, removeMotionPoint, snapSpot, playProgression, readOrder, removeLastPoint, spotsOf, withAutoName, withFormation, withKind, withPersonnel,
  type ConceptKind, type LibraryConcept, type Motion, type ProgressionStep, type PathKind, type Play, type PlayerId, type PersonnelId, type PlaybookFormationId,
} from "./playbook";
import { useDefaultPersonnel, usePlaybook } from "./playbookStore";
import PlaybookArt, { playerName } from "./PlaybookArt";
import PlaybookBuilderPanel from "./PlaybookBuilderPanel";
import { ExportImport, ShareLink, SharedPlaybook } from "./PlaybookSharing";

const route = getRouteApi("/playbook");

export default function PlaybookPanel() {
  const { play: openId, shelf = "pass", shared } = route.useSearch();
  const navigate = route.useNavigate();
  const [plays, update] = usePlaybook();
  const open = openId === undefined ? undefined : plays.find((p) => p.id === openId);
  const openPlay = (id: string | undefined) => void navigate({ search: (prev) => ({ ...prev, play: id }) });
  const add = (play: Play) => update((ps) => [...ps, play]);
  const addAll = (more: readonly Play[]) => update((ps) => [...ps, ...more]);
  const closeShared = () => void navigate({ search: (prev) => ({ ...prev, shared: undefined }), replace: true });
  const [defaultPersonnel, setDefaultPersonnel] = useDefaultPersonnel();
  const [building, setBuilding] = useState(false);
  /** A copy of the play, put right after it. */
  const copy = (play: Play) => {
    const c = copyPlay(play);
    update((ps) => {
      const i = ps.findIndex((p) => p.id === play.id);
      return i < 0 ? [...ps, c] : [...ps.slice(0, i + 1), c, ...ps.slice(i + 1)];
    });
    return c;
  };

  if (open) {
    return (
      <Editor
        key={open.id} play={open}
        onChange={(next) => update((ps) => ps.map((p) => (p.id === next.id ? next : p)))}
        onDelete={() => { update((ps) => ps.filter((p) => p.id !== open.id)); openPlay(undefined); }}
        onCopy={() => openPlay(copy(open).id)}
        onBack={() => openPlay(undefined)}
      />
    );
  }

  if (building) {
    return (
      <div className="playbook-page">
        <PlaybookBuilderPanel
          defaultPersonnel={defaultPersonnel} onCancel={() => setBuilding(false)}
          onAdd={(more) => { addAll(more); setBuilding(false); window.scrollTo({ top: 0 }); }}
        />
      </div>
    );
  }

  return (
    <div className="playbook-page">
      <Text c="dimmed" mb="md">
        Build your own playbook: add pass and run concepts from the library, change each play's personnel and formation,
        or draw plays of your own. Your playbook is saved in this browser.
      </Text>
      <Stack gap="lg">
        {shared !== undefined && (
          <SharedPlaybook code={shared} onClose={closeShared} onAdd={(more) => { addAll(more); closeShared(); }} />
        )}
        {openId !== undefined && (
          <Alert color="yellow" title="That play isn't here">
            It isn't in this browser's playbook: it may have been deleted, or saved in another browser.
          </Alert>
        )}
        <MyPlays
          plays={plays} onOpen={openPlay}
          onRemove={(id) => update((ps) => ps.filter((p) => p.id !== id))}
          onCopy={(p) => { copy(p); }}
          onDraw={() => { const p = blankPlay(undefined, defaultPersonnel); add(p); openPlay(p.id); }}
          personnel={defaultPersonnel} onPersonnel={setDefaultPersonnel}
          onImport={addAll} onBuild={() => { setBuilding(true); window.scrollTo({ top: 0 }); }}
        />
        <Library
          shelf={shelf} plays={plays}
          onShelf={(s) => void navigate({ search: (prev) => ({ ...prev, shelf: s === "run" ? "run" : undefined }), replace: true, resetScroll: false })}
          onAdd={(c) => addAll(bothSides(playFromConcept(c)))}
        />
      </Stack>
    </div>
  );
}

const formationLine = (p: Play) =>
  `${PERSONNEL[p.personnel].name} · ${PLAYBOOK_FORMATIONS[p.formation].name}${p.flip ? " · flipped" : ""}`;

function MyPlays({ plays, onOpen, onRemove, onCopy, onDraw, onBuild, personnel, onPersonnel, onImport }: {
  plays: readonly Play[];
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onCopy: (play: Play) => void;
  onDraw: () => void;
  /** Start the questions that build a playbook. */
  onBuild: () => void;
  /** The personnel new drawn plays start in. */
  personnel: PersonnelId;
  onPersonnel: (p: PersonnelId) => void;
  onImport: (plays: Play[]) => void;
}) {
  return (
    <Card>
      <Text className="eyebrow">Your playbook</Text>
      <Group justify="space-between" align="center" gap="sm" mt={4} mb="sm" className="playbook-actions">
        <Text>
          {plays.length === 0
            ? "No plays yet. Add concepts from the library below, or draw your own."
            : `${plays.length} ${plays.length === 1 ? "play" : "plays"}. Open one to change its personnel, formation or paths.`}
        </Text>
        <Group gap="xs" align="flex-end" wrap="wrap">
          <NativeSelect
            label="New plays start in" value={personnel} className="default-personnel"
            data={personnelFor(null).map((p) => ({ value: p, label: `${PERSONNEL[p].name}: ${PERSONNEL[p].summary}` }))}
            onChange={(e) => onPersonnel(e.currentTarget.value as PersonnelId)}
          />
          <Button variant="light" onClick={onDraw}>Draw a new play</Button>
          <Button onClick={onBuild}>Build me a playbook</Button>
        </Group>
      </Group>
      <Group gap="xs" mb="sm" className="playbook-actions">
        <ShareLink plays={plays} label="Share playbook" what={`these ${plays.length} plays`} />
        <ExportImport plays={plays} onImport={onImport} />
      </Group>
      {plays.length > 0 && (
        <SimpleGrid cols={{ base: 2, sm: 3, lg: 4 }} spacing="sm">
          {plays.map((p) => (
            <div key={p.id} className="concept-card playbook-card">
              <UnstyledButton onClick={() => onOpen(p.id)} aria-label={`Open ${p.name || "untitled play"}`}>
                <PlaybookArt
                  formation={p.formation} personnel={p.personnel} paths={playPaths(p)} flip={p.flip}
                  box={playKind(p) === "run"} defense={playKind(p) === "run"} readKey={libraryConcept(p.concept)?.readKey} motion={playMotion(p)} label={`${p.name} diagram`}
                />
              </UnstyledButton>
              <Text className="concept-name">{p.name || "Untitled play"}</Text>
              <Text size="sm" c="dimmed">{formationLine(p)}</Text>
              {playProgression(p).length > 0 && (
                <div className="print-only">
                  <ProgressionList steps={playProgression(p)} names={playKind(p) !== "run"} who={(x) => playerName(x, p.personnel)} />
                </div>
              )}
              {p.notes && <Text size="sm" className="print-only">{p.notes}</Text>}
              <Group gap="xs" mt={4} className="playbook-actions">
                <Button size="compact-sm" variant="light" onClick={() => onOpen(p.id)}>Open</Button>
                <Button size="compact-sm" variant="subtle" onClick={() => onCopy(p)} aria-label={`Copy ${p.name}`}>Copy</Button>
                <Button size="compact-sm" variant="subtle" color="red" onClick={() => onRemove(p.id)} aria-label={`Remove ${p.name}`}>Remove</Button>
              </Group>
            </div>
          ))}
        </SimpleGrid>
      )}
    </Card>
  );
}

function Library({ shelf, plays, onShelf, onAdd }: {
  shelf: ConceptKind;
  plays: readonly Play[];
  onShelf: (s: string) => void;
  onAdd: (c: LibraryConcept) => void;
}) {
  const concepts = LIBRARY.filter((c) => c.kind === shelf);
  return (
    <Card className="library">
      <Text className="eyebrow">Concept library</Text>
      <SegmentedControl
        className="mode-toggle" mt={4} mb="md" fullWidth radius="md" aria-label="Pass or run concepts"
        value={shelf} onChange={onShelf}
        data={[{ value: "pass", label: "Pass concepts" }, { value: "run", label: "Run concepts" }]}
      />
      {shelf === "run" && <RunKey />}
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md" mt={shelf === "run" ? "sm" : 0}>
        {concepts.map((c) => {
          const count = plays.filter((p) => p.concept === c.id).length;
          return (
            <div key={c.id} className="concept-card library-card">
              <PlaybookArt
                formation={c.formation} personnel={c.personnel} paths={c.paths}
                order={c.kind === "pass" ? readOrder(c.progression) : undefined} box={c.kind === "run"} defense={c.kind === "run"} readKey={c.readKey} motion={c.motion} label={`${c.name} diagram`}
              />
              <Group justify="space-between" align="baseline" gap="xs">
                <Title order={3} className="concept-name">{c.name}</Title>
                <Text size="xs" c="dimmed">{PERSONNEL[c.personnel].name} · {PLAYBOOK_FORMATIONS[c.formation].name}</Text>
              </Group>
              <Text size="sm">{c.idea}</Text>
              <ConceptNotes concept={c} />
              <Group gap="xs" mt="auto" pt={6}>
                <Button size="compact-md" onClick={() => onAdd(c)} variant={count ? "light" : "filled"}>
                  {count ? "Add again" : "Add right and left"}
                </Button>
                {count > 0 && <Badge variant="light" color="green">In your playbook{count > 2 ? ` (${count} plays)` : ""}</Badge>}
              </Group>
            </div>
          );
        })}
      </SimpleGrid>
    </Card>
  );
}

/** When to call it, its progression, and (for a pass) the coverages it beats and the ones that stop it. */
function ConceptNotes({ concept: c, personnel, progression = true }: { concept: LibraryConcept; personnel?: PersonnelId; progression?: boolean }) {
  const who = (p: PlayerId) => playerName(p, personnel ?? c.personnel);
  return (
    <Stack gap={6} mt={4}>
      <Section title="When to call it"><Text size="sm">{c.when}</Text></Section>
      {progression && (
        <Section title={c.kind === "pass" ? "Progression" : readTitle(c.progression)}>
          <ProgressionList steps={c.progression} names={c.kind === "pass"} who={who} />
        </Section>
      )}
      {c.beats && c.beats.length > 0 && (
        <Section title="Beats">
          <Group gap={4}>{c.beats.map((v) => <Badge key={v} color="green" variant="light">{coverageName(v)}</Badge>)}</Group>
        </Section>
      )}
      {c.struggles && c.struggles.length > 0 && (
        <Section title="Struggles against">
          <Group gap={4}>{c.struggles.map((v) => <Badge key={v} color="red" variant="light">{coverageName(v)}</Badge>)}</Group>
        </Section>
      )}
    </Stack>
  );
}

function ProgressionList({ steps, names, who }: { steps: readonly ProgressionStep[]; names: boolean; who: (p: PlayerId) => string }) {
  return (
    <List type="ordered" size="sm" spacing={2}>
      {steps.map((s, i) => (
        <List.Item key={i}>{names ? <><b>{who(s.player)}</b>{s.what && `: ${s.what}`}</> : s.what}</List.Item>
      ))}
    </List>
  );
}

/** Who's on the line of scrimmage in the formation, and who's off it, in words. */
function LineupText({ formation, personnel }: { formation: PlaybookFormationId; personnel: PersonnelId }) {
  const { on, off } = lineup(formation);
  const letters = (ps: PlayerId[]) => ps.filter((p) => !["LT", "LG", "C", "RG", "RT"].includes(p)).map((p) => playerLabel(p, personnel));
  const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
  return (
    <Text size="sm">
      <b>On the line ({on.length}):</b> the five linemen, {list(letters(on))}. <b>Off the line:</b> {list(letters(off))}.
    </Text>
  );
}

/** What the letters on a run's diagram stand for. */
function RunKey() {
  return (
    <Text size="xs" c="dimmed" className="run-key">
      <span className="key-defense">Defense</span>: E end, N nose tackle, T tackle, W M S linebackers (Will, Mike, Sam),
      $ strong safety, FS free safety. <span className="key-gaps">Gaps</span>: A between the center and guard, B guard and tackle, C tackle
      and tight end, D outside him.
    </Text>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <Text className="playbook-label">{title}</Text>
      {children}
    </div>
  );
}

const KIND_LABELS: Readonly<Record<PathKind, string>> = { route: "Route", block: "Block", carry: "Ball carrier" };
/** What the editor draws: a kind of path, or pre-snap motion. */
type Pen = PathKind | "motion";
const LINEMEN = new Set<PlayerId>(["LT", "LG", "C", "RG", "RT"]);
/** Only the skill players can go in motion. */
const MOVERS = new Set<PlayerId>(["X", "H", "Y", "Z", "RB"]);
const isMover = (p: PlayerId | null): p is Motion["player"] => p !== null && MOVERS.has(p);
/** What a player draws by default: linemen block; on a run the back (or the quarterback) carries and the rest block, on a pass they run routes. */
const defaultPen = (p: PlayerId, kind: ConceptKind | null): PathKind =>
  LINEMEN.has(p) ? "block" : kind === "run" ? (p === "RB" || p === "QB" ? "carry" : "block") : "route";

function Editor({ play, onChange: save, onDelete, onCopy, onBack }: {
  play: Play;
  onChange: (p: Play) => void;
  onDelete: () => void;
  /** Copy the play and open the copy. */
  onCopy: () => void;
  onBack: () => void;
}) {
  // Every change keeps the name's personnel-and-formation prefix in step.
  const onChange = (next: Play) => save(withAutoName(play, next));
  const concept = libraryConcept(play.concept);
  const kind = playKind(play);
  const paths = playPaths(play);
  const motion = playMotion(play);
  const [selected, setSelected] = useState<PlayerId | null>(null);
  const [pen, setPen] = useState<Pen>("route");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [box, setBox] = useState(kind === "run");
  const [showDefense, setShowDefense] = useState(kind === "run");
  const chooseKind = (k: ConceptKind) => {
    onChange(withKind(play, k));
    setBox(k === "run");
    setShowDefense(k === "run");
    if (selected && pen !== "motion") setPen(paths[selected]?.kind ?? defaultPen(selected, k));
  };
  const spots = spotsOf(play.formation);
  const shareable = useMemo(() => [play], [play]);

  const pick = (p: PlayerId) => {
    if (selected === p) {
      setSelected(null);
      return;
    }
    setSelected(p);
    // Drawing motion, a skill player picked next gets motion too; anyone else, his path.
    if (pen !== "motion" || !isMover(p)) setPen(paths[p]?.kind ?? defaultPen(p, kind));
  };
  const setPaths = (next: Play["paths"]) => onChange({ ...play, paths: next });
  const setMotion = (next: Motion | null) => onChange({ ...play, motion: next });
  const choosePen = (k: Pen) => {
    setPen(k);
    if (k === "motion") return;
    const path = selected ? paths[selected] : undefined;
    if (selected && path) setPaths({ ...paths, [selected]: { ...path, kind: k } });
  };
  const drawingMotion = pen === "motion" && isMover(selected);
  const canUndo = drawingMotion ? motion?.player === selected : !!selected && !!paths[selected];

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="center" gap="sm">
        <Button variant="subtle" onClick={onBack}>← Back to your playbook</Button>
        <Button
          variant={confirmDelete ? "filled" : "subtle"} color="red"
          onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))} onBlur={() => setConfirmDelete(false)}
        >
          {confirmDelete ? "Click again to delete" : "Delete play"}
        </Button>
      </Group>
      <Group gap="xs" mt={-8}>
        <Button variant="light" onClick={onCopy}>Copy this play</Button>
        <ShareLink plays={shareable} label="Share this play" what="this play" />
      </Group>

      <Card>
        <Text className="eyebrow">Edit play</Text>
        <Stack gap="sm" mt={4}>
          <SegmentedControl
            aria-label="Run or pass" value={kind ?? "pass"} onChange={(v) => chooseKind(v as ConceptKind)}
            data={[{ value: "pass", label: "Pass" }, { value: "run", label: "Run" }]} fullWidth
          />
          <TextInput
            label="Name" value={play.name} maxLength={60}
            description="Starts with the personnel and formation, and keeps up when you change them, as long as you leave that part as it is." onChange={(e) => onChange({ ...play, name: e.currentTarget.value })} />
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
            <NativeSelect
              label="Personnel" value={play.personnel}
              data={personnelFor(kind).map((p) => ({ value: p, label: `${PERSONNEL[p].name}: ${PERSONNEL[p].summary}` }))}
              onChange={(e) => onChange(withPersonnel(play, e.currentTarget.value as PersonnelId))}
            />
            <NativeSelect
              label="Formation" value={play.formation}
              data={formationsFor(play.personnel, kind).map((f) => ({ value: f, label: PLAYBOOK_FORMATIONS[f].name }))}
              onChange={(e) => onChange(withFormation(play, e.currentTarget.value as PlaybookFormationId))}
            />
          </SimpleGrid>
          <LineupText formation={play.formation} personnel={play.personnel} />
          <Switch
            label="Flip: run it to the other side" checked={play.flip}
            onChange={(e) => onChange({ ...play, flip: e.currentTarget.checked })}
          />
        </Stack>
      </Card>

      <Card>
        <Text className="eyebrow">Draw</Text>
        <Text size="sm" mt={4} aria-live="polite">
          {!selected
            ? "Tap a player, then tap the field to draw his path. To put him in motion before the snap, choose Motion first."
            : pen === "motion" && !isMover(selected)
              ? "Only a receiver, tight end or back can go in motion: tap one of them."
              : drawingMotion
                ? `Motion for the ${playerName(selected, play.personnel).toLowerCase()}: tap where he goes before the snap. His path starts where the motion ends. Only one player can be in motion, so drawing it for another moves it to him.`
                : `Drawing for the ${playerName(selected, play.personnel).toLowerCase()}: tap the field to add each point of his path. Tap him again when he's done.`}
        </Text>
        <Group gap="xs" mt="sm" wrap="wrap">
          <SegmentedControl
            size="sm" aria-label="Path type" value={pen} onChange={(v) => choosePen(v as PathKind)}
            data={[...(Object.keys(KIND_LABELS) as PathKind[]).map((k) => ({ value: k, label: KIND_LABELS[k] })), { value: "motion", label: "Motion" }]}
          />
          <Button
            size="compact-md" variant="light" disabled={!canUndo}
            onClick={() => { if (drawingMotion) setMotion(removeMotionPoint(motion)); else if (selected) setPaths(removeLastPoint(paths, selected)); }}
          >
            Undo point
          </Button>
          <Button
            size="compact-md" variant="light" disabled={!selected || !paths[selected]}
            onClick={() => { if (!selected) return; const { [selected]: _, ...rest } = paths; setPaths(rest); }}
          >
            Erase his path
          </Button>
          <Button size="compact-md" variant="light" disabled={!motion} onClick={() => setMotion(null)}>
            Erase motion
          </Button>
          <Button
            size="compact-md" variant="subtle" color="red" disabled={Object.keys(paths).length === 0 && !motion}
            onClick={() => onChange({ ...play, paths: {}, motion: null })}
          >
            Erase all
          </Button>
          <SegmentedControl
            size="sm" aria-label="View" value={box ? "box" : "field"} onChange={(v) => setBox(v === "box")}
            data={[{ value: "field", label: "Whole field" }, { value: "box", label: "The box" }]}
          />
          <Switch label="Show the defense" checked={showDefense} onChange={(e) => setShowDefense(e.currentTarget.checked)} />
          {concept && (play.paths !== null || play.motion !== undefined || (play.kind != null && play.kind !== concept.kind)) && (
            <Button size="compact-md" variant="subtle" onClick={() => { onChange({ ...play, paths: null, kind: null, motion: undefined }); setBox(concept.kind === "run"); setShowDefense(concept.kind === "run"); }}>Reset to {concept.name}</Button>
          )}
        </Group>
        <PlaybookArt
          formation={play.formation} personnel={play.personnel} paths={paths} flip={play.flip}
          order={kind === "run" ? undefined : readOrder(playProgression(play))}
          selected={selected} onPlayer={pick} depth={box ? undefined : 30} box={box} defense={showDefense} snapToDefense={pen === "block"} readKey={concept?.readKey}
          motion={motion} drawingMotion={drawingMotion}
          onField={(at) => {
            if (!selected) return;
            if (pen === "motion") {
              if (!isMover(selected)) return;
              const [sx, sy] = spots[selected];
              setMotion(addMotionPoint(motion, selected, [at[0] - sx, at[1] - sy]));
              return;
            }
            // His path is drawn from where he is at the snap.
            const [sx, sy] = snapSpot(spots[selected], selected, motion);
            setPaths(addPoint(paths, selected, [at[0] - sx, at[1] - sy], pen));
          }}
          label={`${play.name} diagram. Players are buttons: pick one, then tap the field to draw.`}
          className="big"
        />
        <Group gap="md" mt="xs" className="playbook-legend">
          <span><span className="legend-swatch route" /> Route</span>
          <span><span className="legend-swatch block" /> Block</span>
          <span><span className="legend-swatch carry" /> Ball carrier</span>
          <span>
            <svg className="legend-motion" viewBox="0 0 18 6" aria-hidden><polyline points="0,3 3,0.8 6,5.2 9,0.8 12,5.2 15,0.8 18,3" /></svg> Motion
          </span>
          <span><span className="legend-player on-line" /> On the line</span>
          <span><span className="legend-player" /> Off the line</span>
        </Group>
        {showDefense && <RunKey />}
        <Text size="xs" c="dimmed" mt={4}>Drawn plays aren't graded. Paths follow each player when you change the formation.</Text>
      </Card>

      {concept && (
        <Card>
          <Text className="eyebrow">{concept.name}</Text>
          <Text size="sm" mt={4}>{concept.idea}</Text>
          <ConceptNotes concept={concept} personnel={play.personnel} progression={false} />
        </Card>
      )}

      <ProgressionEditor play={play} run={kind === "run"} onChange={onChange} />

      <Card>
        <Text className="eyebrow">Notes</Text>
        <Textarea
          mt={4} aria-label="Notes" placeholder="Tags, motions, adjustments against the blitz…" autosize minRows={3} maxLength={2000}
          value={play.notes} onChange={(e) => onChange({ ...play, notes: e.currentTarget.value })}
        />
      </Card>
    </Stack>
  );
}

/** The players a read can be for: the five skill players and the quarterback. */
const READ_PLAYERS: readonly PlayerId[] = ["X", "H", "Y", "Z", "RB", "QB"];

/** The play's progression, to reorder, rewrite, add to and take from; a concept's can go back to the original. */
function ProgressionEditor({ play, run, onChange }: { play: Play; run: boolean; onChange: (p: Play) => void }) {
  const concept = libraryConcept(play.concept);
  const steps = playProgression(play);
  const set = (next: ProgressionStep[]) => onChange({ ...play, progression: next });
  const edit = (i: number, step: Partial<ProgressionStep>) => set(steps.map((s, j) => (j === i ? { ...s, ...step } : s)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...steps];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    set(next);
  };
  const paths = playPaths(play);
  const add = () => {
    // The next receiver with a path who isn't read yet; for a run, the back.
    const player = run ? "RB" : READ_PLAYERS.find((p) => paths[p] && !steps.some((s) => s.player === p)) ?? "RB";
    set([...steps, { player, what: "" }]);
  };
  const title = run ? (steps.length > 0 ? readTitle(steps) : "The back's read") : "Progression";

  return (
    <Card>
      <Text className="eyebrow">{title}</Text>
      <Text size="sm" mt={4} mb="sm" c="dimmed">
        {run
          ? "What the ball carrier reads, in order."
          : "The order the quarterback reads, first to last. The numbers on the diagram follow it."}
        {concept && play.progression != null && " Edited from the original."}
      </Text>
      <Stack gap="xs">
        {steps.length === 0 && <Text size="sm">No reads yet.</Text>}
        {steps.map((s, i) => (
          <Group key={i} gap="xs" wrap="nowrap" align="flex-end" className="progression-row">
            <span className="progression-number" aria-hidden>{i + 1}</span>
            <NativeSelect
              aria-label={`Read ${i + 1}: player`} value={s.player} className="progression-player"
              data={READ_PLAYERS.map((p) => ({ value: p, label: playerName(p, play.personnel) }))}
              onChange={(e) => edit(i, { player: e.currentTarget.value as PlayerId })}
            />
            <TextInput
              aria-label={`Read ${i + 1}: what he's looking for`} value={s.what} maxLength={200} style={{ flex: 1 }}
              placeholder={run ? "e.g. Read the play-side linebacker" : "e.g. Corner route: if the cornerback sits low"}
              onChange={(e) => edit(i, { what: e.currentTarget.value })}
            />
            <Button size="compact-md" variant="subtle" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move read ${i + 1} up`}>↑</Button>
            <Button size="compact-md" variant="subtle" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={`Move read ${i + 1} down`}>↓</Button>
            <Button size="compact-md" variant="subtle" color="red" onClick={() => set(steps.filter((_, j) => j !== i))} aria-label={`Remove read ${i + 1}`}>✕</Button>
          </Group>
        ))}
      </Stack>
      <Group gap="xs" mt="sm">
        <Button variant="light" onClick={add} disabled={steps.length >= 12}>Add a read</Button>
        {concept && play.progression != null && (
          <Button variant="subtle" onClick={() => onChange({ ...play, progression: null })}>Reset to {concept.name}'s</Button>
        )}
      </Group>
    </Card>
  );
}
