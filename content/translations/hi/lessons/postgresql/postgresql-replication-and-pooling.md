---
lesson: postgresql-replication-and-pooling
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: रेप्लिकेशन और connection pooling
learning_objectives:
  - pg_basebackup से एक streaming रेप्लिका बनाएँ और primary पर हुए writes को उस पर दिखते हुए देखें।
  - समझाएँ कि hot standby क्या कर सकता है और क्या नहीं, और रेप्लिकेशन किन चीज़ों से रक्षा नहीं करता।
  - समझाएँ कि PostgreSQL के हर कनेक्शन की कीमत एक प्रोसेस क्यों होती है, और connection pooler कैसे मदद करता है।
self_check:
  - id: replica-write
    prompt: आपका एप्लिकेशन रेप्लिका को एक INSERT भेजता है। क्या होता है?
    options:
      - { id: a, text: "रेप्लिका उसे primary को आगे भेज देती है" }
      - { id: b, text: "वह असफल हो जाता है: hot standby केवल read-only क्वेरी चलाता है; writes primary पर ही जाने चाहिए" }
      - { id: c, text: "रेप्लिका उसे रख लेती है और बाद में वापस sync कर देती है" }
    explanation: standby primary के write-ahead log को फिर से चलाता (replay करता) है और केवल read-only क्वेरी स्वीकार करता है, जैसा कि त्रुटि "cannot execute INSERT in a read-only transaction" दिखाती है।
  - id: not-a-backup
    prompt: कोई primary पर DROP TABLE चला देता है। क्या रेप्लिका आपको बचा लेगी?
    options:
      - { id: a, text: "हाँ, रेप्लिका पुराना डेटा रखती है" }
      - { id: b, text: "नहीं: रेप्लिका कुछ ही पलों में primary के बदलावों को, DROP समेत, replay कर देती है — रेप्लिकेशन सर्वर खोने से बचाता है, गलतियों से नहीं; आपको फिर भी बैकअप चाहिए" }
      - { id: c, text: "केवल तब, जब वह hot standby हो" }
    explanation: रेप्लिका एक कॉपी है जो primary का अनुसरण करती है। बैकअप (और point-in-time recovery) ही आपको किसी गलती से पहले की स्थिति में लौटने देते हैं।
  - id: pooling
    prompt: कई एप्लिकेशन इंस्टेंस और PostgreSQL के बीच PgBouncer जैसा connection pooler क्यों रखें?
    options:
      - { id: a, text: "यह डेटा को एन्क्रिप्ट करता है" }
      - { id: b, text: "PostgreSQL का हर कनेक्शन एक अलग backend प्रोसेस है; pooler कई क्लाइंट को सर्वर के कुछ ही कनेक्शन साझा करने देता है" }
      - { id: c, text: "यह क्वेरी से इंडेक्स इस्तेमाल करवाता है" }
    explanation: PostgreSQL हर कनेक्शन के लिए एक प्रोसेस वाला मॉडल इस्तेमाल करता है, इसलिए हज़ारों ज़्यादातर निष्क्रिय कनेक्शन मेमोरी बर्बाद करते हैं और max_connections की सीमा तक पहुँच जाते हैं। transaction pooling में सर्वर का एक कनेक्शन किसी क्लाइंट को केवल एक ट्रांज़ैक्शन के लिए दिया जाता है — जिससे सेशन की कुछ सुविधाएँ टूट जाती हैं, जैसा कि PgBouncer के दस्तावेज़ चेतावनी देते हैं।
---

## एक वाक्य में मूल विचार

**Streaming replication** एक दूसरे, read-only PostgreSQL सर्वर को primary का write-ahead log भेजकर उसे लगातार अप-टू-डेट रखता है, और **connection pooler** कई क्लाइंट को डेटाबेस के कुछ ही कनेक्शन साझा करने देता है — पहला उपलब्धता (availability) और पढ़ने की क्षमता की रक्षा करता है, दूसरा सर्वर को बहुत सारे कनेक्शनों से बचाता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक शिक्षक मुख्य व्हाइटबोर्ड पर लिखते हैं, और एक सहायक हर पंक्ति को एक पल बाद, बड़े हॉल के पीछे लगे दूसरे बोर्ड पर उतार देता है। पीछे बैठे लोग दूसरे बोर्ड से पढ़ सकते हैं, लेकिन लिखते केवल शिक्षक हैं। अगर मुख्य बोर्ड टूट जाए, तो दूसरे बोर्ड पर लगभग सब कुछ पहले से मौजूद है।

ये बोर्ड **primary** और **रेप्लिका (replica)** हैं। **pooler** शिक्षक की मेज़ पर लगी कतार है: सौ विद्यार्थी, लेकिन एक समय में केवल कुछ ही सवालों के जवाब।

यह उदाहरण कहाँ टूटता है: अगर शिक्षक कुछ गलत लिख दें, तो सहायक वह गलती भी उतार देता है — रेप्लिका बैकअप नहीं है।

