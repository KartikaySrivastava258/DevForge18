---
lesson: docker-networks-and-compose
track: docker
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: नेटवर्क और Docker Compose
learning_objectives:
  - दिखाएँ कि user-defined network पर कंटेनर एक-दूसरे तक नाम से पहुँचते हैं, और डिफ़ॉल्ट bridge network ऐसा नहीं करता।
  - दो सर्विस वाले एक एप्लिकेशन — एक API और एक कैश — को compose.yaml फ़ाइल में लिखें और उसे एक कमांड से शुरू करें।
  - depends_on और health check की मदद से एक सर्विस को दूसरी के healthy होने तक इंतज़ार करवाएँ, और देखें कि कैश रुकने पर API क्या करता है।
  - named volume की मदद से डेटा को docker compose down के बाद भी बनाए रखें, और down -v से उसे जान-बूझकर मिटाएँ।
self_check:
  - id: default-bridge
    prompt: दो कंटेनर सामान्य docker run से (बिना --network के) शुरू किए गए हैं। एक कंटेनर दूसरे तक उसके कंटेनर नाम से पहुँचने की कोशिश करता है। क्या होता है?
    options:
      - { id: a, text: "यह काम करता है: Docker हमेशा कंटेनर के नाम resolve करता है" }
      - { id: b, text: "नाम resolve नहीं होता: डिफ़ॉल्ट bridge network पर कंटेनर एक-दूसरे तक केवल IP पते से पहुँच सकते हैं" }
      - { id: c, text: "Docker उन्हें मिलाकर एक कंटेनर बना देता है" }
    explanation: नाम का अपने-आप resolve होना user-defined networks की सुविधा है। Compose हर प्रोजेक्ट के लिए ऐसा एक नेटवर्क बनाता है, इसीलिए वहाँ सर्विस के नाम काम करते हैं।
  - id: depends-on
    prompt: api सर्विस में condition service_healthy के साथ depends_on cache है। api शुरू करने से पहले Compose किसका इंतज़ार करता है?
    options:
      - { id: a, text: "केवल cache कंटेनर के बनने का" }
      - { id: b, text: "कैश के health check (यहाँ redis-cli ping) के सफल होने का" }
      - { id: c, text: "कैश में कुछ डेटा सहेजे जाने का" }
    explanation: बिना condition के, depends_on केवल बनने का क्रम तय करता है — API, Redis के कनेक्शन स्वीकार करने से पहले ही शुरू हो सकता है। health check बताता है कि "तैयार" होने का मतलब क्या है।
  - id: cache-stops
    prompt: API चलता रहता है, लेकिन कैश कंटेनर रुक जाता है। एक अच्छी तरह बना API क्या करना चाहिए?
    options:
      - { id: a, text: "क्रैश हो जाए, ताकि Compose सब कुछ रीस्टार्ट करे" }
      - { id: b, text: "अनुरोधों का जवाब एक स्पष्ट त्रुटि (यहाँ 503) से दे और कैश लौटने पर अपने-आप ठीक हो जाए" }
      - { id: c, text: "कैश लौटने तक चुपचाप इंतज़ार करे" }
    explanation: depends_on केवल शुरुआत को प्रभावित करता है; चलते समय सर्विसें अलग-अलग विफल होती हैं। हर सर्विस को अपनी डिपेंडेंसी के उपलब्ध न होने की स्थिति संभालनी होती है, जैसे इस पाठ का API करता है।
  - id: down-v
    prompt: docker compose down और docker compose down -v में क्या अंतर है?
    options:
      - { id: a, text: "कोई अंतर नहीं" }
      - { id: b, text: "दोनों कंटेनर और नेटवर्क हटाते हैं; -v प्रोजेक्ट के named volumes भी मिटा देता है, और उनके साथ डेटा भी" }
      - { id: c, text: "-v ज़्यादा आउटपुट प्रिंट करता है" }
    explanation: down पर वॉल्यूम बने रहने के कारण ही लैब में विज़िट काउंटर बचा रहता है। -v का इस्तेमाल केवल तब करें जब आप सच में डेटा मिटाना चाहते हों।
---

## एक वाक्य में मूल विचार

