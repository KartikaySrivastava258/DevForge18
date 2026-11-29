---
lesson: git-remotes-push-pull
track: git-github
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: रिमोट के ज़रिए काम साझा करना, push और pull
learning_objectives:
  - समझाएँ कि रिमोट क्या है और origin का क्या मतलब है।
  - git push से कमिट प्रकाशित करें और एक upstream ब्रांच सेट करें।
  - git fetch और git pull के बीच का अंतर समझाएँ, और "behind by 1 commit" को पढ़कर समझें।
  - एक लोकल रिपॉज़िटरी को GitHub से जोड़ें और बिना पासवर्ड के प्रमाणीकरण (authentication) करें।
self_check:
  - id: fetch-vs-pull
    prompt: git fetch और git pull में क्या अंतर है?
    options:
      - { id: a, text: "दोनों एक जैसे हैं; pull बस नया नाम है" }
      - { id: b, text: "fetch नए कमिट डाउनलोड करता है और origin/main को अपडेट करता है, लेकिन आपकी ब्रांच और फ़ाइलों को नहीं छूता; pull, fetch करता है और फिर बदलावों को आपकी ब्रांच में जोड़ देता है" }
      - { id: c, text: "fetch आपके कमिट अपलोड करता है; pull दूसरों के कमिट डाउनलोड करता है" }
    explanation: git fetch केवल रिमोट की स्थिति की आपकी प्रति (origin/main) को अपडेट करता है, ताकि आप कुछ भी बदलने से पहले जाँच सकें। git pull एक fetch है, जिसके बाद वे कमिट आपकी मौजूदा ब्रांच में जोड़े जाते हैं — यहाँ, एक fast-forward से।
  - id: behind
    prompt: git fetch के बाद git status कहता है, "Your branch is behind 'origin/main' by 1 commit, and can be fast-forwarded."। क्या हुआ?
    options:
      - { id: a, text: "आपने एक कमिट बनाया है, जो अभी पुश नहीं हुआ है" }
      - { id: b, text: "किसी ने एक कमिट पुश किया है जो अभी आपके पास लोकल रूप से नहीं है, और आपके पास कोई टकराने वाला लोकल कमिट नहीं है, इसलिए Git बस आपकी ब्रांच को आगे बढ़ा सकता है" }
      - { id: c, text: "आपके working tree में बिना सहेजे बदलाव हैं" }
    explanation: Behind का मतलब है कि रिमोट में ऐसे कमिट हैं जो आपके पास नहीं हैं। "Can be fast-forwarded" का मतलब है कि तब से आपकी ब्रांच में अपना कोई कमिट नहीं है, इसलिए git pull उन्हें शामिल करने के लिए उसे बस आगे बढ़ा देता है — मर्ज की ज़रूरत नहीं।
  - id: origin
    prompt: origin क्या है?
    options:
      - { id: a, text: "एक विशेष सर्वर, जिसे हर Git रिपॉज़िटरी को इस्तेमाल करना ही पड़ता है" }
      - { id: b, text: "उस रिमोट का प्रचलित छोटा नाम जिससे आपने clone किया या जिससे सबसे पहले जुड़े; आप इसे कोई भी नाम दे सकते थे" }
      - { id: c, text: "रिपॉज़िटरी का पहला कमिट" }
    explanation: origin किसी रिमोट URL का बस एक नाम है। git clone इसे अपने-आप बनाता है, और परंपरा से लोग इसे अपने मुख्य रिमोट के लिए इस्तेमाल करते हैं। git remote -v हर रिमोट और उसका URL दिखाता है।
  - id: github-password
    prompt: आप HTTPS पर किसी GitHub रिपॉज़िटरी में पुश करते हैं और Git पासवर्ड माँगता है। आपको क्या इस्तेमाल करना चाहिए?
    options:
      - { id: a, text: "अपने GitHub अकाउंट का पासवर्ड" }
      - { id: b, text: "credential helper से साइन इन, एक personal access token, या SSH keys पर चले जाएँ — GitHub, Git कार्यों के लिए अकाउंट पासवर्ड स्वीकार नहीं करता" }
      - { id: c, text: "कुछ नहीं; पुश करने के लिए कभी प्रमाणीकरण की ज़रूरत नहीं होती" }
    explanation: GitHub ने Git कार्यों के लिए पासवर्ड से प्रमाणीकरण हटा दिया है। Git for Windows के साथ आने वाला credential manager आपको ब्राउज़र के ज़रिए साइन इन करा सकता है; वरना personal access token या SSH keys इस्तेमाल करें।
---

## एक वाक्य में मूल विचार

**रिमोट** आपकी रिपॉज़िटरी की एक और प्रति है, जो आमतौर पर GitHub जैसे किसी सर्वर पर होती है; `git push` आपके कमिट उस पर भेजता है और `git pull` दूसरों के कमिट वापस लाता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

