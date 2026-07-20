import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { JSX } from "react";
import { Badge, type BadgeVariant } from "@/components/badge";
import { Button } from "@/components/button";
import { HeroHeader } from "@/components/hero-header";
import { PageShell } from "@/components/page-shell";
import { Panel } from "@/components/panel";
import { Body, Heading } from "@/components/typography";
import { requireAdminUser } from "@/features/auth/require-admin-user";
import { VerseRequeueActions } from "@/features/songs/components/verse-requeue-actions";
import {
  activateSongGenerationRun,
  findSongGenerationRunPreview,
} from "@/features/songs/song-generation-runs";
import { revalidateActivatedSong } from "@/features/songs/song-presentation-cache";
import { isValidUuid } from "@/utils";

const SONGS_ADMIN_PATH = "/admin/songs";

type SongGenerationRunPreviewPageParams = {
  songId: string;
  runId: string;
};

type SongGenerationRunPreviewPageProps = {
  params:
    | SongGenerationRunPreviewPageParams
    | Promise<SongGenerationRunPreviewPageParams>;
};

const getStatusBadgeVariant = (status: string): BadgeVariant => {
  switch (status) {
    case "ready":
    case "completed":
      return "success";
    case "failed":
      return "error";
    case "pending":
    case "in_progress":
      return "warning";
    default:
      return "neutral";
  }
};

