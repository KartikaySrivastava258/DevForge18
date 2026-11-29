---
lesson: git-first-commits
track: git-github
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: आपकी पहली रिपॉज़िटरी और कमिट
learning_objectives:
  - एक रिपॉज़िटरी बनाएँ और साफ़ संदेशों के साथ कमिट की एक शृंखला दर्ज करें।
  - git status पढ़कर untracked, modified और staged फ़ाइलों में अंतर पहचानें।
  - git diff और git log से देखें कि क्या बदला और कब।
  - .gitignore से सीक्रेट जैसी फ़ाइलों को रिपॉज़िटरी से बाहर रखें।
self_check:
  - id: untracked-vs-staged
    prompt: git status, README.md को "Untracked files" के नीचे दिखाता है। इसका क्या मतलब है?
    options:
      - { id: a, text: "README.md पिछले कमिट में पहले से है, लेकिन उसे बदला गया है" }
      - { id: b, text: "Git फ़ाइल को फ़ोल्डर में देखता है, लेकिन उसे ट्रैक करने के लिए कभी कहा नहीं गया; जब तक आप उसे git add नहीं करते, वह कमिट नहीं होगी" }
      - { id: c, text: "README.md, .gitignore में दर्ज है" }
    explanation: Untracked का मतलब है कि फ़ाइल working tree में मौजूद है, लेकिन किसी कमिट में नहीं है और stage भी नहीं की गई है। ignore की गई फ़ाइलें बिल्कुल नहीं दिखतीं, और ट्रैक की गई बदली हुई फ़ाइलें "modified" के रूप में दिखती हैं।
  - id: gitignore-tracked
    prompt: आपने पिछले हफ़्ते config.env कमिट की थी, फिर आज config.env को .gitignore में जोड़ा। क्या होता है?
    options:
      - { id: a, text: "Git पिछले सभी कमिट से config.env मिटा देता है" }
      - { id: b, text: "Git उसे ट्रैक करता रहता है: .gitignore केवल उन फ़ाइलों पर असर डालता है जो पहले से ट्रैक नहीं हैं, और पुराने कमिट में वह अब भी है" }
      - { id: c, text: "Git उसे ट्रैक करना बंद कर देता है और अपने-आप इतिहास से हटा देता है" }
    explanation: .gitignore केवल untracked फ़ाइलों को जोड़े जाने से रोकता है। पहले से ट्रैक की गई फ़ाइल तब तक ट्रैक रहती है, जब तक आप उसे index से न हटाएँ (git rm --cached), और हर पुराने कमिट में वह अब भी मौजूद है। अगर उसमें कोई सीक्रेट था, तो उस सीक्रेट को लीक हुआ मानें और उसे बदल दें।
  - id: good-message
    prompt: छह महीने बाद इतिहास पढ़ने वाले किसी साथी के लिए कौन-सा कमिट संदेश सबसे उपयोगी है?
    options:
      - { id: a, text: "changes" }
      - { id: b, text: "Fix login redirect when the session has expired" }
      - { id: c, text: "updated files and fixed stuff" }
    explanation: अच्छा संदेश आज्ञार्थक रूप (imperative mood) में बताता है कि कमिट क्या करता है, और इतना स्पष्ट होता है कि कोई कोड खोले बिना उसे git log में ढूँढ सके।
  - id: diff-before-stage
    prompt: आपने README.md बदली है, लेकिन अभी git add नहीं चलाया है। कौन-सी कमांड ठीक-ठीक दिखाती है कि आपने कौन-सी पंक्तियाँ बदलीं?
    options:
      - { id: a, text: "git diff" }
      - { id: b, text: "git log" }
      - { id: c, text: "git commit" }
    explanation: सादा git diff, working tree की तुलना staging area से करता है, जिससे stage न किए गए बदलाव पंक्ति-दर-पंक्ति दिखते हैं। git log कमिट की सूची दिखाता है; वह बिना कमिट किया काम नहीं दिखाता।
---

## एक वाक्य में मूल विचार

कमिट बनाना दो चरणों की आदत है: जो बदलाव आप चाहते हैं, उन्हें `git add` से **stage** करें, फिर उन्हें `git commit` और उन्हें समझाने वाले एक संदेश के साथ **दर्ज** करें।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

मान लीजिए आप डाक से भेजने के लिए एक पार्सल पैक कर रहे हैं। आपकी मेज़ पर ढेर सारी चीज़ें फैली हैं (*working tree*)। आप चुनते हैं कि डिब्बे में कौन-सी चीज़ें जाएँगी (*staging*)। जब डिब्बे में ठीक वही हो जो आप चाहते हैं, तो आप उसे सील करते हैं और एक लेबल लिखते हैं कि अंदर क्या है (*committing*)। भेजे जाने के बाद पार्सल हमेशा के लिए एक रजिस्टर में दर्ज हो जाता है (*history*)।

यह उदाहरण कहाँ टूटता है: पार्सल भेजने पर चीज़ें आपकी मेज़ से चली जाती हैं, लेकिन कमिट करने से आपकी फ़ाइलों को कोई छूता तक नहीं। Git बस उनका एक स्नैपशॉट दर्ज करता है।

