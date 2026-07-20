import { revalidatePath } from "next/cache";
import { beforeEach, expect, test, vi } from "vitest";
import { revalidateActivatedSong } from "@/features/songs/song-presentation-cache";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(revalidatePath).mockClear();
});

test("activation invalidates public detail routes and their router-cache layout", () => {
  revalidateActivatedSong({
    songId: "song-1",
    slug: "song-slug",
    runId: "run-1",
  });

  expect(revalidatePath).toHaveBeenCalledWith("/songs/song-slug");
  expect(revalidatePath).toHaveBeenCalledWith("/songs", "layout");
  expect(revalidatePath).toHaveBeenCalledWith("/");
  expect(revalidatePath).toHaveBeenCalledWith(
    "/admin/songs/song-1/runs/run-1/preview",
  );
});
