---
lesson: redis-memory-and-eviction
track: redis
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: मेमोरी की सीमाएँ और eviction policies
learning_objectives:
  - मेमोरी की सीमा सेट करें और समझाएँ कि उस सीमा तक पहुँचने पर Redis क्या करता है।
  - किसी कैश के लिए eviction policy चुनें, और समझाएँ कि volatile policies, allkeys वाली policies से कैसे अलग हैं।
  - जाँचें कि Redis keys को हटा (evict कर) रहा है या नहीं, और उसके बाद सुरक्षित सेटिंग्स वापस लागू करें।
self_check:
  - id: noeviction
    prompt: Redis noeviction policy के साथ अपनी मेमोरी की सीमा पर है। एक क्लाइंट SET चलाता है। क्या होता है?
    options:
      - { id: a, text: "Redis जगह बनाने के लिए एक पुरानी key मिटा देता है" }
      - { id: b, text: "write एक त्रुटि के साथ अस्वीकार हो जाता है; मौजूदा डेटा की रीड अब भी काम करती हैं" }
      - { id: c, text: "Redis क्रैश हो जाता है" }
    explanation: पाठ में आप OOM त्रुटि देखते हैं। noeviction हर key को रखता है और नया डेटा सहेजने वाली कमांड को अस्वीकार कर देता है।
  - id: cache-policy
    prompt: Redis का इस्तेमाल केवल एक डेटाबेस के आगे कैश के रूप में होता है। कौन-सी policy एक अच्छा डिफ़ॉल्ट है?
    options:
      - { id: a, text: "noeviction" }
      - { id: b, text: "allkeys-lru — सबसे कम हाल में इस्तेमाल हुई keys हटाएँ; कैश की एंट्री प्रतियाँ होती हैं, इसलिए एक के खोने की कीमत केवल एक डेटाबेस रीड है" }
      - { id: c, text: "volatile-ttl, जबकि कोई TTL सेट नहीं है" }
    explanation: Redis के दस्तावेज़ allkeys-lru को तब एक अच्छा डिफ़ॉल्ट कहते हैं जब आपके पास किसी दूसरी policy को चुनने का कोई कारण न हो, क्योंकि कैश की एंट्री कहीं और रखे गए डेटा की प्रतियाँ होती हैं।
  - id: volatile
    prompt: volatile-lru के साथ मेमोरी की सीमा पूरी हो चुकी है और किसी भी key पर TTL नहीं है। एक नए SET का क्या होता है?
    options:
      - { id: a, text: "Redis कोई भी key हटा देता है" }
      - { id: b, text: "वह अस्वीकार हो जाता है — volatile policies केवल एक्सपायरी वाली keys हटाती हैं, इसलिए ऐसी कोई key न होने पर वे noeviction की तरह व्यवहार करती हैं" }
      - { id: c, text: "Redis हर key पर एक TTL जोड़ देता है" }
    explanation: दस्तावेज़ कहते हैं कि अगर किसी key के साथ एक्सपायरी जुड़ी न हो, तो volatile policies noeviction की तरह व्यवहार करती हैं — पाठ इसे करके दिखाता है।
---

## एक वाक्य में मूल विचार

Redis सब कुछ मेमोरी में रखता है, इसलिए आप उसे एक **मेमोरी सीमा** (`maxmemory`) और एक **eviction policy** देते हैं, जो तय करती है कि सीमा तक पहुँचने पर क्या होगा: **नए writes अस्वीकार करना**, या keys को **हटाना (evict करना)** — सबसे कम हाल में इस्तेमाल हुई, सबसे कम बार इस्तेमाल हुई, या केवल वे keys जिनकी एक्सपायरी है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

आपकी मेज़ पर एक तय संख्या में ही किताबें आती हैं। जब वह भर जाती है, तो आप और किताबें लेने से मना कर सकते हैं (**noeviction**), वह किताब हटाकर अलमारी में रख सकते हैं जिसे आपने सबसे लंबे समय से नहीं छुआ (**LRU**), या हमेशा केवल लाइब्रेरी की वे किताबें हटा सकते हैं जिनकी लौटाने की तारीख़ तय है, अपनी किताबें कभी नहीं (**volatile**)।

मेज़ का आकार **maxmemory** है, और आप जिस नियम का पालन करते हैं, वह **eviction policy** है।

इस उदाहरण की सीमा: सबसे पुरानी किताब खोजने के लिए Redis हर किताब नहीं जाँचता — वह कुछ किताबें बेतरतीब ढंग से देखता है और उनमें से सबसे पुरानी को हटाकर रख देता है।

## यह कौन-सी समस्या हल करता है

सीमा के बिना, कैश तब तक बढ़ता रहता है जब तक मशीन की मेमोरी ख़त्म न हो जाए और ऑपरेटिंग सिस्टम Redis को बंद (kill) न कर दे — और उसके साथ हर key भी चली जाती है। सीमा और सही policy होने पर, कैश सबसे कम महत्त्व वाली चीज़ें हटाकर अपने बजट में रहता है, जबकि डेटाबेस के रूप में इस्तेमाल होने वाला Redis चुपचाप डेटा खोने के बजाय साफ़ तौर पर writes अस्वीकार कर देता है।

