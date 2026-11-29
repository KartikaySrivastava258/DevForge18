---
lesson: postgresql-isolation-and-anomalies
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Isolation levels और concurrency की विसंगतियाँ
learning_objectives:
  - read-modify-write कोड से होने वाले lost update को दोहराकर दिखाएँ, और atomic update या SELECT … FOR UPDATE से उसे रोकें।
  - REPEATABLE READ में write skew को दोहराकर दिखाएँ, जहाँ हर ट्रांज़ैक्शन अकेले सही है, लेकिन साथ मिलकर वे एक नियम तोड़ देते हैं।
  - इसे रोकने के लिए SERIALIZABLE इस्तेमाल करें, और serialization failure को फिर से कोशिश (retry) करके संभालें।
self_check:
  - id: lost-update
    prompt: दो अनुरोध, दोनों seats = 2 पढ़ते हैं, एप्लिकेशन में 2 − 1 की गणना करते हैं, और seats = 1 लिखते हैं। क्या गलत हुआ?
    options:
      - { id: a, text: "कुछ नहीं: दो नामांकन, दो अपडेट" }
      - { id: b, text: "एक lost update: दोनों ने अपना लिखना एक ही पुराने मान पर आधारित किया, इसलिए एक घटाव गायब हो गया — seats 0 होनी चाहिए" }
      - { id: c, text: "एक dirty read" }
    explanation: READ COMMITTED पर एप्लिकेशन कोड में read-modify-write असुरक्षित है। गणना डेटाबेस को करने दें (SET seats = seats - 1), या पढ़ने से पहले SELECT … FOR UPDATE से पंक्ति को लॉक करें।
  - id: write-skew
    prompt: REPEATABLE READ में Alice और Bob, दोनों जाँचते हैं कि दो डॉक्टर on call हैं, फिर दोनों ख़ुद को on call से हटा लेते हैं। दोनों कमिट करते हैं, और कोई भी on call नहीं बचता। REPEATABLE READ ने इसकी अनुमति क्यों दी?
    options:
      - { id: a, text: "यह कुछ भी नहीं रोकता" }
      - { id: b, text: "उन्होंने अलग-अलग पंक्तियाँ अपडेट कीं, इसलिए लिखने में कोई टकराव (write conflict) नहीं हुआ; हर एक ने ऐसा स्नैपशॉट पढ़ा जिसमें नियम कायम था। यह serialization anomaly (write skew) केवल SERIALIZABLE से रुकती है" }
      - { id: c, text: "एक dirty read के कारण" }
    explanation: PostgreSQL के दस्तावेज़ों की isolation टेबल दिखाती है कि REPEATABLE READ पर serialization anomalies संभव हैं। SERIALIZABLE इस ख़तरनाक पैटर्न को पहचान लेता है और एक ट्रांज़ैक्शन रद्द कर देता है।
  - id: retry
    prompt: आपका कोड SERIALIZABLE इस्तेमाल करता है और उसे "could not serialize access …" मिलता है। उसे क्या करना चाहिए?
    options:
      - { id: a, text: "बग की रिपोर्ट करे और रुक जाए" }
      - { id: b, text: "rollback करे और पूरे ट्रांज़ैक्शन को फिर से चलाए; दोबारा चलाने पर उसे दूसरे ट्रांज़ैक्शन का कमिट हुआ बदलाव दिखता है और वह फिर से फ़ैसला करता है" }
      - { id: c, text: "केवल आख़िरी स्टेटमेंट को फिर से चलाए" }
    explanation: serialization failure का मतलब है "घटनाओं के इस क्रम को सुरक्षित नहीं बनाया जा सका"। पूरे ट्रांज़ैक्शन को उसके पहले read से फिर से चलाना ही दस्तावेज़ों में बताया गया उपाय है।
---

## एक वाक्य में मूल विचार

जब ट्रांज़ैक्शन एक ही समय पर चलते हैं, तो हर **isolation level** कुछ खास अनचाहे नतीजों की गुंजाइश छोड़ता है — डिफ़ॉल्ट level पर **lost update**, और REPEATABLE READ पर भी **write skew** — और इनका इलाज है atomic स्टेटमेंट, पंक्ति लॉक (row locks), या **retry** के साथ **SERIALIZABLE**।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

