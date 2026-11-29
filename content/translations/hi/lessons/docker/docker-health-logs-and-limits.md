---
lesson: docker-health-logs-and-limits
track: docker
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 4
title: Health check, लॉग, सीमाएँ और साफ़ तरीके से रुकना
learning_objectives:
  - किसी कंटेनर में health check जोड़ें, उसे starting से healthy और फिर unhealthy होते देखें, और समझाएँ कि unhealthy कंटेनर के बारे में Docker क्या करता है (और क्या नहीं करता)।
  - किसी कंटेनर के लॉग पढ़ें, और log rotation से उनका आकार सीमित करें।
  - मेमोरी की सीमा तय करें, out-of-memory kill (OOMKilled, exit code 137) को पहचानें, और क्रैश होने वाले प्रोग्रामों के लिए restart policy का इस्तेमाल करें।
  - SIGTERM को संभालकर, या --init की मदद से, कंटेनर को तुरंत और साफ़ तरीके से रोकें।
self_check:
  - id: unhealthy
    prompt: सामान्य docker run से शुरू किया गया एक कंटेनर unhealthy हो जाता है। Docker इसके बारे में क्या करता है?
    options:
      - { id: a, text: "उसे तुरंत रीस्टार्ट कर देता है" }
      - { id: b, text: "उसकी सूचना देता है — docker ps और docker inspect में — लेकिन उसे चलने देता है; उस पर कार्रवाई करना किसी orchestrator या व्यक्ति का काम है" }
      - { id: c, text: "उसे मिटा देता है" }
    explanation: लैब में कंटेनर "Up … (unhealthy)" ही रहता है। orchestrator health के आधार पर कार्रवाई करते हैं — Compose की service_healthy condition, या Kubernetes probes, जो सच में कंटेनर रीस्टार्ट करते हैं।
  - id: oom
    prompt: एक कंटेनर code 137 के साथ बंद होता है और docker inspect में OOMKilled=true दिखता है। क्या हुआ?
    options:
      - { id: a, text: "प्रोग्राम ने exit(137) कॉल किया" }
      - { id: b, text: "उसने अपनी --memory सीमा से ज़्यादा मेमोरी इस्तेमाल की, और kernel ने उसे SIGKILL से ख़त्म कर दिया (128 + 9 = 137)" }
      - { id: c, text: "इमेज बहुत बड़ी थी" }
    explanation: 128 से बड़े exit code का मतलब है "सिग्नल (code − 128) से ख़त्म किया गया"। OOMKilled बताता है कि सिग्नल मेमोरी सीमा की वजह से आया। मेमोरी का इस्तेमाल ठीक करें या सोच-समझकर सीमा बढ़ाएँ।
  - id: sigterm
    prompt: docker stop पूरी grace period लेता है और exit code 137 है। इससे आपको क्या पता चलता है?
    options:
      - { id: a, text: "रोकना सामान्य रूप से हुआ" }
      - { id: b, text: "मुख्य प्रोसेस ने SIGTERM को अनदेखा किया, इसलिए Docker को उसे SIGKILL से ख़त्म करना पड़ा — उसे अनुरोध पूरे करने या सफ़ाई करने का मौका नहीं मिला" }
      - { id: c, text: "कंटेनर की मेमोरी ख़त्म हो गई" }
    explanation: 'कंटेनर में PID 1 के रूप में चल रहे प्रोग्राम को डिफ़ॉल्ट "SIGTERM पर बंद हो जाना" व्यवहार नहीं मिलता। प्रोग्राम में SIGTERM को संभालें, या उसे --init (Compose में init: true) के साथ चलाएँ।'
---

## एक वाक्य में मूल विचार

