/** Sections of a lesson body that the build and the reports look at. */

/** The body of the "## <title>" section, up to the next "## " heading outside code fences ("" if absent). */
export function sectionText(body: string, title: string): string {
  const lines = body.split("\n");
  let inFence = false;
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (/^(```|~~~)/.test(line)) inFence = !inFence;
    if (inFence) continue;
    if (/^## /.test(line)) {
      if (start >= 0) return lines.slice(start, i).join("\n");
      if (line.slice(3).trim().startsWith(title)) start = i + 1;
    }
  }
  return start >= 0 ? lines.slice(start).join("\n") : "";
}

/** The "## How it works" section of a lesson body, up to the next "## " heading outside code fences. */
export function howItWorks(body: string): string {
  return sectionText(body, "How it works");
}
