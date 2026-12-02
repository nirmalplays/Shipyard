// Native: Skia is linked into the app, so the renderer is imported directly.
import React from 'react';
import FxImpl, { FxImplProps } from './FxImpl';

export function FxView(p: FxImplProps & { fallback?: React.ReactNode }) {
  const { fallback: _fallback, ...rest } = p;
  return <FxImpl {...rest} />;
}
