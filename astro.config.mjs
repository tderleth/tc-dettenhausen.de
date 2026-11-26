import { defineConfig } from "astro/config";
export default defineConfig({
  output: "static",
  site: "https://tderleth.github.io",
  base: process.env.GITHUB_ACTIONS ? "/tc-dettenhausen.de" : "/",
});
