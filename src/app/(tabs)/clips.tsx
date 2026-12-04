// Clips bottom tab: the full-screen swipe feed (src/components/ClipsFeed.tsx). Links to /clips?start=<post id> land here.
import React from 'react';
import { ClipsFeed } from '../../components/ClipsFeed';

export default function ClipsTab() {
  return <ClipsFeed inTab />;
}
