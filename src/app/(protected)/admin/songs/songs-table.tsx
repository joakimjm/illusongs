"use client";

import Link from "next/link";
import { type JSX, useMemo, useState } from "react";
import { Badge } from "@/components/badge";
import { Button } from "@/components/button";
import { FormField } from "@/components/form/field";
import { Body } from "@/components/typography";
import type { AdminSongSummary } from "@/features/songs/song-admin-queries";
import {
  BulkRedoModal,
  getGenerationMethodLabel,
  getRunMethodLabel,
  RedoSongModal,
  type SongGenerationAction,
} from "./song-generation-controls";

type SongSort =
  | "title_asc"
  | "title_desc"
  | "status"
  | "verses_desc"
  | "verses_asc"
  | "queued_desc"
  | "queued_asc";

const SONG_SORT_LABELS: Record<SongSort, string> = {
  title_asc: "Title (A-Z)",
  title_desc: "Title (Z-A)",
  status: "Status",
  verses_desc: "Verses (most first)",
  verses_asc: "Verses (fewest first)",
  queued_desc: "Queued (most first)",
  queued_asc: "Queued (fewest first)",
};

const isSongSort = (value: string): value is SongSort => {
  switch (value) {
    case "title_asc":
    case "title_desc":
    case "status":
    case "verses_desc":
    case "verses_asc":
    case "queued_desc":
    case "queued_asc":
      return true;
    default:
      return false;
  }
};

const sortSongs = (
  songs: readonly AdminSongSummary[],
  sortBy: SongSort,
): AdminSongSummary[] => {
  return [...songs].sort((a, b) => {
    switch (sortBy) {
      case "title_asc":
        return a.title.localeCompare(b.title, undefined, {
          sensitivity: "base",
        });
      case "title_desc":
        return b.title.localeCompare(a.title, undefined, {
          sensitivity: "base",
        });
      case "status": {
        const leftStatusOrder = a.isPublished ? 0 : 1;
        const rightStatusOrder = b.isPublished ? 0 : 1;
        return (
          leftStatusOrder - rightStatusOrder ||
          a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
        );
      }
      case "verses_desc":
        return b.verseCount - a.verseCount;
      case "verses_asc":
        return a.verseCount - b.verseCount;
      case "queued_desc":
        return b.pendingJobs - a.pendingJobs;
      case "queued_asc":
        return a.pendingJobs - b.pendingJobs;
      default:
        return 0;
    }
  });
};

type SongsTableProps = {
  readonly songs: readonly AdminSongSummary[];
  readonly onTogglePublish: (formData: FormData) => Promise<void>;
  readonly onStartGenerationRun: SongGenerationAction;
  readonly onActivateGenerationRun: SongGenerationAction;
};

const DEFAULT_SORT: SongSort = "title_asc";
const DEFAULT_HIDE_PUBLISHED = true;

