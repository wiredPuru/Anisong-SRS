import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Nuxt's own alias, which code in app/ must use for shared/.
  resolve: { alias: { "#shared": fileURLToPath(new URL("./shared", import.meta.url)) } },
  test: { setupFiles: ["./vitest.setup.ts"] },
});
