---
lesson: nginx-access-control
track: nginx
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: एक्सेस कंट्रोल और कनेक्शन सीमाएँ
learning_objectives:
  - IP पते और नेटवर्क के आधार पर अनुरोधों को अनुमति दें या अस्वीकार करें, और अनुमान लगाएँ कि कौन-सा नियम लागू होगा।
  - htpasswd फ़ाइल से HTTP basic authentication के ज़रिए किसी location को सुरक्षित करें, और इसकी सीमाएँ जानें।
  - satisfy any से दोनों को एक साथ इस्तेमाल करें, और limit_conn से हर क्लाइंट के एक साथ खुले कनेक्शन सीमित करें।
self_check:
  - id: order
    prompt: 'किसी location में लिखा है: allow 10.0.0.0/8; deny all; — एक अनुरोध 192.168.1.5 से आता है। क्या होता है?'
    options:
      - { id: a, text: "अनुमति मिलती है, क्योंकि allow पहले आता है" }
      - { id: b, text: "403 के साथ अस्वीकार: नियम पहले मेल तक क्रम से जाँचे जाते हैं, और 192.168.1.5 से मेल खाने वाला पहला नियम deny all है" }
      - { id: c, text: "Nginx पासवर्ड माँगता है" }
    explanation: 192.168.1.5, 10.0.0.0/8 में नहीं है, इसलिए पहला नियम मेल नहीं खाता; deny all मेल खाता है।
  - id: basic-auth
    prompt: basic authentication का इस्तेमाल केवल HTTPS पर ही क्यों करना चाहिए?
    options:
      - { id: a, text: "HTTPS पर यह तेज़ होता है" }
      - { id: b, text: "ब्राउज़र हर अनुरोध के साथ यूज़र नाम और पासवर्ड भेजता है, केवल base64 में एन्कोड करके — जो भी सादा HTTP ट्रैफ़िक पढ़ सकता है, वह उन्हें डिकोड कर सकता है" }
      - { id: c, text: "Nginx इसे HTTP पर अस्वीकार कर देता है" }
    explanation: Base64 एक एन्कोडिंग है, एन्क्रिप्शन नहीं। basic auth को TLS (पिछला पाठ) के साथ इस्तेमाल करें।
  - id: satisfy
    prompt: 'किसी location में satisfy any; allow 10.0.0.0/8; deny all; और basic auth है। किसे प्रवेश मिलता है?'
    options:
      - { id: a, text: "केवल 10.0.0.0/8 से आए वे अनुरोध, जो मान्य पासवर्ड भी भेजते हैं" }
      - { id: b, text: "10.0.0.0/8 से आए अनुरोध बिना पासवर्ड के, और कहीं और से आए अनुरोध मान्य पासवर्ड के साथ" }
      - { id: c, text: "किसी को नहीं" }
    explanation: satisfy any किसी अनुरोध को तब प्रवेश देता है जब कम से कम एक एक्सेस जाँच पास हो जाए; satisfy all (डिफ़ॉल्ट) के लिए सभी जाँचों का पास होना ज़रूरी है।
---

## एक वाक्य में मूल विचार

अनुरोध के एप्लिकेशन तक पहुँचने से पहले Nginx तय कर सकता है कि उसे **कौन** भेज सकता है — **IP पते** से (`allow`/`deny`), **पासवर्ड** से (`auth_basic`), या दोनों में से किसी एक से (`satisfy any`) — और कोई एक क्लाइंट एक साथ **कितना** इस्तेमाल कर सकता है (`limit_conn`)।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

स्कूल के एक कार्यक्रम में प्रवेश के तीन तरीके हैं: इसी स्कूल के विद्यार्थी सीधे अंदर आ जाते हैं (IP नियम), मेहमान दरवाज़े पर टिकट दिखाते हैं (पासवर्ड), और किसी को भी एक साथ बीस दोस्त लाने की अनुमति नहीं है (कनेक्शन सीमा)।

यह उदाहरण कहाँ टूटता है: IP पता बताता है कि अनुरोध किस नेटवर्क से आया, यह नहीं कि उसे किस व्यक्ति ने भेजा।

## यह कौन-सी समस्या हल करता है

एडमिन पेज, staging साइटें और आंतरिक रिपोर्टें इंटरनेट के लिए खुली नहीं होनी चाहिए, और सैकड़ों कनेक्शन खोलने वाला एक क्लाइंट बाक़ी सबको संसाधनों से वंचित कर सकता है। ये जाँचें Nginx में रखने से उसके पीछे का हर एप्लिकेशन एक ही तरह से सुरक्षित हो जाता है — एप्लिकेशन कोड की एक भी पंक्ति चलने से पहले।

## यह कैसे काम करता है

