#!/usr/bin/env bash
# اختبار التدفق كامل ضد سيرفر شغال على localhost:${PORT:-3000}
set -euo pipefail
PORT="${PORT:-3000}"
BASE="http://localhost:$PORT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "== 1) health"
curl -s "$BASE/api/health"; echo

echo "== 2) اعمل تسجيل اختبار (8 ثواني) وفيديو صغير"
ffmpeg -hide_banner -loglevel error -y -f lavfi -i "sine=frequency=210:duration=8" -af tremolo=f=4:d=0.8 -ar 44100 -ac 1 "$TMP/sample.mp3"
ffmpeg -hide_banner -loglevel error -y -f lavfi -i "sine=frequency=240:duration=5" -f lavfi -i "color=c=0x0b3d2e:s=320x240:d=5" -shortest -c:v libx264 -pix_fmt yuv420p -c:a aac "$TMP/sample.mp4"
ls -la "$TMP"

echo "== 3) ارفع mp3"
UP=$(curl -s -F "file=@$TMP/sample.mp3;type=audio/mpeg" "$BASE/api/upload")
echo "$UP"
UPID=$(echo "$UP" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')

echo "== 4) ارفع mp4 (استخراج الصوت من فيديو)"
UPV=$(curl -s -F "file=@$TMP/sample.mp4;type=video/mp4" "$BASE/api/upload")
echo "$UPV"

echo "== 5) كلون"
V=$(curl -s -H 'Content-Type: application/json' -d "{\"uploadId\":\"$UPID\",\"name\":\"صوت الاختبار\"}" "$BASE/api/clone")
echo "$V"
VID=$(echo "$V" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')

echo "== 6) توليد mp3"
A=$(curl -s -H 'Content-Type: application/json' -d "{\"voiceRecordId\":\"$VID\",\"text\":\"أهلاً، ده اختبار للنص العربي في استوديو الصوت.\",\"format\":\"mp3\"}" "$BASE/api/generate")
echo "$A"
AID=$(echo "$A" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
URL=$(echo "$A" | python3 -c 'import sys,json;print(json.load(sys.stdin)["url"])')

echo "== 7) نزّل الملف واتأكد إنه صوت سليم"
curl -s "$BASE$URL" -o "$TMP/out.mp3"
file "$TMP/out.mp3" || true
ffprobe -v error -show_entries format=duration,format_name -of default=nw=1 "$TMP/out.mp3"

echo "== 8) توليد wav"
AW=$(curl -s -H 'Content-Type: application/json' -d "{\"voiceRecordId\":\"$VID\",\"text\":\"تحويل تاني بصيغة wav.\",\"format\":\"wav\"}" "$BASE/api/generate")
echo "$AW"
URLW=$(echo "$AW" | python3 -c 'import sys,json;print(json.load(sys.stdin)["url"])')
curl -s "$BASE$URLW" -o "$TMP/out.wav"; file "$TMP/out.wav" || true

echo "== 9) تيليجرام من غير توكن (لازم يرجّع رسالة واضحة)"
curl -s -o /dev/null -w '%{http_code}\n' -H 'Content-Type: application/json' -d "{\"audioId\":\"$AID\"}" "$BASE/api/telegram"
curl -s -H 'Content-Type: application/json' -d "{\"audioId\":\"$AID\"}" "$BASE/api/telegram"; echo

echo "== 10) رفض نص فاضي"
curl -s -H 'Content-Type: application/json' -d "{\"voiceRecordId\":\"$VID\",\"text\":\"   \"}" "$BASE/api/generate"; echo

echo "== DONE"
