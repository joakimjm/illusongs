import { expect, test } from "vitest";
import { createSong } from "@/features/songs/song-commands";
import {
  claimNextSongGenerationJob,
  markSongGenerationJobCompleted,
  markSongGenerationJobFailed,
  recordSongGenerationVerseArtifact,
  resetSongGenerationJob,
} from "@/features/songs/song-generation-queue";
import {
  activateSongGenerationRun,
  createSongGenerationRun,
  fetchSongGenerationRunById,
  findSongGenerationRunPreview,
  updateSongGenerationRunAnchor,
  updateSongGenerationRunPlan,
} from "@/features/songs/song-generation-runs";
import { registerDatabaseTestSuite } from "@/features/testing/database-test-harness";
import { withTestPool } from "@/features/testing/postgres-test-utils";

const TABLES: readonly string[] = [
  "song_generation_verse_artifacts",
  "song_generation_jobs",
  "song_generation_runs",
  "song_tags",
  "song_verses",
  "songs",
  "tags",
];

registerDatabaseTestSuite({ truncateTables: TABLES });

const seedSong = async () =>
  createSong({
    slug: "run-test-song",
    title: "Run Test Song",
    languageCode: "da",
    isPublished: true,
    tags: [],
    verses: [
      {
        sequenceNumber: 1,
        lyricText: "Første vers",
        illustrationUrl: "https://example.com/current-1.webp",
      },
      {
        sequenceNumber: 2,
        lyricText: "Andet vers",
        illustrationUrl: "https://example.com/current-2.webp",
      },
    ],
  });

const recordClaimArtifact = async (
  claim: NonNullable<Awaited<ReturnType<typeof claimNextSongGenerationJob>>>,
) => {
  await recordSongGenerationVerseArtifact({
    jobId: claim.job.id,
    verseId: claim.verse.id,
    prompt: `Prompt ${claim.verse.sequenceNumber}`,
    provider: "openai",
    model: "image-model",
    imageUrl: `https://example.com/generated-${claim.verse.sequenceNumber}.webp`,
    imagePath: `generated-${claim.verse.sequenceNumber}.webp`,
    thumbnailPath: `generated-${claim.verse.sequenceNumber}-thumb.webp`,
    imageSummary: `Verse ${claim.verse.sequenceNumber}`,
  });
};

test("createSongGenerationRun creates a staged job for every verse", async () => {
  const song = await seedSong();
  const run = await createSongGenerationRun({
    songId: song.id,
    method: "story_anchored",
    storySeed: "  En ræv følger månen.  ",
  });

  expect(run.method).toBe("story_anchored");
  expect(run.status).toBe("pending");
  expect(run.storySeed).toBe("En ræv følger månen.");

  const jobs = await withTestPool(async (pool) => {
    const result = await pool.query<{
      run_id: string;
      sequence_number: number;
    }>(
      `
        SELECT job.run_id, verse.sequence_number
        FROM song_generation_jobs job
        JOIN song_verses verse ON verse.id = job.verse_id
        WHERE job.run_id = $1
        ORDER BY verse.sequence_number
      `,
      [run.id],
    );
    return result.rows;
  });

  expect(jobs).toHaveLength(2);
  expect(jobs.map((job) => job.sequence_number)).toEqual([1, 2]);
  expect(jobs.every((job) => job.run_id === run.id)).toBe(true);
});

test("story plan and anchor preparation metadata are write-once", async () => {
  const song = await seedSong();
  const run = await createSongGenerationRun({
    songId: song.id,
    method: "story_anchored",
  });

  const planned = await updateSongGenerationRunPlan({
    runId: run.id,
    plan: JSON.stringify({ version: 1, premise: "Moon journey" }),
    styleVersion: "storybook-v2",
  });
  const unchangedPlan = await updateSongGenerationRunPlan({
    runId: run.id,
    plan: JSON.stringify({ version: 1, premise: "Replacement" }),
    styleVersion: "replacement",
  });
  const anchored = await updateSongGenerationRunAnchor({
    runId: run.id,
    anchorImageUrl: "https://example.com/anchor.webp",
    anchorImagePath: "anchor.webp",
    anchorThumbnailPath: "anchor-thumb.webp",
  });

  expect(planned.plan).toContain("Moon journey");
  expect(unchangedPlan.plan).toContain("Moon journey");
  expect(unchangedPlan.styleVersion).toBe("storybook-v2");
  expect(anchored.anchorImagePath).toBe("anchor.webp");
});

