---
lesson: git-rebasing-and-history
track: git-github
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Rebase और इतिहास में बदलाव
learning_objectives:
  - किसी ब्रांच को नवीनतम main पर rebase करें, और समझाएँ कि उसके कमिट को नई ID क्यों मिलती हैं।
  - समीक्षा से पहले git commit --fixup और एक autosquash rebase से ब्रांच के कमिट साफ़-सुथरे करें।
  - दोबारा लिखा गया इतिहास --force-with-lease से सुरक्षित रूप से पुश करें, और समझाएँ कि rebase बिल्कुल कब नहीं करना चाहिए।
self_check:
  - id: new-ids
    prompt: git rebase main के बाद आपकी ब्रांच के कमिट की ID नई हो जाती हैं। क्यों?
    options:
      - { id: a, text: "Rebase कमिट के नाम बेतरतीब ढंग से बदल देता है" }
      - { id: b, text: "किसी कमिट की ID उसके पैरेंट पर निर्भर करती है; rebase हर बदलाव को एक नए पैरेंट पर दोबारा लागू करता है, जिससे एक नया कमिट बनता है" }
      - { id: c, text: "ID केवल git log में अलग दिखती हैं" }
    explanation: कमिट अपना पैरेंट दर्ज करता है, इसलिए किसी दूसरे पैरेंट पर वही बदलाव एक अलग कमिट है, जिसकी ID अलग है। पुराने कमिट garbage collection तक मौजूद रहते हैं — इसी वजह से reflog उन्हें वापस ला सकता है।
  - id: golden-rule
    prompt: आपको rebase कब नहीं करना चाहिए?
    options:
      - { id: a, text: "उन कमिट पर, जो दूसरों के पास पहले से हैं और जिन पर उन्होंने आगे काम किया हो सकता है — उदाहरण के लिए, साझा main ब्रांच" }
      - { id: b, text: "ऐसी ब्रांच पर, जिसे केवल आपने पुश किया है और कोई दूसरा इस्तेमाल नहीं करता" }
      - { id: c, text: "कभी नहीं: rebase करना हमेशा सुरक्षित है" }
    explanation: Pro Git इसे साफ़ शब्दों में कहता है — उन कमिट को rebase न करें जो आपकी रिपॉज़िटरी के बाहर मौजूद हैं और जिन पर लोगों ने अपना काम आधारित किया हो सकता है। समीक्षा से पहले अपनी ऐसी ब्रांच को rebase करना ठीक है, जो किसी के साथ साझा नहीं है।
  - id: lease
    prompt: आपने अपनी pull request ब्रांच को rebase किया है और अब उसे पुश करना है। --force के बजाय git push --force-with-lease क्यों इस्तेमाल करें?
    options:
      - { id: a, text: "यह ज़्यादा तेज़ है" }
      - { id: b, text: "अगर आपके पिछले fetch के बाद रिमोट ब्रांच बदल गई है, तो यह उसे ओवरराइट करने से मना कर देता है, इसलिए आप किसी साथी का पुश चुपचाप नहीं मिटा सकते" }
      - { id: c, text: "यह ओवरराइट करने के बजाय मर्ज करता है" }
    explanation: --force-with-lease के लिए ज़रूरी है कि रिमोट ब्रांच अब भी वहीं हो, जहाँ आपकी remote-tracking branch बताती है; --force वहाँ जो कुछ भी है, उसे ओवरराइट कर देता है।
---

## एक वाक्य में मूल विचार

`git rebase` आपकी ब्रांच के कमिट को किसी दूसरे कमिट के ऊपर **दोबारा लागू** (replay) करता है — जिससे इतिहास सीधा बनता है और समीक्षा से पहले कमिट को साफ़-सुथरा करने का मौका मिलता है — लेकिन चूँकि यह **नए** कमिट बनाता है, इसलिए इसे कभी भी उस इतिहास पर इस्तेमाल नहीं करना चाहिए जो दूसरों के साथ पहले से साझा है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

आपने अध्याय 3 से शुरू करते हुए एक कहानी के दो पन्ने लिखे। इस बीच अध्याय 4 प्रकाशित हो गया। Rebase करना अपने दो पन्नों को दोबारा लिखना है, ताकि वे अध्याय 4 के बाद से शुरू हों — वही विचार, लेकिन नई प्रतियाँ। अगर आपके दोस्तों ने आपके पुराने पन्नों की फ़ोटोकॉपी पहले ही कर ली थी, तो उनकी प्रतियाँ अब नई कहानी में फ़िट नहीं होतीं।