दो दोस्तों के पास 2 टॉफ़ियों वाला एक थैला है। दोनों अंदर झाँकते हैं, 2 देखते हैं, एक-एक ले लेते हैं, और थैले पर "1 बची है" लिख देते हैं। अब थैले पर 1 लिखा है, लेकिन वह खाली है। यही **lost update** है।

दो लाइफ़गार्ड में से कम से कम एक का ड्यूटी पर रहना ज़रूरी है। दोनों देखते हैं कि दूसरा कुर्सी पर बैठा है, और दोपहर का खाना खाने चले जाते हैं। अब पूल पर कोई नज़र नहीं रख रहा। यही **write skew** है: हर फ़ैसला अकेले में ठीक था।

यह उदाहरण कहाँ टूटता है: डेटाबेस दूसरी स्थिति को पहचानकर एक लाइफ़गार्ड को रोक सकता है — अगर आप SERIALIZABLE से उससे ऐसा करने को कहें।

## यह कौन-सी समस्या हल करता है

ऐसे बग केवल भारी लोड में दिखते हैं, जब दो अनुरोध कुछ मिलीसेकंड के लिए एक-दूसरे पर चढ़ जाते हैं: एक ही सीट की दोहरी बुकिंग, ऋणात्मक बैलेंस, नियमों का टूटना जबकि हर जाँच पास हो गई थी। यह जानना कि आपका isolation level कौन-सी विसंगतियों (anomalies) की अनुमति देता है, आपको बताता है कि कोड में कहाँ atomic स्टेटमेंट, लॉक या retry चाहिए।

## यह कैसे काम करता है

![एक टेबल। Read committed, जो डिफ़ॉल्ट है: nonrepeatable reads, phantom reads और serialization anomalies संभव हैं। Repeatable read: nonrepeatable reads नहीं, PostgreSQL में phantom reads भी नहीं, serialization anomalies संभव। Serializable: इनमें से कोई नहीं। एक नोट बताता है कि PostgreSQL में dirty reads कभी नहीं होते, जहाँ read uncommitted, read committed की तरह व्यवहार करता है।](media:postgresql/isolation-levels.svg "हर ज़्यादा सख़्त level एक और तरह के अनचाहे नतीजे को हटाता है — इस कीमत पर कि ट्रांज़ैक्शन को फिर से चलाना पड़ सकता है।")

```diagram steps=postgresql/lost-update
```

- **READ COMMITTED** (PostgreSQL का डिफ़ॉल्ट): हर स्टेटमेंट वही देखता है जो उसके शुरू होने से पहले कमिट हो चुका था। दो ट्रांज़ैक्शन एक ही मान पढ़ सकते हैं और एक-दूसरे का बदलाव मिटा सकते हैं।
- **SELECT … FOR UPDATE** चुनी गई पंक्तियों को लॉक करता है: जो दूसरा ट्रांज़ैक्शन उन्हें अपडेट या लॉक करना चाहता है, वह पहले के ख़त्म होने तक इंतज़ार करता है, फिर नया मान पढ़ता है।
- **REPEATABLE READ**: पूरा ट्रांज़ैक्शन एक ही स्नैपशॉट पढ़ता है; जिस पंक्ति को इस बीच किसी और ने बदल दिया हो, उस पर लिखना असफल होता है। जो नियम *कई* पंक्तियों पर फैले हों, वे फिर भी टूट सकते हैं।
- **SERIALIZABLE**: PostgreSQL यह सुनिश्चित करता है कि नतीजा वैसा ही हो जैसा एक-एक करके चलाने के किसी क्रम में होता, और जब ऐसा संभव न हो, तो एक ट्रांज़ैक्शन रद्द कर देता है। एप्लिकेशन को उसे फिर से चलाना (retry) होगा।

## ख़ुद करके देखें

> **लोकल लैब** — एक साथ दो `psql` सेशन, छोटे विरामों के साथ स्क्रिप्ट किए हुए। `psql`, `createdb` और `dropdb` को अपने सर्वर की ओर वैसे ही इंगित करें जैसे लैब *Demonstrate transaction rollback and isolation* में किया था (`export PGHOST=… PGUSER=… PGPASSWORD=…`)। यह पाठ अपना अलग डेटाबेस, `concurrency_lab`, इस्तेमाल करता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. प्रयोगों के लिए एक डेटाबेस

