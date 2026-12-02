// Compatibility layer: older screens import `colors` from here. Every value maps onto the spec tokens in
// theme/tokens.ts, so there is one source of truth. New code should import from './theme/tokens'.
import { c, mono as monoFont, pastelFor, radius as r } from './theme/tokens';

export const colors = {
  bg: c.bgGrouped,
  surface: c.bgCard,
  surface2: c.bgFill,
  border: c.separator,
  text: c.textPrimary,
  muted: c.textSecondary,
  faint: c.textTertiary,
  accent: c.tint,
  accentDark: c.tintPressed,
  accentSoft: c.tintSoft,
  green: c.greenText,
  greenSoft: c.greenSoft,
  amber: c.orangeText,
  amberSoft: c.orangeSoft,
  red: c.redText,
  redSoft: c.redSoft,
  blue: c.link,
  orange: c.orange,
  code: c.codeBg,
  onAccent: c.onTint,
};

/** Soft cover gradients (profile covers, cards): two tints of the same pastel hue. */
export function bannerFor(seed: string): readonly [string, string] {
  const [bg, fg] = pastelFor(seed);
  return [bg, fg + '55'];
}

export const radius = { sm: 8, md: r.card, lg: r.card, pill: r.pill };
export const space = (n: number) => n * 4;
export const mono = monoFont as string;
