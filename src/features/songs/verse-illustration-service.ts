import { mapSongVerseStoToDto } from "@/features/songs/song-mapping";
import type { SongVerseDto } from "@/features/songs/song-types";
import {
  SongVerseNotFoundError,
  updateVerseIllustrationUrl,
} from "@/features/songs/verse-illustration-commands";
import {
  convertIllustrationToWebp,
  createIllustrationThumbnail,
  InvalidVerseIllustrationError,
  VerseIllustrationProcessingError,
} from "@/features/songs/verse-illustration-processor";
import {
  deleteVerseIllustrationImage,
  uploadVerseIllustrationImage,
  VerseIllustrationUploadError,
} from "@/features/songs/verse-illustration-storage";

export {
  InvalidVerseIllustrationError,
  SongVerseNotFoundError,
  VerseIllustrationProcessingError,
  VerseIllustrationUploadError,
};

type StoreVerseIllustrationInput = {
  songId: string;
  verseId: string;
  imageData: ArrayBuffer;
  generationRunId?: string | null;
};

export type StoredVerseIllustration = {
  publicUrl: string;
  storagePath: string;
  thumbnailPath: string | null;
};

export const storeVerseIllustration = async (
  input: StoreVerseIllustrationInput,
): Promise<StoredVerseIllustration> => {
  const webpImage = await convertIllustrationToWebp({
    imageData: input.imageData,
  });

  const thumbnailImage = await createIllustrationThumbnail({
    imageData: input.imageData,
  });

  const mainUpload = await uploadVerseIllustrationImage({
    songId: input.songId,
    verseId: input.verseId,
    image: webpImage,
    variant: "main",
    generationRunId: input.generationRunId,
  });

  let thumbnailUpload: { publicUrl: string; path: string } | null = null;

  try {
    thumbnailUpload = await uploadVerseIllustrationImage({
      songId: input.songId,
      verseId: input.verseId,
      image: thumbnailImage,
      variant: "thumbnail",
      generationRunId: input.generationRunId,
    });
  } catch (error) {
    await deleteVerseIllustrationImage(mainUpload.path).catch(() => {
      // best-effort cleanup; original error is thrown below
    });
    throw error;
  }

  return {
    publicUrl: mainUpload.publicUrl,
    storagePath: mainUpload.path,
    thumbnailPath: thumbnailUpload?.path ?? null,
  };
};

type SaveVerseIllustrationResult = StoredVerseIllustration & {
  verse: SongVerseDto;
};

export const saveVerseIllustration = async (
  input: StoreVerseIllustrationInput,
): Promise<SaveVerseIllustrationResult> => {
  const stored = await storeVerseIllustration(input);
  const verse = await updateVerseIllustrationUrl({
    songId: input.songId,
    verseId: input.verseId,
    illustrationUrl: stored.publicUrl,
  });

  return {
    ...stored,
    verse: mapSongVerseStoToDto(verse),
  };
};
