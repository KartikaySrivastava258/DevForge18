---
lesson: docker-multi-stage-builds
track: docker
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: Multi-stage build और छोटी इमेज
learning_objectives:
  - एक multi-stage Dockerfile लिखें, जो एक stage में प्रोग्राम बनाए और एक छोटे final stage में केवल नतीजा भेजे।
  - single-stage और multi-stage इमेज के आकार और सामग्री की तुलना करें, और समझाएँ कि यह अंतर कहाँ से आता है।
  - --target से कोई एक चुना हुआ stage बिल्ड करें, उदाहरण के लिए टेस्ट चलाने के लिए या toolchain वाली डीबगिंग इमेज पाने के लिए।
  - final stage के लिए बेस इमेज (scratch, distroless या कोई छोटा distribution) चुनें और समझाएँ कि हर विकल्प में क्या छूट जाता है।
self_check:
  - id: what-ships
    prompt: एक Dockerfile में FROM golang वाला एक build stage है, जिसमें आपका सोर्स और कंपाइलर है, और एक distroless इमेज से शुरू होने वाला final stage है, जो COPY --from=build /out/app /app चलाता है। जो इमेज आप पुश करते हैं, उसमें क्या है?
    options:
      - { id: a, text: "दोनों stages का सब कुछ, क्योंकि दोनों एक ही Dockerfile में हैं" }
      - { id: b, text: "distroless बेस इमेज की फ़ाइलें और /app — कंपाइलर और सोर्स build stage में ही रह जाते हैं" }
      - { id: c, text: "केवल /app, बिना किसी बेस इमेज के" }
    explanation: इमेज आख़िरी stage होती है (या वह stage जिसका नाम --target से दिया गया हो)। पहले के stages केवल चीज़ें बनाने की जगह हैं; COPY --from ठीक वही फ़ाइलें आगे ले जाता है जिनका आप नाम देते हैं। आपने लैब में इसे मापा था — कंपाइलर और सोर्स छोटी इमेज में नहीं थे।
  - id: target-tests
    prompt: आपके Dockerfile में build, test (FROM build, RUN go test) और एक final stage है। CI में आप चाहते हैं कि टेस्ट चलें और विफल होने पर पाइपलाइन रुक जाए। BuildKit के साथ कौन-सी कमांड ऐसा करती है?
    options:
      - { id: a, text: "docker build -t app . — BuildKit हमेशा हर stage चलाता है" }
      - { id: b, text: "docker build --target test . — यह test stage और जिस build stage पर वह निर्भर है उसे बिल्ड करती है, और go test विफल होने पर विफल हो जाती है" }
      - { id: c, text: "docker run app go test" }
    explanation: BuildKit केवल वही stages बिल्ड करता है जिन पर target निर्भर है, इसलिए final stage का सामान्य बिल्ड test stage को छोड़ देता है। उसे --target test से नाम दें (जैसा लैब में किया, जहाँ एक टूटे टेस्ट ने बिल्ड रोक दिया था), फिर final इमेज बिल्ड करें।
  - id: scratch-or-distroless
    prompt: आपकी Go सर्विस HTTPS API कॉल करती है, और आप सबसे छोटी final इमेज चाहते हैं जो फिर भी काम करे। gcr.io/distroless/static, scratch की तुलना में final बेस के रूप में बेहतर क्यों हो सकती है?
    options:
      - { id: a, text: "Distroless में डीबगिंग के लिए एक shell होता है" }
      - { id: b, text: "Distroless static वे फ़ाइलें जोड़ती है जिनकी एक static प्रोग्राम को आमतौर पर फिर भी ज़रूरत होती है — CA certificates, time-zone डेटा, /tmp और /etc/passwd की एक entry — और फिर भी बहुत छोटी रहती है; scratch पूरी तरह ख़ाली है" }
      - { id: c, text: "scratch इमेज Go प्रोग्राम नहीं चला सकतीं" }
    explanation: एक static Go बाइनरी scratch पर चल जाती है, लेकिन HTTPS को सर्वरों की जाँच के लिए CA certificates चाहिए, और time zones को tzdata चाहिए। distroless static इमेज ये (और एक nonroot variant) देती है, बिना shell या package manager के। वरना ये फ़ाइलें आपको ख़ुद scratch में कॉपी करनी पड़तीं।
