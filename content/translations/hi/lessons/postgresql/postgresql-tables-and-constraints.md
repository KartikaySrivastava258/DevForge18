---
lesson: postgresql-tables-and-constraints
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 4
title: टेबल, पंक्तियाँ और constraints
learning_objectives:
  - समझाएँ कि रिलेशनल डेटाबेस क्या है और एप्लिकेशन फ़ाइलों के बजाय इसका इस्तेमाल क्यों करते हैं।
  - उपयुक्त कॉलम टाइप, एक primary key और constraints के साथ एक टेबल बनाएँ।
  - INSERT और SELECT से पंक्तियाँ डालें और क्वेरी करें, नतीजों को फ़िल्टर और सॉर्ट करें।
  - constraint के उल्लंघन वाली त्रुटि को पढ़ें और समझाएँ कि constraints डेटा की रक्षा कैसे करते हैं।
self_check:
  - id: why-constraints
    prompt: आपका एप्लिकेशन सहेजने से पहले ही जाँच लेता है कि ईमेल अद्वितीय (unique) हैं। फिर भी डेटाबेस में email को UNIQUE घोषित क्यों करें?
    options:
      - { id: a, text: "इससे SELECT क्वेरी तेज़ होती हैं, और यही इसका मुख्य उद्देश्य है" }
      - { id: b, text: "डेटाबेस बचाव की आख़िरी पंक्ति है: वह यह नियम हर प्रोग्राम, स्क्रिप्ट और एक साथ आने वाले हर अनुरोध पर लागू करता है, उन दो साइन-अप पर भी जो ठीक एक ही क्षण में एप्लिकेशन की जाँच पार कर लेते हैं" }
      - { id: c, text: "PostgreSQL के लिए हर text कॉलम का unique होना ज़रूरी है" }
    explanation: एप्लिकेशन की जाँच को दरकिनार किया जा सकता है या उसमें होड़ (race) हो सकती है — दो अनुरोध दोनों "ऐसा कोई ईमेल नहीं है" देख सकते हैं और दोनों पंक्ति डाल सकते हैं। UNIQUE constraint को डेटाबेस हर लिखने वाले के लिए परमाणु रूप से (atomically) लागू करता है। (यह एक इंडेक्स भी बनाता है, जिससे खोज तेज़ होती है, लेकिन यह एक अतिरिक्त लाभ है।)
  - id: identity-gaps
    prompt: तीन असफल INSERT के बाद अगली सफल पंक्ति को id 4 के बजाय 7 मिलती है। इससे आपको क्या पता चलता है?
    options:
      - { id: a, text: "टेबल खराब हो गई है और उसे बैकअप से रीस्टोर करना चाहिए" }
      - { id: b, text: "identity मान constraints की जाँच से पहले आरक्षित हो जाते हैं और कभी लौटाए नहीं जाते, इसलिए अंतराल सामान्य हैं; id पंक्तियों को पहचानते हैं, उन्हें गिनते नहीं" }
      - { id: c, text: "PostgreSQL उन id को छोड़ देता है जो पहले डिलीट किए गए थे" }
    explanation: हर INSERT पंक्ति की जाँच से पहले ही अगला identity मान ले लेता है। अगर इसके बाद INSERT असफल हो जाए, तो वह मान दोबारा इस्तेमाल नहीं होता। कभी यह मानकर न चलें कि id में अंतराल नहीं होंगे — पंक्तियाँ गिनने के लिए COUNT(*) इस्तेमाल करें।
  - id: read-error
    prompt: 'एक INSERT इस त्रुटि के साथ असफल होता है: ERROR: new row for relation "students" violates check constraint "students_study_year_check"। आपको क्या ठीक करना चाहिए?'
    options:
      - { id: a, text: "study_year का मान, जो CHECK constraint की अनुमत सीमा से बाहर है" }
      - { id: b, text: "टेबल का नाम, जिसकी वर्तनी गलत है" }
      - { id: c, text: "ईमेल, जो पहले से लिया जा चुका है" }
    explanation: PostgreSQL उल्लंघन किए गए constraint का नाम बताता है, और डिफ़ॉल्ट नाम table_column_check के ढाँचे पर बनते हैं। DETAIL पंक्ति असफल पंक्ति दिखाती है, जिससे आप देख सकते हैं कि कौन-सा मान अस्वीकार हुआ।
