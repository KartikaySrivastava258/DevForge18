---
lesson: postgresql-backups-restores-migrations
track: postgresql
language: hi
status: machine-draft
translated_by: Claude Opus 5.5 (machine draft)
translated_on: 2026-11-29
translates_version: 2
title: बैकअप, रीस्टोर और माइग्रेशन
learning_objectives:
  - pg_dump से डेटाबेस का बैकअप लें और pg_restore से उसे रीस्टोर करें — और साबित करें कि रीस्टोर काम कर गया।
  - स्कीमा में बदलाव क्रमांकित माइग्रेशन फ़ाइलों के रूप में लागू करें, हर फ़ाइल एक बार, क्रम से, एक ट्रांज़ैक्शन के अंदर।
  - समझाएँ कि जिस बैकअप को आपने कभी रीस्टोर नहीं किया, वह अभी बैकअप क्यों नहीं है।
self_check:
  - id: consistent
    prompt: एक व्यस्त डेटाबेस पर pg_dump में दो मिनट लगते हैं। क्या dump में अलग-अलग क्षणों की पंक्तियाँ मिली-जुली होती हैं?
    options:
      - { id: a, text: "हाँ, यह टेबलों को एक के बाद एक, उस क्षण जैसी वे हैं वैसी, कॉपी करता है" }
      - { id: b, text: "नहीं: यह डेटाबेस का वैसा स्नैपशॉट दर्शाता है जैसा वह pg_dump शुरू होने के समय था, और यह दूसरे यूज़र को नहीं रोकता" }
      - { id: c, text: "केवल तब, जब आप पहले डेटाबेस को रोक दें" }
    explanation: PostgreSQL के दस्तावेज़ कहते हैं कि dump आंतरिक रूप से सुसंगत होते हैं — pg_dump शुरू होने के समय का एक स्नैपशॉट — और pg_dump पढ़ने या लिखने वालों को नहीं रोकता।
  - id: tested
    prompt: जब कुछ भी खराब नहीं हुआ है, तब बैकअप को रीस्टोर क्यों करें?
    options:
      - { id: a, text: "बैकअप को छोटा करने के लिए" }
      - { id: b, text: "क्योंकि बैकअप के काम करने का एकमात्र सबूत एक सफल रीस्टोर है; वरना खराब, अधूरे या न पढ़े जा सकने वाले बैकअप का पता बहुत देर से चलता है" }
      - { id: c, text: "pg_restore पुराने बैकअप डिलीट कर देता है" }
    explanation: टीमें रीस्टोर टेस्ट शेड्यूल करती हैं (और उनका समय मापती हैं), ताकि उन्हें पता रहे कि रिकवरी काम करती है और उसमें कितना समय लगता है।
  - id: migrations
    prompt: इस पाठ में schema_migrations टेबल क्या करती है?
    options:
      - { id: a, text: "हर टेबल का बैकअप रखती है" }
      - { id: b, text: "दर्ज करती है कि कौन-सी माइग्रेशन फ़ाइलें पहले ही लागू हो चुकी हैं, ताकि हर फ़ाइल ठीक एक बार चले और हर environment में अंत में एक जैसा स्कीमा हो" }
      - { id: c, text: "क्वेरी तेज़ करती है" }
    explanation: माइग्रेशन टूल (Flyway, Alembic, Rails, Prisma और दूसरे) सभी ऐसी टेबल रखते हैं; runner केवल वे फ़ाइलें लागू करता है जो अभी उसमें नहीं हैं।
---

## एक वाक्य में मूल विचार

**बैकअप** (`pg_dump`, `pg_restore`) आपके पास मौजूद डेटा की रक्षा करते हैं, और **माइग्रेशन** — क्रमांकित SQL फ़ाइलें, जो एक बार और क्रम से लागू होती हैं — स्कीमा को दर्ज किए गए, दोहराए जा सकने वाले चरणों में बदलते हैं; इनमें से किसी पर भी तब तक भरोसा नहीं किया जा सकता, जब तक आपने उसे शुरू से अंत तक चलाकर न देखा हो।

## ऐसे समझाएँ, जैसे बारह साल के बच्चे को

बैकअप आपके Lego महल की वह फ़ोटो है जो आप छोटे भाई के आने से पहले खींचते हैं; फ़ोटो काम की है, यह आपको तभी पता चलता है जब आपने कभी उससे महल दोबारा बनाकर देखा हो। माइग्रेशन Lego की पुस्तिका के क्रमांकित निर्देश हैं: जो भी चरण 1, 2, 3 क्रम से पूरा करता है, वह एक जैसा मॉडल बनाता है, और आप हर चरण पर सही का निशान लगाते हैं, ताकि कोई चरण दो बार न हो।

यह उदाहरण कहाँ टूटता है: `pg_dump` अपनी "फ़ोटो" तब खींचता है जब लोग खेलते रहते हैं, और फिर भी वह फ़ोटो एक ही क्षण की होती है।

## यह कौन-सी समस्या हल करता है

