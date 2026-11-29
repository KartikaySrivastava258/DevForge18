---
lesson: docker-build-cache-and-supply-chain
track: docker
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: बिल्ड कैश और सॉफ़्टवेयर सप्लाई चेन
learning_objectives:
  - दिखाएँ कि कोई इमेज टैग समय के साथ अलग-अलग सामग्री की ओर इशारा कर सकता है, और इसके बजाय बेस इमेज को digest से तय करें।
  - समझाएँ कि बिल्ड कैश पुराने पैकेज क्यों रख सकती है, और कब --pull और --no-cache के साथ दोबारा बिल्ड करना चाहिए।
  - किसी इमेज के लिए software bill of materials (SBOM) बनाएँ और उसमें कोई पैकेज और उसका सटीक वर्ज़न ढूँढ़ें।
  - बताएँ कि सप्लाई चेन में SBOM, vulnerability scanners और build provenance आपस में कैसे जुड़ते हैं।
self_check:
  - id: tag-vs-digest
    prompt: आपके Dockerfile में FROM alpine:3.20 लिखा है। छह महीने बाद वही Dockerfile एक नए लैपटॉप पर बिल्ड होता है। क्या बेस इमेज वही है?
    options:
      - { id: a, text: "हाँ, टैग में 3.20 लिखा है" }
      - { id: b, text: "ज़रूरी नहीं: हो सकता है प्रकाशक ने टैग को अपडेट किए गए पैकेजों वाली, दोबारा बनाई गई इमेज पर ले जाया हो। केवल digest (@sha256:…) ठीक एक इमेज को नाम देता है" }
      - { id: c, text: "नहीं, टैग छह महीने बाद समाप्त हो जाते हैं" }
    explanation: टैग ऐसे नाम हैं जो खिसक सकते हैं — आमतौर पर अच्छे कारणों से, जैसे सुरक्षा सुधार। दोहराए जा सकने वाले बिल्ड के लिए digest से तय करें, और digest को सोच-समझकर अपडेट करें (Dependabot या Renovate जैसे टूल यह बदलाव प्रस्तावित कर सकते हैं)।
  - id: stale-cache
    prompt: एक Dockerfile एक RUN चरण में apk upgrade चलाता है। एक महीने बाद आप Dockerfile बदले बिना दोबारा बिल्ड करते हैं। क्या आपको इस महीने के सुधार मिलेंगे?
    options:
      - { id: a, text: "हाँ, RUN चरण हमेशा चलते हैं" }
      - { id: b, text: "नहीं: निर्देश का टेक्स्ट नहीं बदला, इसलिए Docker एक महीने पहले की कैश की गई लेयर दोबारा इस्तेमाल करता है। ताज़ा करने के लिए --pull और --no-cache के साथ दोबारा बिल्ड करें" }
      - { id: c, text: "केवल तब, जब बेस इमेज का टैग बदला हो" }
    explanation: कैश की कुंजी निर्देश और उसके इनपुट हैं, पैकेज रिपॉज़िटरी की स्थिति नहीं। लैब दिखाता है कि एक RUN चरण दोबारा इस्तेमाल हुआ, और फिर --no-cache के साथ दोबारा चला।
  - id: sbom-use
    prompt: libssl3 3.3.7 में एक गंभीर vulnerability की घोषणा होती है। SBOM कैसे मदद करता है?
    options:
      - { id: a, text: "वह vulnerability को ठीक कर देता है" }
      - { id: b, text: "वह हर इमेज के हर पैकेज और उसके सटीक वर्ज़न की सूची देता है, इसलिए आप बिना कुछ दोबारा बिल्ड किए या किसी चीज़ में लॉग इन किए पता लगा सकते हैं कि किन इमेज में libssl3 3.3.7 है" }
      - { id: c, text: "वह vulnerability का फ़ायदा उठाए जाने से रोकता है" }
    explanation: SBOM एक सूची (inventory) है। scanners इसे vulnerability databases से मिलाते हैं; फिर आप प्रभावित इमेज दोबारा बिल्ड करते हैं और फिर से डिप्लॉय करते हैं।
---

## एक वाक्य में मूल विचार

