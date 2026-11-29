---
lesson: postgresql-indexes-and-explain
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 1
title: इंडेक्स और EXPLAIN ANALYZE
learning_objectives:
  - EXPLAIN से क्वेरी प्लान पढ़ें और EXPLAIN ANALYZE से देखें कि क्वेरी ने वास्तव में क्या किया।
  - एक इंडेक्स जोड़ें और पंक्तियों की गिनती के साथ दिखाएँ कि वह प्लान को कैसे बदलता है।
  - समझाएँ कि planner कभी-कभी इंडेक्स को अनदेखा क्यों करता है, और इंडेक्स की क्या कीमत होती है।
self_check:
  - id: rows-removed
    prompt: 'EXPLAIN ANALYZE एक ऐसी क्वेरी के लिए, जो 20 पंक्तियाँ लौटाती है, "Seq Scan on orders" के साथ "Rows Removed by Filter: 99980" दिखाता है। इससे आपको क्या पता चलता है?'
    options:
      - { id: a, text: "क्वेरी जितनी तेज़ हो सकती है, उतनी तेज़ है" }
      - { id: b, text: "PostgreSQL ने हर पंक्ति पढ़ी और लगभग सभी को फेंक दिया — फ़िल्टर किए गए कॉलम पर एक selective इंडेक्स उसे सीधे उन 20 पंक्तियों तक ले जाता जिनकी उसे ज़रूरत है" }
      - { id: c, text: "टेबल से पंक्तियाँ डिलीट की गईं" }
    explanation: Rows Removed by Filter पंक्ति उन पंक्तियों को गिनती है जो पढ़ी गईं और शर्त ने अस्वीकार कर दीं। 20 पंक्तियाँ रखने के लिए 1,00,000 पंक्तियाँ पढ़ना किसी इंडेक्स के न होने का क्लासिक संकेत है।
  - id: ignored-index
    prompt: status पर एक इंडेक्स है, फिर भी status = 'shipped' की क्वेरी — जो दस में से नौ पंक्तियाँ हैं — sequential scan ही इस्तेमाल करती है। क्यों?
    options:
      - { id: a, text: "इंडेक्स खराब है" }
      - { id: b, text: "जब कोई शर्त टेबल के बड़े हिस्से से मेल खाती है, तो उसे क्रम से पढ़ना इंडेक्स और बिखरी पंक्तियों के बीच कूदने से सस्ता होता है, इसलिए planner sequential scan चुनता है" }
      - { id: c, text: "PostgreSQL text कॉलमों पर कभी इंडेक्स इस्तेमाल नहीं करता" }
    explanation: इंडेक्स के ज़रिए पंक्तियाँ एक-एक करके लाना प्रति पंक्ति, टेबल को क्रम से पढ़ने की तुलना में कहीं ज़्यादा महँगा है; यह तभी फ़ायदेमंद है जब कम पंक्तियाँ मेल खाती हों। पाठ में आप planner को यही चुनाव करते देखते हैं।
  - id: cost
    prompt: हर कॉलम पर इंडेक्स क्यों न जोड़ दें?
    options:
      - { id: a, text: "PostgreSQL हर टेबल पर केवल एक इंडेक्स की अनुमति देता है" }
      - { id: b, text: "हर इंडेक्स को टेबल के साथ तालमेल में रखना पड़ता है, जिससे हर insert, update और delete में काम बढ़ता है — और जो इंडेक्स इस्तेमाल नहीं होते, वे बदले में कुछ नहीं देते" }
      - { id: c, text: "इंडेक्स SELECT को धीमा कर देते हैं" }
    explanation: दस्तावेज़ बताते हैं कि इंडेक्स को तालमेल में रखने से डेटा बदलने का काम (overhead) बढ़ता है, और जो इंडेक्स कभी-कभार या कभी इस्तेमाल नहीं होते, उन्हें हटा देना चाहिए।
---

## एक वाक्य में मूल विचार

