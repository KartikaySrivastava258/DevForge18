import type { Translation } from "../types.ts";
import type { quiz as en } from "../en/quiz.ts";

export const quiz: Translation<typeof en> = {
  commandOutput: "कमांड और उसका आउटपुट",
  selectAll: "लागू होने वाले सभी विकल्प चुनें।",
  orderHint: "बटनों की मदद से इन्हें क्रम में लगाएँ, सबसे पहले वाला सबसे ऊपर।",
  moveUp: "\"{item}\" को ऊपर ले जाएँ",
  moveDown: "\"{item}\" को नीचे ले जाएँ",
  choose: "चुनें…",
  loading: "क्विज़ लोड हो रहा है",
  crumb: "क्विज़",
  meta: "{questions} प्रश्न · पास होने के लिए {pass}% · समीक्षा {date}",
  answerAll: "पहले सभी {total} प्रश्नों के उत्तर दें ({left} बाकी)।",
  gradeFailed: "क्विज़ की जाँच नहीं हो सकी। फिर से कोशिश करें।",
  correct: "सही।",
  notQuiteReview: "<strong>पूरी तरह सही नहीं।</strong> {lesson} दोबारा पढ़ें और फिर से कोशिश करें।",
  notQuite: "<strong>पूरी तरह सही नहीं।</strong> पाठ दोबारा पढ़ें और फिर से कोशिश करें।",
  resultPassed: "{total} में से {correct} सही ({score}%) — पास।",
  resultNotPassed: "{total} में से {correct} सही ({score}%) — अभी पास नहीं।",
  savedPassed: "सीखने के पथों पर यह ट्रैक अब छोड़ने योग्य दिखता है।",
  savedNotPassed: "आपका प्रयास सहेज लिया गया है; ऊपर लिंक किए गए पाठ दोबारा पढ़ें और फिर से कोशिश करें।",
  signInToSave: "अपना परिणाम सहेजने के लिए <signin>साइन इन करें</signin>।",
  left: "{left} प्रश्न बाकी हैं।",
  grading: "जाँच हो रही है…",
  gradeAgain: "फिर से जाँचें",
  grade: "मेरे उत्तर जाँचें",
};
