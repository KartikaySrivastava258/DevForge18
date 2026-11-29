---
lesson: kubernetes-probes-requests-and-limits
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Probes, requests और limits
learning_objectives:
  - जो Pod ready नहीं है, उससे ट्रैफ़िक दूर रखने के लिए readiness probe, और जो अटक गया है, उसे रीस्टार्ट करने के लिए liveness probe इस्तेमाल करें।
  - समझाएँ कि resource requests कैसे तय करते हैं कि कोई Pod कहाँ शेड्यूल होगा — और होगा भी या नहीं।
  - समझाएँ कि जब कोई कंटेनर अपनी memory या CPU limit से आगे जाता है, तो क्या होता है।
self_check:
  - id: readiness-vs-liveness
    prompt: एक Pod चल रहा है, लेकिन उसका एप्लिकेशन अभी डेटा लोड कर रहा है और अनुरोधों का उत्तर नहीं दे सकता। इसे कौन-सा probe संभाले?
    options:
      - { id: a, text: "liveness probe — ready होने तक उसे रीस्टार्ट करते रहें" }
      - { id: b, text: "readiness probe — ready होने तक उसे Service से बाहर रखें, बिना रीस्टार्ट किए" }
      - { id: c, text: "किसी probe की ज़रूरत नहीं है" }
    explanation: विफल होता readiness probe, Pod को Service के endpoints से हटा देता है और कंटेनर को चलता रहने देता है। liveness probe उसे रीस्टार्ट कर देता — और तब धीमी शुरुआत कभी न ख़त्म होने वाले restart loop में बदल सकती है।
  - id: pending
    prompt: एक Pod 100 CPU माँगता है और Pending रहता है। क्यों?
    options:
      - { id: a, text: "इमेज अभी डाउनलोड हो रही है" }
      - { id: b, text: "scheduler किसी Pod को केवल ऐसे नोड पर रखता है जिसकी खाली क्षमता उसके requests को पूरा करती हो, और किसी भी नोड पर 100 CPU नहीं हैं" }
      - { id: c, text: "Kubernetes हर Pod को एक CPU तक सीमित रखता है" }
    explanation: पाठ में आप FailedScheduling event देखते हैं। requests वह है जो scheduler आरक्षित करता है; जिस request को कोई नोड पूरा न कर सके, वह Pod को Pending रखता है।
  - id: limits
    prompt: memory limit से आगे जाने और CPU limit से आगे जाने में क्या अंतर है?
    options:
      - { id: a, text: "कोई अंतर नहीं है" }
      - { id: b, text: "memory limit से आगे जाने पर kernel कंटेनर को kill कर सकता है (OOMKilled); CPU limit से आगे जाने पर कंटेनर धीमा कर दिया जाता है (throttled), kill नहीं किया जाता" }
      - { id: c, text: "दोनों Pod को हटा देते हैं" }
    explanation: चलते हुए प्रोसेस से memory वापस नहीं ली जा सकती, इसलिए kernel उसे kill कर देता है; CPU समय को बस राशन की तरह बाँटा जा सकता है।
---

## एक वाक्य में मूल विचार

**Probes** से Kubernetes हर कंटेनर की जाँच करता है — **readiness** probe तय करता है कि Pod को ट्रैफ़िक मिले या नहीं, **liveness** probe तय करता है कि कंटेनर को रीस्टार्ट करना है या नहीं — और **requests** और **limits** बताते हैं कि किसी कंटेनर को कितना CPU और memory निश्चित रूप से मिलेगा और कितने की अनुमति है, जिससे तय होता है कि Pod कहाँ चल सकता है और ज़्यादा इस्तेमाल करने पर क्या होता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक रेस्तराँ की रसोई में कई रसोइए हैं। कोई नया रसोइया ऑर्डर लेना शुरू करे, उससे पहले मैनेजर पूछता है "क्या आप तैयार हैं?" — अगर नहीं, तो अभी उसे कोई ऑर्डर नहीं जाता (**readiness**)। अगर कोई रसोइया जड़ हो जाए और जवाब देना बंद कर दे, तो मैनेजर उसे ब्रेक पर भेजता है और तरोताज़ा करके वापस लाता है (**liveness**)। हर रसोइए को काम करने के लिए काउंटर का एक हिस्सा देने का वादा किया जाता है (**request**), और कोई भी अपने हिस्से से आगे नहीं फैल सकता (**limit**)।

