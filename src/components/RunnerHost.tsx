// Phones only (app 1.1.0+): a hidden WebView that runs member code with the same worker the web app uses, and checks
// HTML/CSS answers. Mounted at the app root but renders nothing until code is first run.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { bridge, NATIVE_RUNNER } from '../lib/runBridge';
import { WORKER } from '../lib/runner';
import { CHECK_SRC } from '../lib/webcheck';

const PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
const SRC = ${JSON.stringify(WORKER).replace(/</g, '\\u003c')};
${CHECK_SRC.replace(/<\/script/gi, '<\\/script')}
const post = (o) => window.ReactNativeWebView.postMessage(JSON.stringify(o));
let w = null;
const mk = () => { w = new Worker(URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }))); w.onmessage = (e) => post({ id: e.data.id, d: e.data }); };
window.__run = (m) => { if (!w) mk(); w.postMessage(Object.assign({}, m.req, { id: m.id })); };
window.__web = async (m) => post({ id: m.id, d: await checkWebIn(m.html, m.checks) });
window.__reset = () => { if (w) { w.terminate(); w = null; } };
post({ ready: true });
</script></body></html>`;

export function RunnerHost() {
  const [on, setOn] = useState(false);
  const ref = useRef<{ injectJavaScript: (s: string) => void } | null>(null);
  useEffect(() => {
    if (!NATIVE_RUNNER) return;
    bridge.onWant(() => setOn(true));
    return () => bridge.detach();
  }, []);
  if (!NATIVE_RUNNER || !on) return null;
  // Loaded only here, on app builds that include the native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WebView } = require('react-native-webview') as typeof import('react-native-webview');
  return (
    <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <WebView
        ref={(r) => {
          ref.current = r;
        }}
        source={{ html: PAGE, baseUrl: 'https://shipyardapp.vercel.app/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        onMessage={(e) => {
          let m: { ready?: boolean; id?: number; d?: unknown };
          try {
            m = JSON.parse(e.nativeEvent.data);
          } catch {
            return;
          }
          if (m.ready) {
            bridge.attach({
              send: (msg) => ref.current?.injectJavaScript(`window.${msg.t === 'web' ? '__web' : '__run'}(${JSON.stringify(msg).replace(/</g, '\\u003c')});true;`),
              reset: () => ref.current?.injectJavaScript('window.__reset();true;'),
            });
          } else if (typeof m.id === 'number') bridge.receive(m.id, m.d);
        }}
        onContentProcessDidTerminate={() => bridge.detach()}
        onRenderProcessGone={() => {
          bridge.detach();
          setOn(false);
        }}
      />
    </View>
  );
}

/** Phones (1.1.0+): a live preview of an HTML answer. Scripts are off. */
export function NativePreview({ html }: { html: string }) {
  if (!NATIVE_RUNNER) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WebView } = require('react-native-webview') as typeof import('react-native-webview');
  return <WebView source={{ html }} originWhitelist={['*']} javaScriptEnabled={false} style={{ flex: 1, backgroundColor: '#FFFFFF' }} />;
}
