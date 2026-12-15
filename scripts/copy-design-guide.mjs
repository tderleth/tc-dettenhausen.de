import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const source = resolve("design-draft");
const target = resolve("dist", "leitfaden");

await rm(target, { force: true, recursive: true });
await mkdir(target, { recursive: true });

await cp(resolve(source, "leitfaden.html"), resolve(target, "index.html"));
await cp(
  resolve(source, "TC-Dettenhausen-Designleitfaden.pdf"),
  resolve(target, "TC-Dettenhausen-Designleitfaden.pdf"),
);
await cp(resolve(source, "assets"), resolve(target, "assets"), {
  recursive: true,
});
await cp(resolve(source, "applications"), resolve(target, "applications"), {
  recursive: true,
});
