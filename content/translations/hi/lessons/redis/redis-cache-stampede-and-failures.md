---
lesson: redis-cache-stampede-and-failures
track: redis
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Cache stampede और विफलता के दूसरे तरीके
learning_objectives:
  - एक cache stampede — बहुत-से अनुरोधों का एक साथ एक ही key को miss करना — दोबारा पैदा करें, और उससे होने वाली डेटाबेस क्वेरी गिनें।
  - कम समय तक रहने वाले लॉक (SET NX EX) से इसे रोकें, ताकि एक अनुरोध वैल्यू की दोबारा गणना करे और बाकी इंतज़ार करें।
  - विफलता के दो और तरीके, cache penetration और synchronised expiry, पहचानें, और negative caching और TTL jitter लागू करें।
self_check:
  - id: stampede
    prompt: 60 s के TTL वाली एक प्रोडक्ट पेज key को हर सेकंड 500 बार पढ़ा जाता है। वह एक्सपायर हो जाती है। सुरक्षा के बिना क्या होता है?
    options:
      - { id: a, text: "एक अनुरोध उसे दोबारा बनाता है और बाकी इंतज़ार करते हैं" }
      - { id: b, text: "वैल्यू दोबारा बनने से पहले आने वाला हर अनुरोध कैश में miss होता है और डेटाबेस से क्वेरी करता है — यह stampede है" }
      - { id: c, text: "Redis उसे अपने-आप दोबारा बना देता है" }
    explanation: Cache-aside कोड हर अनुरोध में स्वतंत्र रूप से जाँचता है, miss होता है और क्वेरी करता है। जब तक पहला अनुरोध वैल्यू वापस नहीं लिख देता, बाकी सभी वही महँगा काम करते हैं।
  - id: lock
    prompt: लॉक केवल SET … NX के बजाय SET … NX EX 5 क्यों इस्तेमाल करता है?
    options:
      - { id: a, text: "EX इसे तेज़ बनाता है" }
      - { id: b, text: "अगर लॉक रखने वाला अनुरोध क्रैश हो जाए, तो लॉक सबको हमेशा के लिए रोकने के बजाय 5 s बाद अपने-आप एक्सपायर हो जाता है" }
      - { id: c, text: "NX, EX के बिना काम नहीं करता" }
    explanation: लॉक से बाहर निकलने का कोई रास्ता हमेशा होना चाहिए। एक्सपायरी उस समय से लंबी होनी चाहिए जो दोबारा गणना में आमतौर पर लगता है।
  - id: penetration
    prompt: Bots /products/99999, /products/99998 … माँगते हैं — ऐसी IDs जो मौजूद ही नहीं हैं। कैश मदद क्यों नहीं करता, और क्या मदद करता है?
    options:
      - { id: a, text: "वह मदद करता है; कुछ करने की ज़रूरत नहीं" }
      - { id: b, text: "न मिलने वाली rows के लिए कुछ भी कैश नहीं होता, इसलिए हर अनुरोध डेटाबेस तक पहुँचता है; कम समय तक रहने वाला 'not found' चिह्न कैश करने से दोहराव रुक जाता है" }
      - { id: c, text: "मौजूदा keys का TTL बढ़ाएँ" }
    explanation: यही cache penetration है। Negative caching (और rate limiting) न मिलने वाले डेटा के अनुरोधों को डेटाबेस पर बार-बार चोट करने से रोकते हैं।
---

## एक वाक्य में मूल विचार

कैश कुछ ख़ास तरीकों से हालात को *और बिगाड़* सकता है — जब कोई hot key एक्सपायर होती है तो **stampede**, जब अनुरोध ऐसा डेटा माँगते हैं जो मौजूद नहीं है तो **penetration**, और जब बहुत-सी keys एक साथ ख़त्म होती हैं तो **synchronised expiry** — और हर एक का एक छोटा, जाना-माना इलाज है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

स्कूल की कैंटीन का मेन्यू बोर्ड हर घंटे मिटाया जाता है। जिस क्षण वह खाली होता है, पचास विद्यार्थी एक साथ रसोई की ओर दौड़ते हैं यह पूछने कि खाने में क्या है — और रसोइया खाना ही नहीं बना पाता। बेहतर यह है: खाली बोर्ड देखने वाला पहला विद्यार्थी "अपडेट हो रहा है" की पर्ची लगा दे और एक बार पूछ ले; बाकी सब एक पल रुकें और नया बोर्ड पढ़ लें।

मेन्यू बोर्ड **कैश** है, रसोई की ओर भीड़ **stampede** है, और वह पर्ची **लॉक** है।

इस उदाहरण की सीमा: सॉफ़्टवेयर में "विद्यार्थी" मिलीसेकंडों के भीतर पहुँचते हैं, इसलिए भीड़ तब भी लगती है जब कोई अधीर नहीं होता।

## यह कौन-सी समस्या हल करता है