क्वेरी चलाने से पहले PostgreSQL का **planner** एक **प्लान** चुनता है — उदाहरण के लिए पूरी टेबल पढ़ना (**sequential scan**) या मेल खाने वाली पंक्तियों तक सीधे पहुँचने के लिए **इंडेक्स** का इस्तेमाल करना — और `EXPLAIN` वह प्लान दिखाता है, जबकि `EXPLAIN ANALYZE` क्वेरी को सचमुच चलाता है और दिखाता है कि हर चरण ने वास्तव में कितनी पंक्तियों को छुआ।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

किसी मोटी किताब में "ज्वालामुखी" शब्द जहाँ-जहाँ आया है, वे सब जगहें खोजने के लिए आप हर पेज पढ़ सकते हैं — या पीछे दी गई अनुक्रमणिका (index) खोल सकते हैं, जिसमें हर शब्द के पेज लिखे होते हैं। किसी एक दुर्लभ शब्द के लिए अनुक्रमणिका कहीं ज़्यादा तेज़ है। लेकिन अगर आपको हर वह पेज चाहिए जिसमें "और" आता है, तो बार-बार अनुक्रमणिका और पेजों के बीच आना-जाना किताब को सीधे पढ़ने से धीमा है।

हर पेज पढ़ना **sequential scan** है, पीछे दी गई सूची **इंडेक्स** है, और यह तय करना कि कौन-सा तरीका तेज़ है, **planner** का काम है।

यह उदाहरण कहाँ टूटता है: planner टेबल के आँकड़ों (statistics) के आधार पर फ़ैसला करता है, दोनों तरीके आज़माकर नहीं।

## यह कौन-सी समस्या हल करता है

जो क्वेरी 50 पंक्तियों वाले लैपटॉप पर पल भर में चलती हैं, वे लाखों पंक्तियों वाले प्रोडक्शन में सेकंड लेती हैं। अंदाज़ा लगाने के बजाय, `EXPLAIN ANALYZE` ठीक-ठीक दिखाता है कि PostgreSQL ने क्या किया — कौन-सा scan, कितनी पंक्तियाँ पढ़ीं और कितनी फेंक दीं — ताकि आप सही इंडेक्स जोड़ सकें और जाँच सकें कि वह सचमुच इस्तेमाल हो रहा है।

## यह कैसे काम करता है

```diagram steps=postgresql/scan-vs-index
```

- `EXPLAIN query` वह प्लान दिखाता है जो planner ने चुना। `EXPLAIN ANALYZE query` क्वेरी चलाता है और प्लान के हर चरण की वास्तविक पंक्ति-गिनती जोड़ता है।
- **Seq Scan** हर पंक्ति पढ़ता है और शर्त को **Filter** के रूप में लागू करता है; `Rows Removed by Filter` उन पंक्तियों को गिनता है जो उसने पढ़ीं और अस्वीकार कर दीं।
- `CREATE INDEX` डिफ़ॉल्ट रूप से एक **B-tree** बनाता है, जिसे planner `=`, `<`, `>`, `BETWEEN` और ऐसी ही शर्तों के लिए इस्तेमाल कर सकता है। तब एक **Index Scan** या **Bitmap Index Scan** बाकी पंक्तियाँ पढ़े बिना मेल खाने वाली पंक्तियाँ खोज लेता है।
- planner अनुमानित लागत (cost) के आधार पर चुनता है, और इसके लिए वह उन आँकड़ों का इस्तेमाल करता है जो `ANALYZE` इकट्ठा करता है। बहुत छोटी टेबल पर, या जब बहुत सारी पंक्तियाँ मेल खाती हों, sequential scan सस्ता होता है — और planner वही चुनता है।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठों की तरह PostgreSQL और `psql` चाहिए। हर स्टेटमेंट DevForge के टेस्ट में अपने-आप चलाया जाता है। प्लान `COSTS OFF` के साथ दिखाए गए हैं (और `ANALYZE` के लिए `TIMING OFF, SUMMARY OFF` के साथ), क्योंकि लागत और समय हर मशीन पर अलग होते हैं; पंक्तियों की गिनती नहीं।