---

## एक वाक्य में मूल विचार

**PostgreSQL** डेटा को पंक्तियों (rows) और टाइप वाले कॉलमों से बनी **टेबल** में रखता है, और **constraints** नाम के नियम लागू करता है, ताकि अमान्य डेटा चुपचाप सहेजे जाने के बजाय अस्वीकार कर दिया जाए।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

कक्षा के हाज़िरी रजिस्टर की कल्पना कीजिए। हर पंक्ति एक विद्यार्थी है; हर कॉलम उसके बारे में एक तथ्य है — नाम, ईमेल, वर्ष। रजिस्टर के कुछ नियम हैं: हर विद्यार्थी का नाम होना चाहिए, दो विद्यार्थियों का एक ही ईमेल नहीं हो सकता, और वर्ष 1 से 4 के बीच होना चाहिए। अगर कोई ऐसी पंक्ति लिखने की कोशिश करे जो किसी नियम को तोड़ती हो, तो रजिस्टर उसे स्वीकार नहीं करता।

यह उदाहरण कहाँ टूटता है: कागज़ का रजिस्टर किसी लापरवाह लिखने वाले को रोक नहीं सकता, लेकिन PostgreSQL हर बदलाव पर हर नियम जाँचता है, डेटा को छूने वाले हर प्रोग्राम के लिए, तब भी जब सैकड़ों बदलाव एक साथ आते हैं।

## यह कौन-सी समस्या हल करता है

जो एप्लिकेशन अपना डेटा अपनी फ़ाइलों में सहेजते हैं, वे जल्दी ही कठिन समस्याओं से टकराते हैं: एक ही क्षण में सहेजने वाले दो यूज़र एक-दूसरे का लिखा मिटा देते हैं, क्रैश के बाद आधी लिखी फ़ाइलें मिलती हैं, और कोई भी चीज़ किसी बग को बिना नाम वाले विद्यार्थी को सहेजने से नहीं रोकती। रिलेशनल डेटाबेस इन समस्याओं को एक ही जगह पर हल करता है। यह कई यूज़र को एक साथ सुरक्षित रूप से पढ़ने और लिखने देता है, यह गारंटी देता है कि कोई बदलाव या तो पूरा सहेजा जाएगा या बिल्कुल नहीं, और डेटा के नियम लागू करता है, चाहे डेटा कोई भी प्रोग्राम लिखे। फिर SQL की मदद से आप फ़ाइलें पढ़ने के लिए नया कोड लिखे बिना डेटा से नए सवाल पूछ सकते हैं।

## यह कैसे काम करता है

```diagram steps=postgresql/students-table
```


- **कॉलम टाइप** (`integer`, `text`, `date`, `numeric`…) तय करता है कि कॉलम में क्या रखा जा सकता है।
- **primary key** हर पंक्ति को अद्वितीय रूप से पहचानती है। यहाँ PostgreSQL इसे `GENERATED ALWAYS AS IDENTITY` से अपने-आप बनाता है।
- **NOT NULL** मान देना ज़रूरी बनाता है; **UNIQUE** दोहराव की अनुमति नहीं देता; **CHECK** एक शर्त लागू करता है।
- आप सर्वर से किसी क्लाइंट के ज़रिए **SQL** में बात करते हैं। `psql` वह कमांड-लाइन क्लाइंट है जो PostgreSQL के साथ आता है।

## ख़ुद करके देखें

> **लोकल लैब** — आपको एक PostgreSQL सर्वर और `psql` क्लाइंट चाहिए। नीचे का हर SQL ब्लॉक DevForge के CI में PostgreSQL 16 पर अपने-आप चलाया जाता है; जाँच की मौजूदा स्थिति के लिए पाठ के ऊपर दिया गया नोट देखें।

### 1. PostgreSQL शुरू करें और कनेक्ट करें

इनमें से **एक** विकल्प चुनें।