![चार बक्से। allow और deny IP पते या नेटवर्क के आधार पर फ़ैसला करते हैं, और पहला मेल खाने वाला नियम जीतता है; अस्वीकार किए गए अनुरोधों को 403 मिलता है। auth_basic एक htpasswd फ़ाइल के आधार पर यूज़र नाम और पासवर्ड माँगता है; अस्वीकार किए गए अनुरोधों को 401 मिलता है। satisfy any उन अनुरोधों को अंदर आने देता है जो IP नियम या पासवर्ड, दोनों में से कोई एक जाँच पास करते हैं, इसलिए नेटवर्क के अंदर के यूज़र्स को कोई प्रॉम्प्ट नहीं मिलता। limit_conn हर IP के खुले कनेक्शन सीमित करता है; एक साथ बहुत ज़्यादा कनेक्शन 503 के साथ अस्वीकार हो जाते हैं।](media:nginx/access-control.svg "किसी भी अनुरोध के एप्लिकेशन तक पहुँचने से पहले जाँचें कि कौन पूछ रहा है (पता या पासवर्ड) और वह एक साथ कितना इस्तेमाल कर सकता है।")

- `allow` और `deny` पते या नेटवर्क (`10.0.0.0/8`) लेते हैं; नियम **पहले मेल तक क्रम से** जाँचे जाते हैं। अस्वीकार किए गए अनुरोध को `403 Forbidden` मिलता है।
- `auth_basic_user_file` के साथ `auth_basic "realm"` यूज़र नाम और पासवर्ड माँगता है, जिन्हें hash की गई प्रविष्टियों (उदाहरण के लिए `openssl passwd -apr1` से बनी) से मिलाकर जाँचा जाता है। मान्य credentials के बिना आए अनुरोध को `401 Unauthorized` और एक `WWW-Authenticate` हेडर मिलता है।
- `satisfy all` (डिफ़ॉल्ट) के लिए हर एक्सेस जाँच का पास होना ज़रूरी है; `satisfy any` के लिए कम से कम एक का।
- `limit_conn_zone` और `limit_conn` तय करते हैं कि कोई key — आम तौर पर क्लाइंट का पता — एक साथ ज़्यादा से ज़्यादा कितने कनेक्शन खुले रख सकती है; अतिरिक्त कनेक्शनों को `503` मिलता है, जब तक `limit_conn_status` कुछ और न कहे।

```diagram steps=nginx/access-requests
```

## ख़ुद करके देखें

> **लोकल लैब** — Nginx, `openssl` और `curl` चाहिए। Nginx आपके यूज़र के रूप में एक अस्थायी फ़ोल्डर से पोर्ट 8089 पर चलता है। आपके अनुरोध `127.0.0.1` से आते हैं, जिसका इस्तेमाल नीचे के नियम करते हैं। पासवर्ड केवल इस पाठ के लिए है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. एक पासवर्ड फ़ाइल और चार सुरक्षित locations

```bash run
mkdir -p nginx-access-lab/tmp && cd nginx-access-lab
for area in admin local staff reports downloads; do mkdir -p "www/$area"; done
for area in admin local staff reports; do echo "$area page" > "www/$area/index.html"; done
head -c 65536 /dev/zero | tr '\0' 'x' > www/downloads/slides.txt
printf 'asha:%s\n' "$(openssl passwd -apr1 'lesson-only-pw')" > htpasswd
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
    limit_conn_zone $binary_remote_addr zone=perip:1m;

    server {
        listen 127.0.0.1:8089;
        root www;

        location /admin/ {            # only the 10.x office network
            allow 10.0.0.0/8;
            deny all;
        }
        location /local/ {            # only this machine
            allow 127.0.0.1;
            deny all;
        }
        location /staff/ {            # anyone with a password
            auth_basic "Staff area";
            auth_basic_user_file htpasswd;
        }
        location /reports/ {          # this machine without a password, everyone else with one
            satisfy any;
            allow 127.0.0.1;
            deny all;
            auth_basic "Reports";
            auth_basic_user_file htpasswd;
        }
        location /downloads/ {        # one download at a time per client
            limit_conn perip 1;
            limit_rate 16k;
        }
    }
}
EOF
cut -d: -f1 htpasswd
nginx -p "$PWD" -e error.log -c nginx.conf -t 2>&1 | tail -n 1
nginx -p "$PWD" -e error.log -c nginx.conf
```

```text output
asha
nginx: configuration file …/nginx.conf test is successful
```

`htpasswd` फ़ाइल में यूज़र नाम और एक salted hash होता है, पासवर्ड ख़ुद कभी नहीं। हर सुरक्षित location `www` से असली फ़ाइलें सर्व करता है: इनमें से कोई भी `return` का इस्तेमाल नहीं करता, क्योंकि `return` अनुरोध का जवाब Nginx के rewrite phase में दे देता है — access phase से *पहले*, जहाँ `allow`, `deny` और `auth_basic` जाँचे जाते हैं — इसलिए जिस location में केवल `return 200` लिखा हो, वह सबको अंदर आने देगा (यही जाल Nginx लैब में `limit_req` के साथ भी है)। `limit_rate 16k` डाउनलोड को 16 KB प्रति सेकंड तक धीमा कर देता है, ताकि एक डाउनलोड इतनी देर खुला रहे कि कनेक्शन सीमा दिख सके।

