---
lesson: nginx-upstream-failures
track: nginx
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: upstream की सेहत और विफलताओं को सँभालना
learning_objectives:
  - दिखाएँ कि जब कोई बैकएंड कनेक्शन अस्वीकार करता है, तो Nginx अनुरोध को अगले बैकएंड तक भेज देता है, और फिर कुछ समय के लिए विफल बैकएंड को छोड़ देता है।
  - तय करें कि किन विफलताओं पर दोबारा कोशिश (retry) होनी चाहिए (proxy_next_upstream), और POST जैसे अनुरोधों पर डिफ़ॉल्ट रूप से retry क्यों नहीं होता।
  - proxy टाइमआउट की मदद से अटके हुए (hung) बैकएंड को एक जल्दी मिलने वाले 504 में बदलें।
self_check:
  - id: retry
    prompt: बैकएंड B कनेक्शन अस्वीकार करता है; बैकएंड A ठीक है। एक यूज़र का अनुरोध पहले B को भेजा जाता है। यूज़र को क्या दिखता है?
    options:
      - { id: a, text: "502 त्रुटि" }
      - { id: b, text: "A से एक सामान्य 200: कनेक्शन त्रुटि proxy_next_upstream की डिफ़ॉल्ट सूची में है, इसलिए Nginx ने अनुरोध आगे भेज दिया" }
      - { id: c, text: "B के वापस आने तक कुछ नहीं" }
    explanation: डिफ़ॉल्ट proxy_next_upstream error timeout है। max_fails=1 होने पर Nginx इसके बाद fail_timeout तक B को अनुरोध भेजना बंद कर देता है।
  - id: http-500
    prompt: बैकएंड B 500 Internal Server Error जवाब देता है। डिफ़ॉल्ट सेटिंग्स के साथ, अनुरोध B पर जाने पर यूज़र को क्या मिलता है?
    options:
      - { id: a, text: "A पर एक retry" }
      - { id: b, text: "वही 500: HTTP त्रुटि स्टेटस एक मान्य रिस्पॉन्स है, और http_500 डिफ़ॉल्ट retry सूची में नहीं है" }
      - { id: c, text: "एक 504" }
    explanation: आप proxy_next_upstream में http_500 (या 502, 503 …) जोड़ सकते हैं — उन अनुरोधों के लिए जिन्हें दोहराना सुरक्षित है।
  - id: post
    prompt: अगर कोई POST किसी बैकएंड को भेजा जा चुका हो और फिर वह बैकएंड विफल हो जाए, तो Nginx डिफ़ॉल्ट रूप से उस POST पर retry क्यों नहीं करता?
    options:
      - { id: a, text: "POST धीमा होता है" }
      - { id: b, text: "POST को दोहराना शायद सुरक्षित न हो: हो सकता है पहले बैकएंड ने विफल होने से पहले उसे प्रोसेस कर दिया हो (कार्ड से पैसे काट लिए हों), और उसे दोबारा भेजने से वह काम दो बार हो सकता है" }
      - { id: c, text: "POST की कोई बॉडी नहीं होती" }
    explanation: दस्तावेज़ कहते हैं कि non-idempotent मेथड (POST, LOCK, PATCH) एक बार भेजे जाने के बाद अगले सर्वर तक नहीं भेजे जाते, जब तक non_idempotent सेट न हो — इसे चालू करने से पहले ऐसे endpoints को idempotent बनाएँ।
---

## एक वाक्य में मूल विचार

लोड बैलेंसर के पीछे बैकएंड अलग-अलग तरीकों से विफल होते हैं — कनेक्शन अस्वीकार करके, त्रुटियाँ लौटाकर, या अटककर — और Nginx सुरक्षित मामलों में किसी दूसरे बैकएंड पर **retry** कर सकता है, विफल हो रहे बैकएंड को कुछ समय के लिए **छोड़** सकता है, और अटके हुए बैकएंड पर **टाइमआउट** लगा सकता है, ताकि यूज़र्स को कम और जल्दी त्रुटियाँ दिखें।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

दो काउंटर वाली एक कैंटीन में, अगर एक काउंटर बंद है, तो कतार सँभालने वाला व्यक्ति आपको दूसरे काउंटर पर भेज देता है और कुछ मिनटों के लिए बंद काउंटर पर लोगों को भेजना बंद कर देता है। अगर कोई काउंटर आपको गलत खाना दे दे, तो आपको गलत खाना ही मिलता है — जब तक कतार सँभालने वाले को जाँचने के लिए न कहा गया हो। और अगर कोई रसोइया बहुत देर तक कुछ न करे, तो वह व्यक्ति आपको हमेशा इंतज़ार करवाने के बजाय कहता है, "माफ़ कीजिए, बाद में आइए"।

यह उदाहरण कहाँ टूटता है: Nginx ये फ़ैसले हर अनुरोध के लिए मिलीसेकंड में लेता है।

