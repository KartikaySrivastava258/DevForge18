---
lesson: kubernetes-ingress-and-gateway-api
track: kubernetes
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 3
title: ट्रैफ़िक क्लस्टर में कैसे आता है — LoadBalancer, Ingress और Gateway API
learning_objectives:
  - समझाएँ कि ClusterIP Service तक बाहर से क्यों नहीं पहुँचा जा सकता, और LoadBalancer Service इसमें क्या जोड़ती है।
  - एक ही प्रवेश बिंदु से दो Service तक HTTP ट्रैफ़िक route करें, पहले Ingress से और फिर Gateway और HTTPRoute से।
  - specification के precedence नियमों (पहले path, फिर headers) से अनुमान लगाएँ कि कौन-सा HTTPRoute नियम किसी अनुरोध को संभालेगा।
  - समझाएँ कि Kubernetes प्रोजेक्ट frozen Ingress API के बजाय Gateway API की सिफ़ारिश क्यों करता है।
self_check:
  - id: clusterip
    prompt: एक Service का type ClusterIP है। क्या आपके लैपटॉप का ब्राउज़र उस तक पहुँच सकता है?
    options:
      - { id: a, text: "हाँ, उसके cluster IP पर" }
      - { id: b, text: "नहीं — ClusterIP केवल क्लस्टर के अंदर routable है; बाहर के ट्रैफ़िक के लिए LoadBalancer या NodePort Service चाहिए, या उसके आगे एक Ingress/Gateway" }
      - { id: c, text: "केवल HTTPS पर" }
    explanation: लैब में केवल LoadBalancer Service, Ingress और Gateway को बाहरी पता मिलता है।
  - id: precedence
    prompt: एक HTTPRoute में path prefix /library के लिए, header x-campus north के साथ prefix / के लिए, और अकेले prefix / के लिए नियम हैं। x-campus north के साथ GET / को कौन-सा नियम संभालता है?
    options:
      - { id: a, text: "सूची का पहला नियम" }
      - { id: b, text: "header मिलान वाला / नियम: path prefix बराबर हैं, इसलिए ज़्यादा header मिलान वाला जीतता है" }
      - { id: c, text: "सादा / नियम, क्योंकि वह हर चीज़ से मेल खाता है" }
    explanation: specification मिलानों को इस क्रम में रखता है — exact path, सबसे लंबा prefix, method, फिर header मिलानों की संख्या। सूची का क्रम केवल बचे हुए बराबरी के मामलों का फ़ैसला करता है।
  - id: why-gateway
    prompt: Kubernetes प्रोजेक्ट नए काम के लिए Gateway API की सिफ़ारिश क्यों करता है?
    options:
      - { id: a, text: "Ingress हटा दिया गया है" }
      - { id: b, text: "Ingress frozen है (कोई नई सुविधा नहीं) और उसने उन्नत routing को कंट्रोलर-विशिष्ट annotations में धकेल दिया; Gateway API में typed routing (headers, weights, rewrites), ज़्यादा प्रोटोकॉल, और gateway चलाने वालों तथा route लिखने वालों के लिए अलग-अलग संसाधन हैं" }
      - { id: c, text: "Gateway ज़्यादा तेज़ है" }
    explanation: Ingress का समर्थन जारी है। Gateway API में भूमिकाओं का बँटवारा एक platform टीम को Gateway का स्वामित्व रखने देता है, जबकि एप्लिकेशन टीमें अपने HTTPRoute जोड़ती हैं।
---

## एक वाक्य में मूल विचार

Service, Pod को क्लस्टर के *अंदर* एक स्थिर पता देती हैं; उपयोगकर्ताओं को बाहर से अंदर आने देने के लिए आपको एक **LoadBalancer**, एक **Ingress**, या — आज का अनुशंसित तरीका — **HTTPRoutes** के साथ एक **Gateway** चाहिए, जो तय करते हैं कि हर अनुरोध किस Service को मिलेगा।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

एक स्कूल में कई कक्षाएँ हैं (Service)। आगंतुक गलियारों में यूँ ही नहीं घूम सकते; वे मुख्य द्वार पर आते हैं (**Gateway**)। द्वार पर एक बोर्ड पर नियम लिखे हैं (**HTTPRoutes**): "पुस्तकालय के पार्सल → पुस्तकालय; नॉर्थ कैंपस के बैज वाला कोई भी → पुस्तकालय; बाकी सब → टाइमटेबल दफ़्तर।" केयरटेकर द्वार बनाता और चलाता है; हर शिक्षक बोर्ड पर अपनी पंक्ति ख़ुद लिखता है।

