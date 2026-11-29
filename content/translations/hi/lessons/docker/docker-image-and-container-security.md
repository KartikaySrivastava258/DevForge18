---
lesson: docker-image-and-container-security
track: docker
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: इमेज और कंटेनर की सुरक्षा
learning_objectives:
  - दिखाएँ कि जब तक अलग से न कहा जाए, कंटेनर root के रूप में चलते हैं, और उन्हें USER या --user की मदद से बिना विशेषाधिकार वाले यूज़र के रूप में चलाएँ।
  - read-only फ़ाइल सिस्टम, हटाई गई capabilities और no-new-privileges की मदद से सीमित करें कि सेंध लगा हुआ कंटेनर क्या कर सकता है।
  - किसी इमेज से एक "मिटाया गया" सीक्रेट और एक ENV पासवर्ड वापस निकालें, और समझाएँ कि सीक्रेट को कभी भी इमेज में क्यों नहीं बनाना चाहिए।
  - इसके बजाय कंटेनर को उसका सीक्रेट चलते समय, एक read-only फ़ाइल के रूप में दें।
self_check:
  - id: deleted-secret
    prompt: "एक Dockerfile में COPY . . है और उसके बाद RUN rm -f .env। क्या .env फ़ाइल इमेज से चली गई है?"
    options:
      - { id: a, text: "हाँ, rm ने उसे मिटा दिया" }
      - { id: b, text: "नहीं: वह अब भी COPY से बनी लेयर में रखी है; बाद की लेयर उसे केवल छिपाती है। इमेज जिसके पास भी है, वह उसे निकाल सकता है" }
      - { id: c, text: "केवल तब, जब इमेज किसी रजिस्ट्री में पुश की जाए" }
    explanation: लेयर जोड़ी जाती हैं, कभी बदली नहीं जातीं। .dockerignore से सीक्रेट को build context से बाहर रखें, और उन्हें चलते समय कंटेनर को दें।
  - id: root
    prompt: जब कंटेनर वैसे भी "अलग-थलग" है, तो उसके प्रोसेस को non-root यूज़र के रूप में क्यों चलाएँ?
    options:
      - { id: a, text: "यह तेज़ है" }
      - { id: b, text: "अगर कोई हमलावर प्रोसेस पर क़ब्ज़ा कर ले, तो कंटेनर के अंदर का root इमेज की फ़ाइलों में कुछ भी बदल सकता है, और होस्ट पर root बनने से केवल एक kernel बग या गलत कॉन्फ़िगरेशन दूर है" }
      - { id: c, text: "Docker root को स्वीकार नहीं करता" }
    explanation: अलगाव (isolation) बचाव की एक परत है, गारंटी नहीं। न्यूनतम अधिकार (least privilege) हर दूसरी गलती से होने वाले नुकसान को सीमित करता है।
  - id: env-secret
    prompt: एक Dockerfile में ENV DB_PASSWORD=… है। पासवर्ड कौन पढ़ सकता है?
    options:
      - { id: a, text: "केवल एप्लिकेशन" }
      - { id: b, text: "हर वह व्यक्ति जो इमेज pull या inspect कर सकता है — docker image inspect उसे दिखाता है — और उससे बने हर कंटेनर का हर प्रोसेस" }
      - { id: c, text: "कोई नहीं: ENV मान एन्क्रिप्ट किए जाते हैं" }
    explanation: ENV इमेज के कॉन्फ़िगरेशन का हिस्सा है। सीक्रेट चलते समय दें, और environment variables के बजाय फ़ाइलों (/run/secrets/…) को प्राथमिकता दें, क्योंकि environment variables लॉग, क्रैश रिपोर्ट और child processes में ज़्यादा आसानी से लीक होते हैं।
---

## एक वाक्य में मूल विचार

कोई कंटेनर उतना ही सुरक्षित है, जितना उसे करने की अनुमति है और जो उसकी इमेज में है: उसे **non-root** यूज़र के रूप में, **जितने कम हो सकें उतने विशेषाधिकारों** के साथ चलाएँ, और इमेज में कभी भी **सीक्रेट** न रखें, क्योंकि इमेज की लेयर उनमें कभी भी कॉपी की गई हर चीज़ रखती हैं।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक अस्थायी शिक्षक को एक कक्षा की चाबी मिलती है, पूरे स्कूल की मास्टर चाबी नहीं — अगर चाबी खो जाए, तो केवल एक कमरा ख़तरे में है। और आप तिजोरी का कोड कक्षा के व्हाइटबोर्ड पर लिखकर फिर उसे मिटाते नहीं: हर बार कुछ भी बदलने पर व्हाइटबोर्ड की फ़ोटो ली जाती है, और पुरानी फ़ोटो रखी जाती हैं।

