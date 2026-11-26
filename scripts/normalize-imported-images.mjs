import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

// Normalize only the generated image snapshot, never the club originals.
const dir = new URL("../public/club-images/", import.meta.url);
const data = new URL("../src/data/club-pages.json", import.meta.url);
let json = await readFile(data, "utf8");
for (const name of await readdir(dir)) {
  if (!/^[a-f0-9]{20}$/.test(name)) continue;
  const oldPath = new URL(name, dir);
  const bytes = await readFile(oldPath);
  const ext =
    bytes[0] === 0xff && bytes[1] === 0xd8
      ? "jpg"
      : bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        ? "png"
        : bytes.subarray(0, 4).toString() === "RIFF" &&
            bytes.subarray(8, 12).toString() === "WEBP"
          ? "webp"
          : bytes.subarray(0, 3).toString() === "GIF"
            ? "gif"
            : null;
  if (!ext) {
    console.warn(`Unknown format: ${name}`);
    continue;
  }
  const newName = `${name}.${ext}`;
  await rename(oldPath, new URL(newName, dir));
  json = json.replaceAll(`/club-images/${name}`, `/club-images/${newName}`);
  if (ext === "jpg" || ext === "png") {
    try {
      execFileSync(
        "sips",
        ["--resampleHeightWidthMax", "1600", new URL(newName, dir).pathname],
        { stdio: "ignore" },
      );
    } catch {
      console.warn(`Could not resize ${newName}`);
    }
  }
}
await writeFile(data, json);