कैश डेटाबेस की सुरक्षा के लिए जोड़े जाते हैं — और फिर डेटाबेस कैश पर *निर्भर* हो जाता है। अगर बोझ के दौरान कोई लोकप्रिय key एक्सपायर हो जाए, या bots बेतुकी IDs माँगें, तो डेटाबेस पर एक साथ उससे भी ज़्यादा ट्रैफ़िक आ सकता है जितना उसने कैश के बिना कभी देखा था। ये विफलताएँ ठीक व्यस्ततम समय पर सामने आती हैं, इसीलिए इनका अभ्यास करना सार्थक है।

## यह कैसे काम करता है

```diagram steps=redis/stampede
```

- **Stampede (dog-piling)**: बहुत-से अनुरोध एक ही क्षण में एक ही key को miss करते हैं और सभी डेटाबेस से क्वेरी करते हैं। इलाज: `SET lock:key token NX EX seconds` से एक छोटा **लॉक**, ताकि एक अनुरोध दोबारा गणना करे जबकि बाकी इंतज़ार करें और फिर से पढ़ें; या लोकप्रिय keys को उनके एक्सपायर होने से *पहले* रिफ़्रेश करना।
- **Penetration**: मौजूद न होने वाली keys के अनुरोध हमेशा miss होते हैं। इलाज: छोटे TTL के साथ एक "not found" चिह्न कैश करें (**negative caching**), और rate limit लगाएँ।
- **Synchronised expiry (avalanche)**: एक ही TTL के साथ एक साथ लिखी गई keys एक साथ एक्सपायर होती हैं। इलाज: TTL में बेतरतीब **jitter** जोड़ें।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठों वाला Redis सर्वर और `redis-cli`। "डेटाबेस" एक शेल फ़ंक्शन है, जो अपनी कॉल गिनता है और हर क्वेरी में एक सेकंड लेता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. एक धीमा डेटाबेस और एक साधारण cache-aside रीड

```bash run
db_query() {  # pretend database: counts calls, takes one second
  redis-cli INCR stats:db_queries > /dev/null
  sleep 1
  echo "timetable for $1"
}
read_plain() {  # cache-aside, no protection
  local value
  value=$(redis-cli GET "cache:$1")
  if [ -z "$value" ]; then
    value=$(db_query "$1")
    redis-cli SET "cache:$1" "$value" EX 60 > /dev/null
  fi
  echo "$value"
}
redis-cli DEL stats:db_queries cache:week1 > /dev/null
read_plain week1
read_plain week1
echo "database queries: $(redis-cli GET stats:db_queries)"
```

```text output
timetable for week1
timetable for week1
database queries: 1
```

एक समय में एक अनुरोध हो, तो कैश काम करता है: एक miss, एक hit।

### 2. जिस क्षण key मौजूद नहीं है, उस क्षण दस अनुरोध

```bash run
redis-cli DEL stats:db_queries cache:week1 > /dev/null
for i in $(seq 1 10); do read_plain week1 > /dev/null & done; wait
echo "database queries: $(redis-cli GET stats:db_queries)"
```

```text output
database queries: 10
```

दसों अनुरोधों ने कैश को उससे पहले देखा जब उनमें से किसी ने भी वैल्यू वापस लिखी हो — इसलिए दसों ने डेटाबेस से क्वेरी की। किसी असली पेज के साथ, जो हर सेकंड सैकड़ों बार पढ़ा जाता हो, और ऐसी क्वेरी के साथ जिसमें एक सेकंड लगता हो, कैश की एक्सपायरी इसी तरह डेटाबेस पर ज़रूरत से ज़्यादा बोझ डाल सकती है।

### 3. एक दोबारा बनाता है, बाकी इंतज़ार करते हैं

```bash run
read_locked() {
  local value
  for attempt in $(seq 1 50); do
    value=$(redis-cli GET "cache:$1")
    [ -n "$value" ] && { echo "$value"; return; }
    # Only one request gets the lock; it expires by itself if that request dies.
    if [ "$(redis-cli SET "lock:$1" "$$-$attempt" NX EX 5)" = OK ]; then
      # Look again: another request may have rebuilt the value and released the lock just now.
      value=$(redis-cli GET "cache:$1")
      [ -n "$value" ] || { value=$(db_query "$1"); redis-cli SET "cache:$1" "$value" EX 60 > /dev/null; }
      redis-cli DEL "lock:$1" > /dev/null
      echo "$value"; return
    fi
    sleep 0.1
  done
}
redis-cli DEL stats:db_queries cache:week1 lock:week1 > /dev/null
for i in $(seq 1 10); do read_locked week1 > answer-$i.txt & done; wait
echo "database queries: $(redis-cli GET stats:db_queries)"
echo "requests that got the timetable: $(cat answer-*.txt | grep -c 'timetable for week1')"
```

```text output
database queries: 1
requests that got the timetable: 10
```

