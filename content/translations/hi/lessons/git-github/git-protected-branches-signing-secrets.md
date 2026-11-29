---
lesson: git-protected-branches-signing-secrets
track: git-github
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Protected branches, साइन किए गए कमिट और secret scanning
learning_objectives:
  - SSH key से कमिट साइन करें और हस्ताक्षरों (signatures) की पुष्टि करें, और समझाएँ कि हस्ताक्षर क्या साबित करता है और क्या नहीं।
  - pre-commit hook से सीक्रेट को कमिट होने से पहले ही रोकें, और समझाएँ कि GitHub के push protection की ज़रूरत फिर भी क्यों है।
  - main के लिए branch protection के नियम चुनें, और बताएँ कि हर नियम क्या रोकता है।
self_check:
  - id: what-signature-proves
    prompt: एक कमिट आशा की key से साइन किया गया है और उसकी जाँच सही (good) निकलती है। इससे आपको क्या पता चलता है?
    options:
      - { id: a, text: "कि कोड सही और सुरक्षित है" }
      - { id: b, text: "कि जिसके पास भी आशा की private key है, उसी ने ठीक यह कमिट बनाया, और बाद में इसे बदला नहीं गया — यह नहीं कि बदलाव अच्छा है" }
      - { id: c, text: "कुछ नहीं: कोई भी git config में आशा का नाम टाइप कर सकता है" }
    explanation: git config में लेखक का नाम कुछ भी हो सकता है; हस्ताक्षर कमिट को एक key से जोड़ता है। यह स्रोत और अखंडता (integrity) साबित करता है, गुणवत्ता नहीं — समीक्षा और टेस्ट अब भी ज़रूरी हैं।
  - id: hook-vs-server
    prompt: आपके पास एक pre-commit hook है जो सीक्रेट रोकता है। फिर GitHub का push protection भी क्यों चालू करें?
    options:
      - { id: a, text: "Hooks, git clone के साथ कॉपी नहीं होते और --no-verify से छोड़े जा सकते हैं; सर्वर-साइड जाँच हर पुश पर लागू होती है" }
      - { id: b, text: "Hooks केवल Windows पर काम करते हैं" }
      - { id: c, text: "Push protection ज़्यादा तेज़ है" }
    explanation: लोकल hooks ईमानदार लोगों को गलतियाँ जल्दी पकड़ने में मदद करते हैं। केवल सर्वर पर लागू की गई जाँचें ही हर किसी पर, हर बार लागू होती हैं।
  - id: rules
    prompt: Protected branch का कौन-सा नियम किसी को main का इतिहास दोबारा लिखने से रोकता है?
    options:
      - { id: a, text: "Require status checks before merging" }
      - { id: b, text: "force push को बंद ही रहने देना (protected branch के लिए यही डिफ़ॉल्ट है) — और ब्रांच मिटाने की अनुमति न देना" }
      - { id: c, text: "Require conversation resolution" }
    explanation: पुश की गई ब्रांच को दोबारा लिखने के लिए force push चाहिए। Protected branches पर force push या ब्रांच मिटाने की अनुमति नहीं होती, जब तक आप ये विकल्प चालू न करें।
---

## एक वाक्य में मूल विचार

`main` की रक्षा परतों में करें: कमिट को **साइन** करें, ताकि उनके स्रोत की पुष्टि हो सके, सीक्रेट को आपकी मशीन से निकलने से पहले ही **रोकें**, और सर्वर पर **branch protection** को हर किसी के लिए समीक्षा, checks और इतिहास दोबारा न लिखे जाने की शर्तें लागू करने दें।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

किसी स्कूल की ट्रॉफ़ी वाली अलमारी की तीन तरह से रक्षा होती है: हर ट्रॉफ़ी के साथ एक हस्ताक्षर किया हुआ प्रमाणपत्र है (साइन किए गए कमिट), चौकीदार दरवाज़े पर बैग जाँचता है ताकि कोई ख़तरनाक चीज़ अंदर न आए (सीक्रेट की जाँच), और अलमारी केवल प्रधानाचार्य के दफ़्तर से, दो शिक्षकों की मौजूदगी में खुल सकती है (protected branches)।

यह उदाहरण कहाँ टूटता है: आपकी अपनी मशीन पर बैग की जाँच स्वैच्छिक है — कोई भी उसे छोड़ सकता है — इसीलिए सर्वर भी जाँच करता है।

## यह कौन-सी समस्या हल करता है