## यह कौन-सी समस्या हल करता है

एक अकेला डेटाबेस सर्वर विफलता का एकमात्र बिंदु (single point of failure) है, और व्यस्त एप्लिकेशन को उससे ज़्यादा पढ़ने की क्षमता चाहिए जितनी एक सर्वर देता है। primary के विफल होने पर रेप्लिका उसकी जगह ले लेती हैं, और read-only क्वेरी का जवाब देती हैं। इससे अलग, कई एप्लिकेशन इंस्टेंस, जिनमें से हर एक दर्जनों कनेक्शन खोलता है, सर्वर की क्षमता ख़त्म कर सकते हैं; pooler असली कनेक्शनों की संख्या कम रखता है।

## यह कैसे काम करता है

```diagram steps=postgresql/replication-pooling
```

- primary हर बदलाव को अपने **write-ahead log** (WAL) में दर्ज करता है। `pg_basebackup` से बनी कॉपी से शुरू हुई रेप्लिका primary से कनेक्ट होती है और WAL को **stream** करती है, उसे लगातार replay करते हुए।
- `pg_basebackup -R` `standby.signal` और कनेक्शन की सेटिंग लिखता है, इसलिए कॉपी एक **hot standby** के रूप में शुरू होती है: वह read-only क्वेरी स्वीकार करती है।
- PostgreSQL **हर कनेक्शन के लिए एक प्रोसेस** इस्तेमाल करता है। हर निष्क्रिय कनेक्शन की भी कीमत एक प्रोसेस और मेमोरी होती है, और `max_connections` उनकी सीमा तय करता है।
- **PgBouncer** जैसा pooler कई क्लाइंट कनेक्शन स्वीकार करता है और उन्हें सर्वर के कम संख्या वाले कनेक्शन उधार देता है — प्रति सेशन, या केवल एक ट्रांज़ैक्शन की अवधि के लिए।

## ख़ुद करके देखें

> **लोकल लैब** — Docker चाहिए। एक निजी Docker नेटवर्क पर दो इस्तेमाल करके फेंक देने वाले `postgres:16` कंटेनर; आपके कंप्यूटर के पोर्ट पर कुछ भी पब्लिश नहीं होता। पासवर्ड केवल इस पाठ के लिए हैं। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है (एक अस्थायी Docker engine पर)।

### 1. एक primary, और रेप्लिकेशन के लिए एक यूज़र

```bash run
docker network create devforge-pg-repl > /dev/null
docker pull -q postgres:16 > /dev/null  # pull first, so docker run prints no download progress
docker run -d --name devforge-pg-primary --network devforge-pg-repl -e POSTGRES_PASSWORD=lesson-only postgres:16 > /dev/null
for i in $(seq 1 60); do docker exec devforge-pg-primary pg_isready -U postgres -q && break; sleep 1; done
sleep 2
P() { docker exec devforge-pg-primary psql -U postgres -X -A -t "$@"; }
P -q -c "CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD 'replica-lesson-only'"
docker exec devforge-pg-primary sh -c 'echo "host replication replicator all scram-sha-256" >> "$PGDATA/pg_hba.conf"'
P -c "SELECT pg_reload_conf()"
```

```text output
t
```

- `REPLICATION` रोल को WAL stream करने देता है — और कुछ नहीं।
- `pg_hba.conf` तय करता है कि कौन कनेक्ट कर सकता है, और कैसे। नई पंक्ति `replicator` रोल को पासवर्ड के साथ *replication* कनेक्शन बनाने की अनुमति देती है। `pg_reload_conf()` इसे बिना रीस्टार्ट के लागू कर देता है।

### 2. base backup से एक रेप्लिका

```bash run
docker run -d --name devforge-pg-replica --network devforge-pg-repl --user postgres \
  -e PGPASSWORD=replica-lesson-only postgres:16 \
  bash -c 'pg_basebackup -h devforge-pg-primary -U replicator -D /tmp/replica -R -X stream && chmod 700 /tmp/replica && exec postgres -D /tmp/replica' > /dev/null
for i in $(seq 1 60); do docker exec devforge-pg-replica pg_isready -q 2> /dev/null && break; sleep 1; done
R() { docker exec devforge-pg-replica psql -U postgres -X -A -t "$@"; }
echo "replica in recovery (a standby): $(R -c 'SELECT pg_is_in_recovery()')"
echo "primary sees: $(P -c 'SELECT state FROM pg_stat_replication')"
```

```text output
replica in recovery (a standby): t
primary sees: streaming
```

`pg_basebackup` ने चल रहे primary की कॉपी बनाई, `-R` ने कॉपी को standby के रूप में चिह्नित किया, और `postgres` ने उसे शुरू किया। primary का `pg_stat_replication` एक रेप्लिका दिखाता है, जो **streaming** स्थिति में है।