---

## एक वाक्य में मूल विचार

**multi-stage build** एक ही Dockerfile में कई `FROM` निर्देशों का इस्तेमाल करता है: शुरुआती **stages** में प्रोग्राम बनाने या टेस्ट करने के लिए ज़रूरी टूल होते हैं, और **final stage** एक छोटी बेस इमेज से शुरू होकर `COPY --from` से केवल तैयार प्रोग्राम कॉपी करता है, इसलिए कंपाइलर, सोर्स कोड और बिल्ड कैश कभी उस इमेज तक नहीं पहुँचते जिसे आप भेजते हैं।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

आप आरी, गोंद और बचे हुए लकड़ी के टुकड़ों से भरी एक वर्कशॉप में चिड़िया का घर बनाते हैं। जब आप वह चिड़िया का घर अपनी दादी को देते हैं, तो आप उन्हें पूरी वर्कशॉप डाक से नहीं भेजते — आप चिड़िया के घर को एक डिब्बे में रखते हैं और केवल वही भेजते हैं।

**वर्कशॉप** build stage है, **डिब्बा** छोटी final इमेज है, और **वर्कशॉप से केवल चिड़िया का घर निकालना** `COPY --from` है।

यह उदाहरण कहाँ टूटता है: वर्कशॉप गायब नहीं होती। Docker build stage को अपनी बिल्ड कैश में रखता है, ताकि अगला बिल्ड उसे दोबारा इस्तेमाल कर सके, और ज़रूरत पड़ने पर आप ख़ुद वर्कशॉप को भी एक इमेज के रूप में माँग सकते हैं (`--target`)।

## यह कौन-सी समस्या हल करता है

किसी compiled भाषा को प्रोग्राम बनाने के लिए कंपाइलर, लाइब्रेरी और सोर्स कोड चाहिए, लेकिन चलते हुए प्रोग्राम को आमतौर पर केवल नतीजे की ज़रूरत होती है। single-stage Dockerfile में बिल्ड के दौरान इस्तेमाल हुई हर चीज़ इमेज में पहुँच जाती है: सैकड़ों मेगाबाइट, जिन्हें हर सर्वर और हर CI जॉब को डाउनलोड करना और रखना पड़ता है, और कई अतिरिक्त प्रोग्राम, जिनका इस्तेमाल घुसपैठ करने वाला हमलावर कर सकता है। किसी बाद के `RUN` में टूल मिटाने से मदद नहीं मिलती, क्योंकि पहले की लेयर इमेज में बनी रहती हैं।

multi-stage build, बनाने और भेजने, दोनों को एक ही Dockerfile और एक ही `docker build` कमांड में रखता है, और इमेज में केवल वही होता है जो आख़िरी stage उसमें रखता है।

## यह कैसे काम करता है

```diagram steps=docker/multi-stage
```

