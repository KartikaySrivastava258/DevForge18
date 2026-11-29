import type { Translation } from "../types.ts";
import type { cheatSheet as en } from "../en/cheatSheet.ts";

export const cheatSheet: Translation<typeof en> = {
  title: "चीट शीट",
  titleWith: "चीट शीट: {title}",
  noteFailed: "आपका नोट लोड नहीं हो सका।",
  loading: "चीट शीट लोड हो रही है",
  kicker: "DevForge 18 · {track} · चीट शीट",
  generated: "पाठ से तैयार की गई (संस्करण {version}, समीक्षा {date})। पूरा पाठ: {link}",
  print: "प्रिंट करें या PDF के रूप में सहेजें",
  includeNote: "मेरा नोट शामिल करें (निजी: केवल यहीं दिखाया और प्रिंट किया जाता है)",
  idea: "मूल विचार",
  objectives: "आपको ये कर पाना चाहिए",
  commands: "पाठ की कमांड",
  kindShell: "शेल",
  noCommands: "इस पाठ में चलाने के लिए कोई कमांड नहीं है।",
  noCommandsDocs: "इस पाठ में चलाने के लिए कोई कमांड नहीं है (इसका मिलान आधिकारिक दस्तावेज़ीकरण से किया जाता है)।",
  order: "उसी क्रम में, जिसमें पाठ इन्हें चलाता है।",
  orderOmitted: "उसी क्रम में, जिसमें पाठ इन्हें चलाता है; सेटअप और सहायक {count} पंक्तियाँ छोड़ दी गई हैं (पाठ देखें)।",
  mistakes: "आम गलतियाँ",
  terms: "शब्द",
  myNote: "मेरा नोट",
  loadingNote: "आपका नोट लोड हो रहा है…",
  noNote: "इस पाठ पर अभी आपका कोई नोट नहीं है। <write>पाठ में एक नोट लिखें।</write>",
};