मान लीजिए लाइब्रेरी में कक्षा की एक साझा कॉपी रखी है। हर किसी के पास घर पर उसकी एक फ़ोटोकॉपी है, जिसमें वे खुलकर लिखते हैं। जब आप एक पन्ना पूरा कर लेते हैं, तो लाइब्रेरी जाकर उसे साझा कॉपी में जोड़ देते हैं (*push*)। काम शुरू करने से पहले आप देखते हैं कि सहपाठियों ने क्या जोड़ा है और उसे अपनी कॉपी में उतार लेते हैं (*pull*)।

यह उदाहरण एक काम की जगह पर टूटता है: Git आपको किसी सहपाठी का पन्ना कभी चुपचाप मिटाकर उसकी जगह अपना पन्ना नहीं रखने देता। अगर किसी ने ऐसे पन्ने जोड़े हैं जो आपने नहीं देखे, तो Git आपका push तब तक अस्वीकार करता है, जब तक आप पहले उनके पन्ने pull न कर लें।

## यह कौन-सी समस्या हल करता है

अब तक आपका इतिहास एक ही कंप्यूटर पर है। अगर लैपटॉप खो जाए, तो काम भी चला जाता है, और कोई दूसरा योगदान नहीं दे सकता। रिमोट पूरी टीम को तालमेल बिठाने के लिए एक साझा प्रति देता है, और किसी दूसरी जगह रखे बैकअप का काम भी करता है। चूँकि हर clone में अब भी पूरा इतिहास होता है, इसलिए सर्वर उपलब्ध न होने पर भी टीम काम करती रह सकती है।

## यह कैसे काम करता है

```diagram steps=git-github/remotes
```


- **origin** आपके मुख्य रिमोट का प्रचलित नाम है।
- **origin/main** इस बात का आपका *लोकल रिकॉर्ड* है कि पिछली बार रिमोट से बात करते समय उसकी `main` ब्रांच कहाँ थी। यह केवल तब बदलता है, जब आप fetch, pull या push करते हैं।
- **git fetch** नए कमिट डाउनलोड करता है और `origin/main` को अपडेट करता है; आपकी अपनी ब्रांच और फ़ाइलें नहीं बदलतीं।
- **git pull** एक fetch चलाता है, फिर नए कमिट आपकी ब्रांच में जोड़ता है।
- **git push** आपके कमिट अपलोड करता है और रिमोट की ब्रांच को आगे बढ़ाता है — लेकिन केवल तब, जब इससे ऐसे कमिट न मिटें जो आपने नहीं देखे हैं।

## ख़ुद करके देखें

> **लोकल लैब, किसी अकाउंट की ज़रूरत नहीं** — पिछले पाठ के `student-notes` फ़ोल्डर में ही आगे बढ़ें। GitHub के बजाय आप बगल के एक फ़ोल्डर में एक *bare repository* को रिमोट के रूप में इस्तेमाल करेंगे। bare repository में इतिहास होता है, लेकिन काम करने वाली फ़ाइलें नहीं होतीं, और ठीक यही सर्वर रखता है। यहाँ की हर चीज़ GitHub के साथ भी काम करती है; आख़िरी हिस्सा वह एक बदलाव दिखाता है जिसकी ज़रूरत पड़ती है। Windows पर Git Bash इस्तेमाल करें।

### 1. एक रिमोट बनाएँ और उससे जुड़ें

```bash run
cd ..
git init --bare class-remote.git
```

```text output
Initialized empty Git repository in …/class-remote.git/
```

अब अपने प्रोजेक्ट में वापस जाएँ और रिमोट को `origin` नाम से दर्ज करें:

```bash run
cd student-notes
git remote add origin ../class-remote.git
git remote -v
```

```text output
origin	../class-remote.git (fetch)
origin	../class-remote.git (push)
```

### 2. अपने कमिट पुश करें

```bash run
git push -u origin main
```

```text output
To ../class-remote.git
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
```

`-u` (`--set-upstream` का छोटा रूप) आपकी लोकल `main` को `origin/main` से जोड़ता है, ताकि अब से सादा `git push` या `git pull` जाने कि कहाँ जाना है।

### 3. एक साथी clone करता है और योगदान देता है

मान लीजिए आप अपने साथी रवि हैं, जो अपने कंप्यूटर पर काम कर रहा है। वह साझा रिपॉज़िटरी clone करता है:

```bash run
cd ..
git clone class-remote.git ravi-copy
```

```text output
Cloning into 'ravi-copy'...
done.
```

रवि अपनी पहचान *केवल इस रिपॉज़िटरी के लिए* सेट करता है — `--global` नहीं, ताकि आपकी अपनी सेटिंग न बदलें — फिर कमिट और पुश करता है:

```bash run
cd ravi-copy
git config user.name "Ravi Kumar"
git config user.email "ravi@example.edu"
echo "Week 2: branches let work happen in parallel." >> README.md
git commit -am "Add week 2 summary"
```

```text output
[main 2a82dac] Add week 2 summary
 1 file changed, 1 insertion(+)
```

`-a` कमिट करने से पहले हर बदली हुई *ट्रैक की गई* फ़ाइल को stage कर देता है — यह एक शॉर्टकट है जो untracked फ़ाइलों को कभी शामिल नहीं करता। अब रवि पुश करता है; `-u` की ज़रूरत नहीं, क्योंकि `git clone` ने उसकी `main` को पहले ही `origin/main` से जोड़ दिया था:

