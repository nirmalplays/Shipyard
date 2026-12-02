// In-app voice / video call on the web (livekit-client in the browser). Same flow as the phone screen ([id].tsx).
import { StatusBar } from 'expo-status-bar';
import { Participant, RemoteParticipant, Room, RoomEvent, Track } from 'livekit-client';
import React, { useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { CALL_BG, CallIdentity, ControlBar, EndedOverlay, IncomingButtons, useDuration } from '../../components/call/CallChrome';
import { useCallSession } from '../../components/call/useCallSession';
import { Avatar } from '../../components/ui';
import { useStore } from '../../data/store';
import { type } from '../../theme/tokens';

function cameraOf(p?: Participant) {
  const pub = p?.getTrackPublication(Track.Source.Camera);
  return pub && pub.track && !pub.isMuted ? pub.track : undefined;
}

function WebVideo({ track, mirror, fit = 'cover' }: { track: Track; mirror?: boolean; fit?: 'cover' | 'contain' }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return React.createElement('video', {
    ref,
    autoPlay: true,
    playsInline: true,
    muted: true,
    style: { width: '100%', height: '100%', objectFit: fit, transform: mirror ? 'scaleX(-1)' : undefined, background: '#000' },
  });
}

export default function CallScreenWeb() {
  const s = useCallSession();
  const { state } = useStore();
  const [room] = useState(() => new Room({ adaptiveStream: true, dynacast: true }));
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const [joinedAt, setJoinedAt] = useState<number | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const sRef = useRef(s);
  useEffect(() => {
    sRef.current = s;
  });

  const live = !!s.conn && (s.phase === 'outgoing' || s.phase === 'active');
  const url = s.conn?.url;
  const token = s.conn?.token;
  const canPublish = s.conn?.canPublish !== false;
  const video = s.kind === 'video';

  // Connect once there's a token; publish mic (and camera for video calls).
  useEffect(() => {
    if (!live || !url || !token) return;
    const audioEls = new Map<string, HTMLMediaElement[]>();
    const onSub = (track: Track) => {
      if (track.kind === Track.Kind.Audio) {
        const el = track.attach();
        el.style.display = 'none';
        document.body.appendChild(el);
        audioEls.set(track.sid ?? String(Math.random()), [el]);
      }
      rerender();
    };
    const onUnsub = (track: Track) => {
      track.detach().forEach((el) => el.remove());
      rerender();
    };
    const onLeft = () => {
      rerender();
      if (sRef.current.isDm && room.remoteParticipants.size === 0) sRef.current.hangup();
    };
    room
      .on(RoomEvent.TrackSubscribed, onSub)
      .on(RoomEvent.TrackUnsubscribed, onUnsub)
      .on(RoomEvent.ParticipantConnected, rerender)
      .on(RoomEvent.ParticipantDisconnected, onLeft)
      .on(RoomEvent.TrackMuted, rerender)
      .on(RoomEvent.TrackUnmuted, rerender)
      .on(RoomEvent.LocalTrackPublished, rerender)
      .on(RoomEvent.LocalTrackUnpublished, rerender);
    room
      .connect(url, token)
      .then(async () => {
        setJoinedAt(Date.now());
        if (canPublish) {
          await room.localParticipant.setMicrophoneEnabled(true);
          if (video) await room.localParticipant.setCameraEnabled(true);
        }
        rerender();
      })
      .catch((e) => setMediaError(e instanceof Error ? e.message : String(e)));
    return () => {
      room.removeAllListeners();
      room.disconnect();
      audioEls.forEach((els) => els.forEach((el) => el.remove()));
    };
  }, [live, url, token, canPublish, video, room]);

  const remotes: RemoteParticipant[] = Array.from(room.remoteParticipants.values());
  const duration = useDuration(s.startedAt ?? (remotes.length ? joinedAt : null));
  const local = room.localParticipant;
  const micOn = local?.isMicrophoneEnabled ?? false;
  const camOn = local?.isCameraEnabled ?? false;
  const localCam = cameraOf(local);
  const name = s.isRoom ? s.title : s.peer?.name ?? s.title;
  const who = (id: string) => state?.users[id];

  const subtitle =
    s.phase === 'incoming'
      ? `Incoming ${video ? 'video' : 'voice'} call`
      : s.phase === 'ended'
        ? s.label
        : mediaError ?? s.error ?? (s.phase === 'outgoing' ? (s.conn ? 'Ringing…' : 'Calling…') : duration ?? (s.isRoom ? 'Waiting for others…' : 'Connecting…'));

  let stage: React.ReactNode;
  if (s.phase === 'incoming') {
    stage = (
      <View style={{ flex: 1, justifyContent: 'space-between', paddingVertical: 60 }}>
        <CallIdentity name={name} userId={s.isDm ? s.peer?.id : undefined} subtitle={subtitle} />
        <IncomingButtons kind={s.kind} onAccept={s.accept} onDecline={s.decline} />
      </View>
    );
  } else if (remotes.length > 1) {
    stage = (
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 12, paddingTop: 80, justifyContent: 'center' }}>
        {remotes.map((p) => {
          const cam = cameraOf(p);
          const u = who(p.identity);
          return (
            <View key={p.identity} style={{ width: 320, height: 240, borderRadius: 18, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}>
              {cam ? <WebVideo track={cam} /> : <Avatar name={u?.name ?? p.name ?? '?'} userId={p.identity} size={72} />}
              <Text style={[type.caption, { position: 'absolute', left: 10, bottom: 8, color: '#FFFFFF' }]}>{u?.name ?? p.name ?? 'Member'}</Text>
            </View>
          );
        })}
      </View>
    );
  } else {
    const p = remotes[0];
    const cam = cameraOf(p);
    stage = cam ? (
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
        <WebVideo track={cam} fit="contain" />
      </View>
    ) : (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <CallIdentity name={p ? who(p.identity)?.name ?? p.name ?? name : name} userId={p?.identity ?? (s.isDm ? s.peer?.id : undefined)} subtitle={subtitle} />
        {!s.conn && s.phase !== 'ended' && !s.error ? <ActivityIndicator color="#FFFFFF" style={{ marginTop: 24 }} /> : null}
      </View>
    );
  }

  const showTop = s.phase !== 'incoming' && (remotes.length > 1 || !!cameraOf(remotes[0]));
  return (
    <View style={{ flex: 1, backgroundColor: CALL_BG }}>
      <StatusBar style="light" />
      {stage}
      {showTop ? (
        <View style={{ position: 'absolute', top: 18, left: 20, right: 220 }}>
          <Text style={[type.bodyMedium, { fontSize: 20, color: '#FFFFFF' }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[type.footnote, { color: 'rgba(255,255,255,0.8)' }]}>{subtitle}</Text>
        </View>
      ) : null}
      {camOn && localCam && s.phase !== 'incoming' ? (
        <View style={{ position: 'absolute', top: 16, right: 16, width: 200, height: 150, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }}>
          <WebVideo track={localCam} mirror />
        </View>
      ) : null}
      {s.phase === 'outgoing' || s.phase === 'active' ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 520 }}>
            <ControlBar
              micOn={micOn}
              camOn={camOn}
              canPublish={canPublish}
              onMic={() => local.setMicrophoneEnabled(!micOn).then(rerender).catch(() => {})}
              onCam={() => local.setCameraEnabled(!camOn).then(rerender).catch(() => {})}
              onEnd={s.hangup}
            />
          </View>
        </View>
      ) : null}
      {s.phase === 'ended' && s.label ? <EndedOverlay text={s.label} /> : null}
    </View>
  );
}
