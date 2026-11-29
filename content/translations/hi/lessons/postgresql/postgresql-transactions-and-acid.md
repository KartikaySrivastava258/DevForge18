---
lesson: postgresql-transactions-and-acid
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: ट्रांज़ैक्शन और ACID
learning_objectives:
  - BEGIN और COMMIT से स्टेटमेंट को एक ट्रांज़ैक्शन में समूहित करें, और ROLLBACK से उसे पूर्ववत करें।
  - SAVEPOINT और ROLLBACK TO SAVEPOINT से ट्रांज़ैक्शन के एक हिस्से को पूर्ववत करें।
  - atomicity, consistency, isolation और durability को हर एक के एक उदाहरण के साथ समझाएँ।
self_check:
  - id: autocommit
    prompt: BEGIN के बिना आप psql में एक INSERT और फिर एक UPDATE चलाते हैं। UPDATE असफल हो जाता है। INSERT का क्या हुआ?
    options:
      - { id: a, text: "उसका भी rollback हो गया" }
      - { id: b, text: "वह बना रहता है: BEGIN के बिना हर स्टेटमेंट अपना अलग ट्रांज़ैक्शन है और अपने-आप में कमिट हो चुका था" }
      - { id: c, text: "वह COMMIT का इंतज़ार कर रहा है" }
    explanation: PostgreSQL BEGIN … COMMIT के बाहर के हर स्टेटमेंट को एक अलग ट्रांज़ैक्शन मानता है। कई स्टेटमेंट को "सब या कुछ नहीं" बनाने के लिए उन्हें एक ही ट्रांज़ैक्शन में रखें।
  - id: savepoint
    prompt: एक ट्रांज़ैक्शन के अंदर आप SAVEPOINT before_second सेट करते हैं, दो और स्टेटमेंट चलाते हैं, फिर ROLLBACK TO SAVEPOINT before_second और COMMIT चलाते हैं। क्या सहेजा जाता है?
    options:
      - { id: a, text: "कुछ नहीं" }
      - { id: b, text: "savepoint से पहले का सब कुछ; उसके बाद के दो स्टेटमेंट पूर्ववत हो जाते हैं" }
      - { id: c, text: "केवल savepoint के बाद के दो स्टेटमेंट" }
    explanation: savepoint ट्रांज़ैक्शन के अंदर एक बिंदु चिह्नित करता है। उस पर rollback करने से केवल उसके बाद का काम पूर्ववत होता है; ट्रांज़ैक्शन जारी रहता है और COMMIT बाकी को सहेज देता है।
  - id: durability
    prompt: COMMIT लौट आया है। एक सेकंड बाद सर्वर की बिजली चली जाती है। PostgreSQL की डिफ़ॉल्ट सेटिंग में क्या ट्रांज़ैक्शन बचा रहता है?
    options:
      - { id: a, text: "हाँ: डिफ़ॉल्ट रूप से COMMIT तब तक इंतज़ार करता है जब तक ट्रांज़ैक्शन के write-ahead log रिकॉर्ड स्थायी स्टोरेज पर flush नहीं हो जाते" }
      - { id: b, text: "केवल तब, जब कोई checkpoint हुआ हो" }
      - { id: c, text: "नहीं: डेटा केवल बैकअप के बाद सुरक्षित होता है" }
    explanation: यही durability है। PostgreSQL के दस्तावेज़ समझाते हैं कि synchronous commit (डिफ़ॉल्ट) के साथ कमिट हुआ ट्रांज़ैक्शन उसके तुरंत बाद हुए क्रैश में भी बचा रहता है; asynchronous commit गति के बदले यह गारंटी छोड़ देता है।
---

## एक वाक्य में मूल विचार

**ट्रांज़ैक्शन** स्टेटमेंट को इस तरह समूहित करता है कि वे **एक साथ** सफल या असफल हों, और PostgreSQL इसके बारे में चार वादे करता है — **atomicity, consistency, isolation और durability** (ACID)।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

किसी दोस्त के साथ फ़ुटबॉल कार्ड की अदला-बदली: आप अपना कार्ड देते हैं *और* उसका कार्ड लेते हैं, वरना अदला-बदली होती ही नहीं। ऐसा नहीं होना चाहिए कि अंत में किसी के पास दोनों कार्ड रह जाएँ या एक भी न रहे।

यह अदला-बदली एक **ट्रांज़ैक्शन** है; "दोनों या कोई नहीं" **atomicity** (परमाणुता) है।

यह उदाहरण कहाँ टूटता है: डेटाबेस एक ही समय में हज़ारों अदला-बदली चला सकता है, और **isolation** (पृथकता) तय करता है कि वे एक-दूसरे का कितना हिस्सा देख सकती हैं।

## यह कौन-सी समस्या हल करता है

