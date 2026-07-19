import { expect, test } from "vitest";
import type { SongDetailDto } from "@/features/songs/song-types";
import {
  parseSongVisualPlan,
  SONG_VISUAL_PLAN_VERSION,
} from "@/features/songs/song-visual-plan";

const song: SongDetailDto = {
  id: "song-1",
  slug: "song",
  title: "Song",
  languageCode: "da",
  isPublished: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  coverImageUrl: null,
  tags: [],
  verses: [
    {
      id: "verse-1",
      sequenceNumber: 1,
      lyricText: "First",
      illustrationUrl: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

const validPlan = {
  version: SONG_VISUAL_PLAN_VERSION,
  continuityMode: "narrative",
  premise: "A fox finds its way home.",
  emotionalArc: "Curiosity becomes belonging.",
  characters: [
    {
      id: "fox",
      name: "Fox",
      role: "protagonist",
      visualDescription: "A small russet fox in a blue waistcoat.",
      invariants: ["blue waistcoat", "white-tipped tail"],
    },
  ],
  world: {
    setting: "A mossy woodland",
    palette: ["rust", "moss", "cream"],
    lighting: "warm afternoon",
    recurringMotifs: ["acorns"],
  },
  verses: [
    {
      sequenceNumber: 1,
      characters: ["fox"],
      scene: "The fox enters the woodland.",
      emotionalFocus: "curiosity",
      preserve: ["fox appearance"],
      change: ["fox begins walking"],
    },
  ],
};

test("parseSongVisualPlan accepts a complete plan", () => {
  expect(parseSongVisualPlan(JSON.stringify(validPlan), song)).toEqual(
    validPlan,
  );
});

test("parseSongVisualPlan rejects missing verse beats", () => {
  const invalidPlan = { ...validPlan, verses: [] };
  expect(() => parseSongVisualPlan(JSON.stringify(invalidPlan), song)).toThrow(
    "exactly one beat per verse",
  );
});

test("parseSongVisualPlan rejects undefined character references", () => {
  const invalidPlan = {
    ...validPlan,
    verses: [{ ...validPlan.verses[0], characters: ["owl"] }],
  };
  expect(() => parseSongVisualPlan(JSON.stringify(invalidPlan), song)).toThrow(
    "does not define",
  );
});
