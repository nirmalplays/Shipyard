// Google refuses OAuth inside embedded browsers ("403 disallowed_useragent"): Instagram, WhatsApp, LinkedIn, Facebook,
// Gmail, Snapchat, Telegram and Android WebViews. People who open a shared Shipyard link from those apps get stuck on
// Google's error page. Detect them on web and move the sign-in to the real browser.
import { Platform } from 'react-native';

const EMBEDDED = /(FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|WhatsApp|Snapchat|Line\/|Telegram|MicroMessenger|GSA\/|; wv\))/i;

export function inAppBrowser(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  return EMBEDDED.test(navigator.userAgent || '');
}

/** Try to reopen the current page in the phone's real browser. Returns false when we can't (the caller explains). */
export function openInRealBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const url = window.location.href;
  if (/Android/i.test(navigator.userAgent)) {
    // Android: an intent URL hands the page to Chrome (or the default browser when Chrome is missing).
    const noScheme = url.replace(/^https?:\/\//, '');
    window.location.href = `intent://${noScheme}#Intent;scheme=https;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    return true;
  }
  return false; // iOS in-app browsers can't be escaped from script; the user has to use "Open in Safari".
}
