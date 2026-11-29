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
  translationDraft: "इस पाठ का अनुवाद मशीन से किया गया है, और अभी किसी हिंदी भाषी समीक्षक ने इसकी जाँच नहीं की है। कमांड, आउटपुट और चित्र अंग्रेज़ी जैसे ही हैं; जहाँ पाठ स्पष्ट न हो, वहाँ अंग्रेज़ी पाठ ही प्रामाणिक है।",
  translationReviewed: "अनुवाद की समीक्षा {name} ने {date} को की।",
  translationStale: "यह अनुवाद बनने के बाद अंग्रेज़ी पाठ बदल गया है, इसलिए इसके कुछ हिस्से पुराने हो सकते हैं।",
  readEnglish: "मूल अंग्रेज़ी पाठ पढ़ें",
  readTranslation: "{language} में पढ़ें",
  notTranslated: "यह पाठ अभी हिंदी में उपलब्ध नहीं है, इसलिए इसे अंग्रेज़ी में दिखाया गया है।",
  translationNote: "इस अनुवाद के बारे में",
};
