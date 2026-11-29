import type { Translation } from "../types.ts";
import type { paths as en } from "../en/paths.ts";

export const paths: Translation<typeof en> = {
  title: "सीखने के पथ",
  lede: "किसी खास लक्ष्य के लिए ट्रैकों से होकर चुने गए रास्ते। आपको सभी 18 ट्रैक की ज़रूरत नहीं है; वह पथ चुनें जो आपके बनाने के लक्ष्य से मेल खाता हो।",
  loading: "पथ लोड हो रहे हैं",
  routeLabel: "क्रम से ट्रैक",
  totalHours: "कुल {hours}; यह अनुमान पहले के अनुभव के अनुसार बदलता है",
  loadingPath: "पथ लोड हो रहा है",
  whoFor: "यह किसके लिए है",
  tracks: "ट्रैक",
  estimatedTime: "अनुमानित समय",
  route: "रास्ता",
  lessonCount: { one: "{count} पाठ", other: "{count} पाठ" },
  outlineOnly: "केवल रूपरेखा",
  skippedByQuiz: "<tag>क्विज़ से छोड़ा गया</tag> सर्वश्रेष्ठ स्कोर {score}% — <review>फिर भी ट्रैक देखें</review>",
  takeQuiz: "पहले से जानते हैं? आगे बढ़ने के लिए <quiz>{track} क्विज़ दें</quiz>।",
  beforeStart: "शुरू करने से पहले",
  alreadyKnow: "अगर आप इसमें से कुछ पहले से जानते हैं",
  capstone: "कैपस्टोन",
  planned: "नियोजित",
  lastReviewed: "पथ की अंतिम समीक्षा: {date}।",
};
