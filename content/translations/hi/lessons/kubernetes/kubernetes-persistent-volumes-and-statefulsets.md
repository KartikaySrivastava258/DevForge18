---
lesson: kubernetes-persistent-volumes-and-statefulsets
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: Persistent volume और StatefulSet
learning_objectives:
  - PersistentVolumeClaim से स्टोरेज का अनुरोध करें, और dynamic provisioning, binding modes और reclaim policies को समझाएँ।
  - दिखाएँ कि किसी claim पर रखा डेटा उसे इस्तेमाल करने वाले Pod के बाद भी बना रहता है — और Delete policy वाला claim हटाने पर मिट जाता है।
  - एक StatefulSet चलाएँ और उसके स्थिर Pod नाम, हर Pod के अपने वॉल्यूम और हर Pod के अपने DNS नाम दिखाएँ।
  - समझाएँ कि StatefulSet हटाने पर उसके वॉल्यूम क्यों बचे रहते हैं।
self_check:
  - id: pending-claim
    prompt: एक नया claim Pending रहता है, और उसकी StorageClass WaitForFirstConsumer इस्तेमाल करती है। क्या कुछ खराब है?
    options:
      - { id: a, text: "हाँ, provisioner विफल हो गया" }
      - { id: b, text: "नहीं — वॉल्यूम तभी बनाया जाता है जब claim इस्तेमाल करने वाला कोई Pod शेड्यूल हो जाए, ताकि उसे वहीं (उसी नोड या zone पर) बनाया जा सके जहाँ वह Pod चलता है" }
      - { id: c, text: "हाँ, claim बहुत छोटा है" }
    explanation: लैब दिखाती है कि writer Pod शुरू होने तक claim Pending रहता है, फिर Bound हो जाता है। अगर किसी Pod के इस्तेमाल करने के बाद भी वह Pending रहे, तो Pod के events देखें।
  - id: reclaim
    prompt: एक claim को reclaimPolicy Delete वाली StorageClass ने प्रोविज़न किया था। आप claim हटा देते हैं। डेटा का क्या होता है?
    options:
      - { id: a, text: "ज़रूरत पड़ने के लिए उसे रखा जाता है" }
      - { id: b, text: "PersistentVolume और उसके पीछे का स्टोरेज हटा दिए जाते हैं — डेटा चला गया" }
      - { id: c, text: "वह किसी दूसरे claim में चला जाता है" }
    explanation: अपने-आप (dynamically) प्रोविज़न किए गए वॉल्यूम के लिए Delete आमतौर पर डिफ़ॉल्ट होता है। जो डेटा खोया नहीं जा सकता, उसके लिए Retain वाली class इस्तेमाल करें, बैकअप लें, और claims को लापरवाही से हटाए जाने से बचाएँ।
  - id: statefulset
    prompt: किसी StatefulSet का Pod db-0 हटा दिया जाता है। क्या वापस आता है?
    options:
      - { id: a, text: "किसी बेतरतीब नाम और खाली वॉल्यूम वाला एक Pod" }
      - { id: b, text: "फिर से db-0 नाम का एक Pod, उसी claim data-db-0 से जुड़ा, उसी DNS नाम db-0.db के साथ" }
      - { id: c, text: "कुछ नहीं, जब तक आप उसे फिर से न बनाएँ" }
    explanation: डेटाबेस और clustered सिस्टम को ठीक यही स्थिर पहचान चाहिए — हर सदस्य अपना नाम और अपना डेटा बनाए रखता है।
---

## एक वाक्य में मूल विचार

Pod फेंके जा सकने वाले होते हैं, इसलिए डेटा ऐसे **वॉल्यूम** में रहता है जिन पर Pod *दावा* (claim) करते हैं: **PersistentVolumeClaim** स्टोरेज माँगता है, **StorageClass** उसे प्रोविज़न करती है, और **StatefulSet** हर प्रतिकृति (replica) को उसका अपना claim और एक ऐसा नाम देता है जो रीस्टार्ट के बाद भी बना रहता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

