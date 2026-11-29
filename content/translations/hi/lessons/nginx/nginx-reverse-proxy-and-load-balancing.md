---
lesson: nginx-reverse-proxy-and-load-balancing
track: nginx
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Reverse proxy, 502 त्रुटियाँ और लोड बैलेंसिंग
learning_objectives:
  - Nginx को किसी एप्लिकेशन के आगे reverse proxy के रूप में कॉन्फ़िगर करें।
  - समझाएँ कि proxy को एप्लिकेशन तक कौन-से हेडर पहुँचाने चाहिए और क्यों।
  - एरर लॉग की मदद से 502 Bad Gateway का कारण पता करें।
  - upstream समूह (upstream group) की मदद से अनुरोधों को किसी एप्लिकेशन के कई इंस्टेंस में बाँटें।
self_check:
  - id: bad-gateway
    prompt: यूज़र्स को Nginx से "502 Bad Gateway" दिखता है। समस्या के कहाँ होने की संभावना सबसे ज़्यादा है?
    options:
      - { id: a, text: "यूज़र के ब्राउज़र में" }
      - { id: b, text: "Nginx और एप्लिकेशन के बीच: Nginx को upstream से मान्य रिस्पॉन्स नहीं मिल सका (उदाहरण के लिए, वह चल नहीं रहा है या कॉन्फ़िगर किए गए पते पर नहीं सुन रहा है)" }
      - { id: c, text: "यूज़र के अनुरोध की बॉडी में" }
    explanation: 502 का मतलब है कि gateway (Nginx) को upstream से रिस्पॉन्स नहीं मिल सका। एरर लॉग इसका कारण बताता है — यहाँ "Connection refused", क्योंकि उस पोर्ट पर कुछ भी नहीं सुन रहा था।
  - id: forwarded-for
    prompt: किसी एप्लिकेशन तक proxy करते समय X-Forwarded-For क्यों सेट करें?
    options:
      - { id: a, text: "इसके बिना हर अनुरोध Nginx के अपने पते से आता हुआ दिखता है, इसलिए एप्लिकेशन असली क्लाइंट्स को न लॉग कर सकता है, न उन पर rate limit लगा सकता है" }
      - { id: b, text: "यह अनुरोध को एन्क्रिप्ट करता है" }
      - { id: c, text: "यह HTTP/1.1 के लिए ज़रूरी है" }
    explanation: एप्लिकेशन का TCP कनेक्शन Nginx से आता है। X-Forwarded-For क्लाइंट का पता साथ ले जाता है, और एप्लिकेशन को इस पर तभी भरोसा करना चाहिए जब वह सचमुच आपके proxy के पीछे हो — इसीलिए DevForge इसे केवल TRUST_PROXY=true होने पर पढ़ता है।
  - id: round-robin
    prompt: एक upstream समूह में दो सर्वर हैं और रिस्पॉन्स बारी-बारी से A, B, A, B आते हैं। प्रोडक्शन में यह क्यों उपयोगी है?
    options:
      - { id: a, text: "यह लोड को इंस्टेंस में बाँटता है और आपको रखरखाव के लिए एक इंस्टेंस बंद करने देता है, जबकि बाक़ी सर्व करते रहते हैं" }
      - { id: b, text: "यह हर अनुरोध को दोगुना तेज़ बना देता है" }
      - { id: c, text: "यह डेटा दोनों सर्वरों पर रखता है" }
    explanation: 'लोड बैलेंसिंग क्षमता और उपलब्धता बढ़ाती है। यह स्टेट साझा नहीं करती: किसी एक इंस्टेंस की मेमोरी में रखी कोई भी चीज़ (जैसे DevForge के rate-limit काउंटर) दूसरों को नहीं दिखती, इसीलिए साझा स्टेट डेटाबेस या Redis में होनी चाहिए।'
---

## एक वाक्य में मूल विचार

**reverse proxy** के रूप में Nginx हर अनुरोध प्राप्त करता है, चुने हुए पाथ को एप्लिकेशन सर्वरों तक आगे भेजता है, उनके रिस्पॉन्स लौटाता है, और अनुरोधों को किसी एप्लिकेशन की कई प्रतियों में बाँट सकता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

फिर से रिसेप्शन डेस्क पर चलते हैं: जब कोई अंकों के बारे में पूछता है, तो रिसेप्शनिस्ट परीक्षा कार्यालय को फ़ोन करता है, जवाब लिख लेता है और आगे बता देता है। आने वाले व्यक्ति को कभी जानने की ज़रूरत नहीं पड़ती कि परीक्षा कार्यालय कहाँ है। अगर परीक्षा कार्यालय फ़ोन नहीं उठाता, तो रिसेप्शनिस्ट कहता है "माफ़ कीजिए, कार्यालय जवाब नहीं दे रहा" — यही **502** है। और अगर दो परीक्षा कार्यालय हों, तो रिसेप्शनिस्ट बारी-बारी से दोनों को फ़ोन करता है, ताकि किसी पर भी ज़रूरत से ज़्यादा बोझ न पड़े।

