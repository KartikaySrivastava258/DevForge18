---
lesson: git-pull-requests-and-review
track: git-github
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: Pull request और कोड समीक्षा
learning_objectives:
  - pull request को एक ब्रांच को दूसरी में मर्ज करने के प्रस्ताव के रूप में समझाएँ, जिसके बीच में समीक्षा और checks होते हैं।
  - three-dot diff से ठीक-ठीक दिखाएँ कि pull request में क्या है, और समझाएँ कि two-dot diff गुमराह क्यों करता है।
  - समीक्षा के बाद और कमिट पुश करके pull request को अपडेट करें।
  - GitHub जिन तीन तरीकों से pull request मर्ज कर सकता है, उनकी तुलना करें, और लोकल रूप से एक squash merge चलाएँ।
self_check:
  - id: what-pr
    prompt: pull request क्या है?
    options:
      - { id: a, text: "एक Git कमांड, जो कोई ब्रांच डाउनलोड करती है" }
      - { id: b, text: "GitHub जैसी किसी होस्टिंग सेवा पर एक ब्रांच को दूसरी में मर्ज करने का अनुरोध — जिसमें मर्ज से पहले समीक्षा, चर्चा और स्वचालित checks के लिए जगह होती है" }
      - { id: c, text: "किसी और के अकाउंट के तहत रिपॉज़िटरी की एक प्रति" }
    explanation: Git में अपने-आप में pull request नहीं होते; GitHub (और GitLab, merge requests के रूप में) उन्हें ब्रांच के ऊपर जोड़ते हैं। pull request एक ब्रांच को ट्रैक करता है, इसलिए उस ब्रांच पर पुश करने से pull request अपडेट हो जाता है।
  - id: three-dot
    prompt: आपकी ब्रांच बनने के बाद main में एक ऐसा कमिट जुड़ा जो आपने नहीं लिखा। git diff main...feature केवल आपका काम क्यों दिखाता है, जबकि git diff main..feature, main का नया कमिट भी दिखाता है (मानो आपने उसे हटा दिया हो)?
    options:
      - { id: a, text: "तीन बिंदु feature की तुलना merge base से करते हैं — वह कमिट जहाँ वह main से अलग हुई; दो बिंदु feature की तुलना main की नवीनतम स्थिति से करते हैं" }
      - { id: b, text: "तीन बिंदु मिटाई गई फ़ाइलों को अनदेखा करते हैं" }
      - { id: c, text: "दोनों एक जैसे हैं; केवल आउटपुट का क्रम अलग है" }
    explanation: GitHub के दस्तावेज़ कहते हैं कि pull request three-dot diff दिखाते हैं, ताकि समीक्षक देखें कि ब्रांच ने क्या जोड़ा — वे बदलाव नहीं जो इस बीच main पर हुए।
  - id: squash
    prompt: एक pull request में "fix typo" और "wip" जैसे बारह छोटे कमिट हैं। टीम हर pull request के लिए main पर एक कमिट चाहती है। कौन-सा मर्ज तरीका?
    options:
      - { id: a, text: "Create a merge commit" }
      - { id: b, text: "Squash and merge — pull request के बदलाव main पर एक ही कमिट बन जाते हैं" }
      - { id: c, text: "Rebase and merge" }
    explanation: Squash करने से ब्रांच के बदलाव एक नए कमिट में जुड़ जाते हैं। मर्ज कमिट हर कमिट और साथ में एक मर्ज बनाए रखता है; rebase हर कमिट बनाए रखता है, उन्हें बिना मर्ज कमिट के main पर दोबारा लागू करके।
---

## एक वाक्य में मूल विचार

**Pull request** किसी ब्रांच को मर्ज करने का एक प्रस्ताव है, जिसे ठीक उसी रूप में दिखाया जाता है जो उस ब्रांच ने बदला — **three-dot diff** — ताकि साथी और स्वचालित checks उसकी समीक्षा कर सकें, और मर्ज होने तक आगे के पुश उसे अपडेट करते रहें।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

कोई अख़बार आपका लेख छापे, उससे पहले एक संपादक उसे पढ़ता है, सुधारने वाली चीज़ों पर निशान लगाता है, और आप सुधरा हुआ संस्करण जमा करते हैं। संपादक की मंज़ूरी के बाद ही लेख अख़बार में जाता है।

लेख आपकी **ब्रांच** है, संपादक की निशान लगी प्रति **pull request** है, सुधार **नए कमिट** हैं, और छपना **मर्ज** है।

