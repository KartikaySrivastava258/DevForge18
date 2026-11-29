import type { Translation } from "../types.ts";
import type { search as en } from "../en/search.ts";

export const search: Translation<typeof en> = {
  typeTrack: "ट्रैक",
  typePath: "सीखने का पथ",
  typeLesson: "पाठ",
  typeTopic: "पाठ्यक्रम का विषय",
  title: "खोज",
  titleQuery: "खोज: {query}",
  intro: "ट्रैक, पाठ्यक्रम के विषय, पाठ और सीखने के पथ खोजें। k8s, pg और otel जैसे संक्षिप्त रूप भी काम करते हैं।",
  loading: "खोज जारी है",
  noResults: "“{query}” के लिए कोई परिणाम नहीं",
  noResultsHint: "कोई छोटा शब्द या किसी तकनीक का नाम आज़माएँ, या <tracks>सभी ट्रैक देखें</tracks>।",
  resultCount: { one: "“{query}” के लिए {count} परिणाम", other: "“{query}” के लिए {count} परिणाम" },
};
