import { Buffer } from "node:buffer";
import OpenAI, { toFile } from "openai";
import {
  getOpenAiImageApiKey,
  getOpenAiImageQuality,
  getOpenAiImageSize,
  getOpenAiStoryPlanningModel,
} from "@/features/songs/song-generation-config";
import {
  ART_STYLE_BLOCK,
  createSongAnchorPrompt,
  createSongPlanningPrompt,
  createStoryAnchoredVersePrompt,
  ILLUSONGS_STYLE_VERSION,
} from "@/features/songs/song-generation-prompts";
import {
  markSongGenerationJobCompleted,
  markSongGenerationJobFailed,
  recordSongGenerationVerseArtifact,
} from "@/features/songs/song-generation-queue";
import { bufferToArrayBuffer } from "@/features/songs/song-generation-runner-shared";
import type {
  SongGenerationRunResult,
  SongGenerationStrategyContext,
} from "@/features/songs/song-generation-runner-types";
import {
  type SongGenerationRunDto,
  updateSongGenerationRunAnchor,
  updateSongGenerationRunPlan,
} from "@/features/songs/song-generation-runs";
import {
  parseSongVisualPlan,
  SONG_VISUAL_PLAN_JSON_SCHEMA,
  type SongVisualPlan,
} from "@/features/songs/song-visual-plan";
import {
  type StoredVerseIllustration,
  saveVerseIllustration,
  storeVerseIllustration,
} from "@/features/songs/verse-illustration-service";
import { getVerseIllustrationPublicUrl } from "@/features/songs/verse-illustration-storage";

export const OPENAI_IMAGES_PROVIDER = "openai_images" as const;

const createOpenAiClient = (): OpenAI =>
  new OpenAI({
    apiKey: getOpenAiImageApiKey(),
  });

const decodeBase64Image = (value: string): Buffer => {
  const normalized = value.includes(",")
    ? value.slice(value.lastIndexOf(",") + 1)
    : value;
  return Buffer.from(normalized, "base64");
};

const requireGeneratedImage = (imageData: string | undefined): Buffer => {
  if (!imageData) {
    throw new Error("Image generation response missing image data.");
  }
  return decodeBase64Image(imageData);
};

const getOpenAiImageEditSize = () => {
  const size = getOpenAiImageSize();
  return size === "1792x1024" || size === "1024x1792" ? "1024x1536" : size;
};

const getOpenAiImageEditQuality = () => {
  const quality = getOpenAiImageQuality();
  return quality === "hd" ? "high" : quality;
};

const buildLegacyImagePrompt = (
  context: SongGenerationStrategyContext,
): string => {
  const segments: string[] = [
    [
      "Create a single illustration for the next verse in an illustrated song.",
      "Maintain this established art style and emotional tone across every frame:",
      "",
      ART_STYLE_BLOCK,
    ].join("\n"),
    "Preserve character continuity, staging, and palette choices across the full song.",
  ];

  for (const verse of context.previousVerses) {
    const artifact = context.artifactsByVerseId.get(verse.id);
    const summary = artifact?.imageSummary?.trim().length
      ? artifact.imageSummary.trim()
      : `Illustration already established for verse ${verse.sequenceNumber}. Maintain visual continuity with that scene.`;

    segments.push(
      [
        `Previous verse ${verse.sequenceNumber} lyric:`,
        verse.lyricText.trim(),
        "",
        `Illustration summary: ${summary}`,
      ].join("\n"),
    );
  }

  segments.push(
    [
      `Current verse ${context.verse.sequenceNumber} lyric:`,
      context.verse.lyricText.trim(),
    ].join("\n"),
  );
  segments.push(`Illustration prompt: ${context.prompt}`);

  return segments.join("\n\n");
};

