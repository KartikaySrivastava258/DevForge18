---
lesson: kubernetes-rbac-and-network-policies
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: RBAC और network policies
learning_objectives:
  - Role और RoleBinding की मदद से किसी workload के ServiceAccount को ठीक उतनी ही API अनुमतियाँ दें जितनी उसे चाहिए।
  - kubectl auth can-i से पहले और बाद में अनुमतियाँ जाँचें, और Forbidden त्रुटि को पढ़ें।
  - दिखाएँ कि डिफ़ॉल्ट रूप से Pod हर दूसरे Pod से ट्रैफ़िक स्वीकार करते हैं, और NetworkPolicy से उसे सीमित करें।
  - समझाएँ कि दोनों परतें क्यों ज़रूरी हैं — कौन Kubernetes API को कॉल कर सकता है, और कौन किससे कनेक्ट कर सकता है।
self_check:
  - id: additive
    prompt: एक RoleBinding किसी ServiceAccount को pod-reader Role देता है। आप उसे किसी एक खास namespace में pods पढ़ने से कैसे रोकेंगे?
    options:
      - { id: a, text: "उस namespace के लिए एक deny नियम जोड़ें" }
      - { id: b, text: "RBAC में deny नियम नहीं होते: केवल वही दें जो ज़रूरी है, वहीं जहाँ ज़रूरी है — जिस namespace को चाहिए उसमें एक Role और RoleBinding, न कि पूरे क्लस्टर के लिए binding" }
      - { id: c, text: "ServiceAccount का token हटा दें" }
    explanation: अनुमतियाँ केवल जुड़ती हैं। Role एक namespace तक सीमित होता है, इसलिए उसे एक namespace में bind करने से कहीं और कुछ नहीं मिलता — लैब में default namespace के लिए can-i जाँच no कहती है।
  - id: default-network
    prompt: बिना किसी NetworkPolicy वाले namespace में दो Pod हैं। क्या एक दूसरे से कनेक्ट कर सकता है?
    options:
      - { id: a, text: "नहीं, namespace Pod को अलग-थलग रखते हैं" }
      - { id: b, text: "हाँ — डिफ़ॉल्ट रूप से हर Pod हर दूसरे Pod से कनेक्शन स्वीकार करता है; अलगाव तभी शुरू होता है जब कोई नीति उस Pod को चुनती है" }
      - { id: c, text: "केवल तब, जब उनका कोई लेबल साझा हो" }
    explanation: नीति लागू होने तक लैब का intruder Pod, web Pod तक पहुँचता है। एक आम आधार-रेखा है हर namespace के लिए एक default-deny नीति, और फिर स्पष्ट अनुमतियाँ।
  - id: two-layers
    prompt: web Pod एक NetworkPolicy से सुरक्षित है। फिर भी उसके ServiceAccount को RBAC से सीमित क्यों करें?
    options:
      - { id: a, text: "कोई ज़रूरत नहीं, एक परत काफ़ी है" }
      - { id: b, text: "दोनों अलग-अलग चीज़ों की रक्षा करते हैं: NetworkPolicy नियंत्रित करती है कि कौन-से Pod किनसे कनेक्ट कर सकते हैं; RBAC नियंत्रित करता है कि कोई पहचान Kubernetes API के ज़रिए क्या कर सकती है (Secret पढ़ना, Pod हटाना)। समझौता किया गया (compromised) Pod दोनों से सीमित रहता है" }
      - { id: c, text: "RBAC नेटवर्क को तेज़ बनाता है" }
    explanation: सुरक्षा की कई परतें (defence in depth) — किसी एक Pod में घुसा हमलावर न तो हर सेवा तक पहुँच पाए, न ही API के ज़रिए क्लस्टर को नियंत्रित कर पाए।
---

## एक वाक्य में मूल विचार

क्लस्टर के अंदर न्यूनतम अधिकार (least privilege) की दो परतें हैं: **RBAC** तय करता है कि कोई पहचान Kubernetes API के ज़रिए क्या कर सकती है, और **NetworkPolicies** तय करती हैं कि कौन-से Pod किनसे कनेक्ट कर सकते हैं — और डिफ़ॉल्ट रूप से दोनों अलग-अलग तरीकों से पूरी तरह खुले होते हैं।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

स्कूल में प्रीफ़ेक्ट का बैज उसे उपस्थिति सूची देखने देता है, लेकिन अंक बदलने नहीं देता (**RBAC**: दफ़्तर में आप क्या कर सकते हैं)। और संगीत कक्ष पर एक बोर्ड लगा है "केवल गायक मंडली के सदस्य" (**network policy**: कौन अंदर आ सकता है)। बैज से दरवाज़े नहीं खुलते, और दरवाज़े का बोर्ड दफ़्तर के अधिकार नहीं देता — अच्छी तरह चलने वाला स्कूल दोनों का इस्तेमाल करता है।

