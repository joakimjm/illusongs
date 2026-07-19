import { expect, test } from "vitest";
import {
  ART_STYLE_BLOCK,
  appendAdditionalPromptDirection,
  createInitialSongIllustrationPrompt,
  createNextVerseIllustrationPrompt,
  createSongAnchorPrompt,
  createSongPlanningPrompt,
  createStoryAnchoredVersePrompt,
  createVerseIllustrationPrompt,
} from "@/features/songs/song-generation-prompts";
import type { SongDetailDto } from "@/features/songs/song-types";
import type { SongVisualPlan } from "@/features/songs/song-visual-plan";

const sampleSong: SongDetailDto = {
  id: "song-1",
  slug: "sample-song",
  title: "Sample Song",
  languageCode: "da",
  isPublished: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  coverImageUrl: null,
  tags: [],
  verses: [
    {
      id: "verse-1",
      sequenceNumber: 1,
      lyricText: "Vers 1 linje 1\nVers 1 linje 2",
      illustrationUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "verse-2",
      sequenceNumber: 2,
      lyricText: "Vers 2 linje 1",
      illustrationUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ],
} as const;

test("createInitialSongIllustrationPrompt includes song context and first verse", () => {
  const prompt = createInitialSongIllustrationPrompt(sampleSong);

  expect(prompt).toContain("Her er en sang:");
  expect(prompt).toContain(sampleSong.title);
  expect(prompt).toContain(sampleSong.verses[0]?.lyricText ?? "");
  expect(prompt).toContain("Illustrerer med følgende stil");
});

test("createInitialSongIllustrationPrompt rejects songs without verses", () => {
  expect(() =>
    createInitialSongIllustrationPrompt({ ...sampleSong, verses: [] }),
  ).toThrow("Song requires at least one verse");
});

test("createNextVerseIllustrationPrompt formats follow-up prompt", () => {
  const prompt = createNextVerseIllustrationPrompt(sampleSong.verses[1]);

  expect(prompt.startsWith("Illustrer næste vers i samme stil")).toBe(true);
  expect(prompt).toContain(sampleSong.verses[1]?.lyricText ?? "");
});

test("appendAdditionalPromptDirection appends direction when provided", () => {
  const prompt = appendAdditionalPromptDirection("Base prompt", "No text");

  expect(prompt).toContain("Base prompt");
  expect(prompt).toContain("Ekstra retning for dette vers:");
  expect(prompt).toContain("No text");
});

test("appendAdditionalPromptDirection ignores blank direction", () => {
  const prompt = appendAdditionalPromptDirection("Base prompt", "   ");

  expect(prompt).toBe("Base prompt");
});

test("createVerseIllustrationPrompt appends additional direction", () => {
  const firstVerse = sampleSong.verses[0];
  if (!firstVerse) {
    throw new Error("Expected sample first verse.");
  }

  const prompt = createVerseIllustrationPrompt(
    sampleSong,
    firstVerse,
    "No text",
  );

  expect(prompt).toContain("Lav en illustration af første vers:");
  expect(prompt).toContain("Ekstra retning for dette vers:");
  expect(prompt).toContain("No text");
});

const samplePlan: SongVisualPlan = {
  version: 1,
  continuityMode: "narrative",
  premise: "A fox follows a lantern home.",
  emotionalArc: "Uncertainty becomes comfort.",
  characters: [
    {
      id: "fox",
      name: "Fox",
      role: "protagonist",
      visualDescription: "A russet fox in a blue coat.",
      invariants: ["blue coat", "white-tipped tail"],
    },
  ],
  world: {
    setting: "A mossy forest",
    palette: ["rust", "moss"],
    lighting: "golden dusk",
    recurringMotifs: ["paper lanterns"],
  },
  verses: [
    {
      sequenceNumber: 1,
      characters: ["fox"],
      scene: "The fox discovers a lantern.",
      emotionalFocus: "wonder",
      preserve: ["fox appearance"],
      change: ["the lantern begins glowing"],
    },
    {
      sequenceNumber: 2,
      characters: ["fox"],
      scene: "The fox follows the lantern.",
      emotionalFocus: "hope",
      preserve: ["fox appearance", "lantern design"],
      change: ["the path opens"],
    },
  ],
};

test("global style explicitly excludes frightening and gruesome imagery", () => {
  expect(ART_STYLE_BLOCK).toContain("Ingen grusomme, skræmmende eller morbide");
  expect(ART_STYLE_BLOCK).not.toContain("grotesk");
});

test("createSongPlanningPrompt includes all lyrics and the optional seed", () => {
  const prompt = createSongPlanningPrompt(sampleSong, "Make the fox the guide");

  expect(prompt).toContain("Verse 1:");
  expect(prompt).toContain("Verse 2:");
  expect(prompt).toContain("Make the fox the guide");
});

test("createSongPlanningPrompt omits editor direction without a seed", () => {
  const prompt = createSongPlanningPrompt(sampleSong, null);

  expect(prompt).not.toContain("Story seed from the editor");
});

test("createSongAnchorPrompt defines characters and universe style", () => {
  const prompt = createSongAnchorPrompt(samplePlan);

  expect(prompt).toContain("canonical visual reference plate");
  expect(prompt).toContain("blue coat");
  expect(prompt).toContain("illusongs-v2-safe-whimsy");
});

test("createSongAnchorPrompt supports a world without recurring characters", () => {
  const prompt = createSongAnchorPrompt({ ...samplePlan, characters: [] });

  expect(prompt).toContain("No recurring character is required");
});

test("createStoryAnchoredVersePrompt separates invariants and changes", () => {
  const verse = sampleSong.verses[1];
  const beat = samplePlan.verses[1];
  if (!verse || !beat) {
    throw new Error("Expected second verse and beat.");
  }

  const prompt = createStoryAnchoredVersePrompt(
    sampleSong,
    verse,
    samplePlan,
    beat,
    null,
    true,
  );

  expect(prompt).toContain("SCENE CHANGES FOR THIS VERSE");
  expect(prompt).toContain("INVARIANTS TO PRESERVE");
  expect(prompt).toContain("Image 2 is the immediately preceding");
});

test("createStoryAnchoredVersePrompt supports an unpopulated independent beat", () => {
  const verse = sampleSong.verses[0];
  if (!verse) {
    throw new Error("Expected first verse.");
  }
  const plan: SongVisualPlan = {
    ...samplePlan,
    continuityMode: "independent",
    characters: [],
  };
  const beat = {
    sequenceNumber: 1,
    characters: ["not-defined"],
    scene: "A quiet landscape.",
    emotionalFocus: "calm",
    preserve: [],
    change: [],
  };

  const prompt = createStoryAnchoredVersePrompt(
    sampleSong,
    verse,
    plan,
    beat,
    undefined,
    false,
  );

  expect(prompt).not.toContain("Image 2 is the immediately preceding");
  expect(prompt).not.toContain("CHARACTERS PRESENT:");
  expect(prompt.match(/- None/g)).toHaveLength(2);
});