**Docker के साथ** (अगर आपने Docker ट्रैक पूरा किया है)। यह PostgreSQL 16 को इस तरह शुरू करता है कि वह केवल आपके अपने कंप्यूटर से पहुँच में हो, और उसका डेटा एक नाम वाले वॉल्यूम में रखता है, ताकि कंटेनर हटाने के बाद भी डेटा बचा रहे (वॉल्यूम पर Docker का पाठ देखें):

```bash
docker run --name devforge-pg -e POSTGRES_PASSWORD=choose-a-password -p 127.0.0.1:5432:5432 -v devforge-pgdata:/var/lib/postgresql/data -d postgres:16
docker exec -it devforge-pg psql -U postgres
```

**सीधे इंस्टॉल करके:** Windows पर आधिकारिक डाउनलोड पेज (postgresql.org/download) से लिंक किया गया इंस्टॉलर इस्तेमाल करें; macOS पर Postgres.app या `brew install postgresql@16` इस्तेमाल करें; Ubuntu या Debian पर `sudo apt install postgresql` चलाएँ, फिर `sudo -u postgres psql`।

जब आपको `postgres=#` जैसा प्रॉम्प्ट दिखे, तो आप कनेक्ट हो चुके हैं। इन पाठों के लिए एक डेटाबेस बनाएँ और उस पर जाएँ:

```sql
CREATE DATABASE college;
\c college
```

`\c` एक psql कमांड है, SQL नहीं: यह किसी दूसरे डेटाबेस से कनेक्ट करता है। psql से किसी भी समय बाहर निकलने के लिए `\q` टाइप करें।

### 2. एक टेबल बनाएँ

```sql run
CREATE TABLE students (
    id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text    NOT NULL,
    email      text    NOT NULL UNIQUE,
    study_year integer NOT NULL CHECK (study_year BETWEEN 1 AND 4)
);
```

```text output
CREATE TABLE
```

psql एक *command tag* से जवाब देता है, जो बताता है कि क्या सफल हुआ। हर पंक्ति एक कॉलम, उसका टाइप और उसके constraints घोषित करती है।

### 3. पंक्तियाँ डालें

आप `id` नहीं देते; PostgreSQL उसे बनाता है।

```sql run
INSERT INTO students (name, email, study_year) VALUES
    ('Asha Rao',   'asha@example.edu',  2),
    ('Ravi Kumar', 'ravi@example.edu',  3),
    ('Meera Iyer', 'meera@example.edu', 1);
```

```text output
INSERT 0 3
```

`INSERT 0 3` में `3` डाली गई पंक्तियों की संख्या है। (`0` एक ऐतिहासिक फ़ील्ड है और हमेशा शून्य रहता है।)

### 4. टेबल से क्वेरी करें

```sql run
SELECT * FROM students;
```

```text output
 id |    name    |       email       | study_year
----+------------+-------------------+------------
  1 | Asha Rao   | asha@example.edu  |          2
  2 | Ravi Kumar | ravi@example.edu  |          3
  3 | Meera Iyer | meera@example.edu |          1
(3 rows)
```

`*` का मतलब है हर कॉलम। संख्याएँ दाईं ओर और टेक्स्ट बाईं ओर संरेखित होते हैं। `ORDER BY` के बिना डेटाबेस पंक्तियाँ किसी भी क्रम में लौटा सकता है, इसलिए जब क्रम मायने रखता हो, तो हमेशा सॉर्ट करें:

```sql run
SELECT name, study_year
FROM students
WHERE study_year >= 2
ORDER BY name;
```

```text output
    name    | study_year
------------+------------
 Asha Rao   |          2
 Ravi Kumar |          3
(2 rows)
```

`WHERE` पंक्तियों को फ़िल्टर करता है, और `ORDER BY` उन्हें सॉर्ट करता है।

### 5. constraints को काम करते देखें

Asha के ईमेल से एक दूसरे विद्यार्थी को रजिस्टर करने की कोशिश करें:

```sql run fails
INSERT INTO students (name, email, study_year)
VALUES ('Asha R.', 'asha@example.edu', 2);
```

```text output
ERROR:  duplicate key value violates unique constraint "students_email_key"
DETAIL:  Key (email)=(asha@example.edu) already exists.
```

