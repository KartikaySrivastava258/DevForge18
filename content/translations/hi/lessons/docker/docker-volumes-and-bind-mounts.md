---
lesson: docker-volumes-and-bind-mounts
track: docker
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 4
title: वॉल्यूम और bind mount से डेटा सुरक्षित रखना
learning_objectives:
  - दिखाएँ कि कंटेनर के अंदर लिखा गया डेटा कंटेनर हटाने पर गायब हो जाता है।
  - named volume की मदद से डेटा को अलग-अलग कंटेनरों के बीच बनाए रखें।
  - bind mount की मदद से अपने कंप्यूटर का कोई फ़ोल्डर कंटेनर के साथ साझा करें, और जहाँ संभव हो उसे read-only रखें।
  - किसी दी गई स्थिति के लिए वॉल्यूम और bind mount में से सही विकल्प चुनें।
self_check:
  - id: database-container
    prompt: आप PostgreSQL को बिना किसी वॉल्यूम के एक कंटेनर में चलाते हैं, फिर उस कंटेनर पर docker rm चलाते हैं। डेटाबेस का क्या होता है?
    options:
      - { id: a, text: "वह अपने-आप इमेज में सहेज लिया जाता है" }
      - { id: b, text: "वह खो जाता है: वह कंटेनर की writable layer में था, जो कंटेनर के साथ मिट जाती है" }
      - { id: c, text: "कंटेनर हटाए जाने पर Docker उसे एक वॉल्यूम में ले जाता है" }
    explanation: वॉल्यूम के बिना, कंटेनर की लिखी हर फ़ाइल उसकी writable layer में रहती है, जिसे docker rm मिटा देता है। कंटेनर में चलने वाले डेटाबेस को अपनी डेटा डायरेक्टरी हमेशा किसी वॉल्यूम में रखनी चाहिए।
  - id: volume-vs-bind
    prompt: आप अपने कोड एडिटर में किसी वेबसाइट का HTML बदल रहे हैं और चाहते हैं कि कंटेनर हर बदलाव तुरंत दिखाए। सबसे अच्छा विकल्प क्या है?
    options:
      - { id: a, text: "आपके प्रोजेक्ट फ़ोल्डर का bind mount, read-only, अगर कंटेनर को उसे केवल पढ़ना है" }
      - { id: b, text: "एक named volume" }
      - { id: c, text: "हर बदलाव के बाद इमेज दोबारा बनाना" }
    explanation: bind mount आपके कंप्यूटर का एक फ़ोल्डर कंटेनर के अंदर दिखाता है, इसलिए बदलाव तुरंत दिखते हैं। named volume को Docker संभालता है और वे उस डेटा के लिए उपयुक्त हैं जिसका मालिक एप्लिकेशन है, जैसे डेटाबेस की फ़ाइलें।
  - id: read-only
    prompt: साइट फ़ोल्डर को :ro के साथ क्यों माउंट करें?
    options:
      - { id: a, text: "read-only माउंट जल्दी बनते हैं" }
      - { id: b, text: "अगर कंटेनर में सेंध लग जाए या उसमें बग हो, तो भी वह आपके कंप्यूटर की फ़ाइलें बदल या मिटा नहीं सकता" }
      - { id: c, text: "Nginx लिखने योग्य फ़ोल्डर स्वीकार नहीं करता" }
    explanation: न्यूनतम अधिकार (least privilege) का सिद्धांत स्टोरेज पर भी लागू होता है। जो कंटेनर केवल फ़ाइलें दिखाता है, उसे उन्हें बदलने की क्षमता नहीं होनी चाहिए; :ro कंटेनर के अंदर माउंट को read-only बना देता है, जैसा लैब में लिखने की विफल कोशिश से पता चलता है।
---

## एक वाक्य में मूल विचार

कंटेनर की अपनी फ़ाइलें कंटेनर हटाने पर गायब हो जाती हैं, इसलिए जो डेटा बचा रहना चाहिए, वह **वॉल्यूम** (Docker द्वारा संभाला जाने वाला स्टोरेज) या **bind mount** (आपके कंप्यूटर का एक फ़ोल्डर) में जाता है।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