एक ही **user-defined network** पर मौजूद कंटेनर एक-दूसरे को नाम से ढूँढ़ लेते हैं, और **Docker Compose** पूरे एप्लिकेशन — उसकी सर्विसें, नेटवर्क, वॉल्यूम और शुरू होने का क्रम — को एक `compose.yaml` फ़ाइल में लिखता है, जो एक कमांड से शुरू और बंद होता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक स्कूल में कई कमरे हैं। बड़े साझा गलियारे (डिफ़ॉल्ट नेटवर्क) में किसी के पास नाम का बिल्ला नहीं है, इसलिए आप किसी को तभी ढूँढ़ सकते हैं जब आपको उसका कमरा नंबर पता हो। क्लब के कमरे (user-defined network) में हर किसी ने नाम का बिल्ला लगाया है, इसलिए आप बस "cache!" पुकारते हैं और सही व्यक्ति जवाब देता है।

Compose क्लब की लिखित योजना है: क्लब में कौन है, वे किस कमरे में मिलते हैं, किसे पहले पहुँचना है, और उनका सामान किस अलमारी में रखा जाता है।

यह उदाहरण कहाँ टूटता है: "पहले पहुँचना" काफ़ी नहीं है — Compose health check की मदद से तब तक इंतज़ार कर सकता है जब तक कोई सर्विस यह न बताए कि वह *तैयार* है।

## यह कौन-सी समस्या हल करता है

असली एप्लिकेशन कई प्रोग्रामों से बने होते हैं: एक API, एक डेटाबेस, एक कैश, एक worker। हर एक को लंबी `docker run` कमांड से, सही क्रम में, सही नेटवर्क पर, सही वॉल्यूम के साथ शुरू करना धीमा है और इसमें गलती होना आसान है। `compose.yaml` फ़ाइल यह सब दर्ज करती है, Git में किसी भी दूसरे कोड की तरह उसकी समीक्षा की जा सकती है, और `docker compose up` से हर डेवलपर को एक जैसा वातावरण मिलता है।

## यह कैसे काम करता है

```diagram steps=docker/compose
```

- `docker network create name` एक **user-defined bridge network** बनाता है। `--network name` के साथ शुरू किए गए कंटेनरों को Docker का अंतर्निहित DNS मिलता है, इसलिए वे कंटेनर के नाम से एक-दूसरे तक पहुँच सकते हैं। डिफ़ॉल्ट bridge network, जो तब इस्तेमाल होता है जब आप कोई `--network` नहीं देते, यह सुविधा नहीं देता।
- Compose हर **प्रोजेक्ट** के लिए एक नेटवर्क बनाता है (यहाँ `devforge-lab_default`) और हर सर्विस अपने **सर्विस नाम** (`cache`) पर पहुँच में होती है।
- `condition: service_healthy` के साथ `depends_on` Compose को तब तक इंतज़ार करवाता है जब तक किसी डिपेंडेंसी का **health check** सफल न हो। `docker compose up --wait` केवल तब लौटता है जब सर्विसें चल रही हों या healthy हों।
- `volumes:` के नीचे घोषित named volumes `docker compose down` के बाद भी बचे रहते हैं; `down -v` उन्हें मिटा देता है।
- `-p devforge-lab` प्रोजेक्ट का नाम तय करता है, जो कंटेनरों, नेटवर्कों और वॉल्यूम के नाम के आगे लगता है।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Compose v2 (`docker compose version`) के साथ Docker, और `curl` चाहिए। API `127.0.0.1:8096` पर पब्लिश होता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है, और आख़िरी चरण आपकी बनाई हर चीज़ हटा देता है।

### 1. user-defined network पर नाम काम करते हैं

इस पाठ में इस्तेमाल होने वाली दो छोटी इमेज डाउनलोड करें, एक नेटवर्क बनाएँ, और उस पर Redis शुरू करें:

```bash run
docker pull -q redis:7.4-alpine
docker pull -q node:22-alpine
docker network create devforge-net > /dev/null
docker run -d --name devforge-cache --network devforge-net redis:7.4-alpine > /dev/null
for i in $(seq 1 30); do docker exec devforge-cache redis-cli ping > /dev/null 2>&1 && break; sleep 0.5; done
docker run --rm --network devforge-net redis:7.4-alpine redis-cli -h devforge-cache ping
```