## यह कैसे काम करता है

```diagram steps=redis/eviction
```

- `maxmemory` सीमा तय करता है (64-bit सिस्टम पर 0 का मतलब है कोई सीमा नहीं)। `CONFIG SET` इसे Redis के चलते-चलते बदल देता है, अगली कमांड से ही।
- `noeviction` हर key को रखता है और नया डेटा सहेजने वाली कमांड के लिए त्रुटि लौटाता है; रीड अब भी काम करती हैं।
- `allkeys-lru` सबसे कम हाल में इस्तेमाल हुई keys हटाता है; `allkeys-lfu` सबसे कम बार इस्तेमाल हुई; `allkeys-random` कोई भी। `volatile-*` वाले रूप केवल TTL वाली keys पर विचार करते हैं — और अगर किसी पर TTL न हो, तो वे `noeviction` की तरह व्यवहार करते हैं।
- LRU अनुमानित है: Redis कुछ keys का नमूना लेता है (`maxmemory-samples`, डिफ़ॉल्ट 5) और उनमें से सबसे कम हाल में इस्तेमाल हुई key हटाता है। `INFO stats` में `evicted_keys` दिखता है।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठों की तरह `redis-cli` और एक अस्थायी Redis सर्वर चाहिए। **इसे कभी ऐसे Redis पर न चलाएँ जिसमें असली डेटा हो**: यह सर्वर की मेमोरी सेटिंग्स बदलता है (आख़िरी चरण उन्हें वापस लाता है)। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. शुरुआती स्थिति

```redis run
CONFIG GET maxmemory
CONFIG GET maxmemory-policy
```

```text output
1) "maxmemory"
2) "0"
1) "maxmemory-policy"
2) "noeviction"
```

कोई सीमा नहीं, और वह policy जो डेटा खोने के बजाय writes अस्वीकार करती है।

### 2. noeviction के साथ एक छोटी सीमा

```bash run
redis-cli CONFIG SET maxmemory 2mb
page=$(head -c 1000 /dev/zero | tr '\0' x)
for i in $(seq 1 3000); do echo "SET page:$i $page"; done | redis-cli | grep . | sort | uniq -c | sed 's/^ *[0-9]* /… /'
redis-cli GET page:1 | cut -c1-10
```

```text output
OK
… OK
… OOM command not allowed when used memory > 'maxmemory'.
xxxxxxxxxx
```

- हर वैल्यू 1,000 बाइट की है, इसलिए उनमें से 3,000 वैल्यू 2 MB में नहीं समा सकतीं। Redis ने सीमा तक पहुँचने तक writes स्वीकार किए, फिर हर अगले `SET` को एक **OOM** (out of memory) त्रुटि के साथ अस्वीकार कर दिया। सटीक गिनती Redis के मेमोरी ओवरहेड पर निर्भर करती है, इसलिए उसे `…` के रूप में दिखाया गया है।
- मौजूदा key को पढ़ना अब भी काम करता है।

### 3. allkeys-lru पर जाएँ

```bash run
redis-cli CONFIG SET maxmemory-policy allkeys-lru
for i in $(seq 3001 4000); do echo "SET page:$i $page"; done | redis-cli | grep . | sort | uniq -c | sed 's/^ *[0-9]* /… /'
evicted=$(redis-cli INFO stats | grep '^evicted_keys:' | cut -d: -f2 | tr -d '\r')
echo "keys evicted: $([ "$evicted" -gt 0 ] && echo yes || echo no)"
echo "fewer keys than written: $([ "$(redis-cli DBSIZE)" -lt 4000 ] && echo yes || echo no)"
```

```text output
OK
… OK
keys evicted: yes
fewer keys than written: yes
```

अब हर write सफल होता है: Redis keys हटाकर जगह बनाता है। कैश के लिए यह बिल्कुल सही है — हर पेज डेटाबेस से दोबारा पढ़ा जा सकता है।

कौन-सी keys हटती हैं, यह केवल *लगभग* "सबसे कम हाल में इस्तेमाल हुई" होता है। Redis कुछ keys का नमूना लेता है और उनमें से सबसे पुरानी को हटाता है, और किसी key के आख़िरी इस्तेमाल का उसका रिकॉर्ड मोटा-मोटा होता है (Redis के सोर्स कोड में एक सेकंड)। इसलिए एक ही झटके में लिखी गई keys बराबर पुरानी दिखती हैं, और सबसे आख़िर में लिखा गया पेज भी हटाया जा सकता है — DevForge के अपने टेस्ट में ठीक यही देखा गया। समय के साथ LRU जो अच्छी तरह करता है, वह यह है कि अक्सर पढ़ी जाने वाली keys बनी रहती हैं और जिन keys को कुछ समय से किसी ने नहीं छुआ, वे हट जाती हैं।

