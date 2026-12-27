#!/usr/bin/env bash
set -euo pipefail
mkdir -p evidence
curl -fsS http://localhost:3000/ -o /dev/null
adb reverse tcp:3000 tcp:3000
adb shell wm size 720x1280
adb shell wm density 300
adb shell input keyevent 82
sleep 8
adb install android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -W -n app.stackchips.mobile/.MainActivity
trap 'adb exec-out screencap -p > evidence/failure.png' ERR
pid=$(adb shell pidof -s app.stackchips.mobile | tr -d '\r')
adb forward tcp:9222 localabstract:webview_devtools_remote_"$pid"
node --input-type=module <<'NODE'
import { setTimeout as wait } from "node:timers/promises";
for (let attempt = 0; attempt < 45; attempt++) {
  const targets = await fetch("http://127.0.0.1:9222/json").then(r => r.json()).catch(() => []);
  const target = targets.find(t => t.type === "page" && t.webSocketDebuggerUrl);
  if (target) {
    const socket = new WebSocket(target.webSocketDebuggerUrl.replace("localhost", "127.0.0.1"));
    const result = await new Promise(resolve => {
      const timer = setTimeout(() => resolve(null), 2500);
      socket.onopen = () => socket.send(JSON.stringify({
        id: 1, method: "Runtime.evaluate", params: {
          expression: "({text:document.body?.innerText, native:window.Capacitor?.isNativePlatform()})",
          returnByValue: true
        }
      }));
      socket.onerror = () => resolve(null);
      socket.onmessage = ({ data }) => {
        const response = JSON.parse(data);
        if (response.id === 1) {
          clearTimeout(timer);
          resolve(response.result?.result?.value);
        }
      };
    });
    socket.close();
    if (attempt % 10 === 0) console.log("Preview", result?.native, result?.text?.slice(0, 160));
    if (result?.native && /play as guest/i.test(result.text) && /simulated poker/i.test(result.text)) {
      console.log("Android WebView rendered the guest entry and disclosure");
      process.exit(0);
    }
  }
  await wait(1000);
}
throw Error("WebView did not expose the expected native entry screen");
NODE

# WebView can expose the DOM before the compositor displays its first frame.
for attempt in {1..6}; do
  sleep 5
  adb exec-out screencap -p > evidence/entry.png
  if node --input-type=module <<'NODE'
import sharp from "sharp";
const screen = sharp("evidence/entry.png");
const { width, height } = await screen.metadata();
const middle = await screen.extract({ left: 0, top: Math.floor(height * .15), width, height: Math.floor(height * .7) }).png().toBuffer();
const stats = await sharp(middle).stats();
process.exit(stats.channels.some(c => c.stdev > 10) ? 0 : 1);
NODE
  then exit 0; fi
done
echo "The center of the Android screen remained blank" >&2
exit 1
