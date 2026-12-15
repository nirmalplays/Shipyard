import React from 'react';
import { CONTACT_EMAIL, GRIEVANCE_OFFICER, LegalPage } from '../components/LegalPage';

export default function Privacy() {
  return (
    <LegalPage
      kicker="Privacy Policy"
      title="Privacy Policy"
      intro="This policy explains what personal data Shipyard collects, why, who sees it, how long we keep it and the rights you have. We act as a Data Fiduciary under India's Digital Personal Data Protection Act, 2023 (DPDP Act). We do not sell your personal data. You can ask for this notice in English or in any language listed in the Eighth Schedule to the Constitution of India."
      sections={[
        {
          id: 'collect',
          title: 'Data we collect',
          body: [
            'Data you give us:',
            [
              'Account: email address and password (stored only as a secure hash by our sign-in provider), or your Google account email, name and profile photo if you choose Google sign-in.',
              'Profile: name, username, role, stack, experience level, goal, city, college, bio, links, status (for example "Open to work"), resume and portfolio details if you use career tools.',
              'Content: posts, comments, messages, photos, videos, voice notes, files, code, polls, votes, reactions, opportunities you post, interview experiences and reviews.',
              'Learning and games: Skill Check answers and results, Learning Pods you join, classes you attend or host, game plays and scores.',
              'Reports and appeals you send, bug reports (with any screenshots or screen recordings you attach), and communications with us.',
              'Answers you give in AI features (Skill Checks, practice tests and mock interviews) and questions you ask our help bot.',
            ],
            'Data created when you use Shipyard:',
            [
              'Activity: Pods, groups and Harbors you are in, who you follow or friend, what you save, Rep and badges, login streaks, when you were last online.',
              'Technical: sign-in sessions and tokens, the IP addresses you connect from (to stop spam and ban evasion), the notification token for your device (to send you notifications), device model, operating system and app version (with bug reports), and error logs needed to keep the service secure and working. Calls and classes carry audio and video in real time; we do not record them.',
              'Sponsored posts: which sponsored posts were shown to you and whether you opened them, so we can count views and clicks.',
            ],
            'We do not collect your contacts, precise location, biometric data, or payment card details.',
          ],
        },
        {
          id: 'use',
          title: 'Why we use it (purposes)',
          body: [
            [
              'Provide the service: create your account, show your builder card, deliver chats, feeds, classes, calls, games and notifications.',
              'Match and recommend: place you in a Pod, Skill Pod and Learning Pods, rank your feed, and suggest people, Harbors and opportunities. Our matching and ranking rules are published in the app documentation.',
              'Keep the community safe: content filters, rate limits, scam detection on opportunities, reports, moderation and appeals.',
              'Show sponsored posts: a small number of sponsored posts and partner announcements appear in the feed, picked using the stack and city on your Shipyard profile. We do not track you across other apps or websites, and advertisers never receive your personal data: they only see total views and clicks.',
              'Improve Shipyard: understand which features work, fix bugs and plan improvements (using aggregated data where possible).',
              'Meet legal obligations and respond to lawful requests.',
            ],
            'We process your data on the basis of the consent you give when you create your account and accept this policy, and for legitimate uses permitted by the DPDP Act (such as complying with law and responding to emergencies).',
          ],
        },
        {
          id: 'visibility',
          title: 'Who can see your information',
          body: [
            [
              'Public to signed-in members: your profile (subject to your privacy settings), and what you post in The Pool, Harbors, open groups, Learning Pods and opportunities.',
              'Members only: Pod chats, squads and their chats, private groups.',
              'Only the people in it: direct messages and mock-interview chats.',
              'Only you (and moderators when investigating a report): your application tracker, Skill Check answers, reports you file.',
            ],
            'You control who can message you, who can send friend requests, whether you appear in search, whether your online status and college are shown, and whether your resume is public, in Settings and in the career tools.',
          ],
        },
        {
          id: 'processors',
          title: 'Service providers we share data with',
          body: [
            'We use trusted providers that process data on our behalf, only to run Shipyard and under contractual safeguards:',
            [
              'Cloud database, sign-in and file storage (servers in Japan).',
              'Website and web app hosting.',
              'Sign-in with your Google account, if you choose it, and delivery of phone notifications.',
              'Email delivery for account emails (sign-up confirmation and password reset).',
              'An AI service that writes and grades Skill Checks, practice tests and mock interviews, and powers the website help bot. It receives the questions and answers, not your name or email.',
              'Real-time audio and video for classes and calls.',
              'Delivery of app updates to your phone.',
            ],
            'We do not sell your personal data. You can ask us which providers we use at any time from the contact details below.',
            'We may also disclose data when required by law, court order or a lawful government request, to protect the rights and safety of users or the public, or as part of a merger or acquisition (with notice to you).',
          ],
        },
        {
          id: 'transfers',
          title: 'Where your data is stored',
          body: [
            'Your data is stored by our providers outside India, including in Japan and in other regions where they operate. We transfer data only to countries not restricted by the Government of India under the DPDP Act, and our providers protect it with encryption in transit and at rest.',
          ],
        },
        {
          id: 'retention',
          title: 'How long we keep it',
          body: [
            [
              'While your account is active, we keep your data so the service works.',
              'When you delete your account, your profile and the content only you can see are deleted, and your posts and messages in shared spaces are deleted or anonymised (shown as "deleted user") so conversations others took part in still make sense. This happens immediately, and copies in backups are removed within 30 days.',
              'Moderation records (for example strikes for scams or harassment), reports, and the IP addresses you connected from are kept for 12 months, to prevent repeat abuse and because the DPDP Rules ask us to keep such logs for at least a year. Then they are deleted.',
              'Bug reports and their screenshots or recordings are kept until the bug is fixed and are deleted with your account, or sooner if you ask us.',
              'Data we must keep by law is kept for the period the law requires.',
            ],
          ],
        },
        {
          id: 'rights',
          title: 'Your rights',
          body: [
            'Under the DPDP Act you have the right to:',
            [
              'Access a summary of the personal data we hold about you and how we use it.',
              'Correct, complete or update your data (most of it you can edit yourself in the app).',
              'Get a copy of your data at any time in Settings > Download my data.',
              'Erase your data, by deleting your account in Settings (this also deletes every photo, video and file you uploaded) or by asking us.',
              'Withdraw consent at any time, as easily as you gave it: delete your account in Settings, or write to us (withdrawing means we can no longer provide the service to you; it does not affect processing before withdrawal).',
              'Nominate another person to exercise your rights if you die or become incapable.',
              'Have your grievances addressed by us, and then, if unresolved, complain to the Data Protection Board of India.',
            ],
            `To exercise these rights, write to ${CONTACT_EMAIL} from the email linked to your account. We respond within 30 days.`,
          ],
        },
        {
          id: 'security',
          title: 'Security',
          body: [
            'We use encryption in transit (HTTPS/TLS), access controls at the database level so people can only read what they are allowed to, server-side checks for rate limits and abuse, and least-privilege access for our team. No system is perfectly secure. If a personal data breach affects you, we will tell you without delay what happened, what it means for you and what you can do, and we will report it to the Data Protection Board of India within 72 hours, as the DPDP Rules require.',
          ],
        },
        {
          id: 'storage',
          title: 'Cookies and local storage',
          body: [
            'We use your browser\'s local storage and the app\'s device storage only for things the service needs: keeping you signed in, remembering your settings (theme, haptics, notification preferences) and which stories you have seen. We do not use advertising or cross-site tracking cookies.',
          ],
        },
        {
          id: 'children',
          title: 'Children',
          body: [
            'Shipyard is only for people aged 18 and over: everyone confirms this when they sign up. We do not knowingly collect personal data from children, and we never track children or show them targeted ads. If you believe a child has created an account, contact us and we will delete it.',
          ],
        },
        {
          id: 'changes',
          title: 'Changes to this policy',
          body: [
            'If we make material changes we will notify you in the app before they take effect and, where required, ask for your consent again. The date at the top shows when this policy last changed.',
          ],
        },
        {
          id: 'contact',
          title: 'Contact and Grievance Officer',
          body: [`Questions, requests or complaints about privacy: ${CONTACT_EMAIL}. Grievance Officer: ${GRIEVANCE_OFFICER}, ${CONTACT_EMAIL}. We acknowledge complaints within 24 hours and resolve them within 15 days.`],
        },
      ]}
    />
  );
}