- हर `FROM` अपनी बेस इमेज के साथ एक नया **stage** शुरू करता है। Docker के शब्दों में: "With multi-stage builds, you use multiple `FROM` statements in your Dockerfile." (multi-stage build में आप अपने Dockerfile में कई FROM statements इस्तेमाल करते हैं।)
- `AS` से stage को नाम दें: `FROM golang:… AS build`। बाद के stages उसे इसी नाम से बुलाते हैं — यह उसकी संख्या से ज़्यादा पढ़ने लायक है, और stages जोड़ने या उनका क्रम बदलने पर भी काम करता रहता है।
- `COPY --from=build /out/hello /hello` आपके प्रोजेक्ट फ़ोल्डर के बजाय किसी दूसरे stage से फ़ाइल कॉपी करता है। `--from` किसी इमेज का नाम भी स्वीकार करता है, जैसे Docker के दस्तावेज़ीकरण में `COPY --from=nginx:latest /etc/nginx/nginx.conf /nginx.conf`, ताकि किसी प्रकाशित इमेज से एक फ़ाइल ली जा सके।
- कोई stage किसी पहले के stage से शुरू हो सकता है: `FROM build AS test` build stage की बनाई हर चीज़ के साथ शुरू होता है और उसमें टेस्ट जोड़ता है।
- डिफ़ॉल्ट रूप से **आख़िरी stage** इमेज बनता है। `docker build --target test` इसके बजाय आपके बताए stage पर रुक जाता है।
- **कौन-से stages चलेंगे, यह builder पर निर्भर करता है।** BuildKit, Docker का डिफ़ॉल्ट builder, "only builds the stages that the target stage depends on" (केवल उन stages को बिल्ड करता है जिन पर target stage निर्भर है): यहाँ final stage बिल्ड करने पर test stage छूट जाता है, क्योंकि उससे कुछ भी कॉपी नहीं होता। पुराना legacy builder "processes all stages of a Dockerfile leading up to the selected `--target`" (चुने गए target तक Dockerfile के सभी stages को प्रोसेस करता है)। BuildKit के साथ टेस्ट को `--target test` से स्पष्ट रूप से चलाएँ — सामान्य बिल्ड उन्हें नहीं चलाता।
- **final बेस इमेज** तय करती है कि और क्या भेजा जाएगा। `scratch` ख़ाली है। **distroless** इमेज में "only your application and its runtime dependencies" (केवल आपका एप्लिकेशन और उसकी runtime डिपेंडेंसी) होती हैं — न package manager, न shell; `gcr.io/distroless/static` उन प्रोग्रामों के लिए, जिन्हें C लाइब्रेरी की ज़रूरत नहीं है, CA certificates, time-zone डेटा, एक `/tmp` फ़ोल्डर और एक `/etc/passwd` entry जोड़ती है। Alpine जैसा कोई छोटा distribution एक shell और एक package manager रखता है, जो डीबगिंग में मदद करता है और कुछ मेगाबाइट का ख़र्च लाता है।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Docker चाहिए। पहले बिल्ड पर यह Go इमेज (`golang:1.27.3-alpine3.24`, डाउनलोड में लगभग 75 MB और डिस्क पर 250 MB) और distroless static इमेज (3 MB से कम) डाउनलोड करता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है, और आख़िरी चरण इसकी बनाई इमेज हटा देता है।

### 1. एक छोटा Go प्रोग्राम और एक single-stage इमेज

```bash run
mkdir -p multistage-lab && cd multistage-lab
printf 'module example.com/hello\n\ngo 1.27\n' > go.mod
cat > main.go <<'EOF'
package main

import (
	"fmt"
	"os"
)

func greeting(name string) string {
	return "Hello, " + name + "! I run from a small image."
}

func main() {
	name := "DevForge"
	if len(os.Args) > 1 {
		name = os.Args[1]
	}
	fmt.Println(greeting(name))
}
EOF
cat > main_test.go <<'EOF'
package main

import "testing"

func TestGreeting(t *testing.T) {
	want := "Hello, Asha! I run from a small image."
	if got := greeting("Asha"); got != want {
		t.Errorf("greeting() = %q, want %q", got, want)
	}
}
EOF
cat > Dockerfile.single <<'EOF'
FROM golang:1.27.3-alpine3.24@sha256:fa3d596898d9f126af7c01d14ee7597bab3f39cccf392ef36b69fe77cd681f18
WORKDIR /src
COPY go.mod *.go ./
RUN CGO_ENABLED=0 go build -o /usr/local/bin/hello .
ENTRYPOINT ["hello"]
EOF
build() { docker build -q "$@" > build.log 2>&1 || { cat build.log; return 1; }; }
build -f Dockerfile.single -t hello-go:single .
docker run --rm hello-go:single
```

```text output
Hello, DevForge! I run from a small image.
```

- बेस इमेज **टैग और digest**, दोनों से तय की गई है: लोग वर्ज़न पढ़ते हैं, और Docker ठीक वही इमेज इस्तेमाल करता है।
- `CGO_ENABLED=0` Go से कहता है कि वह C toolchain का इस्तेमाल न करे, ताकि प्रोग्राम C लाइब्रेरी पर निर्भर न रहे — चरण 2 में आपको इसकी ज़रूरत पड़ेगी।
- `build` builder के संदेशों को `build.log` में रखता है और उन्हें केवल तब दिखाता है जब कोई बिल्ड विफल हो। नए टर्मिनल में इसे फिर से परिभाषित करें।

### 2. वही प्रोग्राम, stages में बना हुआ

