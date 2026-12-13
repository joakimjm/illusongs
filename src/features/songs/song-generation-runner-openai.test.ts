import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getOpenAiImageModel } from "@/features/songs/song-generation-config";
import type { SongGenerationStrategyContext } from "@/features/songs/song-generation-runner-types";
import type { SongGenerationRunDto } from "@/features/songs/song-generation-runs";
import type { SongDetailDto } from "@/features/songs/song-types";
import { SONG_VISUAL_PLAN_JSON_SCHEMA } from "@/features/songs/song-visual-plan";
import { runSongGenerationWithOpenAiImages } from "./song-generation-runner-openai";

type PlanningInput = {
  input: string;
  text: {
    format: {
      schema: object;
    };
  };
};

type ImageEditInput = {
  image: File[];
};

const mocks = vi.hoisted(() => ({
  responsesCreate:
    vi.fn<(input: PlanningInput) => Promise<{ output_text: string }>>(),
  imagesGenerate: vi.fn<() => Promise<{ data: { b64_json: string }[] }>>(),
  imagesEdit:
    vi.fn<
      (input: ImageEditInput) => Promise<{ data: { b64_json: string }[] }>
    >(),
  toFile: vi.fn(
    async (data: ArrayBuffer, fileName: string): Promise<File> =>
      new File([data], fileName, { type: "image/webp" }),
  ),
  markCompleted: vi.fn(async (): Promise<void> => undefined),
  markFailed: vi.fn(async (): Promise<void> => undefined),
  recordArtifact: vi.fn(async (): Promise<void> => undefined),
  updateRunPlan:
    vi.fn<
      (input: {
        runId: string;
        plan: string;
        styleVersion: string;
      }) => Promise<SongGenerationRunDto>
    >(),
  updateRunAnchor:
    vi.fn<
      (input: {
        runId: string;
        anchorImageUrl: string | null;
        anchorImagePath: string | null;
        anchorThumbnailPath: string | null;
      }) => Promise<SongGenerationRunDto>
    >(),
  storeIllustration: vi.fn(),
  saveIllustration: vi.fn(),
}));

vi.mock("openai", () => ({
  default: class OpenAiMock {
    readonly responses = { create: mocks.responsesCreate };
    readonly images = {
      generate: mocks.imagesGenerate,
      edit: mocks.imagesEdit,
    };
  },
  toFile: mocks.toFile,
}));

vi.mock("@/features/songs/song-generation-queue", () => ({
  markSongGenerationJobCompleted: mocks.markCompleted,
  markSongGenerationJobFailed: mocks.markFailed,
  recordSongGenerationVerseArtifact: mocks.recordArtifact,
}));

vi.mock("@/features/songs/song-generation-runs", () => ({
  updateSongGenerationRunAnchor: mocks.updateRunAnchor,
  updateSongGenerationRunPlan: mocks.updateRunPlan,
}));

vi.mock("@/features/songs/verse-illustration-service", () => ({
  saveVerseIllustration: mocks.saveIllustration,
  storeVerseIllustration: mocks.storeIllustration,
}));

vi.mock("@/features/songs/verse-illustration-storage", () => ({
  getVerseIllustrationPublicUrl: (path: string | null) =>
    path ? `https://images.test/${path}` : null,
}));