यह उदाहरण कहाँ टूटता है: काउंटर पर ज़्यादा जगह घेरने वाले रसोइए को बस डाँट पड़ती है; ज़्यादा memory लेने वाला कंटेनर उसी पल रोका जा सकता है।

## यह कौन-सी समस्या हल करता है

probes के बिना Kubernetes केवल यह जानता है कि प्रोसेस चल रहा है या नहीं — यह नहीं कि वह सेवा दे सकता है या नहीं। ट्रैफ़िक उन Pod को जाता है जो अभी शुरू ही हो रहे हैं, और अटका हुआ एप्लिकेशन हमेशा "चलता" रहता है। requests के बिना scheduler यह नहीं जान सकता कि किसी नोड पर जगह है या नहीं; limits के बिना एक लालची कंटेनर अपने नोड पर बाकी सब को संसाधनों से वंचित कर सकता है।

## यह कैसे काम करता है

```diagram steps=kubernetes/probes
```

- **readiness probe** (उदाहरण के लिए एक HTTP GET) नियमित रूप से चलता है। जब तक यह विफल होता है, Pod ready नहीं होता और उसकी Services के endpoints से हटा दिया जाता है — उसे कोई ट्रैफ़िक नहीं मिलता — लेकिन उसका कंटेनर चलता रहता है।
- बार-बार विफल होता **liveness probe**, kubelet से कंटेनर को रीस्टार्ट करवाता है।
- **startup probe** धीरे शुरू होने वाले कंटेनरों को समय देता है: बाकी probes तब तक इंतज़ार करते हैं जब तक यह सफल न हो जाए।
- **Requests** वह हैं जो scheduler आरक्षित करता है: Pod केवल ऐसे नोड पर जाता है जिसकी खाली क्षमता उन्हें पूरा करती हो, और जब तक ऐसा कोई नोड नहीं होता, वह Pending रहता है।
- **Limits** नोड पर लागू किए जाते हैं: memory limits, kernel के out-of-memory killer से, और CPU limits, throttling से।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठों की तरह, इसके लिए Docker, kind और kubectl चाहिए। पिछले पाठ ने अपना क्लस्टर हटा दिया था, इसलिए यह पाठ एक नया क्लस्टर शुरू करता है। यहाँ की हर कमांड DevForge के टेस्ट में (CI में) अपने-आप चलाई जाती है।

### 1. एक नया क्लस्टर

```bash run
kind create cluster --name devforge --image kindest/node:v1.36.1@sha256:3489c7674813ba5d8b1a9977baea8a6e553784dab7b84759d1014dbd78f7ebd5 --wait 120s > /dev/null 2>&1
kubectl wait --for=condition=Ready node --all --timeout=180s
```

```text output
node/devforge-control-plane condition met
```

### 2. एक readiness probe जो विफल होता है

```bash run
cat > web.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  selector:
    matchLabels: { app: web }
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
        - name: nginx
          image: nginx:1.27-alpine
          readinessProbe:
            httpGet: { path: /ready, port: 80 }
            periodSeconds: 2
EOF
kubectl apply -f web.yaml
kubectl expose deployment web --port=80
for i in $(seq 1 120); do [ "$(kubectl get pods -l app=web --field-selector=status.phase=Running --no-headers 2>/dev/null | wc -l)" -eq 2 ] && break; sleep 1; done
sleep 6
kubectl get pods -l app=web --no-headers | awk '{ print $2, $3 }'
kubectl get endpointslices -l kubernetes.io/service-name=web -o jsonpath='{range .items[*].endpoints[*]}{.conditions.ready}{"\n"}{end}'
```

```text output
deployment.apps/web created
service/web exposed
0/1 Running
0/1 Running
false
false
```

- nginx `/` परोसता है, लेकिन कोई `/ready` पेज नहीं है: probe को हर 2 सेकंड में 404 मिलता है, इसलिए दोनों Pod **Running** हैं, लेकिन **ready नहीं** हैं (`0/1`)।
- Service `web` मौजूद है, लेकिन उसके endpoints ready नहीं के रूप में चिह्नित हैं — वह उन्हें कोई ट्रैफ़िक नहीं भेजती।
- `sleep 6` कंटेनरों के शुरू होने के बाद probe को कुछ बार विफल होने देता है, ताकि स्थिति स्थिर हो जाए।