चलते हुए कंटेनर को `docker run` से ज़्यादा चाहिए: **health check** बताता है कि वह सच में काम कर रहा है या नहीं, **लॉग** बताते हैं कि उसने क्या किया, **सीमाएँ** उसे पूरी मशीन घेरने से रोकती हैं, **restart policy** क्रैश के बाद उसे वापस लाती है, और **SIGTERM को संभालना** उसे काम छोड़े बिना रुकने देता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक स्कूल बस कंपनी हर सुबह हर बस की जाँच करती है (health check), हर यात्रा की एक लॉगबुक रखती है लेकिन पुराने पन्ने फेंक देती है (rotation के साथ लॉग), किसी बस में उसकी सीटों से ज़्यादा लोग कभी नहीं बैठने देती (सीमाएँ), अगर कोई बस रास्ते में बंद हो जाए तो उसे फिर से भेजती है (restart policy) — और दिन ख़त्म होने पर ड्राइवरों से कहती है "अपना रूट पूरा करो, फिर बस खड़ी करो", बजाय इसके कि यात्रा के बीच चाबी निकाल ले (SIGTERM, फिर SIGKILL)।

यह उदाहरण कहाँ टूटता है: Docker unhealthy कंटेनर को *देख लेता है*, लेकिन अपने-आप उसे ठीक नहीं करता।

## यह कौन-सी समस्या हल करता है

"कंटेनर चल रहा है" का मतलब यह नहीं कि एप्लिकेशन काम कर रहा है: कोई वेब सर्वर अटका हो सकता है, जबकि उसका प्रोसेस अब भी ज़िंदा है। सीमाओं के बिना, मेमोरी लीक करने वाला एक कंटेनर पूरे होस्ट की मेमोरी ख़त्म कर सकता है; log rotation के बिना लॉग डिस्क भर सकते हैं; और जो प्रोग्राम रुकने का सिग्नल अनदेखा करता है, वह हर डिप्लॉयमेंट पर किसी अनुरोध के बीच में ही ख़त्म कर दिया जाता है। ये सेटिंग कंटेनर को "शुरू हो गया" से आगे ले जाकर ऐसी चीज़ बनाती हैं जिसे आप चला और संभाल सकें।

## यह कैसे काम करता है

```diagram steps=docker/operations
```

- `--health-cmd` (या Dockerfile में `HEALTHCHECK`) हर `--health-interval` पर कंटेनर के अंदर एक कमांड चलाता है। स्थिति `starting` से शुरू होती है, कोई जाँच सफल होने पर `healthy` बनती है, और लगातार `--health-retries` विफलताओं के बाद `unhealthy` हो जाती है।
- `docker logs` वह दिखाता है जो मुख्य प्रोसेस ने stdout और stderr पर लिखा। `json-file` ड्राइवर के साथ, `max-size` और `max-file` लॉग फ़ाइलों को rotate करते हैं।
- `--memory 64m` मेमोरी की ऊपरी सीमा तय करता है। अगर कंटेनर इससे आगे जाता है, तो kernel उसके अंदर का एक प्रोसेस ख़त्म कर देता है; तब `docker inspect` में `OOMKilled=true` दिखता है, और exit code `137` (128 + सिग्नल 9) होता है।
- `--restart on-failure:3` non-zero code के साथ बंद होने वाले कंटेनर को, अधिकतम तीन बार, रीस्टार्ट करता है।
- `docker stop` `SIGTERM` भेजता है, एक grace period तक इंतज़ार करता है, फिर `SIGKILL` भेजता है। जो प्रोग्राम अपने कंटेनर में PID 1 है, उसे `SIGTERM` ख़ुद संभालना होगा, या एक छोटे init process (`--init`) के पीछे चलना होगा।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Docker और `curl` चाहिए। वेब ऐप `127.0.0.1:8097` पर पब्लिश होता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है, और आख़िरी चरण आपकी बनाई हर चीज़ हटा देता है।

### 1. health endpoint वाला एक वेब ऐप

