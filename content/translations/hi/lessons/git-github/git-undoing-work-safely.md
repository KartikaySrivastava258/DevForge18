---
lesson: git-undoing-work-safely
track: git-github
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: काम को सुरक्षित रूप से वापस लेना
learning_objectives:
  - git restore से बदलाव हटाएँ, और git restore --staged से किसी फ़ाइल को unstage करें।
  - git reset --soft, --mixed और --hard से लोकल कमिट वापस लें, और बताएँ कि हर एक क्या बनाए रखता है।
  - जो कमिट दूसरों के पास पहले से है, उसे git revert से वापस लें, और समझाएँ कि वहाँ reset क्यों गलत है।
self_check:
  - id: restore
    prompt: आपने notes.md बदली है और अपने बदलाव फेंककर पिछला कमिट किया हुआ वर्ज़न वापस चाहते हैं। कौन-सी कमांड?
    options:
      - { id: a, text: "git restore notes.md" }
      - { id: b, text: "git revert notes.md" }
      - { id: c, text: "git reset --soft HEAD~1" }
    explanation: फ़ाइल के नाम के साथ git restore आपके फ़ोल्डर की फ़ाइल को index वाले वर्ज़न से बदल देता है (अगर कुछ stage नहीं है, तो पिछले कमिट वाले वर्ज़न से)। बदलाव हमेशा के लिए चले जाते हैं — Git ने उन्हें कभी सहेजा ही नहीं था।
  - id: soft-vs-hard
    prompt: git reset --soft HEAD~1 और git reset --hard HEAD~1 में क्या अंतर है?
    options:
      - { id: a, text: "कोई अंतर नहीं है" }
      - { id: b, text: "दोनों ब्रांच को एक कमिट पीछे ले जाते हैं; --soft उस कमिट के बदलावों को stage किया हुआ रखता है, --hard उन्हें staging area और आपके फ़ोल्डर से भी बाहर फेंक देता है" }
      - { id: c, text: "--soft केवल पुश किए गए कमिट पर काम करता है" }
    explanation: --soft केवल ब्रांच को खिसकाता है; --mixed (डिफ़ॉल्ट) staging area को भी रीसेट करता है; --hard आपकी फ़ाइलों को भी रीसेट करता है। --hard ही वह विकल्प है जो बिना कमिट किया काम नष्ट कर सकता है।
  - id: shared
    prompt: आपने साझा main ब्रांच पर जो कमिट पुश किया, उससे कुछ टूट गया। साथी उसे पहले ही pull कर चुके हैं। आप उसे कैसे वापस लेंगे?
    options:
      - { id: a, text: "git reset --hard HEAD~1 और git push --force" }
      - { id: b, text: "git revert <commit> और फिर पुश: एक नया कमिट जो बदलाव को उलट देता है, ताकि किसी का इतिहास दोबारा न लिखा जाए" }
      - { id: c, text: "रिपॉज़िटरी मिटाएँ और उसे फिर से clone करें" }
    explanation: Reset इतिहास को दोबारा लिखता है; जिन साथियों के पास वह कमिट पहले से है, उनकी ब्रांच अलग-अलग दिशाओं में बँट (diverge) जाएँगी, और force push उनका काम ओवरराइट कर सकता है। इसके बजाय revert इतिहास में जोड़ता है, जो साझा ब्रांच पर सुरक्षित है।
---

## एक वाक्य में मूल विचार

कोई बदलाव जिस-जिस जगह हो सकता है, उसके लिए Git के पास अलग "undo" है — आपके फ़ोल्डर और staging area के लिए `restore`, उन कमिट के लिए `reset` जो केवल आपके पास हैं, और उन कमिट के लिए `revert` जो दूसरों के पास पहले से हैं — और सही कमांड चुनना ही जल्दी हुए सुधार और खोए हुए काम के बीच का अंतर है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

