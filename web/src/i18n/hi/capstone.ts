import type { Translation } from "../types.ts";
import type { capstone as en } from "../en/capstone.ts";

export const capstone: Translation<typeof en> = {
  pageTitle: "कैपस्टोन प्रोजेक्ट",
  loadingList: "कैपस्टोन लोड हो रहे हैं",
  lede: "बड़े टीम प्रोजेक्ट, जो कई ट्रैक को मिलाकर एक काम करता हुआ सिस्टम बनाते हैं, एक-एक माइलस्टोन करके।",
  projectTitle: "प्रोजेक्ट {letter} — {title}",
  listMeta: "{level} · लगभग {hours} घंटे · {count} ट्रैक",
  loading: "कैपस्टोन लोड हो रहा है",
  crumb: "प्रोजेक्ट {letter}",
  meta: "कैपस्टोन · {level} · लगभग {hours} घंटे · {date} को समीक्षा की गई",
  tracks: "ट्रैक: {tracks}",
  tracksAndPaths: "ट्रैक: {tracks} · इन पथों का कैपस्टोन: {paths}",
  architecture: "लक्षित आर्किटेक्चर",
  milestones: "माइलस्टोन",
  deliverables: "डिलिवरेबल",
  doneWhen: "पूरा तब, जब",
  buildsOn: "इन पर आधारित",
};