यह उदाहरण कहाँ टूटता है: Git पुराने पन्ने कुछ समय तक रखता है, और reflog उन्हें ढूँढ सकता है।

## यह कौन-सी समस्या हल करता है

ब्रांच धीरे-धीरे `main` से दूर हो जाती हैं, और pull request "fix typo" जैसे कमिट से भर जाते हैं। Rebase किसी ब्रांच को बिना मर्ज कमिट के `main` के साथ अप-टू-डेट कर देता है, और इतिहास में बदलाव (history editing) एक बिखरी हुई ब्रांच को कुछ साफ़ कमिट में बदल देता है, जिनकी समीक्षा करना आसान होता है — और बाद में revert करना भी।

## यह कैसे काम करता है

```diagram steps=git-github/rebase
```

- `git rebase main` पता लगाता है कि आपकी ब्रांच `main` से कहाँ अलग हुई, आपके बदलावों को अलग रखता है, आपकी ब्रांच को `main` के सिरे पर ले जाता है, और हर बदलाव को एक नए कमिट के रूप में दोबारा लागू करता है।
- `git commit --fixup <commit>` एक ऐसा कमिट बनाता है जिसका शीर्षक `fixup! <title>` होता है। बाद में `git rebase -i --autosquash` उसे उसके लक्ष्य कमिट के ठीक बाद रखता है और उसमें मिला देता है।
- दोबारा लिखे गए कमिट रिमोट पर मौजूद कमिट से अलग हैं, इसलिए अगला पुश force करना पड़ता है। `--force-with-lease` रिमोट ब्रांच को केवल तब ओवरराइट करता है, जब आपके पिछले fetch के बाद किसी और ने उस पर पुश न किया हो।

## ख़ुद करके देखें

> **लोकल लैब** — एक लोकल bare रिमोट के साथ एक नई अभ्यास रिपॉज़िटरी। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. एक ब्रांच जो पीछे रह गई है

```bash run
mkdir rebase-practice && cd rebase-practice
git init -q --bare origin.git
git init -q -b main work && cd work
git remote add origin ../origin.git
printf 'Monday: Lecture\n' > timetable.md && git add timetable.md && git commit -q -m "Add timetable"
git push -q -u origin main
git switch -q -c rooms
printf 'Monday: Room 101\n' > rooms.md && git add rooms.md && git commit -q -m "Add rooms"
printf 'Tuesday: Rom 204\n' >> rooms.md && git commit -q -am "Add Tuesday room"
git switch -q main
printf 'Friday: Quiz\n' > notices.md && git add notices.md && git commit -q -m "Add notices"
git log --oneline --graph --all
```

```text output
* 824a2d1 Add notices
| * ab2470c Add Tuesday room
| * ed003c3 Add rooms
|/
* d875f71 Add timetable
```

### 2. ब्रांच को main पर rebase करें, और समीक्षा के लिए पुश करें

```bash run
git switch -q rooms
before=$(git rev-parse --short HEAD)
git rebase -q main
git log --oneline --graph --all
echo "Add Tuesday room was $before, is now $(git rev-parse --short HEAD)"
git push -q -u origin rooms
```

```text output
* 06899aa Add Tuesday room
* c41b70c Add rooms
* 824a2d1 Add notices
* d875f71 Add timetable
Add Tuesday room was ab2470c, is now 06899aa
```

एक सीधी रेखा: ब्रांच अब "Add notices" के बाद शुरू होती है, मानो आपने अपना काम आज ही शुरू किया हो। कमिट की **ID नई** हैं — वही बदलाव, एक नए पैरेंट पर। यहाँ rebase करना ठीक था, क्योंकि ब्रांच अभी किसी और के पास नहीं थी; उसके बाद आपने उसे पुश किया।

### 3. एक साथी आपकी ब्रांच में कुछ जोड़ता है

```bash run
git clone -q ../origin.git ../teammate && cd ../teammate
git switch -q rooms
printf 'Wednesday: Room 310\n' >> rooms.md
git commit -q -am "Add Wednesday room" && git push -q
cd ../work
```

आपने fetch नहीं किया, इसलिए आपकी प्रति को इस कमिट के बारे में पता नहीं है।

### 4. एक टाइपो को साफ़-सुथरे तरीके से ठीक करें