const song: SongDetailDto = {
  id: "song-1",
  slug: "the-fox",
  title: "The Fox",
  languageCode: "en",
  isPublished: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  coverImageUrl: null,
  tags: ["woodland"],
  verses: [
    {
      id: "verse-1",
      sequenceNumber: 1,
      lyricText: "A fox steps into the wood.",
      illustrationUrl: "https://images.test/current-verse-1.webp",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "verse-2",
      sequenceNumber: 2,
      lyricText: "The fox follows a lantern home.",
      illustrationUrl: "https://images.test/current-verse-2.webp",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

const visualPlan = {
  version: 1,
  continuityMode: "narrative",
  premise: "A fox finds its way home.",
  emotionalArc: "Curiosity becomes belonging.",
  characters: [
    {
      id: "fox",
      name: "Fox",
      role: "protagonist",
      visualDescription: "A small russet fox in a blue waistcoat.",
      invariants: ["blue waistcoat", "white-tipped tail"],
    },
  ],
  world: {
    setting: "A mossy woodland",
    palette: ["rust", "moss", "cream"],
    lighting: "warm afternoon",
    recurringMotifs: ["acorns", "a brass lantern"],
  },
  verses: [
    {
      sequenceNumber: 1,
      characters: ["fox"],
      scene: "The fox enters the woodland.",
      emotionalFocus: "curiosity",
      preserve: ["fox appearance"],
      change: ["fox begins walking"],
    },
    {
      sequenceNumber: 2,
      characters: ["fox"],
      scene: "The fox follows a lantern toward home.",
      emotionalFocus: "hope",
      preserve: ["fox appearance", "woodland palette"],
      change: ["evening light appears"],
    },
  ],
};

const createRun = (
  overrides: Partial<SongGenerationRunDto> = {},
): SongGenerationRunDto => ({
  id: "run-1",
  songId: song.id,
  method: "story_anchored",
  status: "in_progress",
  storySeed: "Follow one fox searching for its woodland home.",
  plan: null,
  styleVersion: null,
  anchorImageUrl: null,
  anchorImagePath: null,
  anchorThumbnailPath: null,
  lastError: null,
  startedAt: "2026-01-01T00:01:00.000Z",
  completedAt: null,
  activatedAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const createContext = (
  verseIndex: 0 | 1,
  run: SongGenerationRunDto,
): SongGenerationStrategyContext => ({
  job: {
    id: `job-${verseIndex + 1}`,
    songId: song.id,
    verseId: song.verses[verseIndex].id,
    runId: run.id,
    additionalPromptDirection: null,
    status: "in_progress",
    attempts: 1,
    startedAt: "2026-01-01T00:01:00.000Z",
    completedAt: null,
    lastError: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:01:00.000Z",
  },
  song,
  verse: song.verses[verseIndex],
  run,
  prompt: "base prompt",
  previousVerses: song.verses.slice(0, verseIndex),
  artifactsByVerseId: new Map(),
  referencedArtifacts: verseIndex,
  jobStartedAt: Date.now(),
  provider: "openai_images",
  model: getOpenAiImageModel(),
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubEnv("OPENAI_IMAGE_MODEL", undefined);
  vi.stubEnv("OPENAI_IMAGE_SIZE", undefined);
  vi.stubEnv("OPENAI_IMAGE_QUALITY", undefined);
  vi.stubEnv("OPENAI_STORY_PLANNING_MODEL", undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { "content-type": "image/webp" },
        }),
    ),
  );
  mocks.responsesCreate.mockResolvedValue({
    output_text: JSON.stringify(visualPlan),
  });
  mocks.imagesGenerate.mockResolvedValue({
    data: [{ b64_json: "YW5jaG9y" }],
  });
  mocks.imagesEdit.mockResolvedValue({
    data: [{ b64_json: "dmVyc2U=" }],
  });
  mocks.storeIllustration
    .mockResolvedValueOnce({
      publicUrl: "https://images.test/run-1/anchor.webp",
      storagePath: "song-1/runs/run-1/anchor/main.webp",
      thumbnailPath: "song-1/runs/run-1/anchor/thumb.webp",
    })
    .mockResolvedValueOnce({
      publicUrl: "https://images.test/run-1/verse.webp",
      storagePath: "song-1/runs/run-1/verse/main.webp",
      thumbnailPath: "song-1/runs/run-1/verse/thumb.webp",
    });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("runSongGenerationWithOpenAiImages story-anchored generation", () => {
  test("plans and anchors verse one before staging its illustration", async () => {
    const run = createRun();
    mocks.updateRunPlan.mockResolvedValue(
      createRun({
        plan: JSON.stringify(visualPlan),
        styleVersion: "illusongs-v1",
      }),
    );
    mocks.updateRunAnchor.mockResolvedValue(
      createRun({
        plan: JSON.stringify(visualPlan),
        styleVersion: "illusongs-v1",
        anchorImageUrl: "https://images.test/run-1/anchor.webp",
        anchorImagePath: "song-1/runs/run-1/anchor/main.webp",
        anchorThumbnailPath: "song-1/runs/run-1/anchor/thumb.webp",
      }),
    );

    await runSongGenerationWithOpenAiImages(createContext(0, run));

    expect(mocks.responsesCreate).toHaveBeenCalledOnce();
    expect(mocks.responsesCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-6.1-terra",
        input: expect.stringContaining(run.storySeed ?? ""),
        text: {
          format: expect.objectContaining({
            schema: SONG_VISUAL_PLAN_JSON_SCHEMA,
          }),
        },
      }),
    );
    expect(mocks.updateRunPlan).toHaveBeenCalledOnce();
    expect(mocks.imagesGenerate).toHaveBeenCalledOnce();
    expect(mocks.imagesGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-image-2.6-sunburst",
        size: "1024x1536",
        quality: "high",
        output_format: "png",
      }),
    );
    expect(mocks.updateRunAnchor).toHaveBeenCalledOnce();
    expect(mocks.imagesEdit).toHaveBeenCalledOnce();
    expect(mocks.imagesEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-image-2.6-sunburst",
        size: "1024x1536",
        quality: "high",
        output_format: "png",
      }),
    );
    expect(mocks.imagesEdit.mock.calls[0]?.[0]).not.toHaveProperty(
      "input_fidelity",
    );
    expect(mocks.imagesEdit.mock.calls[0]?.[0].image).toHaveLength(1);
    expect(mocks.imagesEdit.mock.calls[0]?.[0].image[0]?.name).toBe(
      "song-anchor.webp",
    );
    expect(mocks.storeIllustration).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        songId: song.id,
        verseId: "anchor",
        generationRunId: run.id,
      }),
    );
    expect(mocks.storeIllustration).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        songId: song.id,
        verseId: song.verses[0].id,
        generationRunId: run.id,
      }),
    );
    expect(mocks.saveIllustration).not.toHaveBeenCalled();
    expect(mocks.recordArtifact).toHaveBeenCalledOnce();
    expect(mocks.markCompleted).toHaveBeenCalledWith("job-1");
    expect(mocks.markFailed).not.toHaveBeenCalled();
  });

  test("reuses the persisted plan and anchor with the previous same-run image", async () => {
    const run = createRun({
      plan: JSON.stringify(visualPlan),
      styleVersion: "illusongs-v1",
      anchorImageUrl: "https://images.test/run-1/anchor.webp",
      anchorImagePath: "song-1/runs/run-1/anchor/main.webp",
      anchorThumbnailPath: "song-1/runs/run-1/anchor/thumb.webp",
    });
    const context = createContext(1, run);
    context.artifactsByVerseId.set(song.verses[0].id, {
      verseId: song.verses[0].id,
      prompt: "verse one prompt",
      provider: "openai_images",
      model: "gpt-image-1",
      imageUrl: "https://images.test/run-1/verse-1.webp",
      imagePath: "song-1/runs/run-1/verse-1/main.webp",
      thumbnailPath: "song-1/runs/run-1/verse-1/thumb.webp",
      imageSummary: visualPlan.verses[0].scene,
      updatedAt: "2026-01-01T00:02:00.000Z",
    });
    mocks.storeIllustration.mockReset().mockResolvedValue({
      publicUrl: "https://images.test/run-1/verse-2.webp",
      storagePath: "song-1/runs/run-1/verse-2/main.webp",
      thumbnailPath: "song-1/runs/run-1/verse-2/thumb.webp",
    });

    await runSongGenerationWithOpenAiImages(context);

    expect(mocks.responsesCreate).not.toHaveBeenCalled();
    expect(mocks.updateRunPlan).not.toHaveBeenCalled();
    expect(mocks.imagesGenerate).not.toHaveBeenCalled();
    expect(mocks.updateRunAnchor).not.toHaveBeenCalled();
    expect(mocks.imagesEdit).toHaveBeenCalledOnce();
    expect(
      mocks.imagesEdit.mock.calls[0]?.[0].image.map((file) => file.name),
    ).toEqual(["song-anchor.webp", "previous-verse.webp"]);
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      "https://images.test/run-1/anchor.webp",
    );
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      "https://images.test/run-1/verse-1.webp",
    );
    expect(mocks.storeIllustration).toHaveBeenCalledWith(
      expect.objectContaining({
        verseId: song.verses[1].id,
        generationRunId: run.id,
      }),
    );
    expect(mocks.saveIllustration).not.toHaveBeenCalled();
    expect(mocks.recordArtifact).toHaveBeenCalledOnce();
    expect(mocks.markCompleted).toHaveBeenCalledWith("job-2");
  });

  test("marks the generation job failed when image editing fails", async () => {
    const run = createRun({
      plan: JSON.stringify(visualPlan),
      anchorImageUrl: "https://images.test/run-1/anchor.webp",
    });
    mocks.imagesEdit.mockRejectedValue(new Error("image edit unavailable"));

    await expect(
      runSongGenerationWithOpenAiImages(createContext(0, run)),
    ).rejects.toThrow("image edit unavailable");

    expect(mocks.markFailed).toHaveBeenCalledWith(
      "job-1",
      "image edit unavailable",
    );
    expect(mocks.recordArtifact).not.toHaveBeenCalled();
    expect(mocks.markCompleted).not.toHaveBeenCalled();
  });
});

test("generates a legacy verse using the configured image model and settings", async () => {
  vi.stubEnv("OPENAI_IMAGE_MODEL", "gpt-image-2.6-flare");
  vi.stubEnv("OPENAI_IMAGE_SIZE", "1792x1024");
  vi.stubEnv("OPENAI_IMAGE_QUALITY", "standard");

  await runSongGenerationWithOpenAiImages(
    createContext(0, createRun({ method: "legacy" })),
  );

  expect(mocks.imagesGenerate).toHaveBeenCalledWith(
    expect.objectContaining({
      model: "gpt-image-2.6-flare",
      size: "1792x1024",
      quality: "medium",
      output_format: "png",
    }),
  );
  expect(mocks.responsesCreate).not.toHaveBeenCalled();
  expect(mocks.imagesEdit).not.toHaveBeenCalled();
  expect(mocks.markCompleted).toHaveBeenCalledWith("job-1");
});
