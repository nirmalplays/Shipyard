// Shapes mirror supabase/migrations/0001_init.sql so the mock store can be swapped for Supabase.

export type Goal = 'job' | 'internship' | 'freelance' | 'learning';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type StatusTag =
  | 'Open to collab'
  | 'Grinding'
  | 'Need help'
  | 'Open to work'
  | 'Just got hired';

export interface User {
  id: string;
  username: string;
  name: string;
  avatarColor: string;
  bio: string;
  role: string; // e.g. "Frontend dev"
  stack: string[];
  experience: Experience;
  goal: Goal;
  /** Every goal the member picked; goal is the main one (first pick). */
  goals?: Goal[];
  /** Expected graduation year (drives the batch group and Pod matching). */
  gradYear?: number | null;
  city: string;
  college: string;
  statusTag: StatusTag;
  rep: number;
  streak: number;
  links: { github?: string; linkedin?: string; site?: string; leetcode?: string };
  badges: string[];
  following: string[];
  isCaptain?: boolean;
  isAdmin?: boolean;
  title?: string;
  loginStreak?: number;
  gamePoints?: number;
  gameStreak?: number;
  lastSeenAt?: number;
  showOnline?: boolean;
  whoCanDm?: 'everyone' | 'friends_pod' | 'friends';
  searchable?: boolean;
  showCollege?: boolean;
  /** Others see my Skill Check % next to my Verified badges (0100). Off by default. */
  showCertScores?: boolean;
  isPoolMod?: boolean;
  createdAt?: number;
  /** Skill Check (0006): level, strong topics, areas to strengthen, mentor ladder. */
  skillLevel?: 'Explorer' | 'Builder' | 'Shipper' | 'Expert' | null;
  skillStack?: string | null;
  strengths?: string[];
  weakTopics?: string[];
  lastSkillCheck?: number | null;
  mentorStatus?: 'none' | 'offered' | 'submentor' | 'mentor';
  /** Version of the Terms/Privacy/Guidelines the user accepted (0014_consent.sql). */
  termsVersion?: string | null;
  /** Career toolkit: resume at least half complete and the member chose to show it. */
  readyToHire?: boolean;
  /** Profile photo in the social-media bucket (<user id>/...); null = initials avatar. */
  avatarPath?: string | null;
}

export type ConversationKind =
  | 'pod'
  | 'batch'
  | 'stack'
  | 'college'
  | 'open'
  | 'dm'
  | 'squad'
  | 'pool';

export interface Conversation {
  id: string;
  kind: ConversationKind;
  title: string;
  emoji: string;
  description: string;
  memberIds: string[];
  captainIds: string[];
  streak: number;
  bestStreak: number;
  lastReadAt: number;
  lastActiveDate?: string; // yyyy-mm-dd, drives the group streak
  squadId?: string;
  /** false = a message request I haven't accepted yet (DM from a non-friend). */
  accepted?: boolean;
  slowModeUntil?: number;
}

export interface PollOption {
  text: string;
  votes: string[];
}

export type MessageType = 'text' | 'code' | 'poll' | 'win' | 'prompt' | 'system' | 'voice' | 'image' | 'video' | 'file' | 'welcome';
export type MessageTag = 'help' | 'win' | 'meme' | 'job' | 'collab';

/** Uploaded media (Supabase Storage path in cloud mode, local URI in demo mode). */
export interface MediaInfo {
  kind: 'image' | 'video' | 'voice' | 'file';
  uri?: string; // local preview / demo
  path?: string; // storage path: <conversation>/<user>/<file>
  /** A GIPHY GIF (https://media*.giphy.com/...): shown straight from GIPHY, never uploaded. */
  gif?: string;
  name?: string;
  size?: number;
  width?: number;
  height?: number;
  durationMs?: number;
  mime?: string;
  uploading?: boolean;
  failed?: boolean;
  /** View once: the recipient can open it a single time; stored under <conv>/<user>/once/. */
  once?: boolean;
  /** View once: members who have opened it. */
  openedBy?: string[];
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string; // 'bot' for the daily prompts bot
  type: MessageType;
  body: string;
  code?: string;
  lang?: string;
  poll?: { question: string; options: PollOption[] };
  replyToId?: string;
  reactions: Record<string, string[]>;
  createdAt: number;
  tag?: MessageTag;
  /** Harbor reply: the message this one replies under (Pool threads). */
  parentId?: string;
  replyCount?: number;
  media?: MediaInfo;
  /** Set when the sender unsent it (hidden from the chat). */
  deletedAt?: number;
  /** Set when the sender edited the text. */
  editedAt?: number;
  failed?: boolean;
}

