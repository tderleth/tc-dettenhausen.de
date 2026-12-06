import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { load } from "cheerio";

const pages = [];
const base = process.env.GITHUB_ACTIONS ? "/tc-dettenhausen.de" : "";
const clean = (text) => text.replace(/\s+/g, " ").trim();

async function indexPages(directory, route = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await indexPages(path, route + entry.name + "/");
    } else if (entry.name === "index.html" && route !== "suche/") {
      const $ = load(await readFile(path, "utf8"));
      const main = $("main");
      if (!main.length) continue;

      main.find("script, style, noscript, template, [hidden]").remove();
      main.find("br").replaceWith(" ");
      const headings = main
        .find("h1, h2, h3, h4")
        .map((_, el) => clean($(el).text()))
        .get();
      main
        .find(
          "address, article, blockquote, div, dd, dt, figcaption, h1, h2, h3, h4, li, p, section, td, th",
        )
        .each((_, el) => $(el).prepend(" ").append(" "));

      pages.push({
        url: base + "/" + route,
        title: clean(
          $("title")
            .text()
            .replace(/ · TC Dettenhausen$/, ""),
        ),
        headings: headings.join(" "),
        body: clean(main.text()),
      });
    }
  }
}

await indexPages("dist");
await writeFile("dist/search-index.json", JSON.stringify(pages));
