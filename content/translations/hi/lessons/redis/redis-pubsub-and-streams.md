---
lesson: redis-pubsub-and-streams
track: redis
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: Pub/Sub बनाम Streams
learning_objectives:
  - किसी चैनल पर संदेश प्रकाशित करें और दिखाएँ कि जो subscriber उस समय सुन नहीं रहा था, उससे संदेश छूट जाता है।
  - किसी stream के अंत में एंट्री जोड़ें और उसे एक consumer group से पढ़ें, और प्रोसेस हो चुकी एंट्री की पुष्टि (acknowledge) करें।
  - क्रैश हुए consumer की pending एंट्री claim करके उसका काम वापस पाएँ।
self_check:
  - id: pubsub-missed
    prompt: एक worker दो सेकंड के लिए रीस्टार्ट होता है; उस दौरान उसके चैनल पर तीन संदेश प्रकाशित होते हैं। उनका क्या होता है?
    options:
      - { id: a, text: "Redis उन्हें तब तक रखता है जब तक worker दोबारा कनेक्ट न हो जाए" }
      - { id: b, text: "उस worker के लिए वे खो जाते हैं: Pub/Sub केवल उन्हीं subscribers को संदेश देता है जो उस क्षण जुड़े हों — at most once" }
      - { id: c, text: "वे किसी दूसरे चैनल पर भेज दिए जाते हैं" }
    explanation: Redis के दस्तावेज़ Pub/Sub की डिलीवरी को at-most-once बताते हैं; कुछ भी सहेजा नहीं जाता। जब हर संदेश को प्रोसेस करना ज़रूरी हो, तो stream इस्तेमाल करें।
  - id: pending
    prompt: एक consumer XREADGROUP से दो एंट्री पढ़ता है और XACK से पहले क्रैश हो जाता है। वे एंट्री कहाँ हैं?
    options:
      - { id: a, text: "चली गईं" }
      - { id: b, text: "अब भी stream में हैं, और group की pending entries list में ऐसी एंट्री के रूप में दर्ज हैं जो उस consumer को दी गईं लेकिन जिनकी पुष्टि नहीं हुई — कोई दूसरा consumer उन्हें claim कर सकता है" }
      - { id: c, text: "वापस stream के अंत में" }
    explanation: XACK किसी एंट्री को pending list से हटा देता है। तब तक group याद रखता है कि वह किसके पास है, इसलिए XPENDING उसे ढूँढ लेता है और XCLAIM या XAUTOCLAIM उसे किसी और को दे सकते हैं।
  - id: two-groups
    prompt: Shipping और analytics, दोनों को हर ऑर्डर चाहिए। उन्हें stream कैसे पढ़नी चाहिए?
    options:
      - { id: a, text: "एक ही group में दो consumers के रूप में" }
      - { id: b, text: "दो अलग-अलग consumer groups के रूप में — हर group को हर एंट्री मिलती है और वह अपनी स्थिति ख़ुद रखता है" }
      - { id: c, text: "Analytics को Pub/Sub से subscribe करना चाहिए" }
    explanation: एक group के consumers काम आपस में बाँटते हैं (हर एंट्री उनमें से किसी एक को जाती है); अलग-अलग groups में से हर एक को हर एंट्री दिखती है।
---

## एक वाक्य में मूल विचार

**Pub/Sub** हर संदेश को उस क्षण सुन रहे हर किसी तक पहुँचा देता है और कुछ भी सहेजता नहीं, जबकि **stream** एक append-only लॉग है, जिसके **consumer groups** याद रखते हैं कि हर group ने क्या पढ़ा है और किसकी पुष्टि अभी बाकी है — इसलिए कनेक्शन टूटने और क्रैश होने पर भी काम बचा रहता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

Pub/Sub स्कूल का लाउडस्पीकर है: इमारत में मौजूद हर व्यक्ति घोषणा सुनता है, लेकिन अगर आप बाहर थे, तो वह आपसे छूट गई। Stream नोटिस बोर्ड है: हर सूचना क्रम से लगी रहती है, हर कक्षा उन सूचनाओं पर निशान लगाती है जिन पर काम हो चुका है, और जिस सूचना को किसी ने उठाया लेकिन कभी पूरा नहीं किया, उसे किसी और को सौंपा जा सकता है।

इस उदाहरण की सीमा: stream में दो अलग-अलग कक्षाओं (groups) में से हर एक को हर सूचना मिलती है, जबकि एक ही कक्षा के विद्यार्थी उन्हें आपस में बाँट लेते हैं।