यह उदाहरण कहाँ टूटता है: pull request में रोबोट (टेस्ट, linters) भी समीक्षा करते हैं, और कई लोग एक साथ टिप्पणी कर सकते हैं।

## यह कौन-सी समस्या हल करता है

समीक्षा के बिना गलतियाँ सीधे `main` में पहुँच जाती हैं, और जानकारी एक ही व्यक्ति के दिमाग में रह जाती है। Pull request हर बदलाव को उसके शामिल होने से पहले सबको दिखाते हैं, उस पर चर्चा की जगह देते हैं, और continuous integration को यह साबित करने देते हैं कि वह काम करता है। कई टीमों में `main` *केवल* समीक्षा किए गए pull request के ज़रिए ही बदल सकती है।

## यह कैसे काम करता है

```diagram steps=git-github/pull-request-flow
```

- आप एक ब्रांच पुश करते हैं और उससे (*compare* ब्रांच) किसी *base* ब्रांच, आमतौर पर `main`, में pull request खोलते हैं। **Draft** pull request अधूरा काम साझा करता है; GitHub के दस्तावेज़ बताते हैं कि draft मर्ज नहीं किए जा सकते।
- Pull request **three-dot diff** दिखाता है: *merge base* (जहाँ ब्रांच `main` से अलग हुई) और ब्रांच के नवीनतम कमिट के बीच के बदलाव।
- समीक्षक टिप्पणी करते हैं, approve करते हैं या बदलाव माँगते हैं; GitHub Actions जैसे checks चलते हैं। ब्रांच पर पुश किए गए नए कमिट pull request में दिखते हैं।
- GitHub मर्ज के तीन तरीके देता है: **merge commit**, **squash and merge** (एक नया कमिट), या **rebase and merge** (हर कमिट base पर दोबारा लागू किया जाता है)।

## ख़ुद करके देखें

> **लोकल लैब** — एक अभ्यास रिपॉज़िटरी, जिसका रिमोट `origin` एक लोकल bare repository है, जो GitHub की जगह काम करता है। Git कमांड DevForge के टेस्ट में अपने-आप चलाई जाती हैं; pull request खोलने के लिए GitHub अकाउंट चाहिए (चरण 5)।

### 1. एक साझा रिपॉज़िटरी और एक feature ब्रांच

```bash run
mkdir pr-practice && cd pr-practice
git init -q --bare origin.git
git init -q -b main work && cd work
git remote add origin ../origin.git
printf '# Timetable\nMonday: Lecture\n' > timetable.md
git add timetable.md && git commit -q -m "Add timetable"
git push -q -u origin main
git switch -q -c add-tuesday
printf 'Tuesday: Lab\n' >> timetable.md
git commit -q -am "Add Tuesday"
git push -q -u origin add-tuesday
git branch -r
```

```text output
  origin/add-tuesday
  origin/main
```

आपने ब्रांच को रिमोट पर पुश कर दिया — GitHub पर यही वह क्षण है, जब "Compare & pull request" बटन दिखता है।

### 2. इस बीच main आगे बढ़ जाती है

एक साथी `main` में कुछ और मर्ज कर देता है:

```bash run
git switch -q main
printf 'Friday: Quiz\n' > notices.md
git add notices.md && git commit -q -m "Add notices"
git push -q
git switch -q add-tuesday
```

### 3. Pull request में क्या है?

diff निकालने के दोनों तरीकों की तुलना करें:

```bash run
echo "--- two dots: main..add-tuesday"
git diff --stat main..add-tuesday
echo "--- three dots: main...add-tuesday"
git diff --stat main...add-tuesday
echo "--- the commits it would add to main"
git log --oneline main..add-tuesday
```

```text output
--- two dots: main..add-tuesday
 notices.md   | 1 -
 timetable.md | 1 +
 2 files changed, 1 insertion(+), 1 deletion(-)
--- three dots: main...add-tuesday
 timetable.md | 1 +
 1 file changed, 1 insertion(+)
--- the commits it would add to main
0924ab6 Add Tuesday
```

- **दो बिंदु** ब्रांच की तुलना *अभी* की `main` से करते हैं: `notices.md` मिटाई हुई लगती है, जबकि आपकी ब्रांच ने उसे कभी छुआ तक नहीं — `main` में वह बस बाद में जुड़ी।
- **तीन बिंदु** ब्रांच की तुलना उसके **merge base** से करते हैं, यानी उस कमिट से जहाँ वह `main` से अलग हुई। यह ठीक आपका बदलाव है, और GitHub pull request में यही दिखाता है।
- `git log` के लिए दो बिंदुओं का मतलब है "`add-tuesday` पर वे कमिट जो `main` पर नहीं हैं" — यानी वे कमिट जो pull request अंदर लाएगा।

