import { expect, it } from "bun:test";
import { renderAt } from "./render";

it("shows the playbook page with the pass concepts, each with when to call it and a progression", async () => {
  const { html } = await renderAt("/playbook");
  expect(html).toContain("Your playbook");
  expect(html).toContain("No plays yet");
  expect(html).toContain("Concept library");
  expect(html).toContain(">Smash<");
  expect(html).toContain("When to call it");
  expect(html).toContain("Progression");
  expect(html).not.toContain(">Inside Zone<");
  const nav = html.match(/<nav aria-label="Mode"[^>]*>(.*?)<\/nav>/s)?.[1] ?? "";
  expect(nav).toMatch(/<a[^>]*aria-current="page"[^>]*>.*Playbook/s);
});

it("the run shelf shows the run concepts and the back's read", async () => {
  const { html } = await renderAt("/playbook?shelf=run");
  expect(html).toContain(">Inside Zone<");
  expect(html).toContain(">Power<");
  expect(html).toContain("The back&#x27;s read");
  expect(html).not.toContain(">Smash<");
});

it("says so when the play in the address isn't in this browser's playbook", async () => {
  const { html } = await renderAt("/playbook?play=abc123");
  expect(html).toContain("That play isn&#x27;t here");
});

it("offers to share, download, import and print the playbook", async () => {
  const { html } = await renderAt("/playbook");
  for (const label of ["Share playbook", "Download file", "Import file", "Print or save as PDF"]) expect(html).toContain(`>${label}<`);
});

it("a shared link opens on the shared plays (read in the browser)", async () => {
  const { html } = await renderAt("/playbook?shared=1abc");
  expect(html).toContain("Opening the shared plays");
});