पिछले पाठ के फ़ोटोकॉपी किए गए प्रश्नपत्र याद कीजिए: किसी प्रति पर लिखा हुआ सब कुछ उस प्रति के फेंके जाने पर खो जाता है। **वॉल्यूम** परीक्षा हॉल की अलमारी में रखी एक कॉपी जैसा है: कोई भी विद्यार्थी उसे ले सकता है, उसमें लिख सकता है और लौटा सकता है, और लिखी बातें कल भी वहीं रहती हैं। **bind mount** घर से अपनी कॉपी लाने जैसा है: जो लिखा जाता है, वह *आपकी* कॉपी में होता है, और आप उसे घर पर भी पढ़ सकते हैं।

यह उदाहरण कहाँ टूटता है: कई कंटेनर एक ही समय पर एक ही वॉल्यूम इस्तेमाल कर सकते हैं, इसलिए एप्लिकेशन को इसे सुरक्षित तरीके से संभालना होता है — उदाहरण के लिए, किसी डेटाबेस के अपने डेटा फ़ोल्डर में केवल वही लिखने वाला होना चाहिए।

## यह कौन-सी समस्या हल करता है

कंटेनर इस्तेमाल करके फेंक देने के लिए बने हैं: अपग्रेड करने, स्केल करने या किसी गड़बड़ी से उबरने के लिए आप उन्हें बदल देते हैं। यह तभी काम करता है जब उन्हें जिस डेटा की ज़रूरत है, वह उनके अंदर **न** हो। वॉल्यूम डेटाबेस, अपलोड और एप्लिकेशन की बाकी स्थिति को कंटेनर बदलने के बावजूद बचाए रखते हैं; bind mount की मदद से आप अपने कंप्यूटर की फ़ाइलों के साथ डेवलपमेंट कर सकते हैं, हर बदलाव के बाद इमेज दोबारा बनाए बिना।

## यह कैसे काम करता है

```diagram steps=docker/mounts
```


- `-v notes-data:/data` named volume `notes-data` को `/data` पर माउंट करता है। अगर वह मौजूद नहीं है, तो Docker उसे बना देता है।
- `-v "$PWD/site":/usr/share/nginx/html:ro` आपके कंप्यूटर का एक फ़ोल्डर read-only (`:ro`) माउंट करता है।
- माउंट रहने तक, कोई माउंट उस पथ पर इमेज में पहले से मौजूद चीज़ों को **छिपा** देता है।

## ख़ुद करके देखें

> **लोकल लैब** — इसके लिए Docker चाहिए; पिछले पाठ से आगे जारी रखें। यहाँ की हर कमांड DevForge के CI में अपने-आप चलाई जाती है; जाँच की मौजूदा स्थिति के लिए ऊपर दिया गया नोट देखें। आख़िरी चरण आपकी बनाई हर चीज़ हटा देता है।

नीचे इस्तेमाल होने वाली छोटी Alpine Linux इमेज डाउनलोड करें:

```bash run
docker pull alpine:3.20
```

### 1. डेटा को गायब होते देखें

एक कंटेनर के अंदर एक फ़ाइल लिखें, कंटेनर हटाएँ, फिर एक नए कंटेनर से उस फ़ाइल को खोजें:

```bash run
docker run --name scratch alpine:3.20 sh -c 'echo "note 1" > /notes.txt; cat /notes.txt'
docker rm scratch
```

```text output
note 1
scratch
```

```bash run fails
docker run --rm alpine:3.20 cat /notes.txt
```

```text output
cat: can't open '/notes.txt': No such file or directory
```

नया कंटेनर साफ़ इमेज से शुरू होता है; फ़ाइल `scratch` के साथ ही ख़त्म हो गई। `--rm` कंटेनर के बंद होते ही उसे अपने-आप हटा देता है — एक बार चलने वाली कमांड के लिए यह सुविधाजनक है।

### 2. डेटा को named volume में रखें

```bash run
docker volume create notes-data
docker run --rm -v notes-data:/data alpine:3.20 sh -c 'echo "note 1" >> /data/notes.txt'
docker run --rm -v notes-data:/data alpine:3.20 sh -c 'echo "note 2" >> /data/notes.txt'
docker run --rm -v notes-data:/data alpine:3.20 cat /data/notes.txt
```

```text output
notes-data
note 1
note 2
```

तीन अलग-अलग कंटेनरों ने, जिनमें से हर एक इस्तेमाल के तुरंत बाद हटा दिया गया, एक ही वॉल्यूम साझा किया। Docker से इसके बारे में पूछें:

```bash run
docker volume ls --filter name=notes-data --format "{{.Name}} {{.Driver}}"
docker volume inspect notes-data --format "{{.Mountpoint}}"
```

