import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Astro prefixes its own assets. Prefix root-relative content links and photos
// when this project is built for its GitHub Pages subdirectory.
if (process.env.GITHUB_ACTIONS) {
  const base = "/tc-dettenhausen.de";
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.name.endsWith(".html")) {
        const html = await readFile(path, "utf8");
        const result = html.replace(/\b(href|src)="\/(?!\/)([^"]*)"/g, (match, attr, target) => {
          if (target === base.slice(1) || target.startsWith(`${base.slice(1)}/`)) return match;
          return `${attr}="${base}/${target}"`;
        });
        if (result !== html) await writeFile(path, result);
      }
    }
  }
  await visit("dist");
}
