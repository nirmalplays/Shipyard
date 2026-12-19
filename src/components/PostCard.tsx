// Reddit-style post (Main.dc.html / Feed.dc.html): thread tile, title, body, dev-native media,
// violet vote pill, comment and share pills, bookmark. "column" = the vote column layout on thread pages.
import { router } from 'expo-router';
import { Bookmark, Ellipsis, MessageCircle, Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking, Platform, Pressable, Share, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { rankFor } from '../data/rep';
import { setSpotlight } from '../data/growth';
import { useStore } from '../data/store';
import type { Post } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';
import { FitImage } from './FitImage';
import { EditPostSheet } from './EditPostSheet';
import { PostMediaView } from './PostMedia';
import { ReportSheet } from './ReportSheet';
import { Sheet } from './Sheet';
import { AvatarWithFrame, NameWithFlair } from './Flair';
import { Avatar, CodeBlock, Icon, MonoLabel, PressableScale, Tag, timeAgo } from './ui';
import { MentionText } from './Mentions';
import { YouTubeEmbed, youTubeId } from './YouTubeEmbed';

export function fmtCount(n: number) {
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return String(n);
}

export function RankDot({ rep }: { rep: number }) {
  const r = rankFor(rep);
  if (!r.color) return null;
  return <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: r.color }} accessibilityLabel={`${r.name} rank`} />;
}

function Arrow({ up, filled, color }: { up: boolean; filled: boolean; color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path
        d={up ? 'M12 4l7 9h-4.5v7h-5v-7H5z' : 'M12 20l7-9h-4.5V4h-5v7H5z'}
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Up / down vote. Upvoted = solid accent pill; otherwise a neutral pill. */
export function VotePill({ post }: { post: Post }) {
  const { actions } = useStore();
  const v = post.myVote ?? 0;
  const on = v === 1;
  const fg = on ? '#FFFFFF' : v === -1 ? c.ac : c.tx;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: 34, borderRadius: 17, backgroundColor: on ? c.ac : c.s2, paddingHorizontal: 4 }}>
      <Pressable
        onPress={() => {
          haptic(on ? 'tick' : 'tap');
          actions.votePost(post.id, on ? 0 : 1);
        }}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={on ? 'Remove upvote' : 'Upvote'}
        accessibilityState={{ selected: on }}
        style={{ width: 28, height: 34, alignItems: 'center', justifyContent: 'center' }}
      >
        <Arrow up filled={on} color={fg} />
      </Pressable>
      <Text style={[type.footnote, weight(500), { color: fg, minWidth: 18, textAlign: 'center' }]}>{fmtCount(post.score ?? 0)}</Text>
      <Pressable
        onPress={() => {
          haptic('tick');
          actions.votePost(post.id, v === -1 ? 0 : -1);
        }}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={v === -1 ? 'Remove downvote' : 'Downvote'}
        style={{ width: 28, height: 34, alignItems: 'center', justifyContent: 'center', opacity: on ? 0.7 : 1 }}
      >
        <Arrow up={false} filled={v === -1} color={fg} />
      </Pressable>
    </View>
  );
}

function VoteColumn({ post }: { post: Post }) {
  const { actions } = useStore();
  const v = post.myVote ?? 0;
  return (
    <View style={{ width: 34, alignItems: 'center', gap: 2 }}>
      <Pressable onPress={() => { haptic('tap'); actions.votePost(post.id, v === 1 ? 0 : 1); }} hitSlop={6} accessibilityLabel="Upvote" accessibilityState={{ selected: v === 1 }}>
        <Arrow up filled={v === 1} color={v === 1 ? c.ac : c.sub} />
      </Pressable>
      <Text style={[type.footnote, weight(500), { color: v === 1 ? c.ac : c.tx }]}>{fmtCount(post.score ?? 0)}</Text>
      <Pressable onPress={() => { haptic('tick'); actions.votePost(post.id, v === -1 ? 0 : -1); }} hitSlop={6} accessibilityLabel="Downvote">
        <Arrow up={false} filled={v === -1} color={v === -1 ? c.ac : c.sub} />
      </Pressable>
    </View>
  );
}

function ActionPill({ icon, label, onPress }: { icon: typeof Send; label: string; onPress: () => void }) {
  return (
    <PressableScale
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: c.s2 }}
    >
      <Icon as={icon} size={16} color={c.tx} />
      <Text style={[type.footnote, { color: c.tx }]}>{label}</Text>
    </PressableScale>
  );
}

