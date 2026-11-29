/**
 * Hindi for the messages DevForge's API sends (server/src). The key is the English message exactly as the server
 * writes it, with {0}, {1}… where the server inserts a value; the value is the Hindi, using the same {n}.
 * scripts/lib/i18n.test.ts checks that every message the server can send is here.
 *
 * An exact message wins over a pattern, and patterns are tried in the order written here. Where a template's
 * variable is an English word that cannot stand inside a Hindi sentence ("{0} not found.", the GitHub step of the
 * content editor), the messages the server really produces are listed as well, before the template.
 */

/** The steps of the content editor's GitHub calls (server/src/routes/cms.ts), as Hindi oblique infinitives. */
const GITHUB_STEPS: Readonly<Record<string, string>> = {
  "list the content files": "सामग्री फ़ाइलों की सूची लाने",
  "read the repository": "रिपॉज़िटरी पढ़ने",
  "read the file": "फ़ाइल पढ़ने",
  "read the default branch": "डिफ़ॉल्ट ब्रांच पढ़ने",
  "read the current file": "मौजूदा फ़ाइल पढ़ने",
  "create a branch": "ब्रांच बनाने",
  "commit the file": "फ़ाइल कमिट करने",
  "open the pull request": "पुल रिक्वेस्ट खोलने",
};
/** Steps after the branch was created: the server then adds where the branch was left. */
const STEPS_AFTER_BRANCH = new Set(["commit the file", "open the pull request"]);

function githubMessages(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [step, hi] of Object.entries(GITHUB_STEPS)) {
    const pairs: [string, string, number][] = [
      [`Could not reach GitHub to ${step}. Try again in a minute.`, `${hi} के लिए GitHub से संपर्क नहीं हो सका। एक मिनट बाद फिर से कोशिश करें।`, 0],
      [
        `GitHub rejected the server's token while trying to ${step}. An administrator must renew GITHUB_TOKEN.`,
        `${hi} की कोशिश में GitHub ने सर्वर का टोकन अस्वीकार कर दिया। किसी एडमिन को GITHUB_TOKEN नवीनीकृत करना होगा।`,
        0,
      ],
      [
        `GitHub refused to ${step} ({0}: {1}). Check that GITHUB_REPOSITORY is right and the token has Contents and Pull requests write access.`,
        `GitHub ने ${hi} से इनकार कर दिया ({0}: {1})। जाँचें कि GITHUB_REPOSITORY सही है और टोकन को Contents और Pull requests पर लिखने की अनुमति है।`,
        2,
      ],
      [`GitHub could not ${step} ({0}: {1}).`, `GitHub ${hi} में विफल रहा ({0}: {1})।`, 2],
    ];
    for (const [en, hiText, slots] of pairs) {
      if (STEPS_AFTER_BRANCH.has(step)) {
        out[`${en} The branch {${slots}} was left on GitHub; a maintainer can finish or delete it.`] =
          `${hiText} ब्रांच {${slots}} GitHub पर छोड़ दी गई है; कोई मेंटेनर इसे पूरा कर सकता है या हटा सकता है।`;
      }
      out[en] = hiText;
    }
  }
  return out;
}

