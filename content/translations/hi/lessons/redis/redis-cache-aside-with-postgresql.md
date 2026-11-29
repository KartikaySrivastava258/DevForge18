---
lesson: redis-cache-aside-with-postgresql
track: redis
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 4
title: PostgreSQL के आगे Redis — शुरू से अंत तक cache-aside
learning_objectives:
  - एक असली PostgreSQL तालिका से Redis के ज़रिए cache-aside रीड बनाएँ, और गिनें कि वे कितनी डेटाबेस क्वेरी बचाती हैं।
  - हर write के बाद कैश की गई प्रति मिटाकर कैश को सही रखें, और देखें कि जब कोई write इस रास्ते को दरकिनार करता है, तो आपको कौन-सी पुरानी (stale) रीड मिलती है।
  - Redis उपलब्ध न होने पर भी PostgreSQL से रीड देते रहें, अटकने के बजाय एक छोटे टाइमआउट के साथ।
self_check:
  - id: who-wins
    prompt: किसी कोर्स की कैश की गई प्रति कहती है कि 12 सीटें बची हैं; PostgreSQL कहता है 11। कौन सही है, और क्यों?
    options:
      - { id: a, text: "Redis, क्योंकि उसे हाल ही में पढ़ा गया था" }
      - { id: b, text: "PostgreSQL — वही सत्य का स्रोत है; कैश केवल एक प्रति रखता है, जो मिटाए जाने या एक्सपायर होने तक पुरानी रहती है" }
      - { id: c, text: "जिसमें सबसे आख़िर में लिखा गया हो" }
    explanation: Cache-aside में डेटा का मालिक डेटाबेस होता है। असहमति का मतलब हमेशा यही है कि प्रति पुरानी है, इसीलिए हर write को उसे हटाना चाहिए।
  - id: bypass
    prompt: एक एडमिन psql में सीधे किसी कोर्स की सीटें ठीक करता है। विद्यार्थियों को एक मिनट तक पुरानी संख्या ही दिखती रहती है। क्यों?
    options:
      - { id: a, text: "PostgreSQL ने बदलाव commit नहीं किया है" }
      - { id: b, text: "बदलाव ने एप्लिकेशन के write path को दरकिनार कर दिया, इसलिए किसी ने कैश की गई प्रति नहीं मिटाई; वह अपना TTL ख़त्म होने तक बनी रहती है" }
      - { id: c, text: "Redis बंद है" }
    explanation: अमान्य करना (invalidation) केवल वहीं होता है जहाँ कोड उसे करता है। TTL वह सुरक्षा-जाल है जो यह सीमित करता है कि अमान्य करना छूट जाने का असर कितनी देर रह सकता है।
  - id: redis-down
    prompt: Redis रुक जाता है। रीड path को क्या करना चाहिए?
    options:
      - { id: a, text: "Redis के वापस आने तक इंतज़ार करना" }
      - { id: b, text: "एक छोटे टाइमआउट के बाद कैश को छोड़कर PostgreSQL पढ़ना, ताकि सेवा सही बनी रहे और केवल धीमी हो" }
      - { id: c, text: "हर अनुरोध के लिए त्रुटि लौटाना" }
    explanation: कैश एक optimisation है; डेटाबेस हर रीड का जवाब दे सकता है। छोटा socket timeout एक बंद पड़े कैश को धीमी सेवा में बदलने से रोकता है।
---

## एक वाक्य में मूल विचार

**Cache-aside** में एप्लिकेशन पहले Redis पढ़ता है और miss होने पर PostgreSQL का सहारा लेता है, writes PostgreSQL में जाते हैं और फिर कैश की गई प्रति को **मिटा देते** हैं — इसलिए PostgreSQL सत्य का इकलौता स्रोत बना रहता है और Redis में हमेशा केवल प्रतियाँ रहती हैं।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

स्कूल का दफ़्तर आधिकारिक रजिस्टर एक ताले वाली अलमारी (PostgreSQL) में रखता है। आज के पन्ने की एक प्रति नोटिस बोर्ड (Redis) पर लगी रहती है, ताकि जाँचने के लिए किसी को अलमारी न खोलनी पड़े। जब दफ़्तर रजिस्टर में बदलाव करता है, तो वह पुरानी प्रति नोटिस बोर्ड से उतार देता है; अगला व्यक्ति जो देखने आता है, वह नई प्रति ले आता है। अगर कोई रजिस्टर बदल दे और प्रति उतारना भूल जाए, तो प्रति बदले जाने तक नोटिस बोर्ड गलत रहता है।

