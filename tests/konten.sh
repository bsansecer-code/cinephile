#!/usr/bin/env bash
# Legt Testkonten an oder löscht sie wieder.
#   bash tests/konten.sh an a b     → claude-test-a@example.com, claude-test-b@example.com (Passwort TestPasswort123)
#   bash tests/konten.sh aus a b
# Braucht den geheimen Supabase-Schlüssel: entweder als SUPABASE_SECRET_KEY, oder er wird über die
# Management-API geholt (SUPABASE_ACCESS_TOKEN; in der Claude-Umgebung setzt der Proxy ihn automatisch).
# ⚠️ Niemals Schlüssel in diese Datei schreiben!
set -e
REF=duhljpuvpaocqpwwtwyf
URL=https://$REF.supabase.co
DIR=$(cd "$(dirname "$0")" && pwd)/.konten
mkdir -p "$DIR"
SEC=${SUPABASE_SECRET_KEY:-$(curl -s -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN:-dummy}" \
  "https://api.supabase.com/v1/projects/$REF/api-keys?reveal=true" | jq -r '.[] | select(.type=="secret") | .api_key')}
[ -n "$SEC" ] || { echo "Kein Supabase-Schlüssel gefunden"; exit 1; }
modus=$1; shift
for wer in "$@"; do
  if [ "$modus" = an ]; then
    id=$(curl -s -X POST "$URL/auth/v1/admin/users" -H "apikey: $SEC" -H "Authorization: Bearer $SEC" -H "Content-Type: application/json" \
      -d "{\"email\":\"claude-test-$wer@example.com\",\"password\":\"TestPasswort123\",\"email_confirm\":true}" | jq -r '.id // .user.id // empty')
    [ -n "$id" ] || { echo "Konto $wer konnte nicht erstellt werden (existiert es schon? → zuerst 'aus')"; exit 1; }
    echo "$id" > "$DIR/$wer"; echo "Testkonto $wer angelegt"
  else
    [ -f "$DIR/$wer" ] || continue
    code=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$URL/auth/v1/admin/users/$(cat "$DIR/$wer")" -H "apikey: $SEC" -H "Authorization: Bearer $SEC")
    rm -f "$DIR/$wer"; echo "Testkonto $wer gelöscht ($code)"
  fi
done
