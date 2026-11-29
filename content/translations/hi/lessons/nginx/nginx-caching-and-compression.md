---
lesson: nginx-caching-and-compression
track: nginx
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: कैशिंग और कंप्रेशन
learning_objectives:
  - किसी बैकएंड के आगे proxy कैश लगाएँ और रिस्पॉन्स हेडर में MISS और HIT पढ़ें।
  - समझाएँ कि बैकएंड के अपने हेडर (Cache-Control, Set-Cookie) कैसे तय करते हैं कि क्या कैश किया जा सकता है।
  - JSON के लिए gzip कंप्रेशन चालू करें और उससे होने वाली बचत मापें।
self_check:
  - id: hit
    prompt: 30 सेकंड के भीतर तीन एक जैसे अनुरोध कैश से होकर जाते हैं। बैकएंड ने केवल एक गिना। क्यों?
    options:
      - { id: a, text: "बाक़ी दो विफल हो गए" }
      - { id: b, text: "पहला MISS था और Nginx ने रिस्पॉन्स सहेज लिया; अगले दो HIT थे, जिनका जवाब बैकएंड से संपर्क किए बिना कैश से दिया गया" }
      - { id: c, text: "ब्राउज़र ने उन्हें कैश कर लिया" }
    explanation: proxy कैश का यही उद्देश्य है — जब तक कैश की गई प्रति की अवधि ख़त्म नहीं होती, दोहराए गए अनुरोधों का बैकएंड पर कोई बोझ नहीं पड़ता।
  - id: private
    prompt: किसी रिस्पॉन्स में Cache-Control private, no-store (या एक Set-Cookie हेडर) है। Nginx डिफ़ॉल्ट रूप से उसके साथ क्या करता है?
    options:
      - { id: a, text: "उसे proxy_cache_valid सेकंड के लिए कैश करता है" }
      - { id: b, text: "उसे कैश नहीं करता — कैशिंग तय करने में बैकएंड के हेडर की भी भूमिका होती है, और Set-Cookie वाला रिस्पॉन्स कभी कैश नहीं होता" }
      - { id: c, text: "उसे 502 के साथ अस्वीकार कर देता है" }
    explanation: nginx के दस्तावेज़ Expires, Cache-Control, Set-Cookie और Vary को ऐसे हेडर बताते हैं जो कैशिंग के पैरामीटर तय करते हैं, जब तक उन्हें proxy_ignore_headers से अनदेखा न किया जाए — और निजी डेटा के लिए उन्हें अनदेखा करने से एक यूज़र का पेज किसी दूसरे को सर्व हो सकता है।
  - id: gzip
    prompt: JSON को कंप्रेस करने के लिए gzip_types क्यों ज़रूरी है?
    options:
      - { id: a, text: "JSON को कंप्रेस नहीं किया जा सकता" }
      - { id: b, text: "डिफ़ॉल्ट रूप से gzip केवल text/html को कंप्रेस करता है; application/json जैसे दूसरे टाइप सूची में जोड़ने पड़ते हैं" }
      - { id: c, text: "यह JSON को मान्य बनाता है" }
    explanation: gzip मॉड्यूल के दस्तावेज़ कहते हैं कि text/html टाइप वाले रिस्पॉन्स हमेशा कंप्रेस होते हैं; gzip_types दूसरे टाइप जोड़ता है।
---

## एक वाक्य में मूल विचार

Nginx किसी बैकएंड के रिस्पॉन्स को **कैश** कर सकता है — उनकी अवधि ख़त्म होने तक दोहराए गए अनुरोधों का जवाब ख़ुद देता है (`HIT`) — और रिस्पॉन्स को gzip से **कंप्रेस** कर सकता है, और साथ ही बैकएंड के उन हेडरों का सम्मान करता है जो बताते हैं कि क्या कभी कैश नहीं होना चाहिए।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

स्कूल के दफ़्तर से दिन में सौ बार पूछा जाता है, "लंच कब है?"। हर बार रसोई को फ़ोन करने के बजाय रिसेप्शनिस्ट जवाब एक चिपकने वाली पर्ची पर लिख लेता है और वहीं से पढ़कर बता देता है — जब तक वह पुराना न हो जाए। निजी सवाल ("मेरा ग्रेड क्या है?") कभी पर्ची पर नहीं लिखे जाते।

चिपकने वाली पर्ची **कैश** है; निजी सवाल वे रिस्पॉन्स हैं जिन पर **private** लिखा होता है। जवाब को संक्षिप्त रूप में लिखना, ताकि वह पर्ची पर आ जाए, **कंप्रेशन** है।

