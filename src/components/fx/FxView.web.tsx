// Web: CanvasKit (wasm) loads once, on the first live cosmetic, then the Skia renderer is imported. Until then (and if
// loading fails) the static fallback shows. The wasm is served from /canvaskit.wasm (public/ and the web export).
import React, { ComponentType, useEffect, useState } from 'react';
import type { FxImplProps } from './FxImpl';

let loaded: ComponentType<FxImplProps> | null = null;
let loading: Promise<ComponentType<FxImplProps> | null> | null = null;
function load() {
  loading ??= import('@shopify/react-native-skia/lib/module/web')
    .then(({ LoadSkiaWeb }) => LoadSkiaWeb({ locateFile: () => '/canvaskit.wasm' }))
    .then(() => import('./FxImpl'))
    .then((m) => (loaded = m.default))
    .catch(() => null);
  return loading;
}

export function FxView(p: FxImplProps & { fallback?: React.ReactNode }) {
  const [Impl, setImpl] = useState<ComponentType<FxImplProps> | null>(() => loaded);
  useEffect(() => {
    if (Impl) return;
    let alive = true;
    load().then((c) => {
      if (alive && c) setImpl(() => c);
    });
    return () => {
      alive = false;
    };
  }, [Impl]);
  const { fallback, ...rest } = p;
  return Impl ? <Impl {...rest} /> : <>{fallback ?? null}</>;
}