const planSong = async (
  client: OpenAI,
  context: SongGenerationStrategyContext,
): Promise<SongVisualPlan> => {
  const run = context.run;
  if (!run) {
    throw new Error("Story-anchored generation requires a generation run.");
  }
  if (run.plan) {
    return parseSongVisualPlan(run.plan, context.song);
  }

  const planningModel = getOpenAiStoryPlanningModel();
  const response = await client.responses.create({
    model: planningModel,
    instructions:
      "You are the story director for Illusongs. Return a concrete, visually coherent, child-safe plan that strictly follows the supplied schema.",
    input: createSongPlanningPrompt(context.song, run.storySeed),
    text: {
      format: {
        type: "json_schema",
        name: "song_visual_plan",
        description:
          "A complete visual continuity plan with one beat per song verse.",
        strict: true,
        schema: SONG_VISUAL_PLAN_JSON_SCHEMA,
      },
    },
  });
  const plan = parseSongVisualPlan(response.output_text, context.song);
  const persisted = await updateSongGenerationRunPlan({
    runId: run.id,
    plan: JSON.stringify(plan),
    styleVersion: ILLUSONGS_STYLE_VERSION,
  });
  if (!persisted.plan) {
    throw new Error("Song generation run did not retain its visual plan.");
  }
  return parseSongVisualPlan(persisted.plan, context.song);
};

const resolveAnchorUrl = (run: SongGenerationRunDto): string | null =>
  run.anchorImageUrl ?? getVerseIllustrationPublicUrl(run.anchorImagePath);

const generateSongAnchor = async (
  client: OpenAI,
  context: SongGenerationStrategyContext,
  plan: SongVisualPlan,
): Promise<string> => {
  const run = context.run;
  if (!run) {
    throw new Error("Song anchor generation requires a generation run.");
  }
  const existingUrl = resolveAnchorUrl(run);
  if (existingUrl) {
    return existingUrl;
  }

  const response = await client.images.generate({
    model: context.model,
    prompt: createSongAnchorPrompt(plan),
    n: 1,
    size: getOpenAiImageSize(),
    quality: getOpenAiImageQuality(),
    output_format: "png",
  });
  const anchorBuffer = requireGeneratedImage(response.data?.[0]?.b64_json);
  const stored = await storeVerseIllustration({
    songId: context.song.id,
    verseId: "anchor",
    generationRunId: run.id,
    imageData: bufferToArrayBuffer(anchorBuffer),
  });
  const persisted = await updateSongGenerationRunAnchor({
    runId: run.id,
    anchorImageUrl: stored.publicUrl,
    anchorImagePath: stored.storagePath,
    anchorThumbnailPath: stored.thumbnailPath,
  });
  const persistedUrl = resolveAnchorUrl(persisted);
  if (!persistedUrl) {
    throw new Error("Song generation run did not retain its anchor image.");
  }
  return persistedUrl;
};

const loadReferenceImage = async (
  imageUrl: string,
  fileName: string,
): Promise<File> => {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(
      `Failed to load generation reference image (${response.status}).`,
    );
  }
  return await toFile(await response.arrayBuffer(), fileName, {
    type: response.headers.get("content-type") ?? "image/webp",
  });
};

const getPreviousVerseImageUrl = (
  context: SongGenerationStrategyContext,
): string | null => {
  const previousVerse = context.previousVerses.at(-1);
  if (!previousVerse) {
    return null;
  }
  const artifact = context.artifactsByVerseId.get(previousVerse.id);
  return (
    artifact?.imageUrl ??
    getVerseIllustrationPublicUrl(artifact?.imagePath ?? null)
  );
};

const generateStoryAnchoredVerse = async (
  client: OpenAI,
  context: SongGenerationStrategyContext,
): Promise<{ buffer: Buffer; prompt: string; summary: string }> => {
  const plan = await planSong(client, context);
  const beat = plan.verses.find(
    (entry) => entry.sequenceNumber === context.verse.sequenceNumber,
  );
  if (!beat) {
    throw new Error(
      `Song visual plan is missing verse ${context.verse.sequenceNumber}.`,
    );
  }
  const anchorUrl = await generateSongAnchor(client, context, plan);
  const previousImageUrl = getPreviousVerseImageUrl(context);
  const references = [await loadReferenceImage(anchorUrl, "song-anchor.webp")];
  if (previousImageUrl) {
    references.push(
      await loadReferenceImage(previousImageUrl, "previous-verse.webp"),
    );
  }
  const prompt = createStoryAnchoredVersePrompt(
    context.song,
    context.verse,
    plan,
    beat,
    context.job.additionalPromptDirection,
    previousImageUrl !== null,
  );
  const response = await client.images.edit({
    model: context.model,
    image: references,
    prompt,
    n: 1,
    size: getOpenAiImageEditSize(),
    quality: getOpenAiImageEditQuality(),
    output_format: "png",
    input_fidelity: "high",
  });
  return {
    buffer: requireGeneratedImage(response.data?.[0]?.b64_json),
    prompt,
    summary: beat.scene,
  };
};

