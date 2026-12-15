import { getRequiredConfigValue } from "@/config";

const OPENAI_IMAGE_SIZES = [
  "auto",
  "1024x1024",
  "1536x1024",
  "1024x1536",
  "1792x1024",
  "1024x1792",
  "512x512",
  "256x256",
] as const;

const OPENAI_IMAGE_QUALITIES = [
  "auto",
  "standard",
  "hd",
  "low",
  "medium",
  "high",
] as const;

const OPENAI_DEFAULT_IMAGE_MODEL = "gpt-image-2.6-sunburst";
const OPENAI_DEFAULT_STORY_PLANNING_MODEL = "gpt-6.1-terra";
const OPENAI_DEFAULT_IMAGE_SIZE = "1024x1536";
const OPENAI_DEFAULT_IMAGE_QUALITY = "high";

const RETIRED_IMAGE_MODELS = new Set([
  "dall-e-2",
  "dall-e-3",
  "gpt-image-1",
  "gpt-image-1-mini",
  "gpt-image-1.5",
  "gpt-image-1.5-2025-12-16",
  "chatgpt-image-latest",
]);

const RETIRED_STORY_PLANNING_MODELS = new Set([
  "gpt-5-mini",
  "gpt-5-mini-2025-08-07",
]);

const pickOrDefault = <TValue extends string>(
  value: string,
  allowed: ReadonlyArray<TValue>,
  fallback: TValue,
): TValue => allowed.find((candidate) => candidate === value) ?? fallback;

export const getOpenAiImageApiKey = (): string =>
  getRequiredConfigValue("OPENAI_API_KEY");

export const getOpenAiImageModel = (): string => {
  const value = getRequiredConfigValue(
    "OPENAI_IMAGE_MODEL",
    OPENAI_DEFAULT_IMAGE_MODEL,
  ).trim();
  return value && !RETIRED_IMAGE_MODELS.has(value)
    ? value
    : OPENAI_DEFAULT_IMAGE_MODEL;
};

export const getOpenAiStoryPlanningModel = (): string => {
  const value = getRequiredConfigValue(
    "OPENAI_STORY_PLANNING_MODEL",
    OPENAI_DEFAULT_STORY_PLANNING_MODEL,
  ).trim();
  return value && !RETIRED_STORY_PLANNING_MODELS.has(value)
    ? value
    : OPENAI_DEFAULT_STORY_PLANNING_MODEL;
};

export const getOpenAiImageSize = () => {
  const size = pickOrDefault(
    getRequiredConfigValue(
      "OPENAI_IMAGE_SIZE",
      OPENAI_DEFAULT_IMAGE_SIZE,
    ).trim(),
    OPENAI_IMAGE_SIZES,
    OPENAI_DEFAULT_IMAGE_SIZE,
  );
  return size === "256x256" || size === "512x512" ? "1024x1024" : size;
};

export const getOpenAiImageQuality = () => {
  const quality = pickOrDefault(
    getRequiredConfigValue(
      "OPENAI_IMAGE_QUALITY",
      OPENAI_DEFAULT_IMAGE_QUALITY,
    ).trim(),
    OPENAI_IMAGE_QUALITIES,
    OPENAI_DEFAULT_IMAGE_QUALITY,
  );
  switch (quality) {
    case "standard":
      return "medium";
    case "hd":
      return "high";
    default:
      return quality;
  }
};
