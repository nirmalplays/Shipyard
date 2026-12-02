import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { colors } from '../theme';
import { Button, Card, T } from './ui';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Web only: offers "Install Shipyard" so the PWA runs standalone from the home screen. */
export function InstallApp() {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
  const [standalone] = useState(
    () =>
      isWeb &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true),
  );
  const [ios] = useState(() => isWeb && /iphone|ipad|ipod/i.test(navigator.userAgent));

  useEffect(() => {
    if (!isWeb) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as PromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, [isWeb]);

  if (Platform.OS !== 'web' || standalone || (!prompt && !ios)) return null;
  return (
    <Card style={{ borderColor: colors.accent }}>
      <T variant="h3">Install Shipyard</T>
      {prompt ? (
        <>
          <T variant="muted">Add it to your home screen. It opens full-screen like a normal app.</T>
          <Button
            title="Install app"
            onPress={async () => {
              await prompt.prompt();
              await prompt.userChoice;
              setPrompt(null);
            }}
          />
        </>
      ) : (
        <T variant="muted">On iPhone: tap the Share button in Safari, then “Add to Home Screen”.</T>
      )}
    </Card>
  );
}
