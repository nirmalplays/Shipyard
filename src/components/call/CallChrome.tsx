// Call screen pieces shared by phone and web: full-screen dark stage, caller avatar, timer, incoming-call buttons and
// the in-call control bar (mute, camera, flip, speaker, hang up). Same layout idea as WhatsApp / Instagram calls.
import { Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff, Volume1, Volume2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { callDuration } from '../../data/calls';
import { haptic } from '../../theme/haptics';
import { sig, type, weight } from '../../theme/tokens';
import { Avatar, Icon } from '../ui';

export const CALL_BG = '#0B0A12';
const RED = '#EF4444';
const GREEN = '#22C55E';

/** "m:ss" since `from`, ticking every second (null = not started). */
export function useDuration(from: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!from) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [from]);
  return from ? callDuration(now - from) : null;
}

export function CallIdentity({ name, userId, subtitle, size = 112 }: { name: string; userId?: string; subtitle: string; size?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <View style={{ borderRadius: size, borderWidth: 2, borderColor: 'rgba(255,255,255,0.15)', padding: 4 }}>
        <Avatar name={name} userId={userId} size={size} />
      </View>
      <Text style={{ fontSize: 28, letterSpacing: -0.6, color: '#FFFFFF', textAlign: 'center', ...weight(500) }} numberOfLines={2}>
        {name}
      </Text>
      <Text style={[type.callout, { color: 'rgba(255,255,255,0.7)' }]}>{subtitle}</Text>
    </View>
  );
}

function RoundButton({ icon, label, onPress, bg, size = 64, active }: { icon: typeof Mic; label: string; onPress: () => void; bg?: string; size?: number; active?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Pressable
        onPress={() => {
          haptic('tap');
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={active !== undefined ? { selected: active } : undefined}
        style={({ pressed }) => ({
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg ?? (active ? '#FFFFFF' : 'rgba(255,255,255,0.16)'),
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Icon as={icon} size={size * 0.4} color={bg ? '#FFFFFF' : active ? '#000000' : '#FFFFFF'} />
      </Pressable>
      <Text style={[type.caption, { color: 'rgba(255,255,255,0.8)' }]}>{label}</Text>
    </View>
  );
}

export function IncomingButtons({ kind, onAccept, onDecline }: { kind: 'audio' | 'video'; onAccept: () => void; onDecline: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 40 }}>
      <RoundButton icon={PhoneOff} label="Decline" bg={RED} size={72} onPress={onDecline} />
      <RoundButton icon={kind === 'video' ? Video : Phone} label="Accept" bg={GREEN} size={72} onPress={onAccept} />
    </View>
  );
}

export function ControlBar(p: {
  micOn: boolean;
  camOn: boolean;
  speakerOn?: boolean;
  canPublish?: boolean;
  onMic: () => void;
  onCam: () => void;
  onFlip?: () => void;
  onSpeaker?: () => void;
  onEnd: () => void;
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-start', paddingHorizontal: 8, paddingVertical: 14, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 28, marginHorizontal: 12 }}>
      {p.canPublish !== false ? (
        <>
          <RoundButton icon={p.micOn ? Mic : MicOff} label={p.micOn ? 'Mute' : 'Unmute'} active={!p.micOn} onPress={p.onMic} size={56} />
          <RoundButton icon={p.camOn ? Video : VideoOff} label={p.camOn ? 'Camera' : 'Camera off'} active={!p.camOn} onPress={p.onCam} size={56} />
          {p.onFlip && p.camOn ? <RoundButton icon={SwitchCamera} label="Flip" onPress={p.onFlip} size={56} /> : null}
        </>
      ) : null}
      {p.onSpeaker ? <RoundButton icon={p.speakerOn ? Volume2 : Volume1} label={p.speakerOn ? 'Speaker' : 'Phone'} active={p.speakerOn} onPress={p.onSpeaker} size={56} /> : null}
      <RoundButton icon={PhoneOff} label="End" bg={RED} onPress={p.onEnd} size={56} />
    </View>
  );
}

export function EndedOverlay({ text }: { text: string }) {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 140, alignItems: 'center' }}>
      <View style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)' }}>
        <Text style={[type.callout, { color: '#FFFFFF' }]}>{text}</Text>
      </View>
    </View>
  );
}

export const callAccent = sig.violet;
