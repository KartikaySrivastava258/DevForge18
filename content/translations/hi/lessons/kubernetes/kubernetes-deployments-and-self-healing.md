---
lesson: kubernetes-deployments-and-self-healing
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: Deployment, Pod और self-healing
learning_objectives:
  - समझाएँ कि वांछित स्थिति (desired state) क्या है और Kubernetes के कंट्रोलर वास्तविकता को उससे मेल खाता कैसे रखते हैं।
  - kind से एक लोकल क्लस्टर बनाएँ, जिसकी नोड इमेज एक सटीक वर्ज़न पर तय हो।
  - किसी एप्लिकेशन को Deployment के रूप में चलाएँ और kubectl से उसकी स्थिति पढ़ें।
  - Kubernetes को हटाए गए Pod की जगह नया Pod बनाते और Deployment को scale करते हुए देखें।
self_check:
  - id: desired-state
    prompt: आप किसी Deployment के तीन Pod में से एक को हटा देते हैं। एक नया Pod क्यों दिखाई देता है?
    options:
      - { id: a, text: "kubectl अपने-आप create कमांड फिर से चला देता है" }
      - { id: b, text: "Deployment तीन प्रतिकृतियाँ (replicas) घोषित करता है; एक कंट्रोलर लगातार वांछित और वास्तविक स्थिति की तुलना करता रहता है और अंतर भरने के लिए एक Pod बनाता है" }
      - { id: c, text: "हटाए गए Pod बैकअप से वापस लाए जाते हैं" }
    explanation: आप अंतिम स्थिति घोषित करते हैं, और कंट्रोलर लगातार उसका मिलान (reconcile) करते रहते हैं। इसीलिए Kubernetes क्रैश हुए या हटाए गए Pod को बिना किसी के कमांड चलाए ठीक कर देता है।
  - id: pod-vs-container
    prompt: Pod क्या है?
    options:
      - { id: a, text: "Docker इमेज का दूसरा नाम" }
      - { id: b, text: "सबसे छोटी इकाई जिसे Kubernetes शेड्यूल करता है: एक या अधिक कंटेनर, जो एक नेटवर्क पता साझा करते हैं और स्टोरेज साझा कर सकते हैं" }
      - { id: c, text: "क्लस्टर का एक पूरा नोड" }
    explanation: आमतौर पर एक Pod में एक एप्लिकेशन कंटेनर होता है। Pod फेंके जा सकने वाले होते हैं और बदले जाने पर उन्हें नए नाम और पते मिलते हैं — इसीलिए आप उन्हें Deployment के ज़रिए संभालते हैं और Service के ज़रिए उन तक पहुँचते हैं।
  - id: digest
    prompt: नोड इमेज को केवल kindest/node:v1.36.1 के बजाय kindest/node:v1.36.1@sha256:… के रूप में क्यों तय करें?
    options:
      - { id: a, text: "digest इमेज के सटीक bytes की पहचान करता है, इसलिए अगर टैग कभी किसी दूसरी इमेज पर ले जाया भी जाए, तब भी क्लस्टर दोहराया जा सकता है" }
      - { id: b, text: "digest तेज़ी से डाउनलोड होते हैं" }
      - { id: c, text: "kind बिना digest वाले टैग स्वीकार नहीं करता" }
    explanation: टैग एक खिसकाया जा सकने वाला लेबल है; digest सामग्री का hash है। kind के release notes हर नोड इमेज का digest प्रकाशित करते हैं, ताकि क्लस्टर ठीक वैसे ही फिर से बनाए जा सकें।
---

## एक वाक्य में मूल विचार

**Kubernetes** पूरे क्लस्टर में कंटेनर चलाता है और उन्हें आपकी घोषित **वांछित स्थिति (desired state)** के अनुरूप बनाए रखता है — उदाहरण के लिए "इस वेब सर्वर की तीन प्रतियाँ" — और जो कुछ भी विफल हो, उसकी जगह नया लगा देता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