असली कामों में कई स्टेटमेंट लगते हैं: किसी विद्यार्थी का नामांकन करने का मतलब है एक नामांकन जोड़ना *और* एक सीट घटाना। अगर बीच में प्रोग्राम क्रैश हो जाए या कोई नियम असफल हो जाए, तो आधा हुआ काम डेटा को गलत छोड़ देता है — नामांकन के बिना एक सीट घट जाती है। ट्रांज़ैक्शन ऐसे कई चरणों वाले बदलावों को सुरक्षित बनाते हैं।

## यह कैसे काम करता है

![चार बॉक्स। Atomicity: सभी स्टेटमेंट या एक भी नहीं; एक चरण असफल होने पर बाकी भी पूर्ववत हो जाते हैं। Consistency: कमिट के बाद नियम कायम रहते हैं; constraints कभी नहीं टूटते। Isolation: एक साथ चल रहे काम आपस में घुलते-मिलते नहीं; कितना, यह isolation level पर निर्भर है। Durability: कमिट हुआ यानी बचा रहेगा; COMMIT लौटने से पहले write-ahead log में लिखा जाता है।](media:postgresql/acid.svg "ट्रांज़ैक्शन चार हिस्सों वाला एक वादा है; isolation वह हिस्सा है जिसे आप समायोजित कर सकते हैं।")

```diagram steps=postgresql/savepoint
```

- `BEGIN` एक ट्रांज़ैक्शन शुरू करता है; `COMMIT` उसके सभी बदलावों को एक साथ स्थायी बनाता है; `ROLLBACK` उन सबको फेंक देता है। `BEGIN` के बिना हर स्टेटमेंट अपना अलग ट्रांज़ैक्शन होता है (*autocommit*)।
- `SAVEPOINT name` ट्रांज़ैक्शन के अंदर एक बिंदु चिह्नित करता है; `ROLLBACK TO SAVEPOINT name` केवल उसके बाद आए काम को पूर्ववत करता है।
- अगर ट्रांज़ैक्शन के अंदर कोई स्टेटमेंट असफल हो जाए, तो पूरा ट्रांज़ैक्शन रद्द (aborted) हो जाता है: PostgreSQL `ROLLBACK` तक आगे की कमांड को अनदेखा करता है।
- डिफ़ॉल्ट रूप से `COMMIT` तभी लौटता है जब ट्रांज़ैक्शन के रिकॉर्ड **write-ahead log** (WAL) में स्थायी स्टोरेज पर पहुँच चुके हों, इसलिए कमिट हुआ ट्रांज़ैक्शन क्रैश के बाद भी बचा रहता है।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठों वाले अपने डेटाबेस (`students`, `courses`, `enrolments`) में ही आगे बढ़ें। हर SQL ब्लॉक DevForge के टेस्ट में अपने-आप चलाया जाता है।

### 1. कोर्सों में सीटें सीमित हैं

```sql run
ALTER TABLE courses ADD COLUMN seats integer NOT NULL DEFAULT 2 CHECK (seats >= 0);
SELECT code, seats FROM courses ORDER BY code;
```

```text output
ALTER TABLE
 code  | seats
-------+-------
 CS101 |     2
 DB201 |     2
 NW301 |     2
(3 rows)
```

यह `CHECK` एक **consistency** (संगति) नियम है: किसी भी कोर्स में शून्य से कम सीटें नहीं हो सकतीं।

### 2. एक ट्रांज़ैक्शन के रूप में नामांकन करें

नामांकन दो ऐसे बदलाव हैं जो एक साथ होने चाहिए:

```sql run
BEGIN;
INSERT INTO enrolments (student_id, course_code) VALUES (2, 'NW301');
UPDATE courses SET seats = seats - 1 WHERE code = 'NW301';
COMMIT;
SELECT code, seats FROM courses WHERE code = 'NW301';
```

```text output
BEGIN
INSERT 0 1
UPDATE 1
COMMIT
 code  | seats
-------+-------
 NW301 |     1
(1 row)
```

`BEGIN` और `COMMIT` के बीच दूसरे सेशन नया नामांकन नहीं देख सकते थे; `COMMIT` होते ही दोनों बदलाव एक साथ दिखने लगे।

### 3. इरादा बदलना: ROLLBACK

```sql run
BEGIN;
DELETE FROM enrolments;
SELECT count(*) AS enrolments_inside_the_transaction FROM enrolments;
ROLLBACK;
SELECT count(*) AS enrolments_after_rollback FROM enrolments;
```

```text output
BEGIN
DELETE 5
 enrolments_inside_the_transaction
-----------------------------------
                                 0
(1 row)

ROLLBACK
 enrolments_after_rollback
---------------------------
                         5
(1 row)
```

ट्रांज़ैक्शन के अंदर हर नामांकन गायब हो चुका था। `ROLLBACK` ने डिलीट को ऐसे पूर्ववत कर दिया, मानो वह कभी हुआ ही न हो।

### 4. savepoint से ट्रांज़ैक्शन का एक हिस्सा पूर्ववत करें