किसी इमेज पर भरोसा करने के लिए आपको पता होना चाहिए कि **वह ठीक किस चीज़ से बनी है** (बेस इमेज को केवल टैग से नहीं, **digest** से तय करें), **उसे नियमित रूप से दोबारा बिल्ड करें** ताकि बिल्ड कैश पुराने पैकेज न रखे, और **उसके अंदर की चीज़ों की एक सूची** (एक **SBOM**) रखें, ताकि अगली vulnerability की घोषणा होने पर आप "क्या हम प्रभावित हैं?" का जवाब दे सकें।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक कैंटीन "बेकर अली की ब्रेड" मँगवाती है। एक दिन बेकर अली दुकान किसी और को सौंप देते हैं, लेकिन बोर्ड वही रहता है — अब उस नाम का मतलब अलग ब्रेड है। **digest** एक ख़ास डिलीवरी पर लगे बैच नंबर जैसा है। **बिल्ड कैश** कल की बची हुई ब्रेड है: अगर कुछ नहीं बदला तो ठीक है, लेकिन अगर ब्रेड वापस मँगवाई गई (recall) हो, तो समस्या है। और **SBOM** हर पैकेट पर छपी सामग्री की सूची है, ताकि recall की घोषणा होने पर आप कुछ ही मिनटों में हर पैकेट जाँच सकें।

यह उदाहरण कहाँ टूटता है: बैच नंबर (digest) ख़ुद सामग्री का hash है, इसलिए कोई उसे किसी दूसरी ब्रेड पर नहीं लगा सकता।

## यह कौन-सी समस्या हल करता है

आधुनिक सॉफ़्टवेयर ज़्यादातर दूसरे लोगों का सॉफ़्टवेयर होता है: एक बेस इमेज, सिस्टम पैकेज और लाइब्रेरी। उस चेन में हमले और vulnerabilities — कोई compromised पैकेज, 2021 में Log4j जैसी कोई पुरानी लाइब्रेरी — हर उस व्यक्ति को प्रभावित करती हैं जो उसे भेजता है। जो टीमें ठीक-ठीक जानती हैं कि हर इमेज में क्या है, और उसे अनुमान के मुताबिक दोबारा बिल्ड कर सकती हैं, वे हफ़्तों के बजाय घंटों में प्रतिक्रिया दे सकती हैं।

## यह कैसे काम करता है

```diagram steps=docker/supply-chain
```

- **टैग** (`alpine:3.20`) एक खिसकने वाला नाम है। **digest** (`alpine@sha256:…`) इमेज के manifest का hash है; `FROM alpine:3.20@sha256:…` का मतलब हमेशा वही इमेज है।
- **बिल्ड कैश** किसी लेयर को तब दोबारा इस्तेमाल करती है जब निर्देश और उसके इनपुट नहीं बदले — उसे पता नहीं होता कि पैकेज रिपॉज़िटरी में नए वर्ज़न आ गए हैं। `--pull` किसी टैग के लिए सबसे नई बेस इमेज लाता है; `--no-cache` हर चरण फिर से चलाता है।
- **SBOM** किसी इमेज के घटकों की सूची देता है — नाम, सटीक वर्ज़न और package URLs (`purl`) — **CycloneDX** या **SPDX** जैसे किसी मानक फ़ॉर्मेट में। Syft जैसे टूल इन्हें बनाते हैं; BuildKit बिल्ड के समय एक SBOM जोड़ सकता है (`docker buildx build --sbom=true`)।
- **Vulnerability scanners** (उदाहरण के लिए Grype, Trivy या Docker Scout) किसी SBOM या इमेज को vulnerability databases से मिलाते हैं। **Provenance** attestations (`--provenance`) दर्ज करते हैं कि इमेज कैसे और किस चीज़ से बनी।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Docker चाहिए। यह Syft इमेज (`anchore/syft:v1.55.0`, लगभग 90 MB) डाउनलोड करता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है, और आख़िरी चरण आपकी बनाई हर चीज़ हटा देता है।

### 1. टैग खिसक सकता है

```bash run
mkdir -p chain-lab && cd chain-lab
same_as() { [ "$(docker image inspect -f '{{.Id}}' "$1")" = "$(docker image inspect -f '{{.Id}}' "$2")" ] && echo yes || echo no; }
docker tag alpine:3.20 devforge-base:stable
echo "devforge-base:stable is alpine:3.20: $(same_as devforge-base:stable alpine:3.20)"
docker run --rm devforge-base:stable sh -c 'command -v node || echo "no node in this image"'
docker tag node:22-alpine devforge-base:stable
echo "devforge-base:stable is alpine:3.20: $(same_as devforge-base:stable alpine:3.20)"
docker run --rm devforge-base:stable sh -c 'command -v node || echo "no node in this image"'
```

