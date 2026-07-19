import type { SongDetailDto, SongVerseDto } from "@/features/songs/song-types";
import type {
  SongVerseVisualBeat,
  SongVisualPlan,
} from "@/features/songs/song-visual-plan";

const ILLUSONGS_GLOBAL_STYLE = {
  version: "illusongs-v2-safe-whimsy",
  prompt: [
    "Illustrerer med følgende stil: Vintage børnebogsillustration fra 1960’erne/70’erne,",
    "malet i gouache/akvarel med synlige penselstrøg og mat papirtekstur.",
    "Varme, surrealistiske og humoristiske scener med overdrevne figurer, ekspressive,",
    "som udgangspunkt venlige ansigter og legende energi.",
    "Dæmpede jordfarver kombineret med stærke kontraster.",
    "Tableau-komposition fyldt med små detaljer og flere handlingsspor.",
    "Stemning: barnlig, varm, absurd, poetisk og blidt anarkistisk.",
    "Ubehagelige dele af sangen fortolkes symbolsk, nænsomt og børnevenligt.",
    "Ingen grusomme, skræmmende eller morbide billeder, ingen body horror og ingen grafisk vold.",
    "Ingen tekst på illustrationen.",
    "Karakterer der optræder i flere vers skal være visuelt konsistente.",
    "Dimensions must be 1024 x 1536, tall, 2:3 aspect ratio.",
  ].join("\n"),
} as const;

export const ILLUSONGS_STYLE_VERSION = ILLUSONGS_GLOBAL_STYLE.version;
export const ART_STYLE_BLOCK = ILLUSONGS_GLOBAL_STYLE.prompt;

const joinVerses = (verses: readonly SongVerseDto[]): string =>
  verses.map((verse) => verse.lyricText.trim()).join("\n\n");

export const createInitialSongIllustrationPrompt = (
  song: SongDetailDto,
): string => {
  if (song.verses.length === 0) {
    throw new Error("Song requires at least one verse to build prompt.");
  }

  const versesText = joinVerses(song.verses);
  const firstVerse = song.verses[0]?.lyricText ?? "";

  return [
    "Her er en sang:",
    "",
    song.title,
    "",
    versesText,
    "",
    ART_STYLE_BLOCK,
    "",
    "Lav en illustration af første vers:",
    "",
    firstVerse.trim(),
  ]
    .filter((segment) => segment !== undefined)
    .join("\n");
};

export const createNextVerseIllustrationPrompt = (
  verse: SongVerseDto,
): string =>
  [
    "Illustrer næste vers i samme stil og dimensioner:",
    "",
    verse.lyricText.trim(),
  ].join("\n");

const normalizeAdditionalPromptDirection = (
  direction: string | null | undefined,
): string | null => {
  if (typeof direction !== "string") {
    return null;
  }

  const normalized = direction.trim();
  return normalized.length > 0 ? normalized : null;
};

export const appendAdditionalPromptDirection = (
  prompt: string,
  additionalPromptDirection: string | null | undefined,
): string => {
  const normalizedDirection = normalizeAdditionalPromptDirection(
    additionalPromptDirection,
  );
  if (!normalizedDirection) {
    return prompt;
  }

  return [
    prompt,
    "",
    "Ekstra retning for dette vers:",
    normalizedDirection,
  ].join("\n");
};

export const createVerseIllustrationBasePrompt = (
  song: SongDetailDto,
  verse: SongVerseDto,
): string =>
  verse.sequenceNumber === 1
    ? createInitialSongIllustrationPrompt(song)
    : createNextVerseIllustrationPrompt(verse);

export const createVerseIllustrationPrompt = (
  song: SongDetailDto,
  verse: SongVerseDto,
  additionalPromptDirection: string | null | undefined,
): string =>
  appendAdditionalPromptDirection(
    createVerseIllustrationBasePrompt(song, verse),
    additionalPromptDirection,
  );

const formatSongLyrics = (song: SongDetailDto): string =>
  song.verses
    .map((verse) =>
      [`Verse ${verse.sequenceNumber}:`, verse.lyricText.trim()].join("\n"),
    )
    .join("\n\n");