Meera और Nikhil, दोनों NW301 की आख़िरी सीट माँगते हैं। आप Meera का नामांकन करते हैं, एक savepoint सेट करते हैं, Nikhil का नामांकन करते हैं — फिर पता चलता है कि Nikhil का अनुरोध गलती से किया गया था:

```sql run
BEGIN;
INSERT INTO enrolments (student_id, course_code) VALUES (3, 'NW301');
SAVEPOINT before_nikhil;
INSERT INTO enrolments (student_id, course_code) VALUES (7, 'NW301');
ROLLBACK TO SAVEPOINT before_nikhil;
UPDATE courses SET seats = seats - 1 WHERE code = 'NW301';
COMMIT;
SELECT s.name, c.seats AS seats_left
FROM enrolments e JOIN students s ON s.id = e.student_id JOIN courses c ON c.code = e.course_code
WHERE e.course_code = 'NW301' ORDER BY s.name;
```

```text output
BEGIN
INSERT 0 1
SAVEPOINT
INSERT 0 1
ROLLBACK
UPDATE 1
COMMIT
    name    | seats_left
------------+------------
 Meera Iyer |          0
 Ravi Kumar |          0
(2 rows)
```

केवल savepoint के बाद का काम पूर्ववत हुआ; Meera का नामांकन और सीट का अपडेट कमिट हो गए।

### 5. नियम टूटने पर atomicity

NW301 में अब कोई सीट नहीं बची है। Nikhil का नामांकन सही तरीके से, एक ट्रांज़ैक्शन के रूप में, करने की कोशिश करें:

```sql run fails
BEGIN;
INSERT INTO enrolments (student_id, course_code) VALUES (7, 'NW301');
UPDATE courses SET seats = seats - 1 WHERE code = 'NW301';
COMMIT;
```

```text output
BEGIN
INSERT 0 1
ERROR:  new row for relation "courses" violates check constraint "courses_seats_check"
DETAIL:  Failing row contains (NW301, Computer Networks, -1).
```

```sql run
SELECT count(*) AS nikhil_in_nw301 FROM enrolments WHERE student_id = 7 AND course_code = 'NW301';
```

```text output
 nikhil_in_nw301
-----------------
               0
(1 row)
```

`INSERT` सफल हुआ, `UPDATE` ने सीटों वाला नियम तोड़ा, और ट्रांज़ैक्शन कभी कमिट नहीं हुआ — इसलिए नामांकन भी गायब है। ट्रांज़ैक्शन के बिना Nikhil का नामांकन एक भरे हुए कोर्स में हो जाता।

### 6. durability एक सेटिंग है जिसे आप देख सकते हैं

```sql run
SHOW synchronous_commit;
```

```text output
 synchronous_commit
--------------------
 on
(1 row)
```

`on`, जो डिफ़ॉल्ट है: `COMMIT` WAL के डिस्क तक पहुँचने का इंतज़ार करता है। इसे `off` करने से कमिट तेज़ होते हैं, लेकिन, जैसा दस्तावेज़ चेतावनी देते हैं, क्रैश होने पर सबसे हाल के ट्रांज़ैक्शन खो सकते हैं।

## आम गलतियाँ

- **BEGIN भूल जाना।** तब हर स्टेटमेंट अपने-आप कमिट होता है, और बीच में हुई असफलता आधा काम किया हुआ छोड़ देती है।
- **लंबे समय तक चलने वाले ट्रांज़ैक्शन।** वे लॉक पकड़े रहते हैं और पंक्तियों के पुराने वर्ज़न ज़िंदा रखते हैं; ट्रांज़ैक्शन छोटे रखें और धीमा काम (नेटवर्क कॉल, यूज़र इनपुट) उनके बाहर करें।
- **रद्द (aborted) स्थिति को अनदेखा करना।** ट्रांज़ैक्शन के अंदर त्रुटि के बाद हर अगला स्टेटमेंट `ROLLBACK` तक असफल होता है; एप्लिकेशन कोड को rollback करना चाहिए और आम तौर पर फिर से कोशिश करनी चाहिए।
- **एक ट्रांज़ैक्शन के बाहर पहले जाँचना, बाद में लिखना।** "क्या कोई सीट खाली है?" और फिर "उसे ले लो", दो अलग-अलग ट्रांज़ैक्शन में होने से दो लोग आख़िरी सीट ले सकते हैं। दोनों को एक ट्रांज़ैक्शन में करें, और isolation इस पर कैसे असर डालता है, यह जानने के लिए isolation levels वाला पाठ देखें।

## असली सिस्टम में यह कहाँ आता है

PostgreSQL पर बना वेब API हर अनुरोध के लिखने वाले काम को एक ट्रांज़ैक्शन में रखता है; **Redis** कैश ट्रांज़ैक्शन के कमिट होने के बाद ही अपडेट किए जाते हैं; और **Kafka** का outbox pattern इवेंट को डेटा वाले ही ट्रांज़ैक्शन में एक टेबल में लिखता है, ताकि दोनों हों या कोई भी न हो।
