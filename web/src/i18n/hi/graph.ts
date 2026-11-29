import type { Translation } from "../types.ts";
import type { graph as en } from "../en/graph.ts";

export const graph: Translation<typeof en> = {
  title: "टूल आपस में कैसे जुड़े हैं",
  loading: "संबंधों का ग्राफ़ लोड हो रहा है",
  lede: "हर रेखा ऐसे दो टूल को जोड़ती है जिनका उपयोग साथ में होता है। {total} कनेक्शनों में से {withGuide} के लिए इंटीग्रेशन गाइड है, जिसके पाठों में दोनों टूल का अभ्यास होता है — ये ठोस रेखाएँ हैं।",
  highlightPath: "कोई सीखने का पथ हाइलाइट करें",
  showOne: "किसी एक टूल के कनेक्शन दिखाएँ",
  allTools: "सभी टूल",
  diagramLabel: "टूल आपस में कैसे जुड़े हैं, इसका आरेख",
  diagramDescription: "{nodes} टूल एक वृत्त में रखे गए हैं और संबंधित टूल के बीच {edges} रेखाएँ हैं। यही जानकारी चित्र के नीचे दी गई सूची में भी है।",
  pair: "{a} और {b}",
  allConnections: "सभी कनेक्शन",
  colTools: "टूल",
  colWhy: "इनका उपयोग साथ में क्यों होता है",
  colGuide: "इंटीग्रेशन गाइड",
  notYet: "अभी नहीं",

  loadingIntegration: "इंटीग्रेशन लोड हो रहा है",
  integrationMeta: "{from} → {to} · {date} को समीक्षा की गई",
  flowLabel: "इनके बीच क्या आता-जाता है:",
  steps: "सब कुछ एक साथ कैसे जुड़ता है",
  pitfalls: "आम गलतियाँ",
  practise: "इसका अभ्यास करें",
  kindLesson: "पाठ: {title}",
  kindLab: "लैब: {title}",
  kindProject: "मिनी-प्रोजेक्ट: {title}",
};
