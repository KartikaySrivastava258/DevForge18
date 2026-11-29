---
lesson: redis-persistence-and-replication
track: redis
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: Persistence और replication
learning_objectives:
  - दिखाएँ कि बिना persistence वाला Redis रीस्टार्ट के बाद खाली शुरू होता है, और AOF वाला Redis अपना डेटा बनाए रखता है।
  - RDB स्नैपशॉट और append-only file की तुलना करें, जिसमें यह भी शामिल है कि हर एक में कितना डेटा खो सकता है।
  - एक replica चलाएँ, primary पर लिखें, replica पर पढ़ें, और asynchronous replication और WAIT को समझाएँ।
self_check:
  - id: everysec
    prompt: Redis appendonly yes और डिफ़ॉल्ट appendfsync everysec के साथ चल रहा है। मशीन की बिजली चली जाती है। मोटे तौर पर कितना ऐसा डेटा खो सकता है जिसकी पुष्टि हो चुकी थी?
    options:
      - { id: a, text: "बिल्कुल नहीं" }
      - { id: b, text: "लगभग आख़िरी एक सेकंड के writes" }
      - { id: c, text: "आख़िरी RDB स्नैपशॉट के बाद का सब कुछ" }
    explanation: Redis के दस्तावेज़ कहते हैं कि हर सेकंड fsync के साथ किसी आपदा में आप एक सेकंड का डेटा खो सकते हैं। appendfsync always कम डेटा खोता है, लेकिन धीमा है।
  - id: async
    prompt: एक क्लाइंट primary पर लिखता है और उसे OK मिलता है; एक क्षण बाद primary क्रैश हो जाता है। क्या वह write निश्चित रूप से replica पर है?
    options:
      - { id: a, text: "हाँ, OK का मतलब है कि उसकी प्रति बन गई" }
      - { id: b, text: "नहीं: replication डिफ़ॉल्ट रूप से asynchronous है, इसलिए हो सकता है कि write अभी replica तक न पहुँचा हो; WAIT पुष्टियाँ माँग सकता है, लेकिन तब भी Redis strongly consistent नहीं है" }
      - { id: c, text: "केवल तब, जब replica read-only हो" }
    explanation: दस्तावेज़ asynchronous replication को डिफ़ॉल्ट बताते हैं और चेतावनी देते हैं कि failover के दौरान पुष्टि हो चुके writes फिर भी खो सकते हैं, WAIT के साथ भी।
  - id: not-backup
    prompt: कोई primary पर FLUSHALL चला देता है। क्या replica डेटा बचा लेता है?
    options:
      - { id: a, text: "हाँ" }
      - { id: b, text: "नहीं: replica हर write की नकल करता है, FLUSHALL की भी — गलतियों के लिए बैकअप रखें (उदाहरण के लिए RDB फ़ाइलों की प्रतियाँ)" }
      - { id: c, text: "केवल AOF के साथ" }
    explanation: Replication किसी सर्वर के खो जाने से बचाता है, डेटा नष्ट करने वाली कमांड से नहीं।
---

## एक वाक्य में मूल विचार

Redis डेटा को मेमोरी में रखता है, इसलिए **persistence** (RDB स्नैपशॉट या append-only file) तय करती है कि रीस्टार्ट के बाद क्या बचेगा, और **replication** किसी दूसरे सर्वर पर एक read-only प्रति रखता है — asynchronous ढंग से, इसलिए क्रैश होने पर सबसे हाल के writes फिर भी खो सकते हैं।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

आप अपना होमवर्क एक व्हाइटबोर्ड (मेमोरी) पर करते हैं। हर घंटे एक फ़ोटो लेना **RDB स्नैपशॉट** है; लिखते-लिखते हर पंक्ति एक कॉपी में उतारते जाना **AOF** है। आपका एक दोस्त जो आपके बोर्ड को, आपसे एक पल पीछे रहते हुए, अपने बोर्ड पर उतारता जाता है, वह **replica** है।