### 3. Probe ठीक करें

```bash run
sed -i 's#path: /ready#path: /#' web.yaml
kubectl apply -f web.yaml
kubectl rollout status deployment/web --timeout=180s
for i in $(seq 1 60); do
  eps=$(kubectl get endpointslices -l kubernetes.io/service-name=web -o jsonpath='{range .items[*].endpoints[*]}{.conditions.ready}{"\n"}{end}')
  [ "$(echo "$eps" | grep -c true)" -eq 2 ] && ! echo "$eps" | grep false > /dev/null && break
  sleep 1
done
echo "$eps"
```

```text output
deployment.apps/web configured
…
deployment "web" successfully rolled out
true
true
```

Pod template बदलने से नए Pod रोल आउट होते हैं; उनका probe `/` माँगता है, 200 पाता है, और वे ready हो जाते हैं — और Service के endpoints भी। (loop तब तक इंतज़ार करता है जब तक पुराने Pod के endpoints चले न जाएँ, ताकि केवल दो नए endpoints सूची में हों।)

### 4. Liveness probe एक अटके हुए कंटेनर को रीस्टार्ट करता है

यह Kubernetes दस्तावेज़ का उदाहरण है: कंटेनर `/tmp/healthy` बनाता है, 30 सेकंड बाद उसे हटा देता है, और probe जाँचता है कि फ़ाइल मौजूद है या नहीं।

```bash run
cat > liveness.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: liveness
spec:
  containers:
    - name: app
      image: busybox:1.37
      args: ["/bin/sh", "-c", "touch /tmp/healthy; sleep 30; rm -f /tmp/healthy; sleep 600"]
      livenessProbe:
        exec: { command: ["cat", "/tmp/healthy"] }
        initialDelaySeconds: 5
        periodSeconds: 5
EOF
kubectl apply -f liveness.yaml
for i in $(seq 1 180); do [ "$(kubectl get pod liveness -o jsonpath='{.status.containerStatuses[0].restartCount}' 2>/dev/null)" -ge 1 ] 2>/dev/null && break; sleep 1; done
kubectl get pod liveness -o jsonpath='{.status.containerStatuses[0].restartCount}{"\n"}'
kubectl get events --field-selector involvedObject.name=liveness,reason=Unhealthy -o jsonpath='{.items[0].message}{"\n"}' | grep -o '^Liveness probe failed'
```

```text output
pod/liveness created
1
Liveness probe failed
```

- 30 सेकंड तक probe सफल होता है। फिर `cat /tmp/healthy` विफल होता है; लगातार तीन विफलताओं (डिफ़ॉल्ट) के बाद kubelet कंटेनर को kill करके फिर से शुरू करता है: `restartCount` 1 हो जाता है।
- **Unhealthy** event कारण दर्ज करता है।

### 5. Requests: एक Pod जिसे कहीं रखा नहीं जा सकता

```bash run
kubectl run greedy --image=nginx:1.27-alpine --overrides='{"spec":{"containers":[{"name":"greedy","image":"nginx:1.27-alpine","resources":{"requests":{"cpu":"100"}}}]}}'
for i in $(seq 1 60); do kubectl get events --field-selector involvedObject.name=greedy,reason=FailedScheduling --no-headers 2>/dev/null | grep . > /dev/null && break; sleep 1; done
kubectl get pod greedy --no-headers | awk '{ print $3 }'
kubectl get events --field-selector involvedObject.name=greedy,reason=FailedScheduling -o jsonpath='{.items[0].message}{"\n"}' | grep -o 'Insufficient cpu'
```

```text output
pod/greedy created
Pending
Insufficient cpu
```

Pod 100 CPU माँगता है। किसी भी नोड के पास इतने नहीं हैं, इसलिए scheduler उसे **Pending** छोड़ देता है और कारण दर्ज करता है।

### 6. Limits: एक कंटेनर जो बहुत ज़्यादा memory इस्तेमाल करता है

