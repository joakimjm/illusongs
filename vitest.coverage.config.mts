import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "jsdom",
    include: [
      "src/features/songs/song-generation-prompts.test.ts",
      "src/features/songs/song-visual-plan.test.ts",
    ],
    coverage: {
      provider: "v8",
      include: [
        "src/features/songs/song-generation-prompts.ts",
        "src/features/songs/song-visual-plan.ts",
      ],
      thresholds: {
        perFile: true,
        lines: 90,
        functions: 90,
        statements: 90,
        branches: 90,
      },
    },
  },
});