इस उदाहरण की सीमा: अगर आप गलती से बोर्ड मिटा दें, तो आपका दोस्त भी अपना बोर्ड मिटा देता है — प्रतियाँ बैकअप नहीं होतीं।

## यह कौन-सी समस्या हल करता है

कैश रीस्टार्ट के बाद खाली शुरू हो सकता है; सेशन स्टोर, rate limiter या जॉब कतार आमतौर पर ऐसा नहीं कर सकते। और अकेला सर्वर विफलता का इकलौता बिंदु (single point of failure) होता है। Persistence और replication की सेटिंग्स चुनना यह चुनना है कि आप कितना डेटा खो सकते हैं, और कितनी जल्दी उबर सकते हैं।

## यह कैसे काम करता है

```diagram steps=redis/persistence-replication
```

- **RDB**: किसी एक क्षण का स्नैपशॉट, जो तय अंतरालों पर (`save` नियम) या `BGSAVE` पर `dump.rdb` में लिखा जाता है। छोटा होता है और जल्दी लोड होता है; आख़िरी स्नैपशॉट के बाद के बदलाव खो देता है।
- **AOF**: हर write एक लॉग के अंत में जोड़ा जाता है और शुरू होते समय दोबारा चलाया (replay किया) जाता है। `appendfsync everysec` (डिफ़ॉल्ट) के साथ क्रैश होने पर आप लगभग एक सेकंड के writes खो सकते हैं।
- **Replication**: `replicaof host port` किसी सर्वर से दूसरे सर्वर के डेटा की प्रति बनवाता है। Replicas डिफ़ॉल्ट रूप से read-only होते हैं, और replication **asynchronous** होता है; `WAIT n timeout` क्लाइंट को तब तक रुकवाता है जब तक `n` replicas उसके writes की पुष्टि न कर दें।

## ख़ुद करके देखें

> **लोकल लैब** — Docker चाहिए। एक निजी नेटवर्क पर तीन अस्थायी `redis:7` कंटेनर; आपके कंप्यूटर के किसी भी पोर्ट पर कुछ भी पब्लिश नहीं होता। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है (एक अस्थायी Docker engine पर)।

### 1. दो सर्वर: बिना persistence वाला, और AOF वाला

```bash run
docker network create devforge-redis-net > /dev/null
docker pull -q redis:7 > /dev/null  # pull first, so docker run prints no download progress
docker run -d --name devforge-redis-volatile --network devforge-redis-net redis:7 redis-server --save "" --appendonly no > /dev/null
docker run -d --name devforge-redis-durable --network devforge-redis-net redis:7 redis-server --appendonly yes > /dev/null
for c in volatile durable; do for i in $(seq 1 30); do docker exec "devforge-redis-$c" redis-cli PING > /dev/null 2>&1 && break; sleep 0.5; done; done
V() { docker exec devforge-redis-volatile redis-cli "$@"; }
D() { docker exec devforge-redis-durable redis-cli "$@"; }
V SET session:asha "signed in"
D SET session:asha "signed in"
```

```text output
OK
OK
```

`--save ""` RDB स्नैपशॉट बंद करता है और `--appendonly no` AOF को बंद रखता है: यह सर्वर डेटा केवल मेमोरी में रखता है। दूसरा सर्वर हर बदलाव को एक append-only file में लिखता है।

### 2. दोनों को रीस्टार्ट करें

```bash run
docker restart devforge-redis-volatile devforge-redis-durable > /dev/null
for c in volatile durable; do for i in $(seq 1 30); do docker exec "devforge-redis-$c" redis-cli PING > /dev/null 2>&1 && break; sleep 0.5; done; done
echo "volatile after restart: '$(V GET session:asha)'"
echo "durable after restart:  '$(D GET session:asha)'"
echo "durable fsync policy:   $(D CONFIG GET appendfsync | tail -n 1)"
docker exec devforge-redis-durable ls /data/appendonlydir
```

