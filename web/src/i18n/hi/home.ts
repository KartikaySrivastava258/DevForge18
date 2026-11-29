import type { Translation } from "../types.ts";
import type { home as en } from "../en/home.ts";

export const home: Translation<typeof en> = {
  heroLine1: "टूल सीखें।",
  heroLine2: "सिस्टम समझें।",
  heroLine3: "इंजीनियर की तरह बनाएँ।",
  heroIntro:
    "उद्योग की अठारह तकनीकें, उसी तरह सिखाई गई हैं जैसे उनका इस्तेमाल होता है: एक ही सिस्टम के हिस्सों के रूप में। सरल भाषा की व्याख्या से शुरू करें, देखें कि हर टूल बाकी टूल से कैसे जुड़ता है, फिर अभ्यास करें।",
  factTracks: "तकनीकी ट्रैक",
  factPaths: "सीखने के पथ",
  factLessons: { one: "प्रकाशित पाठ", other: "प्रकाशित पाठ" },
  phasesNote: "DevForge चरणबद्ध तरीके से बनाया जा रहा है। हर ट्रैक के पूरे पाठ्यक्रम की रूपरेखा उपलब्ध है; पाठ, लैब और प्रोजेक्ट समीक्षा में पास होने पर प्रकाशित किए जाते हैं।",
  continueLearning: "<strong>जहाँ छोड़ा था, वहीं से जारी रखें:</strong> {lesson}",
  mapTitle: "18 ट्रैक आपस में कैसे जुड़ते हैं",
  browseCatalogue: "कैटलॉग देखें",
  loadingMap: "सिस्टम मैप लोड हो रहा है",
  pathsTitle: "सीखने का पथ चुनें",
  allPaths: "सभी पथ",
  pathSummary: "{tracks} ट्रैक, लगभग {min}–{max} घंटे",
};