## यह कौन-सी समस्या हल करता है

सेवाओं को एक-दूसरे को बताना होता है कि कुछ हुआ है — कोई ऑर्डर दिया गया, कोई फ़ाइल अपलोड हुई। "कोई टाइप कर रहा है" जैसे लाइव संकेत के लिए किसी संदेश का खो जाना मायने नहीं रखता। "इस कार्ड से भुगतान लें" के लिए यह बहुत मायने रखता है। Pub/Sub और Streams में से चुनना यह चुनना है कि कोई संदेश खो सकता है या नहीं।

## यह कैसे काम करता है

```diagram steps=redis/pubsub-streams
```

- `SUBSCRIBE channel` सुनना शुरू करता है; `PUBLISH channel message` मौजूदा subscribers को भेजता है और लौटाता है कि कितनों ने उसे पाया। कुछ भी सहेजा नहीं जाता — डिलीवरी **at most once** होती है।
- `XADD stream id field value …` अंत में एक एंट्री जोड़ता है; ID समय के साथ बढ़ती हैं (`*` से Redis घड़ी के आधार पर एक ID चुनता है)।
- `XGROUP CREATE` एक **consumer group** बनाता है। `XREADGROUP … >` हर consumer को नई एंट्री देता है, और group हर एंट्री को `XACK` तक अपनी **pending entries list** में दर्ज रखता है।
- `XPENDING` बिना पुष्टि वाली एंट्री की सूची देता है; `XAUTOCLAIM` (या `XCLAIM`) बहुत देर से इंतज़ार कर रही एंट्री को किसी दूसरे consumer को सौंप देता है।

## ख़ुद करके देखें

> **लोकल लैब** — *Keys, वैल्यू और डेटा स्ट्रक्चर* वाला Redis सर्वर, और `redis-cli`। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. Pub/Sub: केवल सुनने वाले ही सुनते हैं

```bash run
redis-cli PUBLISH news "before anyone listens"
redis-cli SUBSCRIBE news > listener.log &
listener=$!
for i in $(seq 1 30); do [ "$(redis-cli PUBSUB NUMSUB news | tail -n 1)" = 1 ] && break; sleep 0.1; done
redis-cli PUBLISH news "exam timetable is out"
sleep 0.5
kill "$listener"
cat listener.log
```

```text output
0
1
subscribe
news
1
message
news
exam timetable is out
```

- पहले `PUBLISH` ने `0` लौटाया: किसी ने subscribe नहीं किया था, इसलिए संदेश कहीं नहीं गया — वह किसी भावी listener के लिए कहीं इंतज़ार नहीं कर रहा है।
- दूसरा संदेश एक subscriber तक पहुँचा (`1`)। Listener ने पहले अपने subscription की पुष्टि प्रिंट की, फिर संदेश: प्रकार, चैनल, टेक्स्ट।

### 2. Stream हर एंट्री रखता है

आमतौर पर एंट्री को `*` से घड़ी के आधार पर ID मिलती हैं; यहाँ उन्हें साफ़-साफ़ ID (`1-0`, `2-0`, …) दी गई हैं, ताकि आउटपुट हर बार एक जैसा रहे।

```redis run
XADD orders 1-0 item book qty 1
XADD orders 2-0 item pen qty 3
XADD orders 3-0 item lamp qty 1
XLEN orders
XRANGE orders - + COUNT 1
```

```text output
"1-0"
"2-0"
"3-0"
(integer) 3
1) 1) "1-0"
   2) 1) "item"
      2) "book"
      3) "qty"
      4) "1"
```

पढ़े जाने के बाद भी एंट्री stream में, क्रम से, बनी रहती हैं — list के विपरीत, जहाँ पढ़ने पर आमतौर पर एंट्री हट जाती है, और Pub/Sub के विपरीत, जहाँ कुछ भी रखा नहीं जाता।

### 3. Consumer group काम बाँटता है

```redis run
XGROUP CREATE orders shipping 0
XREADGROUP GROUP shipping worker-1 COUNT 2 STREAMS orders >
XACK orders shipping 1-0
XPENDING orders shipping
```

```text output
OK
1) 1) "orders"
   2) 1) 1) "1-0"
         2) 1) "item"
            2) "book"
            3) "qty"
            4) "1"
      2) 1) "2-0"
         2) 1) "item"
            2) "pen"
            3) "qty"
            4) "3"
(integer) 1
1) (integer) 1
2) "2-0"
3) "2-0"
4) 1) 1) "worker-1"
      2) "1"
```

