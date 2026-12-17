// Sharing a playbook: a link to copy, a file to download (and import), a printed copy, a call sheet to print
// or download, and the card that opens a playbook someone shared.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Alert, Button, Card, Group, SimpleGrid, Stack, Text, TextInput } from "@mantine/core";
import { libraryConcept, playKind, playMotion, playPaths, type Play } from "./playbook";
import { callSheet, callSheetText, decodePlays, encodePlays, exportFile, parseFile, shareUrl } from "./playbookShare";
import PlaybookArt from "./PlaybookArt";

const plural = (n: number) => `${n} ${n === 1 ? "play" : "plays"}`;

/** A button that makes a share link for the given plays, then shows it to copy (or hand to the phone's share sheet). */
export function ShareLink({ plays, label = "Share link", what }: { plays: readonly Play[]; label?: string; what: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // The link carries the plays as they were: make a new one after they change.
  const snapshot = JSON.stringify(plays);
  useEffect(() => { setLink(null); setCopied(false); }, [snapshot]);

  const make = async () => {
    try {
      setLink(shareUrl(window.location.href, await encodePlays(plays)));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // No clipboard access: select it, so it's one keystroke to copy.
      input.current?.select();
    }
  };
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  if (link === null) {
    return (
      <>
        <Button variant="light" onClick={() => void make()} disabled={plays.length === 0}>{label}</Button>
        {failed && <Text size="sm" c="red">This browser can't make share links. Download the file instead.</Text>}
      </>
    );
  }
  return (
    <Stack gap={6} className="share-box" w="100%">
      <Group gap="xs" wrap="nowrap" align="flex-end">
        <TextInput
          ref={input} label={`Link to ${what}`} value={link} readOnly style={{ flex: 1 }}
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button>
        {canShare && (
          <Button variant="light" onClick={() => void navigator.share({ title: "A playbook from Situational Football", url: link }).catch(() => {})}>
            Share…
          </Button>
        )}
      </Group>
      <Text size="xs" c="dimmed">
        The link carries a copy of {what}: whoever opens it can add them to their own playbook. Changes you make later
        aren't sent; share a new link for those.
      </Text>
    </Stack>
  );
}

/** Download the playbook as a file, import one, or print it. */
export function ExportImport({ plays, onImport }: { plays: readonly Play[]; onImport: (plays: Play[]) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = (text: string, type: string, name: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const download = () => save(exportFile(plays), "application/json", "playbook.json");
  // The call sheet prints on its own: the page says so for the print styles, until the print is done.
  const printCallSheet = () => {
    document.body.dataset["print"] = "call-sheet";
    const done = () => { delete document.body.dataset["print"]; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  };
  const read = async (f: File | undefined) => {
    if (!f) return;
    const imported = parseFile(await f.text());
    if (imported) {
      onImport(imported);
      setMessage({ ok: true, text: `Imported ${plural(imported.length)} from ${f.name}.` });
    } else {
      setMessage({ ok: false, text: `${f.name} isn't a playbook exported from this site.` });
    }
    if (file.current) file.current.value = "";
  };

  return (
    <>
      <Button variant="light" onClick={download} disabled={plays.length === 0}>Download file</Button>
      <Button variant="light" onClick={() => file.current?.click()}>Import file</Button>
      <Button variant="light" onClick={() => window.print()} disabled={plays.length === 0}>Print playbook</Button>
      <Button variant="light" onClick={printCallSheet} disabled={plays.length === 0}>Print call sheet</Button>
      <Button variant="light" onClick={() => save(callSheetText(plays), "text/plain", "call-sheet.txt")} disabled={plays.length === 0}>
        Download call sheet
      </Button>
      {typeof document !== "undefined" && createPortal(<CallSheetPrint plays={plays} />, document.body)}
      <input
        ref={file} type="file" accept=".json,application/json" hidden aria-label="Playbook file to import"
        onChange={(e) => void read(e.currentTarget.files?.[0])}
      />
      {message && <Text size="sm" c={message.ok ? "green" : "red"} w="100%" role="status">{message.text}</Text>}
    </>
  );
}

/** The plays in a shared link: shown, and added to the playbook on request. */
export function SharedPlaybook({ code, onAdd, onClose }: { code: string; onAdd: (plays: Play[]) => void; onClose: () => void }) {
  // undefined while it's read, null if the link is damaged.
  const [plays, setPlays] = useState<Play[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setPlays(undefined);
    void decodePlays(code).then((p) => { if (live) setPlays(p); });
    return () => { live = false; };
  }, [code]);

  if (plays === undefined) return <Card><Text className="eyebrow">Shared playbook</Text><Text mt={4}>Opening the shared plays…</Text></Card>;
  if (plays === null) {
    return (
      <Alert color="red" title="This share link doesn't work" withCloseButton onClose={onClose}>
        It may have been cut short when it was copied. Ask for the link again, or for the playbook file.
      </Alert>
    );
  }
  return (
    <Card className="shared-card">
      <Text className="eyebrow">Shared with you: {plural(plays.length)}</Text>
      <Text mt={4}>Someone shared these plays. Add them to your playbook to open and change them.</Text>
      <Group gap="sm" my="sm">
        <Button onClick={() => onAdd(plays)}>Add {plural(plays.length)} to my playbook</Button>
        <Button variant="subtle" onClick={onClose}>Not now</Button>
      </Group>
      <SimpleGrid cols={{ base: 2, sm: 3, lg: 4 }} spacing="sm">
        {plays.map((p) => (
          <div key={p.id} className="concept-card playbook-card">
            <PlaybookArt formation={p.formation} personnel={p.personnel} paths={playPaths(p)} flip={p.flip} box={playKind(p) === "run"} defense={playKind(p) === "run"} readKey={libraryConcept(p.concept)?.readKey} motion={playMotion(p)} label={`${p.name} diagram`} />
            <Text className="concept-name">{p.name || "Untitled play"}</Text>
          </div>
        ))}
      </SimpleGrid>
    </Card>
  );
}

/** The call sheet as printed: numbered play names in columns, runs then passes. Only shown when it's printed. */
function CallSheetPrint({ plays }: { plays: readonly Play[] }) {
  const sheet = callSheet(plays);
  return (
    <div className="call-sheet" aria-hidden>
      <h1>Call sheet</h1>
      {sheet.sections.map((s) => (
        <section key={s.title}>
          <h2>{s.title}</h2>
          <ol start={s.plays[0]?.number}>{s.plays.map((p) => <li key={p.number}>{p.name}</li>)}</ol>
        </section>
      ))}
    </div>
  );
}
