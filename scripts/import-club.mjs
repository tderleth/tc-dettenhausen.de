import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as cheerio from "cheerio";

// One-time, reviewable snapshot of publicly available club content.
const pages = [
  ["startseite-original", "Startseite", "/Startseite/"],
  ["verein", "Unser Verein", "/Unser-Verein/"],
  ["vorstand", "Vorstand", "/Unser-Verein/Vorstand/"],
  ["clubheim", "Clubheim", "/Unser-Verein/Clubheim/"],
  ["sponsoren", "Sponsoren & Partner", "/sponsoren-und-partner/"],
  ["vereinsmagazin", "Vereinsmagazin", "/Unser-Verein/Vereinsmagazin/"],
  ["mannschaften", "Mannschaften", "/Mannschaften/"],
  ["kids-cup", "Kids Cup", "/Mannschaften/Kids-Cup/"],
  ["damen-60", "Damen 60", "/Mannschaften/Damen-60/"],
  ["spielen-trainieren", "Spielen & Trainieren", "/spielen-und-trainieren/"],
  ["tennisanlage", "Tennisanlage", "/Spielen-Trainieren/Tennisanlage/"],
  ["halle", "Tennishalle", "/Spielen-Trainieren/Halle/"],
  ["trainerteam", "Trainerteam", "/trainerteam/"],
  ["jugend", "Jugend", "/Spielen-Trainieren/Jugend/"],
  [
    "beitraege",
    "Mitgliedschaft & Beiträge",
    "/Spielen-Trainieren/Mitgliedschaft/",
  ],
  ["termine", "Termine", "/Startseite/Termine/"],
  ["news", "News", "/Startseite/News/"],
  ["bankverbindung", "Bankverbindung", "/Kontakt/Bankverbindung/"],
  ["anfahrt", "Anfahrt & Lage", "/Kontakt/Anfahrt-Lage/"],
  ["kontaktformular", "Kontaktformular", "/Kontakt/Kontaktformular/"],
];
const dataUrl = new URL("../src/data/club-pages.json", import.meta.url);
const previous = JSON.parse(await readFile(dataUrl, "utf8"));
const result = [...previous];
const imageJobs = new Map();
const assetDir = new URL("../public/club-images/", import.meta.url);
await mkdir(assetDir, { recursive: true });
function imagePath(source, base) {
  if (!source || source.startsWith("data:")) return null;
  const url = new URL(source, base);
  if (url.hostname !== "www.tc-dettenhausen.de") return null;
  const hash = createHash("sha256").update(url.href).digest("hex").slice(0, 20);
  const extension =
    url.pathname.match(/\.(jpe?g|png|webp|gif)(?:\/|$)/i)?.[1]?.toLowerCase() ||
    "jpg";
  const path = `/club-images/${hash}.${extension === "jpeg" ? "jpg" : extension}`;
  imageJobs.set(path, url.href);
  return path;
}
const localPaths = new Map(
  pages.map(([slug, , path]) => [path.toLowerCase(), `/${slug}/`]),
);
localPaths.set("/startseite/", "/");
localPaths.set("/kontakt/", "/kontakt/");
for (const [slug, title, path] of pages) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(slug))
    continue;
  const url = `http://www.tc-dettenhausen.de${path}`;
  let best = "";
  let bestScore = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const candidate = await response.text();
    const content = cheerio.load(candidate)("#content_main");
    const score =
      content.text().trim().length + content.find("img").length * 100;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  const $ = cheerio.load(best);
  const main = $("#content_main");
  if (!main.length) throw new Error(`No main content: ${url}`);
  main
    .find("script,style,iframe,form,button,input,select,textarea,video,audio")
    .remove();
  main.find("picture").each((_, el) => {
    const img = $(el).find("img").first();
    if (img.length) $(el).replaceWith(img);
    else $(el).remove();
  });
  main.find("svg").remove();
  main.find("*").each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    const href = tag === "a" ? $(el).attr("href") : undefined;
    const alt = tag === "img" ? $(el).attr("alt") || "" : undefined;
    const source =
      tag === "img"
        ? $(el).attr("data-uro-original") || $(el).attr("src")
        : undefined;
    const span =
      tag === "td" || tag === "th"
        ? { colspan: $(el).attr("colspan"), rowspan: $(el).attr("rowspan") }
        : {};
    for (const attr of Object.keys(el.attribs || {})) $(el).removeAttr(attr);
    if (tag === "img") {
      const path = imagePath(source, url);
      if (!path) {
        $(el).replaceWith(
          '<span class="source-image-placeholder">Bild nicht verfügbar</span>',
        );
        return;
      }
      $(el).attr({ src: path, alt, loading: "lazy", decoding: "async" });
    }
    for (const [name, value] of Object.entries(span))
      if (value && /^\d+$/.test(value)) $(el).attr(name, value);
    if (href && !href.startsWith("javascript:") && !href.startsWith("#")) {
      const target = new URL(href, url);
      const cleanPath = target.pathname.replace(/index\.php\/?$/i, "");
      const local =
        target.hostname === "www.tc-dettenhausen.de" &&
        localPaths.get(cleanPath.toLowerCase());
      $(el).attr("href", local ? local + target.hash : target.href);
    }
  });
  const html = main.html()?.trim() || "";
  const entry = {
    slug,
    title,
    source: url,
    html,
  };
  const index = result.findIndex((item) => item.slug === slug);
  if (index < 0) result.push(entry);
  else result[index] = entry;
  console.log(`${title}: ${entry.html.length} characters`);
}
let failures = 0;
const entries = [...imageJobs];
for (let i = 0; i < entries.length; i += 8) {
  await Promise.all(
    entries.slice(i, i + 8).map(async ([path, url]) => {
      try {
        const response = await fetch(url);
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("image/")
        )
          throw new Error(`HTTP ${response.status}`);
        await writeFile(
          new URL(path.split("/").pop(), assetDir),
          Buffer.from(await response.arrayBuffer()),
        );
      } catch (error) {
        failures++;
        console.error(`Bild nicht geladen: ${url}: ${error.message}`);
      }
    }),
  );
}
console.log(
  `Images: ${entries.length - failures}/${entries.length} downloaded`,
);
await writeFile(dataUrl, JSON.stringify(result, null, 2) + "\n");