```bash run
cat > hungry.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: hungry
spec:
  restartPolicy: Never
  containers:
    - name: app
      image: busybox:1.37
      args: ["/bin/sh", "-c", "tail /dev/zero"]
      resources:
        requests: { memory: 32Mi }
        limits: { memory: 64Mi }
EOF
kubectl apply -f hungry.yaml
for i in $(seq 1 120); do [ -n "$(kubectl get pod hungry -o jsonpath='{.status.containerStatuses[0].state.terminated.reason}' 2>/dev/null)" ] && break; sleep 1; done
kubectl get pod hungry -o jsonpath='reason={.status.containerStatuses[0].state.terminated.reason}, exit code {.status.containerStatuses[0].state.terminated.exitCode}{"\n"}'
```

```text output
pod/hungry created
reason=…, exit code 137
```

`tail /dev/zero` एक ऐसी "पंक्ति" पढ़ता रहता है जो कभी ख़त्म नहीं होती, इसलिए उसकी memory तब तक बढ़ती है जब तक वह 64 MiB की limit तक न पहुँच जाए — और kernel उसे kill कर देता है। Exit code 137 का मतलब है कि प्रोसेस `SIGKILL` (128 + 9) से ख़त्म किया गया। ज़्यादातर बार reason **OOMKilled** होता है, जो बताता है कि वह signal kernel के out-of-memory killer ने भेजा; reason को एक उपयोगी संकेत मानें, किसी भी पक्ष का प्रमाण नहीं। container runtime इसे केवल तभी सेट करता है जब उसे out-of-memory event का पता चलता है, और DevForge के अपने CI रन में reason कभी-कभी `Error` आया, जबकि exit code हर बार 137 था। इसलिए जब memory limit वाला कोई कंटेनर 137 के साथ ख़त्म हो और किसी ने उसे हटाया या kill न किया हो, तो सबसे पहले memory पर शक करें और ख़त्म होने से पहले के उसके memory इस्तेमाल से पुष्टि करें (`kubectl top pod`, या आपकी monitoring)। (`restartPolicy: Never` उसे रीस्टार्ट होने से रोकता है, ताकि स्थिति दिखाई देती रहे।) अपनी **CPU** limit से आगे जाने वाला कंटेनर इसके बजाय धीमा कर दिया जाता है, इसके लिए कभी kill नहीं किया जाता।

### 7. क्लस्टर हटाएँ

```bash run
kind delete cluster --name devforge
```

```text output
Deleting cluster "devforge" ...
Deleted nodes: ["devforge-control-plane"]
```

## आम गलतियाँ

- **धीमी शुरुआत के लिए liveness probe इस्तेमाल करना।** कंटेनर शुरू होना पूरा करने से पहले ही kill हो जाता है। startup probe इस्तेमाल करें, या पर्याप्त बड़ा `initialDelaySeconds`।
- **ऐसा liveness probe जो दूसरी सेवाओं की जाँच करे** (डेटाबेस की)। जब डेटाबेस बंद होता है, तो हर Pod रीस्टार्ट होता है — और कुछ भी बेहतर नहीं होता।
- **कोई requests नहीं।** तब scheduler Pod को ऐसे रखता है मानो उन्हें कुछ भी नहीं चाहिए, और नोड पर ज़रूरत से ज़्यादा लोड हो जाता है।
- **असली इस्तेमाल से बहुत कम memory limits।** कंटेनर बार-बार OOMKilled होता है; पहले मापें (**Prometheus** मदद करता है), फिर limits तय करें।
- **महँगे endpoints पर जाने वाले probes।** वे हर Pod पर हर कुछ सेकंड में चलते हैं; उन्हें हल्का रखें।

## असली सिस्टम में यह कहाँ आता है

readiness probes ही पिछले पाठ के rolling update को सुरक्षित बनाते हैं: नए Pod को ट्रैफ़िक तभी मिलता है जब वे ready हों। requests और limits क्लस्टर की क्षमता-योजना (capacity planning) का आधार बनते हैं, और **Prometheus** और **Grafana** restarts, OOM kills और throttling दिखाते हैं — जो आमतौर पर सबसे पहले संकेत होते हैं कि probes या limits को समायोजित करने की ज़रूरत है।
