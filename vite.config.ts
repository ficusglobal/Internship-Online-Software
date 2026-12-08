import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({ 
  plugins: [react()],
  build: {
    // The logo is embedded in the built code, so it never depends on an image file being uploaded to the server.
    // Every other file follows Vite's default size limit.
    assetsInlineLimit: (file) => (file.endsWith("ficus_logo_small.png") ? true : undefined),
  },
  server: {
    historyApiFallback: true,
  }
});
