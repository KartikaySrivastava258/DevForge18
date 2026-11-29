---
lesson: kubernetes-namespaces-labels-selectors
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: Namespace, लेबल और selector
learning_objectives:
  - namespace की मदद से टीमों को नामों के लिए अपनी अलग जगह दें, और किसी दूसरे namespace की Service तक उसके DNS नाम से पहुँचें।
  - equality-based और set-based लेबल selector से objects चुनें।
  - समझाएँ कि Deployment और Service अपने Pod को लेबल के ज़रिए कैसे ढूँढते हैं, और किसी Pod का लेबल बदलकर उसे सेवा से बाहर करें।
  - ResourceQuota से किसी namespace को सीमित करें, और quota द्वारा अस्वीकृति को पहचानें।
self_check:
  - id: same-name
    prompt: दो टीमें, namespace team-a और team-b में, web नाम का एक-एक Deployment और Service बनाती हैं। क्या होता है?
    options:
      - { id: a, text: "दूसरा विफल हो जाता है: नाम पहले से लिया जा चुका है" }
      - { id: b, text: "दोनों काम करते हैं: नाम केवल एक namespace के भीतर अद्वितीय होने चाहिए। team-a के Pod अपनी web तक web नाम से पहुँचते हैं, और दूसरी तक web.team-b.svc.cluster.local से" }
      - { id: c, text: "Kubernetes उन्हें मिला देता है" }
    explanation: लैब दोनों को बनाती है और हर एक को नाम से कॉल करती है। namespace नामों और कई नीतियों का दायरा तय करते हैं; वे अपने-आप में नेटवर्क या सुरक्षा की सीमा नहीं हैं।
  - id: relabel
    prompt: आप एक Pod का लेबल app=web से बदलकर app=debug कर देते हैं। Deployment और Service, दोनों app=web चुनते हैं। क्या होता है?
    options:
      - { id: a, text: "कुछ नहीं" }
      - { id: b, text: "Pod, Service से बाहर हो जाता है (अब कोई ट्रैफ़िक नहीं) और Deployment का ReplicaSet उसे अब नहीं गिनता, इसलिए वह एक प्रतिस्थापन Pod बनाता है; लेबल बदला हुआ Pod आपकी जाँच के लिए चलता रहता है" }
      - { id: c, text: "Pod हटा दिया जाता है" }
    explanation: कंट्रोलर और Service पूरी तरह लेबल selector के ज़रिए काम करते हैं। गड़बड़ करते Pod को उसकी स्थिति खोए बिना rotation से बाहर करने का यह एक मानक तरीका है।
  - id: quota
    prompt: एक namespace का quota 3 Pod है और उसमें पहले से 3 चल रहे हैं। कोई एक Deployment को 5 तक scale करता है। उन्हें क्या दिखता है?
    options:
      - { id: a, text: "kubectl scale विफल हो जाता है" }
      - { id: b, text: "kubectl scale सफल होता है, लेकिन ReplicaSet अतिरिक्त Pod नहीं बना पाता: Deployment 5 में से 3 ready पर रुका रहता है, और FailedCreate events में \"exceeded quota\" लिखा होता है" }
      - { id: c, text: "जगह बनाने के लिए सबसे पुराने Pod हटा दिए जाते हैं" }
    explanation: scale करने से केवल वांछित संख्या बदलती है; Pod बाद में एक कंट्रोलर बनाता है, और quota उसके अनुरोधों को अस्वीकार कर देता है। सीधे Pod बनाने पर 403 तुरंत मिलता है।
---

## एक वाक्य में मूल विचार