test("run jobs are claimed one verse at a time", async () => {
  const song = await seedSong();
  const run = await createSongGenerationRun({
    songId: song.id,
    method: "legacy",
  });

  const first = await claimNextSongGenerationJob();
  expect(first?.job.runId).toBe(run.id);
  expect(first?.verse.sequenceNumber).toBe(1);

  const blocked = await claimNextSongGenerationJob();
  expect(blocked).toBeNull();

  if (!first) {
    throw new Error("Expected first generation claim.");
  }
  await recordClaimArtifact(first);
  await markSongGenerationJobCompleted(first.job.id);

  const second = await claimNextSongGenerationJob();
  expect(second?.job.runId).toBe(run.id);
  expect(second?.verse.sequenceNumber).toBe(2);
});

test("failed runs block later verses until the failed job is reset", async () => {
  const song = await seedSong();
  const run = await createSongGenerationRun({
    songId: song.id,
    method: "story_anchored",
  });

  const first = await claimNextSongGenerationJob();
  if (!first) {
    throw new Error("Expected the first run job.");
  }
  expect(first.verse.sequenceNumber).toBe(1);

  await markSongGenerationJobFailed(first.job.id, "Planning failed");
  expect((await fetchSongGenerationRunById(run.id))?.status).toBe("failed");
  expect(await claimNextSongGenerationJob()).toBeNull();

  const reset = await resetSongGenerationJob(first.job.id);
  expect(reset?.runId).toBe(run.id);
  expect((await fetchSongGenerationRunById(run.id))?.status).toBe("pending");

  const retriedFirst = await claimNextSongGenerationJob();
  expect(retriedFirst?.job.id).toBe(first.job.id);
  expect(retriedFirst?.verse.sequenceNumber).toBe(1);
  if (!retriedFirst) {
    throw new Error("Expected the reset first job.");
  }
  await markSongGenerationJobCompleted(retriedFirst.job.id);

  const second = await claimNextSongGenerationJob();
  expect(second?.verse.sequenceNumber).toBe(2);
});

