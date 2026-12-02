// In-app voice / video call on phones (LiveKit native WebRTC). /call/<call id> for chat calls (rings the other side),
// /call/room?room=class_<uuid>&title=... for live classes and mock interviews. The web build uses [id].web.tsx.
import {
  AndroidAudioTypePresets,
  AudioSession,
  isTrackReference,
  LiveKitRoom,
  TrackReferenceOrPlaceholder,
  useLocalParticipant,
  useRemoteParticipants,
  useTracks,
  VideoTrack,
} from '@livekit/react-native';
import { StatusBar } from 'expo-status-bar';
import { Track } from 'livekit-client';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, PermissionsAndroid, Platform, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CALL_BG, CallIdentity, ControlBar, EndedOverlay, IncomingButtons, useDuration } from '../../components/call/CallChrome';
import { useCallSession } from '../../components/call/useCallSession';
import { Avatar } from '../../components/ui';
import { useStore } from '../../data/store';
import { type } from '../../theme/tokens';

type Session = ReturnType<typeof useCallSession>;

export default function CallScreen() {
  const s = useCallSession();
  const [perms, setPerms] = useState<'asking' | 'ok' | 'denied'>(Platform.OS === 'android' ? 'asking' : 'ok');
  const [joinedAt, setJoinedAt] = useState<number | null>(null);

  // Camera + mic permission, asked once when the call screen opens (like any calling app).
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    PermissionsAndroid.requestMultiple([PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, PermissionsAndroid.PERMISSIONS.CAMERA])
      .then((r) => setPerms(r[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === 'granted' ? 'ok' : 'denied'))
      .catch(() => setPerms('denied'));
  }, []);

  // Voice calls start on the earpiece, video calls on the speaker; headsets and bluetooth win when connected.
  useEffect(() => {
    const first = s.kind === 'video' ? 'speaker' : 'earpiece';
    const second = s.kind === 'video' ? 'earpiece' : 'speaker';
    AudioSession.configureAudio({
      android: { preferredOutputList: ['bluetooth', 'headset', first, second], audioTypeOptions: AndroidAudioTypePresets.communication },
      ios: { defaultOutput: first },
    })
      .then(() => AudioSession.startAudioSession())
      .catch(() => {});
    return () => {
      AudioSession.stopAudioSession().catch(() => {});
    };
  }, [s.kind]);

  const name = s.isRoom ? s.title : s.peer?.name ?? s.title;
  const verb = s.kind === 'video' ? 'video' : 'voice';

  let body: React.ReactNode;
  if (s.phase === 'incoming') {
    body = (
      <View style={{ flex: 1, justifyContent: 'space-between', paddingVertical: 60 }}>
        <CallIdentity name={name} userId={s.isDm ? s.peer?.id : undefined} subtitle={`Incoming ${verb} call${s.isDm ? '' : ` · ${s.title}`}`} />
        <IncomingButtons kind={s.kind} onAccept={s.accept} onDecline={s.decline} />
      </View>
    );
  } else if (s.conn && s.phase !== 'loading' && perms !== 'asking') {
    body = (
      <LiveKitRoom
        serverUrl={s.conn.url}
        token={s.conn.token}
        connect={s.phase !== 'ended'}
        audio={s.conn.canPublish && perms === 'ok'}
        video={s.conn.canPublish && perms === 'ok' && s.kind === 'video'}
        options={{ adaptiveStream: true, dynacast: true }}
        onConnected={() => setJoinedAt((t) => t ?? Date.now())}
        onError={() => {}}
      >
        <InCall s={s} joinedAt={joinedAt} perms={perms} />
      </LiveKitRoom>
    );
  } else {
    body = (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <CallIdentity name={name} userId={s.isDm ? s.peer?.id : undefined} subtitle={s.phase === 'ended' ? s.label : s.error ?? (s.phase === 'outgoing' ? 'Calling…' : 'Connecting…')} />
        {s.phase !== 'ended' && !s.error ? <ActivityIndicator color="#FFFFFF" style={{ marginTop: 24 }} /> : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: CALL_BG }}>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1 }}>{body}</SafeAreaView>
      {s.phase === 'ended' && s.label ? <EndedOverlay text={s.label} /> : null}
    </View>
  );
}