एक कमरे की चाबी **न्यूनतम अधिकार (least privilege)** है; फ़ोटो **इमेज की लेयर** हैं।

यह उदाहरण कहाँ टूटता है: जिसे भी इमेज की प्रति मिलती है, उसे उसके साथ हर "फ़ोटो" मिल जाती है।

## यह कौन-सी समस्या हल करता है

एप्लिकेशन में बग होते ही हैं। जब कोई हमलावर कंटेनर के अंदर किसी बग का फ़ायदा उठाता है, तो कंटेनर की सेटिंग तय करती हैं कि नुकसान कितना बड़ा होगा: वह root है या नहीं, वह फ़ाइलें बदल सकता है या नहीं, वह kernel की कौन-सी सुविधाएँ इस्तेमाल कर सकता है। और इमेज दूर-दूर तक कॉपी होती हैं — रजिस्ट्री, लैपटॉप और CI कैश तक — इसलिए किसी इमेज में बनाया गया सीक्रेट व्यवहार में सार्वजनिक हो चुका होता है। ये दो आदतें दो सबसे आम कमियों को बंद करती हैं।

## यह कैसे काम करता है

```diagram steps=docker/security
```

- इमेज **root** के रूप में चलती हैं, जब तक Dockerfile में `USER` न लिखा हो या आप `--user` न दें। कई आधिकारिक इमेज, जैसे `node`, इसी काम के लिए एक बिना विशेषाधिकार वाला यूज़र (`node`, uid 1000) रखती हैं।
- `--read-only` कंटेनर के root फ़ाइल सिस्टम को read-only बना देता है; `--tmpfs /tmp` वहाँ एक छोटा, लिखने योग्य, मेमोरी में रहने वाला फ़ोल्डर जोड़ता है जहाँ ऐप को उसकी ज़रूरत हो।
- कंटेनर में root के पास Linux **capabilities** का एक समूह होता है (जैसे `CHOWN`)। `--cap-drop ALL` उन्हें हटा देता है; `--security-opt no-new-privileges` किसी प्रोसेस को बाद में विशेषाधिकार पाने से रोकता है (उदाहरण के लिए किसी setuid प्रोग्राम के ज़रिए)।
- हर `COPY`, `ADD` और `RUN` एक **लेयर** जोड़ता है। बाद की लेयर में कोई फ़ाइल मिटाने से वह छिप जाती है, लेकिन पहले की लेयर से हटती नहीं। `ENV` मान इमेज के कॉन्फ़िगरेशन में रखे जाते हैं।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Docker चाहिए। यहाँ के "सीक्रेट" इस पाठ के लिए गढ़े गए हैं। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है, और आख़िरी चरण आपकी बनाई हर चीज़ हटा देता है।

### 1. कंटेनर के अंदर आप कौन हैं?

```bash run
docker run --rm node:22-alpine sh -c 'echo "default: $(id -un), uid $(id -u)"'
docker run --rm --user node node:22-alpine sh -c 'echo "--user node: $(id -un), uid $(id -u)"'
```

```text output
default: root, uid 0
--user node: node, uid 1000
```

```bash run fails
docker run --rm --user node node:22-alpine sh -c 'echo changed > /etc/motd'
```

```text output
sh: can't create /etc/motd: Permission denied
```

root के रूप में यही कमांड एक सिस्टम फ़ाइल बदल देती। `node` के रूप में यह ऐसा नहीं कर सकती — और प्रोसेस पर क़ब्ज़ा करने वाला कोई हमलावर भी नहीं कर पाता।

### 2. वह छीन लें जिसकी प्रोसेस को ज़रूरत नहीं है

एक read-only root फ़ाइल सिस्टम, जिसमें मेमोरी में रहने वाला एक लिखने योग्य फ़ोल्डर है:

```bash run fails
docker run --rm --read-only --tmpfs /tmp alpine:3.20 sh -c 'exec 2>&1; echo note > /tmp/scratch && cat /tmp/scratch; echo changed > /etc/motd'
```

```text output
note
sh: can't create /etc/motd: Read-only file system
```

(`exec 2>&1` shell की त्रुटियों को उसके आउटपुट वाली धारा में ही भेजता है, ताकि वे उसी क्रम में दिखें जिसमें वे हुईं।)

Capabilities — यहाँ `CHOWN`, जो root को फ़ाइलें किसी दूसरे यूज़र को सौंपने देती है:

```bash run
docker run --rm alpine:3.20 sh -c 'touch /tmp/f && chown 1000 /tmp/f && echo "default capabilities: chown worked"'
```

```text output
default capabilities: chown worked
```

```bash run fails
docker run --rm --cap-drop ALL alpine:3.20 sh -c 'touch /tmp/f && chown 1000 /tmp/f && echo "chown worked"'
```

```text output
chown: /tmp/f: Operation not permitted
```

root होने के बावजूद, प्रोसेस अब `chown` का इस्तेमाल नहीं कर सकता। ज़्यादातर एप्लिकेशन — कोई वेब API, कोई worker — को *कोई भी* capability नहीं चाहिए; सबको हटा दें और केवल वही वापस जोड़ें जिसका आप कारण बता सकें (`--cap-add`)।

### 3. सीक्रेट लीक करने वाली इमेज

एक प्रोजेक्ट, जिसमें एक `.env` फ़ाइल है, और एक Dockerfile, जो सब कुछ कॉपी करता है, फ़ाइल को "हटाता" है और एक पासवर्ड सेट करता है:

```bash run
mkdir -p leaky && cd leaky
printf 'API_TOKEN=lesson-only-token-123\n' > .env
echo 'console.log("app")' > app.js
cat > Dockerfile <<'EOF'
FROM alpine:3.20
ENV DB_PASSWORD=lesson-only-password
WORKDIR /app
COPY . .
RUN rm -f .env
CMD ["cat", "app.js"]
EOF
docker build -q -t devforge-leaky:1 . > ../build.log 2>&1 || { cat ../build.log; exit 1; }
docker run --rm devforge-leaky:1 ls -A /app
```

```text output
Dockerfile
app.js
```

`.env` चली गई लगती है। अब इमेज को उस तरह देखें जैसे उसे pull करने वाला कोई भी देख सकता है:

```bash run
docker image inspect -f '{{range .Config.Env}}{{println .}}{{end}}' devforge-leaky:1 | grep PASSWORD
mkdir -p ../saved && docker save devforge-leaky:1 | tar -x -C ../saved
for layer in $(find ../saved -type f); do tar -tf "$layer" 2>/dev/null | grep -x 'app/.env' > /dev/null && tar -xOf "$layer" app/.env; done
cd ..
```

```text output
DB_PASSWORD=lesson-only-password
API_TOKEN=lesson-only-token-123
```

- `ENV` पासवर्ड इमेज के कॉन्फ़िगरेशन का हिस्सा है — `docker image inspect` उसे प्रिंट कर देता है।
- `docker save` इमेज को फ़ाइलों के रूप में लिखता है, हर लेयर के लिए एक archive। `COPY . .` वाली लेयर में अब भी `.env` है; `rm` ने केवल एक लेयर जोड़ी जो उसे छिपाती है। अगर यह इमेज किसी रजिस्ट्री में पुश की गई होती, तो दोनों सीक्रेट को लीक हुआ मानना पड़ता और उन्हें **rotate** करना (यानी बदलना) पड़ता।

### 4. वही ऐप, सुरक्षित तरीके से बना