यह उदाहरण कहाँ टूटता है: Nginx साथ में "यह व्यक्ति पते X से आया है" जैसे नोट भी भेजता है, ताकि एप्लिकेशन को फिर भी पता रहे कि असल में कौन पूछ रहा है।

## यह कौन-सी समस्या हल करता है

proxy के बिना हर एप्लिकेशन को सीधे इंटरनेट का सामना करना पड़ता है: अपनी स्टैटिक फ़ाइलें ख़ुद सर्व करना, TLS सँभालना और अपना पोर्ट खोलना। proxy के साथ एक ही सार्वजनिक पता `/` को स्टैटिक फ़ाइलों तक और `/api/` को API तक भेज सकता है, किनारे (edge) पर सुरक्षा सीमाएँ जोड़ सकता है, और ट्रैफ़िक को एप्लिकेशन के कई इंस्टेंस तक भेज सकता है — ताकि एक इंस्टेंस को रीस्टार्ट या अपग्रेड किया जा सके, जबकि बाक़ी सर्व करते रहें।

## यह कैसे काम करता है

```diagram steps=nginx/reverse-proxy
```


- `proxy_pass` अनुरोध को किसी upstream पते या **upstream समूह (upstream group)** तक आगे भेजता है।
- `proxy_set_header` आगे भेजे जाने वाले अनुरोध में हेडर जोड़ता है या बदलता है।
- `upstream` ब्लॉक सर्वरों की सूची देता है; डिफ़ॉल्ट रूप से Nginx अनुरोधों को उन्हें बारी-बारी से भेजता है (**round robin**)।
- अगर upstream तक पहुँचा न जा सके, तो Nginx **502 Bad Gateway** जवाब देता है; अगर वह बहुत धीमा हो, तो **504 Gateway Timeout**।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठ के `nginx-lab` फ़ोल्डर में ही आगे बढ़ें। एक दूसरे टर्मिनल में DevForge शुरू करें (अपने DevForge फ़ोल्डर में `npm start`), ताकि पोर्ट 8080 पर कुछ सुन रहा हो। नीचे की हर कमांड DevForge के CI में एक असली DevForge सर्वर के सामने अपने-आप चलाई जाती है; जाँच की मौजूदा स्थिति के लिए ऊपर दिया गया नोट देखें।

### 1. proxy कॉन्फ़िगरेशन लिखें

यह `nginx.conf` की जगह लेता है। DevForge तक proxy के अलावा, यह दो छोटे डेमो "बैकएंड" (A और B) तय करता है, जो केवल अपना नाम बताते हैं, ताकि आप लोड बैलेंसिंग होते हुए देख सकें, और साथ में जान-बूझकर टूटा हुआ एक रूट भी:

```bash run
cat > nginx.conf <<'EOF'
pid       nginx.pid;
error_log error.log;

events {}

http {
  types {
    text/html html;
    text/css  css;
  }
  default_type application/octet-stream;
  access_log   access.log;
  server_tokens off;

  # Keep Nginx's temporary files inside this folder (no root needed).
  client_body_temp_path temp/body;
  proxy_temp_path       temp/proxy;
  fastcgi_temp_path     temp/fastcgi;
  uwsgi_temp_path       temp/uwsgi;
  scgi_temp_path        temp/scgi;

  upstream devforge {
    server 127.0.0.1:8080;
  }

  upstream demo_backends {
    server 127.0.0.1:8091;
    server 127.0.0.1:8092;
  }

  server {
    listen 127.0.0.1:8091;
    default_type text/plain;
    return 200 "served by backend A\n";
  }

  server {
    listen 127.0.0.1:8092;
    default_type text/plain;
    return 200 "served by backend B\n";
  }

  server {
    listen 127.0.0.1:8088;
    root   site;

    location / {
      try_files $uri $uri/ =404;
    }

    location /api/ {
      proxy_pass http://devforge;
      proxy_set_header Host              $host;
      proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /broken/ {
      proxy_pass http://127.0.0.1:9;
    }

    location /balanced/ {
      proxy_pass http://demo_backends;
    }
  }
}
EOF
nginx -p "$PWD" -e error.log -c nginx.conf -t
```

```text output
nginx: the configuration file …/nginx-lab/nginx.conf syntax is ok
nginx: configuration file …/nginx-lab/nginx.conf test is successful
```