```bash run
cat > Dockerfile <<'EOF'
# Stage 1: everything needed to build the program.
FROM golang:1.27.3-alpine3.24@sha256:fa3d596898d9f126af7c01d14ee7597bab3f39cccf392ef36b69fe77cd681f18 AS build
WORKDIR /src
COPY go.mod *.go ./
RUN CGO_ENABLED=0 go build -o /out/hello .

# Stage 2: the tests, run only when asked for (--target test).
FROM build AS test
RUN go test ./...

# Stage 3: only what is needed to run. This is the image you ship.
FROM gcr.io/distroless/static-debian13:nonroot@sha256:aafe993665bf6200db38a02c11a9351e782a84b6a45e7f33b6695638c88e3931
COPY --from=build /out/hello /hello
ENTRYPOINT ["/hello"]
EOF
build -t hello-go:small .
docker run --rm hello-go:small Asha
docker image ls hello-go --format '{{.Repository}}:{{.Tag}} {{.Size}}' | sort
```

```text output
Hello, Asha! I run from a small image.
hello-go:single …MB
hello-go:small …MB
```

- final stage एक distroless इमेज से `FROM` शुरू होता है और build stage से ठीक एक फ़ाइल पाता है।
- जब यह पाठ रिकॉर्ड किया गया था (x86-64, Docker Engine 29.1.3), तब single-stage इमेज 287 MB की थी और multi-stage इमेज 4.72 MB की — एक ही प्रोग्राम के लिए लगभग 60 गुना छोटी। आपके आकार आपके कंप्यूटर के आर्किटेक्चर और Docker के इमेज रखने के तरीके पर निर्भर करते हैं, इसलिए पाठ उन्हें `…` के रूप में दिखाता है; मिलते-जुलते अंतर की उम्मीद रखें। सटीक बाइट गिनती से इसकी जाँच करें:

```bash run
size() { docker image inspect -f '{{.Size}}' "$1"; }
echo "single-stage image over 100 MB: $([ "$(size hello-go:single)" -gt 100000000 ] && echo yes || echo no)"
echo "multi-stage image under 10 MB:  $([ "$(size hello-go:small)" -lt 10000000 ] && echo yes || echo no)"
echo "user in the small image: $(docker image inspect -f '{{.Config.User}}' hello-go:small)"
```

```text output
single-stage image over 100 MB: yes
multi-stage image under 10 MB:  yes
user in the small image: 65532
```

distroless इमेज का `nonroot` variant पहले से एक non-root यूज़र तय करता है, इसलिए प्रोग्राम root के रूप में नहीं चलता — आपकी अपनी `USER` पंक्ति के बिना।

### 3. हर इमेज में क्या है

```bash run
docker run --rm --entrypoint go hello-go:single env GOVERSION
docker run --rm --entrypoint ls hello-go:single /src
docker run --rm --entrypoint go hello-go:small version > /dev/null 2>&1 && echo "go found" || echo "no go in the small image"
docker run --rm --entrypoint sh hello-go:small -c true > /dev/null 2>&1 && echo "shell found" || echo "no shell in the small image"
```

```text output
go1.27.3
go.mod
main.go
main_test.go
no go in the small image
no shell in the small image
```

single-stage इमेज पूरा Go toolchain और आपका सोर्स कोड साथ भेजती है। छोटी इमेज में इनमें से कुछ नहीं है — और shell भी नहीं, इसलिए उसमें `docker exec … sh` काम नहीं करेगा। इसका मतलब है कि हमलावर के इस्तेमाल के लिए कम चीज़ें हैं, और यह भी कि आप अलग तरीके से डीबग करते हैं (चरण 4)।

### 4. --target से एक stage बिल्ड करें

`--target` बिल्ड को आपके बताए stage पर रोक देता है। build stage को एक इमेज के रूप में पाएँ — toolchain और आपका सोर्स, जो किसी बिल्ड को डीबग करने में काम आता है:

```bash run
build --target build -t hello-go:build .
docker run --rm hello-go:build go env GOVERSION
docker run --rm hello-go:build ls /out
```

```text output
go1.27.3
hello
```

अब test stage को एक गेट की तरह इस्तेमाल करें। प्रोग्राम को तोड़िए, और टेस्ट बिल्ड रोक देते हैं:

