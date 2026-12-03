// Report flow used everywhere: 1) pick a reason, 2) "Something else" asks what is wrong, 3) confirm before sending.
// Nothing is sent until the member taps "Send report" on the last step.
import { AlertTriangle, ChevronLeft } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { haptic } from '../theme/haptics';
import { c, radius, type, weight } from '../theme/tokens';
import { KAV } from './KAV';
import { REPORT_REASONS } from './Sheet';
import { Button, Icon } from './ui';

const OTHER = 'Something else';

export function ReportSheet({
  visible,
  onClose,
  what,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  /** What is being reported, e.g. "@username", "this post", "this message". */
  what: string;
  onSend: (reason: string) => void;
}) {
  const [step, setStep] = useState<'reason' | 'details' | 'confirm'>('reason');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const close = () => {
    setStep('reason');
    setReason('');
    setDetails('');
    onClose();
  };
  const full = reason === OTHER ? `${OTHER}: ${details.trim()}` : details.trim() ? `${reason}: ${details.trim()}` : reason;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Cancel report">
        <KAV style={styles.wrap}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.grip} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              {step !== 'reason' ? (
                <Pressable onPress={() => setStep(step === 'confirm' && reason === OTHER ? 'details' : 'reason')} hitSlop={10} accessibilityLabel="Back">
                  <Icon as={ChevronLeft} size={22} color={c.tx} />
                </Pressable>
              ) : null}
              <Text style={[type.headline, weight(600), { color: c.tx, flex: 1 }]}>
                {step === 'reason' ? `Why are you reporting ${what}?` : step === 'details' ? 'Tell us what is wrong' : `Report ${what}?`}
              </Text>
            </View>

            {step === 'reason'
              ? REPORT_REASONS.map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => {
                      haptic('tick');
                      setReason(r);
                      setStep(r === OTHER ? 'details' : 'confirm');
                    }}
                    accessibilityRole="button"
                    style={styles.row}
                  >
                    <Text style={[type.body, { color: c.tx }]}>{r}</Text>
                  </Pressable>
                ))
              : null}

            {step === 'details' ? (
              <View style={{ gap: 12 }}>
                <TextInput
                  value={details}
                  onChangeText={setDetails}
                  autoFocus
                  multiline
                  maxLength={500}
                  placeholder="Describe the problem so moderators can act on it"
                  placeholderTextColor={c.faint}
                  style={[type.body, { minHeight: 110, color: c.tx, borderWidth: 0.5, borderColor: c.bd, borderRadius: 14, padding: 12, textAlignVertical: 'top' }]}
                />
                <Text style={[type.caption, { color: c.sub }]}>{details.trim().length < 10 ? 'At least 10 characters.' : `${details.length}/500`}</Text>
                <Button title="Next" disabled={details.trim().length < 10} onPress={() => setStep('confirm')} />
              </View>
            ) : null}

            {step === 'confirm' ? (
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.s2 }}>
                  <Icon as={AlertTriangle} size={18} color={c.danger} />
                  <Text style={[type.footnote, { color: c.tx, flex: 1 }]}>
                    You are reporting {what} for <Text style={weight(600)}>{reason === OTHER ? details.trim() : reason}</Text>. Moderators review every report within 24 hours. The person is not told who reported them. False or spam reports can limit your account.
                  </Text>
                </View>
                <Button
                  title="Send report"
                  variant="danger"
                  onPress={() => {
                    haptic('warning');
                    onSend(full);
                    close();
                  }}
                />
                <Button title="Cancel" variant="ghost" onPress={close} />
              </View>
            ) : null}
          </Pressable>
        </KAV>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' },
  wrap: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  sheet: { backgroundColor: c.s1, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero, borderWidth: 0.5, borderColor: c.bd, padding: 16, paddingBottom: 30 },
  grip: { width: 36, height: 4, borderRadius: 2, backgroundColor: c.bd, alignSelf: 'center', marginBottom: 12 },
  row: { paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: c.bd },
});
