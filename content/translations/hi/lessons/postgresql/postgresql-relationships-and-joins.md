---
lesson: postgresql-relationships-and-joins
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: संबंध, जॉइन और समूह बनाना
learning_objectives:
  - एक linking table और foreign keys से many-to-many संबंध का मॉडल बनाएँ।
  - समझाएँ कि foreign key अनाथ (orphaned) और लटकते (dangling) संदर्भों को कैसे रोकती है।
  - JOIN से टेबलों को जोड़ें और LEFT JOIN से वे पंक्तियाँ खोजें जिनका कोई मेल नहीं है।
  - COUNT और GROUP BY से पंक्तियों का सारांश बनाएँ।
self_check:
  - id: link-table
    prompt: एक विद्यार्थी कई कोर्स ले सकता है और एक कोर्स में कई विद्यार्थी होते हैं। इसे कैसे रखना चाहिए?
    options:
      - { id: a, text: "students टेबल के एक text कॉलम में कोर्स कोड की कॉमा से अलग की गई सूची के रूप में" }
      - { id: b, text: "एक अलग enrolments टेबल में, जिसमें हर विद्यार्थी–कोर्स जोड़ी के लिए एक पंक्ति हो और हर कॉलम एक foreign key हो" }
      - { id: c, text: "students टेबल में हर कोर्स के लिए एक कॉलम के रूप में" }
    explanation: linking table many-to-many संबंधों का साफ़-सुथरा मॉडल बनाती है। foreign keys हर जोड़ी को मान्य रखती हैं, composite primary key दोहराव रोकती है, और जॉइन दोनों दिशाओं में सवालों के जवाब देते हैं। किसी कॉलम के अंदर रखी सूचियों पर ठीक से constraint नहीं लगाया जा सकता, न उनका इंडेक्स बन सकता है और न उन्हें ठीक से जॉइन किया जा सकता है।
  - id: left-join
    prompt: जिन विद्यार्थियों का कोई नामांकन नहीं है, उन्हें खोजने वाली क्वेरी JOIN के बजाय LEFT JOIN क्यों इस्तेमाल करती है?
    options:
      - { id: a, text: "LEFT JOIN तेज़ है" }
      - { id: b, text: "JOIN केवल मेल वाली पंक्तियाँ रखता है, इसलिए बिना नामांकन वाले विद्यार्थी गायब हो जाते; LEFT JOIN हर विद्यार्थी को रखता है और नामांकन के छूटे कॉलमों में NULL भर देता है, जिसे WHERE … IS NULL खोज सकता है" }
      - { id: c, text: "JOIN foreign keys के साथ काम नहीं करता" }
    explanation: inner JOIN केवल मेल खाने वाली जोड़ियाँ लौटाता है। LEFT JOIN बाईं टेबल की सभी पंक्तियाँ रखता है; जहाँ कोई मेल नहीं होता, वहाँ दाईं ओर के कॉलम NULL होते हैं, और ठीक इसी पर आप फ़िल्टर करते हैं।
  - id: count-column
    prompt: कोर्स के सारांश में count(*) के बजाय count(e.student_id) क्यों गिना जाता है?
    options:
      - { id: a, text: "PostgreSQL में count(*) मान्य SQL नहीं है" }
      - { id: b, text: "LEFT JOIN के साथ बिना विद्यार्थियों वाला कोर्स भी एक पंक्ति बनाता है, जिसके नामांकन वाले कॉलम NULL होते हैं; count(*) उस पंक्ति को 1 गिनेगा, जबकि count(e.student_id) NULL को अनदेखा करता है और सही ढंग से 0 देता है" }
      - { id: c, text: "दोनों हमेशा एक ही संख्या लौटाते हैं" }
    explanation: count(*) पंक्तियाँ गिनता है; count(column) वे मान गिनता है जो NULL नहीं हैं। LEFT JOIN के बाद यही अंतर खाली कोर्स के लिए 0 दिखाता है।
  - id: fk-delete
    prompt: जिस विद्यार्थी के नामांकन अब भी मौजूद हैं, उसे डिलीट करना foreign key त्रुटि के साथ असफल हो जाता है। यह उपयोगी क्यों है?
    options:
      - { id: a, text: "यह ऐसी नामांकन पंक्तियों को रोकता है जो किसी ऐसे विद्यार्थी की ओर इशारा करें जो अब मौजूद नहीं है" }
      - { id: b, text: "यह एक बग है; डिलीट हमेशा सफल होने चाहिए" }
      - { id: c, text: "यह किसी को भी कभी विद्यार्थियों को डिलीट करने नहीं देता" }
    explanation: डिफ़ॉल्ट रूप से foreign key किसी संदर्भित (referenced) पंक्ति को डिलीट करने से मना कर देती है, इसलिए संदर्भ कभी लटकते नहीं रह सकते। आप पहले नामांकन हटा सकते हैं, या कोई दूसरा नियम चुन सकते हैं, जैसे ON DELETE CASCADE, जब वही सचमुच अपेक्षित व्यवहार हो।
