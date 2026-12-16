// Old notification links (/mentor-sessions) open the Mentors screen on "My 1:1s".
import { Redirect } from 'expo-router';
import React from 'react';

export default function MentorSessions() {
  return <Redirect href={{ pathname: '/mentors', params: { tab: 'sessions' } }} />;
}