```text output
devforge-base:stable is alpine:3.20: yes
no node in this image
devforge-base:stable is alpine:3.20: no
/usr/local/bin/node
```

नाम वही, इमेज अलग। यहाँ टैग *आपने* खिसकाया; किसी रजिस्ट्री पर प्रकाशक ऐसा कर सकता है — और बेस इमेज के लिए नियमित रूप से करता भी है, जब वह उन्हें सुरक्षा सुधारों के साथ दोबारा बनाता है। `FROM devforge-base:stable` लिखने वाला Dockerfile चुपचाप किसी और चीज़ पर बिल्ड होने लगता।

### 2. digest नहीं खिसक सकता

```bash run
digest=$(docker image inspect -f '{{index .RepoDigests 0}}' alpine:3.20)
echo "$digest" | sed 's/@sha256:.*/@sha256:…/'
docker run --rm "$digest" sh -c '. /etc/os-release; echo "$PRETTY_NAME"'
```

```text output
alpine@sha256:…
Alpine Linux v3.20
```

digest इमेज की सामग्री के विवरण का hash है, इसलिए वह हमेशा के लिए एक ही इमेज को पहचानता है। (इसे `…` के रूप में दिखाया गया है, क्योंकि यह इस पर निर्भर करता है कि आपने `alpine:3.20` कब pull की थी।) Dockerfile में दोनों लिखें, ताकि लोग वर्ज़न पढ़ सकें और Docker ठीक वही इमेज इस्तेमाल करे: `FROM alpine:3.20@sha256:…`।

### 3. कैश पुराने नतीजे रखती है

```bash run
cat > Dockerfile <<'EOF'
FROM alpine:3.20
# Stands in for "apk upgrade": a step whose result depends on when it runs.
RUN echo "packages refreshed at build $RANDOM$RANDOM" > /refreshed
CMD ["cat", "/refreshed"]
EOF
docker build -q -t devforge-cache:1 . > ../build.log 2>&1 || { cat ../build.log; exit 1; }
docker build -q -t devforge-cache:2 . > ../build.log 2>&1 || { cat ../build.log; exit 1; }
docker build -q --no-cache -t devforge-cache:3 . > ../build.log 2>&1 || { cat ../build.log; exit 1; }
[ "$(docker run --rm devforge-cache:1)" = "$(docker run --rm devforge-cache:2)" ] && echo "plain rebuild: RUN step reused from the cache" || echo "plain rebuild: RUN step ran again"
[ "$(docker run --rm devforge-cache:1)" = "$(docker run --rm devforge-cache:3)" ] && echo "--no-cache: RUN step reused" || echo "--no-cache: RUN step ran again"
```

```text output
plain rebuild: RUN step reused from the cache
--no-cache: RUN step ran again
```

अगर वह `RUN` चरण `apk upgrade` होता, तो सामान्य दोबारा बिल्ड पिछले महीने के पैकेज भेजता। तय समय पर होने वाले बिल्ड (उदाहरण के लिए CI में हर हफ़्ते) को `--pull --no-cache` इस्तेमाल करना चाहिए; रोज़ के बिल्ड गति के लिए कैश रखते हैं।

### 4. तय की गई बेस इमेज का SBOM

`alpine:3.20` को एक digest पर तय करें, उसे एक फ़ाइल में सहेजें, और Syft को उसके अंदर की चीज़ों की सूची बनाने दें:

```bash run
PINNED=alpine:3.20@sha256:d9e853e87e55526f6b2917df91a2115c36dd7c696a35be12163d44e6e2a4b6bc
docker pull -q "$PINNED" > /dev/null
docker pull -q anchore/syft:v1.55.0 > /dev/null
docker tag "$PINNED" devforge-pinned-alpine:3.20
docker save devforge-pinned-alpine:3.20 -o base.tar && chmod 644 base.tar
syft() { docker run --rm -v "$PWD":/in:ro anchore/syft:v1.55.0 --from docker-archive /in/base.tar -q "$@"; }
syft -o syft-table
```

