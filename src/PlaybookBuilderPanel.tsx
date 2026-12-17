// Build me a playbook: one question at a time about the offense, then the plays it gets, to add to the playbook.

import { useMemo, useState, type ReactNode } from "react";
import { Button, Card, Group, SimpleGrid, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import { PERSONNEL_IDS } from "@situational-football/schemas";
import { PERSONNEL, playKind, type PersonnelId, type Play } from "./playbook";
import {
  SIZES, buildPlaybook, runCount,
  type Alignment, type Balance, type BuilderAnswers, type Quarterback, type Scheme,
} from "./playbookBuilder";

interface Option<T> { value: T; label: string; detail?: string }

const ALIGNMENTS: readonly Option<Alignment>[] = [
  { value: "shotgun", label: "Shotgun", detail: "Five yards deep: spread passing, and read options" },
  { value: "pistol", label: "Pistol", detail: "Four yards deep with the back behind: read options and downhill runs" },
  { value: "under-center", label: "Under center", detail: "Play-action, the I-formation and bootlegs" },
];
const QUARTERBACKS: readonly Option<Quarterback>[] = [
  { value: "mobile", label: "Mobile", detail: "A runner: three read options, two designed quarterback runs, and three bootlegs" },
  { value: "dual", label: "Dual threat", detail: "Can hurt you running: two read options, a quarterback draw, and two bootlegs" },
  { value: "pocket", label: "Drop-back passer", detail: "Stays in the pocket: no read options or quarterback runs, and only the protected waggle" },
];
const SCHEMES: readonly Option<Scheme>[] = [
  { value: "zone", label: "Zone", detail: "Inside and outside zone: the line blocks an area, the back picks the hole" },
  { value: "gap", label: "Gap", detail: "Power, counter, trap and iso: down blocks and pullers to a set hole" },
  { value: "both", label: "Both", detail: "A mix of zone and gap runs" },
];
const BALANCES: readonly Option<Balance>[] = [
  { value: "run", label: "Run first", detail: "About 60% runs" },
  { value: "balanced", label: "Balanced", detail: "About 45% runs" },
  { value: "pass", label: "Pass first", detail: "About 30% runs" },
];

const STEPS = ["personnel", "alignment", "quarterback", "scheme", "balance", "size", "review"] as const;

export default function PlaybookBuilderPanel({ defaultPersonnel, onAdd, onCancel }: {
  defaultPersonnel: PersonnelId;
  onAdd: (plays: Play[]) => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState(0);
  const [base, setBase] = useState<PersonnelId>(defaultPersonnel);
  const [others, setOthers] = useState<PersonnelId[]>([]);
  const [alignments, setAlignments] = useState<Alignment[]>(["shotgun"]);
  const [quarterback, setQuarterback] = useState<Quarterback>("dual");
  const [scheme, setScheme] = useState<Scheme>("both");
  const [balance, setBalance] = useState<Balance>("balanced");
  const [size, setSize] = useState<number>(20);
  const answers: BuilderAnswers = useMemo(
    () => ({ personnel: [base, ...others.filter((p) => p !== base)], alignments, quarterback, scheme, balance, size }),
    [base, others, alignments, quarterback, scheme, balance, size],
  );
  const plays = useMemo(() => (STEPS[step] === "review" ? buildPlaybook(answers) : []), [answers, step]);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const last = step === STEPS.length - 1;
  const canGo = STEPS[step] !== "alignment" || alignments.length > 0;

  const body: Record<(typeof STEPS)[number], ReactNode> = {
    personnel: (
      <>
        <Question title="What's your base personnel?" hint="The grouping you line up in most. New plays go in it unless a play is drawn for another you use." />
        <Tiles options={PERSONNEL_IDS.map((p) => ({ value: p, label: PERSONNEL[p].name, detail: PERSONNEL[p].summary }))} selected={[base]} onPick={setBase} />
        <Text fw={600} mt="lg" mb={4}>Any other groupings you use?</Text>
        <Text size="sm" c="dimmed" mb="sm">Optional. Plays drawn for one of these (like Power in 21 personnel) stay in it.</Text>
        <Tiles
          options={PERSONNEL_IDS.filter((p) => p !== base).map((p) => ({ value: p, label: PERSONNEL[p].name, detail: PERSONNEL[p].summary }))}
          selected={others} onPick={(p) => setOthers(toggle(others, p))} multi
        />
      </>
    ),
    alignment: (
      <>
        <Question title="Where does your quarterback line up?" hint="Pick all you use. Read options and quarterback runs need the shotgun or the pistol." />
        <Tiles options={ALIGNMENTS} selected={alignments} onPick={(a) => setAlignments(toggle(alignments, a))} multi />
      </>
    ),
    quarterback: (
      <>
        <Question title="Is your quarterback mobile, or a drop-back passer?" hint="This decides the read options, designed quarterback runs, and how many bootlegs and rollouts you get." />
        <Tiles options={QUARTERBACKS} selected={[quarterback]} onPick={setQuarterback} />
      </>
    ),
    scheme: (
      <>
        <Question title="How do you block your runs?" />
        <Tiles options={SCHEMES} selected={[scheme]} onPick={setScheme} />
      </>
    ),
    balance: (
      <>
        <Question title="Are you run first or pass first?" />
        <Tiles options={BALANCES} selected={[balance]} onPick={setBalance} />
      </>
    ),
    size: (
      <>
        <Question
          title="How many plays?"
          hint={`About ${runCount(size, balance)} runs and ${size - runCount(size, balance)} passes, each to the right and to the left. Your quarterback's plays are always in.`}
        />
        <Tiles options={SIZES.map((n) => ({ value: n, label: `${n} plays` }))} selected={[size]} onPick={setSize} />
      </>
    ),
    review: <Review plays={plays} />,
  };

  return (
    <Card>
      <Group justify="space-between" align="baseline">
        <Text className="eyebrow">Build me a playbook</Text>
        <Text size="sm" c="dimmed">{last ? "Your playbook" : `Question ${step + 1} of ${STEPS.length - 1}`}</Text>
      </Group>
      <Stack gap={0} mt="sm">{body[STEPS[step]!]}</Stack>
      <Group justify="space-between" mt="lg" gap="sm">
        <Button variant="subtle" onClick={onCancel}>Cancel</Button>
        <Group gap="sm">
          {step > 0 && <Button variant="light" onClick={() => setStep(step - 1)}>Back</Button>}
          {last
            ? <Button onClick={() => onAdd(plays)} disabled={plays.length === 0}>Add {plays.length / 2} plays, right and left</Button>
            : <Button onClick={() => setStep(step + 1)} disabled={!canGo}>{step === STEPS.length - 2 ? "Build it" : "Next"}</Button>}
        </Group>
      </Group>
    </Card>
  );
}

function Question({ title, hint }: { title: string; hint?: string }) {
  return (
    <>
      <Title order={3} mb={4}>{title}</Title>
      {hint && <Text size="sm" c="dimmed" mb="sm">{hint}</Text>}
      {!hint && <div style={{ height: 8 }} />}
    </>
  );
}

/** Choices as tiles: one (like radio buttons) or several (like checkboxes). */
function Tiles<T extends string | number>({ options, selected, onPick, multi = false }: {
  options: readonly Option<T>[];
  selected: readonly T[];
  onPick: (v: T) => void;
  multi?: boolean;
}) {
  return (
    <SimpleGrid cols={{ base: 1, sm: options.length > 3 ? 3 : options.length }} spacing="sm" role={multi ? "group" : "radiogroup"}>
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <UnstyledButton
            key={String(o.value)} className={`builder-tile${on ? " on" : ""}`} onClick={() => onPick(o.value)}
            role={multi ? "checkbox" : "radio"} aria-checked={on}
          >
            <Text fw={700}>{o.label}</Text>
            {o.detail && <Text size="sm" c="dimmed">{o.detail}</Text>}
          </UnstyledButton>
        );
      })}
    </SimpleGrid>
  );
}

