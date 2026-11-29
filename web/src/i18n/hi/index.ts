/** Hindi interface messages. Loaded with import() only when Hindi is chosen (web/src/lib/i18n.tsx). */
import type { TranslatedCatalogue, TranslationStatus } from "../types.ts";
import { common } from "./common.ts";
import { home } from "./home.ts";
import { tracks } from "./tracks.ts";
import { track } from "./track.ts";
import { lesson } from "./lesson.ts";
import { lab } from "./lab.ts";
import { quiz } from "./quiz.ts";
import { project } from "./project.ts";
import { capstone } from "./capstone.ts";
import { architecture } from "./architecture.ts";
import { graph } from "./graph.ts";
import { paths } from "./paths.ts";
import { search } from "./search.ts";
import { glossary } from "./glossary.ts";
import { cheatSheet } from "./cheatSheet.ts";
import { auth } from "./auth.ts";
import { dashboard } from "./dashboard.ts";
import { coursework } from "./coursework.ts";
import { admin } from "./admin.ts";
import { editor } from "./editor.ts";
import { playground } from "./playground.ts";
import { simulation } from "./simulation.ts";
import { sims } from "./sims.ts";
import { components } from "./components.ts";

export { serverMessages } from "./server-messages.ts";

export const hi: TranslatedCatalogue = { common, home, tracks, track, lesson, lab, quiz, project, capstone, architecture, graph, paths, search, glossary, cheatSheet, auth, dashboard, coursework, admin, editor, playground, simulation, sims, components };

/** Machine-drafted; a Hindi-speaking reviewer changes this when they have checked every message (docs/translations.md). */
export const status: TranslationStatus = { status: "machine-draft", reviewedBy: null, reviewedOn: null };
