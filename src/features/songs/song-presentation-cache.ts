import { revalidatePath } from "next/cache";

const ADMIN_SONGS_PATH = "/admin/songs";
const HOME_PATH = "/";
const PUBLIC_SONGS_LAYOUT_PATH = "/songs";

type RevalidateActivatedSongInput = {
  readonly songId: string;
  readonly slug: string;
  readonly runId: string;
};

export const revalidateActivatedSong = ({
  songId,
  slug,
  runId,
}: RevalidateActivatedSongInput): void => {
  revalidatePath(ADMIN_SONGS_PATH);
  revalidatePath(`/admin/songs/${songId}/preview`);
  revalidatePath(`/admin/songs/${songId}/runs/${runId}/preview`);
  revalidatePath(`/songs/${slug}`);
  revalidatePath(PUBLIC_SONGS_LAYOUT_PATH, "layout");
  revalidatePath(HOME_PATH);
};
