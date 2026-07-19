import { expect, test } from "vitest";
import {
  InvalidSongDraftRequestError,
  parseCreateSongDraftPayload,
} from "./route";

test("parseCreateSongDraftPayload accepts valid payload", () => {
  const payload = parseCreateSongDraftPayload({
    title: "Ny Sang",
    verses: "Vers 1\n\nVers 2",
    tags: ["Barnlig", "Rolig"],
    languageCode: "da",
    generationMethod: "story_anchored",
    storySeed: "Follow one family through the changing seasons.",
  });

  expect(payload.title).toBe("Ny Sang");
  expect(payload.verses).toBe("Vers 1\n\nVers 2");
  expect(payload.tags).toEqual(["Barnlig", "Rolig"]);
  expect(payload.languageCode).toBe("da");
  expect(payload.generationMethod).toBe("story_anchored");
  expect(payload.storySeed).toBe(
    "Follow one family through the changing seasons.",
  );
});

test("parseCreateSongDraftPayload defaults to legacy generation", () => {
  const payload = parseCreateSongDraftPayload({
    title: "Ældre metode",
    verses: "Vers 1",
    storySeed: "Ignored for legacy generation",
  });

  expect(payload.generationMethod).toBe("legacy");
  expect(payload.storySeed).toBeUndefined();
});

test("parseCreateSongDraftPayload requires title and verses", () => {
  expect(() => parseCreateSongDraftPayload({ verses: "" })).toThrowError(
    InvalidSongDraftRequestError,
  );

  expect(() => parseCreateSongDraftPayload({ title: "Hej" })).toThrowError(
    InvalidSongDraftRequestError,
  );
});