```bash run
git push
```

```text output
To …/class-remote.git
   e557bd2..2a82dac  main -> main
```

### 4. रवि का काम fetch करें, फिर pull करें

अपनी प्रति में वापस आकर fetch करें और स्थिति जाँचें:

```bash run
cd ../student-notes
git fetch
git status
```

```text output
From ../class-remote
   e557bd2..2a82dac  main       -> origin/main
On branch main
Your branch is behind 'origin/main' by 1 commit, and can be fast-forwarded.
  (use "git pull" to update your local branch)

nothing to commit, working tree clean
```

आपकी फ़ाइलें अभी नहीं बदलीं: fetch ने केवल `origin/main` को अपडेट किया। अब कमिट को अपनी ब्रांच में जोड़ें:

```bash run
git pull
git log --oneline
```

```text output
Updating e557bd2..2a82dac
Fast-forward
 README.md | 1 +
 1 file changed, 1 insertion(+)
2a82dac Add week 2 summary
e557bd2 Ignore local environment file
59fcfba Add week 1 summary
856002e Add README with project title
```

*Fast-forward* का मतलब है कि आपकी ब्रांच बस आगे बढ़कर रवि के कमिट पर पहुँच गई, क्योंकि आपने अपना कोई नया कमिट नहीं बनाया था। जाँचें कि इसे किसने लिखा:

```bash run
git log -1 --format="%h %an: %s"
```

```text output
2a82dac Ravi Kumar: Add week 2 summary
```

`student-notes` और `class-remote.git` रखे रहें: GitHub Actions के पाठ इन्हीं से आगे बढ़ते हैं। `ravi-copy` आप मिटा सकते हैं।

### 5. यही काम GitHub के साथ करना

1. GitHub में साइन इन करें और एक नई, **ख़ाली** रिपॉज़िटरी बनाएँ (कोई README, लाइसेंस या `.gitignore` नहीं), उदाहरण के लिए `student-notes`।
2. `origin` को लोकल फ़ोल्डर के बजाय उस पर पॉइंट करें, फिर पुश करें:

   ```bash
   git remote set-url origin https://github.com/YOUR-USERNAME/student-notes.git
   git push -u origin main
   ```

3. जब Git प्रमाणीकरण माँगे, तो **अपना GitHub पासवर्ड इस्तेमाल न करें** — GitHub, Git कार्यों के लिए अकाउंट पासवर्ड स्वीकार नहीं करता। Git for Windows में एक credential manager शामिल है, जो आपको आपके ब्राउज़र के ज़रिए साइन इन कराता है। दूसरी जगहों पर personal access token इस्तेमाल करें, या SSH keys सेट अप करें और URL का `git@github.com:…` रूप इस्तेमाल करें। GitHub Docs हर विकल्प समझाते हैं।

## आम गलतियाँ

- **साथियों के पुश करने के बाद pull से पहले पुश करना।** Git उनके कमिट की रक्षा के लिए पुश अस्वीकार कर देता है; पहले pull करें, कोई conflict हो तो सुलझाएँ, फिर पुश करें।
- **यह मान लेना कि `git fetch` ने आपकी फ़ाइलें बदल दीं।** यह केवल `origin/main` को अपडेट करता है; बदलावों को अपनी ब्रांच में लाने के लिए `git pull` (या मर्ज) इस्तेमाल करें।
- **प्रॉम्प्ट पर GitHub पासवर्ड टाइप करना।** यह विफल होगा; credential manager, टोकन या SSH key इस्तेमाल करें।
- **README के साथ GitHub रिपॉज़िटरी बनाना** और फिर कोई मौजूदा प्रोजेक्ट पुश करना। दोनों इतिहासों में कोई साझा कमिट नहीं होता और पुश अस्वीकार हो जाता है। रिपॉज़िटरी ख़ाली बनाएँ, या पहले उसे clone करें और फिर अपनी फ़ाइलें जोड़ें।
- **टीम में सीधे `main` पर कमिट करना।** यहाँ यह काम करता है, लेकिन टीमें आमतौर पर ब्रांच पर काम करती हैं और pull request के ज़रिए मर्ज करती हैं — यही अगले पाठों का विषय है।

## असली सिस्टम में यह कहाँ आता है

GitHub पर पुश करने से ही बाकी इंजीनियरिंग वर्कफ़्लो शुरू होता है। कोई पुश एक **GitHub Actions** या **Jenkins** पाइपलाइन चला सकता है, जो टेस्ट चलाती है और एक **Docker** इमेज बनाती है; एक pull request कोड समीक्षा शुरू करता है; और protected branches पक्का करती हैं कि `main` केवल समीक्षा किए गए और पास होने वाले काम से ही बदले। इंफ़्रास्ट्रक्चर रिपॉज़िटरी भी इसी तरह काम करती हैं, इसलिए समीक्षा किया गया एक पुश **Terraform** के बदलाव लागू कर सकता है या **Kubernetes** पर एक नया वर्ज़न रोल आउट कर सकता है।