```text output
NAME                    VERSION      TYPE
alpine-baselayout       3.6.5-r0     apk
alpine-baselayout-data  3.6.5-r0     apk
alpine-keys             2.4-r1       apk
apk-tools               2.14.4-r1    apk
busybox                 1.36.1-r31   apk
busybox-binsh           1.36.1-r31   apk
ca-certificates-bundle  20260413-r0  apk
libcrypto3              3.3.7-r0     apk
libssl3                 3.3.7-r0     apk
musl                    1.2.5-r3     apk
musl-utils              1.2.5-r3     apk
scanelf                 1.3.7-r2     apk
ssl_client              1.36.1-r31   apk
zlib                    1.3.2-r0     apk
```

चौदह पैकेज, हर एक का सटीक वर्ज़न। क्योंकि इमेज digest से तय है, यह सूची हर मशीन पर, हर बार एक जैसी है। अब यही सूची एक मानक फ़ॉर्मेट में, जिसे दूसरे टूल पढ़ते हैं:

```bash run
syft -o cyclonedx-json > sbom.cdx.json
grep -o '"bomFormat":"[^"]*","specVersion":"[^"]*"' sbom.cdx.json
echo "components: $(grep -o '"purl":"pkg:apk/' sbom.cdx.json | wc -l | tr -d ' ')"
grep -o '"purl":"pkg:apk/alpine/libssl3@[^"]*"' sbom.cdx.json
```

```text output
"bomFormat":"CycloneDX","specVersion":"1.7"
components: 14
"purl":"pkg:apk/alpine/libssl3@3.3.7-r0?arch=x86_64&distro=alpine-3.20.10&upstream=openssl"
```

**package URL** ठीक-ठीक बताता है कि यह क्या है: Alpine पैकेज `libssl3`, वर्ज़न `3.3.7-r0`, जो upstream `openssl` से Alpine 3.20.10 के लिए बना है। अगर OpenSSL की किसी vulnerability की घोषणा होती है, तो सहेजे गए SBOMs में `upstream=openssl` खोजने से पता चल जाता है कि कौन-सी इमेज दोबारा बिल्ड करनी हैं — एक भी इमेज खोले बिना।

### 5. सफ़ाई करें

```bash run
cd ..
docker image rm devforge-base:stable devforge-cache:1 devforge-cache:2 devforge-cache:3 devforge-pinned-alpine:3.20 > /dev/null
echo "removed"
```

```text output
removed
```

## आम गलतियाँ

- **प्रोडक्शन Dockerfiles में `latest` या कोई floating टैग।** बिल्ड दोहराए नहीं जा सकते। digest से तय करें और अपडेट प्रस्तावित करने का काम किसी bot को सौंपें।
- **तय करना और फिर कभी अपडेट न करना।** तय की गई इमेज को सुरक्षा सुधार नहीं मिलते; digest को सोच-समझकर और अक्सर अपडेट करें।
- **सुरक्षा अपडेट के लिए कैश पर भरोसा करना।** `--pull --no-cache` वाले दोबारा बिल्ड तय समय पर चलाएँ।
- **SBOM बनाना और कभी इस्तेमाल न करना।** उसे इमेज के साथ रखें (BuildKit उसे attestation के रूप में जोड़ सकता है) और नियमित रूप से स्कैन करें — पुराने पैकेजों में हर दिन नई vulnerabilities मिलती हैं।
- **केवल बेस इमेज को स्कैन करना।** आपके एप्लिकेशन की अपनी डिपेंडेंसी (npm, pip, Maven) आमतौर पर SBOM का ज़्यादातर हिस्सा होती हैं; वही इमेज स्कैन करें जिसे आप सच में भेजते हैं।

## असली सिस्टम में यह कहाँ आता है

**GitHub Actions** या **Jenkins** की एक सामान्य पाइपलाइन तय की गई बेस इमेज से बिल्ड करती है, एक SBOM और provenance जोड़ती है (`docker buildx build --sbom=true --provenance=true`), नतीजे को स्कैन करती है और गंभीर findings पर रिलीज़ रोक देती है, और तय समय पर दोबारा बिल्ड करती है। फिर **Kubernetes** क्लस्टर केवल signed और scanned इमेज को स्वीकार कर सकते हैं, और digest से तय करने का यही नियम manifests में लिखी इमेज पर भी लागू होता है।