यह उदाहरण कहाँ टूटता है: RBAC बंद से शुरू होता है (बैज नहीं, तो अधिकार नहीं), लेकिन Kubernetes नेटवर्किंग खुले से शुरू होती है — हर दरवाज़ा तब तक खुला रहता है जब तक कोई नीति उस पर ताला न लगा दे।

## यह कौन-सी समस्या हल करता है

workloads, Kubernetes API से (कॉन्फ़िगरेशन पढ़ने, Pod पर नज़र रखने, चीज़ों को scale करने के लिए) और आपस में बात करते हैं। अगर एक Pod से समझौता हो जाए (compromised) — कोई कमज़ोर dependency, कोई लीक हुआ token — तो API के व्यापक अधिकार हमलावर को हर Secret पढ़ने या workloads हटाने देते हैं, और खुली नेटवर्किंग उसे हर डेटाबेस को टटोलने देती है। RBAC और NetworkPolicies उस दायरे को छोटा करते हैं जहाँ तक एक compromised Pod पहुँच सकता है।

## यह कैसे काम करता है

```diagram steps=kubernetes/rbac-netpol
```

- **ServiceAccount** Pod के लिए एक पहचान है। **Role** एक namespace के संसाधनों पर अनुमत क्रियाओं (verbs) की सूची देता है; **RoleBinding** उसे subjects को देता है। (ClusterRole और ClusterRoleBinding यही काम पूरे क्लस्टर के लिए करते हैं।) अनुमतियाँ केवल जुड़ती हैं — कोई deny नियम नहीं होते।
- `kubectl auth can-i <verb> <resource> --as=system:serviceaccount:<ns>:<name>` API server से पूछता है कि कोई पहचान क्या कर सकती है।
- डिफ़ॉल्ट रूप से Pod कहीं से भी कनेक्शन स्वीकार करता है। जो **NetworkPolicy** किसी Pod को चुनती है और `policyTypes` में `Ingress` सूचीबद्ध करती है, वह उसे अलग-थलग कर देती है: केवल उसके `from` नियमों से मेल खाने वाले कनेक्शन अनुमत होते हैं। नीतियों के लिए एक ऐसा network plugin चाहिए जो उन्हें लागू करे (kind का plugin ऐसा करता है)।

## ख़ुद करके देखें

> **लोकल लैब** — *Deployment, Pod और self-healing* पाठ के kind क्लस्टर `devforge` और उसके `web` Deployment पर चलती है। उसके बाद के पाठ अपने अंत में यह क्लस्टर हटा देते हैं, इसलिए अगर `kind get clusters` में `devforge` न दिखे, तो पहले उस पाठ के चरण दोहराएँ (क्लस्टर बनाएँ, फिर `web` बनाएँ और स्केल करें); DevForge के टेस्ट भी यह पाठ चलाने से पहले यही करते हैं। यहाँ की हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है; आख़िरी चरण क्लस्टर हटा देता है।

### 1. ठीक एक अनुमति वाली पहचान

```bash run
kubectl create namespace rbac-lab
n="-n rbac-lab"
kubectl $n create serviceaccount reporter
kubectl $n create role pod-reader --verb=get,list,watch --resource=pods
kubectl $n create rolebinding reporter-reads-pods --role=pod-reader --serviceaccount=rbac-lab:reporter
```

```text output
namespace/rbac-lab created
serviceaccount/reporter created
role.rbac.authorization.k8s.io/pod-reader created
rolebinding.rbac.authorization.k8s.io/reporter-reads-pods created
```

एक रिपोर्टिंग टूल को Pod की सूची देखनी है — और कुछ नहीं। API server से पूछें कि `reporter` क्या कर सकता है:

```bash run
as="--as=system:serviceaccount:rbac-lab:reporter"
for check in "list pods -n rbac-lab" "delete pods -n rbac-lab" "list secrets -n rbac-lab" "list pods -n default"; do
  echo "$check: $(kubectl auth can-i $check $as)"
done
```

```text output
list pods -n rbac-lab: yes
delete pods -n rbac-lab: no
list secrets -n rbac-lab: no
list pods -n default: no
```

Role एक namespace तक सीमित है, इसलिए binding से `default` में कुछ नहीं मिलता, और कहीं भी Pod पढ़ने से आगे कुछ नहीं।

### 2. ServiceAccount के रूप में काम करना

```bash run
kubectl $n run web --image=nginx:1.27-alpine --labels=app=web > /dev/null
kubectl $n wait --for=condition=Ready pod/web --timeout=180s > /dev/null
kubectl $n get pods $as -o custom-columns=NAME:.metadata.name --no-headers
```

