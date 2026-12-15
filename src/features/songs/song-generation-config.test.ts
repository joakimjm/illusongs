import { afterEach, beforeEach, expect, test } from "vitest";
import {
  getOpenAiImageApiKey,
  getOpenAiImageModel,
  getOpenAiImageQuality,
  getOpenAiImageSize,
  getOpenAiStoryPlanningModel,
} from "./song-generation-config";

const MANAGED_ENV_KEYS = [
  "OPENAI_IMAGE_SIZE",
  "OPENAI_IMAGE_QUALITY",
  "OPENAI_IMAGE_MODEL",
  "OPENAI_API_KEY",
  "OPENAI_STORY_PLANNING_MODEL",
] as const;

type ManagedKey = (typeof MANAGED_ENV_KEYS)[number];

const snapshotEnv = (): Record<ManagedKey, string | undefined> => {
  const snapshot: Partial<Record<ManagedKey, string | undefined>> = {};
  for (const key of MANAGED_ENV_KEYS) {
    snapshot[key] = process.env[key];
  }
  return snapshot as Record<ManagedKey, string | undefined>;
};

const restoreEnv = (snapshot: Record<ManagedKey, string | undefined>): void => {
  for (const key of MANAGED_ENV_KEYS) {
    const value = snapshot[key];
    if (typeof value === "string") {
      process.env[key] = value;
    } else {
      delete process.env[key];
    }
  }
};

const setEnv = (key: ManagedKey, value: string | null): void => {
  if (value === null) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
};

let envSnapshot: Record<ManagedKey, string | undefined>;

beforeEach(() => {
  envSnapshot = snapshotEnv();
  for (const key of MANAGED_ENV_KEYS) {
    delete process.env[key];
  }
});

afterEach(() => {
  restoreEnv(envSnapshot);
});

test("getOpenAiImageSize enforces allowed values", () => {
  expect(getOpenAiImageSize()).toBe("1024x1536");

  setEnv("OPENAI_IMAGE_SIZE", "1792x1024");
  expect(getOpenAiImageSize()).toBe("1792x1024");

  setEnv("OPENAI_IMAGE_SIZE", "256x256");
  expect(getOpenAiImageSize()).toBe("1024x1024");

  setEnv("OPENAI_IMAGE_SIZE", "512x512");
  expect(getOpenAiImageSize()).toBe("1024x1024");

  setEnv("OPENAI_IMAGE_SIZE", "invalid");
  expect(getOpenAiImageSize()).toBe("1024x1536");
});

test("getOpenAiImageQuality returns supported quality options", () => {
  expect(getOpenAiImageQuality()).toBe("high");

  setEnv("OPENAI_IMAGE_QUALITY", "medium");
  expect(getOpenAiImageQuality()).toBe("medium");

  setEnv("OPENAI_IMAGE_QUALITY", "hd");
  expect(getOpenAiImageQuality()).toBe("high");

  setEnv("OPENAI_IMAGE_QUALITY", "standard");
  expect(getOpenAiImageQuality()).toBe("medium");

  setEnv("OPENAI_IMAGE_QUALITY", "ultra");
  expect(getOpenAiImageQuality()).toBe("high");
});

test("getOpenAiImageModel returns configured model or default", () => {
  expect(getOpenAiImageModel()).toBe("gpt-image-2.6-sunburst");

  setEnv("OPENAI_IMAGE_MODEL", "gpt-image-2.6-flare");
  expect(getOpenAiImageModel()).toBe("gpt-image-2.6-flare");
});

test.each([
  "dall-e-2",
  "dall-e-3",
  "gpt-image-1",
  "gpt-image-1-mini",
  "gpt-image-1.5",
  "gpt-image-1.5-2025-12-16",
  "chatgpt-image-latest",
])("getOpenAiImageModel replaces retired model %s", (model) => {
  setEnv("OPENAI_IMAGE_MODEL", model);
  expect(getOpenAiImageModel()).toBe("gpt-image-2.6-sunburst");
});

test("getOpenAiStoryPlanningModel returns configured model or default", () => {
  expect(getOpenAiStoryPlanningModel()).toBe("gpt-6.1-terra");

  setEnv("OPENAI_STORY_PLANNING_MODEL", "gpt-6-luna");
  expect(getOpenAiStoryPlanningModel()).toBe("gpt-6-luna");
});

test.each(["gpt-5-mini", "gpt-5-mini-2025-08-07"])(
  "getOpenAiStoryPlanningModel replaces retired model %s",
  (model) => {
    setEnv("OPENAI_STORY_PLANNING_MODEL", model);
    expect(getOpenAiStoryPlanningModel()).toBe("gpt-6.1-terra");
  },
);

test("getOpenAiImageApiKey reads required secret", () => {
  setEnv("OPENAI_API_KEY", "test-key");
  expect(getOpenAiImageApiKey()).toBe("test-key");
});
