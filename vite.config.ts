import { defineConfig } from "vite";
// Server configuration and credentials never belong to the static client build.
export default defineConfig({ envDir: false });
