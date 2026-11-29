---
lesson: docker-dockerfile-layers-and-cache
track: docker
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 1
title: Dockerfile लिखना — लेयर, कैश और .dockerignore
learning_objectives:
  - एक Dockerfile लिखें और समझाएँ कि कौन-से निर्देश इमेज की लेयर बनाते हैं।
  - अनुमान लगाएँ कि किसी बदलाव के बाद Docker कौन-सी लेयर दोबारा बनाता है, और निर्देशों को ऐसे क्रम में रखें कि कोड बदलने पर धीमे चरण फिर से न चलें।
  - .dockerignore की मदद से फ़ाइलों को बिल्ड से बाहर रखें।
self_check:
  - id: invalidate
    prompt: एक Dockerfile पहले पूरा प्रोजेक्ट कॉपी करता है, फिर डिपेंडेंसी इंस्टॉल करता है। आप सोर्स कोड की एक पंक्ति बदलते हैं। अगला बिल्ड क्या करेगा?
    options:
      - { id: a, text: "हर लेयर दोबारा इस्तेमाल करेगा" }
      - { id: b, text: "प्रोजेक्ट के COPY से आगे सब कुछ दोबारा बनाएगा — धीमे डिपेंडेंसी इंस्टॉलेशन समेत" }
      - { id: c, text: "केवल बेस इमेज दोबारा बनाएगा" }
    explanation: जब कोई लेयर बदलती है, तो उसके बाद की हर लेयर दोबारा बनती है। डिपेंडेंसी की सूची पहले कॉपी करें और इंस्टॉल करें, और सोर्स कोड सबसे आख़िर में कॉपी करें, ताकि कोड बदलने पर केवल आख़िरी लेयर दोबारा बनें।
  - id: dockerignore
    prompt: .dockerignore फ़ाइल क्या करती है?
    options:
      - { id: a, text: "चलते हुए कंटेनर के अंदर फ़ाइलें छिपाती है" }
      - { id: b, text: "मेल खाने वाली फ़ाइलों को build context से बाहर रखती है, ताकि वे कभी builder को न भेजी जाएँ और न इमेज में कॉपी हों" }
      - { id: c, text: "आपके प्रोजेक्ट से फ़ाइलें मिटा देती है" }
    explanation: आप इसे पाठ में देखते हैं — सीक्रेट वाली फ़ाइल आपके कंप्यूटर पर ही रहती है और कभी इमेज तक नहीं पहुँचती।
  - id: cmd-layer
    prompt: पाठ की इमेज में पाँच निर्देश हैं, लेकिन फ़ाइलों की केवल चार लेयर हैं। क्यों?
    options:
      - { id: a, text: "Docker ने एक निर्देश छोड़ दिया" }
      - { id: b, text: "CMD केवल यह तय करता है कि शुरू होने पर क्या चलेगा; यह कोई फ़ाइल नहीं बदलता, इसलिए फ़ाइलों की कोई लेयर नहीं जोड़ता" }
      - { id: c, text: "Docker में कोई खराबी थी" }
    explanation: इमेज की फ़ाइल लेयर बेस इमेज, COPY और RUN से आती हैं। CMD तय करता है कि कंटेनर शुरू होने पर क्या चलाएगा — आपने 4 फ़ाइल लेयर गिनीं, CMD के साथ या उसके बिना।
---

## एक वाक्य में मूल विचार

**Dockerfile** इमेज बनाने की एक विधि है: हर निर्देश बिल्ड का एक चरण है, जो निर्देश फ़ाइलें बदलते हैं — जैसे `COPY` और `RUN` — वे फ़ाइलों की एक **लेयर** जोड़ते हैं, Docker उन्हें **कैश** करता है और तब तक दोबारा इस्तेमाल करता है जब तक उनकी कोई निर्भरता नहीं बदलती, और उस बिंदु से **उसके बाद का सब कुछ दोबारा बनता है** — इसलिए निर्देशों का क्रम तय करता है कि आपके बिल्ड कितने तेज़ होंगे।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक परतदार केक की कल्पना कीजिए, जो एक तय क्रम में बनता है: स्पंज, जैम, क्रीम, सजावट। अगर आपको केवल नई सजावट चाहिए, तो आप स्पंज, जैम और क्रीम रहने देते हैं और ऊपर का हिस्सा फिर से बनाते हैं। लेकिन अगर आप जैम बदलते हैं, तो उसके ऊपर का सब कुछ — क्रीम और सजावट — भी फिर से बनाना पड़ता है।

