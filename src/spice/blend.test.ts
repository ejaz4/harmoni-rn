import { expect, test } from "bun:test";

import { askedList, blendDescription, blendName, spiceSubtitle, waitingTitle } from "./blend";

const person = (name: string) => ({ name });

test("a Shared Spice is named after its people's first names, its maker first", () => {
  expect(blendName([])).toBe("Friends");
  expect(blendName(["Ejaz Ali"])).toBe("Ejaz & friends");
  expect(blendName(["Ejaz Ali", "Sam Smith"])).toBe("Ejaz & Sam");
  expect(blendName(["Ejaz", "Sam", "Ali"])).toBe("Ejaz, Sam & Ali");
  expect(blendName(["Ejaz", "Sam", "Ali", "Jo"])).toBe("Ejaz, Sam & 2 more");
  expect(blendName(["  ", "Sam"])).toBe("Sam & friends");
});

test("who a new Spice asks in", () => {
  expect(askedList([person("Sam Smith")])).toBe("Sam");
  expect(askedList([person("Sam"), person("Ali")])).toBe("Sam and Ali");
  expect(askedList([person("Sam"), person("Ali"), person("Jo")])).toBe("Sam, Ali and Jo");
  expect(askedList([person("Sam"), person("Ali"), person("Jo"), person("Kim")])).toBe("Sam, Ali and 2 others");
});

test("descriptions and the waiting title", () => {
  expect(blendDescription({ people: [{ id: "1", username: "e", name: "Ejaz", accent: "#fff" }] })).toMatch(/^Waiting for friends/);
  expect(
    blendDescription({
      people: ["Ejaz Ali", "Sam", "Ali"].map((name, i) => ({ id: `${i}`, username: `u${i}`, name, accent: "#fff" })),
    }),
  ).toBe("Blended from how Ejaz, Sam and Ali listen, and different every day.");
  expect(waitingTitle([])).toBe("It's just you so far");
  expect(waitingTitle([person("Sam"), person("Ali")])).toBe("Waiting on Sam and Ali");
  expect(waitingTitle([person("Sam"), person("Ali"), person("Jo")])).toBe("Waiting on Sam, Ali and 1 more");
});

test("card subtitles", () => {
  const u = (id: string) => ({ id, username: id, name: id, accent: "#fff" });
  expect(spiceSubtitle({ kind: "search", blend: { people: [u("a")] } })).toBe("Shared Spice · just you so far");
  expect(spiceSubtitle({ kind: "search", blend: { people: [u("a"), u("b"), u("c")] } })).toBe("Shared Spice · 3 people");
  expect(spiceSubtitle({ kind: "custom", seedCount: 1 })).toBe("Spice · 1 seed");
  expect(spiceSubtitle({ kind: "search" })).toBe("Spice · fresh daily");
  expect(spiceSubtitle({ kind: "search", daily: { part: "Morning", endsAt: "" } })).toBe("Spice · Morning");
});
