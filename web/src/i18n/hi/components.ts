import type { Translation } from "../types.ts";
import type { components as en } from "../en/components.ts";

export const components: Translation<typeof en> = {
  // StepDiagram
  stepOfLabel: "चरण {step}, कुल {total} में से: ",
  stepOf: "चरण {step} / {total}",
  stepPrevious: "पिछला",
  stepNext: "अगला",
  stepPlay: "चलाएँ",
  stepPlayAgain: "फिर से चलाएँ",
  stepPause: "रोकें",

  // SelfCheck
  checkTitle: "अपनी समझ जाँचें",
  checkIntro:
    "हर प्रश्न का उत्तर दें। पाठ तभी पूरा माना जाता है जब सभी उत्तर सही हों। गलत उत्तर पर कोई संकेत नहीं दिखता, इसलिए संबंधित भाग फिर से पढ़ें और फिर से कोशिश करें।",
  checkUnanswered: "पहले सभी {total} प्रश्नों के उत्तर दें ({left} बाकी हैं)।",
  checkFailed: "आपके उत्तर जाँचे नहीं जा सके। फिर से कोशिश करें।",
  checkCorrect: "<strong>सही।</strong> {explanation}",
  checkNotQuite: "<strong>पूरी तरह सही नहीं।</strong> पाठ फिर से देखें और दोबारा चुनें।",
  checkComplete: "<strong>पाठ पूरा हुआ।</strong> अब यह आपकी प्रगति में गिना जाता है। <link>अपनी प्रगति देखें</link>",
  checkAllCorrect: "<strong>सभी सही।</strong> पूरे किए गए पाठ दर्ज करने के लिए <signin>साइन इन करें</signin> या <register>अकाउंट बनाएँ</register>।",
  checkScore: "{total} में से {correct} सही।",
  checkScoreSaved: "{total} में से {correct} सही। आपका सबसे अच्छा स्कोर सहेजा गया है।",
  checkChecking: "जाँच हो रही है…",
  checkAgain: "फिर से जाँचें",
  checkAnswers: "उत्तर जाँचें",

  // LessonNotes
  notesTitle: "मेरे नोट्स",
  notesSignIn: "इस पाठ पर निजी नोट्स रखने के लिए <link>साइन इन करें</link>।",
  noteLabel: "इस पाठ पर आपका नोट",
  noteHelp: "निजी: इसे केवल आप देख सकते हैं, आपके शिक्षक या एडमिन नहीं। यह आपके डेटा एक्सपोर्ट में शामिल होता है।",
  noteCount: "{length} / {max} अक्षर",
  noteCountSaved: "{length} / {max} अक्षर · {date} को सहेजा गया",
  noteCountUnsaved: "{length} / {max} अक्षर · अभी सहेजा नहीं गया",
  noteSavedAt: "नोट {time} पर सहेजा गया।",
  noteDeleted: "नोट हटा दिया गया।",
  noteLoadFailed: "आपका नोट लोड नहीं हो सका।",
  noteSaveFailed: "आपका नोट सहेजा नहीं जा सका। फिर से कोशिश करें।",
  noteSaving: "सहेजा जा रहा है…",
  noteSave: "नोट सहेजें",
  noteDelete: "नोट हटाएँ",

  // LessonVideos
  videosHeading: { one: "वीडियो", other: "वीडियो" },
  videoFrameTitle: "वीडियो: {title}",
  videoPlay: "वीडियो चलाएँ: {title}",
  videoPlayNote: "{duration} · प्लेयर youtube-nocookie.com से लोड होता है",
  videoMeta: "{creator} · {duration} · {captions} · एक समीक्षक ने {date} को पूरा देखा · <link>YouTube पर खोलें</link>",
  videoCaptionsHuman: "लोगों द्वारा लिखे गए कैप्शन",
  videoCaptionsAuto: "केवल स्वचालित कैप्शन",
  videoCaptionsNone: "कोई कैप्शन नहीं",
  videoShows: "<strong>वीडियो में क्या दिखाया गया है:</strong> {summary}",

  // GlossaryTips
  tipFrom: "स्रोत: {title}",
  tipGlossary: "शब्दावली",

  // SystemMap
  mapColPlan: "योजना और कोड",
  mapColBuild: "बिल्ड और डिलीवरी",
  mapColRun: "चलाना और रूटिंग",
  mapColData: "डेटा और इवेंट",
  mapColApis: "API और ऑटोमेशन",
  mapColAi: "AI और ML",
  mapColObserve: "निगरानी",
  mapDescription:
    "भूमिका के अनुसार समूहों में बँटे 18 ट्रैक का आरेख। हर तकनीक एक लिंक है; किसी एक पर फ़ोकस करने पर आरेख के पास वाले पैनल में दिखता है कि वह बाकी तकनीकों से कैसे जुड़ी है।",
  mapLabel: "18 ट्रैक आपस में कैसे जुड़े हैं",
  mapNodeLabel: "ट्रैक {number}: {title}",
  mapTrack: "ट्रैक {number}",
  mapConnectsTo: "इनसे जुड़ा है",
  mapIdleTitle: "यहाँ कुछ भी अकेले काम नहीं करता",
  mapIdleText: "किसी तकनीक पर पॉइंटर ले जाएँ या Tab से उस तक पहुँचें, ताकि दिखे कि वह किससे और क्यों जुड़ी है। मानचित्र की हर रेखा के पीछे एक व्याख्या है।",
  mapIdleHint: "किसी तकनीक का ट्रैक खोलने के लिए उसे चुनें।",
};