test("run-scoped uniqueness permits different runs and rejects duplicate verse records", async () => {
  const song = await seedSong();
  const firstRun = await createSongGenerationRun({
    songId: song.id,
    method: "legacy",
  });
  const secondRun = await createSongGenerationRun({
    songId: song.id,
    method: "legacy",
  });
  const verseId = song.verses[0]?.id;
  if (!verseId) {
    throw new Error("Expected a verse for uniqueness coverage.");
  }

  const runIds = await withTestPool(async (pool) => {
    const result = await pool.query<{ run_id: string }>(
      `
        SELECT run_id
        FROM song_generation_jobs
        WHERE verse_id = $1 AND run_id IS NOT NULL
        ORDER BY run_id
      `,
      [verseId],
    );
    return result.rows.map((row) => row.run_id);
  });
  expect(new Set(runIds)).toEqual(new Set([firstRun.id, secondRun.id]));

  await expect(
    withTestPool(async (pool) =>
      pool.query(
        `
          INSERT INTO song_generation_jobs (
            song_id,
            verse_id,
            run_id,
            status,
            attempts
          )
          VALUES ($1, $2, $3, 'pending', 0)
        `,
        [song.id, verseId, firstRun.id],
      ),
    ),
  ).rejects.toMatchObject({ code: "23505" });

  const extraJobId = await withTestPool(async (pool) => {
    const jobsResult = await pool.query<{ id: string; run_id: string }>(
      `
        SELECT id, run_id
        FROM song_generation_jobs
        WHERE verse_id = $1 AND run_id IN ($2, $3)
        ORDER BY run_id
      `,
      [verseId, firstRun.id, secondRun.id],
    );

    for (const job of jobsResult.rows) {
      await pool.query(
        `
          INSERT INTO song_generation_verse_artifacts (
            job_id,
            verse_id,
            run_id,
            prompt,
            provider,
            model,
            image_url
          )
          VALUES ($1, $2, $3, 'prompt', 'openai_images', 'image-model', $4)
        `,
        [job.id, verseId, job.run_id, `https://example.com/${job.run_id}.webp`],
      );
    }

    const artifactCountResult = await pool.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM song_generation_verse_artifacts
        WHERE verse_id = $1 AND run_id IN ($2, $3)
      `,
      [verseId, firstRun.id, secondRun.id],
    );
    expect(artifactCountResult.rows[0]?.count).toBe("2");

    const extraJobResult = await pool.query<{ id: string }>(
      `
        INSERT INTO song_generation_jobs (
          song_id,
          verse_id,
          status,
          attempts
        )
        VALUES ($1, $2, 'pending', 0)
        RETURNING id
      `,
      [song.id, verseId],
    );
    const extraJob = extraJobResult.rows[0];
    if (!extraJob) {
      throw new Error(
        "Expected an extra job for artifact uniqueness coverage.",
      );
    }
    return extraJob.id;
  });

  await expect(
    withTestPool(async (pool) =>
      pool.query(
        `
          INSERT INTO song_generation_verse_artifacts (
            job_id,
            verse_id,
            run_id,
            prompt,
            provider,
            model,
            image_url
          )
          VALUES ($1, $2, $3, 'duplicate', 'openai_images', 'image-model', $4)
        `,
        [
          extraJobId,
          verseId,
          firstRun.id,
          "https://example.com/duplicate.webp",
        ],
      ),
    ),
  ).rejects.toMatchObject({
    code: "23505",
    constraint: "song_generation_verse_artifacts_run_verse_unique_idx",
  });
});

test("incomplete ready runs cannot replace active illustrations", async () => {
  const song = await seedSong();
  const run = await createSongGenerationRun({
    songId: song.id,
    method: "legacy",
  });

  await withTestPool(async (pool) => {
    await pool.query(
      `UPDATE song_generation_runs SET status = 'ready' WHERE id = $1`,
      [run.id],
    );
  });

  await expect(activateSongGenerationRun(run.id)).rejects.toThrow(
    `Song generation run ${run.id} is incomplete.`,
  );

  const state = await withTestPool(async (pool) => {
    const result = await pool.query<{
      active_generation_run_id: string | null;
      illustration_urls: string[];
    }>(
      `
        SELECT
          song.active_generation_run_id,
          ARRAY_AGG(verse.illustration_url ORDER BY verse.sequence_number)
            AS illustration_urls
        FROM songs song
        JOIN song_verses verse ON verse.song_id = song.id
        WHERE song.id = $1
        GROUP BY song.id
      `,
      [song.id],
    );
    return result.rows[0];
  });

  expect(state?.active_generation_run_id).toBeNull();
  expect(state?.illustration_urls).toEqual([
    "https://example.com/current-1.webp",
    "https://example.com/current-2.webp",
  ]);
});

test("activation keeps current illustrations until the complete run is ready", async () => {
  const song = await seedSong();
  const run = await createSongGenerationRun({
    songId: song.id,
    method: "story_anchored",
  });
  await updateSongGenerationRunPlan({
    runId: run.id,
    plan: JSON.stringify({ version: 1, premise: "A staged story" }),
    styleVersion: "storybook-v2",
  });
  await updateSongGenerationRunAnchor({
    runId: run.id,
    anchorImageUrl: "https://example.com/anchor.webp",
    anchorImagePath: "anchor.webp",
    anchorThumbnailPath: "anchor-thumb.webp",
  });

  for (const sequenceNumber of [1, 2]) {
    const claim = await claimNextSongGenerationJob();
    expect(claim?.verse.sequenceNumber).toBe(sequenceNumber);
    if (!claim) {
      throw new Error(`Expected generation claim ${sequenceNumber}.`);
    }
    await recordClaimArtifact(claim);
    await markSongGenerationJobCompleted(claim.job.id);
  }

  const ready = await fetchSongGenerationRunById(run.id);
  expect(ready?.status).toBe("ready");

  const firstJobId = await withTestPool(async (pool) => {
    const result = await pool.query<{ id: string }>(
      `
        SELECT job.id
        FROM song_generation_jobs job
        JOIN song_verses verse ON verse.id = job.verse_id
        WHERE job.run_id = $1
        ORDER BY verse.sequence_number
        LIMIT 1
      `,
      [run.id],
    );
    return result.rows[0]?.id ?? "";
  });
  await expect(resetSongGenerationJob(firstJobId)).resolves.toBeNull();

  const beforeActivation = await findSongGenerationRunPreview(run.id);
  expect(beforeActivation?.verses[0]?.currentIllustrationUrl).toBe(
    "https://example.com/current-1.webp",
  );
  expect(beforeActivation?.verses[0]?.artifact?.imageUrl).toBe(
    "https://example.com/generated-1.webp",
  );

  const activated = await activateSongGenerationRun(run.id);
  expect(activated.activatedAt).not.toBeNull();

  const activeSong = await withTestPool(async (pool) => {
    const result = await pool.query<{
      active_generation_run_id: string | null;
      illustration_urls: string[];
    }>(
      `
        SELECT
          song.active_generation_run_id,
          ARRAY_AGG(verse.illustration_url ORDER BY verse.sequence_number)
            AS illustration_urls
        FROM songs song
        JOIN song_verses verse ON verse.song_id = song.id
        WHERE song.id = $1
        GROUP BY song.id
      `,
      [song.id],
    );
    return result.rows[0];
  });

  expect(activeSong?.active_generation_run_id).toBe(run.id);
  expect(activeSong?.illustration_urls).toEqual([
    "https://example.com/generated-1.webp",
    "https://example.com/generated-2.webp",
  ]);

  const activeJobId = await withTestPool(async (pool) => {
    const result = await pool.query<{ id: string }>(
      `
        SELECT id
        FROM song_generation_jobs
        WHERE run_id = $1
        ORDER BY created_at
        LIMIT 1
      `,
      [run.id],
    );
    return result.rows[0]?.id ?? "";
  });
  await expect(resetSongGenerationJob(activeJobId)).resolves.toBeNull();
});