function InCall({ s, joinedAt, perms }: { s: Session; joinedAt: number | null; perms: 'asking' | 'ok' | 'denied' }) {
  const { state } = useStore();
  const { width } = useWindowDimensions();
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false });
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const remotes = useRemoteParticipants();
  const [speaker, setSpeaker] = useState(s.kind === 'video');
  const duration = useDuration(s.startedAt ?? (remotes.length ? joinedAt : null));

  // 1:1 calls end when the other person leaves (like WhatsApp). Group calls and classes keep going.
  const hadRemote = useRef(false);
  const hangup = s.hangup;
  useEffect(() => {
    if (remotes.length) hadRemote.current = true;
    else if (hadRemote.current && s.isDm) hangup();
  }, [remotes.length, s.isDm, hangup]);

  const remoteTracks = tracks.filter((t) => !t.participant.isLocal);
  const local = tracks.find((t) => t.participant.isLocal);
  const visible = (t?: TrackReferenceOrPlaceholder) => !!t && isTrackReference(t) && !t.publication.isMuted;
  const who = (identity: string) => state?.users[identity];

  const subtitle =
    perms === 'denied'
      ? 'Microphone permission is off. Allow it in Settings to talk.'
      : s.phase === 'outgoing'
        ? 'Ringing…'
        : s.phase === 'ended'
          ? s.label
          : duration ?? (s.isRoom ? 'Waiting for others…' : 'Connecting…');

  let stage: React.ReactNode;
  if (remoteTracks.length <= 1) {
    const t = remoteTracks[0];
    stage = visible(t) ? (
      <VideoTrack trackRef={t as Extract<TrackReferenceOrPlaceholder, { publication: object }>} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} objectFit="cover" zOrder={0} />
    ) : (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <CallIdentity name={t ? who(t.participant.identity)?.name ?? t.participant.name ?? s.title : s.isRoom ? s.title : s.peer?.name ?? s.title} userId={t?.participant.identity ?? s.peer?.id} subtitle={subtitle} />
      </View>
    );
  } else {
    const cols = remoteTracks.length > 4 ? 3 : 2;
    const tile = (width - 12 * (cols + 1)) / cols;
    stage = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 12, paddingTop: 80 }}>
        {remoteTracks.map((t) => {
          const u = who(t.participant.identity);
          return (
            <View key={t.participant.identity} style={{ width: tile, height: tile * 1.25, borderRadius: 18, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}>
              {visible(t) ? (
                <VideoTrack trackRef={t as Extract<TrackReferenceOrPlaceholder, { publication: object }>} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} objectFit="cover" />
              ) : (
                <Avatar name={u?.name ?? t.participant.name ?? '?'} userId={t.participant.identity} size={64} />
              )}
              <Text style={[type.caption, { position: 'absolute', left: 8, bottom: 6, color: '#FFFFFF' }]} numberOfLines={1}>
                {u?.name ?? t.participant.name ?? 'Member'}
              </Text>
            </View>
          );
        })}
      </View>
    );
  }

  const remoteVideoFull = remoteTracks.length === 1 && visible(remoteTracks[0]);
  return (
    <View style={{ flex: 1 }}>
      {stage}
      {remoteVideoFull || remoteTracks.length > 1 ? (
        <View style={{ position: 'absolute', top: 12, left: 16, right: 140 }}>
          <Text style={[type.bodyMedium, { fontSize: 20, color: '#FFFFFF' }]} numberOfLines={1}>
            {s.isDm ? s.peer?.name ?? s.title : s.title}
          </Text>
          <Text style={[type.footnote, { color: 'rgba(255,255,255,0.8)' }]}>{subtitle}</Text>
        </View>
      ) : null}
      {isCameraEnabled && local && visible(local) ? (
        <View style={{ position: 'absolute', top: 12, right: 12, width: 112, height: 164, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }}>
          <VideoTrack trackRef={local as Extract<TrackReferenceOrPlaceholder, { publication: object }>} style={{ flex: 1 }} objectFit="cover" mirror zOrder={1} />
        </View>
      ) : null}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 16 }}>
        <ControlBar
          micOn={isMicrophoneEnabled}
          camOn={isCameraEnabled}
          speakerOn={speaker}
          canPublish={s.conn?.canPublish}
          onMic={() => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => {})}
          onCam={() => localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => {})}
          onFlip={() => {
            const track = localParticipant.getTrackPublication(Track.Source.Camera)?.track?.mediaStreamTrack as unknown as { _switchCamera?: () => void } | undefined;
            track?._switchCamera?.();
          }}
          onSpeaker={() => {
            const next = !speaker;
            setSpeaker(next);
            AudioSession.selectAudioOutput(next ? 'speaker' : 'earpiece').catch(() => {});
          }}
          onEnd={s.hangup}
        />
      </View>
    </View>
  );
}
