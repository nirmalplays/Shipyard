import React, { useState } from 'react';
import { View } from 'react-native';
import type { WinType } from '../data/types';
import { haptic } from '../theme/haptics';
import { Sheet } from './Sheet';
import { Button, Chip, Input, T, Wrap } from './ui';

export const WIN_LABELS: Record<WinType, string> = {
  interview: 'Interview',
  gig: 'Paid gig',
  job: 'Got hired',
  shipped: 'Shipped',
};

export function WinComposer({
  visible,
  onClose,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  onSend: (t: WinType, body: string) => void;
}) {
  const [type, setType] = useState<WinType>('interview');
  const [body, setBody] = useState('');
  return (
    <Sheet visible={visible} onClose={onClose} title="Share a win">
      <View style={{ gap: 12 }}>
        <T variant="muted">Every win lands on the Got Hired wall and in The Pool.</T>
        <Wrap>
          {(Object.keys(WIN_LABELS) as WinType[]).map((k) => (
            <Chip key={k} label={WIN_LABELS[k]} selected={type === k} onPress={() => setType(k)} />
          ))}
        </Wrap>
        <Input value={body} onChangeText={setBody} placeholder="e.g. Cleared round 2 at a Chennai startup" />
        <Button
          title="Celebrate it"
          disabled={!body.trim()}
          onPress={() => {
            haptic('success');
            onSend(type, body.trim());
            setBody('');
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}