डेटा हार्डवेयर की तुलना में कहीं ज़्यादा बार गलतियों से खोता है: एक गलत `DELETE`, एक हटाई गई टेबल, एक खराब डिप्लॉयमेंट। और जब लोग हर environment में हाथ से स्कीमा बदलते हैं, तो स्कीमा धीरे-धीरे अलग-अलग हो जाते हैं। बैकअप गलतियों से उबरना संभव बनाते हैं; माइग्रेशन हर डेटाबेस — लैपटॉप, टेस्ट, प्रोडक्शन — को एक ही तरीके से एक जैसे स्कीमा तक पहुँचाते हैं।

## यह कैसे काम करता है

```diagram steps=postgresql/backup-migrations
```

- `pg_dump -Fc` एक डेटाबेस का **custom-format archive** लिखता है: उसकी टेबल, डेटा, इंडेक्स और constraints। यह शुरू होने के समय का एक सुसंगत स्नैपशॉट है, और यह दूसरे यूज़र को नहीं रोकता।
- `pg_restore -d target archive` उन चीज़ों को किसी दूसरे (आम तौर पर खाली) डेटाबेस में फिर से बनाता है। `pg_restore --list` दिखाता है कि archive में क्या है।
- `pg_dump` में रोल जैसी पूरे क्लस्टर पर लागू होने वाली चीज़ें शामिल नहीं होतीं (`pg_dumpall --globals-only` उन्हें शामिल करता है), और यह एक ही क्षण को दर्ज करता है: उसके बाद के बदलाव उसमें नहीं होते। इसके लिए WAL की लगातार archiving से point-in-time recovery संभव होती है।
- एक **migration runner** एक `schema_migrations` टेबल रखता है, वहाँ दर्ज न हुई हर फ़ाइल को एक ट्रांज़ैक्शन के अंदर लागू करता है, और उसे दर्ज करता है।

## ख़ुद करके देखें

> **लोकल लैब** — पिछले पाठों वाली अपनी `PG…` सेटिंग के साथ (`export PGHOST=… PGUSER=… PGPASSWORD=…`)। यह पाठ अपने अलग डेटाबेस, `shop_lab` और `shop_restore`, इस्तेमाल करता है और अंत में उन्हें हटा देता है। हर कमांड DevForge के टेस्ट में अपने-आप चलाई जाती है।

### 1. एक छोटा डेटाबेस, जिसकी रक्षा करना ज़रूरी है

```bash run
mkdir -p backup-practice && cd backup-practice
dropdb --if-exists shop_lab 2> /dev/null; dropdb --if-exists shop_restore 2> /dev/null
createdb shop_lab
psql -X -q -d shop_lab <<'SQL'
CREATE TABLE products (id integer PRIMARY KEY, name text NOT NULL, price numeric(8, 2) NOT NULL CHECK (price >= 0));
INSERT INTO products SELECT g, 'Product ' || g, g * 1.50 FROM generate_series(1, 1000) AS g;
SQL
psql -X -A -t -d shop_lab -c "SELECT count(*) || ' products, total value ' || sum(price) FROM products"
```

```text output
1000 products, total value 750750.00
```

### 2. इसका बैकअप लें

```bash run
pg_dump -Fc -d shop_lab -f shop.dump
pg_restore --list shop.dump | grep -E 'TABLE|CONSTRAINT' | sed 's/^[0-9]*; [0-9]* [0-9]* //'
```

```text output
TABLE public products postgres
TABLE DATA public products postgres
CONSTRAINT public products products_pkey postgres
```

archive में टेबल, उसका डेटा और उसकी primary key वाला constraint सूचीबद्ध है (आख़िरी शब्द owner है)। `CHECK` नियम टेबल की परिभाषा का हिस्सा है।

### 3. आपदा

```bash run fails
psql -X -q -d shop_lab -c "DROP TABLE products"
psql -X -d shop_lab -c "SELECT count(*) FROM products" 2>&1 | sed 's/^psql:[^ ]* //'
```

```text output
ERROR:  relation "products" does not exist
LINE 1: SELECT count(*) FROM products
                             ^
```

### 4. रीस्टोर करें, और इसे साबित करें

पहले एक **नए** डेटाबेस में रीस्टोर करें: इससे आप मूल डेटाबेस में बचे हुए डेटा को छुए बिना बैकअप की जाँच कर सकते हैं।

```bash run fails
createdb shop_restore
pg_restore -d shop_restore shop.dump
psql -X -A -t -d shop_restore -c "SELECT count(*) || ' products, total value ' || sum(price) FROM products"
psql -X -d shop_restore -c "INSERT INTO products VALUES (9999, 'Broken', -5)" 2>&1 | grep -o 'violates check constraint "[a-z_]*"'
```

```text output
1000 products, total value 750750.00
violates check constraint "products_price_check"
```

