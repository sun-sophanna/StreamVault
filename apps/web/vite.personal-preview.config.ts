import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config";

export default mergeConfig(base, defineConfig({
  build: {
    outDir: "dist-preview",
    rollupOptions: { input: "personal-preview.html" },
  },
}));