```bash run
mkdir -p ops-lab && cd ops-lab
cat > app.js <<'EOF'
// A small web app: /health answers 200 until /break is called, then 500.
const http = require("node:http");
let healthy = true;
const server = http.createServer((req, res) => {
  if (req.url === "/break") { healthy = false; console.log("health check will now fail"); return res.end("broken\n"); }
  if (req.url === "/health") { res.statusCode = healthy ? 200 : 500; return res.end(healthy ? "ok\n" : "not ok\n"); }
  console.log(`request ${req.url}`);
  res.end("hello\n");
});
server.listen(8080, () => console.log("listening on 8080"));
// docker stop sends SIGTERM: stop accepting connections, finish open ones, then exit.
process.on("SIGTERM", () => { console.log("SIGTERM received: closing"); server.close(() => process.exit(0)); });
EOF
docker pull -q node:22-alpine > /dev/null  # pull first, so docker run prints no download progress
docker run -d --name devforge-web -p 127.0.0.1:8097:8080 -v "$PWD/app.js":/app.js:ro \
  --memory 64m --log-driver json-file --log-opt max-size=1m --log-opt max-file=3 \
  --health-cmd 'wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1' \
  --health-interval 1s --health-timeout 2s --health-retries 2 \
  node:22-alpine node /app.js > /dev/null
for i in $(seq 1 30); do [ "$(docker inspect -f '{{.State.Health.Status}}' devforge-web)" = healthy ] && break; sleep 0.5; done
docker inspect -f '{{.State.Health.Status}}' devforge-web
curl -s http://127.0.0.1:8097/timetable
```

```text output
healthy
hello
```

- health check हर सेकंड कंटेनर के *अंदर* `wget` चलाता है; exit code `0` का मतलब है healthy। (पहली जाँच सफल होने तक स्थिति `starting` थी।)
- इसी कंटेनर में 64 MB की मेमोरी सीमा और rotate होने वाले लॉग भी हैं — दोनों के बारे में नीचे और जानकारी है।

### 2. चल रहा है, लेकिन healthy नहीं

```bash run
curl -s http://127.0.0.1:8097/break
for i in $(seq 1 30); do [ "$(docker inspect -f '{{.State.Health.Status}}' devforge-web)" = unhealthy ] && break; sleep 0.5; done
docker inspect -f 'health: {{.State.Health.Status}}, state: {{.State.Status}}' devforge-web
docker ps --filter name=devforge-web --format '{{.Names}} {{.Status}}'
```

```text output
broken
health: unhealthy, state: running
devforge-web Up … (unhealthy)
```

लगातार दो जाँचें विफल होने के बाद कंटेनर **unhealthy** है — और फिर भी चल रहा है। सामान्य Docker health की केवल *सूचना देता है*। Compose इसका इस्तेमाल शुरू होने का क्रम तय करने के लिए करता है (पिछला पाठ), और Kubernetes probes इससे आगे जाकर कंटेनर रीस्टार्ट करते हैं या उन्हें ट्रैफ़िक भेजना बंद कर देते हैं।

### 3. लॉग, rotation और मेमोरी का इस्तेमाल

```bash run
docker logs devforge-web
docker inspect -f '{{.HostConfig.LogConfig.Type}} {{.HostConfig.LogConfig.Config}}' devforge-web
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' devforge-web
```

```text output
listening on 8080
request /timetable
health check will now fail
json-file map[max-file:3 max-size:1m]
devforge-web … / 64MiB
```

- `docker logs` वह सब दिखाता है जो ऐप ने प्रिंट किया। इसे सीमित करने के लिए `--tail 20` या `--since 10m` जोड़ें, और लगातार देखते रहने के लिए `-f`।
- 1 MB की अधिकतम तीन फ़ाइलें रखी जाती हैं, इसलिए इस कंटेनर के लॉग कभी डिस्क नहीं भर सकते।
- `docker stats` 64 MiB सीमा की तुलना में मेमोरी का इस्तेमाल दिखाता है।

### 4. साफ़ तरीके से रुकना

