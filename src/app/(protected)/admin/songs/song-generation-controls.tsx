"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/button";
import { FormField } from "@/components/form/field";
import { Modal } from "@/components/modal";
import { Body } from "@/components/typography";
import type { AdminSongSummary } from "@/features/songs/song-admin-queries";
import type { SongGenerationMethod } from "@/features/songs/song-generation-runs";

export type SongGenerationAction = (formData: FormData) => Promise<void>;

const METHOD_LABELS: Record<SongGenerationMethod, string> = {
  legacy: "Legacy",
  story_anchored: "Story anchored",
};

const GenerationMethodSelect = ({
  id,
  value,
  onChange,
}: {
  readonly id: string;
  readonly value: SongGenerationMethod;
  readonly onChange: (method: SongGenerationMethod) => void;
}) => (
  <select
    id={id}
    name="generationMethod"
    value={value}
    onChange={(event) => {
      const nextMethod = event.target.value;
      if (nextMethod === "legacy" || nextMethod === "story_anchored") {
        onChange(nextMethod);
      }
    }}
    className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
  >
    {Object.entries(METHOD_LABELS).map(([method, label]) => (
      <option key={method} value={method}>
        {label}
      </option>
    ))}
  </select>
);

const GenerationSubmitButton = ({ label }: { readonly label: string }) => {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Starting…" : label}
    </Button>
  );
};

export const RedoSongModal = ({
  song,
  isOpen,
  onClose,
  action,
}: {
  readonly song: AdminSongSummary;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly action: SongGenerationAction;
}) => {
  const [method, setMethod] = useState<SongGenerationMethod>("story_anchored");

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Re-illustrate ${song.title}`}
      description="This creates a separate candidate illustration set. The currently active and published images stay unchanged until you explicitly activate the candidate set."
    >
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="songId" value={song.id} />

        <FormField
          label="Illustration method"
          htmlFor={`redo-method-${song.id}`}
        >
          <GenerationMethodSelect
            id={`redo-method-${song.id}`}
            value={method}
            onChange={setMethod}
          />
        </FormField>

        {method === "story_anchored" ? (
          <FormField
            label="Story seed (optional)"
            htmlFor={`redo-story-seed-${song.id}`}
            description="Suggest the general story, setting, or recurring characters. The planner will expand it into the complete song plan."
          >
            <textarea
              id={`redo-story-seed-${song.id}`}
              name="storySeed"
              rows={4}
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
              placeholder="For example: A shy fox follows a lantern home through the same moonlit forest."
            />
          </FormField>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-stone-200 pt-4 sm:flex-row sm:justify-end dark:border-stone-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <GenerationSubmitButton label="Create candidate set" />
        </div>
      </form>
    </Modal>
  );
};

export const BulkRedoModal = ({
  songIds,
  isOpen,
  onClose,
  action,
}: {
  readonly songIds: readonly string[];
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly action: SongGenerationAction;
}) => {
  const [method, setMethod] = useState<SongGenerationMethod>("story_anchored");

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Re-illustrate ${songIds.length} selected ${songIds.length === 1 ? "song" : "songs"}`}
      description="Each song gets a separate candidate illustration set. Bulk generation uses the song lyrics without an additional story seed."
    >
      <form action={action} className="flex flex-col gap-4">
        {songIds.map((songId) => (
          <input key={songId} type="hidden" name="songIds" value={songId} />
        ))}

        <FormField
          label="Illustration method"
          htmlFor="bulk-redo-method"
          description="The same method is used for every selected song."
        >
          <GenerationMethodSelect
            id="bulk-redo-method"
            value={method}
            onChange={setMethod}
          />
        </FormField>

        <Body size="sm" className="text-stone-600 dark:text-stone-300">
          Existing published images remain live while the candidate sets are
          generated.
        </Body>

        <div className="flex flex-col-reverse gap-2 border-t border-stone-200 pt-4 sm:flex-row sm:justify-end dark:border-stone-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <GenerationSubmitButton label="Create candidate sets" />
        </div>
      </form>
    </Modal>
  );
};

export const getGenerationMethodLabel = (
  method: AdminSongSummary["activeGenerationMethod"],
): string => {
  switch (method) {
    case "legacy":
      return "Legacy";
    case "story_anchored":
      return "Story anchored";
    case "mixed":
      return "Mixed";
    case "manual":
      return "Manual/untracked";
  }
};

export const getRunMethodLabel = (method: SongGenerationMethod): string =>
  METHOD_LABELS[method];