आप एक निबंध लिख रहे हैं। जो वाक्य आपने अभी जमा नहीं किया, उसे काटना आसान है (यह `restore` है)। "जमा करने वाले" ढेर से कोई पन्ना वापस लेना भी आसान है (`reset`)। लेकिन जब शिक्षक आपके निबंध की पूरी कक्षा के लिए फ़ोटोकॉपी कर चुके हों, तो आप हर किसी की प्रति से वह पन्ना नहीं निकाल सकते — इसके बजाय आप एक सुधार-पत्र जमा करते हैं (`revert`)।

यह उदाहरण कहाँ टूटता है: `reset` के बाद भी Git पुराने कमिट कुछ समय तक रखता है, इसलिए लोकल गलतियाँ अक्सर ठीक की जा सकती हैं (लैब *Diagnose an accidental commit and recover safely* देखें)।

## यह कौन-सी समस्या हल करता है

हर कोई कभी गलत चीज़ कमिट कर देता है, गलत फ़ाइल stage कर देता है, या कोई बग पुश कर देता है। ज़रूरत से ज़्यादा ताकतवर undo इस्तेमाल करने से वह काम मिट जाता है जो आप रखना चाहते थे; साझा ब्रांच पर `reset` इस्तेमाल करने से आपके साथियों का इतिहास बिगड़ जाता है। कौन-सी कमांड किस स्थिति में सही है, यह जानने से गलतियाँ सस्ती पड़ती हैं।

## यह कैसे काम करता है

```diagram steps=git-github/undo-map
```

- **Working फ़ोल्डर** — वे बदलाव जो आपने stage नहीं किए। `git restore <file>` पिछला कमिट किया हुआ (या stage किया हुआ) वर्ज़न वापस रख देता है; आपके बदलाव कहीं सहेजे नहीं जाते।
- **Staging area** — अगले कमिट में जो होगा। `git restore --staged <file>` किसी फ़ाइल को उससे बाहर निकालता है और आपके बदलाव बनाए रखता है।
- **लोकल कमिट** — `git reset` ब्रांच को पीछे ले जाता है। `--soft` बदलावों को stage किया हुआ रखता है, `--mixed` (डिफ़ॉल्ट) उन्हें आपके फ़ोल्डर में रखता है, `--hard` उन्हें फेंक देता है।
- **पुश किए गए कमिट** — `git revert <commit>` एक *नया* कमिट दर्ज करता है, जो पुराने को उलट देता है। इतिहास केवल बढ़ता है, इसलिए हर कोई उसे बस pull कर सकता है।

## ख़ुद करके देखें

> **लोकल लैब** — एक नई अभ्यास रिपॉज़िटरी। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. तीन कमिट वाली एक रिपॉज़िटरी

```bash run
mkdir undo-practice && cd undo-practice
git init -q -b main
for week in 1 2 3; do echo "Week $week notes" > "week$week.md"; git add "week$week.md"; git commit -q -m "Add week $week"; done
git log --oneline
```

```text output
5c3db4d Add week 3
8718431 Add week 2
bb50f0a Add week 1
```

### 2. बदलाव हटाएँ, और किसी फ़ाइल को unstage करें

```bash run
echo "a line I regret" >> week3.md
git restore week3.md
cat week3.md
echo "secret=12345" > local.env
git add local.env
git restore --staged local.env
git status --short
```

```text output
Week 3 notes
?? local.env
```

- `git restore week3.md` ने कमिट किया हुआ वर्ज़न वापस रख दिया; जिस पंक्ति पर पछतावा था, वह चली गई और वापस नहीं पाई जा सकती।
- `git restore --staged local.env` ने फ़ाइल को अगले कमिट से बाहर निकाल दिया। फ़ाइल अब भी मौजूद है (`??`, untracked) — इसके बाद इसे `.gitignore` में जोड़ें।

### 3. काम बनाए रखते हुए एक लोकल कमिट वापस लें

```bash run
rm local.env
echo "Week 4 notes (draft)" > week4.md
git add week4.md && git commit -q -m "Add week 4"
git reset --soft HEAD~1
git log --oneline -n 1
git status --short
```

```text output
5c3db4d Add week 3
A  week4.md
```