```text output
volatile after restart: ''
durable after restart:  'signed in'
durable fsync policy:   everysec
appendonly.aof.1.base.rdb
appendonly.aof.1.incr.aof
appendonly.aof.manifest
```

- Volatile सर्वर खाली होकर लौटा — केवल कैश के लिए ठीक, सेशन के लिए विनाशकारी।
- Durable सर्वर ने अपना लॉग दोबारा चलाया। Redis 7, AOF को एक *base* फ़ाइल और *incremental* फ़ाइलों के रूप में रखता है, जिनकी सूची एक manifest में होती है।
- `everysec`: लॉग हर सेकंड डिस्क पर flush होता है, इसलिए बिजली जाने पर लगभग एक सेकंड के writes खो सकते हैं।

### 3. एक replica

```bash run
docker run -d --name devforge-redis-replica --network devforge-redis-net redis:7 redis-server --replicaof devforge-redis-durable 6379 > /dev/null
R() { docker exec devforge-redis-replica redis-cli "$@"; }
for i in $(seq 1 60); do R INFO replication 2> /dev/null | grep 'master_link_status:up' > /dev/null && break; sleep 0.5; done
D SET exam:DB201 "12 December" > /dev/null
echo "replicas that acknowledged: $(D WAIT 1 2000)"
echo "read on the replica: $(R GET exam:DB201)"
R SET exam:DB201 "13 December" || true
echo "primary's view: $(D INFO replication | grep -E '^(role|connected_slaves):' | tr -d '\r' | tr '\n' ' ')"
```

```text output
replicas that acknowledged: 1
read on the replica: 12 December
READONLY You can't write against a read only replica.

primary's view: role:master connected_slaves:1
```

- Replica कनेक्ट हुआ, उसने डेटा की प्रति बनाई, और तब से उसे हर write मिलता है।
- `WAIT 1 2000` ने तब तक इंतज़ार किया (अधिक-से-अधिक 2000 ms) जब तक एक replica ने write की पुष्टि नहीं कर दी — यह ज़रूरी writes के लिए उपयोगी है, हालाँकि दस्तावेज़ साफ़ कहते हैं कि इससे Redis strongly consistent नहीं बनता।
- Replica पर लिखना अस्वीकार कर दिया जाता है: replicas डिफ़ॉल्ट रूप से read-only होते हैं। (Redis कुछ आउटपुट में अब भी पुराने शब्द *master* और *slave* इस्तेमाल करता है।)

### 4. सफ़ाई करें

```bash run
docker rm -f devforge-redis-volatile devforge-redis-durable devforge-redis-replica > /dev/null
docker network rm devforge-redis-net > /dev/null && echo "removed"
```

```text output
removed
```

## आम गलतियाँ

- **Redis को डिफ़ॉल्ट रूप से टिकाऊ (durable) मान लेना।** जिस भी चीज़ को खोना आप सह नहीं सकते, उसके लिए `save` और `appendonly` जाँचें।
- **"सुरक्षित रहने के लिए" appendfsync always।** यह हर कमांड पर डिस्क पर लिखता है और बहुत धीमा है; `everysec` आम समझौता है।
- **अपना ही लिखा हुआ replica से पढ़ना।** Asynchronous replication का मतलब है कि replica थोड़ा पीछे हो सकता है।
- **बैकअप की जगह replication।** RDB फ़ाइलों को एक तय समय-सारणी पर कहीं और कॉपी करें; गलतियाँ मिलीसेकंडों में replicate हो जाती हैं।

## असली सिस्टम में यह कहाँ आता है

कैश अक्सर बिना persistence के चलते हैं; सेशन स्टोर और कतारें AOF के साथ एक replica इस्तेमाल करते हैं, और primary के विफल होने पर **Kubernetes** operators या Redis Sentinel किसी replica को primary बना देते हैं (promote करते हैं)। **Prometheus** replication lag और विफल background saves पर अलर्ट देता है — ये वही विचार हैं जो **PostgreSQL** के replication में हैं, बस अलग trade-offs के साथ।