const generateLegacyVerse = async (
  client: OpenAI,
  context: SongGenerationStrategyContext,
): Promise<{ buffer: Buffer; prompt: string; summary: string }> => {
  const prompt = buildLegacyImagePrompt(context);
  const response = await client.images.generate({
    model: context.model,
    prompt,
    n: 1,
    size: getOpenAiImageSize(),
    quality: getOpenAiImageQuality(),
    output_format: "png",
  });
  const revisedPrompt = response.data?.[0]?.revised_prompt?.trim() ?? "";
  return {
    buffer: requireGeneratedImage(response.data?.[0]?.b64_json),
    prompt,
    summary: revisedPrompt.length > 0 ? revisedPrompt : context.prompt,
  };
};

const persistGeneratedVerse = async (
  context: SongGenerationStrategyContext,
  buffer: Buffer,
): Promise<StoredVerseIllustration> => {
  if (context.run) {
    return await storeVerseIllustration({
      songId: context.song.id,
      verseId: context.verse.id,
      generationRunId: context.run.id,
      imageData: bufferToArrayBuffer(buffer),
    });
  }
  return await saveVerseIllustration({
    songId: context.song.id,
    verseId: context.verse.id,
    imageData: bufferToArrayBuffer(buffer),
  });
};

export const runSongGenerationWithOpenAiImages = async (
  context: SongGenerationStrategyContext,
): Promise<SongGenerationRunResult> => {
  const client = createOpenAiClient();
  const jobStartedAt = context.jobStartedAt;
  let generationStartedAt: number | null = null;
  let generationDurationMs: number | null = null;
  const method = context.run?.method ?? "legacy";

  console.info(
    JSON.stringify({
      event: "song_generation_job_claimed",
      jobId: context.job.id,
      runId: context.run?.id ?? null,
      method,
      songId: context.job.songId,
      verseId: context.verse.id,
      verseSequence: context.verse.sequenceNumber,
      attempts: context.job.attempts,
      provider: OPENAI_IMAGES_PROVIDER,
      model: context.model,
    }),
  );

  try {
    generationStartedAt = Date.now();
    const generated =
      method === "story_anchored"
        ? await generateStoryAnchoredVerse(client, context)
        : await generateLegacyVerse(client, context);
    generationDurationMs = Date.now() - generationStartedAt;
    const stored = await persistGeneratedVerse(context, generated.buffer);

    await recordSongGenerationVerseArtifact({
      jobId: context.job.id,
      verseId: context.verse.id,
      prompt: generated.prompt,
      provider: OPENAI_IMAGES_PROVIDER,
      model: context.model,
      imageUrl: stored.publicUrl,
      imagePath: stored.storagePath,
      thumbnailPath: stored.thumbnailPath,
      imageSummary: generated.summary,
    });
    await markSongGenerationJobCompleted(context.job.id);

    console.info(
      JSON.stringify({
        event: "song_generation_job_completed",
        jobId: context.job.id,
        runId: context.run?.id ?? null,
        method,
        songId: context.song.id,
        verseId: context.verse.id,
        verseSequence: context.verse.sequenceNumber,
        provider: OPENAI_IMAGES_PROVIDER,
        model: context.model,
        staged: context.run !== null,
        totalDurationMs: Date.now() - jobStartedAt,
        generationDurationMs,
      }),
    );

    return {
      jobId: context.job.id,
      songId: context.song.id,
      verseSequence: context.verse.sequenceNumber,
      provider: OPENAI_IMAGES_PROVIDER,
      model: context.model,
      conversationId: null,
      responseId: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      JSON.stringify({
        event: "song_generation_job_failed",
        jobId: context.job.id,
        runId: context.run?.id ?? null,
        method,
        songId: context.song.id,
        verseId: context.verse.id,
        verseSequence: context.verse.sequenceNumber,
        error: message,
        provider: OPENAI_IMAGES_PROVIDER,
        model: context.model,
        totalDurationMs: Date.now() - jobStartedAt,
        generationDurationMs:
          generationStartedAt !== null
            ? Date.now() - generationStartedAt
            : null,
      }),
    );
    await markSongGenerationJobFailed(context.job.id, message);
    throw error;
  }
};