### 2. IP नियम

```bash run
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
echo "/admin/ from 127.0.0.1: $(code http://127.0.0.1:8089/admin/)"
echo "/local/ from 127.0.0.1: $(code http://127.0.0.1:8089/local/)"
```

```text output
/admin/ from 127.0.0.1: 403
/local/ from 127.0.0.1: 200
```

`127.0.0.1`, `10.0.0.0/8` में नहीं है, इसलिए `/admin/` आगे बढ़कर `deny all` तक पहुँच गया। `/local/` ठीक इसी पते को अनुमति देता है।

### 3. Basic authentication

```bash run
echo "no password:    $(code http://127.0.0.1:8089/staff/)"
echo "wrong password: $(code -u asha:guess http://127.0.0.1:8089/staff/)"
echo "right password: $(code -u asha:lesson-only-pw http://127.0.0.1:8089/staff/)"
curl -s -o /dev/null -D - http://127.0.0.1:8089/staff/ | grep -i '^www-authenticate' | tr -d '\r'
echo "what curl sends: Authorization: Basic $(printf 'asha:lesson-only-pw' | base64)"
```

```text output
no password:    401
wrong password: 401
right password: 200
WWW-Authenticate: Basic realm="Staff area"
what curl sends: Authorization: Basic YXNoYTpsZXNzb24tb25seS1wdw==
```

- `WWW-Authenticate` के साथ `401` ही ब्राउज़र को अपना लॉगिन बॉक्स दिखाने पर मजबूर करता है; realm वह टेक्स्ट है जो उसमें दिखता है।
- credentials base64 के रूप में जाते हैं — जिन्हें कोई भी डिकोड करके वापस `asha:lesson-only-pw` बना सकता है। Basic authentication केवल HTTPS पर ही सुरक्षित है।

### 4. या तो नेटवर्क, या पासवर्ड

```bash run
echo "/reports/ from 127.0.0.1, no password: $(code http://127.0.0.1:8089/reports/)"
```

```text output
/reports/ from 127.0.0.1, no password: 200
```

`satisfy any` के साथ अकेला IP नियम काफ़ी था। किसी दूसरे पते से आए अनुरोध को `403` के बजाय पासवर्ड का प्रॉम्प्ट मिलता।

### 5. एक समय में एक कनेक्शन

```bash run
curl -s -o /dev/null http://127.0.0.1:8089/downloads/slides.txt &
first=$!
sleep 0.5
echo "second download while the first is running: $(code http://127.0.0.1:8089/downloads/slides.txt)"
wait "$first"
echo "after the first finished: $(code http://127.0.0.1:8089/downloads/slides.txt)"
```

```text output
second download while the first is running: 503
after the first finished: 200
```

16 KB/s पर 64 KB की फ़ाइल में लगभग चार सेकंड लगते हैं। जब तक पहला डाउनलोड खुला है, उसी पते से आया दूसरा कनेक्शन `503` के साथ अस्वीकार हो जाता है; उसके बाद वह सफल हो जाता है।

### 6. Nginx को रोकें

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf -s stop
```

## आम गलतियाँ

- **नियमों का क्रम।** `allow …;` से पहले `deny all;` सबको रोक देता है; पहला मेल खाने वाला नियम जीतता है।
- **proxy के पीछे पतों पर भरोसा करना।** लोड बैलेंसर के पीछे हर अनुरोध लोड बैलेंसर से आता हुआ दिखता है; real-IP मॉड्यूल को सावधानी से कॉन्फ़िगर करें, वरना नियम गलत पता जाँचेंगे।
- **HTTP पर basic auth।** पासवर्ड नेटवर्क पर पढ़ा जा सकता है; TLS इस्तेमाल करें।
- **बहुत सख़्त सीमाएँ।** ब्राउज़र हर पेज के लिए कई कनेक्शन खोलते हैं, और बहुत-से यूज़र एक ही पता साझा कर सकते हैं (दफ़्तर, कैंपस); सीमाओं को वास्तविक जैसे ट्रैफ़िक से जाँचें।

## असली सिस्टम में यह कहाँ आता है

Nginx किसी भी फ़्रेमवर्क से बने एप्लिकेशनों के आगे एडमिन और staging पाथ की रखवाली करता है; एप्लिकेशन फिर भी जाँचता है कि साइन इन किया हुआ यूज़र *क्या* कर सकता है (जैसा **Postman** के authentication वाले पाठ में है)। बड़े सेटअप IP नियमों को फ़ायरवॉल या **Kubernetes** network policies में, और कनेक्शन सीमाओं को लोड बैलेंसर में ले जाते हैं।