export const serverMessages: Readonly<Record<string, string>> = {
  // ---- Content editor: the GitHub steps (before the general templates below) ----
  ...githubMessages(),

  // ---- Requests in general (server/src/app.ts, server/src/http) ----
  "Too many requests. Slow down and try again shortly.": "बहुत अधिक अनुरोध हुए। थोड़ा रुकें और कुछ देर बाद फिर से कोशिश करें।",
  "URL is too long.": "URL बहुत लंबा है।",
  "Not found.": "नहीं मिला।",
  "No API endpoint at this path.": "इस पाथ पर कोई API एंडपॉइंट नहीं है।",
  "{0} is not supported here.": "{0} यहाँ समर्थित नहीं है।",
  "Request blocked by cross-site request protection.": "क्रॉस-साइट अनुरोध सुरक्षा ने यह अनुरोध रोक दिया।",
  "Something went wrong on our side. Please try again.": "हमारी ओर से कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।",
  "Request body is too large.": "अनुरोध की सामग्री बहुत बड़ी है।",
  "Send the request body as application/json.": "अनुरोध की सामग्री application/json के रूप में भेजें।",
  "Request body is not valid JSON.": "अनुरोध की सामग्री मान्य JSON नहीं है।",
  "Some fields are invalid.": "कुछ फ़ील्ड अमान्य हैं।",
  "You need to sign in to do that.": "ऐसा करने के लिए आपको साइन इन करना होगा।",
  "You do not have permission to do that.": "आपको ऐसा करने की अनुमति नहीं है।",

  // ---- notFound("…") (server/src/http/errors.ts and its callers) ----
  "Resource not found.": "संसाधन नहीं मिला।",
  "Lesson not found.": "पाठ नहीं मिला।",
  "Item not found.": "आइटम नहीं मिला।",
  "Architecture not found.": "आर्किटेक्चर नहीं मिला।",
  "Track not found.": "ट्रैक नहीं मिला।",
  "Learning path not found.": "सीखने का पथ नहीं मिला।",
  "Integration not found.": "इंटीग्रेशन नहीं मिला।",
  "Capstone not found.": "कैपस्टोन नहीं मिला।",
  "Simulation not found.": "सिमुलेशन नहीं मिला।",
  "Challenge not found.": "चुनौती नहीं मिली।",
  "Cohort not found.": "कोहॉर्ट नहीं मिला।",
  "Member not found.": "सदस्य नहीं मिला।",
  "Assignment not found.": "असाइनमेंट नहीं मिला।",
  "Submission type not found.": "जमा करने का यह प्रकार नहीं मिला।",
  "Project not found.": "प्रोजेक्ट नहीं मिला।",
  "Submission not found.": "जमा किया गया काम नहीं मिला।",
  "Decision record not found.": "निर्णय रिकॉर्ड नहीं मिला।",
  "Review target not found.": "समीक्षा के लिए काम नहीं मिला।",
  "Portfolio not found.": "पोर्टफ़ोलियो नहीं मिला।",
  "Certificate not found.": "प्रमाणपत्र नहीं मिला।",
  "Lab not found.": "लैब नहीं मिली।",
  "User not found.": "उपयोगकर्ता नहीं मिला।",
  "Quiz not found.": "क्विज़ नहीं मिला।",
  "{0} not found.": "{0} नहीं मिला।",

  // ---- Accounts (server/src/routes/auth.ts, server/src/auth/password.ts) ----
  "Enter a valid email address.": "मान्य ईमेल पता दर्ज करें।",
  "Enter your password.": "अपना पासवर्ड दर्ज करें।",
  "Enter your name.": "अपना नाम दर्ज करें।",
  "Use at most 80 characters.": "अधिकतम 80 अक्षर इस्तेमाल करें।",
  "Name contains characters that are not allowed.": "नाम में ऐसे अक्षर हैं जिनकी अनुमति नहीं है।",
  "Password must be at least 10 characters.": "पासवर्ड कम से कम 10 अक्षरों का होना चाहिए।",
  "Password must be at most 200 characters.": "पासवर्ड अधिकतम 200 अक्षरों का हो सकता है।",
  "This password is too common. Choose something less predictable.": "यह पासवर्ड बहुत आम है। कोई ऐसा पासवर्ड चुनें जिसका अनुमान लगाना कठिन हो।",
  "Password must not contain your email name.": "पासवर्ड में आपके ईमेल पते का @ से पहले वाला हिस्सा नहीं होना चाहिए।",
  "Password is too repetitive.": "पासवर्ड में बहुत अधिक दोहराव है।",
  "Too many attempts. Try again in {0} minute(s).": "बहुत अधिक प्रयास हुए। {0} मिनट बाद फिर से कोशिश करें।",
  "An account with this email already exists. Try signing in.": "इस ईमेल से एक अकाउंट पहले से मौजूद है। साइन इन करके देखें।",
  "Email or password is incorrect.": "ईमेल या पासवर्ड गलत है।",

  // ---- Administration (server/src/routes/admin.ts) ----
  "Sign in first.": "पहले साइन इन करें।",
  "You cannot remove the last administrator.": "आप आख़िरी एडमिन को नहीं हटा सकते।",
  "You cannot disable your own account.": "आप अपना ही अकाउंट निष्क्रिय नहीं कर सकते।",
  "You cannot disable the last active administrator.": "आप आख़िरी सक्रिय एडमिन को निष्क्रिय नहीं कर सकते।",

  // ---- Lessons, quizzes, labs, notes, bookmarks, simulations ----
  "Too many answers.": "बहुत अधिक उत्तर हैं।",
  "Answers are option letters.": "उत्तर विकल्पों के अक्षर होने चाहिए।",
  "Answer every question before grading.": "अंक दिए जाने से पहले हर प्रश्न का उत्तर दें।",
  "Answer every question before checking.": "जाँचने से पहले हर प्रश्न का उत्तर दें।",
  "Not answered.": "उत्तर नहीं दिया गया।",
  "Tick every checkpoint once you have seen it.": "हर चेकपॉइंट देख लेने के बाद उस पर निशान लगाएँ।",
  "Not ticked.": "निशान नहीं लगाया गया।",
  "Complete the simulation's challenges first; the server verifies each one.": "पहले सिमुलेशन की चुनौतियाँ पूरी करें; सर्वर हर चुनौती का सत्यापन करता है।",
  "Not completed.": "पूरा नहीं हुआ।",
  "Unknown bookmark type.": "अज्ञात बुकमार्क प्रकार।",
  "Notes are limited to {0} characters.": "नोट्स अधिकतम {0} अक्षरों के हो सकते हैं।",
  "Too many actions to verify.": "सत्यापन के लिए बहुत अधिक कार्रवाइयाँ हैं।",
  "Do something in the simulation first.": "पहले सिमुलेशन में कुछ करें।",
  "Action {0} is not valid in this simulation.": "कार्रवाई {0} इस सिमुलेशन में मान्य नहीं है।",
  "Invalid.": "अमान्य।",
  "This run is too long to verify. Reset the scenario and try a shorter path.": "यह रन सत्यापन के लिए बहुत लंबा है। परिदृश्य रीसेट करें और कोई छोटा रास्ता आज़माएँ।",

  // ---- Cohorts, reviews, portfolios, certificates, your data (server/src/routes/institution.ts) ----
  "Enter the 10-character code from your teacher.": "अपने शिक्षक से मिला 10 अक्षरों का कोड दर्ज करें।",
  "Use 3–40 lowercase letters, digits and hyphens.": "3–40 छोटे अक्षर (a–z), अंक और हाइफ़न इस्तेमाल करें।",
  "No cohort has that code. Check it with your teacher.": "किसी भी कोहॉर्ट का यह कोड नहीं है। अपने शिक्षक से इसकी पुष्टि करें।",
  "A cohort needs at least one teacher. Add another before leaving.": "कोहॉर्ट में कम से कम एक शिक्षक होना चाहिए। छोड़ने से पहले किसी दूसरे शिक्षक को जोड़ें।",
  'There is no lesson with the id "{0}".': 'id "{0}" वाला कोई पाठ नहीं है।',
  'There is no lab with the id "{0}".': 'id "{0}" वाली कोई लैब नहीं है।',
  'There is no quiz with the id "{0}".': 'id "{0}" वाला कोई क्विज़ नहीं है।',
  'There is no project with the id "{0}".': 'id "{0}" वाला कोई प्रोजेक्ट नहीं है।',
  'There is no capstone with the id "{0}".': 'id "{0}" वाला कोई कैपस्टोन नहीं है।',
  'There is no architecture with the id "{0}".': 'id "{0}" वाला कोई आर्किटेक्चर नहीं है।',
  'There is no {0} with the id "{1}".': 'id "{1}" वाला कोई {0} नहीं है।',
  "This item is already assigned to the cohort.": "यह आइटम इस कोहॉर्ट को पहले ही असाइन किया जा चुका है।",
  "You cannot review your own work.": "आप अपने ही काम की समीक्षा नहीं कर सकते।",
  "Score every rubric criterion once. Missing: {0}. Not in the rubric: {1}.": "रूब्रिक के हर मानदंड पर एक बार अंक दें। छूटे हुए: {0}। जो रूब्रिक में नहीं हैं: {1}।",
  "Score every rubric criterion once. Missing: {0}.": "रूब्रिक के हर मानदंड पर एक बार अंक दें। छूटे हुए: {0}।",
  "Score every rubric criterion once. Not in the rubric: {0}.": "रूब्रिक के हर मानदंड पर एक बार अंक दें। जो रूब्रिक में नहीं हैं: {0}।",
  "Score every rubric criterion once.{0}{1}": "रूब्रिक के हर मानदंड पर एक बार अंक दें।{0}{1}",
  "That address is taken. Choose another.": "यह पता पहले ही लिया जा चुका है। कोई दूसरा चुनें।",
  "This certificate was revoked. Ask an administrator.": "यह प्रमाणपत्र रद्द कर दिया गया था। किसी एडमिन से पूछें।",
  "Pass the track quiz and complete the track's server-verified practice first.": "पहले ट्रैक का क्विज़ पास करें और ट्रैक का सर्वर से सत्यापित अभ्यास पूरा करें।",
  "Too many attempts. Try again later.": "बहुत अधिक प्रयास हुए। बाद में फिर से कोशिश करें।",
  "That password is not correct.": "यह पासवर्ड सही नहीं है।",
  "You are the last administrator. Make someone else an administrator first.": "आप आख़िरी एडमिन हैं। पहले किसी और को एडमिन बनाएँ।",

  // ---- Content editor (server/src/routes/cms.ts, server/src/cms, server/src/config.ts) ----
  "The content editor is not configured on this server. An administrator must set GITHUB_REPOSITORY and GITHUB_TOKEN (see docs/deployment.md).":
    "इस सर्वर पर सामग्री संपादक कॉन्फ़िगर नहीं है। किसी एडमिन को GITHUB_REPOSITORY और GITHUB_TOKEN सेट करने होंगे (देखें docs/deployment.md)।",
  "The content editor is not fully configured: {0} is missing.": "सामग्री संपादक पूरी तरह कॉन्फ़िगर नहीं है: {0} मौजूद नहीं है।",
  "The content editor is disabled: GITHUB_REPOSITORY must look like owner/name.": "सामग्री संपादक बंद है: GITHUB_REPOSITORY का रूप owner/name जैसा होना चाहिए।",
  "The content editor is disabled: GITHUB_API_URL is not a valid URL.": "सामग्री संपादक बंद है: GITHUB_API_URL मान्य URL नहीं है।",
  "The content editor is disabled: GITHUB_API_URL must use https://.": "सामग्री संपादक बंद है: GITHUB_API_URL में https:// का इस्तेमाल होना चाहिए।",
  "Choose a content file.": "कोई सामग्री फ़ाइल चुनें।",
  "The path is longer than {0} characters.": "पाथ {0} अक्षरों से लंबा है।",
  "The path contains characters that are not allowed.": "पाथ में ऐसे अक्षर हैं जिनकी अनुमति नहीं है।",
  "Use a path relative to the repository, starting with content/.": "रिपॉज़िटरी के सापेक्ष पाथ इस्तेमाल करें, जो content/ से शुरू हो।",
  'The path must not contain empty, "." or ".." segments.': 'पाथ में खाली, "." या ".." खंड नहीं होने चाहिए।',
  "Only files under content/ can be edited.": "केवल content/ के अंदर की फ़ाइलें संपादित की जा सकती हैं।",
  "Only .md and .yaml files can be edited.": "केवल .md और .yaml फ़ाइलें संपादित की जा सकती हैं।",
  "This file is not editable here: the editor only changes files it can check against a content schema.":
    "यह फ़ाइल यहाँ संपादित नहीं की जा सकती: संपादक केवल वही फ़ाइलें बदलता है, जिन्हें वह किसी सामग्री स्कीमा से जाँच सकता है।",
  "Reload the file and try again.": "फ़ाइल दोबारा लोड करें और फिर से कोशिश करें।",
  "Write a title of at least 5 characters.": "कम से कम 5 अक्षरों का शीर्षक लिखें।",
  "Use one line of plain text.": "सादे टेक्स्ट की एक ही पंक्ति लिखें।",
  "Remove control characters.": "कंट्रोल कैरेक्टर हटाएँ।",
  "This file does not exist on the default branch.": "यह फ़ाइल डिफ़ॉल्ट ब्रांच पर मौजूद नहीं है।",
  "This file is larger than {0} KB; edit it through Git instead.": "यह फ़ाइल {0} KB से बड़ी है; इसे Git के ज़रिए संपादित करें।",
  "The file has validation errors. Fix them, then submit again.": "फ़ाइल में सत्यापन त्रुटियाँ हैं। उन्हें ठीक करें, फिर से जमा करें।",
  "You have opened many pull requests in the last hour. Try again later.": "आपने पिछले एक घंटे में कई पुल रिक्वेस्ट खोली हैं। बाद में फिर से कोशिश करें।",
  "This file no longer exists on the default branch.": "यह फ़ाइल अब डिफ़ॉल्ट ब्रांच पर मौजूद नहीं है।",
  "Someone changed this file on {0} after you opened it. Copy your changes, reload the file and apply them again.":
    "आपके खोलने के बाद किसी ने {0} पर यह फ़ाइल बदल दी। अपने बदलाव कॉपी करें, फ़ाइल दोबारा लोड करें और बदलाव फिर से लागू करें।",
  "There are no changes to submit.": "जमा करने के लिए कोई बदलाव नहीं है।",
  // The GitHub templates for a step this file does not list (the listed steps are at the top).
  "Could not reach GitHub to {0}. Try again in a minute.": "GitHub से संपर्क नहीं हो सका (चरण: {0})। एक मिनट बाद फिर से कोशिश करें।",
  "GitHub rejected the server's token while trying to {0}. An administrator must renew GITHUB_TOKEN.":
    "GitHub ने सर्वर का टोकन अस्वीकार कर दिया (चरण: {0})। किसी एडमिन को GITHUB_TOKEN नवीनीकृत करना होगा।",
  "GitHub refused to {0} ({1}: {2}). Check that GITHUB_REPOSITORY is right and the token has Contents and Pull requests write access.":
    "GitHub ने अनुरोध अस्वीकार कर दिया (चरण: {0}; {1}: {2})। जाँचें कि GITHUB_REPOSITORY सही है और टोकन को Contents और Pull requests पर लिखने की अनुमति है।",
  "GitHub could not {0} ({1}: {2}).": "GitHub यह काम नहीं कर सका (चरण: {0}; {1}: {2})।",
  "{0} The branch {1} was left on GitHub; a maintainer can finish or delete it.": "{0} ब्रांच {1} GitHub पर छोड़ दी गई है; कोई मेंटेनर इसे पूरा कर सकता है या हटा सकता है।",

  // ---- Request validation defaults (zod) a form can still trigger ----
  "Too small: expected string to have >=1 characters": "यह फ़ील्ड खाली नहीं हो सकता",
  "Too small: expected string to have >={0} characters": "बहुत छोटा: कम से कम {0} अक्षर होने चाहिए",
  "Too big: expected string to have <={0} characters": "बहुत लंबा: अधिकतम {0} अक्षर हो सकते हैं",
  "Invalid URL": "अमान्य URL",
};