वही पंक्तियाँ और वही कुल योग — और नियम भी वापस आ गए: ऋणात्मक कीमत अब भी अस्वीकार की जाती है। अब जाकर आप *जानते* हैं कि बैकअप काम करता है। किसी असली घटना में आप इसके बाद प्रोडक्शन डेटाबेस में रीस्टोर करेंगे (या एप्लिकेशन को रीस्टोर किए गए डेटाबेस पर स्विच कर देंगे) — यह तय करने के बाद कि बैकअप के बाद हुए बदलावों का क्या करना है।

### 5. माइग्रेशन: क्रमांकित फ़ाइलों के रूप में स्कीमा के बदलाव

```bash run
mkdir -p migrations
cat > migrations/001_create_categories.sql <<'EOF'
CREATE TABLE categories (id integer PRIMARY KEY, name text NOT NULL UNIQUE);
INSERT INTO categories VALUES (1, 'General');
EOF
cat > migrations/002_add_category_to_products.sql <<'EOF'
ALTER TABLE products ADD COLUMN category_id integer NOT NULL DEFAULT 1 REFERENCES categories (id);
EOF
cat > migrate.sh <<'EOF'
#!/usr/bin/env bash
# Usage: bash migrate.sh <database>. Applies each migrations/*.sql file once, in order.
set -euo pipefail
db=$1
psql -X -q -d "$db" -c "SET client_min_messages TO warning" \
  -c "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
for file in migrations/*.sql; do
  version=$(basename "$file" .sql)
  if [ -n "$(psql -X -A -t -d "$db" -c "SELECT 1 FROM schema_migrations WHERE version = '$version'")" ]; then
    echo "skip  $version (already applied)"
    continue
  fi
  # The file and its record are one transaction: both or neither.
  { cat "$file"; echo "INSERT INTO schema_migrations (version) VALUES ('$version');"; } \
    | psql -X -q -v ON_ERROR_STOP=1 --single-transaction -d "$db"
  echo "apply $version"
done
EOF
bash migrate.sh shop_restore
echo "--- run it again"
bash migrate.sh shop_restore
```

```text output
apply 001_create_categories
apply 002_add_category_to_products
--- run it again
skip  001_create_categories (already applied)
skip  002_add_category_to_products (already applied)
```

- फ़ाइलें नाम के क्रम में लागू होती हैं, इसीलिए उनके नाम संख्याओं से शुरू होते हैं।
- `--single-transaction` हर फ़ाइल *और उसके रिकॉर्ड* को एक ट्रांज़ैक्शन में रखता है: अगर कोई स्टेटमेंट असफल हो जाए, तो न बदलाव बचता है और न रिकॉर्ड, और अगली बार चलाने पर फिर से कोशिश होती है।
- दूसरी बार चलाने पर कुछ नहीं बदलता, इसलिए वही कमांड हर environment पर और हर डिप्लॉयमेंट में सुरक्षित है।

```bash run
psql -X -A -t -d shop_restore -c "SELECT version FROM schema_migrations ORDER BY version"
psql -X -A -t -d shop_restore -c "SELECT count(*) || ' products in category ' || c.name FROM products p JOIN categories c ON c.id = p.category_id GROUP BY c.name"
```

```text output
001_create_categories
002_add_category_to_products
1000 products in category General
```

### 6. सफ़ाई करें

```bash run
cd .. && dropdb shop_lab && dropdb shop_restore && echo "dropped"
```

```text output
dropped
```

## आम गलतियाँ

- **कभी रीस्टोर को टेस्ट न करना।** किसी अस्थायी (scratch) डेटाबेस में रीस्टोर शेड्यूल करें और पंक्तियों की गिनती या योग जाँचें, जैसा चरण 4 में किया।
- **बैकअप को डेटाबेस के पास ही रखना।** अगर डिस्क या अकाउंट खो जाए, तो बैकअप भी खो जाता है। बैकअप को अलग स्टोरेज में कॉपी करें, बेहतर हो कि किसी दूसरी जगह।
- **रोल भूल जाना।** `pg_dump` एक डेटाबेस को कवर करता है; रोल और पूरे क्लस्टर पर लागू होने वाली दूसरी चीज़ों का dump `pg_dumpall --globals-only` से लें।
- **पहले से चल चुके माइग्रेशन को बदलना।** जिन environments ने पुराना वर्ज़न लागू किया है, उन्हें यह बदलाव कभी नहीं दिखेगा। इसके बजाय एक नया माइग्रेशन जोड़ें — DevForge का अपना migration runner ठीक इसी कारण से बदली गई फ़ाइलों को अस्वीकार कर देता है।

## असली सिस्टम में यह कहाँ आता है

माइग्रेशन डिप्लॉयमेंट पाइपलाइन (**GitHub Actions**, **Jenkins**) में एक चरण के रूप में चलते हैं, नए एप्लिकेशन वर्ज़न के शुरू होने से पहले; बैकअप एक तय समय-सारणी पर चलते हैं (उदाहरण के लिए **Airflow** या किसी cron job से), और असफल होने पर **Prometheus** में अलर्ट आते हैं; और Amazon RDS जैसी managed सर्विसें बैकअप और point-in-time recovery को स्वचालित करती हैं — जिनके लिए फिर भी रीस्टोर टेस्ट ज़रूरी हैं।
