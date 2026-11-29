import type { Translation } from "../types.ts";
import type { tracks as en } from "../en/tracks.ts";

export const tracks: Translation<typeof en> = {
  title: "तकनीकी ट्रैक",
  lede: "अठारह ट्रैक, जिन्हें इस आधार पर समूहों में रखा गया है कि वे किसी सिस्टम में कौन-सा काम करते हैं। हर ट्रैक सरल व्याख्या से शुरू होकर प्रोडक्शन में अपनाए जाने वाले तरीकों तक ले जाता है।",
  linkGraph: "देखें कि टूल आपस में कैसे जुड़ते हैं",
  linkArchitectures: "संदर्भ आर्किटेक्चर",
  linkCapstones: "इन्हें जोड़ने वाले कैपस्टोन प्रोजेक्ट",
  filterGroup: "ट्रैक फ़िल्टर करें",
  filterLabel: "नाम या उद्देश्य से ट्रैक फ़िल्टर करें",
  filterPlaceholder: "नाम या उद्देश्य से फ़िल्टर करें",
  levelLabel: "आरंभिक स्तर",
  anyLevel: "कोई भी आरंभिक स्तर",
  startsBeginner: "शुरुआती स्तर से शुरू",
  startsIntermediate: "मध्यम स्तर से शुरू",
  categoryLabel: "श्रेणी",
  allCategories: "सभी श्रेणियाँ",
  loading: "ट्रैक लोड हो रहे हैं",
  showing: "{total} में से {shown} ट्रैक दिखाए जा रहे हैं",
  noMatch: "इन फ़िल्टर से कोई ट्रैक मेल नहीं खाता",
  clearFilters: "फ़िल्टर हटाएँ",
  lessonCount: { one: "{count} पाठ", other: "{count} पाठ" },
};
