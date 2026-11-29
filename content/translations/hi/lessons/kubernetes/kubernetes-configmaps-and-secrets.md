---
lesson: kubernetes-configmaps-and-secrets
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: ConfigMap और Secret
learning_objectives:
  - ConfigMap की मदद से कॉन्फ़िगरेशन को इमेज से बाहर रखें, और उसे कंटेनर तक environment variable और फ़ाइलों, दोनों रूपों में पहुँचाएँ।
  - पासवर्ड को Secret में रखें, और समझाएँ कि base64 एन्क्रिप्शन क्यों नहीं है और असल में Secret की सुरक्षा कौन करता है।
  - दिखाएँ कि ConfigMap बदलने के बाद माउंट की गई फ़ाइलें अपडेट हो जाती हैं, लेकिन environment variable नहीं, और बदलाव लेने के लिए Pod को रोल करें।
  - immutable ConfigMap से अनजाने बदलावों को रोकें।
self_check:
  - id: base64
    prompt: kubectl get secret, password को bGVzc29uLW9ubHktcHc= के रूप में दिखाता है। क्या पासवर्ड सुरक्षित है?
    options:
      - { id: a, text: "हाँ, यह एन्क्रिप्ट किया हुआ है" }
      - { id: b, text: "नहीं — base64 एक एन्कोडिंग है जिसे कोई भी उलट सकता है; Secret की सुरक्षा इस बात से होती है कि उसे कौन पढ़ सकता है (RBAC) और etcd में encryption at rest से, जिसे कॉन्फ़िगर करना पड़ता है" }
      - { id: c, text: "हाँ, केवल क्लस्टर ही इसे डिकोड कर सकता है" }
    explanation: लैब इसे base64 -d से डिकोड करती है। सीमित करें कि कौन Secret को get कर सकता है, और encryption at rest चालू करें या किसी बाहरी secret store का इस्तेमाल करें।
  - id: env-vs-volume
    prompt: आप एक ConfigMap बदलते हैं। एक चलता हुआ Pod एक key को environment variable के रूप में और दूसरी को माउंट की गई फ़ाइल से पढ़ता है। एक-दो मिनट बाद उसे क्या दिखता है?
    options:
      - { id: a, text: "दोनों नए मान" }
      - { id: b, text: "फ़ाइल की नई सामग्री, लेकिन पुराना environment variable — environment variable कंटेनर शुरू होते समय सेट होते हैं" }
      - { id: c, text: "क्लस्टर रीस्टार्ट होने तक दोनों में से कुछ नहीं बदलता" }
    explanation: kubelet माउंट किए गए ConfigMap को समय-समय पर ताज़ा करता है। environment variable के लिए नए Pod चाहिए, उदाहरण के लिए Deployment के लिए kubectl rollout restart।
  - id: immutable
    prompt: किसी ConfigMap को immutable क्यों चिह्नित करें?
    options:
      - { id: a, text: "इससे डेटा छिप जाता है" }
      - { id: b, text: "यह चलते हुए एप्लिकेशनों को अनजाने बदलावों से बचाता है, और kubelet को अपडेट के लिए उस पर नज़र नहीं रखनी पड़ती; उसे बदलने के लिए आप एक नया ConfigMap बनाते हैं और Pod को उस पर रोल करते हैं" }
      - { id: c, text: "इससे ConfigMap छोटा हो जाता है" }
    explanation: लैब का patch "field is immutable when `immutable` is set" के साथ अस्वीकार कर दिया जाता है। वर्ज़न वाले नाम (exam-dates-v2) rollout और rollback को स्पष्ट बनाते हैं।
---

## एक वाक्य में मूल विचार

एक इमेज बनाएँ और उसे हर environment के लिए अलग से कॉन्फ़िगर करें: **ConfigMap** सेटिंग रखते हैं और **Secret** क्रेडेंशियल रखते हैं, और Kubernetes उन्हें कंटेनरों तक **environment variable** या **फ़ाइलों** के रूप में पहुँचाता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक स्कूल हर कक्षा में एक ही टाइमटेबल ऐप इस्तेमाल करता है। ऐप हर जगह एक जैसा है; हर शिक्षक की मेज़ पर रखा एक कार्ड बताता है कि कौन-सा कमरा, कौन-सी कक्षा और पाठ किस समय शुरू होते हैं (**ConfigMap**)। परीक्षा वाली अलमारी की चाबी एक छोटे ताले वाले डिब्बे में रखी जाती है, कार्ड पर नहीं लिखी जाती (**Secret**)।

यह उदाहरण कहाँ टूटता है: Kubernetes का Secret उतना ही "बंद" है जितना क्लस्टर उसे बनाता है — डिफ़ॉल्ट रूप से उसका डिब्बा बस काग़ज़ में लिपटा होता है (base64)।

## यह कौन-सी समस्या हल करता है

