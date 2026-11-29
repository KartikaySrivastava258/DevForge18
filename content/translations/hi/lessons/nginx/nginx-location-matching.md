---
lesson: nginx-location-matching
track: nginx
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 1
title: location मिलान के नियम, गहराई से
learning_objectives:
  - दस्तावेज़ में दिए गए मिलान-क्रम की मदद से अनुमान लगाएँ कि Nginx किसी अनुरोध के लिए कौन-सा location ब्लॉक चुनेगा।
  - exact मिलान, प्रीफ़िक्स (prefix), ^~ और regular expressions का सोच-समझकर इस्तेमाल करें।
  - अंदाज़ा लगाने के बजाय जाँच करके पता करें कि किस location ने अनुरोध का जवाब दिया।
self_check:
  - id: longest-prefix
    prompt: '"location /api/" और "location /api/v1/" होने पर /api/v1/users को कौन सँभालता है — और क्या फ़ाइल में उनका क्रम मायने रखता है?'
    options:
      - { id: a, text: "/api/, क्योंकि वह पहले आता है" }
      - { id: b, text: "/api/v1/ — Nginx सबसे लंबा मेल खाने वाला प्रीफ़िक्स चुनता है, फ़ाइल में क्रम चाहे जो हो" }
      - { id: c, text: "दोनों, एक के बाद एक" }
    explanation: प्रीफ़िक्स locations की तुलना उनकी लंबाई से होती है, स्थान से नहीं। पाठ में आप इसे C और D के साथ देखते हैं।
  - id: regex-beats-prefix
    prompt: /api/v1/logo.png, /api/v1/ प्रीफ़िक्स के बजाय .png वाले regular expression पर क्यों गया?
    options:
      - { id: a, text: "regular expressions हमेशा लंबे होते हैं" }
      - { id: b, text: "सबसे लंबा प्रीफ़िक्स ढूँढने के बाद Nginx regular expressions को फ़ाइल के क्रम में जाँचता है; जो पहला मेल खाता है, वह याद रखे गए प्रीफ़िक्स पर भारी पड़ता है" }
      - { id: c, text: "क्योंकि .png फ़ाइलें ख़ास होती हैं" }
    explanation: याद रखा गया प्रीफ़िक्स तभी इस्तेमाल होता है, जब कोई regular expression मेल न खाए — बशर्ते उस प्रीफ़िक्स पर ^~ न हो।
  - id: caret-tilde
    prompt: /static/ को उन फ़ाइलों के लिए भी कैसे जिताएँ, जिनसे कोई regular expression मेल खाता हो?
    options:
      - { id: a, text: "उसे फ़ाइल में सबसे पहले रखें" }
      - { id: b, text: "location ^~ /static/ इस्तेमाल करें — अगर वह सबसे लंबा मेल खाने वाला प्रीफ़िक्स है, तो regular expressions जाँचे ही नहीं जाते" }
      - { id: c, text: "location = /static/ इस्तेमाल करें" }
    explanation: = केवल ठीक उसी URI /static/ से मेल खाता है; ^~ प्रीफ़िक्स के नीचे की हर चीज़ पर लागू होता है।
---

## एक वाक्य में मूल विचार

हर अनुरोध के लिए Nginx एक तय क्रम से **एक** `location` ब्लॉक चुनता है — **exact** `=` मिलान तुरंत जीत जाता है; वरना **सबसे लंबा प्रीफ़िक्स** याद रखा जाता है, `^~` वाला प्रीफ़िक्स तुरंत जीत जाता है, और अगर ऐसा न हो, तो फ़ाइल के क्रम में मेल खाने वाला पहला **regular expression** याद रखे गए प्रीफ़िक्स पर भारी पड़ता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक डाकघर चिट्ठियों को खानों में छाँटता है। जिस खाने पर पूरा, सटीक पता लिखा है, उसे उसकी चिट्ठी तुरंत मिल जाती है। वरना क्लर्क सबसे विशिष्ट क्षेत्र वाला लेबल ढूँढता है जो फ़िट बैठे ("दिल्ली", फिर "दिल्ली, कनॉट प्लेस"), लेकिन उसे इस्तेमाल करने से पहले, ख़ास नियमों की एक छोटी सूची क्रम से जाँचता है — "FRAGILE लिखी हर चीज़ काउंटर पर जाएगी" — बशर्ते क्षेत्र वाले खाने पर "कोई ख़ास नियम नहीं" का स्टिकर न लगा हो।

