import type { Translation } from "../types.ts";
import type { glossary as en } from "../en/glossary.ts";

export const glossary: Translation<typeof en> = {
  title: "शब्दावली",
  lead: "पाठों में इस्तेमाल हुए शब्दों की छोटी परिभाषाएँ। हर परिभाषा उसी पाठ की बात दोहराती है जिससे वह ली गई है, इसलिए शब्द को संदर्भ में देखने के लिए लिंक खोलें। पाठों में किसी शब्द का पहला उपयोग एक बटन होता है, जो उसकी परिभाषा दिखाता है।",
  loading: "शब्दावली लोड हो रही है",
  filter: "शब्द फ़िल्टर करें",
  count: "{count} शब्द",
  countFiltered: "{total} में से {shown} शब्द",
  alsoWritten: "इस तरह भी लिखा जाता है: {aliases}।",
  fromLesson: "पाठ “{title}” से",
};