## यह कौन-सी समस्या हल करता है

बैकएंड रीस्टार्ट होते हैं, क्रैश होते हैं और उन पर ज़रूरत से ज़्यादा लोड पड़ता है। विफलताओं को सँभाले बिना, किसी बंद या अटके हुए बैकएंड पर पहुँचने वाला हर अनुरोध यूज़र के लिए एक त्रुटि या लंबा इंतज़ार बन जाता है। इन्हें सँभालने पर कई विफलताएँ दिखती ही नहीं, और बाक़ी जल्दी मिलने वाली, साफ़ त्रुटियाँ बन जाती हैं — और असुरक्षित retry (दो बार भुगतान) से बचा जाता है।

## यह कैसे काम करता है

```diagram steps=nginx/upstream-failures
```

- `proxy_next_upstream` उन विफलताओं की सूची देता है जिन पर अनुरोध अगले सर्वर को भेजा जाता है। डिफ़ॉल्ट `error timeout` है: कनेक्शन की विफलताएँ और टाइमआउट — HTTP त्रुटि स्टेटस नहीं।
- non-idempotent अनुरोध (`POST`, `LOCK`, `PATCH`) एक बार किसी बैकएंड को भेजे जाने के बाद आगे नहीं भेजे जाते, जब तक `non_idempotent` न जोड़ा जाए।
- **Passive health checks**: `fail_timeout` (डिफ़ॉल्ट 10 s) के भीतर `max_fails` विफलताओं (डिफ़ॉल्ट 1) के बाद किसी सर्वर को `fail_timeout` तक अनुपलब्ध माना जाता है।
- **टाइमआउट**: `proxy_connect_timeout` कनेक्ट होने के समय को सीमित करता है; `proxy_read_timeout` (डिफ़ॉल्ट 60 s) रिस्पॉन्स के दो रीड के बीच इंतज़ार को सीमित करता है। इसकी अवधि ख़त्म होने पर क्लाइंट को `504 Gateway Timeout` मिलता है।
- `backup` चिह्नित सर्वर को अनुरोध तभी मिलते हैं जब बाक़ी सर्वर अनुपलब्ध हों।

## ख़ुद करके देखें

> **लोकल लैब** — Nginx, `curl` और Node.js चाहिए। Nginx आपके यूज़र के रूप में एक अस्थायी फ़ोल्डर से पोर्ट 8089 पर चलता है; बैकएंड पोर्ट 8093–8095 इस्तेमाल करते हैं। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. एक कॉन्फ़िगर किया जा सकने वाला बैकएंड, और दो सर्वरों वाला एक upstream

```bash run
mkdir -p nginx-upstream-lab/tmp && cd nginx-upstream-lab
cat > backend.mjs <<'EOF'
// Usage: node backend.mjs <name> <port> <ok|fail|slow> — answers with its name.
import http from "node:http";
const [name, port, mode] = process.argv.slice(2);
http.createServer((req, res) => {
  const reply = () => { res.writeHead(mode === "fail" ? 500 : 200, { "content-type": "text/plain" }); res.end(`${name}\n`); };
  if (mode === "slow") setTimeout(reply, 3000); else reply();
}).listen(Number(port), "127.0.0.1", () => console.log(`${name} (${mode}) on ${port}`));
EOF
cat > nginx.conf <<'EOF'
pid nginx.pid;
events {}
http {
    access_log off;
    client_body_temp_path tmp/body;
    proxy_temp_path tmp/proxy;
    fastcgi_temp_path tmp/fastcgi;
    uwsgi_temp_path tmp/uwsgi;
    scgi_temp_path tmp/scgi;

    upstream app {
        server 127.0.0.1:8094 max_fails=1 fail_timeout=10s;   # B
        server 127.0.0.1:8093 max_fails=1 fail_timeout=10s;   # A
    }
    upstream slow_app {
        server 127.0.0.1:8095;
    }

    server {
        listen 127.0.0.1:8089;
        proxy_connect_timeout 1s;

        location / {
            proxy_pass http://app;
        }
        location /retry/ {
            proxy_pass http://app/;
            proxy_next_upstream error timeout http_500;
        }
        location /slow/ {
            proxy_pass http://slow_app/;
            proxy_read_timeout 1s;
        }
    }
}
EOF
start() { node backend.mjs "$@" > "$1.log" 2>&1 & echo $! > "$1.pid"; for i in $(seq 1 30); do grep -q ' on ' "$1.log" && break; sleep 0.2; done; cat "$1.log"; }
start A 8093 ok
nginx -p "$PWD" -e error.log -c nginx.conf
```

```text output
A (ok) on 8093
```

बैकएंड B (पोर्ट 8094) अभी चल नहीं रहा है — मानो वह क्रैश हो गया हो।

### 2. बंद बैकएंड पर retry होता है, फिर उसे छोड़ दिया जाता है