हर हिस्सा एक **लेयर** है, बिना बदले हिस्सों को रखना **कैश** है, और सबसे ज़्यादा बदलने वाली चीज़ को सबसे ऊपर रखना **Dockerfile को अच्छे क्रम में लिखना** है।

यह उदाहरण कहाँ टूटता है: Docker "बदला है या नहीं" बिल्कुल सटीक तरीके से तय करता है — निर्देश और उसके द्वारा कॉपी की गई फ़ाइलों के आधार पर — स्वाद के आधार पर नहीं।

## यह कौन-सी समस्या हल करता है

बिल्ड दिन में कई बार चलते हैं, लैपटॉप पर भी और CI में भी। जो Dockerfile कोड की एक पंक्ति बदलने पर हर डिपेंडेंसी फिर से इंस्टॉल करता है, वह हर बिल्ड में मिनटों बर्बाद करता है। कैश को ध्यान में रखकर क्रम तय करना — और `.dockerignore` से सीक्रेट और फ़ालतू फ़ाइलों को बिल्ड से बाहर रखना — बिल्ड को तेज़, छोटा और ज़्यादा सुरक्षित बनाता है।

## यह कैसे काम करता है

```diagram steps=docker/layer-cache
```

- Docker का दस्तावेज़ीकरण हर निर्देश को बिल्ड की एक लेयर बताता है। जो निर्देश फ़ाइलें बदलते हैं — `FROM` की बेस इमेज, `COPY`, `RUN` — वे इमेज की फ़ाइल लेयरों की सूची में दिखते हैं; `CMD` केवल यह तय करता है कि शुरू होने पर क्या चलेगा, और आप गिनकर देखेंगे कि यह फ़ाइलों की कोई लेयर नहीं जोड़ता।
- दोबारा बिल्ड करने पर Docker हर निर्देश को क्रम से जाँचता है और कैश किए गए नतीजे को तब तक दोबारा इस्तेमाल करता है जब तक उसकी कोई निर्भरता नहीं बदली। `COPY` के लिए वह कॉपी की जा रही फ़ाइलों का checksum मिलाता है (केवल फ़ाइल के बदलने का समय गिना नहीं जाता)।
- दस्तावेज़ीकरण के शब्दों में: "Once a layer changes, then all downstream layers need to be rebuilt as well." (एक बार कोई लेयर बदल जाए, तो उसके बाद की सभी लेयर भी दोबारा बनानी पड़ती हैं।)
- इसलिए, जैसा दस्तावेज़ीकरण सलाह देता है, निर्देशों को कम बदलने वाले से ज़्यादा बदलने वाले के क्रम में रखें: बेस इमेज, डिपेंडेंसी की सूची और उनका इंस्टॉलेशन पहले, आपका सोर्स कोड सबसे आख़िर में।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Docker चाहिए। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है। `sleep 2` वाला एक `RUN` चरण धीमे डिपेंडेंसी इंस्टॉलेशन की जगह लेता है, इसलिए छोटी `alpine` इमेज के अलावा कुछ भी डाउनलोड नहीं होता।

### 1. एक छोटा प्रोजेक्ट और अच्छे क्रम वाला Dockerfile

```bash run
mkdir -p dockerfile-lab/src && cd dockerfile-lab
printf 'flask==3.1.2\nrequests==2.32.5\n' > requirements.txt
echo 'hello from version 1' > src/app.txt
echo 'API_KEY=do-not-ship-me' > secrets.env
cat > Dockerfile <<'EOF'
FROM alpine:3.20
COPY requirements.txt /app/
RUN sleep 2 && sort /app/requirements.txt > /app/installed.txt
COPY src/ /app/src/
CMD ["cat", "/app/src/app.txt"]
EOF
build() { docker build -q -t "$1" . > build.log 2>&1 || { cat build.log; return 1; }; }
layers() { docker image inspect -f '{{range .RootFS.Layers}}{{println .}}{{end}}' "$1" | grep .; }
build cake:v1
layers cake:v1 | wc -l
docker run --rm cake:v1
```

```text output
4
hello from version 1
```

- चार निर्देश फ़ाइलें जोड़ते हैं — `FROM` (बेस इमेज की एक लेयर), `COPY requirements.txt`, `RUN` और `COPY src/` — और इमेज 4 फ़ाइल लेयर दिखाती है। `CMD` कोई लेयर नहीं जोड़ता।
- `build` builder के प्रगति संदेशों को `build.log` में रखता है और उन्हें केवल तब दिखाता है जब बिल्ड विफल हो; `layers` इमेज की लेयरों के digest दिखाता है, हर पंक्ति में एक। नए टर्मिनल में इन दोनों को फिर से परिभाषित करें।