कोई भी `user.name` में किसी का भी नाम डाल सकता है, किसी सार्वजनिक रिपॉज़िटरी में लीक हुआ टोकन ढूँढकर उसका दुरुपयोग किया जा सकता है, और एक force push हफ़्ते भर का काम मिटा सकता है। सॉफ़्टवेयर शिप करने वाली टीमों को यह जानना होता है कि किसने क्या बदला, क्रेडेंशियल्स को इतिहास से बाहर रखना होता है, और यह पक्का करना होता है कि `main` के हर बदलाव की समीक्षा और टेस्टिंग हुई हो।

## यह कैसे काम करता है

```diagram steps=git-github/protection-layers
```

- **साइन किए गए कमिट।** `git commit -S` आपकी private key (GPG, SSH या S/MIME) से कमिट को साइन करता है। जिसके पास भी मेल खाती public key है, वह जाँच सकता है कि कमिट बदला नहीं गया है और उसी key से बनाया गया था; जब key आपके अकाउंट में होती है, तो GitHub ऐसे कमिट को **Verified** दिखाता है।
- **सीक्रेट की जाँच।** एक लोकल pre-commit hook ऐसे कमिट अस्वीकार कर सकता है जिनमें private keys या टोकन हों। GitHub का **push protection** पुश में जाने-पहचाने सीक्रेट फ़ॉर्मैट खोजता है और उन्हें रिपॉज़िटरी तक पहुँचने से पहले रोक देता है।
- **Protected branches।** किसी ब्रांच पर लगे नियम approvals के साथ pull request, पास होते status checks, साइन किए गए कमिट और linear history अनिवार्य कर सकते हैं; force push और ब्रांच मिटाने की अनुमति नहीं होती, जब तक आप इनकी अनुमति न दें। GitHub के दस्तावेज़ बताते हैं कि हर प्लान कौन-से नियमों का समर्थन करता है।

## ख़ुद करके देखें

> **लोकल लैब** — एक नई अभ्यास रिपॉज़िटरी और एक फेंक दी जाने वाली SSH key, जो केवल इस पाठ के लिए इस्तेमाल होती है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है। ब्रांच की सुरक्षा और push protection GitHub पर सेट किए जाते हैं (चरण 5)।

### 1. एक साइनिंग key, केवल इस पाठ के लिए

```bash run
mkdir signing-practice && cd signing-practice
git init -q -b main
ssh-keygen -q -t ed25519 -N '' -C "$(git config user.email)" -f lesson-signing-key
git config gpg.format ssh
git config user.signingkey "$PWD/lesson-signing-key.pub"
printf '%s %s\n' "$(git config user.email)" "$(cat lesson-signing-key.pub)" > allowed_signers
git config gpg.ssh.allowedSignersFile "$PWD/allowed_signers"
ls
```

```text output
allowed_signers
lesson-signing-key
lesson-signing-key.pub
```

- `ssh-keygen` ने एक key pair बनाया: `lesson-signing-key` **private** है (इसे कभी साझा या कमिट न करें), `.pub` public है। `-N ''` का मतलब है कोई passphrase नहीं — यह केवल फेंक दी जाने वाली अभ्यास key के लिए स्वीकार्य है।
- `gpg.format ssh` Git को SSH से साइन करने के लिए कहता है; `user.signingkey` key का नाम बताता है।
- `allowed_signers` बताता है कि कौन-सी public key किस ईमेल की है, ताकि Git हस्ताक्षरों की *पुष्टि* कर सके।

ये सेटिंग केवल इसी रिपॉज़िटरी के लिए हैं (कोई `--global` नहीं)।

### 2. एक साइन किया हुआ कमिट और एक बिना साइन किया हुआ

```bash run
printf 'notes\n' > notes.md
git add notes.md && git commit -q -S -m "Add notes (signed)"
printf 'more\n' >> notes.md
git commit -q -am "Add more (not signed)"
git log --format='%G? %s'
git verify-commit HEAD~1 2>&1 | sed 's/SHA256:.*/SHA256:…/'
```

```text output
N Add more (not signed)
G Add notes (signed)
Good "git" signature for asha@example.edu with ED25519 key SHA256:…
```

`%G?` हस्ताक्षर की स्थिति दिखाता है: **G** यानी सही (good), **N** यानी कोई नहीं (none)। (साइन किए गए कमिट को हर बार चलाने पर अलग ID मिलती है, क्योंकि हस्ताक्षर कमिट का हिस्सा होता है — इसलिए यह सूची ID नहीं दिखाती।) `git verify-commit` ने हस्ताक्षर की जाँच `allowed_signers` के आधार पर की। GitHub पर अपनी सेटिंग में public key को *signing key* के रूप में अपलोड करें, और साइन किए गए कमिट **Verified** दिखेंगे। हर कमिट साइन करने के लिए `commit.gpgsign true` सेट करें।

### 3. सीक्रेट को बाहर रखने वाला एक hook