### 4. volatile-lru केवल TTL वाली keys हटाता है

```bash run
redis-cli FLUSHDB > /dev/null
redis-cli CONFIG SET maxmemory-policy volatile-lru
for i in $(seq 1 3000); do echo "SET page:$i $page"; done | redis-cli | grep . | sort | uniq -c | sed 's/^ *[0-9]* /… /'
pages_before=$(redis-cli --scan --pattern 'page:*' | wc -l)
for i in $(seq 1 3000); do echo "SET temp:$i $page EX 600"; done | redis-cli > /dev/null
pages_after=$(redis-cli --scan --pattern 'page:*' | wc -l)
echo "keys without a TTL evicted: $((pages_before - pages_after))"
echo "keys with a TTL stored: $(redis-cli --scan --pattern 'temp:*' | wc -l | tr -d ' ') of 3000"
```

```text output
OK
… OK
… OOM command not allowed when used memory > 'maxmemory'.
keys without a TTL evicted: 0
keys with a TTL stored: … of 3000
```

- `volatile-lru` में बिना TTL वाली keys कभी नहीं हटाई जातीं, इसलिए जब मेमोरी उनसे भर जाती है, तो writes फिर से अस्वीकार होने लगते हैं — बिल्कुल `noeviction` की तरह।
- दूसरा लूप 3000 keys TTL **के साथ** (`EX 600`) लिखता है। उनके लिए जगह बनाने के लिए एक भी `page:` key नहीं हटाई गई। संयोग से जो थोड़ी-सी मेमोरी खाली थी, उसी में कुछ `temp:` keys आ सकीं, और उसके बाद हर नई key केवल किसी *पुरानी `temp:` key* को ही बाहर कर सकती थी। इसीलिए सहेजी गई keys की संख्या कम है और हर बार चलाने पर बदलती है (`…` के रूप में दिखाई गई)। यह policy तभी काम करती है जब जिन keys को खोने के लिए आप तैयार हैं, उन पर एक्सपायरी सेट हो।

### 5. डिफ़ॉल्ट वापस लाएँ

```bash run
redis-cli FLUSHDB
redis-cli CONFIG SET maxmemory-policy noeviction
redis-cli CONFIG SET maxmemory 0
```

```text output
OK
OK
OK
```

## सिमुलेशन में आज़माएँ

एक Redis में एक कैश और यूज़र्स के ऐसे सेशन हैं जिन पर कोई TTL नहीं है, और एक मिनट के ट्रैफ़िक के दौरान उसकी मेमोरी भर जाती है। हर `maxmemory-policy` आज़माएँ: कौन-सी policy writes अस्वीकार करती है, कौन-सी यूज़र्स को साइन आउट कर देती हैं, और कौन-सी केवल कैश की एंट्री हटाती है? बाकी परिदृश्य दिखाते हैं कि जब कोई hot key एक्सपायर होती है, तो डेटाबेस का क्या होता है। यह तय ट्रैफ़िक वाला, साफ़ तौर पर चिह्नित एक शिक्षण मॉडल है, असली Redis नहीं — लेकिन इसके eviction नियमों की तुलना छोटे कमांड क्रमों के लिए एक असली Redis 7.4 से की गई थी।

```simulation redis-cache-load scenario=shared-instance
```

## आम गलतियाँ

- **कैश पर कोई मेमोरी सीमा न होना।** वह तब तक बढ़ता है जब तक ऑपरेटिंग सिस्टम Redis को बंद न कर दे। `maxmemory` सेट करें और Redis के अपने ओवरहेड के लिए पर्याप्त जगह छोड़ें।
- **केवल कैश वाले Redis पर `noeviction`।** भरते ही writes विफल होने लगते हैं; `allkeys-lru` (या `allkeys-lfu`) इस्तेमाल करें।
- **ऐसी keys के साथ volatile policy, जिन पर TTL नहीं है।** कुछ भी हटाया नहीं जा सकता, इसलिए यह `noeviction` की तरह व्यवहार करती है।
- **ऐसे डेटा पर eviction policy, जिसे आप खो नहीं सकते।** अगर Redis आपका डेटाबेस है, तो writes अस्वीकार करें और मेमोरी बढ़ाएँ।
- **`evicted_keys` पर नज़र न रखना।** लगातार बढ़ती गिनती का मतलब है कि कैश अपने ट्रैफ़िक के लिए बहुत छोटा है।

## असली सिस्टम में यह कहाँ आता है

**PostgreSQL** के आगे का कैश `allkeys-lru` इस्तेमाल करता है, और **Prometheus** मेमोरी और हटाई गई keys पर अलर्ट देता है। हटाई गई एंट्री पिछले पाठ के cache-aside कोड द्वारा डेटाबेस से फिर भर दी जाती हैं — इसीलिए जिस key को बहुत-से अनुरोध एक साथ चाहते हैं, उसके गायब होने पर सावधानी की ज़रूरत होती है (सिमुलेशन यह दिखाता है)।