इस उदाहरण की सीमा: असली प्रतियाँ एक तय समय (TTL) के बाद अपने-आप एक्सपायर भी हो जाती हैं, जिससे यह सीमित रहता है कि भूली हुई प्रति कितने समय तक किसी को गुमराह कर सकती है।

## यह कौन-सी समस्या हल करता है

पिछले पाठों ने एक नकली डेटाबेस को कैश किया था। असली डेटाबेस के साथ आपके सामने वे सवाल आते हैं जो प्रोडक्शन में मायने रखते हैं: कैश असल में कितनी क्वेरी बचाता है, डेटा बदलने पर कैश का क्या होता है — एप्लिकेशन के ज़रिए या उसकी जानकारी के बिना — और जब ख़ुद Redis विफल हो जाए, तो सेवा का क्या होता है। यह पाठ PostgreSQL और Redis को साथ-साथ चलाकर इन तीनों को आज़माता है।

## यह कैसे काम करता है

```diagram steps=redis/cache-aside-postgresql
```

- **रीड**: `GET course:<code>`। hit होने पर Redis से जवाब दें। miss होने पर PostgreSQL से `SELECT` करें, फिर `SET course:<code> <json> EX 60` करें और जवाब दें।
- **Write**: PostgreSQL को एक ट्रांज़ैक्शन में बदलें; commit के बाद `DEL course:<code>` करें। अगली रीड miss होती है और नई वैल्यू लोड करती है। (नई वैल्यू को ख़ुद कैश में लिखने की तुलना में मिटाना आसान और ज़्यादा सुरक्षित है: एक साथ लिखने वाले दो writers कोई पुरानी वैल्यू पीछे नहीं छोड़ सकते।)
- **TTL**: हर प्रति वैसे भी एक्सपायर होती है, जिससे यह सीमित रहता है कि अमान्य करना (invalidation) छूट जाने पर — यानी किसी ऐसे write के बाद जिसने एप्लिकेशन को दरकिनार किया — पुराना डेटा कितने समय तक दिया जा सकता है।
- **विफलता**: Redis क्लाइंट एक छोटा socket timeout इस्तेमाल करता है; अगर Redis जवाब नहीं देता, तो रीड सीधे PostgreSQL पर जाती है।

## ख़ुद करके देखें

> **लोकल लैब** — Docker चाहिए। PostgreSQL (`db`, यूज़र और पासवर्ड `college` — केवल इस लैब के लिए), Redis (`cache`) और एक Python कंटेनर `devforge-cache-net` नेटवर्क पर चलते हैं। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. PostgreSQL, Redis और एक Python क्लाइंट

```bash run
PG_IMAGE=postgres:16.15-alpine3.23@sha256:8dc5ce2495b2aeafbf033e4be590764f611248e9eb8495b5202170a6afcb64a4
REDIS_IMAGE=redis:7.4.11-bookworm@sha256:44960b3100c48159a66d28c18b0588c193492e25f7551d60e51dd464fc3eca5b
PY_IMAGE=python:3.12-slim@sha256:191083cdf6c7bda8c76158983163ead5d5cf7b77cf3033e805bb0f5296f51b4b
for image in "$PG_IMAGE" "$REDIS_IMAGE" "$PY_IMAGE"; do docker pull -q "$image" > /dev/null; done
docker network create devforge-cache-net > /dev/null
docker run -d --name devforge-cache-db --hostname db --network devforge-cache-net -e POSTGRES_USER=college -e POSTGRES_PASSWORD=college -e POSTGRES_DB=college "$PG_IMAGE" > /dev/null
docker run -d --name devforge-cache-redis --hostname cache --network devforge-cache-net "$REDIS_IMAGE" > /dev/null
docker run -d --name devforge-cache-py --network devforge-cache-net -w /lab "$PY_IMAGE" sleep infinity > /dev/null
docker exec devforge-cache-py pip install -q --root-user-action=ignore --disable-pip-version-check "psycopg[binary]==3.3.7" redis==8.1.0 > pip.log 2>&1 \
  || { cat pip.log; exit 1; }
sql() { docker exec -i devforge-cache-db psql -X -q -A -t -U college -d college "$@"; }
py() { docker exec -i devforge-cache-py python "$@"; }
for i in $(seq 1 60); do docker exec devforge-cache-db pg_isready -U college -d college -h 127.0.0.1 > /dev/null 2>&1 && break; sleep 1; done
sql <<'SQL'
CREATE TABLE courses (code text PRIMARY KEY, title text NOT NULL, seats_left int NOT NULL CHECK (seats_left >= 0));
INSERT INTO courses VALUES ('CS101', 'Programming Fundamentals', 12), ('CS201', 'Database Systems', 3), ('MA102', 'Discrete Mathematics', 40);
SQL
sql -c "SELECT count(*) || ' courses' FROM courses"
docker exec devforge-cache-redis redis-cli PING
```

