// Pod discovery: every public Learning Pod and topic, ranked for the member by recommend_pods() (0040).
import { supabase } from '../lib/supabase';

export interface PodPick {
  pod_id: string;
  topic: string;
  topic_name: string | null;
  category: string | null;
  letter: string;
  title: string | null;
  mentor_id: string | null;
  max: number;
  learners: number;
  active: number;
  mine: boolean;
  full: boolean;
  friends: string[];
  college_mates: number;
  members: string[];
  next_class: string | null;
  next_class_title: string | null;
  score: number;
  reasons: string[];
}
export interface TopicPick {
  topic: string;
  name: string;
  category: string;
  pods: number;
  learners: number;
  score: number;
  weak: boolean;
}
export interface PodDiscovery {
  pods: PodPick[];
  topics: TopicPick[];
  has_college: boolean;
}

export async function recommendPods(): Promise<PodDiscovery> {
  const { data, error } = await supabase.rpc('recommend_pods');
  if (error) throw new Error(error.message);
  return data as PodDiscovery;
}

/** Category look: two gradient colours and an emoji-free glyph label. */
export const CATEGORY_LOOK: Record<string, { a: string; b: string; short: string }> = {
  'CS fundamentals': { a: '#6D5BFF', b: '#2C1F8F', short: 'CS' },
  Languages: { a: '#FF8A3D', b: '#B4361A', short: 'LANG' },
  'Web frontend': { a: '#2DD4BF', b: '#0E6B7A', short: 'WEB' },
  Backend: { a: '#3B82F6', b: '#1E3A8A', short: 'API' },
  'Data and AI': { a: '#F472B6', b: '#7E22CE', short: 'AI' },
  'Infra and tools': { a: '#A3E635', b: '#3F6212', short: 'OPS' },
  Mobile: { a: '#38BDF8', b: '#1D4ED8', short: 'APP' },
  Design: { a: '#FB7185', b: '#9F1239', short: 'UX' },
  Web3: { a: '#FBBF24', b: '#92400E', short: 'WEB3' },
};
export const lookFor = (cat?: string | null) => CATEGORY_LOOK[cat ?? ''] ?? { a: '#8B7CFF', b: '#3B2F99', short: 'POD' };
