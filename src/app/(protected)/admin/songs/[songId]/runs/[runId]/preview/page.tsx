import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { Button } from "@/components/button";
import { requireAdminUser } from "@/features/auth/require-admin-user";
import { SongVerseCarousel } from "@/features/songs/components/song-verse-carousel";
import {
  activateSongGenerationRun,
  findSongGenerationRunPreview,
} from "@/features/songs/song-generation-runs";
import type { SongVerseDto } from "@/features/songs/song-types";
import { isValidUuid } from "@/utils";

const SONGS_ADMIN_PATH = "/admin/songs";
const HOME_PATH = "/";

type SongGenerationRunPreviewPageParams = {
  songId: string;
  runId: string;
};

type SongGenerationRunPreviewPageProps = {
  params:
    | SongGenerationRunPreviewPageParams
    | Promise<SongGenerationRunPreviewPageParams>;
};

const SongGenerationRunPreviewPage = async ({
  params,
}: SongGenerationRunPreviewPageProps): Promise<JSX.Element> => {
  const resolvedParams = await Promise.resolve(params);
  const songId = resolvedParams.songId.trim().toLowerCase();
  const runId = resolvedParams.runId.trim().toLowerCase();

  if (!isValidUuid(songId) || !isValidUuid(runId)) {
    notFound();
  }

  const preview = await findSongGenerationRunPreview(runId);
  if (!preview || preview.song.id !== songId) {
    notFound();
  }

  const verses: SongVerseDto[] = preview.verses.map((verse) => ({
    id: verse.id,
    sequenceNumber: verse.sequenceNumber,
    lyricText: verse.lyricText,
    illustrationUrl: verse.artifact?.imageUrl ?? null,
    createdAt: verse.artifact?.createdAt ?? preview.run.createdAt,
    updatedAt: verse.artifact?.updatedAt ?? preview.run.updatedAt,
  }));
  const methodLabel =
    preview.run.method === "story_anchored" ? "Story anchored" : "Legacy";
  const isActive = preview.song.activeGenerationRunId === preview.run.id;
  const canActivate = preview.run.status === "ready" && !isActive;

  const activateRunAction = async (): Promise<void> => {
    "use server";

    await requireAdminUser();

    await activateSongGenerationRun(preview.run.id);
    revalidatePath(SONGS_ADMIN_PATH);
    revalidatePath(`/admin/songs/${preview.song.id}/preview`);
    revalidatePath(`/songs/${preview.song.slug}`);
    revalidatePath(HOME_PATH);
    redirect(SONGS_ADMIN_PATH);
  };

  return (
    <main className="relative min-h-screen bg-black text-white">
      <div className="pointer-events-none absolute left-0 right-0 top-0 z-50 flex justify-center px-4">
        <div className="pointer-events-auto mt-6 flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-400/70 bg-stone-950/85 px-4 py-2 text-xs font-semibold text-amber-100 shadow-lg backdrop-blur">
          <span className="uppercase tracking-[0.2em]">Staged redo</span>
          <span aria-hidden className="text-amber-400">
            ·
          </span>
          <span>{methodLabel}</span>
          <span aria-hidden className="text-amber-400">
            ·
          </span>
          <span className="capitalize">
            {isActive ? "Active" : preview.run.status.replaceAll("_", " ")}
          </span>
          {canActivate ? (
            <form action={activateRunAction}>
              <Button type="submit" size="xs">
                Activate this redo
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      <SongVerseCarousel songTitle={preview.song.title} verses={verses} />
    </main>
  );
};

export default SongGenerationRunPreviewPage;