## यह कौन-सी समस्या हल करता है

बहुत-से अनुरोध एक ही डेटा माँगते हैं, और बैकएंड (और उसका डेटाबेस) हर अनुरोध के लिए वही काम दोबारा करता है। आगे लगा कैश दोहराए गए अनुरोधों को सँभाल लेता है, और कंप्रेशन ट्रांसफ़र का आकार घटाता है — ख़ासकर JSON और HTML के लिए, जो बहुत अच्छी तरह कंप्रेस होते हैं। दोनों पेजों को तेज़ और बैकएंड को सस्ता बनाते हैं, बशर्ते उन्हें इस तरह सेट किया जाए कि निजी डेटा कभी साझा न हो।

## यह कैसे काम करता है

```diagram steps=nginx/cache-gzip
```

- `proxy_cache_path` तय करता है कि कैश किए गए रिस्पॉन्स कहाँ रखे जाएँ, और उनकी keys के लिए एक shared-memory zone बनाता है; `proxy_cache zone` किसी location में उसका इस्तेमाल करता है; `proxy_cache_valid 200 30s` सफल रिस्पॉन्स को 30 सेकंड तक रखता है।
- `$upstream_cache_status` बताता है कि क्या हुआ: `MISS` (बैकएंड से लाया गया), `HIT` (कैश से सर्व किया गया), `EXPIRED`, और दूसरे मान। इसे हेडर के रूप में दिखाने से कैशिंग दिखाई देने लगती है।
- बैकएंड के `Cache-Control` और `Expires` हेडर कैशिंग तय कर सकते हैं या उसे रोक सकते हैं, और `Set-Cookie` वाला रिस्पॉन्स कैश नहीं होता — जब तक `proxy_ignore_headers` कुछ और न कहे।
- `gzip on` उन क्लाइंट्स के लिए रिस्पॉन्स कंप्रेस करता है जो `Accept-Encoding: gzip` भेजते हैं; `gzip_types` बताता है कि (`text/html` के अलावा) कौन-से कंटेंट टाइप कंप्रेस हों; `gzip_vary on` `Vary: Accept-Encoding` जोड़ता है, ताकि दूसरे कैश दोनों संस्करणों को अलग-अलग रखें।

## ख़ुद करके देखें

> **लोकल लैब** — Nginx (जैसा *स्टैटिक फ़ाइलें सर्व करना* पाठ में), `curl` और Node.js चाहिए। Nginx आपके यूज़र के रूप में एक अस्थायी फ़ोल्डर से पोर्ट 8089 पर चलता है; बैकएंड पोर्ट 8092 पर सुनता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. एक बैकएंड, जो अपने अनुरोध गिनता है

```bash run
mkdir -p nginx-cache-lab/tmp && cd nginx-cache-lab
cat > backend.mjs <<'EOF'
// A small API: /timetable is the same for everyone; /private is personal. /hits reports how many requests it served.
import http from "node:http";
let served = 0;
http.createServer((req, res) => {
  if (req.url === "/hits") return res.end(`${served}\n`);
  served++;
  if (req.url === "/private") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "private, no-store" });
    return res.end(JSON.stringify({ user: "asha", grade: "A" }));
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ week: 1, sessions: Array.from({ length: 50 }, (_, i) => ({ day: i % 5, room: `Room ${200 + i}`, title: "Databases lecture" })) }));
}).listen(8092, "127.0.0.1", () => console.log("backend on http://127.0.0.1:8092"));
EOF
node backend.mjs > backend.log 2>&1 &
echo $! > backend.pid
for i in $(seq 1 30); do grep -q 'on http' backend.log && break; sleep 0.2; done
cat backend.log
```

```text output
backend on http://127.0.0.1:8092
```

### 2. कैश और gzip के साथ Nginx

```bash run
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

    proxy_cache_path tmp/cache levels=1:2 keys_zone=pages:1m max_size=10m inactive=10m use_temp_path=off;

    gzip on;
    gzip_types application/json;
    gzip_min_length 256;
    gzip_vary on;

    server {
        listen 127.0.0.1:8089;
        location / {
            proxy_pass http://127.0.0.1:8092;
            proxy_cache pages;
            proxy_cache_valid 200 30s;
            add_header X-Cache-Status $upstream_cache_status always;
        }
    }
}
EOF
nginx -p "$PWD" -e error.log -c nginx.conf -t 2>&1 | tail -n 1
nginx -p "$PWD" -e error.log -c nginx.conf
```

```text output
nginx: configuration file …/nginx.conf test is successful
```