```text output
notes-data local
/var/lib/docker/volumes/notes-data/_data
```

`local` ड्राइवर वॉल्यूम की फ़ाइलों को Docker होस्ट पर रखता है। macOS और Windows पर यह पथ Docker Desktop की Linux वर्चुअल मशीन के अंदर होता है, सीधे आपके अपने फ़ोल्डरों में नहीं।

### 3. bind mount से अपनी फ़ाइलें दिखाएँ

अपने कंप्यूटर पर एक पेज बनाएँ और उसे nginx से read-only रूप में दिखाएँ:

```bash run
mkdir -p site
echo "<h1>Edited on my laptop</h1>" > site/index.html
docker pull -q nginx:1.27-alpine > /dev/null  # pull first, so docker run prints no download progress
docker run -d --name devsite -p 8083:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.27-alpine
sleep 1
```

`docker run -d` नए कंटेनर की ID प्रिंट करता है; `sleep 1` nginx को शुरू होने के लिए थोड़ा समय देता है। Windows पर `$PWD` के लिए Git Bash इस्तेमाल करें, या PowerShell में `${PWD}`।

```bash run
curl -s http://localhost:8083/
```

```text output
<h1>Edited on my laptop</h1>
```

अपने कंप्यूटर पर फ़ाइल बदलें और उसे फिर से माँगें — न रीस्टार्ट, न दोबारा बिल्ड:

```bash run
echo "<h1>Changed without rebuilding</h1>" > site/index.html
curl -s http://localhost:8083/
```

```text output
<h1>Changed without rebuilding</h1>
```

क्योंकि माउंट read-only है, कंटेनर ख़ुद आपकी फ़ाइलें नहीं बदल सकता:

```bash run fails
docker exec devsite sh -c 'echo hacked > /usr/share/nginx/html/index.html'
```

```text output
sh: can't create /usr/share/nginx/html/index.html: Read-only file system
```

### 4. सफ़ाई करें

```bash run
docker rm -f devsite
docker volume rm notes-data
```

```text output
devsite
notes-data
```

कंटेनर हटाने से उसके named volume कभी नहीं हटते: उन्हें आपको जान-बूझकर मिटाना होता है, जैसा यहाँ किया गया। यह डेटा को किसी गलती से चले `docker rm` से बचाता है।

## आम गलतियाँ

- **डेटाबेस कंटेनर को बिना वॉल्यूम के चलाना।** कंटेनर हटाने या दोबारा बनाने से डेटा मिट जाता है। `postgres:16` इमेज के लिए `/var/lib/postgresql/data` पर एक वॉल्यूम माउंट करें (दूसरे वर्ज़न के लिए इमेज का दस्तावेज़ीकरण देखें)।
- **यह उम्मीद करना कि `docker rm` वॉल्यूम मिटा देगा।** इस्तेमाल न होने वाले वॉल्यूम जमा होते जाते हैं; उन्हें `docker volume ls` से देखें और जिनकी अब ज़रूरत नहीं है, उन्हें हटा दें।
- **डिफ़ॉल्ट रूप से लिखने योग्य bind mount।** अगर कंटेनर केवल फ़ाइलें पढ़ता है, तो `:ro` जोड़ें।
- **ऐसे पथ पर माउंट करना जिसकी इमेज को ज़रूरत है।** माउंट उस पथ पर इमेज की फ़ाइलों को छिपा देता है, जिससे कोई एप्लिकेशन शुरू होने में विफल हो सकता है।
- **bind mount में सापेक्ष (relative) पथ।** `"$PWD/site"` जैसा पूर्ण (absolute) पथ इस्तेमाल करें; `site` जैसे अकेले नाम को *वॉल्यूम* का नाम माना जाता है।

## असली सिस्टम में यह कहाँ आता है

**Docker Compose** फ़ाइलों और **Kubernetes** manifests में यही विचार घोषित वॉल्यूम और persistent volume claims के रूप में दिखता है: एप्लिकेशन कंटेनर फेंके जा सकने लायक बने रहते हैं, जबकि **PostgreSQL**, **Redis** (जब persistence चालू हो) और अपलोड की गई फ़ाइलें अपना डेटा संभाले गए स्टोरेज में रखती हैं। DevForge का अपना Compose सेटअप ठीक यही करता है — ऐप कंटेनर read-only है, और डेटाबेस `devforge-data` वॉल्यूम में रहता है।
