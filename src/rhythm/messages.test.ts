import { describe, expect, test } from "bun:test";

import { parseRhythmMessage, rhythmYear, staysInRhythm } from "./messages";

describe("parseRhythmMessage", () => {
  test("reads the page's messages", () => {
    expect(parseRhythmMessage('{"type":"close"}')).toEqual({ type: "close" });
    expect(parseRhythmMessage('{"type":"ready"}')).toEqual({ type: "ready" });
    expect(parseRhythmMessage('{"type":"share","image":"iVBOR","year":2026}')).toEqual({ type: "share", image: "iVBOR", year: 2026 });
  });
  test("ignores anything else", () => {
    expect(parseRhythmMessage("not json")).toBeNull();
    expect(parseRhythmMessage('{"type":"share","image":"","year":2026}')).toBeNull();
    expect(parseRhythmMessage('{"type":"share","year":2026}')).toBeNull();
    expect(parseRhythmMessage('{"type":"navigate","to":"/"}')).toBeNull();
    expect(parseRhythmMessage("null")).toBeNull();
  });
});

test("rhythmYear shows last year's story in January", () => {
  expect(rhythmYear(new Date(2027, 0, 20))).toBe(2026);
  expect(rhythmYear(new Date(2026, 11, 9))).toBe(2026);
  expect(rhythmYear(new Date(2026, 1, 1))).toBe(2026);
});

test("staysInRhythm keeps the web view on Rhythm", () => {
  const origin = "https://music.example.com";
  expect(staysInRhythm("https://music.example.com/embed/rhythm?ticket=x", origin)).toBe(true);
  expect(staysInRhythm("https://music.example.com/_next/static/a.js", origin)).toBe(true);
  expect(staysInRhythm("https://music.example.com/", origin)).toBe(false);
  expect(staysInRhythm("https://elsewhere.example.com/embed/rhythm", origin)).toBe(false);
  expect(staysInRhythm("about:blank", origin)).toBe(true);
});