**Namespace** एक क्लस्टर को नाम वाले हिस्सों में बाँटते हैं, ताकि टीमें बिना टकराव के एक जैसे नाम इस्तेमाल कर सकें, और **लेबल** (labels) व **selector** ही वह तरीका हैं जिससे Kubernetes में हर कोई — Deployment, Service, `kubectl` और आप — उन objects को ढूँढता है जिनसे उसका काम है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक स्कूल में कई हाउस हैं, और हर हाउस में Sam नाम का एक विद्यार्थी हो सकता है (**namespace**: नाम केवल एक हाउस के अंदर टकराते हैं)। हर विद्यार्थी कुछ बैज भी पहनता है — "कक्षा 7", "गायक मंडली", "फ़ुटबॉल" (**लेबल**)। गायक मंडली की शिक्षिका नामों की सूची नहीं रखतीं; वे पुकारती हैं "गायक मंडली के बैज वाले सभी" (**selector**)। किसी विद्यार्थी का बैज बदल दीजिए, तो वह चुपचाप मंडली से बाहर हो जाता है — और बैज गिनने वाली शिक्षिका किसी नए को भर्ती कर लेती हैं।

यह उदाहरण कहाँ टूटता है: हाउस का नाम विद्यार्थी के "पते" का भी हिस्सा है — `sam.house-b` — और ठीक इसी तरह namespaces के पार DNS नाम काम करते हैं।

## यह कौन-सी समस्या हल करता है

कई टीमों द्वारा साझा किए गए क्लस्टर में व्यवस्था चाहिए: किसका क्या है, कौन-से नाम खाली हैं, हर टीम कितना इस्तेमाल कर सकती है। और Kubernetes के objects तय संदर्भों (references) से जुड़े नहीं होते — Service अपने Pod की सूची नहीं रखती, क्योंकि Pod आते-जाते रहते हैं। लेबल और selector चीज़ों को समूह में रखने का एक लचीला, गतिशील तरीका देते हैं, और इन्हें समझने से काफ़ी हद तक समझ आता है कि Kubernetes जैसा व्यवहार करता है, वैसा क्यों करता है।

## यह कैसे काम करता है

```diagram steps=kubernetes/labels-selectors
```

- **namespace** नामों (और कई नीतियों) का दायरा तय करता है। `kubectl -n team-a …` एक namespace के अंदर काम करता है; `-A` सभी में देखता है।
- namespace `team-b` की Service `web` तक `team-b` के अंदर से `web` नाम से पहुँचा जा सकता है, और क्लस्टर में कहीं से भी `web.team-b.svc.cluster.local` से।
- **लेबल** किसी भी object पर लगे key–value जोड़े हैं। **Selector** लेबल से objects चुनते हैं: equality-based (`app=web`, `tier!=db`) या set-based (`tier in (frontend,api)`, `!canary`); comma का मतलब AND है।
- Deployment का ReplicaSet *अपने selector से मेल खाने वाले Pod की संख्या* को वांछित संख्या पर बनाए रखता है; Service *अपने selector से मेल खाने वाले ready Pod* को ट्रैफ़िक भेजती है।
- **ResourceQuota** यह सीमित करता है कि कोई namespace कितना इस्तेमाल कर सकता है — objects की गिनती, CPU, memory।

## ख़ुद करके देखें

> **लोकल लैब** — *Deployment, Pod और self-healing* पाठ के kind क्लस्टर `devforge` और उसके `web` Deployment पर चलती है। उसके बाद के पाठ अपने अंत में यह क्लस्टर हटा देते हैं, इसलिए अगर `kind get clusters` में `devforge` न दिखे, तो पहले उस पाठ के चरण दोहराएँ (क्लस्टर बनाएँ, फिर `web` बनाएँ और स्केल करें); DevForge के टेस्ट भी यह पाठ चलाने से पहले यही करते हैं। यहाँ की हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है; आख़िरी चरण क्लस्टर हटा देता है।

### 1. दो टीमें, एक जैसे नाम

```bash run
kubectl create namespace team-a
kubectl create namespace team-b
for ns in team-a team-b; do
  kubectl -n "$ns" create deployment web --image=nginx:1.27-alpine --replicas=2 > /dev/null
  kubectl -n "$ns" expose deployment web --port=80 > /dev/null
done
for ns in team-a team-b; do kubectl -n "$ns" rollout status deployment/web --timeout=180s > /dev/null; done
kubectl get deployments -A -l app=web -o custom-columns=NAMESPACE:.metadata.namespace,NAME:.metadata.name,READY:.status.readyReplicas
```

