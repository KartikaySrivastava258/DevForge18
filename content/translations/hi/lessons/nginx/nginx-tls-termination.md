---
lesson: nginx-tls-termination
track: nginx
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: लोकल सर्टिफ़िकेट के साथ TLS termination
learning_objectives:
  - localhost के लिए एक self-signed सर्टिफ़िकेट बनाएँ और उसके साथ Nginx से HTTPS सर्व करें।
  - समझाएँ कि क्लाइंट सर्टिफ़िकेट पर भरोसा करने तक उसे अस्वीकार क्यों करते हैं, और यह जाँच उनकी रक्षा क्यों करती है।
  - HTTP को HTTPS पर redirect करें, TLS वर्ज़न सीमित करें, और Strict-Transport-Security भेजें।
self_check:
  - id: self-signed
    prompt: curl, https://localhost:8443 को "self-signed certificate" कहकर अस्वीकार करता है। यह त्रुटि किस चीज़ से बचाती है?
    options:
      - { id: a, text: "धीमे सर्वरों से" }
      - { id: b, text: "किसी धोखेबाज़ से बात करने से: curl पक्का नहीं कर सकता कि सर्वर वही है जो होने का दावा करता है, क्योंकि सर्टिफ़िकेट पर किसी ऐसे अधिकारी (authority) ने हस्ताक्षर नहीं किए जिस पर वह भरोसा करता है" }
      - { id: c, text: "HTTP के पुराने वर्ज़न से" }
    explanation: अकेला एन्क्रिप्शन काफ़ी नहीं है; क्लाइंट को यह भी पता होना चाहिए कि वह किसकी key इस्तेमाल कर रहा है। सर्टिफ़िकेट पर साफ़ तौर पर भरोसा करना (--cacert) या किसी भरोसेमंद CA से हस्ताक्षरित सर्टिफ़िकेट इस्तेमाल करना इसे हल करता है — जाँच छोड़ देना (-k) यह सुरक्षा हटा देता है।
  - id: termination
    prompt: '"Nginx पर TLS termination" का क्या मतलब है?'
    options:
      - { id: a, text: "Nginx TLS को बंद कर देता है" }
      - { id: b, text: "Nginx सर्टिफ़िकेट रखता है और ट्रैफ़िक को डिक्रिप्ट करता है; फिर वह अपने पीछे के एप्लिकेशन से बात करता है, अक्सर किसी निजी नेटवर्क पर सादे HTTP के ज़रिए" }
      - { id: c, text: "ब्राउज़र TLS इस्तेमाल करना बंद कर देता है" }
    explanation: एक ही जगह अपने पीछे के हर एप्लिकेशन के लिए सर्टिफ़िकेट और TLS सेटिंग्स सँभालती है।
  - id: hsts
    prompt: Strict-Transport-Security max-age=31536000 ब्राउज़र से क्या करने को कहता है?
    options:
      - { id: a, text: "पेज को एक साल तक कैश करना" }
      - { id: b, text: "अगले एक साल तक इस होस्ट के लिए केवल HTTPS इस्तेमाल करना, भले ही कोई लिंक या यूज़र http:// टाइप करे" }
      - { id: c, text: "हर साल सर्टिफ़िकेट रिन्यू करना" }
    explanation: HSTS (RFC 6797) उस कमी को दूर करता है, जिसमें redirect से पहले का पहला सादा HTTP अनुरोध बीच में पकड़ा (intercept किया) जा सकता था।
---

## एक वाक्य में मूल विचार

Nginx **TLS को terminate** कर सकता है — सर्टिफ़िकेट रखना, ब्राउज़रों के साथ कनेक्शन को एन्क्रिप्ट करना, और सादे अनुरोध एप्लिकेशन तक आगे भेजना — और **सर्टिफ़िकेट** तभी उपयोगी है जब क्लाइंट यह जाँच सके कि उस पर किसने हस्ताक्षर किए हैं।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

मुहरबंद लिफ़ाफ़ा चिट्ठी को निजी रखता है, लेकिन आपको यह भी जानना होता है कि मुहर किसने लगाई — कोई अजनबी भी लिफ़ाफ़े पर मुहर लगा सकता है। सर्टिफ़िकेट मुहर है, *साथ में* किसी ऐसे व्यक्ति के हस्ताक्षर, जिस पर आप भरोसा करते हैं। ख़ुद बनाई गई मुहर केवल उन्हीं लोगों के लिए काम करती है, जिन्हें आपने बताया है कि "यह मुहर मेरी है"।