थर्मोस्टैट के बारे में सोचिए। आप हीटर को ख़ुद चालू-बंद नहीं करते; आप जितना तापमान चाहते हैं, वह सेट कर देते हैं, और थर्मोस्टैट लगातार जाँचता और सुधारता रहता है। Kubernetes का Deployment एप्लिकेशन के लिए थर्मोस्टैट है: आप "तीन प्रतियाँ" सेट करते हैं, और अगर एक गायब हो जाए, तो Kubernetes उसे देखता है और दूसरी शुरू कर देता है।

यह उदाहरण कहाँ टूटता है: Kubernetes में ऐसे कई कंट्रोलर एक साथ काम करते हैं — प्रतियों, rollout, नेटवर्किंग और कई दूसरी चीज़ों के लिए — और सभी वांछित स्थिति के एक ही रिकॉर्ड को पढ़ते और अपडेट करते हैं।

## यह कौन-सी समस्या हल करता है

कई सर्वरों पर हाथ से कंटेनर चलाने का मतलब है कि किसी को क्रैश हुए प्रोसेस फिर से शुरू करने होंगे, लोड बाँटना होगा, बिना downtime के नए वर्ज़न रोल आउट करने होंगे और ट्रैफ़िक केवल स्वस्थ प्रतियों को भेजना होगा। Kubernetes इन कामों को एक declarative API के पीछे स्वचालित कर देता है। हर प्रोजेक्ट को इसकी ज़रूरत नहीं होती — एक सर्वर या Docker Compose अक्सर ज़्यादा सरल होता है — लेकिन जब कई सेवाओं को कई मशीनों पर लगातार चालू रहना हो, तब यह सबसे ज़्यादा काम आता है।

## यह कैसे काम करता है

```diagram steps=kubernetes/desired-state
```


- एक **Deployment** एक **ReplicaSet** को संभालता है, जो माँगी गई संख्या में **Pod** चलाए रखता है।
- Pod पर **लेबल** (labels) लगे होते हैं (यहाँ `app=web`); कंट्रोलर और Service, Pod को नाम से नहीं, बल्कि लेबल **selector** से ढूँढते हैं।
- **नोड** (node) वह मशीन है जो Pod चलाती है। **kind** हर Kubernetes नोड को एक Docker कंटेनर के रूप में चलाता है — जो सीखने और CI के लिए आदर्श है।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Docker चाहिए, साथ में `kind` और `kubectl`, जिन्हें संसाधनों में दिए गए आधिकारिक इंस्टॉलेशन पेजों से लें (macOS पर Homebrew के साथ: `brew install kind kubectl`; Windows पर WSL सबसे आसान रास्ता है)। क्लस्टर आपकी अपनी मशीन पर बनता और हटता है। यहाँ की हर कमांड DevForge के CI में kind 0.32.0 और Kubernetes 1.36.1 के साथ अपने-आप चलाई जाती है; जाँच की मौजूदा स्थिति के लिए ऊपर दिया गया नोट देखें। जो मान हर बार बदलते हैं, जैसे उम्र (age) और Pod के नाम, उन्हें `…` के रूप में दिखाया गया है।

### 1. एक क्लस्टर बनाएँ

```bash run
kind create cluster --name devforge --image kindest/node:v1.36.1@sha256:3489c7674813ba5d8b1a9977baea8a6e553784dab7b84759d1014dbd78f7ebd5 --wait 120s
```

इमेज को **digest** (`@sha256:…`) से तय किया गया है, जो kind के release notes से कॉपी किया गया है, ताकि ठीक यही क्लस्टर कभी भी फिर से बनाया जा सके। पहली बार इसे बनने में एक-दो मिनट लगते हैं, जब तक नोड इमेज डाउनलोड होती है।

```bash run
kubectl wait --for=condition=Ready node --all --timeout=180s
kubectl get nodes
```

```text output
node/devforge-control-plane condition met
NAME                     STATUS   ROLES           AGE…VERSION
devforge-control-plane   Ready    control-plane   …v1.36.1
```