तीनों `proxy_set_header` पंक्तियाँ DevForge को मूल होस्ट नाम, क्लाइंट का असली पता, और यह बताती हैं कि क्लाइंट ने HTTP इस्तेमाल किया या HTTPS। Nginx शुरू करें:

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf
```

### 2. proxy के ज़रिए DevForge तक पहुँचें

```bash run
curl -s http://127.0.0.1:8088/api/health
```

```text output
{"status":"ok"}
```

अनुरोध पोर्ट 8088 पर Nginx के पास गया, जिसने उसे 8080 पर DevForge तक आगे भेजा। देखिए कि रिस्पॉन्स हेडर कहाँ से आए:

```bash run
curl -si http://127.0.0.1:8088/api/health | grep -E "^(HTTP/|Server:|X-Content-Type-Options:)"
```

```text output
HTTP/1.1 200 OK
Server: nginx
X-Content-Type-Options: nosniff
```

`Server: nginx` proxy ने जोड़ा; `X-Content-Type-Options` DevForge ने सेट किया और वह बिना बदले आगे पहुँचा। स्टैटिक फ़ाइलें अब भी Nginx ख़ुद सर्व करता है:

```bash run
curl -s http://127.0.0.1:8088/
```

```text output
<h1>Hello from Nginx</h1>
```

### 3. 502 का कारण पता करें

`/broken/` रूट पोर्ट 9 की ओर इशारा करता है, जहाँ कुछ भी नहीं सुन रहा:

```bash run
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8088/broken/
grep -c "Connection refused" error.log
```

```text output
502
1
```

क्लाइंट को केवल "502 Bad Gateway" पता चलता है; कारण Nginx के एरर लॉग में है (`grep -c` मेल खाने वाली पंक्तियाँ गिनता है)। पूरी प्रविष्टि देखने के लिए `error.log` खोलें, जिसमें वह upstream पता भी है जिस तक पहुँचने की कोशिश की गई थी। जब भी proxy के पीछे का कोई एप्लिकेशन "बंद हो जाए", तो जाँचें कि वह चल रहा है या नहीं और `proxy_pass` में दिए गए पते पर सुन रहा है या नहीं।

### 4. लोड बैलेंसिंग होते हुए देखें

```bash run
for i in 1 2 3 4; do curl -s http://127.0.0.1:8088/balanced/; done
```

```text output
served by backend A
served by backend B
served by backend A
served by backend B
```

Nginx ने अनुरोध दोनों सर्वरों को बारी-बारी से भेजे। प्रोडक्शन में ये एक ही एप्लिकेशन की कई प्रतियाँ होतीं, और एक को रीस्टार्ट किया जा सकता था, जबकि दूसरी सर्व करती रहती।

### 5. Nginx को रोकें

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf -s stop
```

## आम गलतियाँ

- **502 के लिए Nginx को दोष देना।** वह केवल बता रहा है कि upstream विफल हुआ; जाँचें कि एप्लिकेशन चल रहा है और `proxy_pass` में पता सही है, फिर `error.log` पढ़ें।
- **क्लाइंट की जानकारी आगे न भेजना।** `X-Forwarded-For` के बिना एप्लिकेशन को हर अनुरोध proxy से आता दिखता है, इसलिए लॉग और rate limit गलत हो जाते हैं।
- **किसी से भी आए forwarding हेडरों पर भरोसा करना।** क्लाइंट अपना ख़ुद का `X-Forwarded-For` भेज सकता है। इस पर तभी भरोसा करें जब एप्लिकेशन तक केवल आपके proxy के ज़रिए पहुँचा जा सके — DevForge इसे `TRUST_PROXY=true` से चालू करता है।
- **proxy के ज़रिए ऐप को गलत origin के साथ खोलना।** अगर आप DevForge को `http://localhost:8088` पर ब्राउज़ करते हैं, तो DevForge शुरू करते समय `PUBLIC_ORIGIN=http://localhost:8088` सेट करें; वरना उसकी cross-site अनुरोध सुरक्षा साइन इन को अस्वीकार कर देती है, क्योंकि ब्राउज़र का `Origin` अब मेल नहीं खाता।
- **लोड बैलेंसर के पीछे हर इंस्टेंस की अपनी स्टेट रखना।** किसी एक इंस्टेंस की मेमोरी में रखे सेशन या काउंटर दूसरों को नहीं दिखते; साझा स्टेट PostgreSQL या Redis में रखें।

## असली सिस्टम में यह कहाँ आता है

DevForge की अपनी `deploy/nginx/nginx.conf` ठीक इन्हीं विचारों का इस्तेमाल करती है: Nginx एकमात्र सार्वजनिक प्रवेश बिंदु है, अनुरोधों को `X-Forwarded-For` के साथ ऐप तक आगे भेजता है, `/metrics` को इंटरनेट से छिपाता है और किनारे (edge) पर rate limit लागू करता है। जब किसी upstream समूह के पीछे कई इंस्टेंस होते हैं, तो साझा स्टेट **PostgreSQL** और **Redis** में चली जाती है; **Kubernetes** में यह भूमिका एक Ingress या Gateway controller निभाता है, और **Prometheus** 502 और 504 की दरों पर नज़र रखता है, ताकि विफल होते upstream का पता यूज़र्स के बताने से पहले चल जाए।
