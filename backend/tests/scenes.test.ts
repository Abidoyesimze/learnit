import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SCENE_FOR_THEME, sceneFor } from "../../frontend/lib/scenes";

const dir = (p: string) => join(__dirname, "..", "..", p);
const themes = new Set<string>();
for (const lang of ["fr", "es"]) for (let u = 1; u <= 10; u++) {
  const unit = JSON.parse(readFileSync(dir(`backend/src/content/${lang}/unit${u}.json`), "utf8"));
  for (const l of unit.lessons) themes.add(String(l.theme).toLowerCase());
}
// Themes that are about grammar or words, with no place or action to draw.
const NO_PICTURE = new Set(["opposites", "more describing words"]);

describe("lesson scenes", () => {
  it("every mapped scene has an SVG file", () => {
    for (const [theme, scene] of Object.entries(SCENE_FOR_THEME)) expect(existsSync(dir(`frontend/public/illustrations/${scene}.svg`)), `${theme} -> ${scene}`).toBe(true);
  });
  it("every lesson theme has a scene, or is listed as having none", () => {
    const missing = [...themes].filter((t) => !sceneFor(t) && !NO_PICTURE.has(t));
    expect(missing).toEqual([]);
  });
  it("does not map a theme that no lesson uses", () => {
    expect(Object.keys(SCENE_FOR_THEME).filter((t) => !themes.has(t))).toEqual([]);
  });
});
