import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    // Matches the "@/*" path alias in tsconfig, so tests import modules by the
    // same specifier the application uses.
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Payload's own alias, used by anything that calls getPayload(). Next
      // supplies it from tsconfig paths; vitest needs it spelled out.
      "@payload-config": fileURLToPath(new URL("./src/payload.config.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // .tsx too: the server renderer is a component, and the way to test that
    // it survives a malformed node graph is to render one.
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // The integration suite boots Payload and pushes a schema into a scratch
    // SQLite file; that is slower than the default allowance.
    testTimeout: 60_000,
    hookTimeout: 120_000,
    // Payload holds module-level state and a database handle, so suites must
    // not share a process.
    fileParallelism: false,
  },
});