यह उदाहरण कहाँ टूटता है: द्वार एक असली proxy है (यहाँ Envoy), जिसे एक कंट्रोलर उन नियमों से कुछ ही सेकंड में कॉन्फ़िगर कर देता है।

## यह कौन-सी समस्या हल करता है

हर Service को उसका अपना public load balancer देना महँगा और संभालने में कठिन है, और वह path या header के आधार पर route नहीं कर सकता। HTTP समझने वाला एक प्रवेश बिंदु एक ही पते से कई Service को सेवा देने, TLS को एक ही जगह terminate करने और canary रिलीज़ के लिए ट्रैफ़िक बाँटने देता है। यह काम सबसे पहले Ingress ने किया; उसकी routing सुविधाएँ कंट्रोलर-विशिष्ट annotations में चली गईं, इसलिए Gateway API ने उसकी जगह typed, portable संसाधन दिए।

## यह कैसे काम करता है

```diagram steps=kubernetes/traffic-entry
```

- **ClusterIP** (डिफ़ॉल्ट): केवल क्लस्टर के अंदर से पहुँचा जा सकता है। **LoadBalancer**: कोई क्लाउड — या, kind में, cloud-provider-kind — Service को एक बाहरी पता देता है।
- **Ingress** + एक Ingress कंट्रोलर: Service तक host और path के नियम। यह API frozen है: समर्थित है, लेकिन कोई नई सुविधा नहीं।
- **Gateway API**: एक **GatewayClass** (कौन-सा कंट्रोलर; इंफ्रास्ट्रक्चर प्रदाता सेट करता है), एक **Gateway** (listeners वाला प्रवेश बिंदु; क्लस्टर ऑपरेटर चलाता है) और **HTTPRoutes** (Gateway से जुड़े नियम; एप्लिकेशन डेवलपर लिखते हैं)।
- जब कई नियम मेल खाते हैं, तो सबसे विशिष्ट नियम जीतता है: exact path, फिर सबसे लंबा prefix, फिर method, फिर सबसे ज़्यादा header मिलान।

## ख़ुद करके देखें

> **लोकल लैब** — *Deployment, Pod और self-healing* पाठ के kind क्लस्टर `devforge` और उसके `web` Deployment पर चलती है। उसके बाद के पाठ अपने अंत में यह क्लस्टर हटा देते हैं, इसलिए अगर `kind get clusters` में `devforge` न दिखे, तो पहले उस पाठ के चरण दोहराएँ (क्लस्टर बनाएँ, फिर `web` बनाएँ और स्केल करें); DevForge के टेस्ट भी यह पाठ चलाने से पहले यही करते हैं। cloud-provider-kind, `kind` Docker नेटवर्क पर एक कंटेनर के रूप में चलता है और load balancers और gateways के लिए Envoy proxy कंटेनर शुरू करता है; ऐसा करने के लिए वह Docker socket माउंट करता है, जो सीखने वाली मशीन पर स्वीकार्य है, लेकिन इससे उसे Docker का पूरा नियंत्रण मिल जाता है — किसी ऐसी इमेज के साथ ऐसा कभी न करें जिस पर आपको भरोसा न हो। यहाँ की हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है; आख़िरी चरण सब कुछ हटा देता है।

### 1. cloud-provider-kind शुरू करें

```bash run
CPK=registry.k8s.io/cloud-provider-kind/cloud-controller-manager:v0.12.0@sha256:1b97632e5dfec8f83c7e970cf18cedb9e6b707e272011d712cabf6ab59d323c9
docker pull -q "$CPK" > /dev/null   # pull first, so docker run prints no download progress
docker run -d --name devforge-cpk --network kind -v /var/run/docker.sock:/var/run/docker.sock "$CPK" > /dev/null
for i in $(seq 1 60); do kubectl get gatewayclass cloud-provider-kind > /dev/null 2>&1 && break; sleep 2; done
kubectl get gatewayclass -o custom-columns=NAME:.metadata.name,CONTROLLER:.spec.controllerName
kubectl get ingressclass -o custom-columns=NAME:.metadata.name,CONTROLLER:.spec.controller
```

