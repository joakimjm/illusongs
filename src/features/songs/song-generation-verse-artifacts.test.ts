import { expect, test } from "vitest";
import { getPostgresConnection } from "@/features/postgres/postgres-connection-pool";
import { createSong } from "@/features/songs/song-commands";
import { enqueueSongGenerationJobs } from "@/features/songs/song-generation-queue";
import {
  createSongGenerationRun,
  fetchSongGenerationArtifactsByRunId,
} from "@/features/songs/song-generation-runs";
import { fetchSongGenerationVerseArtifactsBySong } from "@/features/songs/song-generation-verse-artifacts";
import { registerDatabaseTestSuite } from "@/features/testing/database-test-harness";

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

test("legacy and staged artifact queries remain isolated", async () => {
  const song = await createSong({
    slug: "artifact-isolation",
    title: "Artifact Isolation",
    languageCode: "da",
    isPublished: true,
    tags: [],
    verses: [
      {
        sequenceNumber: 1,
        lyricText: "Et vers",
        illustrationUrl: "https://example.com/current.webp",
      },
    ],
  });
  const verse = song.verses[0];
  if (!verse) {
    throw new Error("Expected a verse for artifact isolation.");
  }

  const connection = getPostgresConnection();
  await connection.clientUsing(async (client) => {
    await enqueueSongGenerationJobs(client, song.id, [
      { id: verse.id, sequenceNumber: verse.sequenceNumber },
    ]);
  });
  const firstRun = await createSongGenerationRun({
    songId: song.id,
    method: "legacy",
  });
  const secondRun = await createSongGenerationRun({
    songId: song.id,
    method: "story_anchored",
  });

  await connection.clientUsing(async (client) => {
    const jobsResult = await client.query<{
      id: string;
      run_id: string | null;
    }>(
      `
        SELECT id, run_id
        FROM song_generation_jobs
        WHERE verse_id = $1
      `,
      [verse.id],
    );

    for (const job of jobsResult.rows) {
      const scope = job.run_id ?? "legacy";
      await client.query(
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
          VALUES ($1, $2, $3, $4, $5, 'image-model', $6)
        `,
        [
          job.id,
          verse.id,
          job.run_id,
          `prompt-${scope}`,
          `provider-${scope}`,
          `https://example.com/${scope}.webp`,
        ],
      );
    }
  });

  const legacyArtifacts = await fetchSongGenerationVerseArtifactsBySong(
    song.id,
  );
  const firstRunArtifacts = await fetchSongGenerationArtifactsByRunId(
    firstRun.id,
  );
  const secondRunArtifacts = await fetchSongGenerationArtifactsByRunId(
    secondRun.id,
  );

  expect(legacyArtifacts).toHaveLength(1);
  expect(legacyArtifacts[0]?.provider).toBe("provider-legacy");
  expect(firstRunArtifacts).toHaveLength(1);
  expect(firstRunArtifacts[0]?.provider).toBe(`provider-${firstRun.id}`);
  expect(secondRunArtifacts).toHaveLength(1);
  expect(secondRunArtifacts[0]?.provider).toBe(`provider-${secondRun.id}`);
});