विद्यार्थी हर साल बदलते हैं, लेकिन स्कूल के लॉकर वहीं रहते हैं। एक विद्यार्थी एक फ़ॉर्म भरता है ("एक लॉकर, छोटा") — यह **claim** है — और केयरटेकर लॉकर तभी देता है जब विद्यार्थी सचमुच आ जाता है (**WaitForFirstConsumer**)। जब कोई विद्यार्थी चला जाता है, तो उसका सामान लॉकर में ही रहता है, उसके लिए जिसके पास अगली बार वह claim हो। ऐसी टीम में, जहाँ हर सदस्य की भूमिका मायने रखती है — गोलकीपर, कप्तान — खिलाड़ी बदल जाने पर भी *पदों* के लॉकर बने रहते हैं (**StatefulSet**)।

यह उदाहरण कहाँ टूटता है: आम "Delete" policy में फ़ॉर्म वापस करते ही लॉकर हमेशा के लिए ख़ाली हो जाता है।

## यह कौन-सी समस्या हल करता है

कंटेनर के अपने फ़ाइल सिस्टम में रखी हर चीज़ Pod बदले जाने पर गायब हो जाती है — और Kubernetes लगातार Pod बदलता रहता है (अपडेट, नोड की विफलता, दोबारा शेड्यूलिंग)। डेटाबेस, queues और फ़ाइल अपलोड को ऐसा स्टोरेज चाहिए जो Pod के बाद भी बना रहे, जहाँ संभव हो वहाँ नए नोड पर उनके साथ जाए, और — प्रतिकृति वाले सिस्टम में — किसी एक खास सदस्य का हो।

## यह कैसे काम करता है

```diagram steps=kubernetes/storage
```

- **PersistentVolumeClaim** (PVC) एक आकार और एक access mode (`ReadWriteOnce`: एक समय में एक नोड) का अनुरोध करता है। **StorageClass** एक मेल खाता **PersistentVolume** (PV) *अपने-आप प्रोविज़न* (dynamically provision) करती है — production में किसी क्लाउड डिस्क पर, kind में एक लोकल डायरेक्टरी में।
- `volumeBindingMode: WaitForFirstConsumer` प्रोविज़निंग को तब तक टालता है जब तक claim इस्तेमाल करने वाला कोई Pod शेड्यूल न हो जाए। `reclaimPolicy: Delete`, claim हटाए जाने पर PV और उसका स्टोरेज हटा देता है।
- **StatefulSet** Pod `db-0`, `db-1`… क्रम से बनाता है। `volumeClaimTemplates` हर एक को उसका अपना claim (`data-db-0` …) देते हैं, और एक headless Service हर एक को एक DNS नाम (`db-0.db.<namespace>.svc.cluster.local`) देती है।
- StatefulSet को हटाने या scale down करने से उसके claims **नहीं** हटते — डेटा की सुरक्षा पहले।

## ख़ुद करके देखें

> **लोकल लैब** — *Deployment, Pod और self-healing* पाठ के kind क्लस्टर `devforge` और उसके `web` Deployment पर चलती है। उसके बाद के पाठ अपने अंत में यह क्लस्टर हटा देते हैं, इसलिए अगर `kind get clusters` में `devforge` न दिखे, तो पहले उस पाठ के चरण दोहराएँ (क्लस्टर बनाएँ, फिर `web` बनाएँ और स्केल करें); DevForge के टेस्ट भी यह पाठ चलाने से पहले यही करते हैं। यहाँ की हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है; आख़िरी चरण क्लस्टर हटा देता है।

### 1. क्लस्टर की storage class, और एक claim

```bash run
kubectl get storageclass -o custom-columns=NAME:.metadata.name,PROVISIONER:.provisioner,BINDING:.volumeBindingMode,RECLAIM:.reclaimPolicy
kubectl create namespace storage-lab
cat > pvc.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: notes
  namespace: storage-lab
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 64Mi
EOF
kubectl apply -f pvc.yaml
sleep 2
kubectl -n storage-lab get pvc notes -o jsonpath='claim: {.status.phase}{"\n"}'
```