### 2. कोड बदलें: केवल आख़िरी लेयर दोबारा बनती है

```bash run
echo 'hello from version 2' > src/app.txt
build cake:v2
paste <(layers cake:v1) <(layers cake:v2) | awk '{ print "layer " NR ": " ($1 == $2 ? "reused" : "rebuilt") }'
docker run --rm cake:v2
```

```text output
layer 1: reused
layer 2: reused
layer 3: reused
layer 4: rebuilt
hello from version 2
```

सोर्स कोड सबसे आख़िर में कॉपी होता है, इसलिए केवल लेयर 4 बदली। लेयर 1–3 — धीमे `RUN` समेत — सीधे कैश से आईं।

### 3. वही प्रोजेक्ट, खराब क्रम में

```bash run
cat > Dockerfile.slow <<'EOF'
FROM alpine:3.20
COPY . /app/
RUN sleep 2 && sort /app/requirements.txt > /app/installed.txt
CMD ["cat", "/app/src/app.txt"]
EOF
docker build -q -f Dockerfile.slow -t slow:v1 . > build.log 2>&1
echo 'hello from version 3' > src/app.txt
docker build -q -f Dockerfile.slow -t slow:v2 . > build.log 2>&1
paste <(layers slow:v1) <(layers slow:v2) | awk '{ print "layer " NR ": " ($1 == $2 ? "reused" : "rebuilt") }'
docker run --rm slow:v2 cat /app/secrets.env
```

```text output
layer 1: reused
layer 2: rebuilt
layer 3: rebuilt
API_KEY=do-not-ship-me
```

- `COPY . /app/` सब कुछ कॉपी करता है, इसलिए कोड की एक पंक्ति का बदलाव लेयर 2 को बदल देता है — और लेयर 3, यानी धीमे इंस्टॉलेशन को, फिर से चलना पड़ता है।
- इससे भी बुरा: `COPY .` ने `secrets.env` को भी इमेज में कॉपी कर दिया। जिसके पास भी यह इमेज पहुँचेगी, वह इसे पढ़ सकता है।

### 4. .dockerignore से फ़ाइलों को बाहर रखें

```bash run
printf 'secrets.env\nbuild.log\nDockerfile*\n' > .dockerignore
docker build -q -f Dockerfile.slow -t slow:v3 . > build.log 2>&1
docker run --rm slow:v3 ls /app
docker rmi -f cake:v1 cake:v2 slow:v1 slow:v2 slow:v3 > /dev/null
```

```text output
installed.txt
requirements.txt
src
```

- `.dockerignore` उन फ़ाइलों की सूची है जो builder को कभी मिलती ही नहीं। `secrets.env` इमेज से गायब है — और `build.log` और Dockerfile भी, जिनकी ऐप को ज़रूरत नहीं है।
- आख़िरी पंक्ति लैब की इमेज हटा देती है।

## सिमुलेशन में करके देखें

किसी Dockerfile का क्रम बदलें, चरणों को चालू और बंद करें, कोड या डिपेंडेंसी की सूची बदलें, और दोबारा बिल्ड करें — हर चरण दिखाता है कि वह दोबारा इस्तेमाल हुआ या दोबारा बना। यह गढ़े हुए समय और आकारों वाला, साफ़ तौर पर चिह्नित एक शिक्षण मॉडल है, ख़ुद Docker नहीं।

```simulation docker-layer-cache scenario=bad-order
```

## आम गलतियाँ

- **डिपेंडेंसी इंस्टॉल करने से पहले `COPY . .`।** कोड का हर बदलाव सब कुछ फिर से इंस्टॉल करवाता है। पहले डिपेंडेंसी की सूची कॉपी करें, इंस्टॉल करें, फिर कोड कॉपी करें।
- **कोई `.dockerignore` नहीं।** सीक्रेट, `.git`, `node_modules` और लॉग build context में पहुँच जाते हैं — धीमे बिल्ड और लीक हुई फ़ाइलें।
- **बेस इमेज के लिए `latest` जैसे बदलते टैग।** एक वर्ज़न तय करें (और प्रोडक्शन के लिए एक digest), ताकि बिल्ड दोहराए जा सकें।

## असली सिस्टम में यह कहाँ आता है

**GitHub Actions** और **Jenkins** हर बदलाव पर इमेज बनाते हैं; लेयरों का अच्छा क्रम और साझा बिल्ड कैश उन बिल्ड को तेज़ रखते हैं। फिर इमेज **Kubernetes** पर या Compose के साथ चलती है, और बिना सीक्रेट वाली छोटी इमेज जल्दी pull होती है और चलाने में ज़्यादा सुरक्षित होती है।