सटीक पता `=` है, क्षेत्र वाले लेबल **प्रीफ़िक्स** हैं, ख़ास नियम **regular expressions** हैं, और स्टिकर `^~` है।

यह उदाहरण कहाँ टूटता है: Nginx यह सब माइक्रोसेकंड में करता है, और हमेशा केवल एक ही खाना चुनता है।

## यह कौन-सी समस्या हल करता है

असली कॉन्फ़िगरेशन में स्टैटिक फ़ाइलें, एक API, health checks और ख़ास मामले, सब मिले होते हैं। जब कोई अनुरोध गलत ब्लॉक में पहुँच जाता है — API को फ़ाइल की तरह सर्व कर दिया जाए, या इमेज फ़ाइलें एप्लिकेशन तक चली जाएँ — तो कारण लगभग हमेशा मिलान का क्रम होता है। इसे जानना, और यह जाँचना कि कौन-सा ब्लॉक जवाब देता है, एक रहस्य को एक पंक्ति के सुधार में बदल देता है।

## यह कैसे काम करता है

```diagram steps=nginx/location-order
```

1. अगर कोई `location = …` URI से ठीक-ठीक मेल खाता है, तो वही इस्तेमाल होता है और खोज ख़त्म हो जाती है।
2. सभी प्रीफ़िक्स locations की तुलना होती है; मेल खाने वाला **सबसे लंबा** प्रीफ़िक्स याद रखा जाता है — फ़ाइल में उनका क्रम मायने नहीं रखता।
3. अगर उस सबसे लंबे प्रीफ़िक्स पर `^~` है, तो वही इस्तेमाल होता है, और regular expressions जाँचे नहीं जाते।
4. वरना regular expressions (`~` case-sensitive, `~*` case-insensitive) को **उसी क्रम में आज़माया जाता है जिसमें वे लिखे गए हैं**; पहला मेल इस्तेमाल होता है।
5. अगर कोई मेल नहीं खाता, तो याद रखा गया प्रीफ़िक्स इस्तेमाल होता है।

## ख़ुद करके देखें

> **लोकल लैब** — पाठ 1 की तरह Nginx चाहिए। Nginx आपके अपने यूज़र के रूप में एक अस्थायी फ़ोल्डर में, पोर्ट 8089 पर चलता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. एक कॉन्फ़िगरेशन, जिसमें हर location अपना नाम बताता है

```bash run
mkdir -p nginx-locations/tmp && cd nginx-locations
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
        location = /               { return 200 "A: exact = /\n"; }
        location /                 { return 200 "B: prefix /\n"; }
        location /api/             { return 200 "C: prefix /api/\n"; }
        location /api/v1/          { return 200 "D: prefix /api/v1/\n"; }
        location ^~ /static/       { return 200 "E: prefix ^~ /static/\n"; }
        location ~ \.png$          { return 200 "F: regex, ends in .png\n"; }
        location ~ ^/api/.*\.json$ { return 200 "G: regex, /api/ and ends in .json\n"; }
    }
}
EOF
nginx -p "$PWD" -e error.log -c nginx.conf -t 2>&1 | tail -n 1
nginx -p "$PWD" -e error.log -c nginx.conf
```

```text output
nginx: configuration file …/nginx.conf test is successful
```

फ़ाइलें सर्व करने के बजाय हर location अपने अक्षर के साथ जवाब देता है (`return 200 "…"`), इसलिए हर रिस्पॉन्स आपको बताता है कि कौन-सा ब्लॉक चुना गया।

### 2. नौ पाथ माँगें

```bash run
for path in / /about /api/ /api/users /api/v1/users /api/v1/users.json /static/logo.png /img/logo.png /api/v1/logo.png; do
  printf '%-20s ' "$path"
  curl -s "http://127.0.0.1:8089$path"
done
```

```text output
/                    A: exact = /
/about               B: prefix /
/api/                C: prefix /api/
/api/users           C: prefix /api/
/api/v1/users        D: prefix /api/v1/
/api/v1/users.json   G: regex, /api/ and ends in .json
/static/logo.png     E: prefix ^~ /static/
/img/logo.png        F: regex, ends in .png
/api/v1/logo.png     F: regex, ends in .png
```

हर पंक्ति को पाँचों नियमों के साथ पढ़ें:

- `/` — एक exact `=` मिलान: **A**, और खोज रुक जाती है। `/about` केवल प्रीफ़िक्स `/` से मेल खाता है: **B**।
- `/api/users` — **C**; `/api/v1/users` — **D**, जो लंबा प्रीफ़िक्स है, हालाँकि फ़ाइल में C पहले आता है।
- `/api/v1/users.json` — सबसे लंबा प्रीफ़िक्स D है, लेकिन regular expression **G** मेल खाता है, इसलिए G जीतता है।
- `/static/logo.png` — `.png` वाला regex मेल खा जाता, लेकिन सबसे लंबे प्रीफ़िक्स `/static/` पर `^~` है: regex कभी जाँचे ही नहीं जाते, **E**।
- `/img/logo.png` और `/api/v1/logo.png` — मेल खाने वाला पहला regex, **F**, प्रीफ़िक्स `/` और `/api/v1/` पर भारी पड़ता है।

### 3. क्रम मायने रखता है — लेकिन केवल regular expressions के लिए

दोनों regular expressions की जगह आपस में बदलें और फिर से ऐसा पाथ माँगें जिससे दोनों मेल खा सकते हों:

```bash run
sed -i 's#location ~ \\.png\$ #location ~ \\.json\$#; s#return 200 "F: regex, ends in .png\\n"#return 200 "F2: regex, ends in .json\\n"#' nginx.conf
grep -o 'location ~ [^ ]*' nginx.conf
nginx -p "$PWD" -e error.log -c nginx.conf -s reload
sleep 1
curl -s http://127.0.0.1:8089/api/v1/users.json
```

```text output
location ~ \.json$
location ~ ^/api/.*\.json$
F2: regex, ends in .json
```

अब फ़ाइल में एक `.json` regex G से **पहले** आता है, और दोनों `/api/v1/users.json` से मेल खाते हैं: पहला जीतता है। प्रीफ़िक्स locations का क्रम बदलने से नतीजा कभी नहीं बदलता; regular expressions का क्रम बदलने से बदल सकता है।

### 4. Nginx को रोकें

```bash run
nginx -p "$PWD" -e error.log -c nginx.conf -s stop
```

## सिमुलेशन में करके देखें

locations जोड़ें, हटाएँ और उनका क्रम बदलें, पाथ भेजें, और पढ़ें कि हर बार कोई location क्यों जीतता है। यह Nginx के मिलान-क्रम का एक लेबल किया हुआ शिक्षण मॉडल है, जिसे इस पाठ में असली Nginx के दिए जवाबों से मिलाकर जाँचा गया है।

```simulation nginx-location-matcher scenario=docs
```

## आम गलतियाँ

- **यह उम्मीद करना कि फ़ाइल का पहला location जीतेगा।** प्रीफ़िक्स उनकी लंबाई से चुने जाते हैं; केवल regular expressions को क्रम से आज़माया जाता है।
- **ऐसा regex जो अनचाहे ही उन अनुरोधों को पकड़ ले** जो किसी प्रीफ़िक्स के लिए थे — जैसे `\.png$` का `/api/v1/logo.png` को पकड़ लेना। जिन प्रीफ़िक्स को ओवरराइड नहीं होना चाहिए, उन पर `^~` इस्तेमाल करें।
- **पूरे फ़ोल्डर के लिए `=` इस्तेमाल करना।** `location = /static/` केवल ठीक उसी URI `/static/` से मेल खाता है।
- **बहुत ज़्यादा regular expressions।** उन तक पहुँचने वाले हर अनुरोध पर उन्हें एक-एक करके जाँचा जाता है; जहाँ हो सके, प्रीफ़िक्स को प्राथमिकता दें।
- **जाँचने के बजाय अंदाज़ा लगाना।** यहाँ की तरह हर location में एक अस्थायी `return 200 "name"` ठीक-ठीक दिखा देता है कि कौन-सा ब्लॉक जवाब देता है।

## असली सिस्टम में यह कहाँ आता है

किसी एप्लिकेशन के आगे एक आम server `/api/` को `proxy_pass` से ऐप तक भेजता है (पाठ 2), `/static/` को `^~` के साथ डिस्क से सर्व करता है, और किसी लोड बैलेंसर या **Kubernetes** probe के लिए एक exact `location = /health` जोड़ता है। यही मिलान के नियम तय करते हैं कि **Prometheus** कहाँ से scrape करता है और कौन-से पाथ कैश होते हैं।