एक टाइपो है — "Rom 204"। "fix typo" नाम का कमिट बनाने के बजाय, सुधार को उस कमिट का हिस्सा चिह्नित करें जिसने टाइपो डाला था, फिर एक autosquash rebase को उसे उसमें मिलाने दें:

```bash run
sed -i.bak 's/Rom 204/Room 204/' rooms.md && rm rooms.md.bak
git commit -q -a --fixup HEAD
git log --oneline main..rooms
GIT_SEQUENCE_EDITOR=true git rebase -q -i --autosquash main
git log --oneline main..rooms
cat rooms.md
```

```text output
5048102 fixup! Add Tuesday room
06899aa Add Tuesday room
c41b70c Add rooms
a6cc846 Add Tuesday room
c41b70c Add rooms
Monday: Room 101
Tuesday: Room 204
```

- `--fixup HEAD` ने नए कमिट का शीर्षक `fixup! Add Tuesday room` रखा।
- `git rebase -i --autosquash` ने एक todo list तैयार की, जो fixup को उसके लक्ष्य कमिट में मिला देती है। `GIT_SEQUENCE_EDITOR=true` उस सूची को जैसी है वैसी ही स्वीकार कर लेता है; इसके बिना चलाने पर Git सूची को आपके एडिटर में खोलता है, ताकि आप ख़ुद भी कमिट का क्रम बदल सकें, उनके संदेश दोबारा लिख सकें या उन्हें squash कर सकें।
- अब आपकी ब्रांच में दो साफ़ कमिट हैं। लेकिन आपने **वे कमिट दोबारा लिख दिए हैं, जिन्हें आप पहले ही पुश कर चुके थे**।

### 5. दोबारा लिखा गया इतिहास पुश करें — सावधानी से

```bash run
git push -q 2> /dev/null || echo "normal push: rejected"
git push --force-with-lease 2> push.log && echo "pushed" || grep -o 'stale info' push.log
git fetch -q
git log --oneline -n 1 origin/rooms
```

```text output
normal push: rejected
stale info
560150f Add Wednesday room
```

- सामान्य पुश अस्वीकार हो जाता है: रिमोट ब्रांच में ऐसे कमिट हैं जो आपकी ब्रांच में नहीं हैं।
- `--force-with-lease` भी अस्वीकार हो जाता है (*stale info*): रिमोट ब्रांच अब वहाँ नहीं है, जहाँ आपकी प्रति, `origin/rooms`, कहती थी। सादा `--force` उसे ओवरराइट कर देता — **बिना किसी चेतावनी के साथी का कमिट मिटाकर**।
- `git fetch` के बाद आप देख सकते हैं कि आप क्या नष्ट कर देते। समाधान यह है कि उस कमिट को अपनी ब्रांच में लाएँ — उदाहरण के लिए `git rebase origin/rooms`, और `rooms.md` पर आया conflict सुलझाएँ — और उसके बाद ही पुश करें; या, इससे बेहतर, अपने साथी से तय कर लें कि जिस ब्रांच पर आप दोनों काम करते हैं, उसे दोबारा नहीं लिखा जाएगा।

## आम गलतियाँ

- **साझा ब्रांच को rebase करना।** `main` को, या किसी ऐसी ब्रांच को जिस पर दूसरे काम करते हैं, rebase करने से सबके इतिहास अलग-अलग दिशाओं में बँट जाते हैं। केवल अपना वह काम rebase करें, जो किसी के साथ साझा नहीं है; साझा ब्रांच पर मर्ज या revert करें।
- **`--force-with-lease` के बजाय `--force`।** सादा force रिमोट पर जो कुछ भी है, उसे ओवरराइट कर देता है।
- **conflict के बीच में हार मान लेना।** Rebase हर conflict वाले कमिट पर रुकता है; उसे ठीक करें, `git add`, `git rebase --continue` — या जहाँ से शुरू किया था वहाँ लौटने के लिए `git rebase --abort`।
- **यह सोचना कि rebase ने काम नष्ट कर दिया।** पुराने कमिट कुछ समय तक `git reflog` के ज़रिए अब भी पहुँच में रहते हैं।

## असली सिस्टम में यह कहाँ आता है

GitHub का **Rebase and merge** बटन और कई टीमों का "समीक्षा से पहले rebase करें" नियम ठीक यही इस्तेमाल करते हैं; **GitHub** पर protected branches आमतौर पर `main` पर force push को पूरी तरह मना करती हैं, और **GitHub Actions** हर दोबारा लिखे गए पुश पर checks फिर से चलाता है।
