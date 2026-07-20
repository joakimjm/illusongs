import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AdminSongSummary } from "@/features/songs/song-admin-queries";
import { BulkRedoModal, RedoSongModal } from "./song-generation-controls";

vi.mock("next/font/google", () => ({
  Karla: () => ({ className: "karla" }),
  Zilla_Slab: () => ({ className: "zilla-slab" }),
}));

const TEST_SONG: AdminSongSummary = {
  id: "song-1",
  title: "Test Song",
  slug: "test-song",
  isPublished: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  verseCount: 2,
  pendingJobs: 0,
  activeGenerationMethod: "legacy",
  latestStagedRun: null,
};

describe("song generation controls", () => {
  it("offers a story seed for story-anchored re-illustration", () => {
    render(
      <RedoSongModal
        song={TEST_SONG}
        isOpen
        onClose={() => {}}
        action={async () => {}}
      />,
    );

    expect(screen.getByLabelText("Story seed (optional)")).toBeTruthy();
    expect(
      screen.getByText(/currently active and published images stay unchanged/i),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Illustration method"), {
      target: { value: "legacy" },
    });

    expect(screen.queryByLabelText("Story seed (optional)")).toBeNull();
  });

  it("keeps story seeds out of bulk re-illustration", () => {
    render(
      <BulkRedoModal
        songIds={["song-1", "song-2"]}
        isOpen
        onClose={() => {}}
        action={async () => {}}
      />,
    );

    expect(screen.getByText("Re-illustrate 2 selected songs")).toBeTruthy();
    expect(screen.queryByLabelText("Story seed (optional)")).toBeNull();
  });
});
