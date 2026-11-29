---
lesson: kubernetes-services-and-rollouts
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Service, rolling update और rollback
learning_objectives:
  - Service की मदद से Pod को एक स्थिर पता दें और अपनी मशीन से उस तक पहुँचें।
  - बिना downtime के इमेज का नया वर्ज़न रोल आउट करें।
  - देखें कि विफल rollout कैसे पुराने वर्ज़न को सेवा देते रहने देता है, और rollback करें।
  - किसी Deployment का rollout history पढ़ें।
self_check:
  - id: service
    prompt: सीधे Pod के IP पते के बजाय Service से कनेक्ट क्यों करें?
    options:
      - { id: a, text: "Pod के IP पते एन्क्रिप्ट किए होते हैं" }
      - { id: b, text: "Pod नए पतों के साथ बदले जाते हैं; Service एक स्थिर नाम और पता बनाए रखती है और ट्रैफ़िक उन मेल खाने वाले Pod को भेजती है जो उस समय ready हों" }
      - { id: c, text: "Service से Pod तेज़ी से शुरू होते हैं" }
    explanation: Service लेबल से Pod चुनती है और ready Pod के बीच लोड बाँटती है। क्लस्टर के दूसरे workload उस तक DNS नाम से पहुँचते हैं — यहाँ सीधे web।
  - id: failed-rollout
    prompt: एक नई इमेज pull नहीं की जा सकती। Deployment के उपयोगकर्ताओं का क्या होता है?
    options:
      - { id: a, text: "सभी Pod तुरंत रुक जाते हैं और साइट बंद हो जाती है" }
      - { id: b, text: "rolling update अटक जाता है: नए Pod कभी ready नहीं होते, इसलिए Kubernetes पुराने Pod बदलना रोक देता है, और पुराना वर्ज़न सेवा देता रहता है" }
      - { id: c, text: "Kubernetes अपने-आप कोई दूसरी इमेज चुन लेता है" }
    explanation: rolling update पुराने Pod को केवल तभी हटाता है जब नए Pod ready हो जाते हैं, और वह भी maxUnavailable की सीमा के भीतर (डिफ़ॉल्ट रूप से 25%)। इसलिए खराब रिलीज़ सब कुछ बदल देने के बजाय अटक जाती है — फिर आप rollback करते हैं।
  - id: rollback
    prompt: kubectl rollout undo deployment/web क्या करता है?
    options:
      - { id: a, text: "यह Deployment को हटा देता है" }
      - { id: b, text: "यह Deployment को उसके Pod template के पिछले revision पर, एक सामान्य rolling update के ज़रिए, वापस ले जाता है" }
      - { id: c, text: "यह क्लस्टर को रीस्टार्ट करता है" }
    explanation: Pod template में हर बदलाव एक revision बनाता है। undo पिछले revision पर लौटता है (या --to-revision के साथ किसी खास revision पर), और इसके लिए उसी सुरक्षित rollout प्रक्रिया का इस्तेमाल करता है।
---

## एक वाक्य में मूल विचार

**Service** बदलते रहने वाले Pod के समूह को एक स्थिर पता देती है, और **rolling update** Pod को धीरे-धीरे बदलता है — ताकि खराब रिलीज़ को उपयोगकर्ताओं के ध्यान देने से पहले रोका और **rollback** किया जा सके।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

स्कूल के दफ़्तर का एक ही फ़ोन नंबर होता है, भले ही हर दिन अलग-अलग कर्मचारी फ़ोन उठाते हों। वह नंबर Service है; ड्यूटी पर मौजूद कर्मचारी Pod हैं। जब नए कर्मचारियों को प्रशिक्षण मिलता है (नया वर्ज़न), तो वे एक-एक करके फ़ोन उठाना शुरू करते हैं — और अगर कोई नया व्यक्ति साफ़ तौर पर काम नहीं कर पा रहा हो, तो अनुभवी कर्मचारी तब तक फ़ोन उठाते रहते हैं जब तक समस्या सुलझ न जाए।

यह उदाहरण कहाँ टूटता है: Kubernetes अपने-आप readiness जाँचता है और कॉल केवल उन्हीं कर्मचारियों तक पहुँचाता है जो ready हों।

## यह कौन-सी समस्या हल करता है

Pod आते-जाते रहते हैं, इसलिए उनके पते दूसरे प्रोग्रामों में लिखकर नहीं रखे जा सकते। और किसी एप्लिकेशन की हर प्रति को एक साथ बदलने का मतलब है downtime — या, अगर नया वर्ज़न खराब हो, तो पूरी तरह सेवा ठप। Service और rolling update दोनों समस्याएँ हल करते हैं: एक स्थिर पता, और ऐसी रिलीज़ जो क्षमता को धीरे-धीरे बदलती हैं और पलटी जा सकती हैं।

## यह कैसे काम करता है

```diagram steps=kubernetes/rolling-update
```


## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठ के `devforge` क्लस्टर के साथ आगे बढ़ें। यहाँ की हर कमांड DevForge के CI में kind 0.32.0 और Kubernetes 1.36.1 के साथ अपने-आप चलाई जाती है; जाँच की मौजूदा स्थिति के लिए ऊपर दिया गया नोट देखें। जो मान हर बार बदलते हैं, उन्हें `…` के रूप में दिखाया गया है।

### 1. Deployment को expose करें

```bash run
kubectl expose deployment web --port=80
kubectl get service web -o jsonpath='{.spec.type}{"\n"}'
```

