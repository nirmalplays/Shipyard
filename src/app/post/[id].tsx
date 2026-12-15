import { router, useLocalSearchParams } from 'expo-router';
import { Ellipsis, Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KAV } from '../../components/KAV';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PostCard, RankDot } from '../../components/PostCard';
import { RightRail } from '../../components/RightRail';
import { Sheet } from '../../components/Sheet';
import { Avatar, Empty, Header, Icon, MonoLabel, useWide, timeAgo } from '../../components/ui';
import { useMe, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, type, weight } from '../../theme/tokens';
import { insertMention, MentionSuggestions, MentionText } from '../../components/Mentions';

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, actions } = useStore();
  const me = useMe();
  const wide = useWide();
  const post = state.posts.find((p) => p.id === id);
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(0);
  const [del, setDel] = useState<string | null>(null);

  if (!post) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 16 }}>
        <Header title="Post" back />
        <Empty title="Post not found" body="It may have been removed." />
      </SafeAreaView>
    );
  }
  const comments = post.comments.filter((cm) => !state.blocked.includes(cm.authorId));
  const send = () => {
    if (!text.trim()) return;
    haptic('tap');
    actions.commentPost(post.id, text.trim());
    setText('');
  };

  const body = (
    <KAV style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <Header title="Post" back />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <PostCard post={post} full />
        <View style={{ height: 6, backgroundColor: c.s1 }} />
        <MonoLabel style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
          {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
        </MonoLabel>
        {comments.map((cm) => {
          const u = state.users[cm.authorId];
          return (
            <View key={cm.id} style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 10 }}>
              <Avatar name={u?.name ?? '?'} userId={u?.id} size={28} onPress={u ? () => router.push(`/profile/${u.id}`) : undefined} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Text style={[type.caption, weight(500), { color: c.tx }]}>{u?.username ?? 'member'}</Text>
                  {u ? <RankDot rep={u.rep} /> : null}
                  <Text style={[type.caption, { color: c.sub }]}>· {timeAgo(cm.createdAt)}</Text>
                </View>
                <MentionText style={[type.body, { color: c.tx }]} text={cm.body} />
              </View>
              {cm.authorId === me.id || post.authorId === me.id || me.isAdmin ? (
                <Pressable
                  onPress={() => setDel(cm.id)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Comment options"
                  style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon as={Ellipsis} size={16} color={c.sub} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
        {!comments.length ? <Text style={[type.callout, { color: c.sub, paddingHorizontal: 16, paddingVertical: 10 }]}>No comments yet. Be the first to help.</Text> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 12 }}>
        <MentionSuggestions
          text={text}
          cursor={cursor}
          priority={[post.authorId, ...comments.map((x) => x.authorId)]}
          onPick={(username) => {
            const next = insertMention(text, cursor, username);
            setText(next.text);
            setCursor(next.cursor);
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderTopWidth: 0.5, borderTopColor: c.bd }}>
        <Avatar name={me.name} userId={me.id} size={30} />
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            setCursor(t.length);
          }}
          onSelectionChange={(e) => setCursor(e.nativeEvent.selection.end)}
          placeholder="Add a helpful comment"
          placeholderTextColor={c.sub}
          multiline
          accessibilityLabel="Comment"
          style={[type.body, { flex: 1, maxHeight: 120, minHeight: 44, borderRadius: 22, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, color: c.tx }]}
        />
        <Pressable
          onPress={send}
          disabled={!text.trim()}
          accessibilityRole="button"
          accessibilityLabel="Send comment"
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.tx : c.s2, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon as={Send} size={18} color={text.trim() ? c.bg : c.sub} />
        </Pressable>
      </View>
      <Sheet
        visible={!!del}
        onClose={() => setDel(null)}
        title="Comment"
        options={[
          {
            label: 'Delete comment',
            destructive: true,
            onPress: () => {
              if (del) actions.deleteComment(post.id, del);
              setDel(null);
            },
          },
        ]}
      />
    </KAV>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, flexDirection: wide ? 'row' : 'column' }} edges={['top', 'bottom']}>
      <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
      {wide ? <RightRail /> : null}
    </SafeAreaView>
  );
}