```text output
docker.io/library/redis:7.4-alpine
docker.io/library/node:22-alpine
PONG
```

`devforge-net` पर एक दूसरा कंटेनर `devforge-cache` नाम से Redis तक पहुँच गया। अब डिफ़ॉल्ट नेटवर्क पर मौजूद किसी कंटेनर से यही करके देखें:

```bash run fails
docker run --rm redis:7.4-alpine redis-cli -h devforge-cache ping
```

```text output
Could not connect to Redis at devforge-cache:6379: …
```

वहाँ नाम resolve नहीं होता। इन दोनों को हटाएँ और Compose पर आगे बढ़ें, जो आपके लिए ऐसा ही एक नेटवर्क बनाता है:

```bash run
docker rm -f devforge-cache > /dev/null
docker network rm devforge-net
```

```text output
devforge-net
```

### 2. एप्लिकेशन का वर्णन करें

एक बहुत छोटा API, जो Redis में विज़िट गिनता है और उसे `REDIS_HOST` में दिए नाम से ढूँढ़ता है:

```bash run
mkdir -p compose-lab && cd compose-lab
cat > server.js <<'EOF'
// A tiny API: counts visits in Redis, which it reaches by the service name in REDIS_HOST.
const http = require("node:http");
const net = require("node:net");
function incr(key) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(6379, process.env.REDIS_HOST, () => socket.write(`INCR ${key}\r\n`));
    socket.once("data", (d) => { socket.end(); resolve(Number(String(d).slice(1))); });
    socket.once("error", reject);
  });
}
http.createServer(async (req, res) => {
  try { res.end(`visit number ${await incr("visits")}\n`); }
  catch (e) { res.statusCode = 503; res.end(`cache unavailable (${e.code})\n`); }
}).listen(3000);
EOF
cat > compose.yaml <<'EOF'
services:
  cache:
    image: redis:7.4-alpine
    volumes:
      - cache-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 1s
      timeout: 3s
      retries: 30
  api:
    image: node:22-alpine
    command: ["node", "/app/server.js"]
    init: true
    volumes:
      - ./server.js:/app/server.js:ro
    environment:
      REDIS_HOST: cache
    ports:
      - "127.0.0.1:8096:3000"
    depends_on:
      cache:
        condition: service_healthy
volumes:
  cache-data:
EOF
docker compose -p devforge-lab config --services
```

```text output
cache
api
```

- `cache` अपना डेटा named volume `cache-data` में रखता है; उसका health check `redis-cli ping` है।
- `api` स्क्रिप्ट को read-only माउंट करता है (जैसा वॉल्यूम वाले पाठ में किया था), Redis को `cache` पर ढूँढ़ता है, और केवल `127.0.0.1` पर पब्लिश होता है। `init: true` Node.js के आगे एक छोटा init process चलाता है, ताकि कहे जाने पर कंटेनर तुरंत रुक जाए।
- `docker compose config` फ़ाइल की जाँच करता है और मिलाया हुआ नतीजा प्रिंट करता है; `--services` केवल सर्विसों के नाम दिखाता है।

### 3. इसे एक कमांड से शुरू करें

```bash run
docker compose -p devforge-lab up -d --wait > up.log 2>&1
docker compose -p devforge-lab ps --format '{{.Service}}: {{.State}} {{.Health}}' | sed 's/ *$//'
docker network ls --filter name=devforge-lab --format '{{.Name}}'
docker volume ls --filter name=devforge-lab --format '{{.Name}}'
```

```text output
api: running
cache: running healthy
devforge-lab_default
devforge-lab_cache-data
```

Compose ने एक नेटवर्क और एक वॉल्यूम बनाया, दोनों के नाम के आगे प्रोजेक्ट का नाम है, `cache` शुरू किया, उसके health check का इंतज़ार किया, और उसके बाद ही `api` शुरू किया। (`up.log` में Compose का प्रगति आउटपुट है।)

```bash run
for i in 1 2 3; do curl -s http://127.0.0.1:8096/; done
```