```text output
service/web exposed
ClusterIP
```

`ClusterIP` Service तक क्लस्टर के अंदर `web` नाम से पहुँचा जा सकता है। जाँच के लिए अपनी मशीन से उस तक पहुँचने के लिए एक लोकल पोर्ट forward करें:

```bash run
kubectl port-forward service/web 8086:80 > /dev/null 2>&1 &
forward_pid=$!
curl -s --retry 10 --retry-connrefused --retry-delay 1 -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8086/
kill "$forward_pid"
```

```text output
200
```

`--retry-connrefused` तब तक इंतज़ार करता है जब तक port-forward सुनना शुरू न कर दे — यह sleep करने के बजाय किसी स्थिति का इंतज़ार करने का एक और उदाहरण है।

### 2. नया वर्ज़न रोल आउट करें

```bash run
kubectl set image deployment/web nginx=nginx:1.28-alpine
kubectl rollout status deployment/web --timeout=180s
kubectl rollout history deployment/web
```

```text output
deployment.apps/web image updated
…
deployment "web" successfully rolled out
deployment.apps/web…
REVISION…CHANGE-CAUSE
1…<none>
2…<none>
```

`nginx` Pod template के अंदर कंटेनर का नाम है (जो Deployment बनाते समय इमेज के नाम से लिया गया था)। template का हर बदलाव एक नया **revision** है।

### 3. एक खराब रिलीज़ भेजें

अब एक ऐसा इमेज टैग डिप्लॉय करें जो मौजूद ही नहीं है, मानो पाइपलाइन में टाइपिंग की गलती हो गई हो:

```bash run fails
kubectl set image deployment/web nginx=nginx:does-not-exist
kubectl rollout status deployment/web --timeout=60s
```

```text output
deployment.apps/web image updated
…
error: timed out waiting for the condition
```

rollout अटक गया है। इस बीच उपयोगकर्ताओं को क्या मिल रहा है?

```bash run
reasons=$(kubectl get pods -l app=web -o jsonpath='{range .items[*]}{.status.containerStatuses[0].state.waiting.reason}{"\n"}{end}')
echo "$reasons" | grep -E 'ErrImagePull|ImagePullBackOff' > /dev/null && echo "new pods cannot pull their image"
available=$(kubectl get deployment web -o jsonpath='{.status.availableReplicas}')
echo "old pods still serving: $available available"
```

```text output
new pods cannot pull their image
old pods still serving: 4 available
```

पाँच प्रतिकृतियों (replicas) के साथ, 25% का डिफ़ॉल्ट `maxUnavailable` केवल एक Pod को हटाने की अनुमति देता है। नए Pod कभी ready नहीं हुए, इसलिए Kubernetes वहीं रुक गया: पिछले वर्ज़न के चार Pod अब भी सेवा दे रहे हैं।

### 4. Rollback करें

```bash run
kubectl rollout undo deployment/web
kubectl rollout status deployment/web --timeout=180s
kubectl get deployment web -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
```

```text output
deployment.apps/web rolled back
…
deployment "web" successfully rolled out
nginx:1.28-alpine
```

### 5. क्लस्टर हटाएँ

```bash run
kind delete cluster --name devforge
```

```text output
Deleting cluster "devforge" ...
…
```

## सिमुलेशन में करके देखें

इस पाठ की खराब रिलीज़ को सिमुलेशन में फिर से चलाएँ, फिर दूसरी चुनौतियाँ आज़माएँ: rollout strategy बदलें और देखें कि कितने Pod उपलब्ध रहते हैं। यह reconciliation loop का लेबल किया हुआ एक शिक्षण मॉडल है, असली क्लस्टर नहीं।

```simulation kubernetes-reconciliation scenario=broken-release
```

## आम गलतियाँ

- **Pod के IP से कनेक्ट करना।** वे बदलते रहते हैं; Service इस्तेमाल करें।
- **कोई readiness probe न होना।** इसके बिना Kubernetes किसी Pod को उसके अंदर का एप्लिकेशन तैयार होने से पहले ही ट्रैफ़िक भेज सकता है। असली Deployment में readiness और liveness probe परिभाषित होते हैं।
- **`latest` डिप्लॉय करना।** आप यह नहीं बता सकते कि कौन-सा वर्ज़न चल रहा है, और rollback "पिछले latest" पर नहीं लौट सकता।
- **अटके हुए rollout को अनदेखा करना।** CI में timeout के साथ `rollout status` अटकी हुई रिलीज़ को एक दिखाई देने वाली विफलता में बदल देता है।
- **production में पहुँच के लिए `port-forward` का इस्तेमाल करना।** यह debugging के लिए है; production ट्रैफ़िक किसी Ingress या Gateway कंट्रोलर, या load balancer के ज़रिए आता है।

## असली सिस्टम में यह कहाँ आता है

एक डिलीवरी पाइपलाइन **GitHub Actions** या **Jenkins** में इमेज बनाती है, Deployment अपडेट करती है, और `kubectl rollout status` चलाती है; अगर यह विफल हो, तो पाइपलाइन अपने-आप rollback कर देती है। **Prometheus** और **Grafana** rollout के दौरान error rate दिखाते हैं, जिससे खराब रिलीज़ कुछ ही मिनटों में दिख जाती है, और **Nginx** जैसे ingress कंट्रोलर बाहर के ट्रैफ़िक को Service तक पहुँचाते हैं।
