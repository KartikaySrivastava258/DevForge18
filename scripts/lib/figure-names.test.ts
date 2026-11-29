/**
 * Figures show the file names their lessons use (scripts/lib/figure-names.ts). Caught in v1.1.1: the PostgreSQL
 * migrations figure named 002_add_category_column.sql and the Redis cache-aside figure app.py, while the lessons
 * create 002_add_category_to_products.sql and courses.py.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { splitFrontMatter } from "./front-matter.ts";
import { loadMedia } from "./media.ts";
import { figureWords, unknownFileNames } from "./figure-names.ts";

const content = join(import.meta.dirname, "..", "..", "content");
const tracks = readdirSync(join(content, "lessons"));
const lib = loadMedia(content, new Set(tracks), []);

describe("file names in figures", () => {
  test("every file name a lesson's figures show appears in that lesson", () => {
    const problems: string[] = [];
    for (const track of tracks) {
      for (const file of readdirSync(join(content, "lessons", track))) {
        const body = splitFrontMatter(readFileSync(join(content, "lessons", track, file), "utf8"))?.body ?? "";
        for (const x of unknownFileNames(lib, body)) problems.push(`${track}/${file}: figure ${x.figure} shows ${x.name}, which the lesson never mentions`);
      }
    }
    assert.deepEqual(problems, []);
  });

  test("the check finds a wrong name in SVG text and captions, and skips request paths and product names", () => {
    const words = figureWords(lib, "postgresql/backup-migrations");
    assert.match(words, /002_add_category_to_products\.sql/);
    const body = "```diagram steps=postgresql/backup-migrations\n```\n\npg_dump -Fc -f shop.dump; migrations/001_create_categories.sql";
    assert.deepEqual(
      unknownFileNames(lib, body).map((x) => x.name),
      ["002_add_category_to_products.sql"],
    );
    assert.deepEqual(unknownFileNames(lib, "```diagram steps=nginx/reverse-proxy\n```\n"), [], "/index.html is a request path");
  });
});