```bash run
dropdb --if-exists concurrency_lab 2> /dev/null; createdb concurrency_lab
psql -X -q -d concurrency_lab <<'SQL'
CREATE TABLE courses (code text PRIMARY KEY, seats integer NOT NULL);
CREATE TABLE doctors (name text PRIMARY KEY, on_call boolean NOT NULL);
SQL
q() { psql -X -q -A -t -v ON_ERROR_STOP=1 -d concurrency_lab "$@" 2>&1 | grep -v '^DETAIL\|^HINT' || true; }
echo "ready"
```

```text output
ready
```

`q` एक नए सेशन में SQL चलाता है और PostgreSQL की DETAIL और HINT पंक्तियाँ छिपा देता है, ताकि नीचे का आउटपुट छोटा रहे।

### 2. एक lost update

हर "अनुरोध" सीटें पढ़ता है, थोड़ी देर रुकता है (जैसे कोई एप्लिकेशन दूसरा काम करते हुए रुकता), और जो गणना की, उसे वापस लिख देता है:

```bash run
q -c "DELETE FROM courses; INSERT INTO courses VALUES ('DB201', 2)"
enrol_naively() {
  q <<SQL
BEGIN;
SELECT seats FROM courses WHERE code = 'DB201' \gset
SELECT pg_sleep(1) \g /dev/null
UPDATE courses SET seats = :seats - 1 WHERE code = 'DB201';
COMMIT;
SQL
}
enrol_naively & enrol_naively; wait
echo "after two enrolments: $(q -c "SELECT seats FROM courses WHERE code = 'DB201'") seats left"
```

```text output
after two enrolments: 1 seats left
```

दो सीटें ली गईं, लेकिन गिनती केवल एक घटी। दोनों सेशन ने किसी के भी लिखने से पहले `2` पढ़ा, और हर एक ने `2 − 1` लिखा। (`\gset` एक क्वेरी का नतीजा psql वेरिएबल `:seats` में रखता है, जो यहाँ एप्लिकेशन कोड की जगह काम करता है।)

### 3. इसे रोकने के दो तरीके

```bash run
q -c "UPDATE courses SET seats = 2"
enrol_atomically() { q -c "UPDATE courses SET seats = seats - 1 WHERE code = 'DB201'"; }
enrol_atomically & enrol_atomically; wait
echo "atomic update:     $(q -c "SELECT seats FROM courses") seats left"
q -c "UPDATE courses SET seats = 2"
enrol_with_lock() {
  q <<SQL
BEGIN;
SELECT seats FROM courses WHERE code = 'DB201' FOR UPDATE \gset
SELECT pg_sleep(1) \g /dev/null
UPDATE courses SET seats = :seats - 1 WHERE code = 'DB201';
COMMIT;
SQL
}
enrol_with_lock & enrol_with_lock; wait
echo "SELECT FOR UPDATE: $(q -c "SELECT seats FROM courses") seats left"
```

```text output
atomic update:     0 seats left
SELECT FOR UPDATE: 0 seats left
```

- `SET seats = seats - 1` डेटाबेस को पंक्ति एक ही चरण में पढ़ने और लिखने देता है; दूसरा अपडेट पहले वाले के नतीजे पर काम करता है।
- `FOR UPDATE` पंक्ति को पढ़ते समय लॉक कर देता है। दूसरा सेशन अपने `SELECT` पर तब तक इंतज़ार करता है जब तक पहला कमिट न कर दे, फिर `1` पढ़ता है — इंतज़ार की कीमत पर।

### 4. REPEATABLE READ में write skew

नियम: कम से कम एक डॉक्टर को on call रहना ही चाहिए। हर डॉक्टर नियम जाँचता है, फिर on call से हट जाता है — एक शर्त वाले अपडेट के रूप में:

```bash run
q -c "DELETE FROM doctors; INSERT INTO doctors VALUES ('alice', true), ('bob', true)"
go_off_call() {  # usage: go_off_call <name> <isolation level>
  q <<SQL
BEGIN ISOLATION LEVEL $2;
SELECT '$1 sees ' || count(*) || ' on call' FROM doctors WHERE on_call;
SELECT pg_sleep(1) \g /dev/null
UPDATE doctors SET on_call = false
WHERE name = '$1' AND (SELECT count(*) FROM doctors WHERE on_call) >= 2;
COMMIT;
SQL
}
go_off_call alice "REPEATABLE READ" > alice.log & sleep 0.3; go_off_call bob "REPEATABLE READ" > bob.log; wait
cat alice.log bob.log
echo "on call now: $(q -c "SELECT count(*) FROM doctors WHERE on_call")"
```