const formatStatus = (status: string): string => status.replaceAll("_", " ");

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

  const methodLabel =
    preview.run.method === "story_anchored" ? "Story anchored" : "Legacy";
  const isActive = preview.song.activeGenerationRunId === preview.run.id;
  const canActivate = preview.run.status === "ready" && !isActive;
  const completedCount = preview.verses.filter(
    (verse) => verse.jobStatus === "completed" && verse.artifact?.imageUrl,
  ).length;
  const failedCount = preview.verses.filter(
    (verse) => verse.jobStatus === "failed",
  ).length;

  const activateRunAction = async (): Promise<void> => {
    "use server";

    await requireAdminUser();
    await activateSongGenerationRun(preview.run.id);
    revalidateActivatedSong({
      songId: preview.song.id,
      slug: preview.song.slug,
      runId: preview.run.id,
    });
  };

  return (
    <PageShell variant="embedded">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} href={SONGS_ADMIN_PATH} variant="link" size="sm">
          Back to songs
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{methodLabel}</Badge>
          <Badge variant={getStatusBadgeVariant(preview.run.status)}>
            {isActive ? "Active" : formatStatus(preview.run.status)}
          </Badge>
          {preview.song.isPublished ? (
            <Badge variant="success">Published</Badge>
          ) : (
            <Badge variant="warning">Unpublished</Badge>
          )}
        </div>
      </div>

      <HeroHeader
        title={preview.song.title}
        description="Review this candidate set. Using it replaces the song's illustrations but does not publish or unpublish the song."
      />

      <Panel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <Heading level={2} className="text-lg">
              {isActive ? "Active illustration set" : "Candidate set"}
            </Heading>
            <Body size="sm" className="text-stone-600 dark:text-stone-300">
              {completedCount} of {preview.verses.length} verse illustrations
              complete
              {failedCount > 0
                ? ` · ${failedCount} ${failedCount === 1 ? "failure" : "failures"}`
                : ""}
            </Body>
            <div
              className="h-2 w-full min-w-56 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700"
              role="progressbar"
              aria-label="Illustration progress"
              aria-valuemin={0}
              aria-valuemax={preview.verses.length}
              aria-valuenow={completedCount}
            >
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{
                  width: `${preview.verses.length === 0 ? 0 : (completedCount / preview.verses.length) * 100}%`,
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canActivate ? (
              <form action={activateRunAction}>
                <Button type="submit">Use these illustrations</Button>
              </form>
            ) : null}
            {isActive && preview.song.isPublished ? (
              <Button
                as={Link}
                href={`/songs/${preview.song.slug}`}
                variant="secondary"
                target="_blank"
              >
                Open published song
              </Button>
            ) : null}
          </div>
        </div>

        {preview.run.lastError ? (
          <div className="mt-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
            <span className="font-semibold">Generation stopped: </span>
            {preview.run.lastError}
          </div>
        ) : null}
      </Panel>

      {preview.run.method === "story_anchored" ? (
        <Panel>
          <Heading level={2} className="text-lg">
            Story reference
          </Heading>
          <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(16rem,24rem)_1fr]">
            <div>
              {preview.run.anchorImageUrl ? (
                <a
                  href={preview.run.anchorImageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="group block overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-stone-700 dark:bg-stone-900"
                >
                  <Image
                    src={preview.run.anchorImageUrl}
                    alt={`Reference image for ${preview.song.title}`}
                    width={1024}
                    height={1024}
                    unoptimized
                    className="aspect-2/3 w-full object-contain transition group-hover:scale-[1.01]"
                  />
                </a>
              ) : (
                <div className="flex aspect-2/3 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50 px-6 text-center text-sm text-stone-500 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-400">
                  The reference image will appear here after planning.
                </div>
              )}
              <Body
                size="sm"
                className="mt-2 text-stone-500 dark:text-stone-400"
              >
                Reference image used to keep characters and style consistent.
                Click to inspect it full size.
              </Body>
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Story seed
                </div>
                <Body className="mt-1">
                  {preview.run.storySeed ??
                    "No custom story seed was provided."}
                </Body>
              </div>
              <details className="rounded-xl border border-stone-200 p-4 dark:border-stone-700">
                <summary className="cursor-pointer text-sm font-semibold">
                  View generated song plan
                </summary>
                {preview.run.plan ? (
                  <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap text-xs text-stone-700 dark:text-stone-200">
                    {preview.run.plan}
                  </pre>
                ) : (
                  <Body size="sm" className="mt-3 text-stone-500">
                    Planning has not completed yet.
                  </Body>
                )}
              </details>
              {preview.run.styleVersion ? (
                <Body size="sm" className="text-stone-500 dark:text-stone-400">
                  Style version: {preview.run.styleVersion}
                </Body>
              ) : null}
            </div>
          </div>
        </Panel>
      ) : null}

      <section className="flex flex-col gap-4">
        <div>
          <Heading level={2} className="text-xl">
            Verse illustrations
          </Heading>
          <Body size="sm" className="mt-1 text-stone-600 dark:text-stone-300">
            The candidate is shown beside the currently active image.
          </Body>
        </div>

        {preview.verses.map((verse) => {
          const candidateUrl = verse.artifact?.imageUrl ?? null;
          const jobStatus = verse.jobStatus ?? "not queued";

          return (
            <Panel key={verse.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Heading level={3} className="text-base">
                    Verse {verse.sequenceNumber}
                  </Heading>
                  <Body
                    size="sm"
                    className="mt-1 whitespace-pre-line text-stone-600 dark:text-stone-300"
                  >
                    {verse.lyricText}
                  </Body>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={getStatusBadgeVariant(jobStatus)}>
                    {formatStatus(jobStatus)}
                  </Badge>
                  {verse.jobStatus === "failed" ? (
                    <VerseRequeueActions
                      songId={preview.song.id}
                      verseId={verse.id}
                      verseSequence={verse.sequenceNumber}
                      toggleAriaLabel={`Retry verse ${verse.sequenceNumber}`}
                    />
                  ) : null}
                </div>
              </div>

              {verse.jobLastError ? (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                  {verse.jobLastError}
                </div>
              ) : null}

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <IllustrationCard
                  label="Candidate"
                  imageUrl={candidateUrl}
                  alt={`Candidate illustration for verse ${verse.sequenceNumber}`}
                  emptyText={
                    verse.jobStatus === "failed"
                      ? "Generation failed. Retry this verse after resolving the error."
                      : "Waiting for this verse to be generated."
                  }
                />
                <IllustrationCard
                  label="Currently active"
                  imageUrl={verse.currentIllustrationUrl}
                  alt={`Current illustration for verse ${verse.sequenceNumber}`}
                  emptyText="This verse does not currently have an illustration."
                />
              </div>
            </Panel>
          );
        })}
      </section>
    </PageShell>
  );
};

type IllustrationCardProps = {
  readonly label: string;
  readonly imageUrl: string | null;
  readonly alt: string;
  readonly emptyText: string;
};

const IllustrationCard = ({
  label,
  imageUrl,
  alt,
  emptyText,
}: IllustrationCardProps): JSX.Element => (
  <div className="flex flex-col gap-2">
    <div className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
      {label}
    </div>
    {imageUrl ? (
      <a
        href={imageUrl}
        target="_blank"
        rel="noreferrer"
        className="group block overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-stone-700 dark:bg-stone-900"
      >
        <Image
          src={imageUrl}
          alt={alt}
          width={1536}
          height={1024}
          unoptimized
          className="aspect-2/3 w-full object-contain transition group-hover:scale-[1.01]"
        />
      </a>
    ) : (
      <div className="flex aspect-2/3 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50 px-6 text-center text-sm text-stone-500 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-400">
        {emptyText}
      </div>
    )}
  </div>
);

export default SongGenerationRunPreviewPage;