```bash run
sed 's/a small image/a tiny image/' main.go > main.go.new && mv main.go.new main.go
docker build --target test -t hello-go:test . > test.log 2>&1 && echo "tests passed" || echo "tests failed: the build stopped"
grep -m1 -o 'FAIL: TestGreeting' test.log
```

```text output
tests failed: the build stopped
FAIL: TestGreeting
```

इसे वापस ठीक कीजिए, और वही कमांड सफल हो जाती है:

```bash run
sed 's/a tiny image/a small image/' main.go > main.go.new && mv main.go.new main.go
docker build --target test -t hello-go:test . > test.log 2>&1 && echo "tests passed" || echo "tests failed: the build stopped"
```

```text output
tests passed
```

CI में पहले `docker build --target test .` चलाएँ और final इमेज केवल तब बिल्ड करें जब यह सफल हो। BuildKit के साथ, सामान्य `docker build .` test stage को छोड़ देता है, क्योंकि final stage उससे कुछ भी कॉपी नहीं करता।

### 5. सफ़ाई करें

```bash run
cd ..
docker image rm hello-go:single hello-go:small hello-go:build hello-go:test > /dev/null
echo "removed"
```

```text output
removed
```

बेस इमेज अगले बिल्ड के लिए Docker की कैश में बनी रहती हैं। उनकी जगह भी ख़ाली करने के लिए उन्हें नाम और digest से हटाएँ, उदाहरण के लिए Dockerfile से पूरे digest के साथ `docker image rm golang:1.27.3-alpine3.24@sha256:fa3d…`।

## आम गलतियाँ

- **किसी बाद के `RUN` में सफ़ाई करना।** उसी stage में `RUN apk del build-base` फ़ाइलों को छिपा देता है, लेकिन उन्हें पहले की लेयर में छोड़ देता है, इसलिए इमेज बड़ी ही रहती है। इसके बजाय एक अलग stage में बिल्ड करें।
- **`scratch` या distroless static पर dynamically linked प्रोग्राम।** जिस प्रोग्राम को C लाइब्रेरी चाहिए, वह उसके बिना वाली इमेज पर शुरू नहीं हो पाता। एक static प्रोग्राम बनाएँ (Go के लिए `CGO_ENABLED=0`) या ऐसी final बेस चुनें जिसमें लाइब्रेरी हों, जैसे `gcr.io/distroless/base` या Alpine।
- **यह उम्मीद करना कि सामान्य बिल्ड टेस्ट चलाएगा।** BuildKit के साथ, जिस stage पर final stage निर्भर नहीं है, वह छूट जाता है। CI में `--target test` स्पष्ट रूप से चलाएँ।
- **stages को संख्या से बुलाना।** जब कोई उसके ऊपर एक stage जोड़ता है, तो `COPY --from=0` टूट जाता है; stages को `AS` से नाम दें।
- **runtime फ़ाइलें भूल जाना।** `scratch` में CA certificates, time zones या यूज़र entries नहीं होतीं। उन्हें ख़ुद कॉपी करें, या distroless static से शुरू करें, जिसमें ये शामिल हैं।
- **डीबग करने का कोई तरीका नहीं।** distroless इमेज में shell नहीं होता। जाँच के दौरान उनके `:debug` variants (जो एक BusyBox shell जोड़ते हैं) या किसी पहले के stage का `--target` बिल्ड इस्तेमाल करें — प्रोडक्शन में नहीं।

## असली सिस्टम में यह कहाँ आता है

**GitHub Actions** या **Jenkins** की कोई पाइपलाइन अपने टेस्ट चरण के रूप में `docker build --target test` चला सकती है, फिर final इमेज बिल्ड और पुश कर सकती है। जब **Kubernetes** नए Pods शुरू करता है, तो छोटी इमेज जल्दी pull होती हैं, और कम पैकेज का मतलब है इमेज स्कैन होने पर कम findings — **supply-chain** पाठ ठीक उन्हीं पैकेजों की एक सूची (SBOM) बनाता है। लैब *Optimise a slow, oversized image* यही विचार एक C प्रोग्राम पर लागू करता है, जिसका final stage `scratch` है।