- `keys_zone=pages:1m` — कैश keys के लिए 1 MB का shared-memory zone (दस्तावेज़ के अनुसार लगभग 8 हज़ार keys); `max_size=10m` डिस्क पर फ़ाइलों की ऊपरी सीमा तय करता है; `inactive=10m` उन प्रविष्टियों को हटा देता है जिन्हें 10 मिनट तक किसी ने नहीं माँगा।
- `gzip_min_length 256` बहुत छोटे रिस्पॉन्स को छोड़ देता है, जहाँ कंप्रेशन से कोई बचत नहीं होती।

### 3. पहले MISS, फिर HIT

```bash run
status() { curl -s -o /dev/null -D - "http://127.0.0.1:8089$1" | grep -i '^x-cache-status' | tr -d '\r'; }
for i in 1 2 3; do status /timetable; done
echo "backend requests: $(curl -s http://127.0.0.1:8092/hits)"
```

```text output
X-Cache-Status: MISS
X-Cache-Status: HIT
X-Cache-Status: HIT
backend requests: 1
```

पहला अनुरोध बैकएंड से लाया गया और सहेज लिया गया; अगले दो Nginx के कैश से आए। तीन अनुरोधों का बोझ बैकएंड पर केवल एक के बराबर पड़ा।

### 4. निजी रिस्पॉन्स निजी ही रहते हैं

```bash run
for i in 1 2; do status /private; done
echo "backend requests: $(curl -s http://127.0.0.1:8092/hits)"
```

```text output
X-Cache-Status: MISS
X-Cache-Status: MISS
backend requests: 3
```

बैकएंड ने `/private` पर `private, no-store` लिखा था, इसलिए Nginx ने उसे नहीं सहेजा — हर अनुरोध बैकएंड तक गया। इसे कैश करने पर आशा का ग्रेड अगले आने वाले व्यक्ति को दिख जाता। इसी कारण, कुकी सेट करने वाले रिस्पॉन्स भी कैश नहीं होते।

### 5. कंप्रेशन

```bash run
echo "without gzip: $(curl -s http://127.0.0.1:8089/timetable | wc -c | tr -d ' ') bytes"
echo "with gzip:    $(curl -s -H 'Accept-Encoding: gzip' http://127.0.0.1:8089/timetable | wc -c | tr -d ' ') bytes"
curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' http://127.0.0.1:8089/timetable | grep -iE '^(content-encoding|vary)' | tr -d '\r'
```

```text output
without gzip: 2823 bytes
with gzip:    260 bytes
Vary: Accept-Encoding
Content-Encoding: gzip
```

JSON अपने आकार के दसवें हिस्से से भी छोटा हो गया — बार-बार दोहराया जाने वाला टेक्स्ट बहुत अच्छी तरह कंप्रेस होता है। `Vary: Accept-Encoding` ब्राउज़रों और दूसरे कैश को बताता है कि रिस्पॉन्स अनुरोध के उस हेडर पर निर्भर करता है।

### 6. सब कुछ रोकें

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf -s stop
kill "$(cat backend.pid)"
```

## आम गलतियाँ

- **निजी पेज कैश करना।** "hit rate सुधारने" के लिए `proxy_ignore_headers` से `Cache-Control` या `Set-Cookie` को अनदेखा करने पर एक यूज़र का डेटा किसी दूसरे को सर्व हो सकता है।
- **त्रुटियाँ कैश करना।** `proxy_cache_valid` में स्टेटस कोड न देने पर केवल कुछ सफल रिस्पॉन्स कैश होते हैं; सोच-समझकर तय करें कि 404 कैश हों या नहीं, और कितनी देर के लिए।
- **पहले से कंप्रेस की गई फ़ाइलों को कंप्रेस करना।** इमेज, वीडियो और zip फ़ाइलें छोटी नहीं होतीं; `gzip_types` में केवल टेक्स्ट टाइप रखें।
- **यह देखने का कोई तरीका न होना कि क्या हुआ।** `X-Cache-Status` जैसे हेडर या लॉग फ़ील्ड के बिना कैश को डीबग करना अंदाज़े का खेल है।

## असली सिस्टम में यह कहाँ आता है

Nginx (या कोई CDN) एप्लिकेशन के आगे सार्वजनिक API रिस्पॉन्स और पेज कैश करता है; **Redis** एप्लिकेशन के *अंदर* डेटा कैश करता है; और **Prometheus** डैशबोर्ड कैश के hit ratio पर नज़र रखते हैं, ताकि कैशिंग तोड़ने वाला कोई बदलाव डेटाबेस से पहले पकड़ में आ जाए।
