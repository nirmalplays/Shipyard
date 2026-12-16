// Supabase adapter: loads the cloud slices of AppState, writes changes, and streams realtime updates.
// Cloud-backed: profiles, follows, groups/pods/DMs, messages, posts, comments, wins, reports, blocks,
// notifications, squads (openings, applications, tasks, links, endorsements) and projects.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { routeUrl, supabase } from '../lib/supabase';
import type { AppState, Comment, Conversation, Friendship, Message, Notification, Post, PostMedia, Project, Squad, User, Win } from './types';

type Row = Record<string, any>;

const t = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

export function mapProfile(r: Row): User {
  return {
    id: r.id,
    username: r.username,
    name: r.name,
    avatarColor: r.avatar_color,
    bio: r.bio,
    role: r.role,
    stack: r.stack ?? [],
    experience: r.experience,
    goal: r.goal,
    goals: r.goals?.length ? r.goals : [r.goal],
    gradYear: r.grad_year ?? null,
    city: r.city,
    college: r.college,
    statusTag: r.status_tag,
    rep: r.rep,
    streak: r.streak,
    links: r.links ?? {},
    badges: r.badges ?? [],
    following: [],
    isCaptain: r.is_captain,
    isAdmin: r.is_admin ?? false,
    title: r.title ?? '',
    loginStreak: r.login_streak ?? 0,
    gamePoints: r.game_points ?? 0,
    gameStreak: r.game_streak ?? 0,
    lastSeenAt: r.last_seen_at ? t(r.last_seen_at) : undefined,
    showOnline: r.show_online ?? true,
    whoCanDm: r.who_can_dm ?? 'everyone',
    whoCanFriend: r.who_can_friend ?? 'everyone',
    searchable: r.searchable ?? true,
    showCollege: r.show_college ?? true,
    showCertScores: !!r.show_cert_scores,
    isPoolMod: r.is_pool_mod ?? false,
    createdAt: t(r.created_at),
    skillLevel: r.skill_level ?? null,
    skillStack: r.skill_stack ?? null,
    strengths: r.strengths ?? [],
    weakTopics: r.weak_topics ?? [],
    lastSkillCheck: r.last_skill_check ? t(r.last_skill_check) : null,
    mentorStatus: r.mentor_status ?? 'none',
    termsVersion: r.terms_version ?? null,
    readyToHire: !!r.ready_to_hire,
    avatarPath: r.avatar_path ?? null,
  };
}

export function profileRow(u: User) {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    avatar_color: u.avatarColor,
    bio: u.bio,
    role: u.role,
    stack: u.stack,
    experience: u.experience,
    goal: u.goal,
    goals: u.goals?.length ? u.goals : [u.goal],
    grad_year: u.gradYear ?? null,
    city: u.city,
    college: u.college,
    status_tag: u.statusTag,
    links: u.links,
    avatar_path: u.avatarPath ?? null,
    // title is server-owned (badges / mentor / equipped cosmetics): never sent from the client.
    who_can_dm: u.whoCanDm ?? 'everyone',
    who_can_friend: u.whoCanFriend ?? 'everyone',
    show_online: u.showOnline ?? true,
    searchable: u.searchable ?? true,
    show_college: u.showCollege ?? true,
    show_cert_scores: !!u.showCertScores,
  };
}

export function mapMessage(r: Row): Message {
  return {
    id: r.id,
    conversationId: r.conversation_id,
    senderId: r.sender_id,
    type: r.type,
    body: r.body,
    code: r.code ?? undefined,
    lang: r.lang ?? undefined,
    poll: r.poll ?? undefined,
    replyToId: r.reply_to_id ?? undefined,
    reactions: r.reactions ?? {},
    createdAt: t(r.created_at),
    tag: r.tag ?? undefined,
    parentId: r.parent_id ?? undefined,
    replyCount: r.reply_count ?? 0,
    media: r.media ?? undefined,
    deletedAt: r.deleted_at ? t(r.deleted_at) : undefined,
    editedAt: r.edited_at ? t(r.edited_at) : undefined,
  };
}

export function messageRow(m: Message) {
  return {
    id: m.id,
    conversation_id: m.conversationId,
    sender_id: m.senderId,
    type: m.type,
    body: m.body,
    code: m.code ?? null,
    lang: m.lang ?? null,
    poll: m.poll ?? null,
    reply_to_id: m.replyToId ?? null,
    tag: m.tag ?? null,
    parent_id: m.parentId ?? null,
    media: m.media ? { ...m.media, uri: undefined, uploading: undefined, failed: undefined } : null,
  };
}

