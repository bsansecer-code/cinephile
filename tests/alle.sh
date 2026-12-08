#!/usr/bin/env bash
# Führt alle Tests aus. Jeder Test bekommt frische Testkonten, die danach wieder gelöscht werden.
cd "$(dirname "$0")"
bash version.sh
gesamt=0
for t in test-*.js; do
  echo; echo "━━━ $t ━━━"
  bash konten.sh an a b >/dev/null || { gesamt=1; continue; }
  timeout 600 node "$t" || gesamt=1
  bash konten.sh aus a b >/dev/null
done
echo; [ $gesamt = 0 ] && echo "🎉 Alle Tests bestanden" || echo "❌ Mindestens ein Test ist fehlgeschlagen"
exit $gesamt