```text output
NAME                  CONTROLLER
cloud-provider-kind   kind.sigs.k8s.io/gateway-controller
NAME                  CONTROLLER
cloud-provider-kind   kind.sigs.k8s.io/ingress-controller
```

इसने Gateway API की resource definitions इंस्टॉल कीं और ख़ुद को GatewayClass और IngressClass, दोनों के रूप में पंजीकृत किया।

### 2. दो Service, जिन तक केवल क्लस्टर के अंदर से पहुँचा जा सकता है

```bash run
kubectl create namespace traffic-lab
n="-n traffic-lab"
for svc in timetable library; do
  kubectl $n create deployment "$svc" --image=busybox:1.37 -- sh -c \
    "mkdir -p /www/library && echo 'hello from the $svc service' | tee /www/index.html > /www/library/index.html && httpd -f -p 8080 -h /www" > /dev/null
  kubectl $n expose deployment "$svc" --port=80 --target-port=8080 > /dev/null
done
for svc in timetable library; do kubectl $n rollout status "deployment/$svc" --timeout=180s > /dev/null; done
kubectl $n get services -o custom-columns=NAME:.metadata.name,TYPE:.spec.type,EXTERNAL-ADDRESS:.status.loadBalancer.ingress[0].ip
```

```text output
namespace/traffic-lab created
NAME        TYPE        EXTERNAL-ADDRESS
library     ClusterIP   <none>
timetable   ClusterIP   <none>
```

हर Service का एक cluster IP है, लेकिन क्लस्टर के बाहर की कोई भी चीज़ उसका इस्तेमाल नहीं कर सकती।

### 3. एक LoadBalancer Service

```bash run
kubectl $n expose deployment timetable --name=timetable-lb --type=LoadBalancer --port=80 --target-port=8080 > /dev/null
for i in $(seq 1 60); do lb=$(kubectl $n get service timetable-lb -o jsonpath='{.status.loadBalancer.ingress[0].ip}'); [ -n "$lb" ] && break; sleep 2; done
for i in $(seq 1 30); do curl -s -m 2 "http://$lb/" > /dev/null && break; sleep 2; done
curl -s "http://$lb/"
```

```text output
hello from the timetable service
```

cloud-provider-kind ने क्लाउड की भूमिका निभाई: उसने Service को एक बाहरी पता दिया और उसके लिए एक Envoy proxy शुरू किया। किसी क्लाउड में ऐसी हर Service का मतलब आमतौर पर एक सशुल्क load balancer होता है — एक सेवा के लिए ठीक है, बीस के लिए महँगा।

### 4. एक Ingress: एक प्रवेश बिंदु, path के अनुसार नियम

```bash run
kubectl $n create ingress campus --rule="/library*=library:80" --rule="/*=timetable:80" > /dev/null
for i in $(seq 1 60); do ing=$(kubectl $n get ingress campus -o jsonpath='{.status.loadBalancer.ingress[0].ip}'); [ -n "$ing" ] && curl -s -m 2 "http://$ing/" > /dev/null && break; sleep 2; done
echo "/          -> $(curl -s "http://$ing/")"
echo "/library/  -> $(curl -s "http://$ing/library/")"
```

```text output
/          -> hello from the timetable service
/library/  -> hello from the library service
```

एक पता, दो Service। Ingress, host और path के नियम संभालता है; इससे आगे की कोई भी चीज़ (headers, weights, rewrites) हर कंट्रोलर के अपने annotations पर निर्भर करती है — इसीलिए इस API को frozen करके बदल दिया गया।

### 5. एक Gateway और एक HTTPRoute

```bash run
cat > gateway.yaml <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway                     # the entry point (owned by the cluster operator)
metadata:
  name: campus
  namespace: traffic-lab
spec:
  gatewayClassName: cloud-provider-kind
  listeners:
    - name: http
      protocol: HTTP
      port: 80
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute                   # the routing rules (owned by application developers)
metadata:
  name: campus-routes
  namespace: traffic-lab
spec:
  parentRefs:
    - name: campus
  rules:
    - matches:
        - path: { type: PathPrefix, value: /library }
      backendRefs:
        - { name: library, port: 80 }
    - matches:
        - path: { type: PathPrefix, value: / }
          headers:
            - { name: x-campus, value: north }
      backendRefs:
        - { name: library, port: 80 }
    - matches:
        - path: { type: PathPrefix, value: / }
      backendRefs:
        - { name: timetable, port: 80 }
EOF
kubectl apply -f gateway.yaml
kubectl $n wait --for=condition=Programmed gateway/campus --timeout=180s
# The route's status is written separately, a moment later: wait for it rather than sampling once.
kubectl $n wait --for=jsonpath='{.status.parents[0].conditions[?(@.type=="ResolvedRefs")].status}'=True httproute/campus-routes --timeout=120s > /dev/null
kubectl $n get httproute campus-routes -o jsonpath='{range .status.parents[0].conditions[*]}{.type}={.status}{"\n"}{end}'
```