कमिट `main` से चला गया है, लेकिन उसका बदलाव अब भी **stage किया हुआ** है (पहले कॉलम में `M`) — सुधारकर फिर से कमिट करने के लिए तैयार (`A`: एक नई फ़ाइल, stage की हुई)। `HEAD~1` का मतलब है "`HEAD` से एक कमिट पहले"।

### 4. reset के तीन स्तर

```bash run
git commit -q -m "Add week 4"
for mode in soft mixed hard; do
  git reset -q --$mode HEAD~1
  echo "--$mode: branch at '$(git log -1 --format=%s)', status: '$(git status --short)', week4.md: $([ -f week4.md ] && echo kept || echo deleted)"
  git reset -q --hard ORIG_HEAD
done
```

```text output
--soft: branch at 'Add week 3', status: 'A  week4.md', week4.md: kept
--mixed: branch at 'Add week 3', status: '?? week4.md', week4.md: kept
--hard: branch at 'Add week 3', status: '', week4.md: deleted
```

तीनों ब्रांच को एक कमिट पीछे ले जाते हैं। `--soft` बदलाव को stage किया हुआ छोड़ता है, `--mixed` बिना stage किया (नई फ़ाइल फिर से untracked हो जाती है, `??`), और `--hard` उसे आपके फ़ोल्डर से भी हटा देता है। (`ORIG_HEAD` वह जगह है जहाँ reset से पहले `HEAD` था; लूप हर कोशिश के बीच कमिट को वापस रखने के लिए इसी का इस्तेमाल करता है।)

### 5. वह कमिट वापस लें जो दूसरों के पास पहले से है

मान लीजिए "Add week 2" पुश हो गया था और साथियों ने उसे pull कर लिया — फिर पता चला कि वह गलत था:

```bash run
git revert --no-edit HEAD~2
git log --oneline -n 2
ls
```

```text output
[main d25e5b3] Revert "Add week 2"
 Date: …
 1 file changed, 1 deletion(-)
 delete mode 100644 week2.md
d25e5b3 Revert "Add week 2"
e385608 Add week 4
week1.md
week3.md
week4.md
```

खराब कमिट अब भी इतिहास में है, और उसके बाद एक नया कमिट है जो ठीक उसी बदलाव को उलट देता है — बाद का काम (हफ़्ते 3 और 4) बना रहता है। कोई भी इसे pull कर सकता है; किसी का इतिहास दोबारा नहीं लिखा गया।

## आम गलतियाँ

- **बिना कमिट किए काम के साथ `git reset --hard`।** जो बदलाव कभी कमिट नहीं हुए, वे reflog में नहीं होते और वापस नहीं पाए जा सकते। पहले कमिट या stash करें।
- **पुश की गई ब्रांच को reset करना।** अब आपकी ब्रांच और बाकी सबकी ब्रांच मेल नहीं खातीं; इसे ठीक करने के लिए किया गया force push उनके कमिट मिटा सकता है। इसके बजाय revert करें।
- **आदतन `git restore .`।** यह फ़ोल्डर के *हर* बिना stage किए बदलाव को हटा देता है। पहले `git status` देखें।
- **दस्तावेज़ पढ़े बिना किसी मर्ज को revert करना।** मर्ज कमिट को revert करने के लिए `-m` चाहिए, जो बताता है कि कौन-सा पैरेंट रखना है; पहले `git revert` का मैनुअल पढ़ें।

## असली सिस्टम में यह कहाँ आता है

**GitHub** पर protected branches आमतौर पर force push की अनुमति नहीं देतीं, जिससे `main` पर कुछ वापस लेने का एकमात्र तरीका `revert` रह जाता है — और revert भी किसी दूसरे बदलाव की तरह pull request और **GitHub Actions** checks से होकर जाता है। डिप्लॉयमेंट पाइपलाइन (**Jenkins**, **Argo**, **GitHub Actions**) अक्सर revert करके और दोबारा डिप्लॉय करके रोलबैक करती हैं।
