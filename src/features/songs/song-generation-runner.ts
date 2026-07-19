import { getOpenAiImageModel } from "@/features/songs/song-generation-config";
import { createVerseIllustrationPrompt } from "@/features/songs/song-generation-prompts";
import {
  claimNextSongGenerationJob,
  markSongGenerationJobFailed,
} from "@/features/songs/song-generation-queue";
import {
  OPENAI_IMAGES_PROVIDER,
  runSongGenerationWithOpenAiImages,
} from "@/features/songs/song-generation-runner-openai";
import { getSortedPreviousVerses } from "@/features/songs/song-generation-runner-shared";
import type {
  SongGenerationJobClaim,
  SongGenerationRunResult,
  SongGenerationStrategyContext,
} from "@/features/songs/song-generation-runner-types";
import {
  fetchSongGenerationArtifactsByRunId,
  fetchSongGenerationRunById,
} from "@/features/songs/song-generation-runs";
import {
  fetchSongGenerationVerseArtifactsBySong,
  type SongGenerationVerseArtifactDto,
} from "@/features/songs/song-generation-verse-artifacts";

export type { SongGenerationRunResult } from "@/features/songs/song-generation-runner-types";

const createArtifactsMap = (
  artifacts: SongGenerationVerseArtifactDto[],
): Map<string, SongGenerationVerseArtifactDto> =>
  new Map(artifacts.map((artifact) => [artifact.verseId, artifact]));

const buildStrategyContext = async (
  claim: SongGenerationJobClaim,
  provider: string,
  model: string,
): Promise<SongGenerationStrategyContext> => {
  const { job, song, verse } = claim;
  const jobStartedAt = Date.now();
  const run = job.runId ? await fetchSongGenerationRunById(job.runId) : null;
  if (job.runId && !run) {
    throw new Error(`Song generation run ${job.runId} not found.`);
  }

  const artifacts = job.runId
    ? await fetchSongGenerationArtifactsByRunId(job.runId)
    : await fetchSongGenerationVerseArtifactsBySong(song.id);
  const artifactsByVerseId = createArtifactsMap(artifacts);

  const prompt = createVerseIllustrationPrompt(
    song,
    verse,
    job.additionalPromptDirection,
  );

  const previousVerses = getSortedPreviousVerses(song, verse);
  const referencedArtifacts = previousVerses.filter((entry) =>
    artifactsByVerseId.has(entry.id),
  ).length;

  return {
    job,
    song,
    verse,
    run,
    prompt,
    previousVerses,
    artifactsByVerseId,
    referencedArtifacts,
    jobStartedAt,
    provider,
    model,
  };
};

export const processNextSongGenerationJob =
  async (): Promise<SongGenerationRunResult | null> => {
    const provider = OPENAI_IMAGES_PROVIDER;
    const model = getOpenAiImageModel();

    const claim = await claimNextSongGenerationJob();

    if (!claim) {
      console.info(
        JSON.stringify({
          event: "song_generation_job_none_available",
          provider,
          model,
        }),
      );
      return null;
    }

    let context: SongGenerationStrategyContext;
    try {
      context = await buildStrategyContext(claim, provider, model);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await markSongGenerationJobFailed(claim.job.id, message);
      throw error;
    }

    return await runSongGenerationWithOpenAiImages(context);
  };