PostgreSQL ने लागू किए गए constraint का नाम बताया (`students_email_key`, टेबल और कॉलम से बना एक डिफ़ॉल्ट नाम) और गलत मान दिखाया। अब बिना नाम वाला एक विद्यार्थी:

```sql run fails
INSERT INTO students (name, email, study_year)
VALUES (NULL, 'nikhil@example.edu', 2);
```

```text output
ERROR:  null value in column "name" of relation "students" violates not-null constraint
DETAIL:  Failing row contains (5, null, nikhil@example.edu, 2).
```

और एक असंभव वर्ष:

```sql run fails
INSERT INTO students (name, email, study_year)
VALUES ('Nikhil Shah', 'nikhil@example.edu', 7);
```

```text output
ERROR:  new row for relation "students" violates check constraint "students_study_year_check"
DETAIL:  Failing row contains (6, Nikhil Shah, nikhil@example.edu, 7).
```

इनमें से कोई भी पंक्ति सहेजी नहीं गई। मान ठीक करें और फिर से डालें:

```sql run
INSERT INTO students (name, email, study_year)
VALUES ('Nikhil Shah', 'nikhil@example.edu', 2);
```

```text output
INSERT 0 1
```

### 6. अंतराल पर ध्यान दें

```sql run
SELECT id, name FROM students ORDER BY id;
```

```text output
 id |    name
----+-------------
  1 | Asha Rao
  2 | Ravi Kumar
  3 | Meera Iyer
  7 | Nikhil Shah
(4 rows)
```

Nikhil को id 4 नहीं, 7 मिला। हर असफल INSERT अगला identity मान पहले ही ले चुका था (त्रुटि के विवरण में आप 5 और 6 देख सकते हैं), और ये मान कभी दोबारा इस्तेमाल नहीं होते। अंतराल सामान्य हैं: id किसी पंक्ति को पहचानता है; वह पंक्तियों को गिनता नहीं। यह `college` डेटाबेस अगले पाठ के लिए रखें।

## आम गलतियाँ

- **केवल एप्लिकेशन की जाँच पर भरोसा करना।** कोड को दरकिनार किया जा सकता है, और दो अनुरोध होड़ में एक ही जाँच को पार कर सकते हैं। ज़रूरी नियम constraints में रखें।
- **बिना अंतराल वाले id की उम्मीद करना।** असफल insert, rollback और डिलीट, सभी अंतराल छोड़ते हैं। गिनने के लिए `SELECT count(*) FROM students` इस्तेमाल करें।
- **`ORDER BY` भूल जाना।** पंक्तियाँ उस क्रम में लौटती हैं जो डेटाबेस के लिए सुविधाजनक हो, और वह क्रम बदल सकता है।
- **सब कुछ टेक्स्ट के रूप में रखना।** संख्याओं, तारीख़ों और boolean के अपने सही टाइप हैं, जिनसे सही सॉर्टिंग, गणना और जाँच संभव होती है।
- psql में **सेमीकोलन भूल जाना**। जब psql स्टेटमेंट के बाकी हिस्से का इंतज़ार करता है, तो प्रॉम्प्ट `college=#` से बदलकर `college-#` हो जाता है; `;` टाइप करें और Enter दबाएँ।

## असली सिस्टम में यह कहाँ आता है

PostgreSQL आम तौर पर किसी बैकएंड API के पीछे **system of record** (डेटा का आधिकारिक स्रोत) होता है: सर्विस अनुरोध की जाँच करती है, फिर डेटाबेस को एक ट्रांज़ैक्शन के अंदर अंतिम नियम लागू करने देती है। **Redis** अक्सर उसके आगे बार-बार पढ़े जाने वाले क्वेरी नतीजों को कैश करता है, और कमिट हुए बदलाव **Kafka** पर प्रकाशित किए जा सकते हैं, ताकि दूसरी सर्विसें उन पर प्रतिक्रिया दें। आपने यहाँ जो constraints लिखे, वे डेटा की रक्षा करते हैं, चाहे उन सर्विसों में से कोई भी उसमें लिखे।