```text output
namespace/team-a created
namespace/team-b created
NAMESPACE   NAME   READY
default     web    5
team-a      web    2
team-b      web    2
```

`web` नाम के तीन Deployment — जिनमें *Deployment, Pod और self-healing* पाठ वाला, `default` namespace में बना Deployment भी शामिल है — और कोई टकराव नहीं। `-l app=web` के साथ `-A` ने हर namespace में लेबल से खोजा।

### 2. DNS से दूसरे namespace तक पहुँचना

```bash run
kubectl -n team-a exec deploy/web -- sh -c '
  wget -qO- -T 3 http://web > /dev/null && echo "web (same namespace): ok"
  wget -qO- -T 3 http://web.team-b.svc.cluster.local > /dev/null && echo "web.team-b.svc.cluster.local: ok"'
```

```text output
web (same namespace): ok
web.team-b.svc.cluster.local: ok
```

छोटा नाम `web` कॉल करने वाले के अपने namespace के अंदर resolve होता है; पूरा नाम टीम B की Service तक पहुँचता है। namespace नामों को अलग करते हैं, नेटवर्क को नहीं — डिफ़ॉल्ट रूप से हर Pod हर दूसरे Pod तक पहुँच सकता है (आगे का एक पाठ network policies जोड़ता है)।

### 3. लेबल और selector

```bash run
kubectl -n team-a get pods -l app=web -o jsonpath='{range .items[*]}{.metadata.labels.app}{"\n"}{end}'
kubectl -n team-a label pods -l app=web tier=frontend > /dev/null
echo "app=web AND tier in (frontend,api): $(kubectl -n team-a get pods -l 'app=web,tier in (frontend,api)' --no-headers | wc -l | tr -d ' ') pods"
echo "app=web AND tier=db:                $(kubectl -n team-a get pods -l 'app=web,tier=db' --no-headers 2> /dev/null | wc -l | tr -d ' ') pods"
```

```text output
web
web
app=web AND tier in (frontend,api): 2 pods
app=web AND tier=db:                0 pods
```

`kubectl create deployment` ने अपने Pod पर `app=web` लेबल लगाया (उन पर एक `pod-template-hash` लेबल भी होता है, जो उन्हें एक ReplicaSet वर्ज़न से बाँधता है)। आपने दोनों पर `tier=frontend` जोड़ा; set-based selector ने उन्हें ढूँढ लिया, equality वाले को कोई नहीं मिला।

### 4. एक Pod को सेवा से बाहर करें

```bash run
pod=$(kubectl -n team-a get pods -l app=web -o jsonpath='{.items[0].metadata.name}')
kubectl -n team-a label pod "$pod" app=debug --overwrite > /dev/null
kubectl -n team-a wait --for=condition=Ready pod -l app=web --timeout=180s > /dev/null
sleep 2
echo "pods with app=web:   $(kubectl -n team-a get pods -l app=web --no-headers | wc -l | tr -d ' ')"
echo "pods with app=debug: $(kubectl -n team-a get pods -l app=debug --no-headers | wc -l | tr -d ' ')"
echo "relabelled pod still behind the Service: $(kubectl -n team-a get endpointslices -l kubernetes.io/service-name=web -o jsonpath='{range .items[*].endpoints[*]}{.targetRef.name}{"\n"}{end}' | grep -c "^$pod$" || true)"
```

```text output
pods with app=web:   2
pods with app=debug: 1
relabelled pod still behind the Service: 0
```