export function PostCard({ post, full, column, reason }: { post: Post; full?: boolean; column?: boolean; reason?: string }) {
  const { state, actions, showToast } = useStore();
  const meId = state.meId!;
  const author = state.users[post.authorId];
  const isAdmin = !!state.users[meId]?.isAdmin;
  const thread = post.threadId ? state.threads.find((t) => t.id === post.threadId) : undefined;
  const squad = post.squadId ? state.squads.find((s) => s.id === post.squadId) : undefined;
  const project = post.projectId ? state.projects.find((p) => p.id === post.projectId) : undefined;
  const [menu, setMenu] = useState<null | 'menu' | 'report' | 'delete' | 'edit'>(null);
  if (!author) return null;
  const open = () => router.push(`/post/${post.id}`);

  const share = async () => {
    haptic('tick');
    const url = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/post/${post.id}` : `shipyard://post/${post.id}`;
    try {
      await Share.share({ message: `${post.title ?? post.body.slice(0, 80)} on Shipyard ${url}`, url });
    } catch {}
  };

  const media = (
    <>
      {post.media?.length ? <PostMediaView media={post.media} compact={column} /> : null}
      {post.code ? <CodeBlock code={post.code} lang={post.lang} /> : null}
      {post.link && youTubeId(post.link) ? (
        <YouTubeEmbed id={youTubeId(post.link)!} title={post.linkMeta?.title} credit={post.linkMeta?.credit} thumb={post.linkMeta?.image} />
      ) : post.link && post.linkMeta?.image ? (
        // Shared link with a preview: the source's image and title, credited, opening the original.
        <Pressable
          onPress={() => Linking.openURL(post.link!)}
          accessibilityRole="link"
          accessibilityLabel={`${post.linkMeta.title ?? 'Link'}${post.linkMeta.credit ? `, via ${post.linkMeta.credit}` : ''}`}
          style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 16, overflow: 'hidden', backgroundColor: c.s1 }}
        >
          <FitImage uri={post.linkMeta.image} width={post.linkMeta.w} height={post.linkMeta.h} />
          <View style={{ paddingHorizontal: 14, paddingVertical: 11, gap: 2 }}>
            {post.linkMeta.title ? (
              <Text style={[type.footnote, weight(600), { color: c.tx }]} numberOfLines={2}>
                {post.linkMeta.title}
              </Text>
            ) : null}
            <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
              {post.linkMeta.credit ? `via ${post.linkMeta.credit}` : (post.linkMeta.site ?? post.link.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}
            </Text>
          </View>
        </Pressable>
      ) : post.link ? (
        <Pressable
          onPress={() => Linking.openURL(post.link!)}
          style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 14, padding: 12, gap: 2, backgroundColor: c.s1 }}
        >
          <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
            {post.link.replace(/^https?:\/\//, '')}
          </Text>
          <MonoLabel>Open link</MonoLabel>
        </Pressable>
      ) : null}
      {squad || project ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {squad ? (
            <Pressable onPress={() => router.push(`/squad/${squad.id}`)}>
              <Tag label={`Squad · ${squad.name}`} mono />
            </Pressable>
          ) : null}
          {project ? (
            <Pressable onPress={() => router.push(`/project/${project.id}`)}>
              <Tag label={`Project · ${project.title}`} mono />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </>
  );

  const sheets = (
    <>
      <Sheet
        visible={menu === 'menu'}
        onClose={() => setMenu(null)}
        options={[
          { label: post.saved ? 'Unsave' : 'Save', onPress: () => actions.savePost(post.id) },
          ...(author.id === meId
            ? [
                { label: 'Edit post', onPress: () => setMenu('edit') },
                { label: 'Delete post', destructive: true, onPress: () => setMenu('delete') },
              ]
            : []),
          ...(author.id !== meId ? [{ label: 'Not interested', onPress: () => actions.feedFeedback('hide_post', post.id) }] : []),
          ...(thread ? [{ label: `Show less from t/${thread.name}`, onPress: () => actions.feedFeedback('less_thread', thread.id) }] : []),
          ...(author.id !== meId ? [{ label: `Show less from ${author.username}`, onPress: () => actions.feedFeedback('less_author', author.id) }] : []),
          ...(isAdmin && !post.id.startsWith('ann_')
            ? [{ label: 'Make Project of the Week', onPress: () => setSpotlight(post.id).then(() => showToast('Project of the Week set. The author was told.'), (e) => showToast(e instanceof Error ? e.message : String(e))) }]
            : []),
          { label: `View ${author.username}`, onPress: () => router.push(`/profile/${author.id}`) },
          ...(thread ? [{ label: `Open t/${thread.name}`, onPress: () => router.push(`/thread/${thread.id}`) }] : []),
          ...(author.id !== meId
            ? [
                { label: 'Report post', destructive: true, onPress: () => setMenu('report') },
                { label: `Block ${author.username}`, destructive: true, onPress: () => actions.toggleBlock(author.id) },
              ]
            : []),
        ]}
      />
      <ReportSheet visible={menu === 'report'} onClose={() => setMenu(null)} what="this post" onSend={(r) => actions.report('post', post.id, r)} />
      <Sheet
        visible={menu === 'delete'}
        onClose={() => setMenu(null)}
        title="Delete this post? Comments and votes on it go too. This can't be undone."
        options={[{ label: 'Delete post', destructive: true, onPress: () => { haptic('warning'); actions.deletePost(post.id); if (full) router.back(); } }]}
      />
      <EditPostSheet post={post} visible={menu === 'edit'} onClose={() => setMenu(null)} />
    </>
  );

  if (column) {
    return (
      <Pressable onPress={open} onLongPress={() => setMenu('menu')} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
        <VoteColumn post={post} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Avatar name={author.name} userId={author.id} size={18} />
            <Text style={[type.caption, { color: c.sub }]}>{author.username}</Text>
            <RankDot rep={author.rep} />
            <Text style={[type.caption, { color: c.sub }]}>· {timeAgo(post.createdAt)}</Text>
          </View>
          <Text style={{ fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: c.tx, ...weight(500) }}>{post.title ?? post.body}</Text>
          {post.title ? (
            <MentionText style={[type.callout, { color: c.sub }]} numberOfLines={2} text={post.body} />
          ) : null}
          {media}
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 4 }}>
            <Text style={[type.footnote, { color: c.sub }]}>{post.comments.length} {post.comments.length === 1 ? 'comment' : 'comments'}</Text>
            <Pressable onPress={share} hitSlop={6}>
              <Text style={[type.footnote, { color: c.sub }]}>Share</Text>
            </Pressable>
            <Pressable onPress={() => { haptic('tick'); actions.savePost(post.id); }} hitSlop={6}>
              <Text style={[type.footnote, { color: post.saved ? c.ac : c.sub }]}>{post.saved ? 'Saved' : 'Save'}</Text>
            </Pressable>
          </View>
        </View>
        {sheets}
      </Pressable>
    );
  }

  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 10 }}>
      {reason && !/^(From (someone|t\/)|Popular on|Matches your)/.test(reason) ? <Text style={[type.caption, weight(500), { color: c.sub }]}>{reason}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <AvatarWithFrame name={author.name} userId={author.id} size={36} onPress={() => router.push(`/profile/${author.id}`)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
            <NameWithFlair userId={author.id} name={author.name} textStyle={[type.callout, weight(600)]} />
            <Text style={[type.footnote, { color: c.sub }]}> · {timeAgo(post.createdAt)}{post.editedAt ? ' · edited' : ''}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <RankDot rep={author.rep} />
            {thread ? (
              <Text onPress={() => router.push(`/thread/${thread.id}`)} accessibilityRole="link" style={[type.caption, weight(500), { color: c.ac, flexShrink: 1 }]} numberOfLines={1}>
                t/{thread.name}
              </Text>
            ) : (
              <Text style={[type.caption, { color: c.sub, flexShrink: 1 }]} numberOfLines={1}>
                {author.title || author.role || `@${author.username}`}
              </Text>
            )}
          </View>
        </View>
        {post.flair ? <Tag label={post.flair} /> : null}
        {thread && !thread.joined ? (
          <PressableScale
            onPress={() => {
              haptic('success');
              actions.joinThread(thread.id);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Join t/${thread.name}`}
            style={{ height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.ac, justifyContent: 'center' }}
          >
            <Text style={[type.caption, weight(500), { color: '#FFFFFF' }]}>Join</Text>
          </PressableScale>
        ) : null}
        <Pressable onPress={() => setMenu('menu')} hitSlop={10} accessibilityLabel="Post menu">
          <Icon as={Ellipsis} size={18} color={c.sub} />
        </Pressable>
      </View>

      <Pressable onPress={full ? undefined : open} style={{ gap: 4 }}>
        {post.title ? <Text style={[type.headline, { color: c.tx }]}>{post.title}</Text> : null}
        <MentionText style={[type.body, { lineHeight: 22, color: post.title ? c.sub : c.tx }]} numberOfLines={full ? undefined : 5} text={post.body} />
        {!full && (post.body.length > 230 || post.body.split('\n').length > 5) ? <Text style={[type.footnote, weight(500), { color: c.sub }]}>Read more</Text> : null}
      </Pressable>
      {media}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
        <VotePill post={post} />
        <ActionPill icon={MessageCircle} label={fmtCount(post.comments.length)} onPress={open} />
        <ActionPill icon={Send} label="Share" onPress={share} />
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => {
            haptic('tick');
            actions.savePost(post.id);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={post.saved ? 'Unsave' : 'Save'}
          accessibilityState={{ selected: !!post.saved }}
        >
          <Icon as={Bookmark} size={22} color={post.saved ? c.ac : c.tx} fill={post.saved ? c.ac : undefined} />
        </Pressable>
      </View>
      {sheets}
    </View>
  );
}
