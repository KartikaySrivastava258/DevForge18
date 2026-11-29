---
lesson: postgresql-roles-privileges-injection
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: रोल, privileges और SQL injection से बचाव
learning_objectives:
  - रोल बनाएँ और उन्हें केवल वही privileges दें जिनकी उन्हें ज़रूरत है, अलग-अलग कॉलम के स्तर तक।
  - SET ROLE से किसी रोल पर स्विच करके जाँचें कि वह क्या-क्या कर सकता है।
  - string concatenation से होने वाला एक असली SQL injection दिखाएँ, और एक पैरामीटर से उसे रोकें।
self_check:
  - id: least-privilege
    prompt: एक रिपोर्टिंग टूल केवल कोर्स का डेटा पढ़ता है। उसके डेटाबेस रोल को क्या-क्या करने की अनुमति होनी चाहिए?
    options:
      - { id: a, text: "सब कुछ — यह एक अंदरूनी टूल है" }
      - { id: b, text: "जिन टेबलों (या कॉलमों) पर वह रिपोर्ट बनाता है, उन पर SELECT, और कुछ नहीं" }
      - { id: c, text: "सभी टेबलों पर SELECT, INSERT, UPDATE और DELETE" }
    explanation: Least privilege (न्यूनतम अधिकार का सिद्धांत) किसी बग या चोरी हुए पासवर्ड से होने वाले नुकसान को सीमित करता है। जो रोल केवल दो टेबल पढ़ सकता है, वह विद्यार्थियों को डिलीट नहीं कर सकता।
  - id: injection
    prompt: concatenation से बनाया गया WHERE name = '<input>' तब हर पंक्ति क्यों लौटाता है जब इनपुट x' OR '1'='1 होता है?
    options:
      - { id: a, text: "PostgreSQL quotes को अनदेखा करता है" }
      - { id: b, text: "इनपुट का quote string को बंद कर देता है, और बाकी हिस्सा SQL बन जाता है: WHERE name = 'x' OR '1'='1' हर पंक्ति के लिए सही (true) है" }
      - { id: c, text: "क्योंकि टेबल पर कोई इंडेक्स नहीं है" }
    explanation: concatenation डेटा को क्वेरी की संरचना बदलने देता है। पैरामीटर अलग से भेजा जाता है और हमेशा एक मान के रूप में ही माना जाता है।
  - id: escaping
    prompt: SQL injection के ख़िलाफ़ मुख्य बचाव क्या है?
    options:
      - { id: a, text: "यूज़र इनपुट से quotes हटाना" }
      - { id: b, text: "पैरामीटर (prepared statements या EXECUTE … USING), ताकि इनपुट कभी SQL टेक्स्ट का हिस्सा न बने" }
      - { id: c, text: "यूज़र से त्रुटि संदेश छिपाना" }
    explanation: OWASP पैरामीटर वाली क्वेरी के साथ prepared statements को पहला बचाव बताता है। अक्षरों को फ़िल्टर करने से कुछ मामले छूट जाते हैं; त्रुटियाँ छिपाने से हमले केवल धीमे होते हैं।
---

## एक वाक्य में मूल विचार

हर प्रोग्राम को उसका अपना डेटाबेस **रोल (role)** दें, जिसके पास केवल वही **privileges** हों जिनकी उसे ज़रूरत है, और यूज़र इनपुट को कभी SQL टेक्स्ट में न चिपकाएँ — उसे एक **पैरामीटर** के रूप में भेजें — ताकि कोई बग या हमलावर इरादे से ज़्यादा न पढ़ सके और न बदल सके।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

स्कूल कैंटीन के कर्मचारियों को रसोई की चाबी देता है, प्रधानाध्यापक के दफ़्तर की नहीं। और जब कोई विद्यार्थी एक पर्ची देता है जिस पर लिखा है "दोपहर का खाना किसके लिए: Ravi; साथ ही तिजोरी खोल दो", तो कैंटीन उस पर लिखा *नाम* पढ़ती है — नाम के अंदर लिखे निर्देशों का पालन नहीं करती।

चाबियाँ **privileges** हैं; पर्ची को आदेश नहीं, बल्कि नाम मानना **पैरामीटर** है।

यह उदाहरण कहाँ टूटता है: डेटाबेस पहुँच को अलग-अलग कॉलम के स्तर तक सीमित कर सकते हैं, मानो ऐसी चाबी देना जो केवल एक दराज़ खोलती हो।