### 4. समीक्षा में बदलाव माँगा गया; फिर से पुश करें

एक समीक्षक लिखता है: "कृपया बताएँ कि कौन-सा कमरा।" आप उसी ब्रांच पर कमिट करते हैं और पुश करते हैं:

```bash run
sed -i.bak 's/Tuesday: Lab/Tuesday: Lab, Room 204/' timetable.md && rm timetable.md.bak
git commit -q -am "Name the room for the Tuesday lab"
git push -q
git log --oneline main..add-tuesday
```

```text output
17b2283 Name the room for the Tuesday lab
0924ab6 Add Tuesday
```

Pull request ब्रांच के साथ चलता है, इसलिए अब वह दोनों कमिट दिखाता है; समीक्षक देखते हैं कि उनके पिछली बार देखने के बाद क्या बदला।

### 5. GitHub पर (वैकल्पिक)

अपनी किसी रिपॉज़िटरी पर: एक ब्रांच पुश करें, **Compare & pull request** पर क्लिक करें, base ब्रांच चुनें, बताएँ कि बदलाव की ज़रूरत *क्यों* है और आपने उसे कैसे टेस्ट किया, और उसे बनाएँ (अगर तैयार न हो, तो draft के रूप में)। किसी साथी से **Files changed** में समीक्षा करने को कहें, जहाँ वे किसी पंक्ति पर टिप्पणी कर सकते हैं, कोई बदलाव सुझा सकते हैं या बदलाव माँग सकते हैं। जब वह approve हो जाए और checks पास हो जाएँ, तो **Merge** बटन पर मर्ज का तरीका चुनें।

### 6. लोकल रूप से squash merge

सादे Git से "Squash and merge" क्या करता है:

```bash run
git switch -q main
git merge --squash add-tuesday
git commit -q -m "Add Tuesday lab with its room (#1)"
git log --oneline
git show --stat --format=%s HEAD | tail -n 2
```

```text output
Automatic merge went well; stopped before committing as requested
Squash commit -- not updating HEAD
d4bec7b Add Tuesday lab with its room (#1)
7863ddf Add notices
a8fc030 Add timetable
 timetable.md | 1 +
 1 file changed, 1 insertion(+)
```

ब्रांच के दो कमिट `main` पर जुड़े हुए बदलाव वाला **एक** कमिट बन गए। ब्रांच के अपने कमिट `main` पर नहीं हैं; यही इसकी कीमत है — इतिहास साफ़-सुथरा रहता है, लेकिन कदम-दर-कदम की कहानी केवल pull request में बची रहती है।

## आम गलतियाँ

- **बहुत बड़े pull request।** समीक्षक बड़े diffs पर सरसरी नज़र डालते हैं और बग छूट जाते हैं। छोटे pull request, जिनमें से हर एक केवल एक ही काम करता हो, जल्दी और बेहतर समीक्षा पाते हैं।
- **दो बिंदुओं से समीक्षा करना।** किसी ब्रांच की तुलना आज की `main` से करने पर ऐसे बदलाव दिखते हैं जो किसी ने उस ब्रांच में किए ही नहीं। three-dot diff इस्तेमाल करें, जैसे GitHub करता है।
- **समीक्षा के दौरान बिना बताए force push करना।** ब्रांच को दोबारा लिखने से समीक्षक यह ट्रैक खो देते हैं कि क्या बदला; नए कमिट पुश करें, या साफ़-साफ़ बताएँ कि आपने rebase किया है।
- **ऐसा विवरण जो केवल "fixes stuff" कहे।** समझाएँ कि *क्यों*, आपने कैसे टेस्ट किया, और वर्क आइटम का लिंक दें।

## असली सिस्टम में यह कहाँ आता है

**GitHub Actions** हर pull request पर चलता है (CI और pull request सुरक्षा वाले पाठ ठीक इसी trigger का इस्तेमाल करते हैं), protected branches मर्ज से पहले approvals और पास होने वाले checks अनिवार्य करती हैं, और **Jira** pull request के शीर्षक में दी गई key के ज़रिए उसे उसके वर्क आइटम से जोड़ता है।