---

## एक वाक्य में मूल विचार

आपस में संबंधित डेटा अलग-अलग टेबलों में रहता है, जो **foreign keys** से जुड़ी होती हैं, और क्वेरी करते समय **जॉइन (joins)** उन टेबलों को फिर से जोड़ देते हैं।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

कॉलेज विद्यार्थियों की एक सूची और कोर्सों की एक सूची रखता है। हर कोर्स की शीट पर विद्यार्थी का पूरा विवरण दोबारा लिखने के बजाय, हर नामांकन पर्ची पर बस इतना लिखा होता है: "विद्यार्थी 1, CS101 लेता है"। दफ़्तर हमेशा देख सकता है कि विद्यार्थी 1 कौन है। नियम यह है: पर्ची पर केवल उन्हीं विद्यार्थियों और कोर्सों का ज़िक्र हो सकता है जो सचमुच मौजूद हैं।

यह उदाहरण कहाँ टूटता है: कोई क्लर्क सूचियाँ जाँचना भूल सकता है, लेकिन foreign key के कारण PostgreSQL हर पर्ची को अपने-आप जाँचता है।

## यह कौन-सी समस्या हल करता है

हर कोर्स के रिकॉर्ड पर विद्यार्थी का नाम और ईमेल कॉपी करने से जगह बर्बाद होती है और, इससे भी बुरा, विरोधाभास पैदा होते हैं: एक जगह ईमेल अपडेट करें, तो कॉपियाँ आपस में मेल नहीं खातीं। हर तथ्य को एक ही बार रखना (**नॉर्मलाइज़ेशन**, normalisation) और keys से जोड़ना डेटा को सुसंगत रखता है, जबकि जॉइन फिर भी "Database Systems कौन लेता है?" और "किन विद्यार्थियों का कोई कोर्स नहीं है?" जैसे सवालों के जवाब देते हैं।

## यह कैसे काम करता है

```diagram steps=postgresql/join
```


- **foreign key** (`REFERENCES`) कहती है कि किसी कॉलम का मान किसी दूसरी टेबल की key में मौजूद होना चाहिए।
- `enrolments` जैसी **linking table** एक many-to-many संबंध को दो one-to-many संबंधों में बदल देती है।
- **JOIN** एक शर्त (`ON s.id = e.student_id`) के आधार पर दो टेबलों की पंक्तियों का मेल कराता है।
- **GROUP BY** पंक्तियों को समूहों में समेटता है, ताकि `count()` जैसे **aggregate functions** हर समूह का सारांश बना सकें।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठ के `college` डेटाबेस में ही आगे बढ़ें (psql में `\c college`)। नीचे का हर SQL ब्लॉक DevForge के CI में PostgreSQL 16 पर अपने-आप चलाया जाता है, पिछले पाठ के डेटा से शुरू करके।

### 1. कोर्स और नामांकन जोड़ें

```sql run
CREATE TABLE courses (
    code  text PRIMARY KEY,
    title text NOT NULL
);
INSERT INTO courses (code, title) VALUES
    ('CS101', 'Programming Basics'),
    ('DB201', 'Database Systems'),
    ('NW301', 'Computer Networks');
```

```text output
CREATE TABLE
INSERT 0 3
```

```sql run
CREATE TABLE enrolments (
    student_id  integer NOT NULL REFERENCES students (id),
    course_code text    NOT NULL REFERENCES courses (code),
    PRIMARY KEY (student_id, course_code)
);
INSERT INTO enrolments (student_id, course_code) VALUES
    (1, 'CS101'),
    (1, 'DB201'),
    (2, 'DB201'),
    (3, 'CS101');
```

```text output
CREATE TABLE
INSERT 0 4
```

यह primary key *composite* है: दोनों कॉलमों की जोड़ी मिलकर अद्वितीय होनी चाहिए।

### 2. foreign keys को डेटा की रक्षा करते देखें

एक ऐसे विद्यार्थी का नामांकन करें जो मौजूद नहीं है:

```sql run fails
INSERT INTO enrolments (student_id, course_code) VALUES (99, 'CS101');
```

```text output
ERROR:  insert or update on table "enrolments" violates foreign key constraint "enrolments_student_id_fkey"
DETAIL:  Key (student_id)=(99) is not present in table "students".
```

Asha का CS101 में दूसरी बार नामांकन करें:

```sql run fails
INSERT INTO enrolments (student_id, course_code) VALUES (1, 'CS101');
```

```text output
ERROR:  duplicate key value violates unique constraint "enrolments_pkey"
DETAIL:  Key (student_id, course_code)=(1, CS101) already exists.
```