```text output
NAME       PROVISIONER             BINDING                RECLAIM
standard   rancher.io/local-path   WaitForFirstConsumer   Delete
namespace/storage-lab created
persistentvolumeclaim/notes created
claim: Pending
```

claim जान-बूझकर `Pending` है: `WaitForFirstConsumer` के साथ, जब तक किसी Pod को इसकी ज़रूरत न हो, कुछ भी प्रोविज़न नहीं होता।

### 2. डेटा जो अपने Pod के बाद भी बचा रहता है

```bash run
n="-n storage-lab"
cat > writer.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: writer
  namespace: storage-lab
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "echo \"lecture notes, written by Pod $(cat /proc/sys/kernel/random/uuid | cut -c1-4)\" >> /data/notes.txt && sleep 3600"]
      volumeMounts:
        - { name: notes, mountPath: /data }
  volumes:
    - name: notes
      persistentVolumeClaim: { claimName: notes }
EOF
kubectl apply -f writer.yaml > /dev/null
kubectl $n wait --for=condition=Ready pod/writer --timeout=180s > /dev/null
kubectl $n get pvc notes -o jsonpath='claim: {.status.phase}{"\n"}'
kubectl $n delete pod writer --wait > /dev/null
kubectl apply -f writer.yaml > /dev/null
kubectl $n wait --for=condition=Ready pod/writer --timeout=180s > /dev/null
kubectl $n exec writer -- wc -l /data/notes.txt
```

```text output
claim: Bound
2 /data/notes.txt
```

पहला Pod शुरू होते ही claim bind हो गया। उस Pod ने एक पंक्ति लिखी और हटा दिया गया; उसी claim वाले एक नए Pod को वह पंक्ति मिली और उसने अपनी पंक्ति जोड़ी — दो पंक्तियाँ, दो Pod, एक वॉल्यूम।

### 3. claim हटाने से डेटा मिट जाता है

```bash run
pv=$(kubectl $n get pvc notes -o jsonpath='{.spec.volumeName}')
kubectl $n delete pod writer --wait > /dev/null
kubectl $n delete pvc notes --wait > /dev/null
for i in $(seq 1 30); do kubectl get pv "$pv" > /dev/null 2>&1 || break; sleep 1; done
kubectl get pv "$pv" > /dev/null 2>&1 && echo "volume still exists" || echo "volume deleted with its claim"
```

```text output
volume deleted with its claim
```

`reclaimPolicy: Delete` के साथ PersistentVolume — और उसके पीछे की डायरेक्टरी — claim के साथ ही चले गए। जो डेटा खोया नहीं जा सकता, उसके लिए `Retain` वाली class इस्तेमाल करें, और हर हाल में बैकअप लें।

### 4. एक StatefulSet: स्थिर नाम और हर Pod का एक वॉल्यूम

```bash run
cat > statefulset.yaml <<'EOF'
apiVersion: v1
kind: Service
metadata:
  name: db
  namespace: storage-lab
spec:
  clusterIP: None          # headless: DNS names for each Pod, no load balancing
  selector: { app: db }
  ports: [{ port: 80 }]
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: db
  namespace: storage-lab
spec:
  serviceName: db
  replicas: 2
  selector:
    matchLabels: { app: db }
  template:
    metadata:
      labels: { app: db }
    spec:
      containers:
        - name: db
          image: busybox:1.37
          # Write an identity file only once: a restarted Pod must find its own, not a new one.
          command: ["sh", "-c", "[ -f /data/id ] || echo \"created by $(hostname)\" > /data/id; sleep 3600"]
          volumeMounts:
            - { name: data, mountPath: /data }
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: [ReadWriteOnce]
        resources:
          requests:
            storage: 64Mi
EOF
kubectl apply -f statefulset.yaml
kubectl $n rollout status statefulset/db --timeout=240s > /dev/null
kubectl $n get pods -l app=db -o custom-columns=POD:.metadata.name --no-headers
kubectl $n get pvc -o custom-columns=CLAIM:.metadata.name,STATUS:.status.phase --no-headers
```