Private key रिपॉज़िटरी फ़ोल्डर में ही पड़ी है। एक लापरवाह `git add -A` उसे कमिट कर देगा:

```bash run
cat > .git/hooks/pre-commit <<'EOF'
#!/bin/sh
# Refuse commits whose staged changes contain a private key or a likely access key.
if git diff --cached -U0 | grep -E 'BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}' > /dev/null; then
  echo "pre-commit: this commit contains something that looks like a secret; remove it and try again" >&2
  exit 1
fi
EOF
chmod +x .git/hooks/pre-commit
git add -A
git commit -q -m "Add everything" || echo "commit refused"
git reset -q
printf 'lesson-signing-key\n' > .gitignore
git add .gitignore && git commit -q -m "Ignore the private key"
git status --short
```

```text output
pre-commit: this commit contains something that looks like a secret; remove it and try again
commit refused
?? allowed_signers
?? lesson-signing-key.pub
```

- Hook ने stage किए गए बदलावों में `BEGIN OPENSSH PRIVATE KEY` देखा और कमिट अस्वीकार कर दिया। `git reset` ने सब कुछ फिर से unstage कर दिया।
- अब `.gitignore` private key को `git add -A` से बाहर रखता है। Public key और `allowed_signers` साझा करना सुरक्षित है।
- `AKIA` वह prefix है जो AWS के दस्तावेज़ access key IDs के लिए बताते हैं, इसलिए hook ऐसे `AKIA` को भी खोजता है जिसके बाद 16 बड़े अक्षर या अंक हों। असली secret scanners ऐसे सैकड़ों फ़ॉर्मैट पहचानते हैं।

### 4. सर्वर को भी जाँच क्यों करनी चाहिए

```bash run
printf 'token = AKIAABCDEFGHIJKLMNOP\n' > config.ini
git add config.ini
git commit -q --no-verify -m "Add config" && echo "committed anyway, with --no-verify"
git log --oneline -n 1 --format=%s
```

```text output
committed anyway, with --no-verify
Add config
```

`--no-verify` ने hook को छोड़ दिया, और नकली key अब इतिहास में है। Hooks, `git clone` के साथ भी नहीं जाते। इसीलिए GitHub का push protection, जो सर्वर पर हर पुश के लिए चलता है, मायने रखता है — और इसीलिए पुश हो चुके सीक्रेट को केवल मिटाना नहीं, बल्कि रद्द (revoke) करना ज़रूरी है (लैब *Diagnose an accidental commit and recover safely* देखें)।

### 5. GitHub पर: main की रक्षा करें (वैकल्पिक)

जिस रिपॉज़िटरी के आप एडमिन हैं, उसमें `main` के लिए **Settings → Branches → Add branch protection rule** (या एक ruleset) खोलें, और कम से कम एक approval के साथ **Require a pull request before merging**, **Require status checks to pass** (अपना CI job चुनें), और **Require signed commits** चालू करें। **Allow force pushes** और **Allow deletions** बंद रहने दें। **Settings → Code security** के तहत **secret scanning** और **push protection** चालू करें। GitHub के दस्तावेज़ बताते हैं कि इनमें से कौन-से विकल्प हर प्लान पर सार्वजनिक और निजी रिपॉज़िटरी के लिए उपलब्ध हैं।

## आम गलतियाँ

- **Private key कमिट कर देना।** Private हिस्सा कभी आपकी मशीन से बाहर नहीं जाना चाहिए; केवल `.pub` फ़ाइल साझा की जाती है।
- **"Verified" को "सुरक्षित" मान लेना।** हस्ताक्षर यह साबित करता है कि कमिट किसने बनाया, यह नहीं कि बदलाव अच्छा है।
- **केवल hooks पर निर्भर रहना।** वे वैकल्पिक और लोकल होते हैं; नियम सर्वर पर लागू करें।
- **डिफ़ॉल्ट रूप से एडमिन को सुरक्षा नियमों से छूट देना।** तब सबसे ताकतवर अकाउंट ही सबसे कम सुरक्षित होते हैं; छूट कम और सोच-समझकर दें।

## असली सिस्टम में यह कहाँ आता है

अनिवार्य status checks आमतौर पर **GitHub Actions** jobs होते हैं; डिप्लॉयमेंट (**Jenkins**, **GitHub Actions** environments) यह शर्त रख सकते हैं कि `main` पर केवल साइन किए गए और समीक्षा किए गए कमिट ही रिलीज़ हों; और लीक हुए क्रेडेंशियल्स पर प्रतिक्रिया — रद्द करना, बदलना, जाँच करना — हर टीम की सुरक्षा runbook का हिस्सा है।
