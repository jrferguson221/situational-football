import { expect, it } from "bun:test";
import { renderAt } from "./render";

it("marks the current mode's tab as selected", async () => {
  // At 0:00 there's nothing to simulate, so this render is quick.
  const { html } = await renderAt("/best-call?clock=0:00");
  expect(html).toContain("Situational Football");
  const selected = html.match(/<button[^>]*aria-current="page"[^>]*>(.*?)<\/button>/s);
  expect(selected?.[1]).toContain("Simulations: Best call");
  expect(html).toContain("The clock is at 0:00: the game is over.");
});

it("groups like modes behind dropdowns, and links the rest directly", async () => {
  const { html } = await renderAt("/guide");
  const nav = html.match(/<nav aria-label="Mode"[^>]*>(.*?)<\/nav>/s)?.[1] ?? "";
  expect(nav).toContain(">Drills<");
  expect(nav).toContain(">Simulations<");
  expect(nav).toContain(">Learn: Strategy guide<");
  expect(nav).toContain(">Playbook<");
  expect(nav).not.toContain("Decisions of the week");
  expect(nav).not.toContain("Beat the coverage");
});

it("shows a not-found page with a way home for unknown paths", async () => {
  const { html } = await renderAt("/nowhere");
  expect(html).toContain("Page not found");
});

it("one trainer tab covers both leading and trailing, picked by the score", async () => {
  const { html } = await renderAt("/trailing?clock=0:00");
  const selected = html.match(/<button[^>]*aria-current="page"[^>]*>(.*?)<\/button>/s);
  expect(selected?.[1]).toContain("Drills: Play-calling trainer");
  expect(html).not.toContain(">Leading: run out the clock<");
  expect(html).not.toContain('aria-label="Are you leading or trailing?"');
  expect(html).toContain("behind or tied");
});

it("both trainer pages have a New Drive button that deals a random situation", async () => {
  for (const path of ["/", "/trailing"]) {
    const { html } = await renderAt(`${path}?clock=0:00`);
    expect(html).toContain(">New Drive<");
  }
});