```text output
web
```

```bash run fails
kubectl $n delete pod web $as
```

```text output
Error from server (Forbidden): pods "web" is forbidden: User "system:serviceaccount:rbac-lab:reporter" cannot delete resource "pods" in API group "" in the namespace "rbac-lab"
```

त्रुटि पहचान, क्रिया (verb), संसाधन और namespace का नाम बताती है — ठीक वही, जो किसी एप्लिकेशन को API से `403` मिलने पर जाँचना चाहिए।

### 3. नेटवर्किंग डिफ़ॉल्ट रूप से खुली है

```bash run
kubectl $n expose pod web --port=80 > /dev/null
kubectl $n run frontend --image=busybox:1.37 --labels=app=frontend -- sleep 3600 > /dev/null
kubectl $n run intruder --image=busybox:1.37 --labels=app=intruder -- sleep 3600 > /dev/null
kubectl $n wait --for=condition=Ready pod/frontend pod/intruder --timeout=180s > /dev/null
reach() { kubectl $n exec "$1" -- wget -qO /dev/null -T 2 http://web > /dev/null 2>&1 && echo "$1 -> web: allowed" || echo "$1 -> web: blocked"; }
reach frontend
reach intruder
```

```text output
frontend -> web: allowed
intruder -> web: allowed
```

कोई भी Pod `web` तक पहुँच सकता है — वह भी, जिसका वहाँ कोई काम नहीं है।

### 4. केवल frontend कनेक्ट कर सकता है

```bash run
cat > policy.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: web-only-from-frontend
  namespace: rbac-lab
spec:
  podSelector:
    matchLabels: { app: web }       # the Pods this policy protects
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector:
            matchLabels: { app: frontend }
      ports:
        - { protocol: TCP, port: 80 }
EOF
kubectl apply -f policy.yaml
# The network plugin applies the policy within moments; wait for the intruder to be blocked.
for i in $(seq 1 30); do [ "$(reach intruder)" = "intruder -> web: blocked" ] && break; sleep 1; done
reach frontend
reach intruder
```

```text output
networkpolicy.networking.k8s.io/web-only-from-frontend created
frontend -> web: allowed
intruder -> web: blocked
```

- नीति `app=web` को चुनती है और `Ingress` सूचीबद्ध करती है, इसलिए आने वाले ट्रैफ़िक के लिए `web` अब अलग-थलग है; केवल `app=frontend` लेबल वाले Pod, पोर्ट 80 पर, कनेक्ट कर सकते हैं।
- चुनाव **लेबल** से होता है: जो Pod अपने लेबल ख़ुद बदल सके, वह अंदर आ सकता है — RBAC को कड़ा रखने का यह एक और कारण है (कौन Pod बना या बदल सकता है)।

### 5. सफ़ाई करें

```bash run
kind delete cluster --name devforge
```

## आम गलतियाँ

- **"काम चलाने के लिए" `cluster-admin` bind कर देना।** Forbidden संदेश में छूटी हुई क्रिया (verb) और संसाधन ढूँढें और केवल वही दें।
- **हर चीज़ के लिए namespace का `default` ServiceAccount इस्तेमाल करना।** हर workload को उसका अपना ServiceAccount दें, और जो Pod कभी API को कॉल नहीं करते, उनके लिए `automountServiceAccountToken: false` सेट करें।
- **यह मान लेना कि NetworkPolicies हर जगह काम करती हैं।** उन्हें लागू करने वाले plugin के बिना वे स्वीकार तो कर ली जाती हैं, पर चुपचाप अनदेखी कर दी जाती हैं।
- **ingress की अनुमति देना, लेकिन egress और DNS भूल जाना।** egress default-deny, DNS lookups को भी रोक देता है, जब तक आप क्लस्टर DNS तक ट्रैफ़िक की अनुमति न दें।
- **ऐसी नीतियाँ जो कुछ भी नहीं चुनतीं।** `matchLabels` में टाइपिंग की गलती किसी भी Pod की रक्षा नहीं करती; यहाँ की तरह, ऐसे Pod से जाँचें जिसे रोका जाना चाहिए।

## असली सिस्टम में यह कहाँ आता है

platform टीमें हर एप्लिकेशन के लिए एक namespace बनाती हैं, जिसमें एक default-deny NetworkPolicy और सीमित Roles होते हैं, जो अक्सर **GitHub Actions** पाइपलाइनों में **Terraform** या Helm से बनाए जाते हैं। **Prometheus** को targets खोजने के लिए एक ClusterRole चाहिए, और उन्हें scrape करने के लिए अपनी network policy; **PostgreSQL** या **Kafka** के operators अपने RBAC नियमों के साथ आते हैं — इंस्टॉल करने से पहले उन्हें पढ़ें।