## यह कौन-सी समस्या हल करता है

एप्लिकेशन अक्सर एक सर्वशक्तिमान डेटाबेस यूज़र के रूप में कनेक्ट होते हैं, और strings को आपस में जोड़कर क्वेरी बनाते हैं। तब एक SQL injection, या एक लीक हुआ पासवर्ड, हमलावर को पूरा डेटाबेस सौंप देता है। रोल यह सीमित करते हैं कि कोई एक कनेक्शन क्या कर सकता है; पैरामीटर इनपुट को कोड बनने से रोकते हैं।

## यह कैसे काम करता है

```diagram steps=postgresql/sql-injection
```

- **रोल** एक डेटाबेस यूज़र या समूह है। `GRANT SELECT ON courses TO reporting` एक privilege देता है; `REVOKE` उसे वापस ले लेता है। Privileges पूरी टेबलों पर या चुने हुए कॉलमों पर हो सकते हैं।
- `SET ROLE name` आपके सेशन को उस रोल की तरह काम करने देता है (superuser किसी भी रोल पर स्विच कर सकता है) — यह जाँचने का एक तेज़ तरीका है कि वह रोल क्या कर सकता है। `RESET ROLE` वापस स्विच करता है।
- **SQL injection** तब होता है जब इनपुट को क्वेरी के टेक्स्ट में डाला जाता है। **पैरामीटर** (`$1`) SQL से अलग भेजा जाता है, इसलिए वह कभी भी केवल एक मान ही हो सकता है।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठों वाले अपने डेटाबेस में ही आगे बढ़ें, `postgres` superuser के रूप में कनेक्ट होकर (जैसा पहले पाठ में किया था)। हर SQL ब्लॉक DevForge के टेस्ट में अपने-आप चलाया जाता है।

### 1. रिपोर्ट के लिए एक रोल, केवल ज़रूरत भर की अनुमतियों के साथ

```sql run
SET client_min_messages TO warning;
DROP ROLE IF EXISTS devforge_reports;
CREATE ROLE devforge_reports NOLOGIN;
GRANT SELECT ON courses TO devforge_reports;
GRANT SELECT (id, name) ON students TO devforge_reports;
```

```text output
SET
DROP ROLE
CREATE ROLE
GRANT
GRANT
```

`DROP ROLE IF EXISTS` की वजह से आप यह चरण दोबारा चला सकते हैं; जब रोल अभी मौजूद न हो, तो `client_min_messages` उसकी सूचना (notice) छिपा देता है। यह रोल पूरी `courses` टेबल पढ़ सकता है, लेकिन `students` के केवल `id` और `name` कॉलम — उनके ईमेल पते नहीं। `NOLOGIN` का मतलब है कि कोई भी सीधे इस रोल *के रूप में* कनेक्ट नहीं हो सकता; किसी असली एप्लिकेशन के रोल को एक पासवर्ड और `LOGIN` मिलेगा।

### 2. SET ROLE से इसे जाँचें

```sql run
SET ROLE devforge_reports;
SELECT code, seats FROM courses ORDER BY code;
SELECT name FROM students ORDER BY id LIMIT 2;
RESET ROLE;
```

```text output
SET
 code  | seats
-------+-------
 CS101 |     2
 DB201 |     2
 NW301 |     0
(3 rows)

    name
------------
 Asha Rao
 Ravi Kumar
(2 rows)

RESET
```

```sql run fails
SET ROLE devforge_reports;
SELECT email FROM students;
```

```text output
SET
ERROR:  permission denied for table students
```

```sql run fails
SET ROLE devforge_reports;
DELETE FROM courses;
```

```text output
SET
ERROR:  permission denied for table courses
```

अनुमत कॉलम पढ़ना काम करता है; ईमेल वाला कॉलम और कोई भी बदलाव अस्वीकार कर दिया जाता है। इस रोल का इस्तेमाल करने वाला कोई बग — या हमलावर — न ईमेल लीक कर सकता है और न कोर्स डिलीट कर सकता है।

### 3. एक असली SQL injection

यह एक खोज फ़ंक्शन है जो नाम को SQL टेक्स्ट में **जोड़कर (concatenation से)** अपनी क्वेरी बनाता है:

```sql run
CREATE FUNCTION find_student_unsafe(search text) RETURNS SETOF students
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY EXECUTE 'SELECT * FROM students WHERE name = ''' || search || '''';
END $$;
SELECT count(*) AS normal_search FROM find_student_unsafe('Asha Rao');
SELECT count(*) AS injected_search FROM find_student_unsafe($q$x' OR '1'='1$q$);
```

```text output
CREATE FUNCTION
 normal_search
---------------
             1
(1 row)

 injected_search
-----------------
               4
(1 row)
```

एक सामान्य नाम एक विद्यार्थी खोजता है। इनपुट `x' OR '1'='1` quote वाली string को बंद कर देता है और एक ऐसी शर्त जोड़ देता है जो हमेशा सही होती है, इसलिए क्वेरी ने **हर** विद्यार्थी लौटा दिया। (`$q$…$q$` बस उस टेक्स्ट को उसके quotes को escape किए बिना SQL में लिखने का एक तरीका है।) किसी वेब एप्लिकेशन में यही गलती एक सर्च बॉक्स को वह डेटा पढ़ने देती है — या दूसरे इनपुट के साथ बदलने देती है — जिसे उसे कभी छूना नहीं चाहिए।

### 4. इलाज: एक पैरामीटर

```sql run
CREATE FUNCTION find_student(search text) RETURNS SETOF students
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY EXECUTE 'SELECT * FROM students WHERE name = $1' USING search;
END $$;
SELECT count(*) AS normal_search FROM find_student('Asha Rao');
SELECT count(*) AS injected_search FROM find_student($q$x' OR '1'='1$q$);
```

```text output
CREATE FUNCTION
 normal_search
---------------
             1
(1 row)

 injected_search
-----------------
               0
(1 row)
```

`$1` और `USING search` के साथ SQL टेक्स्ट में इनपुट कभी शामिल नहीं होता। पूरे इनपुट की तुलना एक ही मान के रूप में होती है — और किसी भी विद्यार्थी का नाम `x' OR '1'='1` नहीं है। एप्लिकेशन कोड strings बनाने के बजाय अपने ड्राइवर के placeholders से यही करता है (उदाहरण के लिए node-postgres में `$1`, psycopg में `%s`)।

### 5. सफ़ाई करें

```sql run
DROP FUNCTION find_student_unsafe(text);
DROP FUNCTION find_student(text);
DROP OWNED BY devforge_reports;
DROP ROLE devforge_reports;
```

```text output
DROP FUNCTION
DROP FUNCTION
DROP OWNED
DROP ROLE
```

जिस रोल के पास अब भी privileges हैं, उसे हटाया नहीं जा सकता; `DROP OWNED BY` पहले इस डेटाबेस में उसके privileges हटा देता है।

## आम गलतियाँ

- **एप्लिकेशन का superuser के रूप में कनेक्ट होना।** तब हर बग पूरी ताक़त के साथ चलता है। हर एप्लिकेशन के लिए एक रोल बनाएँ, जिसके पास केवल वही privileges हों जिनकी उसे ज़रूरत है।
- **इनपुट को हाथ से "escape" करना।** quotes हटाने से कुछ मामले छूट जाते हैं और O'Brien जैसे नाम बिगड़ जाते हैं। पैरामीटर इस्तेमाल करें।
- **इनपुट से टेबल या कॉलम के नाम बनाना।** पैरामीटर केवल मानों के लिए काम करते हैं; identifiers के लिए कोड में एक तय सूची में से चुनें (या PL/pgSQL में `format('%I', …)` इस्तेमाल करें)।
- **PUBLIC को अनुमति देना।** `PUBLIC` को दिए गए privileges हर रोल पर लागू होते हैं, उन रोल पर भी जो बाद में बनाए जाएँगे।

## असली सिस्टम में यह कहाँ आता है

हर सर्विस को उसका अपना रोल मिलता है — API नामांकन insert कर सकता है, रिपोर्टिंग जॉब केवल पढ़ सकता है — और पासवर्ड एक secret store में रहते हैं, जिन्हें उसी तरह डाला जाता है जैसे **Jenkins** ट्रैक की लैब में credentials डाले जाते हैं। **Postman** की टेस्ट collections में injection जैसे दिखने वाले इनपुट शामिल होने चाहिए, और **GitHub Actions** में चलने वाले scanners strings से बनाई गई SQL को चिह्नित कर सकते हैं।