```bash run
for i in 1 2 3 4; do echo "$(curl -s http://127.0.0.1:8089/) $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8089/)"; done | sort | uniq -c
echo "connections refused by B (from Nginx's error log): $(grep -c 'Connection refused' error.log)"
```

```text output
      4 A 200
connections refused by B (from Nginx's error log): 1
```

हर जवाब `200` के साथ A से आया। सबसे पहला अनुरोध B को भेजा गया, अस्वीकार हुआ, और यूज़र को पता चले बिना A तक भेज दिया गया (`error` डिफ़ॉल्ट retry सूची में है)। उस एक विफलता के बाद `max_fails=1` के कारण Nginx ने 10 सेकंड के लिए B को छोड़ दिया — एरर लॉग दिखाता है कि B को केवल एक बार आज़माया गया।

### 3. त्रुटि *स्टेटस* पर डिफ़ॉल्ट रूप से retry नहीं होता

B को शुरू करें, लेकिन खराब हालत में: वह हर चीज़ का जवाब `500` से देता है। Nginx को reload करने से उसे नए workers मिलते हैं, इसलिए B को फिर से आज़माया जाता है:

```bash run
start B 8094 fail
nginx -p "$PWD" -e error.log -c nginx.conf -s reload && sleep 1
for i in 1 2 3 4; do curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8089/; done | sort | uniq -c
```

```text output
B (fail) on 8094
      2 200
      2 500
```

आधे यूज़र्स को `500` मिला: `500` एक मान्य HTTP रिस्पॉन्स है, इसलिए डिफ़ॉल्ट `proxy_next_upstream error timeout` के साथ Nginx ने उसे आगे पहुँचा दिया।

### 4. 500 पर retry — उन अनुरोधों के लिए जिन्हें दोहराना सुरक्षित है

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf -s reload && sleep 1
for i in 1 2 3 4; do curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8089/retry/; done | sort | uniq -c
```

```text output
      4 200
```

`/retry/` में `http_500` सूची में है, इसलिए B से आए `500` पर Nginx ने A को आज़माया। ये `GET` अनुरोध हैं। जो `POST` पहले ही B तक पहुँच चुका हो, उस पर retry *नहीं* होगा — हो सकता है B ने विफल होने से पहले काम कर दिया हो (भुगतान ले लिया हो) — जब तक आप `non_idempotent` न जोड़ें, जो तभी सुरक्षित है जब बैकएंड दोहराए गए अनुरोध को पहचानकर अनदेखा कर सके।

### 5. अटका हुआ बैकएंड जल्दी मिलने वाला 504 बन जाता है

```bash run
start slow 8095 slow
SECONDS=0
code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8089/slow/)
echo "status $code after about $SECONDS second(s)"
```

```text output
slow (slow) on 8095
status 504 after about 1 second(s)
```

बैकएंड को तीन सेकंड लगते; `proxy_read_timeout 1s` ने एक सेकंड बाद हार मान ली और `504 Gateway Timeout` जवाब दिया। इसके बिना डिफ़ॉल्ट 60 सेकंड है — यूज़र के लिए एक मिनट तक घूमता हुआ स्पिनर देखना, और Nginx के लिए एक कनेक्शन को रोके रखना।

### 6. सब कुछ रोकें

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf -s stop
kill "$(cat A.pid)" "$(cat B.pid)" "$(cat slow.pid)"
```

## आम गलतियाँ

- **non-idempotent अनुरोधों पर retry करना।** `non_idempotent` किसी कार्ड से दो बार पैसे काट सकता है; पहले endpoint को idempotent बनाएँ (उदाहरण के लिए idempotency key से)।
- **हर जगह हर चीज़ पर retry करना।** retry पहले से जूझ रहे सिस्टम पर लोड कई गुना बढ़ा देते हैं; उन्हें सीमित करें (`proxy_next_upstream_tries`) और ऐसे टाइमआउट को प्राथमिकता दें जो जल्दी विफल हो जाएँ।
- **यूज़र्स के इंतज़ार से लंबे टाइमआउट।** 60 सेकंड के इंतज़ार से किसी को फ़ायदा नहीं होता; टाइमआउट इस आधार पर तय करें कि endpoint को आम तौर पर कितना समय चाहिए।
- **केवल passive checks पर निर्भर रहना।** किसी बैकएंड के विफल होने का पता तभी चलता है जब असली अनुरोध उस तक पहुँचते हैं; Kubernetes जैसे orchestrators active health checks (readiness probes) जोड़ते हैं।

## असली सिस्टम में यह कहाँ आता है

यही विचार पूरे स्टैक में दिखते हैं: **Kubernetes** readiness probes विफल हो रहे Pods को किसी Service से बाहर कर देते हैं, **Prometheus** बढ़ती 5xx और 504 दरों पर अलर्ट देता है, और **OpenTelemetry** traces दिखाते हैं कि किस बैकएंड ने किसी अनुरोध को धीमा किया।