```text output
3 courses
PONG
```

### 2. Cache-aside रीड, और वे कितनी क्वेरी बचाती हैं

```bash run
docker exec -i devforge-cache-py sh -c 'cat > /lab/courses.py' <<'PY'
import json
import psycopg
import redis
from redis.backoff import NoBackoff
from redis.retry import Retry

DB = "host=db dbname=college user=college password=college"
# The cache is optional: give up quickly (0.5 s) and do not retry; the database can answer instead.
cache = redis.Redis(host="cache", socket_timeout=0.5, socket_connect_timeout=0.5, retry=Retry(NoBackoff(), 0))
db_queries = 0

def get_course(code):
    """Cache-aside read: Redis first; on a miss (or if Redis fails) PostgreSQL, then keep a copy for 60 s."""
    global db_queries
    key = f"course:{code}"
    try:
        cached = cache.get(key)
        if cached is not None:
            return json.loads(cached), "cache"
    except redis.RedisError:
        cached = None
        source = "database (Redis unavailable)"
    else:
        source = "database"
    with psycopg.connect(DB) as conn:
        db_queries += 1
        row = conn.execute("SELECT code, title, seats_left FROM courses WHERE code = %s", (code,)).fetchone()
    course = {"code": row[0], "title": row[1], "seats_left": row[2]}
    try:
        cache.set(key, json.dumps(course), ex=60)
    except redis.RedisError:
        pass
    return course, source

def register(code):
    """Write path: change PostgreSQL in a transaction, then delete the cached copy."""
    with psycopg.connect(DB) as conn:
        conn.execute("UPDATE courses SET seats_left = seats_left - 1 WHERE code = %s", (code,))
    cache.delete(f"course:{code}")
PY
py <<'PY'
import courses
for i in range(5):
    course, source = courses.get_course("CS101")
    print(f"read {i + 1}: {course['seats_left']} seats from {source}")
print("database queries for 5 reads:", courses.db_queries)
print("TTL of course:CS101 between 1 and 60 s:", 0 < courses.cache.ttl("course:CS101") <= 60)
PY
```

```text output
read 1: 12 seats from database
read 2: 12 seats from cache
read 3: 12 seats from cache
read 4: 12 seats from cache
read 5: 12 seats from cache
database queries for 5 reads: 1
TTL of course:CS101 between 1 and 60 s: True
```

एक क्वेरी, फिर मेमोरी से चार जवाब। असली ट्रैफ़िक में यही अनुपात तय करता है कि डेटाबेस का कितना बोझ बचता है।

### 3. Writes प्रति को मिटा देते हैं

```bash run
py <<'PY'
import courses
courses.register("CS101")
course, source = courses.get_course("CS101")
print(f"after registering: {course['seats_left']} seats from {source}")
course, source = courses.get_course("CS101")
print(f"next read: {course['seats_left']} seats from {source}")
PY
```

```text output
after registering: 11 seats from database
next read: 11 seats from cache
```

Write ने `course:CS101` मिटा दी, इसलिए अगली रीड miss हुई, उसने PostgreSQL से 11 लोड किया और उसे फिर से कैश कर दिया।

### 4. ऐसा write जो एप्लिकेशन को दरकिनार करता है