/** The plays it built: runs, then passes, each with where it lines up. */
function Review({ plays: both }: { plays: readonly Play[] }) {
  // Each play comes right and left; list it once, by its right-hand name, with the direction off the end.
  const plays = both.filter((p) => !p.flip).map((p) => ({ ...p, name: p.name.replace(/ Right$/, "") }));
  const runs = plays.filter((p) => playKind(p) === "run"), passes = plays.filter((p) => playKind(p) !== "run");
  if (plays.length === 0) {
    return <Text>Nothing fits those answers. Go back and add a personnel grouping or another place the quarterback lines up.</Text>;
  }
  return (
    <>
      <Title order={3} mb={4}>{plays.length} plays: {runs.length} runs and {passes.length} passes</Title>
      <Text size="sm" c="dimmed" mb="sm">
        Each goes into your playbook twice, to the right and to the left ({both.length} in all), where you can open any of them to change it.
      </Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        {[["Runs", runs], ["Passes", passes]].map(([title, list]) => (
          <div key={title as string}>
            <Text className="playbook-label">{title as string}</Text>
            <ul className="builder-list">
              {(list as Play[]).map((p) => <li key={p.id}>{p.name}</li>)}
            </ul>
          </div>
        ))}
      </SimpleGrid>
    </>
  );
}