```bash run
timed_stop() { local t0 ms; t0=$(date +%s%N); docker stop "$@" > /dev/null; ms=$(( ($(date +%s%N) - t0) / 1000000 )); [ "$ms" -lt 2000 ] && echo "in under 2 s" || echo "after about $(( ms / 1000 )) s"; }
echo "app with a SIGTERM handler: stopped $(timed_stop devforge-web), exit code $(docker inspect -f '{{.State.ExitCode}}' devforge-web)"
docker logs --tail 1 devforge-web
```

```text output
app with a SIGTERM handler: stopped in under 2 s, exit code 0
SIGTERM received: closing
```

अब दो ऐसे प्रोग्राम, जिनमें SIGTERM handler **नहीं** है — एक सामान्य, एक `--init` के साथ — और 3 सेकंड की grace period:

```bash run
docker run -d --name devforge-stubborn node:22-alpine node -e 'setInterval(() => {}, 1000)' > /dev/null
docker run -d --name devforge-tidy --init node:22-alpine node -e 'setInterval(() => {}, 1000)' > /dev/null
echo "no handler:          stopped $(timed_stop -t 3 devforge-stubborn), exit code $(docker inspect -f '{{.State.ExitCode}}' devforge-stubborn)"
echo "no handler + --init: stopped $(timed_stop -t 3 devforge-tidy), exit code $(docker inspect -f '{{.State.ExitCode}}' devforge-tidy)"
```

```text output
no handler:          stopped after about 3 s, exit code 137
no handler + --init: stopped in under 2 s, exit code 143
```

- सामान्य प्रोग्राम अपने कंटेनर में PID 1 था। Linux PID 1 पर डिफ़ॉल्ट "terminate" कार्रवाई लागू नहीं करता, इसलिए `SIGTERM` से कुछ नहीं हुआ; Docker ने पूरी grace period तक इंतज़ार किया और `SIGKILL` भेजा (137 = 128 + 9)। किसी असली सर्विस में हर खुला अनुरोध बीच में ही कट जाता।
- `--init` के साथ, एक छोटा init process PID 1 होता है और `SIGTERM` को आगे भेजता है; फिर Node.js सिग्नल की डिफ़ॉल्ट कार्रवाई के अनुसार बंद हो जाता है (143 = 128 + 15)।
- सबसे अच्छा: `SIGTERM` को ख़ुद संभालें, जैसे `app.js` करता है, ताकि ऐप अपना काम पूरा करे और `0` के साथ बंद हो।

### 5. मेमोरी ख़त्म होना

```bash run fails
docker run --name devforge-hog --memory 64m --memory-swap 64m node:22-alpine node -e 'const a = []; for (;;) a.push(Buffer.alloc(1 << 20, 1));'
```

```bash run
for i in $(seq 1 20); do [ "$(docker inspect -f '{{.State.OOMKilled}}' devforge-hog)" = true ] && break; sleep 0.5; done
docker inspect -f 'OOMKilled={{.State.OOMKilled}}, exit code {{.State.ExitCode}}' devforge-hog
```

```text output
OOMKilled=…, exit code 137
```

ज़्यादातर बार यह `OOMKilled=true, exit code 137` प्रिंट करता है। प्रोग्राम लगातार 1 MB के buffers आवंटित करता रहा। 64 MB पर (`--memory-swap 64m` swap को भी रोक देता है) kernel ने उसे ख़त्म कर दिया। सीमा के बिना वह तब तक बढ़ता रहता जब तक पूरी मशीन की मेमोरी कम न पड़ जाती। Exit code 137 का मतलब है कि प्रोसेस `SIGKILL` (128 + 9) से ख़त्म किया गया; `OOMKilled=true` बताता है कि इसे kernel के out-of-memory killer ने भेजा। इस flag को एक उपयोगी संकेत मानें, किसी भी पक्ष का प्रमाण नहीं: Docker इसे केवल तब सेट करता है जब उसे out-of-memory की एक अलग घटना (event) मिलती है (Docker Engine का सोर्स `OOMKilled` को उसी घटना के handler में सेट करता है, और exit पर कहीं नहीं), और वह घटना देर से आ सकती है या बिल्कुल नहीं आ सकती। DevForge के अपने टेस्ट रन में, ऊपर के loop के दस सेकंड इंतज़ार करने के बाद भी, यह flag कभी-कभी `false` ही रहा, जबकि exit code हर बार 137 था। इसलिए जब मेमोरी सीमा वाला कोई कंटेनर 137 के साथ बंद हो और किसी ने `docker kill` न चलाया हो, तो पहले मेमोरी को कारण मानें, और बंद होने से पहले के उसके मेमोरी इस्तेमाल (`docker stats`, या आपकी monitoring) से इसकी पुष्टि करें।