export const SongsTable = ({
  songs,
  onTogglePublish,
  onStartGenerationRun,
  onActivateGenerationRun,
}: SongsTableProps): JSX.Element => {
  const [draftSearchText, setDraftSearchText] = useState("");
  const [draftHidePublished, setDraftHidePublished] = useState(
    DEFAULT_HIDE_PUBLISHED,
  );
  const [draftSortBy, setDraftSortBy] = useState<SongSort>(DEFAULT_SORT);
  const [appliedSearchText, setAppliedSearchText] = useState("");
  const [appliedHidePublished, setAppliedHidePublished] = useState(
    DEFAULT_HIDE_PUBLISHED,
  );
  const [appliedSortBy, setAppliedSortBy] = useState<SongSort>(DEFAULT_SORT);
  const [selectedSongIds, setSelectedSongIds] = useState<readonly string[]>([]);
  const [redoSongId, setRedoSongId] = useState<string | null>(null);
  const [isBulkRedoOpen, setIsBulkRedoOpen] = useState(false);

  const filteredSongs = useMemo(() => {
    const normalizedSearch = appliedSearchText.trim().toLowerCase();

    return songs.filter((song) => {
      if (appliedHidePublished && song.isPublished) {
        return false;
      }

      if (normalizedSearch.length === 0) {
        return true;
      }

      const titleMatches = song.title.toLowerCase().includes(normalizedSearch);
      const slugMatches = song.slug.toLowerCase().includes(normalizedSearch);

      return titleMatches || slugMatches;
    });
  }, [songs, appliedSearchText, appliedHidePublished]);

  const sortedSongs = useMemo(
    () => sortSongs(filteredSongs, appliedSortBy),
    [filteredSongs, appliedSortBy],
  );

  const applyFilters = () => {
    setAppliedSearchText(draftSearchText);
    setAppliedHidePublished(draftHidePublished);
    setAppliedSortBy(draftSortBy);
  };

  const resetFilters = () => {
    setDraftSearchText("");
    setDraftHidePublished(DEFAULT_HIDE_PUBLISHED);
    setDraftSortBy(DEFAULT_SORT);
    setAppliedSearchText("");
    setAppliedHidePublished(DEFAULT_HIDE_PUBLISHED);
    setAppliedSortBy(DEFAULT_SORT);
  };

  const redoSong =
    redoSongId === null
      ? null
      : (songs.find((song) => song.id === redoSongId) ?? null);
  const allVisibleSongsSelected =
    sortedSongs.length > 0 &&
    sortedSongs.every((song) => selectedSongIds.includes(song.id));

  const toggleSongSelection = (songId: string) => {
    setSelectedSongIds((currentSongIds) =>
      currentSongIds.includes(songId)
        ? currentSongIds.filter((currentSongId) => currentSongId !== songId)
        : [...currentSongIds, songId],
    );
  };

  const toggleVisibleSongSelection = () => {
    const visibleSongIds = sortedSongs.map((song) => song.id);
    setSelectedSongIds((currentSongIds) => {
      if (allVisibleSongsSelected) {
        return currentSongIds.filter(
          (songId) => !visibleSongIds.includes(songId),
        );
      }

      return Array.from(new Set([...currentSongIds, ...visibleSongIds]));
    });
  };

  return (
    <>
      <form
        className="mb-5 flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters();
        }}
      >
        <FormField
          label="Search title or slug"
          htmlFor="song-search"
          className="min-w-64 flex-1"
        >
          <input
            id="song-search"
            name="q"
            type="search"
            value={draftSearchText}
            onChange={(event) => setDraftSearchText(event.target.value)}
            placeholder="e.g. lullaby or jens-hansen"
            className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
          />
        </FormField>

        <FormField label="Visibility" htmlFor="song-hide-published">
          <label className="flex h-10 items-center gap-2 text-sm font-medium text-stone-700 dark:text-stone-200">
            <input
              id="song-hide-published"
              type="checkbox"
              checked={draftHidePublished}
              onChange={(event) => setDraftHidePublished(event.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-stone-700 focus:ring-stone-500 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-100"
            />
            Hide published songs
          </label>
        </FormField>

        <FormField label="Sort by" htmlFor="song-sort" className="min-w-56">
          <select
            id="song-sort"
            name="sort"
            value={draftSortBy}
            onChange={(event) => {
              const nextSort = event.target.value;
              if (isSongSort(nextSort)) {
                setDraftSortBy(nextSort);
              }
            }}
            className="rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
          >
            {Object.entries(SONG_SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </FormField>

        <div className="flex min-w-fit flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-stone-600 dark:text-stone-300">
            Actions
          </span>
          <div className="flex h-10 items-center gap-2">
            <Button type="submit" variant="secondary" size="sm">
              Apply filters
            </Button>
            <Button
              type="button"
              onClick={resetFilters}
              variant="link"
              size="sm"
            >
              Reset
            </Button>
          </div>
        </div>
      </form>

      <div className="mb-4 flex flex-col gap-2 rounded-xl border border-stone-200 bg-stone-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-stone-700 dark:bg-stone-900/40">
        <Body size="sm" className="text-stone-600 dark:text-stone-300">
          {selectedSongIds.length === 0
            ? "Select songs to start a staged redo in bulk."
            : `${selectedSongIds.length} ${selectedSongIds.length === 1 ? "song" : "songs"} selected.`}
        </Body>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={selectedSongIds.length === 0}
          onClick={() => setIsBulkRedoOpen(true)}
        >
          Redo selected
        </Button>
      </div>

      <div className="-mx-4 overflow-x-auto sm:mx-0">
        <div className="inline-block min-w-full align-middle">
          <div className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white/80 shadow-sm dark:border-stone-700/60 dark:bg-stone-900/40">
            <table className="min-w-full divide-y divide-stone-200/70 text-sm dark:divide-stone-800/60">
              <thead className="bg-stone-50 text-left text-xs font-semibold uppercase tracking-wide text-stone-500 dark:bg-stone-900 dark:text-stone-300">
                <tr>
                  <th className="w-12 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allVisibleSongsSelected}
                      onChange={toggleVisibleSongSelection}
                      aria-label="Select all visible songs"
                      className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500 dark:border-stone-600 dark:bg-stone-900"
                    />
                  </th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Active method</th>
                  <th className="px-4 py-3">Staged redo</th>
                  <th className="px-4 py-3">Verses</th>
                  <th className="px-4 py-3">Queued</th>
                  <th className="px-4 py-3">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/70 dark:divide-stone-800/60">
                {sortedSongs.map((song) => {
                  const badgeVariant = song.isPublished ? "success" : "warning";

                  return (
                    <tr
                      key={song.id}
                      className="transition hover:bg-stone-50 dark:hover:bg-stone-900/40"
                    >
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={selectedSongIds.includes(song.id)}
                          onChange={() => toggleSongSelection(song.id)}
                          aria-label={`Select ${song.title}`}
                          className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500 dark:border-stone-600 dark:bg-stone-900"
                        />
                      </td>
                      <td className="px-4 py-4 font-medium text-stone-900 dark:text-stone-100">
                        <Link
                          href={
                            song.isPublished
                              ? `/songs/${song.slug}`
                              : `/admin/songs/${song.id}/preview`
                          }
                          className="text-amber-700 underline decoration-amber-300 underline-offset-2 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {song.title}
                        </Link>
                        <div className="text-xs text-stone-500 dark:text-stone-400">
                          /{song.slug}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={badgeVariant}
                            className="px-2.5 py-0.5"
                          >
                            {song.isPublished ? "Published" : "Preview"}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <Badge
                          variant={
                            song.activeGenerationMethod === "story_anchored"
                              ? "info"
                              : "neutral"
                          }
                        >
                          {getGenerationMethodLabel(
                            song.activeGenerationMethod,
                          )}
                        </Badge>
                      </td>
                      <td className="px-4 py-4">
                        {song.latestStagedRun ? (
                          <div className="flex min-w-32 flex-col items-start gap-1.5">
                            <Badge
                              variant={
                                song.latestStagedRun.status === "ready"
                                  ? "success"
                                  : song.latestStagedRun.status === "failed"
                                    ? "error"
                                    : "warning"
                              }
                            >
                              {song.latestStagedRun.status.replaceAll("_", " ")}
                            </Badge>
                            <span className="text-xs text-stone-500 dark:text-stone-400">
                              {getRunMethodLabel(song.latestStagedRun.method)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-stone-500 dark:text-stone-400">
                            None
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-stone-600 dark:text-stone-300">
                        {song.verseCount}
                      </td>
                      <td className="px-4 py-4 text-stone-600 dark:text-stone-300">
                        {song.pendingJobs}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex min-w-max flex-wrap items-center gap-2">
                          <Button
                            as={Link}
                            href={`/admin/songs/${song.id}`}
                            variant="secondary"
                            size="sm"
                          >
                            Edit lyrics
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setRedoSongId(song.id)}
                          >
                            Redo
                          </Button>
                          {song.latestStagedRun?.status === "ready" ? (
                            <>
                              <Button
                                as={Link}
                                href={{
                                  pathname: `/admin/songs/${song.id}/runs/${song.latestStagedRun.id}/preview`,
                                }}
                                variant="secondary"
                                size="sm"
                              >
                                Preview redo
                              </Button>
                              <form action={onActivateGenerationRun}>
                                <input
                                  type="hidden"
                                  name="runId"
                                  value={song.latestStagedRun.id}
                                />
                                <input
                                  type="hidden"
                                  name="songId"
                                  value={song.id}
                                />
                                <input
                                  type="hidden"
                                  name="slug"
                                  value={song.slug}
                                />
                                <Button type="submit" size="sm">
                                  Activate
                                </Button>
                              </form>
                            </>
                          ) : null}
                          <form
                            action={onTogglePublish}
                            className="inline-flex items-center gap-2"
                          >
                            <input
                              type="hidden"
                              name="songId"
                              value={song.id}
                            />
                            <input
                              type="hidden"
                              name="slug"
                              value={song.slug}
                            />
                            <input
                              type="hidden"
                              name="publish"
                              value={song.isPublished ? "false" : "true"}
                            />
                            <Button
                              type="submit"
                              variant={song.isPublished ? "danger" : "primary"}
                              size="sm"
                            >
                              {song.isPublished ? "Unpublish" : "Publish"}
                            </Button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {sortedSongs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center">
                      <Body
                        size="sm"
                        className="text-stone-500 dark:text-stone-400"
                      >
                        {songs.length === 0
                          ? "No songs to display."
                          : "No songs match the current filters."}
                      </Body>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {redoSong ? (
        <RedoSongModal
          key={redoSong.id}
          song={redoSong}
          isOpen
          onClose={() => setRedoSongId(null)}
          action={onStartGenerationRun}
        />
      ) : null}

      <BulkRedoModal
        songIds={selectedSongIds}
        isOpen={isBulkRedoOpen}
        onClose={() => setIsBulkRedoOpen(false)}
        action={onStartGenerationRun}
      />
    </>
  );
};
