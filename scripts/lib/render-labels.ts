/**
 * Interface words that the build writes into lesson HTML (copy buttons, figure and simulation chrome). A
 * translated lesson is rendered with its language's labels, so the whole article speaks one language.
 */
export interface RenderLabels {
  lang: "en" | "hi";
  copy: string;
  expectedOutput: string;
  opensInNewTab: string;
  figureScroll: string;
  allSteps: (n: number) => string;
  openSimulation: string;
  credit: string;
}

export const ENGLISH_LABELS: RenderLabels = {
  lang: "en",
  copy: "Copy",
  expectedOutput: "Expected output",
  opensInNewTab: " (opens in a new tab)",
  figureScroll: "Figure; scroll sideways if it is cut off",
  allSteps: (n) => `All ${n} steps as text`,
  openSimulation: "Open the simulation:",
  credit: "Credit:",
};

/** Machine-drafted like the rest of the Hindi text (docs/translations.md); the same words as web/src/i18n/hi. */
export const HINDI_LABELS: RenderLabels = {
  lang: "hi",
  copy: "कॉपी करें",
  expectedOutput: "अपेक्षित आउटपुट",
  opensInNewTab: " (नए टैब में खुलता है)",
  figureScroll: "चित्र; अगर यह कटा हुआ दिखे तो बगल में स्क्रॉल करें",
  allSteps: (n) => `सभी ${n} चरण टेक्स्ट के रूप में`,
  openSimulation: "सिमुलेशन खोलें:",
  credit: "श्रेय:",
};