इमेज में पहले से डाली गई सेटिंग हर बदलाव पर दोबारा बिल्ड करने और हर environment के लिए अलग इमेज बनाने को मजबूर करती हैं — और इमेज में रखे पासवर्ड उन सभी तक पहुँच जाते हैं जो उसे pull कर सकते हैं (जैसा Docker सुरक्षा वाले पाठ ने दिखाया था)। कॉन्फ़िगरेशन को क्लस्टर में रखने से वही जाँची हुई इमेज development, staging और production में चल सकती है, और secrets अलग से संभाले जाते हैं और उन तक पहुँच नियंत्रित रहती है।

## यह कैसे काम करता है

```diagram steps=kubernetes/config-secrets
```

- **ConfigMap** key–value जोड़ों का एक समूह है (values पूरी फ़ाइलें भी हो सकती हैं)। **Secret** का ढाँचा वैसा ही है, पर वह गोपनीय डेटा के लिए है, और उसकी values base64 में एन्कोड करके रखी जाती हैं।
- कंटेनर किसी key को **environment variable** के रूप में पढ़ सकता है (`configMapKeyRef`, `secretKeyRef`) या keys को किसी वॉल्यूम में **फ़ाइलों** के रूप में माउंट कर सकता है।
- माउंट की गई फ़ाइलों को kubelet किसी बदलाव के कुछ समय बाद ताज़ा करता है (उसकी sync period और एक cache delay तक)। environment variable कंटेनर शुरू होते समय तय हो जाते हैं।
- Secret **डिफ़ॉल्ट रूप से etcd में बिना एन्क्रिप्शन के** संग्रहीत होते हैं। उनकी सुरक्षा RBAC (कौन उन्हें पढ़ सकता है), encryption at rest (जिसे क्लस्टर एडमिन कॉन्फ़िगर करता है), और Pod को केवल वही Secret देने से होती है जिनकी उन्हें ज़रूरत है।

## ख़ुद करके देखें

> **लोकल लैब** — *Deployment, Pod और self-healing* पाठ के kind क्लस्टर `devforge` और उसके `web` Deployment पर चलती है। उसके बाद के पाठ अपने अंत में यह क्लस्टर हटा देते हैं, इसलिए अगर `kind get clusters` में `devforge` न दिखे, तो पहले उस पाठ के चरण दोहराएँ (क्लस्टर बनाएँ, फिर `web` बनाएँ और स्केल करें); DevForge के टेस्ट भी यह पाठ चलाने से पहले यही करते हैं। पासवर्ड केवल इस पाठ के लिए है। यहाँ की हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है; आख़िरी चरण क्लस्टर हटा देता है।

### 1. एक ConfigMap और एक Secret

```bash run
kubectl create namespace config-lab
n="-n config-lab"
printf 'opening_hour=9\nmax_loans=3\n' > settings.ini
kubectl $n create configmap library-config --from-literal=GREETING="Welcome to the library" --from-file=settings.ini
kubectl $n create secret generic db-credentials --from-literal=password=lesson-only-pw
```

```text output
namespace/config-lab created
configmap/library-config created
secret/db-credentials created
```

`--from-file=settings.ini` पूरी फ़ाइल को `settings.ini` key के नीचे संग्रहीत करता है। अब Secret को उसी तरह देखें, जैसे उसे पढ़ने की अनुमति वाला कोई भी व्यक्ति देख सकता है:

```bash run
kubectl $n get secret db-credentials -o jsonpath='{.data.password}'; echo
kubectl $n get secret db-credentials -o jsonpath='{.data.password}' | base64 -d; echo
```

```text output
bGVzc29uLW9ubHktcHc=
lesson-only-pw
```

Base64 एक एन्कोडिंग है, एन्क्रिप्शन नहीं — एक कमांड उसे उलट देती है। पहली कमांड कौन चला भी सकता है, यह access control तय करता है।

### 2. एक Pod जो दोनों का इस्तेमाल करता है, variable और फ़ाइल के रूप में

```bash run
cat > pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: library-app
  namespace: config-lab
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "sleep 3600"]
      env:
        - name: GREETING
          valueFrom:
            configMapKeyRef: { name: library-config, key: GREETING }
        - name: DB_PASSWORD
          valueFrom:
            secretKeyRef: { name: db-credentials, key: password }
      volumeMounts:
        - { name: config, mountPath: /etc/library, readOnly: true }
        - { name: secrets, mountPath: /etc/secrets, readOnly: true }
  volumes:
    - name: config
      configMap: { name: library-config, items: [{ key: settings.ini, path: settings.ini }] }
    - name: secrets
      secret: { secretName: db-credentials, defaultMode: 0400 }
EOF
kubectl apply -f pod.yaml
kubectl $n wait --for=condition=Ready pod/library-app --timeout=180s
kubectl $n exec library-app -- sh -c 'echo "GREETING=$GREETING"; echo "password length: ${#DB_PASSWORD}"; cat /etc/library/settings.ini; stat -L -c "%a %n" /etc/secrets/password'
```

```text output
pod/library-app created
pod/library-app condition met
GREETING=Welcome to the library
password length: 14
opening_hour=9
max_loans=3
400 /etc/secrets/password
```