function mapPost(r: Row, comments: Comment[]): Post {
  return {
    id: r.id,
    authorId: r.author_id,
    type: r.type,
    body: r.body,
    code: r.code ?? undefined,
    lang: r.lang ?? undefined,
    link: r.link ?? undefined,
    projectId: r.project_id ?? undefined,
    squadId: r.squad_id ?? undefined,
    reactions: { fire: [], ship: [], mind: [], helpful: [], ...(r.reactions ?? {}) },
    comments,
    createdAt: t(r.created_at),
    title: r.title ?? undefined,
    threadId: r.thread_id ?? undefined,
    score: r.score ?? 0,
    flair: r.flair ?? undefined,
    pinned: r.pinned ?? false,
    media: Array.isArray(r.media) ? (r.media as PostMedia[]) : undefined,
    editedAt: r.edited_at ? t(r.edited_at) : undefined,
  };
}

export function mapComment(r: Row): Comment {
  return { id: r.id, authorId: r.author_id, body: r.body, parentId: r.parent_id ?? undefined, createdAt: t(r.created_at) };
}

export function mapWin(r: Row): Win {
  return { id: r.id, userId: r.user_id, type: r.type, text: r.text, cheers: r.cheers ?? [], createdAt: t(r.created_at) };
}

function mapNotification(r: Row): Notification {
  return { id: r.id, icon: r.icon, text: r.text, href: r.href ?? undefined, read: !!r.read_at, createdAt: t(r.created_at), media: Array.isArray(r.media) && r.media.length ? r.media : undefined };
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export type CloudSlices = Pick<
  AppState,
  'users' | 'conversations' | 'messages' | 'posts' | 'wins' | 'notifications' | 'blocked' | 'waitlists' | 'threads' | 'friendships'
> & { hasProfile: boolean };

/** One member's posts (newest first) with comments and my votes / saves: profile Posts tab. */
export async function fetchUserPosts(authorId: string, me: string): Promise<Post[]> {
  return withExtras(check<Row[]>(await supabase.from('posts').select('*').eq('author_id', authorId).order('created_at', { ascending: false }).limit(100)), me);
}

/** Posts that use #tag (title or body), newest first: the /tag/[tag] screen. */
export async function fetchTagPosts(tag: string, me: string): Promise<Post[]> {
  const t = tag.replace(/[^A-Za-z0-9_]/g, '').toLowerCase();
  if (!t) return [];
  const rows = check<Row[]>(
    await supabase.from('posts').select('*').or(`body.ilike.%#${t}%,title.ilike.%#${t}%`).order('created_at', { ascending: false }).limit(100),
  );
  // ilike is a loose match ("#react" also hits "#reactnative"); keep exact tags only.
  const exact = new RegExp(`(^|[^A-Za-z0-9_&#])#${t}(?![A-Za-z0-9_])`, 'i');
  return withExtras(rows.filter((p) => exact.test(`${p.title ?? ''} ${p.body ?? ''}`)), me);
}

async function withExtras(posts: Row[], me: string): Promise<Post[]> {
  const ids = posts.map((p) => p.id);
  if (!ids.length) return [];
  const [comments, votes, saves] = await Promise.all([
    supabase.from('comments').select('*').in('post_id', ids).order('created_at').then(check<Row[]>),
    supabase.from('post_votes').select('*').eq('user_id', me).in('post_id', ids).then(check<Row[]>),
    supabase.from('post_saves').select('*').eq('user_id', me).in('post_id', ids).then(check<Row[]>),
  ]);
  return posts.map((p) => ({
    ...mapPost(p, comments.filter((c) => c.post_id === p.id).map(mapComment)),
    myVote: ((votes.find((v) => v.post_id === p.id)?.value ?? 0) as -1 | 0 | 1),
    saved: saves.some((s) => s.post_id === p.id),
  }));
}

/** Loads everything the signed-in user can see. */
export async function loadCloud(uid: string): Promise<CloudSlices> {
  const [profiles, follows, blocks, myMembers, publicConvs, posts, comments, wins, notifications, waitlist, threads, myThreads, myVotes, mySaves, friendships, myPrivate] =
    await Promise.all([
      supabase.from('profiles').select('*').then(check<Row[]>),
      supabase.from('follows').select('*').eq('follower_id', uid).then(check<Row[]>),
      supabase.from('blocks').select('*').eq('blocker_id', uid).then(check<Row[]>),
      supabase.from('conversation_members').select('*').eq('user_id', uid).then(check<Row[]>),
      supabase.from('conversations').select('*').in('kind', ['open', 'batch', 'stack', 'college', 'pool']).then(check<Row[]>),
      supabase.from('posts').select('*').order('created_at', { ascending: false }).limit(200).then(check<Row[]>),
      supabase.from('comments').select('*').order('created_at').limit(1000).then(check<Row[]>),
      supabase.from('wins').select('*').order('created_at', { ascending: false }).limit(100).then(check<Row[]>),
      supabase.from('notifications').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(50).then(check<Row[]>),
      supabase.from('waitlist').select('feature').eq('user_id', uid).then(check<Row[]>),
      supabase.from('threads').select('*').order('member_count', { ascending: false }).then(check<Row[]>),
      supabase.from('thread_members').select('*').eq('user_id', uid).then(check<Row[]>),
      supabase.from('post_votes').select('*').eq('user_id', uid).then(check<Row[]>),
      supabase.from('post_saves').select('*').eq('user_id', uid).then(check<Row[]>),
      supabase.from('friendships').select('*').or(`requester_id.eq.${uid},addressee_id.eq.${uid}`).then(check<Row[]>),
      // Your real college (profiles.college is blanked for everyone when "Show my college" is off).
      supabase.from('profile_private').select('college').eq('id', uid).maybeSingle(),
    ]);

  const myConvIds = myMembers.map((m) => m.conversation_id);
  const privateConvs = myConvIds.length
    ? check<Row[]>(await supabase.from('conversations').select('*').in('id', myConvIds))
    : [];
  const convRows = dedupe([...privateConvs, ...publicConvs]);
  const convIds = convRows.map((c) => c.id);
  const [members, messages] = convIds.length
    ? await Promise.all([
        supabase.from('conversation_members').select('*').in('conversation_id', convIds).then(check<Row[]>),
        supabase
          .from('messages')
          .select('*')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
          .limit(1500)
          .then(check<Row[]>),
      ])
    : [[], []];

  const users: Record<string, User> = {};
  for (const p of profiles) users[p.id] = mapProfile(p);
  if (users[uid] && myPrivate.data) users[uid].college = (myPrivate.data as Row).college ?? users[uid].college;
  if (users[uid]) users[uid].following = follows.map((f) => f.following_id);

  const conversations: Conversation[] = convRows.map((c) => {
    const ms = members.filter((m) => m.conversation_id === c.id);
    const mine = ms.find((m) => m.user_id === uid);
    let title = c.title;
    if (c.kind === 'dm') {
      const other = ms.find((m) => m.user_id !== uid);
      title = (other && users[other.user_id]?.name) || 'DM';
    }
    return {
      id: c.id,
      kind: c.kind,
      title,
      emoji: c.emoji,
      description: c.description,
      memberIds: ms.map((m) => m.user_id),
      captainIds: ms.filter((m) => m.role === 'captain').map((m) => m.user_id),
      streak: c.streak,
      bestStreak: c.best_streak,
      lastReadAt: mine ? t(mine.last_read_at) : Date.now(),
      lastActiveDate: c.last_active_date ?? undefined,
      squadId: c.squad_id ?? undefined,
      accepted: mine ? mine.accepted !== false : true,
      slowModeUntil: c.slow_mode_until ? t(c.slow_mode_until) : undefined,
    };
  });

  const commentsByPost = new Map<string, Comment[]>();
  for (const c of comments) {
    const list = commentsByPost.get(c.post_id) ?? [];
    list.push(mapComment(c));
    commentsByPost.set(c.post_id, list);
  }

  return {
    hasProfile: Boolean(users[uid]),
    users,
    conversations,
    messages: messages.map(mapMessage).reverse(),
    posts: posts.map((p) => {
      const v = myVotes.find((x) => x.post_id === p.id);
      return { ...mapPost(p, commentsByPost.get(p.id) ?? []), myVote: (v?.value ?? 0) as -1 | 0 | 1, saved: mySaves.some((x) => x.post_id === p.id) };
    }),
    wins: wins.map(mapWin),
    notifications: notifications.map(mapNotification),
    blocked: blocks.map((b) => b.blocked_id),
    waitlists: waitlist.map((w) => w.feature),
    threads: threads.map((th) => {
      const m = myThreads.find((x) => x.thread_id === th.id);
      return { id: th.id, slug: th.slug, name: th.name, description: th.description, rules: th.rules, createdBy: th.created_by ?? undefined, official: !!th.official, memberCount: th.member_count, joined: !!m && !m.banned, myRole: m?.role, createdAt: t(th.created_at) };
    }),
    friendships: friendships.map((fr) => ({ requesterId: fr.requester_id, addresseeId: fr.addressee_id, status: fr.status, createdAt: t(fr.created_at) })),
  };
}

/** Loads squads (with members, openings, applications, tasks, endorsements) and projects. */
export async function loadBuild(): Promise<Pick<AppState, 'squads' | 'projects'>> {
  const [squads, members, openings, applications, tasks, endorsements, projects, contributors] = await Promise.all([
    supabase.from('squads').select('*').order('created_at', { ascending: false }).then(check<Row[]>),
    supabase.from('squad_members').select('*').then(check<Row[]>),
    supabase.from('squad_openings').select('*').then(check<Row[]>),
    supabase.from('squad_applications').select('*').order('created_at').then(check<Row[]>),
    supabase.from('tasks').select('*').order('created_at').then(check<Row[]>),
    supabase.from('endorsements').select('*').order('created_at').then(check<Row[]>),
    supabase.from('projects').select('*').order('launched_at', { ascending: false }).then(check<Row[]>),
    supabase.from('project_contributors').select('*').then(check<Row[]>),
  ]);
  return {
    squads: squads.map(
      (s): Squad => ({
        id: s.id,
        name: s.name,
        emoji: s.emoji,
        description: s.description,
        ideaType: s.idea_type,
        ownerId: s.owner_id,
        members: members.filter((m) => m.squad_id === s.id).map((m) => ({ userId: m.user_id, role: m.role_title })),
        status: s.status,
        conversationId: s.conversation_id,
        stack: s.stack ?? [],
        tasks: tasks
          .filter((t) => t.squad_id === s.id)
          .map((t) => ({ id: t.id, title: t.title, status: t.status, assigneeId: t.assignee_id ?? undefined })),
        openings: openings
          .filter((o) => o.squad_id === s.id)
          .map((o) => ({
            id: o.id,
            role: o.role_needed,
            skills: o.skills ?? [],
            commitment: o.commitment,
            status: o.status,
            applications: applications
              .filter((a) => a.opening_id === o.id)
              .map((a) => ({ userId: a.user_id, message: a.message, status: a.status })),
          })),
        links: s.links ?? [],
        endorsements: endorsements
          .filter((e) => e.squad_id === s.id)
          .map((e) => ({ fromId: e.from_user_id, toId: e.to_user_id, text: e.text })),
        createdAt: t(s.created_at),
      }),
    ),
    projects: projects.map(
      (p): Project => ({
        id: p.id,
        squadId: p.squad_id ?? undefined,
        title: p.title,
        tagline: p.tagline,
        description: p.description,
        emoji: p.emoji,
        liveUrl: p.live_url ?? undefined,
        repoUrl: p.repo_url ?? undefined,
        stack: p.stack ?? [],
        contributors: contributors.filter((c) => c.project_id === p.id).map((c) => ({ userId: c.user_id, role: c.role })),
        upvotes: p.upvotes ?? [],
        launchedAt: t(p.launched_at),
      }),
    ),
  };
}

/** Fetches one conversation (e.g. a DM someone just opened with you) with members and messages. */
export async function fetchConversation(id: string, uid: string, users: Record<string, User>) {
  const [conv, members, messages] = await Promise.all([
    supabase.from('conversations').select('*').eq('id', id).maybeSingle(),
    supabase.from('conversation_members').select('*').eq('conversation_id', id),
    supabase.from('messages').select('*').eq('conversation_id', id).order('created_at').limit(300),
  ]);
  if (!conv.data) return null;
  const c = conv.data as Row;
  const ms = (members.data ?? []) as Row[];
  const other = ms.find((m) => m.user_id !== uid);
  const conversation: Conversation = {
    id: c.id,
    kind: c.kind,
    title: c.kind === 'dm' ? (other && users[other.user_id]?.name) || 'DM' : c.title,
    emoji: c.emoji,
    description: c.description,
    memberIds: ms.map((m) => m.user_id),
    captainIds: ms.filter((m) => m.role === 'captain').map((m) => m.user_id),
    streak: c.streak,
    bestStreak: c.best_streak,
    lastReadAt: 0,
    lastActiveDate: c.last_active_date ?? undefined,
  };
  return { conversation, messages: ((messages.data ?? []) as Row[]).map(mapMessage) };
}

function dedupe(rows: Row[]) {
  const seen = new Map<string, Row>();
  for (const r of rows) seen.set(r.id, r);
  return [...seen.values()];
}

/** Writes. `run` resolves to the server's error message (or null) so callers can roll back and explain. */
export const cloud = {
  async run(label: string, p: PromiseLike<{ error: { message: string } | null }>): Promise<string | null> {
    try {
      const { error } = await p;
      if (error) console.warn(`[cloud] ${label}: ${error.message}`);
      return error ? error.message : null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  },
  searchMessages: searchMessagesIn,
  createProfile: (u: User) => supabase.from('profiles').insert({ ...profileRow(u), rep: 0 }),
  updateProfile: (u: User) => supabase.from('profiles').update(profileRow(u)).eq('id', u.id),
  placeNewMember: () => supabase.rpc('place_new_member'),
  sendMessage: (m: Message) => supabase.from('messages').insert(messageRow(m)),
  reactMessage: (id: string, emoji: string) => supabase.rpc('toggle_message_reaction', { msg: id, emoji }),
  votePoll: (id: string, index: number) => supabase.rpc('vote_poll', { msg: id, option_index: index }),
  markRead: (conv: string) => supabase.rpc('mark_read', { conv }),
  joinGroup: (conv: string) => supabase.rpc('join_group', { conv }),
  leaveGroup: (conv: string, uid: string) =>
    supabase.from('conversation_members').delete().eq('conversation_id', conv).eq('user_id', uid),
  createGroup: (title: string, emoji: string, description: string) =>
    supabase.rpc('create_group', { p_title: title, p_emoji: emoji, p_description: description }),
  openDM: (other: string) => supabase.rpc('open_dm', { other }),
  createPost: (p: Post) =>
    supabase.from('posts').insert({
      id: p.id,
      author_id: p.authorId,
      type: p.type,
      body: p.body,
      code: p.code ?? null,
      lang: p.lang ?? null,
      link: p.link ?? null,
      project_id: p.projectId ?? null,
      squad_id: p.squadId ?? null,
      title: p.title ?? null,
      thread_id: p.threadId ?? null,
      media: p.media?.length ? p.media : null,
    }),
  reactPost: (post: string, r: string) => supabase.rpc('toggle_post_reaction', { post, r }),
  comment: (id: string, postId: string, uid: string, body: string) =>
    supabase.from('comments').insert({ id, post_id: postId, author_id: uid, body }),
  deleteComment: (id: string) => supabase.from('comments').delete().eq('id', id).select('id'),
  postWin: (w: Win) => supabase.from('wins').insert({ id: w.id, user_id: w.userId, type: w.type, text: w.text }),
  cheerWin: (win: string) => supabase.rpc('toggle_win_cheer', { win }),
  follow: (me: string, other: string, on: boolean) =>
    on
      ? supabase.from('follows').insert({ follower_id: me, following_id: other })
      : supabase.from('follows').delete().eq('follower_id', me).eq('following_id', other),
  block: (me: string, other: string, on: boolean) =>
    on
      ? supabase.from('blocks').insert({ blocker_id: me, blocked_id: other })
      : supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', other),
  report: (me: string, targetType: string, targetId: string, reason: string) =>
    supabase.from('reports').insert({ reporter_id: me, target_type: targetType, target_id: targetId, reason }),
  joinWaitlist: (me: string, feature: string) =>
    supabase.from('waitlist').upsert({ user_id: me, feature }, { onConflict: 'user_id,feature' }),
  markNotificationsRead: (me: string) =>
    supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', me).is('read_at', null),
  deleteAccount: () => supabase.rpc('delete_my_account'),

  // ---- build ----
  createSquad: (i: { name: string; emoji: string; description: string; ideaType: string; stack: string[]; openings: unknown[] }) =>
    supabase.rpc('create_squad', {
      p_name: i.name,
      p_emoji: i.emoji,
      p_description: i.description,
      p_idea_type: i.ideaType,
      p_stack: i.stack,
      p_openings: i.openings,
    }),
  applyToOpening: (opening: string, message: string) =>
    supabase.rpc('apply_to_opening', { p_opening: opening, p_message: message }),
  respondToApplication: (opening: string, user: string, accept: boolean) =>
    supabase.rpc('respond_to_application', { p_opening: opening, p_user: user, p_accept: accept }),
  addOpening: (squadId: string, role: string, skills: string[], commitment: string) =>
    supabase.from('squad_openings').insert({ squad_id: squadId, role_needed: role, skills, commitment }),
  addTask: (id: string, squadId: string, title: string) => supabase.from('tasks').insert({ id, squad_id: squadId, title }),
  updateTask: (id: string, patch: { status?: string; assignee_id?: string | null }) =>
    supabase.from('tasks').update(patch).eq('id', id),
  addLink: (squadId: string, label: string, url: string) =>
    supabase.rpc('add_squad_link', { p_squad: squadId, p_label: label, p_url: url }),
  endorse: (squadId: string, to: string, text: string) =>
    supabase.rpc('endorse', { p_squad: squadId, p_to: to, p_text: text }),
  publishProject: (p: Omit<Project, 'id' | 'upvotes' | 'launchedAt'>) =>
    supabase.rpc('publish_project', {
      p: {
        squad_id: p.squadId ?? '',
        title: p.title,
        tagline: p.tagline,
        description: p.description,
        emoji: p.emoji,
        live_url: p.liveUrl ?? '',
        repo_url: p.repoUrl ?? '',
        stack: p.stack,
        contributors: p.contributors.map((c) => ({ user_id: c.userId, role: c.role })),
      },
    }),
  upvoteProject: (id: string) => supabase.rpc('toggle_project_upvote', { p_project: id }),
  // ---- v1: presence, friends, requests, Harbors, votes, games, media ----
  heartbeat: () => supabase.rpc('heartbeat'),
  onlineCount: (conv?: string) => supabase.rpc('online_count', { p_conv: conv ?? null }),
  sendFriendRequest: (to: string) => supabase.rpc('send_friend_request', { p_to: to }),
  respondFriendRequest: (from: string, accept: boolean) => supabase.rpc('respond_friend_request', { p_from: from, p_accept: accept }),
  removeFriend: (other: string) => supabase.rpc('remove_friend', { p_other: other }),
  respondMessageRequest: (conv: string, accept: boolean) => supabase.rpc('respond_message_request', { p_conv: conv, p_accept: accept }),
  createThread: (slug: string, name: string, description: string, rules: string) =>
    supabase.rpc('create_thread', { p_slug: slug, p_name: name, p_description: description, p_rules: rules }),
  joinThread: (thread: string, uid: string) => supabase.from('thread_members').insert({ thread_id: thread, user_id: uid }),
  leaveThread: (thread: string, uid: string) => supabase.from('thread_members').delete().eq('thread_id', thread).eq('user_id', uid),
  votePost: (post: string, value: number) => supabase.rpc('vote_post', { p_post: post, p_value: value }),
  savePost: (post: string, on: boolean) => supabase.rpc('save_post', { p_post: post, p_on: on }),
  startGame: (type: string) => supabase.rpc('start_game', { p_type: type }),
  answerGame: (game: string, answer: string) => supabase.rpc('answer_game', { p_game: game, p_answer: answer }),
  stackleGuess: (game: string, guess: string) => supabase.rpc('stackle_guess', { p_game: game, p_guess: guess }),
  leaderboard: (period: string, scope: string) => supabase.rpc('game_leaderboard', { p_period: period, p_scope: scope }),
  chatModAction: (conv: string, action: string, target: string, minutes = 10) =>
    supabase.rpc('chat_mod_action', { p_conv: conv, p_action: action, p_target: target, p_minutes: minutes }),
  feedForYou: (limit = 80) => supabase.rpc('feed_for_you', { p_limit: limit }),
  feedFeedback: (kind: 'hide_post' | 'less_thread' | 'less_author', target: string) =>
    supabase.rpc('feed_feedback_add', { p_kind: kind, p_target: target }),
  /** Uploads a local file to the private chat-media bucket at <conversation>/<user>/<name>. */
  async uploadMedia(conv: string, uid: string, uri: string, name: string, mime: string, once = false) {
    const path = `${conv}/${uid}/${once ? 'once/' : ''}${Date.now()}-${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const body = await (await fetch(uri)).arrayBuffer();
    const { error } = await supabase.storage.from('chat-media').upload(path, body, { contentType: mime, upsert: false });
    if (error) throw new Error(error.message);
    return path;
  },
  /** View once: records the caller's single open, then signs a short-lived URL (storage only allows it for 60 s). */
  async openViewOnce(messageId: string, path: string) {
    const { error } = await supabase.rpc('open_view_once', { p_msg: messageId });
    if (error) throw new Error(error.message);
    const { data } = await supabase.storage.from('chat-media').createSignedUrl(path, 60);
    return routeUrl(data?.signedUrl ?? null);
  },
  async mediaUrl(path: string) {
    const { data } = await supabase.storage.from('chat-media').createSignedUrl(path, 60 * 60);
    return routeUrl(data?.signedUrl ?? null);
  },
};

export interface RealtimeHandlers {
  message: (m: Message) => void;
  conversation: (id: string, patch: Partial<Conversation>) => void;
  member: (conversationId: string, userId: string, role: string) => void;
  post: (p: Post) => void;
  postRemoved: (id: string) => void;
  comment: (postId: string, c: Comment) => void;
  win: (w: Win) => void;
  notification: (n: Notification) => void;
  profile: (u: User) => void;
  friendship: (f: Friendship, removed: boolean) => void;
  /** Any change to squads/tasks/projects: the store refetches the build slice (debounced). */
  build: () => void;
}

const BUILD_TABLES = [
  'squads',
  'squad_members',
  'squad_openings',
  'squad_applications',
  'tasks',
  'projects',
  'project_contributors',
  'endorsements',
];

/** Messages sent since `sinceMs` in these conversations: the catch-up after the live connection dropped. */
/** Messages in one chat whose text contains `q` (newest 40), for in-chat search. */
export async function searchMessagesIn(conversationId: string, q: string): Promise<Message[]> {
  const safe = q.replace(/[%_\\]/g, (ch) => '\\' + ch);
  const { data } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .is('parent_id', null)
    .ilike('body', `%${safe}%`)
    .order('created_at', { ascending: false })
    .limit(40);
  return ((data ?? []) as Row[]).map(mapMessage);
}

export async function fetchMessagesSince(convIds: string[], sinceMs: number): Promise<Message[]> {
  if (!convIds.length) return [];
  const { data } = await supabase
    .from('messages')
    .select('*')
    .in('conversation_id', convIds)
    .gte('created_at', new Date(sinceMs).toISOString())
    .order('created_at')
    .limit(500);
  return ((data ?? []) as Row[]).map(mapMessage);
}

export function subscribe(uid: string, h: RealtimeHandlers, onStatus?: (status: string) => void): RealtimeChannel {
  let ch = supabase.channel(`app-${uid}`);
  for (const table of BUILD_TABLES) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => h.build());
  return ch
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (e) => {
      if (e.new && (e.new as Row).id) h.message(mapMessage(e.new as Row));
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, (e) => {
      const r = e.new as Row;
      h.conversation(r.id, { streak: r.streak, bestStreak: r.best_streak, lastActiveDate: r.last_active_date ?? undefined });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_members' }, (e) => {
      const r = e.new as Row;
      h.member(r.conversation_id, r.user_id, r.role);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, (e) => {
      if (e.eventType === 'DELETE') {
        if ((e.old as Row)?.id) h.postRemoved((e.old as Row).id);
      } else if ((e.new as Row)?.id) h.post(mapPost(e.new as Row, []));
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments' }, (e) => {
      const r = e.new as Row;
      h.comment(r.post_id, mapComment(r));
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wins' }, (e) => {
      if ((e.new as Row)?.id) h.win(mapWin(e.new as Row));
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (e) =>
      h.notification(mapNotification(e.new as Row)),
    )
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (e) => h.profile(mapProfile(e.new as Row)))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, (e) => {
      const r = (e.new as Row)?.requester_id ? (e.new as Row) : (e.old as Row);
      if (!r?.requester_id || (r.requester_id !== uid && r.addressee_id !== uid)) return;
      h.friendship(
        { requesterId: r.requester_id, addresseeId: r.addressee_id, status: r.status, createdAt: t(r.created_at) },
        e.eventType === 'DELETE',
      );
    })
    .subscribe((status) => onStatus?.(status));
}
