import { getPostgresConnection } from "@/features/postgres/postgres-connection-pool";
import type {
  SongGenerationMethod,
  SongGenerationRunStatus,
} from "@/features/songs/song-generation-runs";

export type AdminActiveGenerationMethod =
  | SongGenerationMethod
  | "mixed"
  | "manual";

export type AdminSongGenerationRunSummary = {
  id: string;
  method: SongGenerationMethod;
  status: SongGenerationRunStatus;
  createdAt: string;
};

export type AdminSongSummary = {
  id: string;
  title: string;
  slug: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  verseCount: number;
  pendingJobs: number;
  activeGenerationMethod: AdminActiveGenerationMethod;
  latestStagedRun: AdminSongGenerationRunSummary | null;
};

type AdminSongVerseDetail = {
  id: string;
  sequenceNumber: number;
  lyricText: string;
  updatedAt: string;
};

type AdminSongDetail = {
  id: string;
  title: string;
  slug: string;
  isPublished: boolean;
  updatedAt: string;
  verses: AdminSongVerseDetail[];
};

type AdminSongSummaryRow = {
  id: string;
  title: string;
  slug: string;
  is_published: boolean;
  created_at: Date;
  updated_at: Date;
  verse_count: string;
  pending_jobs: string;
  active_generation_method: AdminActiveGenerationMethod;
  latest_run_id: string | null;
  latest_run_method: SongGenerationMethod | null;
  latest_run_status: SongGenerationRunStatus | null;
  latest_run_created_at: Date | null;
};

type AdminSongRow = {
  id: string;
  title: string;
  slug: string;
  is_published: boolean;
  updated_at: Date;
};

type AdminSongVerseRow = {
  id: string;
  sequence_number: number;
  lyric_text: string;
  updated_at: Date;
};

const mapAdminSongSummaryRow = (
  row: AdminSongSummaryRow,
): AdminSongSummary => ({
  id: row.id,
  title: row.title,
  slug: row.slug,
  isPublished: row.is_published,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString(),
  verseCount: Number.parseInt(row.verse_count, 10),
  pendingJobs: Number.parseInt(row.pending_jobs, 10),
  activeGenerationMethod: row.active_generation_method,
  latestStagedRun:
    row.latest_run_id &&
    row.latest_run_method &&
    row.latest_run_status &&
    row.latest_run_created_at
      ? {
          id: row.latest_run_id,
          method: row.latest_run_method,
          status: row.latest_run_status,
          createdAt: row.latest_run_created_at.toISOString(),
        }
      : null,
});

const mapAdminSongVerseRow = (
  row: AdminSongVerseRow,
): AdminSongVerseDetail => ({
  id: row.id,
  sequenceNumber: row.sequence_number,
  lyricText: row.lyric_text,
  updatedAt: row.updated_at.toISOString(),
});

export const fetchAdminSongSummaries = async (): Promise<
  AdminSongSummary[]
> => {
  const connection = getPostgresConnection();

  return await connection.clientUsing(async (client) => {
    const result = await client.query<AdminSongSummaryRow>(
      `
        SELECT
          s.id,
          s.title,
          s.slug,
          s.is_published,
          s.created_at,
          s.updated_at,
          (
            SELECT COUNT(*)::text
            FROM song_verses verses
            WHERE verses.song_id = s.id
          ) AS verse_count,
          (
            SELECT COUNT(*)::text
            FROM song_generation_jobs jobs
            WHERE jobs.song_id = s.id
              AND jobs.status = 'pending'
          ) AS pending_jobs,
          CASE
            WHEN active_run.method IS NOT NULL
              AND active_images.generated_count = active_images.illustrated_count
              AND active_images.illustrated_count > 0
              THEN active_run.method
            WHEN active_run.method IS NOT NULL
              AND active_images.generated_count = 0
              THEN 'manual'
            WHEN active_run.method IS NOT NULL THEN 'mixed'
            WHEN historical_images.illustrated_count = 0 THEN 'manual'
            WHEN historical_images.generated_count = 0 THEN 'manual'
            WHEN historical_images.generated_count = historical_images.illustrated_count
              THEN 'legacy'
            ELSE 'mixed'
          END AS active_generation_method,
          latest_run.id AS latest_run_id,
          latest_run.method AS latest_run_method,
          latest_run.status AS latest_run_status,
          latest_run.created_at AS latest_run_created_at
        FROM songs s
        LEFT JOIN song_generation_runs active_run
          ON active_run.id = s.active_generation_run_id
        LEFT JOIN LATERAL (
          SELECT
            COUNT(*) FILTER (
              WHERE verses.illustration_url IS NOT NULL
            )::integer AS illustrated_count,
            COUNT(*) FILTER (
              WHERE verses.illustration_url IS NOT NULL
                AND EXISTS (
                  SELECT 1
                  FROM song_generation_verse_artifacts artifacts
                  WHERE artifacts.verse_id = verses.id
                    AND artifacts.run_id = active_run.id
                    AND artifacts.image_url = verses.illustration_url
                )
            )::integer AS generated_count
          FROM song_verses verses
          WHERE verses.song_id = s.id
        ) active_images ON true
        LEFT JOIN LATERAL (
          SELECT
            COUNT(*) FILTER (
              WHERE verses.illustration_url IS NOT NULL
            )::integer AS illustrated_count,
            COUNT(*) FILTER (
              WHERE verses.illustration_url IS NOT NULL
                AND EXISTS (
                  SELECT 1
                  FROM song_generation_verse_artifacts artifacts
                  WHERE artifacts.verse_id = verses.id
                    AND artifacts.image_url = verses.illustration_url
                )
            )::integer AS generated_count
          FROM song_verses verses
          WHERE verses.song_id = s.id
        ) historical_images ON true
        LEFT JOIN LATERAL (
          SELECT
            runs.id,
            runs.method,
            runs.status,
            runs.created_at
          FROM song_generation_runs runs
          WHERE runs.song_id = s.id
            AND runs.activated_at IS NULL
            AND runs.id IS DISTINCT FROM s.active_generation_run_id
          ORDER BY runs.created_at DESC, runs.id DESC
          LIMIT 1
        ) latest_run ON true
        ORDER BY s.created_at DESC, s.id DESC
      `,
    );

    return result.rows.map(mapAdminSongSummaryRow);
  });
};

export const findAdminSongById = async (
  songId: string,
): Promise<AdminSongDetail | null> => {
  const connection = getPostgresConnection();

  return await connection.clientUsing(async (client) => {
    const songResult = await client.query<AdminSongRow>(
      `
        SELECT
          id,
          title,
          slug,
          is_published,
          updated_at
        FROM songs
        WHERE id = $1
        LIMIT 1
      `,
      [songId],
    );

    const song = songResult.rows[0];
    if (!song) {
      return null;
    }

    const verseResult = await client.query<AdminSongVerseRow>(
      `
        SELECT
          id,
          sequence_number,
          lyric_text,
          updated_at
        FROM song_verses
        WHERE song_id = $1
        ORDER BY sequence_number
      `,
      [song.id],
    );

    return {
      id: song.id,
      title: song.title,
      slug: song.slug,
      isPublished: song.is_published,
      updatedAt: song.updated_at.toISOString(),
      verses: verseResult.rows.map(mapAdminSongVerseRow),
    };
  });
};
