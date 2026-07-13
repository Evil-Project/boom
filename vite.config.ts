import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor",
              test: /node_modules[\\/]/,
              tags: ["$initial"],
              entriesAware: true,
              priority: 10
            }
          ]
        }
      }
    }
  },
  server: {
    port: 5173
  }
});