```bash run
sql -c "UPDATE courses SET seats_left = 30 WHERE code = 'CS101'"
py <<'PY'
import courses
course, source = courses.get_course("CS101")
print(f"application shows {course['seats_left']} seats (from {source})")
PY
echo "PostgreSQL has $(sql -c "SELECT seats_left FROM courses WHERE code = 'CS101'") seats"
docker exec devforge-cache-redis redis-cli DEL course:CS101 > /dev/null
py <<'PY'
import courses
course, source = courses.get_course("CS101")
print(f"after deleting the key: {course['seats_left']} seats (from {source})")
PY
```

```text output
application shows 11 seats (from cache)
PostgreSQL has 30 seats
after deleting the key: 30 seats (from database)
```

एडमिन का बदलाव सीधे PostgreSQL में गया, इसलिए किसी ने प्रति नहीं मिटाई: key मिटाए जाने या उसका TTL ख़त्म होने तक पढ़ने वालों को 11 दिखता है। हर write path — स्क्रिप्ट, एडमिन टूल, migrations — को अमान्य करना होगा, वरना आपको TTL तक के पुरानेपन को स्वीकार करना होगा।

### 5. Redis विफल होता है; रीड चलती रहती हैं

```bash run
docker stop devforge-cache-redis > /dev/null
py <<'PY'
import time
import courses
start = time.monotonic()
course, source = courses.get_course("CS201")
print(f"read: {course['seats_left']} seats from {source}")
print("answered within 1 s:", time.monotonic() - start < 1)
PY
docker start devforge-cache-redis > /dev/null
```

```text output
read: 3 seats from database (Redis unavailable)
answered within 1 s: True
```

छोटे टाइमआउट और दोबारा कोशिश (retry) न करने की वजह से बंद पड़ा कैश किसी त्रुटि या अटकाव के बजाय तुरंत दूसरे रास्ते (fall-back) में बदल गया। Retries उतने ही मायने रखते हैं जितने टाइमआउट: redis-py 8.1 डिफ़ॉल्ट रूप से विफल कमांड को फिर से आज़माता है, और जब हमने यह पाठ तैयार करते समय इसे मापा, तो उन्हीं 0.5 सेकंड के टाइमआउट लेकिन डिफ़ॉल्ट retries के साथ इस रीड में 3.8 सेकंड लगे। जिस कैश के बिना आपका काम चल सकता है, उसके लिए जल्दी विफल हों (fail fast)।

### 6. सफ़ाई करें

```bash run
docker rm -f -v devforge-cache-py devforge-cache-redis devforge-cache-db > /dev/null
docker network rm devforge-cache-net
```

```text output
devforge-cache-net
```

## आम गलतियाँ

- **कैश में नई वैल्यू मिटाने के बजाय उसे लिख देना।** दो writers उस क्रम से अलग क्रम में ख़त्म हो सकते हैं जिसमें उन्होंने शुरू किया था, और पुरानी वैल्यू कैश में छोड़ सकते हैं; मिटाने से अगली रीड सच लोड कर पाती है।
- **केवल एक कोड path में अमान्य करना।** तालिका बदलने वाली एडमिन स्क्रिप्ट, migrations और दूसरी सेवाएँ उसे दरकिनार कर देती हैं; TTL इतने छोटे रखें कि अमान्य करना छूट जाना सहनीय हो।
- **कैश क्लाइंट पर कोई टाइमआउट न होना, या डिफ़ॉल्ट retries।** जवाब न देने वाला कैश हर अनुरोध का सबसे धीमा हिस्सा बन जाता है।
- **सब कुछ कैश करना।** जो वैल्यू लगभग हर रीड पर बदलती हैं (यहाँ, रजिस्ट्रेशन के दौरान सीटें), उन्हें कैश से कम फ़ायदा होता है और पुरानापन बढ़ता है; hit rate मापें।

## असली सिस्टम में यह कहाँ आता है

यह ज़्यादातर वेब एप्लिकेशनों का रीड path है ("Web application with a cache behind a reverse proxy" आर्किटेक्चर देखें)। **PostgreSQL** की constraints डेटा को सही रखती हैं, **Redis** लोकप्रिय रीड को सस्ता रखता है, **Nginx** अनुरोधों को एप्लिकेशन के कई इंस्टेंस में बाँटता है, और **Prometheus** डैशबोर्ड hit rate और डेटाबेस के बोझ पर नज़र रखते हैं, ताकि आप जान सकें कि कैश अब भी अपनी कीमत वसूल रहा है या नहीं।