### 1. 1,00,000 ऑर्डर वाली एक टेबल

```sql run
CREATE TABLE orders (
    id          integer PRIMARY KEY,
    customer_id integer NOT NULL,
    status      text    NOT NULL,
    total       numeric NOT NULL
);
INSERT INTO orders (id, customer_id, status, total)
SELECT i, i % 5000, CASE WHEN i % 10 = 0 THEN 'pending' ELSE 'shipped' END, (i % 100) + 0.99
FROM generate_series(1, 100000) AS i;
ANALYZE orders;
SELECT count(*) AS orders, count(DISTINCT customer_id) AS customers FROM orders;
```

```text output
CREATE TABLE
INSERT 0 100000
ANALYZE
 orders | customers
--------+-----------
 100000 |      5000
(1 row)
```

- `generate_series(1, 100000)` 1 से 1,00,000 तक की संख्याएँ बनाता है; हर संख्या एक ऑर्डर बन जाती है। `i % 5000` उन्हें 5,000 ग्राहकों में बाँट देता है, हर ग्राहक के 20 ऑर्डर, और दस में से नौ ऑर्डर shipped हैं।
- `ANALYZE` वे आँकड़े इकट्ठा करता है जिनसे planner अनुमान लगाता है कि कोई शर्त कितनी पंक्तियों से मेल खाती है।

### 2. बिना इंडेक्स के, एक ग्राहक के ऑर्डर

```sql run
EXPLAIN (COSTS OFF) SELECT * FROM orders WHERE customer_id = 42;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT * FROM orders WHERE customer_id = 42;
```

```text output
          QUERY PLAN
------------------------------
 Seq Scan on orders
   Filter: (customer_id = 42)
(2 rows)

                 QUERY PLAN
---------------------------------------------
 Seq Scan on orders (actual rows=20 loops=1)
   Filter: (customer_id = 42)
   Rows Removed by Filter: 99980
(3 rows)
```

- अकेला `EXPLAIN` प्लान दिखाता है: **Filter** के साथ एक **Seq Scan**।
- `EXPLAIN ANALYZE` ने उसे चलाया: 20 पंक्तियाँ निकलीं — और `Rows Removed by Filter` दिखाता है कि कितनी पंक्तियाँ बेकार में पढ़ी गईं।

### 3. एक इंडेक्स जोड़ें और फिर से देखें

```sql run
CREATE INDEX orders_customer_id_idx ON orders (customer_id);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT * FROM orders WHERE customer_id = 42;
```

```text output
CREATE INDEX
                                 QUERY PLAN
----------------------------------------------------------------------------
 Bitmap Heap Scan on orders (actual rows=20 loops=1)
   Recheck Cond: (customer_id = 42)
   Heap Blocks: exact=20
   ->  Bitmap Index Scan on orders_customer_id_idx (actual rows=20 loops=1)
         Index Cond: (customer_id = 42)
(5 rows)
```

प्लान बदल गया। एक **Bitmap Index Scan** इंडेक्स में ग्राहक 42 को खोजता है (`Index Cond`) और नोट करता है कि उसकी पंक्तियाँ कहाँ हैं; फिर उसके ऊपर का **Bitmap Heap Scan** सभी पेजों के बजाय टेबल के केवल वही पेज पढ़ता है — `Heap Blocks: exact=20` — और कोई भी पंक्ति पढ़कर फेंकी नहीं जाती। बड़ी टेबल पर यह सब कुछ पढ़ने और लगभग कुछ भी न पढ़ने के बीच का अंतर है।

### 4. एक इंडेक्स जिसे planner इस्तेमाल नहीं करता

```sql run
CREATE INDEX orders_status_idx ON orders (status);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM orders WHERE status = 'shipped';
```

```text output
CREATE INDEX
                      QUERY PLAN
------------------------------------------------------
 Aggregate (actual rows=1 loops=1)
   ->  Seq Scan on orders (actual rows=90000 loops=1)
         Filter: (status = 'shipped'::text)
         Rows Removed by Filter: 10000
(4 rows)
```

