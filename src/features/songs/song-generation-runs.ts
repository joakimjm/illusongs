import type { PoolClient } from "pg";
import { getPostgresConnection } from "@/features/postgres/postgres-connection-pool";
import type {
  SongGenerationJobStatus,
  SongGenerationMethod,
  SongGenerationRunStatus,
  SongGenerationRunSto,
} from "@/features/songs/song-generation-stos";

export type { SongGenerationMethod, SongGenerationRunStatus };

export type SongGenerationRunDto = {
  id: string;
  songId: string;
  method: SongGenerationMethod;
  status: SongGenerationRunStatus;
  storySeed: string | null;
  plan: string | null;
  styleVersion: string | null;
  anchorImageUrl: string | null;
  anchorImagePath: string | null;
  anchorThumbnailPath: string | null;
  lastError: string | null;
  startedAt: string | null;
  completedAt: string | null;
  activatedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type CreateSongGenerationRunInput = {
  songId: string;
  method: SongGenerationMethod;
  storySeed?: string | null;
};

type SongGenerationRunArtifactDto = {
  id: string;
  jobId: string;
  runId: string;
  verseId: string;
  verseSequence: number;
  prompt: string;
  provider: string;
  model: string;
  imageUrl: string | null;
  imagePath: string | null;
  thumbnailPath: string | null;
  imageSummary: string | null;
  createdAt: string;
  updatedAt: string;
};

type SongGenerationRunPreviewVerse = {
  id: string;
  sequenceNumber: number;
  lyricText: string;
  currentIllustrationUrl: string | null;
  jobId: string | null;
  jobStatus: SongGenerationJobStatus | null;
  jobLastError: string | null;
  artifact: SongGenerationRunArtifactDto | null;
};

type SongGenerationRunPreview = {
  run: SongGenerationRunDto;
  song: {
    id: string;
    title: string;
    slug: string;
    isPublished: boolean;
    activeGenerationRunId: string | null;
  };
  verses: SongGenerationRunPreviewVerse[];
};

const RUN_COLUMNS = `
  id,
  song_id,
  method,
  status,
  story_seed,
  plan::text AS plan,
  style_version,
  anchor_image_url,
  anchor_image_path,
  anchor_thumbnail_path,
  last_error,
  started_at,
  completed_at,
  activated_at,
  created_at,
  updated_at
`;

const normalizeOptionalText = (
  value: string | null | undefined,
): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

const mapRunStoToDto = (run: SongGenerationRunSto): SongGenerationRunDto => ({
  id: run.id,
  songId: run.song_id,
  method: run.method,
  status: run.status,
  storySeed: run.story_seed,
  plan: run.plan,
  styleVersion: run.style_version,
  anchorImageUrl: run.anchor_image_url,
  anchorImagePath: run.anchor_image_path,
  anchorThumbnailPath: run.anchor_thumbnail_path,
  lastError: run.last_error,
  startedAt: run.started_at ? run.started_at.toISOString() : null,
  completedAt: run.completed_at ? run.completed_at.toISOString() : null,
  activatedAt: run.activated_at ? run.activated_at.toISOString() : null,
  createdAt: run.created_at.toISOString(),
  updatedAt: run.updated_at.toISOString(),
});

const fetchSongGenerationRunByIdWithClient = async (
  client: PoolClient,
  runId: string,
): Promise<SongGenerationRunDto | null> => {
  const result = await client.query<SongGenerationRunSto>(
    `
      SELECT ${RUN_COLUMNS}
      FROM song_generation_runs
      WHERE id = $1
      LIMIT 1
    `,
    [runId],
  );

  const run = result.rows[0];
  return run ? mapRunStoToDto(run) : null;
};

const requireSongGenerationRunWithClient = async (
  client: PoolClient,
  runId: string,
): Promise<SongGenerationRunDto> => {
  const run = await fetchSongGenerationRunByIdWithClient(client, runId);
  if (!run) {
    throw new Error(`Song generation run ${runId} not found.`);
  }
  return run;
};

export const createSongGenerationRunWithClient = async (
  client: PoolClient,
  input: CreateSongGenerationRunInput,
): Promise<SongGenerationRunDto> => {
  const verseCountResult = await client.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM song_verses WHERE song_id = $1`,
    [input.songId],
  );
  const verseCount = Number.parseInt(
    verseCountResult.rows[0]?.count ?? "0",
    10,
  );
  if (verseCount === 0) {
    throw new Error(
      `Song ${input.songId} must have at least one verse before generation.`,
    );
  }

  const runResult = await client.query<SongGenerationRunSto>(
    `
      INSERT INTO song_generation_runs (
        song_id,
        method,
        status,
        story_seed
      )
      VALUES ($1, $2, 'pending', $3)
      RETURNING ${RUN_COLUMNS}
    `,
    [input.songId, input.method, normalizeOptionalText(input.storySeed)],
  );
  const run = runResult.rows[0];
  if (!run) {
    throw new Error("Failed to create song generation run.");
  }

  const jobsResult = await client.query(
    `
      INSERT INTO song_generation_jobs (
        song_id,
        verse_id,
        run_id,
        status,
        attempts
      )
      SELECT
        verse.song_id,
        verse.id,
        $2,
        'pending',
        0
      FROM song_verses verse
      WHERE verse.song_id = $1
      ORDER BY verse.sequence_number
    `,
    [input.songId, run.id],
  );
  if (jobsResult.rowCount !== verseCount) {
    throw new Error("Failed to create every song generation job.");
  }

  return mapRunStoToDto(run);
};

export const createSongGenerationRun = async (
  input: CreateSongGenerationRunInput,
): Promise<SongGenerationRunDto> => {
  const connection = getPostgresConnection();
  return await connection.clientUsing((client) =>
    createSongGenerationRunWithClient(client, input),
  );
};

export const fetchSongGenerationRunById = async (
  runId: string,
): Promise<SongGenerationRunDto | null> => {
  const connection = getPostgresConnection();
  return await connection.clientUsing(async (client) =>
    fetchSongGenerationRunByIdWithClient(client, runId),
  );
};

export const updateSongGenerationRunPlan = async (input: {
  runId: string;
  plan: string;
  styleVersion: string;
}): Promise<SongGenerationRunDto> => {
  const connection = getPostgresConnection();
  return await connection.clientUsing(async (client) => {
    const result = await client.query<SongGenerationRunSto>(
      `
        UPDATE song_generation_runs
        SET
          plan = $2::jsonb,
          style_version = $3,
          updated_at = NOW()
        WHERE id = $1 AND plan IS NULL
        RETURNING ${RUN_COLUMNS}
      `,
      [input.runId, input.plan, input.styleVersion],
    );
    const updated = result.rows[0];
    return updated
      ? mapRunStoToDto(updated)
      : requireSongGenerationRunWithClient(client, input.runId);
  });
};

export const updateSongGenerationRunAnchor = async (input: {
  runId: string;
  anchorImageUrl: string | null;
  anchorImagePath: string | null;
  anchorThumbnailPath: string | null;
}): Promise<SongGenerationRunDto> => {
  const connection = getPostgresConnection();
  return await connection.clientUsing(async (client) => {
    const result = await client.query<SongGenerationRunSto>(
      `
        UPDATE song_generation_runs
        SET
          anchor_image_url = $2,
          anchor_image_path = $3,
          anchor_thumbnail_path = $4,
          updated_at = NOW()
        WHERE id = $1
          AND anchor_image_url IS NULL
          AND anchor_image_path IS NULL
          AND anchor_thumbnail_path IS NULL
        RETURNING ${RUN_COLUMNS}
      `,
      [
        input.runId,
        input.anchorImageUrl,
        input.anchorImagePath,
        input.anchorThumbnailPath,
      ],
    );
    const updated = result.rows[0];
    return updated
      ? mapRunStoToDto(updated)
      : requireSongGenerationRunWithClient(client, input.runId);
  });
};

export const markSongGenerationRunReadyIfCompleteWithClient = async (
  client: PoolClient,
  runId: string,
): Promise<boolean> => {
  const result = await client.query<{ id: string }>(
    `
      UPDATE song_generation_runs run
      SET
        status = 'ready',
        completed_at = NOW(),
        last_error = NULL,
        updated_at = NOW()
      WHERE run.id = $1
        AND run.status = 'in_progress'
        AND (
          run.method = 'legacy'
          OR (
            run.plan IS NOT NULL
            AND run.style_version IS NOT NULL
            AND run.anchor_image_url IS NOT NULL
          )
        )
        AND EXISTS (
          SELECT 1
          FROM song_generation_jobs job
          WHERE job.run_id = run.id
        )
        AND NOT EXISTS (
          SELECT 1
          FROM song_generation_jobs job
          WHERE job.run_id = run.id AND job.status <> 'completed'
        )
        AND NOT EXISTS (
          SELECT 1
          FROM song_generation_jobs job
          LEFT JOIN song_generation_verse_artifacts artifact
            ON artifact.job_id = job.id
          WHERE job.run_id = run.id
            AND (artifact.id IS NULL OR artifact.image_url IS NULL)
        )
      RETURNING run.id
    `,
    [runId],
  );
  return result.rowCount === 1;
};

type ArtifactRow = {
  id: string;
  job_id: string;
  run_id: string;
  verse_id: string;
  sequence_number: number;
  prompt: string;
  provider: string;
  model: string;
  image_url: string | null;
  image_path: string | null;
  thumbnail_path: string | null;
  image_summary: string | null;
  created_at: Date;
  updated_at: Date;
};

const mapArtifactRow = (row: ArtifactRow): SongGenerationRunArtifactDto => ({
  id: row.id,
  jobId: row.job_id,
  runId: row.run_id,
  verseId: row.verse_id,
  verseSequence: row.sequence_number,
  prompt: row.prompt,
  provider: row.provider,
  model: row.model,
  imageUrl: row.image_url,
  imagePath: row.image_path,
  thumbnailPath: row.thumbnail_path,
  imageSummary: row.image_summary,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString(),
});

const ARTIFACT_COLUMNS = `
  artifact.id,
  artifact.job_id,
  artifact.run_id,
  artifact.verse_id,
  verse.sequence_number,
  artifact.prompt,
  artifact.provider,
  artifact.model,
  artifact.image_url,
  artifact.image_path,
  artifact.thumbnail_path,
  artifact.image_summary,
  artifact.created_at,
  artifact.updated_at
`;

export const fetchSongGenerationArtifactsByRunId = async (
  runId: string,
): Promise<SongGenerationRunArtifactDto[]> => {
  const connection = getPostgresConnection();
  return await connection.clientUsing(async (client) => {
    const result = await client.query<ArtifactRow>(
      `
        SELECT ${ARTIFACT_COLUMNS}
        FROM song_generation_verse_artifacts artifact
        JOIN song_verses verse ON verse.id = artifact.verse_id
        WHERE artifact.run_id = $1
        ORDER BY verse.sequence_number
      `,
      [runId],
    );
    return result.rows.map(mapArtifactRow);
  });
};

type PreviewSongRow = {
  id: string;
  title: string;
  slug: string;
  is_published: boolean;
  active_generation_run_id: string | null;
};

type PreviewVerseRow = {
  id: string;
  sequence_number: number;
  lyric_text: string;
  illustration_url: string | null;
  job_id: string | null;
  job_status: SongGenerationJobStatus | null;
  job_last_error: string | null;
  artifact_id: string | null;
  artifact_run_id: string | null;
  prompt: string | null;
  provider: string | null;
  model: string | null;
  image_url: string | null;
  image_path: string | null;
  thumbnail_path: string | null;
  image_summary: string | null;
  artifact_created_at: Date | null;
  artifact_updated_at: Date | null;
};

const mapPreviewArtifact = (
  row: PreviewVerseRow,
  runId: string,
): SongGenerationRunArtifactDto | null => {
  if (
    !row.artifact_id ||
    !row.job_id ||
    !row.artifact_run_id ||
    !row.prompt ||
    !row.provider ||
    !row.model ||
    !row.artifact_created_at ||
    !row.artifact_updated_at
  ) {
    return null;
  }

  return {
    id: row.artifact_id,
    jobId: row.job_id,
    runId,
    verseId: row.id,
    verseSequence: row.sequence_number,
    prompt: row.prompt,
    provider: row.provider,
    model: row.model,
    imageUrl: row.image_url,
    imagePath: row.image_path,
    thumbnailPath: row.thumbnail_path,
    imageSummary: row.image_summary,
    createdAt: row.artifact_created_at.toISOString(),
    updatedAt: row.artifact_updated_at.toISOString(),
  };
};

export const findSongGenerationRunPreview = async (
  runId: string,
): Promise<SongGenerationRunPreview | null> => {
  const connection = getPostgresConnection();
  return await connection.clientUsing(async (client) => {
    const run = await fetchSongGenerationRunByIdWithClient(client, runId);
    if (!run) {
      return null;
    }

    const songResult = await client.query<PreviewSongRow>(
      `
        SELECT id, title, slug, is_published, active_generation_run_id
        FROM songs
        WHERE id = $1
        LIMIT 1
      `,
      [run.songId],
    );
    const song = songResult.rows[0];
    if (!song) {
      throw new Error(`Song ${run.songId} not found for generation run.`);
    }

    const verseResult = await client.query<PreviewVerseRow>(
      `
        SELECT
          verse.id,
          verse.sequence_number,
          verse.lyric_text,
          verse.illustration_url,
          job.id AS job_id,
          job.status AS job_status,
          job.last_error AS job_last_error,
          artifact.id AS artifact_id,
          artifact.run_id AS artifact_run_id,
          artifact.prompt,
          artifact.provider,
          artifact.model,
          artifact.image_url,
          artifact.image_path,
          artifact.thumbnail_path,
          artifact.image_summary,
          artifact.created_at AS artifact_created_at,
          artifact.updated_at AS artifact_updated_at
        FROM song_verses verse
        LEFT JOIN song_generation_jobs job
          ON job.verse_id = verse.id AND job.run_id = $2
        LEFT JOIN song_generation_verse_artifacts artifact
          ON artifact.job_id = job.id
        WHERE verse.song_id = $1
        ORDER BY verse.sequence_number
      `,
      [run.songId, run.id],
    );

    return {
      run,
      song: {
        id: song.id,
        title: song.title,
        slug: song.slug,
        isPublished: song.is_published,
        activeGenerationRunId: song.active_generation_run_id,
      },
      verses: verseResult.rows.map((row) => ({
        id: row.id,
        sequenceNumber: row.sequence_number,
        lyricText: row.lyric_text,
        currentIllustrationUrl: row.illustration_url,
        jobId: row.job_id,
        jobStatus: row.job_status,
        jobLastError: row.job_last_error,
        artifact: mapPreviewArtifact(row, run.id),
      })),
    };
  });
};

export const activateSongGenerationRun = async (
  runId: string,
): Promise<SongGenerationRunDto> => {
  const connection = getPostgresConnection();
  return await connection.clientUsing(async (client) => {
    const runResult = await client.query<SongGenerationRunSto>(
      `
          SELECT ${RUN_COLUMNS}
          FROM song_generation_runs
          WHERE id = $1
          FOR UPDATE
        `,
      [runId],
    );
    const run = runResult.rows[0];
    if (!run) {
      throw new Error(`Song generation run ${runId} not found.`);
    }
    if (run.status !== "ready") {
      throw new Error(`Song generation run ${runId} is not ready.`);
    }

    const completenessResult = await client.query<{
      verse_count: string;
      completed_count: string;
    }>(
      `
          SELECT
            COUNT(verse.id)::text AS verse_count,
            COUNT(artifact.id) FILTER (
              WHERE job.status = 'completed' AND artifact.image_url IS NOT NULL
            )::text AS completed_count
          FROM song_verses verse
          LEFT JOIN song_generation_jobs job
            ON job.verse_id = verse.id AND job.run_id = $2
          LEFT JOIN song_generation_verse_artifacts artifact
            ON artifact.job_id = job.id
          WHERE verse.song_id = $1
        `,
      [run.song_id, run.id],
    );
    const counts = completenessResult.rows[0];
    const verseCount = Number.parseInt(counts?.verse_count ?? "0", 10);
    const completedCount = Number.parseInt(counts?.completed_count ?? "0", 10);
    if (verseCount === 0 || completedCount !== verseCount) {
      throw new Error(`Song generation run ${runId} is incomplete.`);
    }

    const verseUpdateResult = await client.query(
      `
          UPDATE song_verses verse
          SET
            illustration_url = artifact.image_url,
            updated_at = NOW()
          FROM song_generation_jobs job
          JOIN song_generation_verse_artifacts artifact
            ON artifact.job_id = job.id
          WHERE verse.id = job.verse_id
            AND verse.song_id = $1
            AND job.run_id = $2
            AND artifact.image_url IS NOT NULL
        `,
      [run.song_id, run.id],
    );
    if (verseUpdateResult.rowCount !== verseCount) {
      throw new Error(`Failed to activate every verse for run ${runId}.`);
    }

    const songUpdateResult = await client.query(
      `
          UPDATE songs
          SET active_generation_run_id = $2, updated_at = NOW()
          WHERE id = $1
        `,
      [run.song_id, run.id],
    );
    if (songUpdateResult.rowCount !== 1) {
      throw new Error(`Song ${run.song_id} not found during activation.`);
    }

    await client.query(
      `
          UPDATE song_generation_runs
          SET activated_at = NOW(), updated_at = NOW()
          WHERE id = $1
        `,
      [run.id],
    );

    return await requireSongGenerationRunWithClient(client, run.id);
  });
};