ऐसे विद्यार्थी को डिलीट करें जिसके नामांकन अब भी मौजूद हैं:

```sql run fails
DELETE FROM students WHERE id = 1;
```

```text output
ERROR:  update or delete on table "students" violates foreign key constraint "enrolments_student_id_fkey" on table "enrolments"
DETAIL:  Key (id)=(1) is still referenced from table "enrolments".
```

डेटाबेस ऐसे नामांकन छोड़ने से मना कर देता है जो किसी ऐसे विद्यार्थी की ओर इशारा करें जो अब मौजूद नहीं है।

### 3. टेबलों को जॉइन करें

कौन क्या लेता है? हर नामांकन को उसके विद्यार्थी और कोर्स से जॉइन करें:

```sql run
SELECT s.name, c.title
FROM enrolments e
JOIN students s ON s.id = e.student_id
JOIN courses  c ON c.code = e.course_code
ORDER BY s.name, c.title;
```

```text output
    name    |       title
------------+--------------------
 Asha Rao   | Database Systems
 Asha Rao   | Programming Basics
 Meera Iyer | Programming Basics
 Ravi Kumar | Database Systems
(4 rows)
```

`e`, `s` और `c` **उपनाम (aliases)** हैं: इस क्वेरी के अंदर टेबलों के छोटे नाम।

### 4. बिना कोर्स वाले विद्यार्थी खोजें

सादा `JOIN` बिना नामांकन वाले विद्यार्थियों को छोड़ देता है। `LEFT JOIN` हर विद्यार्थी को रखता है और नामांकन के छूटे कॉलमों में `NULL` भर देता है:

```sql run
SELECT s.name
FROM students s
LEFT JOIN enrolments e ON e.student_id = s.id
WHERE e.student_id IS NULL;
```

```text output
    name
-------------
 Nikhil Shah
(1 row)
```

पिछले पाठ में जोड़े गए Nikhil ने अभी किसी भी कोर्स में नामांकन नहीं किया है।

### 5. हर कोर्स के विद्यार्थी गिनें

```sql run
SELECT c.title, count(e.student_id) AS students
FROM courses c
LEFT JOIN enrolments e ON e.course_code = c.code
GROUP BY c.title
ORDER BY students DESC, c.title;
```

```text output
       title        | students
--------------------+----------
 Database Systems   |        2
 Programming Basics |        2
 Computer Networks  |        0
(3 rows)
```

`GROUP BY c.title` हर कोर्स के लिए आउटपुट की एक पंक्ति बनाता है। `count(e.student_id)` केवल उन मानों को गिनता है जो NULL नहीं हैं, इसलिए Computer Networks, जिसमें कोई नामांकन नहीं है, सही ढंग से 0 दिखाता है। `AS students` नतीजे वाले कॉलम को नाम देता है।

## आम गलतियाँ

- **किसी कॉलम में सूचियाँ रखना** (`'CS101,DB201'`)। उस पर ठीक से constraint नहीं लगाया जा सकता, न उसे जॉइन किया जा सकता है और न उसका इंडेक्स बन सकता है; linking table इस्तेमाल करें।
- **जहाँ LEFT JOIN चाहिए, वहाँ JOIN इस्तेमाल करना**, जिससे बिना मेल वाली पंक्तियाँ रिपोर्ट से चुपचाप गायब हो जाती हैं।
- **LEFT JOIN के बाद `count(*)` इस्तेमाल करना**, जो NULL से भरी पंक्ति को भी गिनता है और 0 के बजाय 1 बताता है।
- **ऐसा कॉलम चुनना जो न तो समूह में है और न ही aggregate किया गया है।** PostgreSQL इसे अस्वीकार कर देता है, क्योंकि उसे पता नहीं होगा कि किस पंक्ति का मान दिखाए।
- **डिफ़ॉल्ट रूप से `ON DELETE CASCADE` अपनाना।** Cascade कभी-कभी सही होते हैं, लेकिन वे इरादे से कहीं ज़्यादा डेटा डिलीट कर सकते हैं; सोच-समझकर फ़ैसला करें।

## असली सिस्टम में यह कहाँ आता है

लगभग हर बैकएंड endpoint ऐसी ही क्वेरी चलाता है: कोर्स का पेज courses को enrolments से जॉइन करता है; एडमिन की रिपोर्ट समूह बनाती है और गिनती करती है। जैसे-जैसे डेटा बढ़ता है, **इंडेक्स** जॉइन को तेज़ रखते हैं (PostgreSQL का एक मध्यम स्तर का पाठ), **Redis** महँगे रिपोर्ट नतीजों को कैश कर सकता है, और **Airflow** भारी aggregation को हर पेज व्यू पर चलाने के बजाय रात में चलाने के लिए शेड्यूल कर सकता है।