```text output
alice sees 2 on call
bob sees 2 on call
on call now: 0
```

हर ट्रांज़ैक्शन के स्नैपशॉट में दो डॉक्टर दिखे, इसलिए हर शर्त सही थी, और उन्होंने *अलग-अलग* पंक्तियाँ अपडेट कीं — REPEATABLE READ के पकड़ने लायक कोई टकराव नहीं था। हर जाँच पास होने के बावजूद नियम टूट गया।

### 5. SERIALIZABLE इसे पकड़ लेता है — फिर retry करें

```bash run
q -c "UPDATE doctors SET on_call = true"
go_off_call alice SERIALIZABLE > alice.log & sleep 0.3; go_off_call bob SERIALIZABLE > bob.log; wait
cat alice.log bob.log
echo "on call now: $(q -c "SELECT count(*) FROM doctors WHERE on_call")"
echo "--- bob retries"
go_off_call bob SERIALIZABLE
echo "on call now: $(q -c "SELECT count(*) FROM doctors WHERE on_call")"
```

```text output
alice sees 2 on call
bob sees 2 on call
ERROR:  could not serialize access due to read/write dependencies among transactions
on call now: 1
--- bob retries
bob sees 1 on call
on call now: 1
```

- SERIALIZABLE में PostgreSQL ने देखा कि एक-एक करके चलने के किसी भी क्रम को तोड़े बिना दोनों ट्रांज़ैक्शन कमिट नहीं हो सकते, और उसने Bob का ट्रांज़ैक्शन (जिसने दूसरे नंबर पर कमिट करने की कोशिश की) रद्द कर दिया।
- Bob का retry शुरू से चलता है, केवल एक डॉक्टर को on call देखता है, और उसकी शर्त गलत (false) निकलती है: वह on call बना रहता है। नियम कायम रहता है। असली कोड ऐसे ट्रांज़ैक्शन को एक retry loop में रखता है।

### 6. सफ़ाई करें

```bash run
dropdb concurrency_lab && echo "dropped"
```

```text output
dropped
```

## सिमुलेशन में आज़माएँ

दोनों डॉक्टरों के ट्रांज़ैक्शन ख़ुद एक टाइमलाइन पर रखें: isolation level चुनें, T1 और T2 को किसी भी क्रम में चलाएँ, और हर स्टेटमेंट का नतीजा, पंक्ति लॉक के लिए इंतज़ार और serialization failures देखें। बाकी परिदृश्य एक non-repeatable read, एक phantom read और चरण 2 वाला lost update दिखाते हैं। यह साफ़ तौर पर चिह्नित एक शिक्षण मॉडल है, डेटाबेस नहीं — लेकिन इसके परिदृश्यों के हर क्रम को एक असली PostgreSQL 16 सर्वर पर जाँचा गया था।

```simulation postgresql-isolation-timeline scenario=oncall
```

## आम गलतियाँ

- **एप्लिकेशन कोड में read-modify-write।** गणना SQL में करें (`seats = seats - 1`) या पहले लॉक करें (`FOR UPDATE`)।
- **यह मान लेना कि REPEATABLE READ हर नियम के लिए काफ़ी है।** यह *एक ही* पंक्ति पर lost updates रोकता है, कई पंक्तियों पर फैले नियमों को नहीं।
- **retry loop के बिना SERIALIZABLE इस्तेमाल करना।** भारी लोड में serialization failures अपेक्षित हैं; retry के बिना यूज़र को त्रुटियाँ दिखती हैं।
- **ज़रूरत से ज़्यादा लॉक करना।** बहुत सारी पंक्तियों पर `FOR UPDATE`, या लॉक पकड़े रखने वाले लंबे ट्रांज़ैक्शन, concurrency को कतारों में बदल देते हैं — और deadlock पैदा कर सकते हैं।

## असली सिस्टम में यह कहाँ आता है

बुकिंग सिस्टम, भुगतान और स्टॉक का स्तर, सभी इन विसंगतियों से टकराते हैं। टीमें अक्सर काउंटर के लिए atomic updates, "केवल एक" वाले नियमों के लिए unique constraints, और जटिल नियमों के लिए retry के साथ SERIALIZABLE को मिलाकर इस्तेमाल करती हैं — और **Redis** या **Kafka** को आगे तभी रखती हैं जब डेटाबेस का नियम सुरक्षित हो चुका हो।
