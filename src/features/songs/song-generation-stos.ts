export type SongGenerationJobStatus =
  | "pending"
  | "in_progress"
  | "failed"
  | "completed";

export type SongGenerationJobSto = {
  id: string;
  song_id: string;
  verse_id: string;
  run_id: string | null;
  additional_prompt_direction: string | null;
  status: SongGenerationJobStatus;
  attempts: number;
  started_at: Date | null;
  completed_at: Date | null;
  last_error: string | null;
  created_at: Date;
  updated_at: Date;
};

export type SongGenerationVerseArtifactSto = {
  id: string;
  job_id: string;
  verse_id: string;
  run_id: string | null;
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

export type SongGenerationMethod = "legacy" | "story_anchored";

export type SongGenerationRunStatus =
  | "pending"
  | "in_progress"
  | "failed"
  | "ready";

export type SongGenerationRunSto = {
  id: string;
  song_id: string;
  method: SongGenerationMethod;
  status: SongGenerationRunStatus;
  story_seed: string | null;
  plan: string | null;
  style_version: string | null;
  anchor_image_url: string | null;
  anchor_image_path: string | null;
  anchor_thumbnail_path: string | null;
  last_error: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  activated_at: Date | null;
  created_at: Date;
  updated_at: Date;
};