- `SET lock:week1 … NX EX 5` ठीक एक अनुरोध के लिए सफल होता है (`NX`: केवल तब, जब key मौजूद न हो)। वह अनुरोध डेटाबेस से क्वेरी करता है; बाकी अनुरोध देखते हैं कि लॉक नहीं मिला, 0.1 s इंतज़ार करते हैं और फिर से कैश में देखते हैं।
- `EX 5` सुरक्षा-जाल है: अगर लॉक रखने वाला क्रैश हो जाए, तो लॉक हर अनुरोध को रोकने के बजाय पाँच सेकंड बाद गायब हो जाएगा।
- लॉक लेने के तुरंत बाद वाला दूसरा `GET` मायने रखता है। उसके बिना, कोई अनुरोध कैश को खाली पा सकता है, फिर किसी दूसरे अनुरोध के कैश भरने और लॉक छोड़ने के एक पल *बाद* लॉक जीत सकता है — और डेटाबेस से फिर से क्वेरी कर सकता है। इस पाठ के एक पुराने संस्करण में ठीक यही बग था: एक व्यस्त CI मशीन पर इसकी वजह से एक के बजाय दो क्वेरी हुईं। लॉक मिलने के बाद फिर से जाँचना ("double-checked locking") यह अंतराल बंद कर देता है।
- दस अनुरोध, एक क्वेरी — और हर अनुरोध को फिर भी अपना जवाब मिला, बस थोड़ी देर बाद।

### 4. Cache penetration और negative caching

ऐसे सप्ताह के अनुरोध, जो मौजूद ही नहीं है:

```bash run
db_lookup() {  # pretend database: only weeks 1 to 12 exist
  redis-cli INCR stats:db_queries > /dev/null
  case "$1" in week[1-9]|week1[0-2]) echo "timetable for $1" ;; *) echo "" ;; esac
}
read_negative() {
  local value
  value=$(redis-cli GET "cache:$1")
  if [ -z "$value" ]; then
    value=$(db_lookup "$1")
    # Cache "not found" too, but only briefly, so a new week appears soon after it is created.
    if [ -n "$value" ]; then redis-cli SET "cache:$1" "$value" EX 60 > /dev/null
    else value="(not found)"; redis-cli SET "cache:$1" "$value" EX 10 > /dev/null; fi
  fi
  echo "$value"
}
redis-cli DEL stats:db_queries cache:week99 > /dev/null
for i in 1 2 3 4 5; do answer=$(read_negative week99); done
echo "answer: $answer"
echo "database queries for 5 requests: $(redis-cli GET stats:db_queries)"
```

```text output
answer: (not found)
database queries for 5 requests: 1
```

"not found" चिह्न के बिना पाँचों अनुरोधों में से हर एक डेटाबेस तक पहुँचता, क्योंकि कैश करने के लिए कभी कोई वैल्यू होती ही नहीं। चिह्न का छोटा TTL (10 s) डेटाबेस को सुरक्षित रखता है, और किसी नए सप्ताह को लंबे समय तक छिपाए भी नहीं रखता।

### 5. Jitter: keys को एक साथ एक्सपायर न होने दें

```bash run
for week in 1 2 3 4 5; do
  ttl=$((300 + RANDOM % 60))   # 5 minutes plus up to one minute of jitter
  redis-cli SET "cache:jitter:week$week" "timetable" EX "$ttl" > /dev/null
done
echo "distinct expiry times: $(for w in 1 2 3 4 5; do redis-cli TTL "cache:jitter:week$w"; done | sort -u | wc -l | tr -d ' ') of 5 (usually)"
```

```text output
distinct expiry times: … of 5 (usually)
```

एक ही क्षण में एक ही TTL के साथ लिखी गई पाँच keys एक ही सेकंड में एक्सपायर होंगी — हर एक के लिए एक छोटा stampede, सब एक साथ। बेतरतीब jitter एक्सपायरी को फैला देता है। (गिनती बेतरतीब है, इसलिए उसे `…` के रूप में दिखाया गया है।)

## आम गलतियाँ

- **बिना एक्सपायरी के लॉक।** तब क्रैश हुआ लॉक-धारक हर अनुरोध को हमेशा के लिए रोक देता है।
- **लॉक के लिए हमेशा इंतज़ार करते रहना।** दोबारा कोशिशों की सीमा तय करें (यहाँ 50 × 0.1 s) और उसके बाद डेटाबेस या त्रुटि का रास्ता अपनाएँ।
- **"not found" को बहुत लंबे समय तक कैश करना।** नया डेटा दिखाई नहीं देता; negative TTL छोटे रखें।
- **यह मान लेना कि कैश हमेशा मौजूद रहेगा।** अगर Redis बंद हो, तो हर अनुरोध डेटाबेस तक पहुँचता है; छोटे टाइमआउट इस्तेमाल करें, और डेटाबेस पर ज़रूरत से ज़्यादा बोझ डालने के बजाय पुराना (stale) डेटा देने या बोझ घटाने (load shedding) पर विचार करें।

## असली सिस्टम में यह कहाँ आता है

DevForge का **Redis** सिमुलेशन (*A cache under load*) आपको समय के साथ stampede और उसके इलाज देखने देता है; cache hit ratio और डेटाबेस क्वेरी दर वाले **Prometheus** डैशबोर्ड प्रोडक्शन में stampede दिखाते हैं; और यही thundering-herd समस्या **Kafka** consumers और **Kubernetes** rollouts में भी दिखती है, जब सब एक साथ रीस्टार्ट होते हैं।