```bash run
mkdir -p safe/secrets && cd safe
printf 'API_TOKEN=lesson-only-token-123\n' > .env
printf 'lesson-only-password' > secrets/db_password
chmod 644 secrets/db_password
cat > .dockerignore <<'EOF'
.env
secrets/
EOF
cat > app.js <<'EOF'
// Reads its password from a file mounted at run time; never prints it.
const fs = require("node:fs");
const password = fs.readFileSync("/run/secrets/db_password", "utf8");
console.log(`running as uid ${process.getuid()}, password loaded (${password.length} characters)`);
EOF
cat > Dockerfile <<'EOF'
FROM node:22-alpine
WORKDIR /app
COPY app.js .
USER node
CMD ["node", "app.js"]
EOF
docker build -q -t devforge-safe:1 . > ../build.log 2>&1 || { cat ../build.log; exit 1; }
echo "files in /app: $(docker run --rm devforge-safe:1 ls -A /app | tr '\n' ' ')"
echo "secrets in the image's ENV: $(docker image inspect -f '{{range .Config.Env}}{{println .}}{{end}}' devforge-safe:1 | grep -c -iE 'password|token' || true)"
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  -v "$PWD/secrets/db_password":/run/secrets/db_password:ro devforge-safe:1
cd ..
```

```text output
files in /app: app.js
secrets in the image's ENV: 0
running as uid 1000, password loaded (20 characters)
```

- `.dockerignore` `.env` और `secrets/` को build context से बाहर रखता है, इसलिए कोई भी लेयर उन्हें नहीं रख सकती; Dockerfile केवल वही कॉपी करता है जिसकी ऐप को ज़रूरत है।
- `USER node` non-root को डिफ़ॉल्ट बना देता है, इसलिए कोई flag भूलने का सवाल नहीं रहता।
- पासवर्ड चलते समय, एक मज़बूत किए गए (hardened) कंटेनर में, read-only फ़ाइल के रूप में पहुँचता है। अब इमेज को पासवर्ड साझा किए बिना साझा किया जा सकता है। (`chmod 644` uid 1000 को पाठ की फ़ाइल पढ़ने देता है, आपकी अपनी यूज़र id चाहे जो हो; असली सर्वर पर, इसके बजाय फ़ाइल को ownership से सीमित करें, या इसे Compose या Kubernetes secrets को संभालने दें।)

### 5. सफ़ाई करें

```bash run
docker image rm devforge-leaky:1 devforge-safe:1 > /dev/null
rm -rf saved
echo "removed"
```

```text output
removed
```

## आम गलतियाँ

- **बिल्ड के दौरान सीक्रेट के लिए `ARG` या `ENV`।** दोनों इमेज या उसकी history में पहुँच सकते हैं। जिस सीक्रेट की ज़रूरत किसी एक बिल्ड चरण को है (जैसे किसी निजी पैकेज का टोकन), उसके लिए BuildKit का `RUN --mount=type=secret,id=…` उसे केवल उसी चरण को उपलब्ध कराता है, उसे सहेजे बिना — Docker का build-secrets दस्तावेज़ीकरण देखें। (यह लैब इसे नहीं चलाती, ताकि यह हर builder के साथ काम करे।)
- **"मैंने इसे अगले चरण में मिटा दिया था।"** लेयर उसे रखती हैं। इसके बजाय उसे build context से हटाएँ, और जो कुछ भी कभी पुश हुआ हो, उसे rotate करें।
- **कुछ काम करवाने के लिए `--privileged`।** यह कंटेनर को होस्ट तक लगभग पूरी पहुँच दे देता है। वह एक capability या device ढूँढ़ें जिसकी सच में ज़रूरत है।
- **Docker socket** (`/var/run/docker.sock`) को किसी कंटेनर में माउंट करना। जो उस कंटेनर को नियंत्रित करता है, वह Docker को — और होस्ट को — नियंत्रित करता है।
- **पुरानी बेस इमेज।** नियमित रूप से दोबारा बिल्ड करें, ताकि बेस इमेज के सुरक्षा सुधार आप तक पहुँचें, और इमेज को ज्ञात vulnerabilities के लिए स्कैन करें (अगला पाठ)।

## असली सिस्टम में यह कहाँ आता है

**Kubernetes** यही सेटिंग किसी Pod के `securityContext` (`runAsNonRoot`, `readOnlyRootFilesystem`, `capabilities.drop`, `allowPrivilegeEscalation: false`) में व्यक्त करता है और **Secrets** को फ़ाइलों के रूप में माउंट करता है। **GitHub Actions** और **Jenkins** पाइपलाइनें build arguments के बजाय BuildKit secret mounts के ज़रिए बिल्ड को सीक्रेट देती हैं, और CI में image scanners पुराने बेस पर बनी इमेज पकड़ लेते हैं।
