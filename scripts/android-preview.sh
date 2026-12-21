#!/usr/bin/env bash
set -euo pipefail
mkdir -p evidence
curl -fsS http://localhost:3000/ -o /dev/null
adb reverse tcp:3000 tcp:3000
adb shell input keyevent 82
adb install android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -W -n app.stackchips.mobile/.MainActivity
for attempt in {1..15}; do
  sleep 2
  adb shell uiautomator dump /sdcard/entry.xml || continue
  adb pull /sdcard/entry.xml evidence/entry.xml
  if grep -qi 'Play as guest' evidence/entry.xml; then break; fi
done
adb exec-out screencap -p > evidence/entry.png
grep -qi 'Play as guest' evidence/entry.xml
grep -qi 'Simulated poker' evidence/entry.xml
