import type { SongDetailDto } from "@/features/songs/song-types";

export const SONG_VISUAL_PLAN_VERSION = 1 as const;

export type SongContinuityMode = "narrative" | "tableau" | "independent";

export type SongVisualCharacter = {
  id: string;
  name: string;
  role: string;
  visualDescription: string;
  invariants: string[];
};

export type SongVisualWorld = {
  setting: string;
  palette: string[];
  lighting: string;
  recurringMotifs: string[];
};

export type SongVerseVisualBeat = {
  sequenceNumber: number;
  characters: string[];
  scene: string;
  emotionalFocus: string;
  preserve: string[];
  change: string[];
};

export type SongVisualPlan = {
  version: typeof SONG_VISUAL_PLAN_VERSION;
  continuityMode: SongContinuityMode;
  premise: string;
  emotionalArc: string;
  characters: SongVisualCharacter[];
  world: SongVisualWorld;
  verses: SongVerseVisualBeat[];
};

type JsonPrimitive = boolean | number | string | null;
type JsonObject = { readonly [key: string]: JsonValue };
type JsonValue = JsonPrimitive | JsonObject | readonly JsonValue[];

const isJsonObject = (value: JsonValue): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isString = (value: JsonValue | undefined): value is string =>
  typeof value === "string";

const isStringArray = (
  value: JsonValue | undefined,
): value is readonly string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const isContinuityMode = (
  value: JsonValue | undefined,
): value is SongContinuityMode =>
  value === "narrative" || value === "tableau" || value === "independent";

const isCharacter = (value: JsonValue): boolean =>
  isJsonObject(value) &&
  isString(value.id) &&
  isString(value.name) &&
  isString(value.role) &&
  isString(value.visualDescription) &&
  isStringArray(value.invariants);

const isWorld = (value: JsonValue | undefined): boolean =>
  value !== undefined &&
  isJsonObject(value) &&
  isString(value.setting) &&
  isStringArray(value.palette) &&
  isString(value.lighting) &&
  isStringArray(value.recurringMotifs);

const isVerseBeat = (value: JsonValue): boolean =>
  isJsonObject(value) &&
  typeof value.sequenceNumber === "number" &&
  Number.isInteger(value.sequenceNumber) &&
  isStringArray(value.characters) &&
  isString(value.scene) &&
  isString(value.emotionalFocus) &&
  isStringArray(value.preserve) &&
  isStringArray(value.change);

const isSongVisualPlan = (value: JsonValue): value is SongVisualPlan =>
  isJsonObject(value) &&
  value.version === SONG_VISUAL_PLAN_VERSION &&
  isContinuityMode(value.continuityMode) &&
  isString(value.premise) &&
  isString(value.emotionalArc) &&
  Array.isArray(value.characters) &&
  value.characters.every(isCharacter) &&
  isWorld(value.world) &&
  Array.isArray(value.verses) &&
  value.verses.every(isVerseBeat);

const hasValidVerseSequence = (
  plan: SongVisualPlan,
  song: SongDetailDto,
): boolean =>
  plan.verses.length === song.verses.length &&
  plan.verses.every(
    (beat, index) => beat.sequenceNumber === song.verses[index]?.sequenceNumber,
  );

const hasValidCharacterReferences = (plan: SongVisualPlan): boolean => {
  const characterIds = new Set(
    plan.characters.map((character) => character.id),
  );
  return plan.verses.every((beat) =>
    beat.characters.every((characterId) => characterIds.has(characterId)),
  );
};

export const parseSongVisualPlan = (
  value: string,
  song: SongDetailDto,
): SongVisualPlan => {
  const parsed: JsonValue = JSON.parse(value);
  if (!isSongVisualPlan(parsed)) {
    throw new Error(
      "Song planning response did not match the required schema.",
    );
  }
  if (!hasValidVerseSequence(parsed, song)) {
    throw new Error("Song plan does not contain exactly one beat per verse.");
  }
  if (!hasValidCharacterReferences(parsed)) {
    throw new Error(
      "Song plan references a character that it does not define.",
    );
  }
  return parsed;
};

export const SONG_VISUAL_PLAN_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "version",
    "continuityMode",
    "premise",
    "emotionalArc",
    "characters",
    "world",
    "verses",
  ],
  properties: {
    version: { type: "integer", const: SONG_VISUAL_PLAN_VERSION },
    continuityMode: {
      type: "string",
      enum: ["narrative", "tableau", "independent"],
    },
    premise: { type: "string" },
    emotionalArc: { type: "string" },
    characters: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "role", "visualDescription", "invariants"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          role: { type: "string" },
          visualDescription: { type: "string" },
          invariants: { type: "array", items: { type: "string" } },
        },
      },
    },
    world: {
      type: "object",
      additionalProperties: false,
      required: ["setting", "palette", "lighting", "recurringMotifs"],
      properties: {
        setting: { type: "string" },
        palette: { type: "array", items: { type: "string" } },
        lighting: { type: "string" },
        recurringMotifs: { type: "array", items: { type: "string" } },
      },
    },
    verses: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "sequenceNumber",
          "characters",
          "scene",
          "emotionalFocus",
          "preserve",
          "change",
        ],
        properties: {
          sequenceNumber: { type: "integer" },
          characters: { type: "array", items: { type: "string" } },
          scene: { type: "string" },
          emotionalFocus: { type: "string" },
          preserve: { type: "array", items: { type: "string" } },
          change: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;