### 6. क्रैश के बाद रीस्टार्ट होना

```bash run
docker pull -q alpine:3.20 > /dev/null  # pull first, so docker run prints no download progress
docker run -d --name devforge-flaky --restart on-failure:3 alpine:3.20 sh -c 'echo "starting"; exit 1' > /dev/null
for i in $(seq 1 40); do [ "$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' devforge-flaky)" = "exited 3" ] && break; sleep 0.5; done
docker inspect -f '{{.State.Status}}, restarted {{.RestartCount}} times, exit code {{.State.ExitCode}}' devforge-flaky
docker logs devforge-flaky | sort | uniq -c
```

```text output
exited, restarted 3 times, exit code 1
      4 starting
```

पहला रन और तीन रीस्टार्ट — फिर Docker ने हार मान ली, जैसा `on-failure:3` कहता है। restart policy कभी-कभार होने वाले क्रैश में मदद करती है; यह ऐसे प्रोग्राम को ठीक नहीं कर सकती जो हमेशा विफल होता है, इसीलिए सीमा ज़रूरी है।

### 7. सफ़ाई करें

```bash run
docker rm -f devforge-web devforge-stubborn devforge-tidy devforge-hog devforge-flaky
```

```text output
devforge-web
devforge-stubborn
devforge-tidy
devforge-hog
devforge-flaky
```

## आम गलतियाँ

- **"Up" को "काम कर रहा है" मान लेना।** ऐसा health check जोड़ें जो ऐप को सच में परखे (एक HTTP अनुरोध), केवल "क्या प्रोसेस ज़िंदा है" नहीं।
- **यह उम्मीद करना कि Docker unhealthy कंटेनरों को ठीक करेगा।** वह अपने-आप ऐसा नहीं करता; किसी orchestrator का इस्तेमाल करें, या इस पर alert लगाएँ।
- **बिना सीमा के लॉग।** डिफ़ॉल्ट `json-file` ड्राइवर सब कुछ रखता है, जब तक `max-size` सेट न हो — हर कंटेनर के लिए या daemon के कॉन्फ़िगरेशन में।
- **कोई मेमोरी सीमा नहीं, या कहीं से कॉपी की गई सीमा।** सामान्य इस्तेमाल मापें (`docker stats`), फिर कुछ अतिरिक्त गुंजाइश के साथ सीमा तय करें।
- **Shell-form `CMD`।** `CMD node app.js` `/bin/sh -c` के तहत चलता है, जो सिग्नल आगे नहीं भेजता; exec form `CMD ["node", "app.js"]` इस्तेमाल करें, और `SIGTERM` को संभालें।
- **`--restart always` से crash loop का छिप जाना।** restart count पर नज़र रखें; बार-बार रीस्टार्ट होना एक चेतावनी है, समाधान नहीं।

## असली सिस्टम में यह कहाँ आता है

**Kubernetes** इनमें से हर चीज़ को Pod की सेटिंग में बदल देता है — liveness और readiness probes, resource requests और limits (उसी `OOMKilled` कारण के साथ), restart policies और एक termination grace period। **Prometheus** restart counts और सीमा के पास पहुँची मेमोरी पर alert देता है, और केंद्रीकृत logging हर कंटेनर से वह इकट्ठा करती है जो `docker logs` दिखाता है।
