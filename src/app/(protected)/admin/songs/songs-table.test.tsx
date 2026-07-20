import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminSongSummary } from "@/features/songs/song-admin-queries";
import type { SongGenerationRunStatus } from "@/features/songs/song-generation-runs";
import { SongsTable } from "./songs-table";

vi.mock("next/font/google", () => ({
  Karla: () => ({ className: "karla" }),
  Zilla_Slab: () => ({ className: "zilla-slab" }),
}));

afterEach(cleanup);

const createSong = (
  id: string,
  title: string,
  options: {
    readonly isPublished: boolean;
    readonly runStatus?: SongGenerationRunStatus;
    readonly activeGenerationMethod?: AdminSongSummary["activeGenerationMethod"];
  },
): AdminSongSummary => ({
  id,
  title,
  slug: title.toLowerCase().replaceAll(" ", "-"),
  isPublished: options.isPublished,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  verseCount: 4,
  pendingJobs: 0,
  activeGenerationMethod: options.activeGenerationMethod ?? "legacy",
  latestStagedRun: options.runStatus
    ? {
        id: `${id}-run`,
        method: "story_anchored",
        status: options.runStatus,
        createdAt: "2026-01-02T00:00:00.000Z",
      }
    : null,
});

const renderTable = (songs: readonly AdminSongSummary[]) =>
  render(
    <SongsTable
      songs={songs}
      onTogglePublish={async () => {}}
      onStartGenerationRun={async () => {}}
    />,
  );

describe("SongsTable generation workflow", () => {
  it("keeps published songs with staged work visible by default", () => {
    renderTable([
      createSong("published", "Published only", { isPublished: true }),
      createSong("staged", "Published staged", {
        isPublished: true,
        runStatus: "in_progress",
      }),
      createSong("draft", "Unpublished draft", { isPublished: false }),
    ]);

    expect(screen.queryByText("Published only")).toBeNull();
    expect(screen.getByText("Published staged")).toBeTruthy();
    expect(screen.getByText("Unpublished draft")).toBeTruthy();
  });

  it("links every staged run state to its contextual workspace action", () => {
    renderTable([
      createSong("pending", "Pending song", {
        isPublished: true,
        runStatus: "pending",
      }),
      createSong("progress", "Progress song", {
        isPublished: true,
        runStatus: "in_progress",
      }),
      createSong("failed", "Failed song", {
        isPublished: true,
        runStatus: "failed",
      }),
      createSong("ready", "Ready song", {
        isPublished: true,
        runStatus: "ready",
      }),
    ]);

    expect(screen.getAllByRole("link", { name: "View progress" })).toHaveLength(
      2,
    );
    expect(screen.getByRole("link", { name: "Review failure" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Review candidate" })).toBeTruthy();
  });

  it("filters active methods independently from workflow state", () => {
    renderTable([
      createSong("legacy", "Legacy song", { isPublished: false }),
      createSong("anchored", "Anchored song", {
        isPublished: false,
        activeGenerationMethod: "story_anchored",
      }),
    ]);

    fireEvent.change(screen.getByLabelText("Active method"), {
      target: { value: "story_anchored" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(screen.queryByText("Legacy song")).toBeNull();
    expect(screen.getByText("Anchored song")).toBeTruthy();
  });
});
