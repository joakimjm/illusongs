"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/button";
import { FormField } from "@/components/form/field";
import { Body } from "@/components/typography";

export type SongDraftFormState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

type SongDraftFormProps = {
  action: (
    state: SongDraftFormState,
    formData: FormData,
  ) => Promise<SongDraftFormState>;
};

const INITIAL_STATE: SongDraftFormState = {
  status: "idle",
  message: null,
};

type GenerationMethod = "legacy" | "story_anchored";

const SubmitButton = ({ children }: { children: React.ReactNode }) => {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Working…" : children}
    </Button>
  );
};

const Message = ({ state }: { state: SongDraftFormState }) => {
  if (state.status === "idle" || !state.message) {
    return null;
  }

  const color =
    state.status === "error"
      ? "text-rose-600 dark:text-rose-400"
      : "text-emerald-600 dark:text-emerald-400";
  return <Body className={`text-sm ${color}`}>{state.message}</Body>;
};

const SongDraftForm = ({ action }: SongDraftFormProps) => {
  const [state, formAction] = useActionState(action, INITIAL_STATE);
  const [generationMethod, setGenerationMethod] =
    useState<GenerationMethod>("legacy");

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormField label="Song title" htmlFor="title">
        <input
          id="title"
          name="title"
          type="text"
          required
          className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
          placeholder="Enter a working title"
        />
      </FormField>

      <FormField
        label="Verses"
        htmlFor="verses"
        description="Separate verses with a blank line. Each verse will queue an illustration job."
      >
        <textarea
          id="verses"
          name="verses"
          rows={8}
          required
          className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
          placeholder={`Verse one\nAnother line\n\nVerse two`}
        />
      </FormField>

      <FormField
        label="Tags (optional)"
        htmlFor="tags"
        description="Comma separated. Tags are stored in lowercase."
      >
        <input
          id="tags"
          name="tags"
          type="text"
          placeholder="dreamy, lullaby, forest"
          className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
        />
      </FormField>

      <FormField
        label="Illustration method"
        htmlFor="generation-method"
        description="Legacy preserves the current workflow. Story anchored first develops a shared story and recurring character references for the whole song."
      >
        <select
          id="generation-method"
          name="generationMethod"
          value={generationMethod}
          onChange={(event) => {
            const nextMethod = event.target.value;
            if (nextMethod === "legacy" || nextMethod === "story_anchored") {
              setGenerationMethod(nextMethod);
            }
          }}
          className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
        >
          <option value="legacy">Legacy</option>
          <option value="story_anchored">Story anchored</option>
        </select>
      </FormField>

      {generationMethod === "story_anchored" ? (
        <FormField
          label="Story seed (optional)"
          htmlFor="story-seed"
          description="Suggest the general story, setting, or characters. The planner will elaborate it into a complete visual plan."
        >
          <textarea
            id="story-seed"
            name="storySeed"
            rows={3}
            className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm shadow-sm transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-100"
            placeholder="For example: Follow the same shy fox as it finds its way home through a moonlit forest."
          />
        </FormField>
      ) : null}

      <div className="flex items-center justify-between gap-4">
        <SubmitButton>Create song draft</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
};

export default SongDraftForm;