- `0` से group ने stream की शुरुआत से पढ़ना शुरू किया; `>` उन एंट्री को माँगता है जो इस group ने अब तक किसी को नहीं दी हैं।
- `worker-1` को दो ऑर्डर मिले, उसने पहला पूरा किया और `XACK` से उसकी पुष्टि की।
- `XPENDING` एक एंट्री, `2-0`, दिखाता है, जो अब भी `worker-1` के पास pending है — दी गई, लेकिन कभी पुष्टि नहीं हुई।

### 4. worker-1 क्रैश होता है; worker-2 काम सँभालता है

```redis run
XAUTOCLAIM orders shipping worker-2 0 0-0 COUNT 10
XREADGROUP GROUP shipping worker-2 COUNT 10 STREAMS orders >
XACK orders shipping 2-0 3-0
XPENDING orders shipping
```

```text output
1) "0-0"
2) 1) 1) "2-0"
      2) 1) "item"
         2) "pen"
         3) "qty"
         4) "3"
3) (empty array)
1) 1) "orders"
   2) 1) 1) "3-0"
         2) 1) "item"
            2) "lamp"
            3) "qty"
            4) "1"
(integer) 2
1) (integer) 0
2) (nil)
3) (nil)
4) (nil)
```

- `XAUTOCLAIM … 0 0-0` ने कम-से-कम 0 ms से निष्क्रिय (idle) हर pending एंट्री को `worker-2` के पास पहुँचा दिया (असली सिस्टम में 60000 जैसा कुछ इस्तेमाल करें)। `worker-1` के गायब होने पर पेन वाला ऑर्डर खोया नहीं।
- इसके बाद `worker-2` ने बची हुई नई एंट्री पढ़ी और दोनों की पुष्टि की। कुछ भी pending नहीं है: ग्रुप के किसी न किसी consumer ने हर ऑर्डर की पुष्टि कर दी है।

### 5. दूसरा group सब कुछ फिर से देखता है

```redis run
XGROUP CREATE orders analytics 0
XREADGROUP GROUP analytics reporter COUNT 10 STREAMS orders >
```

```text output
OK
1) 1) "orders"
   2) 1) 1) "1-0"
         2) 1) "item"
            2) "book"
            3) "qty"
            4) "1"
      2) 1) "2-0"
         2) 1) "item"
            2) "pen"
            3) "qty"
            4) "3"
      3) 1) "3-0"
         2) 1) "item"
            2) "lamp"
            3) "qty"
            4) "1"
```

Analytics group की अपनी स्थिति है, इसलिए उसे तीनों ऑर्डर मिलते हैं, भले ही shipping उन्हें पहले ही सँभाल चुका है।

## आम गलतियाँ

- **ऐसे काम के लिए Pub/Sub, जो खोना नहीं चाहिए।** रीस्टार्ट हो रहे subscriber से संदेश चुपचाप छूट जाते हैं; इसके बजाय stream (या Kafka) इस्तेमाल करें।
- **XACK भूल जाना।** बिना पुष्टि वाली एंट्री pending list में जमा होती जाती हैं, और मेमोरी बढ़ती है।
- **अलग-अलग कामों के लिए एक ही group।** एक group के consumers एंट्री को *बाँटते* हैं; हर तरह की प्रोसेसिंग को उसका अपना group दें।
- **हमेशा बढ़ते रहने वाले streams।** एंट्री जितने समय तक चाहिए, उसके हिसाब से `XADD … MAXLEN ~ n` या `XTRIM` से छँटाई करें।

## असली सिस्टम में यह कहाँ आता है

Streams एक ही Redis के अंदर जॉब-कतार और इवेंट के कई मामलों को सँभाल लेते हैं; जब इवेंट को कई दिनों तक रखना हो, कई टीमों को उन्हें दोबारा चलाना (replay) हो, या उन्हें कई मशीनों पर बाँटना (partition) हो, तो **Kafka** — जिसके consumer groups और offsets काफ़ी हद तक इन्हीं की तरह काम करते हैं — आमतौर पर अगला कदम होता है। Pub/Sub लाइव सूचनाओं के लिए उपयुक्त है, जैसे **Nginx** के पीछे के WebSocket सर्वरों तक अपडेट पहुँचाना।