## यह कौन-सी समस्या हल करता है

फ़ाइल सहेजने से केवल उसकी नवीनतम स्थिति बचती है। कमिट करने से हर सार्थक स्थिति *एक स्पष्टीकरण के साथ* बची रहती है, ताकि बाद में आप "यह कब टूटा?" और "हमने इसे क्यों बदला?" जैसे सवालों का जवाब दे सकें। staging का मतलब है कि एक कमिट में एक सुसंगत बदलाव हो सकता है — टाइपो ठीक करना और कोई फ़ीचर जोड़ना एक उलझे हुए चरण के बजाय दो अलग, समझ में आने वाले चरण बन जाते हैं।

## यह कैसे काम करता है

`git status` आपका डैशबोर्ड है। यह हर फ़ाइल की स्थिति बताता है। एक फ़ाइल को इस चक्र में घूमते देखने के लिए आरेख को चरण-दर-चरण देखें:

```diagram steps=git-github/commit-cycle
```

- **Untracked**: फ़ोल्डर में है, लेकिन Git को इसे ट्रैक करने के लिए कभी नहीं कहा गया।
- **Modified**: ट्रैक की हुई है, और पिछले कमिट के बाद बदली गई है, लेकिन stage नहीं की गई।
- **Staged**: अगले कमिट में शामिल होगी।
- **Committed**: सुरक्षित रूप से दर्ज है; कुछ करने की ज़रूरत नहीं।

## ख़ुद करके देखें

> **लोकल लैब** — ये कमांड किसी टर्मिनल में, उस फ़ोल्डर में चलाएँ जहाँ आप प्रोजेक्ट रखते हैं। Windows पर **Git Bash** (Git for Windows के साथ इंस्टॉल होता है) इस्तेमाल करें, ताकि `echo "…" > file` जैसी कमांड ठीक वैसे ही काम करें जैसे दिखाई गई हैं; Windows PowerShell 5.1 में `>` redirect फ़ाइलों को UTF-16 में सहेजता है, जिसे Git बाइनरी मानता है। आपके कमिट ID यहाँ दिखाए गए ID से अलग होंगे, क्योंकि ID हर कमिट के समय और लेखक पर निर्भर करते हैं।

### 1. एक रिपॉज़िटरी बनाएँ

```bash run
mkdir student-notes
cd student-notes
git init
```

```text output
Initialized empty Git repository in …/student-notes/.git/
```

`git init` वह छिपा हुआ `.git` फ़ोल्डर बनाता है, जिसमें रिपॉज़िटरी रहती है। `…` की जगह आपके फ़ोल्डर का पाथ दिखेगा। Git से पूछिए कि उसे क्या दिखता है:

```bash run
git status
```

```text output
On branch main

No commits yet

nothing to commit (create/copy files and use "git add" to track)
```

### 2. एक फ़ाइल जोड़ें और उसकी स्थिति बदलते देखें

एक README बनाएँ और स्थिति फिर से जाँचें:

```bash run
echo "# Student notes" > README.md
git status
```

```text output
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	README.md

nothing added to commit but untracked files present (use "git add" to track)
```

Git फ़ाइल को देखता है, लेकिन उसे ट्रैक नहीं कर रहा। इसे stage करें:

```bash run
git add README.md
git status
```

```text output
On branch main

No commits yet

Changes to be committed:
  (use "git rm --cached <file>..." to unstage)
	new file:   README.md
```

### 3. अपना पहला कमिट बनाएँ

```bash run
git commit -m "Add README with project title"
```

```text output
[main (root-commit) 856002e] Add README with project title
 1 file changed, 1 insertion(+)
 create mode 100644 README.md
```

आउटपुट को ऐसे पढ़ें: `main` ब्रांच है; `root-commit` का मतलब है कि यह पहला कमिट है, जिसका कोई पैरेंट नहीं है; `856002e` कमिट ID की शुरुआत है; फिर इसका सारांश कि क्या बदला। `-m` संदेश देता है। इसके बिना Git आपके लिए एक टेक्स्ट एडिटर खोलता है, ताकि आप संदेश लिख सकें।

### 4. फ़ाइल बदलें और अंतर की जाँच करें

एक पंक्ति जोड़ें (`>>` अंत में जोड़ता है; अकेला `>` फ़ाइल को बदल देता):

```bash run
echo "Week 1: version control keeps a history of changes." >> README.md
git status --short
```

```text output
 M README.md
```

`--short` हर फ़ाइल के लिए एक पंक्ति देता है: `M` का मतलब है *modified*। ठीक-ठीक क्या बदला, यह देखने के लिए:

```bash run
git diff
```

```text output
diff --git a/README.md b/README.md
index 7bf5cac..3c5b926 100644
--- a/README.md
+++ b/README.md
@@ -1 +1,2 @@
 # Student notes
+Week 1: version control keeps a history of changes.
```

