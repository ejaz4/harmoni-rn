// Words for Shared Spices (Blends), as the web puts them. Pure, for bun test.

import type { BlendInfo, SpiceCard } from "@/api/types";
import { plural } from "@/lib/format";

const MAX = 60;

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/**
 * A Blend's name, from its people's first names, its maker first: "Ejaz & friends"
 * while it's just them, then "Ejaz & Sam", "Ejaz, Sam & Ali", "Ejaz, Sam & 2 more".
 */
export function blendName(names: string[]): string {
  const first = names.map(firstName).filter(Boolean);
  const [a, b, c] = first;
  const name =
    first.length === 0
      ? "Friends"
      : first.length === 1
        ? `${a} & friends`
        : first.length === 2
          ? `${a} & ${b}`
          : first.length === 3
            ? `${a}, ${b} & ${c}`
            : `${a}, ${b} & ${first.length - 2} more`;
  return name.slice(0, MAX);
}

/** "Sam", "Sam and Ali", "Sam, Ali and Jo". */
export function andList(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Who a new Spice asks in: "Sam and Ali", or "Sam, Ali and 3 others" past three. */
export function askedList(people: { name: string }[]): string {
  const names = people.map((p) => firstName(p.name));
  if (names.length > 3) return `${names.slice(0, 2).join(", ")} and ${names.length - 2} others`;
  return andList(names);
}

/** "Blended from how Ejaz, Sam and Ali listen…", or waiting for someone to join. */
export function blendDescription(blend: Pick<BlendInfo, "people">): string {
  if (blend.people.length < 2) return "Waiting for friends. Once someone joins, it's a mix of how you all listen.";
  return `Blended from how ${andList(blend.people.map((p) => firstName(p.name)))} listen, and different every day.`;
}

/** A Shared Spice nobody's joined yet: "Waiting on Sam and Ali", or "It's just you so far". */
export function waitingTitle(invited: { name: string }[]): string {
  const asked = invited.map((p) => firstName(p.name));
  if (!asked.length) return "It's just you so far";
  return `Waiting on ${asked.length <= 2 ? asked.join(" and ") : `${asked.slice(0, 2).join(", ")} and ${asked.length - 2} more`}`;
}

/** "Spice · 12 seeds", "Spice · fresh daily", "Shared Spice · 3 people". */
export function spiceSubtitle(spice: Pick<SpiceCard, "kind" | "seedCount" | "daily" | "blend">): string {
  if (spice.daily) return `Spice · ${spice.daily.part}`;
  if (spice.blend)
    return spice.blend.people.length < 2
      ? "Shared Spice · just you so far"
      : `Shared Spice · ${plural(spice.blend.people.length, "person", "people")}`;
  return spice.kind === "custom" ? `Spice · ${plural(spice.seedCount ?? 0, "seed")}` : "Spice · fresh daily";
}