यह उदाहरण कहाँ टूटता है: "लिफ़ाफ़ा" (TLS) इमारत के मुख्य डेस्क (Nginx) पर खोला जाता है, और चिट्ठी इमारत के अंदर बिना मुहर के जाती है।

## यह कौन-सी समस्या हल करता है

TLS के बिना नेटवर्क के रास्ते में कोई भी — Wi-Fi, कैंपस का कोई राउटर — ट्रैफ़िक पढ़ और बदल सकता है, जिसमें पासवर्ड और सेशन कुकी भी शामिल हैं। ब्राउज़र सादे HTTP वाली साइटों को असुरक्षित (not secure) बताते हैं और उन पर कुछ सुविधाएँ देने से मना कर देते हैं। Nginx पर TLS को terminate करने से उसके पीछे के हर एप्लिकेशन को एक ही जगह से HTTPS मिल जाता है।

## यह कैसे काम करता है

```diagram steps=nginx/tls-termination
```

- **सर्टिफ़िकेट** किसी public key को एक नाम (यहाँ `localhost`) से जोड़ता है; उससे मेल खाने वाली **private key** सर्वर पर ही रहती है। सार्वजनिक साइटों के सर्टिफ़िकेट पर ऐसी certificate authority (CA) हस्ताक्षर करती है, जिस पर ब्राउज़र भरोसा करते हैं।
- `ssl_certificate` और `ssl_certificate_key` के साथ `listen … ssl` से Nginx TLS बोलने लगता है; `ssl_protocols TLSv1.2 TLSv1.3` (जो डिफ़ॉल्ट भी है) केवल आधुनिक वर्ज़न की अनुमति देता है।
- सादे HTTP वाला एक server ब्लॉक हर अनुरोध का जवाब HTTPS पते पर `301` से दे सकता है।
- `Strict-Transport-Security` (HSTS) ब्राउज़रों से कहता है कि वे इस होस्ट के लिए `max-age` सेकंड तक HTTPS इस्तेमाल करें, भले ही `http://` माँगा जाए।

## ख़ुद करके देखें

> **लोकल लैब** — Nginx, `openssl` और `curl` चाहिए। Nginx आपके यूज़र के रूप में एक अस्थायी फ़ोल्डर से पोर्ट 8089 (HTTP) और 8443 (HTTPS) पर चलता है। सर्टिफ़िकेट केवल `localhost` के लिए और केवल इस पाठ के लिए है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. localhost के लिए एक सर्टिफ़िकेट

```bash run
mkdir -p nginx-tls-lab/tmp && cd nginx-tls-lab
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 7 \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost" \
  -keyout key.pem -out cert.pem 2> /dev/null
openssl x509 -in cert.pem -noout -subject -ext subjectAltName
```

```text output
subject=CN = localhost
X509v3 Subject Alternative Name:
    DNS:localhost
```

- `-x509` एक *self-signed* सर्टिफ़िकेट बनाता है: इस पर किसी CA के बजाय यह ख़ुद हस्ताक्षर करता है। डेवलपमेंट के लिए ठीक है, सार्वजनिक साइट के लिए कभी नहीं।
- `subjectAltName` वह नाम है जिसे क्लाइंट जाँचते हैं; `-days 7` इसकी अवधि जल्दी ख़त्म कर देता है; `-nodes` private key को बिना एन्क्रिप्शन के छोड़ता है, ताकि Nginx बिना passphrase के शुरू हो सके।

### 2. HTTPS, एक redirect और HSTS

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
    default_type text/plain;

    server {
        listen 127.0.0.1:8089;
        return 301 https://localhost:8443$request_uri;
    }

    server {
        listen 127.0.0.1:8443 ssl;
        server_name localhost;
        ssl_certificate cert.pem;
        ssl_certificate_key key.pem;
        ssl_protocols TLSv1.2 TLSv1.3;
        add_header Strict-Transport-Security "max-age=300" always;
        return 200 "hello over HTTPS\n";
    }
}
EOF
nginx -p "$PWD" -e error.log -c nginx.conf -t 2>&1 | tail -n 1
nginx -p "$PWD" -e error.log -c nginx.conf
```

```text output
nginx: configuration file …/nginx.conf test is successful
```

अभ्यास के लिए `max-age=300` (पाँच मिनट) जान-बूझकर छोटा रखा गया है; असली साइटें महीनों का मान इस्तेमाल करती हैं, जब उन्हें पक्का हो जाता है कि HTTPS हर जगह काम करता है।

### 3. क्लाइंट इस पर भरोसा नहीं करता — अभी तक

```bash run fails
curl -sS https://localhost:8443/
```

```text output
curl: (60) SSL certificate problem: self-signed certificate
More details here: https://curl.se/docs/sslcerts.html