दस में से नौ ऑर्डर shipped हैं। इंडेक्स के ज़रिए 90,000 पंक्तियाँ लाना टेबल को क्रम से पढ़ने से महँगा होगा, इसलिए planner sequential scan चुनता है — इस क्वेरी के लिए `status` वाला इंडेक्स इस्तेमाल नहीं होता।

### 5. इंडेक्स मुफ़्त नहीं हैं

```sql run
SELECT relname, pg_size_pretty(pg_relation_size(oid)) AS size
FROM pg_class
WHERE relname IN ('orders', 'orders_customer_id_idx', 'orders_status_idx')
ORDER BY relname;
DROP INDEX orders_status_idx;
```

```text output
        relname         |  size
------------------------+---------
 orders                 | 5096 kB
 orders_customer_id_idx | 776 kB
 orders_status_idx      | 696 kB
(3 rows)

DROP INDEX
```

- हर इंडेक्स डिस्क पर एक अलग संरचना है, और PostgreSQL को हर insert, update और delete पर उसे अपडेट करना पड़ता है।
- `status` वाले इंडेक्स ने यहाँ किसी भी क्वेरी की मदद नहीं की, इसलिए उसे हटा दिया गया। वही इंडेक्स रखें जिन्हें असली क्वेरी इस्तेमाल करती हैं — इसे `EXPLAIN ANALYZE` से जाँचें, अंदाज़े से नहीं।

## सिमुलेशन में आज़माएँ

इंडेक्स बनाएँ और हटाएँ — एक कॉलम पर या दो पर — और EXPLAIN चलाएँ: planner वे सभी प्लान दिखाता है जिनकी उसने तुलना की, और यह भी कि हर प्लान कितनी पंक्तियों को छूता। यह गढ़ी हुई लागत इकाइयों वाला, साफ़ तौर पर चिह्नित एक शिक्षण मॉडल है, PostgreSQL का असली planner नहीं।

```simulation postgresql-query-planner scenario=pending-day
```

## आम गलतियाँ

- **प्लान जाँचे बिना इंडेक्स जोड़ना।** पहले और बाद में `EXPLAIN ANALYZE` चलाएँ; जिस इंडेक्स को planner कभी इस्तेमाल नहीं करता, वह केवल बोझ है।
- **बहुत छोटी टेबल पर टेस्ट करना।** कुछ ही पंक्तियों के साथ sequential scan सबसे सस्ता होता है और planner आपके इंडेक्स को अनदेखा कर देगा; डेटा की यथार्थवादी मात्रा के साथ टेस्ट करें।
- **बहुत सारा डेटा लोड करने के बाद `ANALYZE` भूल जाना।** पुराने आँकड़ों से गलत अनुमान और खराब प्लान बनते हैं (आम तौर पर autovacuum इसे आपके लिए चला देता है, लेकिन तुरंत नहीं)।
- **कम selectivity वाले कॉलमों पर इंडेक्स बनाना**, जैसे दो मानों वाला status, और यह उम्मीद करना कि वे आधी टेबल से मेल खाने वाली क्वेरी को तेज़ कर देंगे।
- **प्रोडक्शन में डेटा बदलने वाली क्वेरी पर `EXPLAIN ANALYZE` चलाना।** यह स्टेटमेंट को सचमुच चलाता है; उसे एक ऐसे ट्रांज़ैक्शन में रखें जिसे आप rollback कर दें।

## असली सिस्टम में यह कहाँ आता है

धीमी क्वेरी आम तौर पर सबसे पहले **Prometheus** और **Grafana** के डैशबोर्ड में, या **OpenTelemetry** traces में लंबे डेटाबेस spans के रूप में दिखती हैं। `EXPLAIN ANALYZE` कारण खोजता है; एक इंडेक्स या क्वेरी के आगे **Redis** कैश आम इलाज है, और इंडेक्स एक माइग्रेशन से जोड़ा जाता है जो CI में चलता है, जैसे **GitHub Actions** में।