`kubectl wait` तब तक रुका रहता है जब तक नोड ready न हो जाए, `sleep` से अंदाज़ा लगाने के बजाय।

### 2. एक वेब सर्वर की तीन प्रतियाँ चलाएँ

```bash run
kubectl create deployment web --image=nginx:1.27-alpine --replicas=3
kubectl rollout status deployment/web --timeout=180s
```

```text output
deployment.apps/web created
…
deployment "web" successfully rolled out
```

```bash run
kubectl get deployment web
kubectl get pods -l app=web --no-headers | wc -l
```

```text output
NAME   READY   UP-TO-DATE   AVAILABLE   AGE
web    3/3     3            3           …
3
```

`READY 3/3` का मतलब है कि तीन वांछित Pod में से तीनों ready हैं। `-l app=web` उस लेबल से Pod चुनता है जो Deployment ने उन्हें दिया था।

### 3. एक Pod हटाएँ और Kubernetes को उसे ठीक करते देखें

```bash run
pod=$(kubectl get pods -l app=web -o name | head -n 1)
kubectl delete "$pod"
kubectl rollout status deployment/web --timeout=180s
kubectl get pods -l app=web --no-headers | wc -l
```

```text output
pod "web-…" deleted…
…
deployment "web" successfully rolled out
3
```

आपने एक Pod हटाया, फिर भी तीन ही हैं: ReplicaSet ने देखा कि जहाँ तीन चाहिए वहाँ दो हैं, और नए नाम से एक प्रतिस्थापन Pod बना दिया। किसी को कुछ भी रीस्टार्ट नहीं करना पड़ा।

### 4. Scale बढ़ाएँ

```bash run
kubectl scale deployment web --replicas=5
kubectl rollout status deployment/web --timeout=180s
kubectl get deployment web --no-headers -o custom-columns=READY:.status.readyReplicas
```

```text output
deployment.apps/web scaled
…
deployment "web" successfully rolled out
5
```

अगले पाठ के लिए क्लस्टर चलता रहने दें। अभी रुकना और सब कुछ हटाना हो, तो `kind delete cluster --name devforge` चलाएँ।

## सिमुलेशन में करके देखें

कंट्रोलरों को काम करते हुए देखें: एक Pod हटाएँ या किसी नोड को drain करें, फिर समय को चरण-दर-चरण आगे बढ़ाएँ और event log पढ़ें। यह reconciliation loop का लेबल किया हुआ एक शिक्षण मॉडल है, असली क्लस्टर नहीं।

```simulation kubernetes-reconciliation scenario=steady
```

## आम गलतियाँ

- **Pod को सीधे संभालना।** अपने-आप में अकेला बनाया गया Pod ख़त्म होने पर बदला नहीं जाता; Deployment इस्तेमाल करें।
- **क्लस्टर का इंतज़ार करने के लिए `sleep` इस्तेमाल करना।** `kubectl wait` और `kubectl rollout status` इस्तेमाल करें, जो असली स्थिति का इंतज़ार करते हैं।
- **`nginx:latest` जैसी बिना तय वर्ज़न वाली इमेज।** हर नोड अलग वर्ज़न pull कर सकता है; टैग या digest तय करें।
- **यह उम्मीद करना कि Pod के नाम वही रहेंगे।** प्रतिस्थापन Pod को नए नाम और पते मिलते हैं; इसके बजाय लेबल से चुनें।
- **बहुत जल्दी Kubernetes अपनाना।** एक छोटे एप्लिकेशन के लिए इसे चलाने की लागत इसके फ़ायदों से ज़्यादा हो सकती है।

## असली सिस्टम में यह कहाँ आता है

**GitHub Actions** या **Jenkins** की CI पाइपलाइन **Docker** इमेज बनाती हैं और Deployment की इमेज अपडेट करती हैं; Kubernetes उसे पूरे क्लस्टर में रोल आउट करता है। क्लस्टर ख़ुद अक्सर **Terraform** से बनाया जाता है, और **Prometheus** Pod और नोड के स्वास्थ्य पर नज़र रखता है।