- ReplicaSet ने केवल एक `app=web` Pod गिना, इसलिए उसने एक प्रतिस्थापन Pod बनाया: अब फिर से दो हैं।
- Service के endpoints (EndpointSlices) में अब लेबल बदला हुआ Pod शामिल नहीं है — उसे कोई ट्रैफ़िक नहीं मिलता।
- Pod ख़ुद अब भी चल रहा है, उसकी memory और logs सुरक्षित हैं: आप गड़बड़ करते Pod की जाँच कर सकते हैं, बिना इसके कि वह उपयोगकर्ताओं को सेवा दे, और काम पूरा होने पर उसे हटा सकते हैं।

### 5. टीम B के लिए एक quota

```bash run
cat > quota.yaml <<'EOF'
apiVersion: v1
kind: ResourceQuota
metadata:
  name: pod-limit
  namespace: team-b
spec:
  hard:
    pods: "3"
EOF
kubectl apply -f quota.yaml
kubectl -n team-b scale deployment web --replicas=5
for i in $(seq 1 60); do [ "$(kubectl -n team-b get deployment web -o jsonpath='{.status.readyReplicas}')" = 3 ] && break; sleep 2; done
for i in $(seq 1 30); do kubectl -n team-b get events --field-selector reason=FailedCreate --no-headers 2> /dev/null | grep . > /dev/null && break; sleep 1; done
kubectl -n team-b get deployment web -o jsonpath='ready {.status.readyReplicas} of {.spec.replicas}{"\n"}'
kubectl -n team-b get events --field-selector reason=FailedCreate -o jsonpath='{.items[0].message}{"\n"}'
```

```text output
resourcequota/pod-limit created
deployment.apps/web scaled
ready 3 of 5
Error creating: pods "web-…" is forbidden: exceeded quota: pod-limit, requested: pods=1, used: pods=3, limited: pods=3
```

`kubectl scale` सफल रहा — इसने केवल वांछित संख्या बदली। फिर ReplicaSet ने Pod बनाने की कोशिश की और quota ने उनमें से दो को अस्वीकार कर दिया; event इसका कारण बताता है। सीधे Pod बनाना तुरंत विफल होता है:

```bash run fails
kubectl -n team-b run extra --image=nginx:1.27-alpine
```

```text output
Error from server (Forbidden): pods "extra" is forbidden: exceeded quota: pod-limit, requested: pods=1, used: pods=3, limited: pods=3
```

### 6. सफ़ाई करें

```bash run
kind delete cluster --name devforge
```

## आम गलतियाँ

- **`-n` भूल जाना।** कमांड `default` namespace (या आपके context के namespace) में जाती हैं। `kubectl config view --minify | grep namespace` से जाँचें।
- **namespace को सुरक्षा की सीमा मान लेना।** वे नामों और नीतियों का दायरा तय करते हैं; अलगाव (isolation) के लिए इनके ऊपर RBAC और network policies चाहिए।
- **किसी Deployment का selector बदलना।** यह immutable है; अलग selector का मतलब है एक नया Deployment।
- **एक-दूसरे पर चढ़ते (overlapping) selector।** जिन दो कंट्रोलरों के selector एक ही Pod से मेल खाते हैं, वे उन पर आपस में खींचतान करते हैं। हर workload के लिए एक अद्वितीय लेबल (जैसे `app`) रखें।
- **डिफ़ॉल्ट के बिना quota।** CPU या memory का quota उन Pod को अस्वीकार कर देता है जो कोई requests घोषित नहीं करते; उन्हें डिफ़ॉल्ट देने के लिए एक LimitRange जोड़ें।

## असली सिस्टम में यह कहाँ आता है

टीमों को आमतौर पर हर एप्लिकेशन और environment के लिए एक namespace मिलता है, जिसे **Terraform** या कोई platform पाइपलाइन quota और RBAC के साथ बनाती है। `app`, `team` और `version` जैसे लेबल ही वह हैं जिनसे **Prometheus** metrics को समूह में रखता है, जिन पर log टूल फ़िल्टर करते हैं, और जिन्हें **Kubernetes** network policies चुनती हैं — वही लेबल, हर जगह इस्तेमाल होते हैं।
