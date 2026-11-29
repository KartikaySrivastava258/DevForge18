import type { Translation } from "../types.ts";
import type { dashboard as en } from "../en/dashboard.ts";

export const dashboard: Translation<typeof en> = {
  title: "मेरी प्रगति",
  signedInAs: "आपने {name} के रूप में साइन इन किया है। कोई पाठ तभी पूरा माना जाता है, जब आप उसकी स्वयं जाँच में सफल हो जाते हैं।",
  statCompleted: "पाठ पूरे हुए",
  statInProgress: "जारी हैं",
  statPublished: "अब तक प्रकाशित",
  recentActivity: "हाल की गतिविधि",
  nothingYet: "अभी कुछ नहीं है। शुरू करने के लिए कोई पाठ खोलें, जैसे {lesson}।",
  completedOn: "{date} को पूरा किया",
  inProgress: "जारी है",
  tracksWithLessons: "पाठों वाले ट्रैक",
  trackProgress: "{track} में प्रगति",
  tracksAppear: "किसी ट्रैक का पहला पाठ प्रकाशित होते ही वह ट्रैक यहाँ दिखने लगता है।",
  savedForLater: "बाद के लिए सहेजा गया",
  savedEmpty: "किसी भी ट्रैक, पाठ या पथ को यहाँ रखने के लिए उस पर “सहेजें” का इस्तेमाल करें।",
  noLongerAvailable: "{id} (अब उपलब्ध नहीं है)",
  typeTrack: "ट्रैक",
  typeLesson: "पाठ",
  typePath: "पथ",
  myNotes: "मेरे नोट्स",
  notesEmpty: "किसी पाठ के नीचे लिखे गए आपके नोट्स यहाँ दिखते हैं। इन्हें केवल आप देख सकते हैं।",
};