```text output
service/db created
statefulset.apps/db created
db-0
db-1
data-db-0   Bound
data-db-1   Bound
```

बेतरतीब suffix के बजाय क्रम वाले नाम, और हर Pod का एक claim, जिसका नाम उसी Pod पर रखा गया है।

### 5. db-0 अपनी ही पहचान के साथ वापस आता है

```bash run
kubectl $n delete pod db-0 --wait > /dev/null
kubectl $n wait --for=condition=Ready pod/db-0 --timeout=180s > /dev/null
for p in db-0 db-1; do echo "$p reads: $(kubectl $n exec $p -- cat /data/id)"; done
kubectl $n exec db-1 -- nslookup db-0.db.storage-lab.svc.cluster.local > /dev/null && echo "db-1 can reach db-0 by name"
```

```text output
db-0 reads: created by db-0
db-1 reads: created by db-1
db-1 can reach db-0 by name
```

प्रतिस्थापन `db-0` को वही नाम और वही claim (`data-db-0`) मिला, इसलिए उसे नई identity फ़ाइल बनाने के बजाय वह फ़ाइल मिल गई जो उसके पहले वाले Pod ने लिखी थी। उस तक फिर से `db-0.db` से पहुँचा जा सकता है — किसी डेटाबेस प्रतिकृति को अपने क्लस्टर में फिर से शामिल होने के लिए यही चाहिए।

### 6. StatefulSet हटाने पर डेटा बचा रहता है

```bash run
kubectl $n delete statefulset db --wait > /dev/null
kubectl $n get pvc -o custom-columns=CLAIM:.metadata.name,STATUS:.status.phase --no-headers
```

```text output
data-db-0   Bound
data-db-1   Bound
```

Pod चले गए; claims बचे हैं, इसलिए StatefulSet को फिर से बनाने पर वही डेटा फिर से जुड़ जाएगा। उन्हें हटाना एक अलग, सोच-समझकर उठाया जाने वाला कदम है।

### 7. सफ़ाई करें

```bash run
kind delete cluster --name devforge
```

## आम गलतियाँ

- **डेटाबेस को एक साझा claim वाले Deployment के रूप में चलाना।** तब प्रतिकृतियाँ एक ही `ReadWriteOnce` वॉल्यूम के लिए आपस में खींचतान करती हैं। StatefulSet (या managed डेटाबेस) इस्तेमाल करें।
- **नोड के लोकल स्टोरेज पर भरोसा करना।** kind के local-path वॉल्यूम एक नोड पर रहते हैं; अगर वह नोड ख़त्म हो जाए, तो डेटा भी ख़त्म। production में नेटवर्क या क्लाउड डिस्क इस्तेमाल होती हैं — और बैकअप भी।
- **"सफ़ाई के लिए" namespace हटाना।** इससे उसके अंदर के claims हट जाते हैं, और `Delete` के साथ डेटा भी।
- **यह उम्मीद करना कि स्टोरेज अपने-आप बढ़ेगा।** claim का आकार तय रहता है, जब तक StorageClass विस्तार (expansion) की अनुमति न दे।
- **यह मान लेना कि StatefulSet किसी एप्लिकेशन को clustered बना देता है।** यह स्थिर नाम और स्टोरेज देता है; सदस्यों के बीच replication एप्लिकेशन का काम है।

## असली सिस्टम में यह कहाँ आता है

टीमें अक्सर **PostgreSQL**, **Redis** और **Kafka** को Kubernetes में StatefulSet के साथ चलाती हैं — आमतौर पर किसी operator के ज़रिए, जो replication, failover और बैकअप संभालता है — या डेटाबेस को managed सेवाओं के रूप में क्लस्टर के बाहर रखती हैं। क्लाउड डिस्क की StorageClasses आमतौर पर **Terraform** बनाता है, और वॉल्यूम भरने से पहले **Prometheus** चेतावनी देता है।