### 3. writes रेप्लिका तक पहुँचते हैं; रेप्लिका writes अस्वीकार करती है

```bash run
P -q -c "CREATE TABLE notices (id serial PRIMARY KEY, body text); INSERT INTO notices (body) VALUES ('Exams start on 12 December')"
for i in $(seq 1 20); do [ -n "$(R -c 'SELECT body FROM notices' 2> /dev/null)" ] && break; sleep 0.5; done
echo "read on the replica: $(R -c 'SELECT body FROM notices')"
R -c "INSERT INTO notices (body) VALUES ('from the replica')" 2>&1 || true
```

```text output
read on the replica: Exams start on 12 December
ERROR:  cannot execute INSERT in a read-only transaction
```

WAL को replay करके टेबल और पंक्ति कुछ ही पलों में रेप्लिका तक पहुँच गईं। वहाँ लिखना अस्वीकार कर दिया जाता है: सभी writes primary पर जाते हैं। एप्लिकेशन writes primary को भेजते हैं और कुछ reads रेप्लिका को भेज सकते हैं — यह याद रखते हुए कि रेप्लिका एक पल पीछे हो सकती है।

### 4. हर कनेक्शन एक प्रोसेस है

```bash run
echo "max_connections: $(P -c 'SHOW max_connections')"
for i in $(seq 1 10); do P -q -c "SELECT pg_sleep(3)" > /dev/null & done
for i in $(seq 1 20); do
  n=$(P -c "SELECT count(*) FROM pg_stat_activity WHERE backend_type = 'client backend' AND query LIKE 'SELECT pg_sleep%'")
  [ "$n" -ge 10 ] && break; sleep 0.2
done
echo "sleeping client connections: at least $n, each served by its own server process (pid)"
P -c "SELECT count(*) = count(DISTINCT pid) AS one_process_each FROM pg_stat_activity WHERE backend_type = 'client backend'"
wait
```

```text output
max_connections: 100
sleeping client connections: at least 10, each served by its own server process (pid)
t
```

दस क्लाइंट, सर्वर पर दस backend प्रोसेस: `pg_stat_activity` में हर क्लाइंट कनेक्शन की अपनी process ID है। 100 के डिफ़ॉल्ट `max_connections` के साथ, कुछ ही एप्लिकेशन इंस्टेंस, जिनमें से हर एक बड़ा connection pool रखता हो, सर्वर की क्षमता ख़त्म कर सकते हैं। PgBouncer जैसा pooler बीच में बैठता है: *transaction pooling* मोड में सर्वर का एक कनेक्शन किसी क्लाइंट को केवल तब तक दिया जाता है जब तक वह एक ट्रांज़ैक्शन चलाता है, इसलिए कई क्लाइंट कुछ ही प्रोसेस साझा करते हैं — लेकिन, जैसा PgBouncer के दस्तावेज़ चेतावनी देते हैं, `SET` और सेशन-स्तर के prepared statements जैसी सेशन सुविधाएँ अलग तरह से व्यवहार करती हैं।

### 5. सफ़ाई करें

```bash run
docker rm -f devforge-pg-primary devforge-pg-replica > /dev/null
docker network rm devforge-pg-repl > /dev/null && echo "removed"
```

```text output
removed
```

## आम गलतियाँ

- **रेप्लिका को बैकअप मान लेना।** गलतियाँ कुछ ही पलों में रेप्लिकेट हो जाती हैं; बैकअप रखें और रीस्टोर टेस्ट करें (*बैकअप, रीस्टोर और माइग्रेशन* देखें)।
- **अपना ही लिखा हुआ रेप्लिका से पढ़ना।** यूज़र एक बदलाव सहेजता है और तुरंत एक ऐसी रेप्लिका से पढ़ता है जिसने उसे अभी replay नहीं किया है। जब ताज़ा डेटा मायने रखता हो, तो primary से पढ़ें।
- **हर इंस्टेंस में असीमित connection pools।** दस इंस्टेंस × 50 कनेक्शन पहले ही डिफ़ॉल्ट सीमा से ज़्यादा हैं; pools का आकार सर्वर की सीमा से शुरू करके तय करें, या एक pooler जोड़ें।
- **सेशन सुविधाओं के साथ transaction pooling इस्तेमाल करना।** `SET`, advisory locks और सेशन-स्तर के prepared statements क्लाइंटों के बीच लीक हो सकते हैं; अपने ड्राइवर के लिए pooler के दस्तावेज़ देखें।

## असली सिस्टम में यह कहाँ आता है

**Kubernetes** operators और managed सर्विसें (Amazon RDS, Cloud SQL) रेप्लिका और failover को स्वचालित करती हैं; **Prometheus** replication lag और कनेक्शनों की गिनती पर नज़र रखता है; और **Redis** कैश रेप्लिका की ज़रूरत पड़ने से पहले ही डेटाबेस से पढ़ने का बोझ हटा लेते हैं।