curl failed to verify the legitimacy of the server and therefore could not
establish a secure connection to it. To learn more about this situation and
how to fix it, please visit the web page mentioned above.
```

कनेक्शन एन्क्रिप्टेड तो होता, लेकिन curl यह पक्का नहीं कर सकता कि key *किसकी* है: इस सर्टिफ़िकेट पर किसी ऐसे अधिकारी ने हस्ताक्षर नहीं किए जिस पर वह भरोसा करता हो। कोई हमलावर भी self-signed सर्टिफ़िकेट पेश कर सकता है, इसलिए मना करना सही है।

### 4. इस सर्टिफ़िकेट पर साफ़ तौर पर भरोसा करें

```bash run
curl -sS --cacert cert.pem https://localhost:8443/
curl -s -o /dev/null -D - --cacert cert.pem https://localhost:8443/ | grep -i '^strict-transport-security' | tr -d '\r'
echo | openssl s_client -connect 127.0.0.1:8443 -servername localhost -brief 2>&1 | grep '^Protocol version'
echo | openssl s_client -connect 127.0.0.1:8443 -servername localhost -tls1_2 -brief 2>&1 | grep '^Protocol version'
```

```text output
hello over HTTPS
Strict-Transport-Security: max-age=300
Protocol version: TLSv1.3
Protocol version: TLSv1.2
```

- `--cacert cert.pem` curl से ठीक इसी सर्टिफ़िकेट पर भरोसा करने को कहता है — डेवलपमेंट सर्टिफ़िकेट को जाँचने का ईमानदार तरीका। (`curl -k` जाँच को पूरी तरह छोड़ देता; इससे बचें।)
- क्लाइंट और Nginx TLS 1.3 पर सहमत हुए, जो दोनों द्वारा समर्थित सबसे नया वर्ज़न है; केवल TLS 1.2 पेश करने वाला क्लाइंट भी कनेक्ट हो जाता है। पुराने वर्ज़न `ssl_protocols` के कारण अस्वीकार हो जाते हैं।

### 5. सादा HTTP redirect हो जाता है

```bash run
curl -s -o /dev/null -D - http://127.0.0.1:8089/timetable?week=1 | grep -iE '^(HTTP|location)' | tr -d '\r'
curl -s -L --cacert cert.pem http://127.0.0.1:8089/timetable
```

```text output
HTTP/1.1 301 Moved Permanently
Location: https://localhost:8443/timetable?week=1
hello over HTTPS
```

redirect पाथ और query (`$request_uri`) को बनाए रखता है। HTTPS पर पहली बार आने के बाद HSTS के कारण ब्राउज़र सादे HTTP वाला चरण पूरी तरह छोड़ देता है।

### 6. Nginx को रोकें

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf -s stop
```

## आम गलतियाँ

- **आदत के तौर पर `curl -k` (या "accept the risk")।** यह चुपचाप उस जाँच को बंद कर देता है जो HTTPS को भरोसेमंद बनाती है; इसके बजाय उस ख़ास सर्टिफ़िकेट पर भरोसा करें।
- **private key कमिट करना।** `key.pem` कभी किसी रिपॉज़िटरी में नहीं जानी चाहिए — यही नियम Git और Jenkins लैब के secrets पर लागू होता है।
- **HTTPS तैयार होने से पहले लंबा HSTS।** ब्राउज़र `max-age` की पूरी अवधि तक उसका पालन करते हैं; छोटे मान से शुरू करें।
- **प्रोडक्शन में self-signed सर्टिफ़िकेट।** सार्वजनिक साइटें किसी भरोसेमंद CA के सर्टिफ़िकेट इस्तेमाल करती हैं — कई साइटें उन्हें मुफ़्त पाती हैं और वे अपने-आप रिन्यू होते हैं (उदाहरण के लिए ACME प्रोटोकॉल के ज़रिए)।

## असली सिस्टम में यह कहाँ आता है

Nginx (या कोई क्लाउड लोड बैलेंसर, या **Kubernetes** ingress) एप्लिकेशन के आगे TLS को terminate करता है; सर्टिफ़िकेट अपने-आप रिन्यू होते हैं और secrets के रूप में रखे जाते हैं; और **Prometheus** किसी सर्टिफ़िकेट की अवधि ख़त्म होने से पहले अलर्ट भेजता है — अवधि ख़त्म हो चुका सर्टिफ़िकेट आउटेज के सबसे आम कारणों में से एक है।
