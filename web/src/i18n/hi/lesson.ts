import type { Translation } from "../types.ts";
import type { lesson as en } from "../en/lesson.ts";

export const lesson: Translation<typeof en> = {
  loading: "पाठ लोड हो रहा है",
  contents: "पाठ की विषय-सूची",
  inThisLesson: "इस पाठ में",
  checkUnderstanding: "अपनी समझ जाँचें",
  reviewed: "समीक्षा: {date}",
  cheatSheet: "चीट शीट",
  verifiedExecuted: "कमांड चलाकर जाँचा गया।",
  verifiedPending: "स्वचालित जाँच अभी बाकी है।",
  verifiedDocs: "आधिकारिक दस्तावेज़ीकरण से मिलान किया गया।",
  objectives: "अंत तक आप ये कर पाएँगे",
  resources: "संसाधन",
  navigation: "पाठ नेविगेशन",
  previous: "पिछला पाठ",
  backToTrack: "ट्रैक पर वापस जाएँ",
  next: "अगला पाठ",
  endOfLessons: "प्रकाशित पाठ यहीं समाप्त होते हैं",
  fullCurriculum: "पूरा पाठ्यक्रम देखें",
};
