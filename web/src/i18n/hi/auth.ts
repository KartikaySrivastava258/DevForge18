import type { Translation } from "../types.ts";
import type { auth as en } from "../en/auth.ts";

export const auth: Translation<typeof en> = {
  signInFailed: "साइन इन नहीं हो सका। फिर से कोशिश करें।",
  signInLede: "जहाँ छोड़ा था, वहीं से आगे बढ़ें और अपनी प्रगति सुरक्षित रखें।",
  email: "ईमेल",
  password: "पासवर्ड",
  signingIn: "साइन इन हो रहा है…",
  newHere: "यहाँ नए हैं? <link>अकाउंट बनाएँ</link>",
  createAccountTitle: "अकाउंट बनाएँ",
  registerFailed: "अकाउंट नहीं बन सका। फिर से कोशिश करें।",
  registerLede: "पूरे किए गए पाठ और बुकमार्क सहेजें। आपकी प्रगति केवल आप देख सकते हैं।",
  signInInstead: "इसके बजाय साइन इन करें",
  name: "नाम",
  passwordHint: "कम से कम 10 अक्षर। आपस में असंबंधित शब्दों से बना कोई छोटा वाक्यांश अच्छा रहता है।",
  creatingAccount: "अकाउंट बन रहा है…",
  createAccount: "अकाउंट बनाएँ",
  haveAccount: "क्या आपके पास पहले से अकाउंट है? <link>साइन इन करें</link>",
};