`+` से शुरू होने वाली पंक्तियाँ जोड़ी गईं, `-` वाली हटाई गईं, और बिना निशान वाली पंक्तियाँ बिना बदला संदर्भ हैं। `@@ -1 +1,2 @@` का मतलब है "पुरानी फ़ाइल की पंक्ति 1, नई फ़ाइल की पंक्तियाँ 1–2 बन गई"। बदलाव को कमिट करें:

```bash run
git add README.md
git commit -m "Add week 1 summary"
```

```text output
[main 59fcfba] Add week 1 summary
 1 file changed, 1 insertion(+)
```

### 5. .gitignore से सीक्रेट बाहर रखें

प्रोजेक्ट में अक्सर ऐसी फ़ाइलें होती हैं जिन्हें कभी कमिट नहीं किया जाना चाहिए, जैसे पासवर्ड या API keys वाली `.env` फ़ाइल। इन्हें `.gitignore` नाम की फ़ाइल में लिखें:

```bash run
echo "API_KEY=not-a-real-key" > .env
echo ".env" > .gitignore
git status --short
```

```text output
?? .gitignore
```

`??` का मतलब है untracked। Git `.gitignore` को दिखाता है, लेकिन `.env` को नहीं: ignore की गई फ़ाइल `git status` और `git add .` को दिखती ही नहीं। `.gitignore` को कमिट करें, ताकि प्रोजेक्ट पर काम करने वाले सभी लोग इसे साझा करें, फिर इतिहास देखें:

```bash run
git add .gitignore
git commit -m "Ignore local environment file"
git log --oneline
```

```text output
[main e557bd2] Ignore local environment file
 1 file changed, 1 insertion(+)
 create mode 100644 .gitignore
e557bd2 Ignore local environment file
59fcfba Add week 1 summary
856002e Add README with project title
```

`git log --oneline` कमिट को सबसे नए से शुरू करके दिखाता है। नवीनतम कमिट का पूरा विवरण देखने के लिए:

```bash run
git log -1
```

```text output
commit e557bd2d4e36ee16230c685f41ea32a59c4d1d00
Author: Asha Rao <asha@example.edu>
Date:   Thu Jan 15 10:00:00 2026 +0000

    Ignore local environment file
```

यह `student-notes` फ़ोल्डर रखे रहें: अगला पाठ इसे एक साथी के साथ साझा करता है।

## सिमुलेशन में करके देखें

commit graph explorer दिखाता है कि आपकी कमांड इतिहास के साथ क्या करती हैं। यहाँ एक ब्रांच शुरू करें, फिर जब आप ब्रांच और मर्ज तक पहुँचें, तो दूसरे परिदृश्य आज़माएँ। यह लेबल किया हुआ एक शिक्षण मॉडल है: इसमें कोई फ़ाइल नहीं होती, इसलिए यह कभी कोई conflict नहीं दिखाता।

```simulation git-commit-graph scenario=first-commits
```

## आम गलतियाँ

- **बिना देखे `git add .` से सब कुछ कमिट कर देना।** यह हर बदली हुई और untracked फ़ाइल को stage कर देता है, उन फ़ाइलों को भी जिन्हें आप साझा नहीं करना चाहते थे। पहले `git status` चलाएँ।
- **कमिट करने के बाद किसी फ़ाइल को `.gitignore` में जोड़ना।** `.gitignore` पहले से ट्रैक की गई फ़ाइलों पर असर नहीं डालता, और पुराने कमिट में वे अब भी मौजूद हैं। `git rm --cached <file>` से ट्रैक करना बंद करें; अगर उसमें कोई सीक्रेट था, तो सीक्रेट बदल दें।
- **अस्पष्ट संदेश**, जैसे "update" या "fix"। लिखें कि कमिट क्या करता है: "Fix crash when the notes file is empty"।
- **बहुत बड़े कमिट**, जिनमें आपस में असंबंधित बदलाव मिले हों। उन्हें अलग-अलग stage और कमिट करें, ताकि हर एक को अलग से समझा जा सके, उसकी समीक्षा हो सके और उसे वापस लिया जा सके।
- **`>>` की जगह `>` इस्तेमाल करना।** अकेला `>` फ़ाइल की सामग्री को बदल देता है।

## असली सिस्टम में यह कहाँ आता है

छोटे, अच्छी तरह समझाए गए कमिट बाद में इस्तेमाल होने वाले हर टूल को ज़्यादा उपयोगी बनाते हैं: **GitHub** पर pull request की समीक्षाएँ पढ़ना आसान होता है, विफल हुआ **GitHub Actions** रन किसी खास बदलाव की ओर इशारा करता है, और **Jira** के वर्क आइटम ठीक उन कमिट से जुड़ सकते हैं जिन्होंने उन्हें लागू किया। `.gitignore` उन क्रेडेंशियल्स को लीक होने से बचाने की पहली रक्षा-पंक्ति भी है, जिन पर वरना **Terraform**, **Postman** एनवायरनमेंट या **n8n** वर्कफ़्लो निर्भर रहते।