- `GREETING` और `DB_PASSWORD` environment variable के रूप में आए; `settings.ini` और `password` फ़ाइलों के रूप में।
- `defaultMode: 0400` secret फ़ाइल को केवल उसके owner के लिए पढ़ने लायक बनाता है। (`stat -L` उन symbolic links का पीछा करता है जिनका इस्तेमाल Kubernetes फ़ाइलों को atomically बदलने के लिए करता है।)
- लैब केवल पासवर्ड की *लंबाई* प्रिंट करती है: secrets को कभी भी logs में प्रिंट न करें।

### 3. कॉन्फ़िगरेशन बदलें

```bash run
kubectl $n patch configmap library-config --type merge -p '{"data":{"GREETING":"Library closed today","settings.ini":"opening_hour=9\nmax_loans=5\n"}}'
# The kubelet refreshes mounted files periodically; wait for it (usually within a minute or two).
for i in $(seq 1 90); do kubectl $n exec library-app -- grep -q 'max_loans=5' /etc/library/settings.ini 2> /dev/null && break; sleep 2; done
kubectl $n exec library-app -- sh -c 'echo "GREETING=$GREETING"; cat /etc/library/settings.ini'
```

```text output
configmap/library-config patched
GREETING=Welcome to the library
opening_hour=9
max_loans=5
```

माउंट की गई फ़ाइल अब `max_loans=5` दिखाती है — लेकिन `GREETING` में अब भी पुराना मान है: environment variable कंटेनर शुरू होते समय सेट होते हैं। नया Pod इसे ले लेता है:

```bash run
kubectl $n replace --force -f pod.yaml > /dev/null
kubectl $n wait --for=condition=Ready pod/library-app --timeout=180s > /dev/null
kubectl $n exec library-app -- sh -c 'echo "GREETING=$GREETING"'
```

```text output
GREETING=Library closed today
```

Deployment के लिए, `kubectl rollout restart deployment/<name>` उसके Pod को धीरे-धीरे, बिना downtime के, बदलता है।

### 4. ऐसा कॉन्फ़िगरेशन जो आपकी जानकारी के बिना नहीं बदलना चाहिए

```bash run
cat > frozen.yaml <<'EOF'
apiVersion: v1
kind: ConfigMap
metadata:
  name: exam-dates-v1
  namespace: config-lab
data:
  term: "2026-autumn"
immutable: true
EOF
kubectl apply -f frozen.yaml
```

```text output
configmap/exam-dates-v1 created
```

```bash run fails
kubectl -n config-lab patch configmap exam-dates-v1 --type merge -p '{"data":{"term":"2027-spring"}}'
```

```text output
The ConfigMap "exam-dates-v1" is invalid: data: Forbidden: field is immutable when `immutable` is set
```

इसे बदलने के लिए `exam-dates-v2` बनाएँ और Deployment को उसकी ओर इंगित करें: बदलाव एक सामान्य, पलटा जा सकने वाला rollout बन जाता है। (kubelet immutable ConfigMap पर नज़र रखना भी बंद कर देता है, जिससे बड़े क्लस्टरों पर लोड कम होता है।)

### 5. सफ़ाई करें

```bash run
kind delete cluster --name devforge
```

## आम गलतियाँ

- **Secret को एन्क्रिप्टेड मान लेना।** डिफ़ॉल्ट रूप से etcd में संग्रहीत रहते हुए (at rest) वे एन्क्रिप्टेड नहीं होते। encryption at rest चालू करें, RBAC से Secret पर `get`/`list` सीमित करें, या किसी CSI driver या operator के ज़रिए बाहरी store (Vault, कोई क्लाउड secret manager) इस्तेमाल करें।
- **Secret मैनिफ़ेस्ट को Git में कमिट करना।** base64 वाला मान ही पासवर्ड है। इसके बजाय sealed या बाहरी रूप से संभाले जाने वाले secrets इस्तेमाल करें।
- **यह उम्मीद करना कि environment variable अपडेट होंगे।** चलते हुए कंटेनर में वे कभी अपडेट नहीं होते; Pod को रोल करें।
- **`subPath` के साथ माउंट करना।** `subPath` से माउंट की गई फ़ाइलों को ConfigMap के अपडेट बिल्कुल नहीं मिलते।
- **"debugging के लिए" शुरू होते समय कॉन्फ़िगरेशन प्रिंट करना।** इससे secrets logs में पहुँच जाते हैं।

## असली सिस्टम में यह कहाँ आता है

वही इमेज एक environment से दूसरे में जाती है, जबकि ConfigMap हर environment के लिए बदलते हैं — अक्सर **GitHub Actions** पाइपलाइनों में Kustomize या Helm से, या **Terraform** से बनाए जाते हैं। Secret आमतौर पर किसी vault से आते हैं, इमेज दोबारा बनाए बिना बदले (rotate) जाते हैं, और एप्लिकेशन इन्हीं से **PostgreSQL**, **Redis** या **Kafka** तक पहुँचते हैं।