```text output
visit number 1
visit number 2
visit number 3
```

### 4. जब कोई डिपेंडेंसी रुक जाए

```bash run
docker compose -p devforge-lab stop cache > /dev/null 2>&1
curl -s -w 'HTTP %{http_code}\n' http://127.0.0.1:8096/
```

```text output
cache unavailable (…)
HTTP 503
```

`depends_on` केवल *शुरुआत* को नियंत्रित करता है। एक बार चलने के बाद सर्विसें अलग-अलग विफल होती हैं: API अब भी चल रहा है, लेकिन `cache` नाम अब resolve नहीं होता, इसलिए वह क्रैश होने के बजाय `503 Service Unavailable` लौटाता है। (सटीक त्रुटि कोड मशीन के DNS सेटअप पर निर्भर करता है।) कैश को वापस लाएँ:

```bash run
docker compose -p devforge-lab up -d --wait cache > /dev/null 2>&1
curl -s http://127.0.0.1:8096/
```

```text output
visit number 4
```

API बिना रीस्टार्ट के ठीक हो गया, और गिनती आगे बढ़ती रही: कंटेनर रोकने से उसका डेटा नहीं मिटता।

### 5. down वॉल्यूम रखता है; down -v उन्हें मिटाता है

```bash run
docker compose -p devforge-lab down > down.log 2>&1
docker compose -p devforge-lab ps --all --format '{{.Service}}' | wc -l | tr -d ' '
docker compose -p devforge-lab up -d --wait > up.log 2>&1
curl -s http://127.0.0.1:8096/
```

```text output
0
visit number 5
```

`down` ने दोनों कंटेनर और नेटवर्क हटा दिए — लेकिन named volume नहीं, इसलिए नए Redis कंटेनर को पुरानी गिनती मिल गई। अब डेटा समेत सब कुछ हटाएँ:

```bash run
docker compose -p devforge-lab down -v > down.log 2>&1
echo "volumes left: $(docker volume ls --filter name=devforge-lab --format '{{.Name}}' | wc -l | tr -d ' ')"
```

```text output
volumes left: 0
```

## आम गलतियाँ

- **किसी दूसरे कंटेनर तक पहुँचने के लिए `localhost` का इस्तेमाल।** कंटेनर के अंदर `localhost` वही कंटेनर ख़ुद है; सर्विस का नाम (`cache`) इस्तेमाल करें।
- **बिना condition के `depends_on`।** यह केवल कंटेनर बनने का क्रम तय करता है; हो सकता है डिपेंडेंसी अभी कनेक्शन स्वीकार न कर रही हो। एक health check और `condition: service_healthy` जोड़ें।
- **यह मान लेना कि `depends_on` चीज़ों को चालू रखता है।** शुरुआत के बाद यह कुछ नहीं करता; हर सर्विस को अपनी डिपेंडेंसी की विफलता संभालनी होगी, जैसे यहाँ का API `503` से करता है।
- **आदतन `down -v`।** यह named volumes मिटा देता है — डेटाबेस के लिए, यही डेटा है।
- **हर पोर्ट को सभी interfaces पर पब्लिश करना।** सर्विसें प्रोजेक्ट नेटवर्क पर आपस में बात करती हैं; केवल वही पब्लिश करें जिसकी आपको ज़रूरत है, और डेवलपमेंट के दौरान `127.0.0.1` पर।

## असली सिस्टम में यह कहाँ आता है

कई टीमें Compose फ़ाइलों से ही किसी एप्लिकेशन और उसकी **PostgreSQL** और **Redis** डिपेंडेंसी को लैपटॉप पर और CI में चलाती हैं; DevForge की अपनी `deploy/docker-compose.yml` ऐसी ही एक फ़ाइल है। प्रोडक्शन में **Kubernetes** इन्हीं विचारों को संभालता है — Services स्थिर नाम देती हैं, readiness probes health-check conditions की जगह लेते हैं, और persistent volume claims named volumes की जगह लेते हैं — और **GitHub Actions** workflows अक्सर टेस्ट डिपेंडेंसी शुरू करने के लिए Compose का इस्तेमाल करते हैं।