export const createSongPlanningPrompt = (
  song: SongDetailDto,
  storySeed: string | null,
): string => {
  const seed = storySeed?.trim();
  return [
    "Create a complete visual story plan for this illustrated song.",
    "The plan must make all verse illustrations feel like one coherent song while preserving the shared Illusongs universe style.",
    "Choose narrative when events can progress across verses, tableau when a recurring cast or world is more suitable, and independent only when continuity would distort the lyrics.",
    "Define stable, concrete visual invariants for every recurring character. Use short lowercase identifier strings for character ids.",
    "Create exactly one visual beat for every supplied verse, preserving the supplied sequence numbers.",
    "Treat frightening, violent, bodily, or morbid lyrics symbolically and gently. The result must be suitable for a warm children's picture book.",
    "Do not include image-generation instructions outside the structured plan.",
    "",
    `Illusongs style version: ${ILLUSONGS_STYLE_VERSION}`,
    ART_STYLE_BLOCK,
    "",
    `Song title: ${song.title}`,
    `Song language: ${song.languageCode}`,
    "",
    "Full lyrics:",
    formatSongLyrics(song),
    ...(seed
      ? [
          "",
          "Story seed from the editor. Elaborate this direction without contradicting the lyrics:",
          seed,
        ]
      : []),
  ].join("\n");
};

const formatCharacter = (
  character: SongVisualPlan["characters"][number],
): string =>
  [
    `${character.name} (${character.id}) — ${character.role}`,
    character.visualDescription,
    `Never change: ${character.invariants.join("; ")}`,
  ].join("\n");

export const createSongAnchorPrompt = (plan: SongVisualPlan): string =>
  [
    "Create one canonical visual reference plate for an illustrated song.",
    "This is a production reference image, not a verse scene.",
    "Show every recurring character clearly at useful scale, with neutral readable poses, consistent proportions, full clothing, colors, distinctive features, and important props visible.",
    "Also establish the song's environment, palette, lighting, texture, and recurring motifs as small integrated visual studies around the cast.",
    "Use one cohesive composition without labels, captions, lettering, borders, model sheets, measurement marks, or written text.",
    "All later verse illustrations must be able to use this image as their canonical identity and style reference.",
    "",
    `Illusongs style version: ${ILLUSONGS_STYLE_VERSION}`,
    ART_STYLE_BLOCK,
    "",
    `Premise: ${plan.premise}`,
    `Emotional arc: ${plan.emotionalArc}`,
    `Continuity mode: ${plan.continuityMode}`,
    "",
    "Canonical characters:",
    ...(plan.characters.length > 0
      ? plan.characters.map(formatCharacter)
      : [
          "No recurring character is required. Make the world, palette, materials, and motifs the canonical reference.",
        ]),
    "",
    `Setting: ${plan.world.setting}`,
    `Palette: ${plan.world.palette.join(", ")}`,
    `Lighting: ${plan.world.lighting}`,
    `Recurring motifs: ${plan.world.recurringMotifs.join(", ")}`,
  ].join("\n");

const formatList = (values: readonly string[]): string =>
  values.length > 0 ? values.map((value) => `- ${value}`).join("\n") : "- None";

export const createStoryAnchoredVersePrompt = (
  song: SongDetailDto,
  verse: SongVerseDto,
  plan: SongVisualPlan,
  beat: SongVerseVisualBeat,
  additionalPromptDirection: string | null | undefined,
  hasPreviousVerseReference: boolean,
): string => {
  const characterById = new Map(
    plan.characters.map((character) => [character.id, character]),
  );
  const currentCharacters = beat.characters.flatMap((characterId) => {
    const character = characterById.get(characterId);
    return character ? [formatCharacter(character)] : [];
  });
  const prompt = [
    "Create one finished vertical illustration for the current verse.",
    "Image 1 is the canonical song anchor. Preserve its character identities, proportions, clothing, props, palette, materials, and visual language exactly.",
    ...(hasPreviousVerseReference
      ? [
          "Image 2 is the immediately preceding accepted verse from this generation run. Continue its story state where relevant, but do not copy its composition.",
        ]
      : []),
    "The reference images are continuity inputs only. Do not reproduce their reference-sheet layout, borders, or any text.",
    "",
    `Illusongs style version: ${ILLUSONGS_STYLE_VERSION}`,
    ART_STYLE_BLOCK,
    "",
    `Song: ${song.title}`,
    `Story premise: ${plan.premise}`,
    `Emotional arc: ${plan.emotionalArc}`,
    `World: ${plan.world.setting}`,
    `Palette: ${plan.world.palette.join(", ")}`,
    `Lighting: ${plan.world.lighting}`,
    `Recurring motifs: ${plan.world.recurringMotifs.join(", ")}`,
    "",
    `Current verse ${verse.sequenceNumber}:`,
    verse.lyricText.trim(),
    "",
    `SCENE CHANGES FOR THIS VERSE:\n${beat.scene}`,
    `Emotional focus: ${beat.emotionalFocus}`,
    formatList(beat.change),
    "",
    "INVARIANTS TO PRESERVE:",
    formatList(beat.preserve),
    ...(currentCharacters.length > 0
      ? ["", "CHARACTERS PRESENT:", ...currentCharacters]
      : []),
  ].join("\n");

  return appendAdditionalPromptDirection(prompt, additionalPromptDirection);
};