```text output
gateway.gateway.networking.k8s.io/campus created
httproute.gateway.networking.k8s.io/campus-routes created
gateway.gateway.networking.k8s.io/campus condition met
Accepted=True
ResolvedRefs=True
```

`Programmed` का मतलब है कि कंट्रोलर ने Gateway के लिए एक proxy कॉन्फ़िगर कर दिया है; `Accepted` और `ResolvedRefs` का मतलब है कि route उससे जुड़ गया है और दोनों Service मौजूद हैं। अब तीन अनुरोध भेजें:

```bash run
gw=$(kubectl $n get gateway campus -o jsonpath='{.status.addresses[0].value}')
for i in $(seq 1 30); do curl -s -m 2 "http://$gw/" > /dev/null && break; sleep 2; done
echo "GET /                      -> $(curl -s "http://$gw/")"
echo "GET /library/              -> $(curl -s "http://$gw/library/")"
echo "GET / with x-campus: north -> $(curl -s -H 'x-campus: north' "http://$gw/")"
```

```text output
GET /                      -> hello from the timetable service
GET /library/              -> hello from the library service
GET / with x-campus: north -> hello from the library service
```

- `/library/` ने `/` से पहले लंबे prefix, `/library`, से मिलान किया।
- header वाला `/` बराबर prefix वाले दो नियमों से मेल खाया; **ज़्यादा header मिलान** वाला नियम जीता — जैसा specification कहता है, सूची में क्रम चाहे जो हो।

### 6. सफ़ाई करें

```bash run
kubectl delete namespace traffic-lab --wait=true > /dev/null
# cloud-provider-kind removes the proxy containers of deleted load balancers and gateways.
for i in $(seq 1 30); do [ -z "$(docker ps -aq --filter name=kindccm)" ] && break; sleep 2; done
echo "proxy containers left: $(docker ps -aq --filter name=kindccm | wc -l | tr -d ' ')"
docker rm -f devforge-cpk > /dev/null
kind delete cluster --name devforge
```

```text output
proxy containers left: 0
…
```

## आम गलतियाँ

- **हर microservice के लिए एक LoadBalancer Service।** महँगा और संभालना असंभव; आगे एक Gateway रखें और route करें।
- **नए काम के लिए Ingress चुनना।** यह अब भी काम करता है, लेकिन frozen है; Gateway API से शुरू करें, और Ingress संसाधनों को आधिकारिक migration guide की मदद से migrate करें।
- **route की status जाँचना भूल जाना।** `parentRefs` में टाइपिंग की गलती या कोई गायब Service, route को `Accepted` या `ResolvedRefs` नहीं होने देती, और ट्रैफ़िक बस कभी पहुँचता ही नहीं।
- **यह मान लेना कि नियमों का क्रम फ़ैसला करता है।** पहले विशिष्टता फ़ैसला करती है (path, method, headers, query); क्रम केवल बराबरी के मामलों का फ़ैसला करता है।
- **लापरवाही से Docker socket माउंट करना।** cloud-provider-kind जैसे टूल को अपनी बनावट के कारण इसकी ज़रूरत होती है; साझा या production मशीनों पर इसका मतलब है होस्ट का पूरा नियंत्रण।

## असली सिस्टम में यह कहाँ आता है

क्लाउड अपने load balancers से Gateway लागू करते हैं; टीमें Envoy Gateway, Istio या NGINX Gateway Fabric भी चलाती हैं। GatewayClass और Gateway आमतौर पर **Terraform** बनाता है, एप्लिकेशन टीमें अपने **GitHub Actions** डिप्लॉयमेंट के साथ HTTPRoute भेजती हैं, TLS को Gateway पर terminate किया जाता है (जैसा **Nginx** अपने ट्रैक में करता है), और जो कुछ उससे होकर गुज़रता है, उसे **Prometheus** और **OpenTelemetry** मापते हैं।