export type PostReaction = 'fire' | 'ship' | 'mind' | 'helpful';
export type PostType = 'text' | 'code' | 'link' | 'shiplog' | 'poll' | 'question' | 'win' | 'image';

export interface Comment {
  id: string;
  authorId: string;
  body: string;
  parentId?: string;
  createdAt: number;
}

export interface Post {
  id: string;
  authorId: string;
  type: PostType;
  body: string;
  code?: string;
  lang?: string;
  link?: string;
  /** Preview for a shared link: the source's image, title and credit ("via r/..."). */
  linkMeta?: { title?: string; image?: string; w?: number; h?: number; site?: string; credit?: string } | null;
  projectId?: string;
  squadId?: string;
  reactions: Record<PostReaction, string[]>;
  comments: Comment[];
  createdAt: number;
  title?: string;
  threadId?: string;
  score?: number;
  myVote?: -1 | 0 | 1;
  saved?: boolean;
  flair?: string;
  pinned?: boolean;
  /** Photos (up to 4) or one video, stored in the public social-media bucket. */
  media?: PostMedia[];
  editedAt?: number;
}

/** Harbors: open topic communities anyone can create and join (like subreddits). */
export interface Thread {
  id: string;
  slug: string;
  name: string;
  description: string;
  rules: string;
  createdBy?: string;
  official?: boolean;
  memberCount: number;
  joined: boolean;
  myRole?: 'member' | 'mod' | 'owner';
  createdAt: number;
}


/** A daily game play (demo mode keeps these locally; cloud mode stores them server-side). */
export interface GamePlay {
  key: string; // e.g. 'stackle:2026-11-29'
  type: 'output' | 'bug' | 'stackle';
  guesses: { word?: string; marks?: string; answer?: string }[];
  solved: boolean;
  finished: boolean;
  points: number;
  seconds?: number;
  startedAt: number;
}

export interface Task {
  id: string;
  title: string;
  assigneeId?: string;
  status: 'todo' | 'doing' | 'done';
}

export interface Application {
  userId: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined';
}

export interface Opening {
  id: string;
  role: string;
  skills: string[];
  commitment: string; // "5 hrs/week"
  status: 'open' | 'filled';
  applications: Application[];
}

export interface Squad {
  id: string;
  name: string;
  emoji: string;
  description: string;
  ideaType: string; // "Web app", "Mobile app", "AI tool"...
  ownerId: string;
  members: { userId: string; role: string }[];
  status: 'forming' | 'building' | 'shipped';
  conversationId: string;
  stack: string[];
  tasks: Task[];
  openings: Opening[];
  links: { label: string; url: string }[];
  endorsements: { fromId: string; toId: string; text: string }[];
  createdAt: number;
}

export interface Project {
  id: string;
  squadId?: string;
  title: string;
  tagline: string;
  description: string;
  emoji: string;
  liveUrl?: string;
  repoUrl?: string;
  stack: string[];
  contributors: { userId: string; role: string }[];
  upvotes: string[];
  launchedAt: number;
}

export type WinType = 'interview' | 'gig' | 'job' | 'shipped';

export interface Win {
  id: string;
  userId: string;
  type: WinType;
  text: string;
  cheers: string[];
  createdAt: number;
}

export interface Notification {
  id: string;
  icon: string;
  text: string;
  href?: string;
  read: boolean;
  createdAt: number;
  /** Photos / a video attached by the Shipyard team. */
  media?: PostMedia[];
}

export interface Report {
  id: string;
  targetType: 'message' | 'post' | 'comment' | 'user' | 'group' | 'thread' | 'opportunity';
  targetId: string;
  reason: string;
  createdAt: number;
}

export interface RepEvent {
  id: string;
  userId: string;
  action: string;
  points: number;
  createdAt: number;
}

export interface AppState {
  version: number;
  meId: string | null;
  onboarded: boolean;
  users: Record<string, User>;
  conversations: Conversation[];
  messages: Message[];
  posts: Post[];
  squads: Squad[];
  projects: Project[];
  wins: Win[];
  notifications: Notification[];
  reports: Report[];
  repEvents: RepEvent[];
  blocked: string[];
  waitlists: string[]; // 'live' | 'hubs'
  celebrate: number; // bump to trigger confetti
  threads: Thread[];
  /** Ids of people who follow me (for Follow back and mutual-follow checks). */
  followers: string[];
  gamePlays: GamePlay[];
  /** "Not interested" / "Show less like this" choices for the For you feed. */
  feedFeedback?: { kind: 'hide_post' | 'less_thread' | 'less_author'; target: string }[];
}

export interface PostMedia {
  kind: 'image' | 'video';
  /** Path in the social-media bucket: <author id>/<file>. */
  path: string;
  width?: number;
  height?: number;
  duration_ms?: number;
}
