import React from 'react';
import { LegalPage } from '../components/LegalPage';

export default function Guidelines() {
  return (
    <LegalPage
      kicker="Community Guidelines"
      title="Community Guidelines"
      intro="Shipyard is built by people looking for their first break, for people looking for their first break. These guidelines keep it a place where you can ask anything, share honestly and get hired. They apply everywhere: The Pool, Pods, groups, Threads, DMs, classes, calls and opportunities."
      sections={[
        {
          id: 'help',
          title: 'Help first',
          body: [
            [
              'Answer one doubt for every one you ask. Explain, don\'t just paste the answer.',
              'No question is stupid here. Never mock someone for being a beginner.',
              'Tag your messages (Help, Wins, Jobs, Collab, Memes) so people can find them.',
            ],
          ],
        },
        {
          id: 'kind',
          title: 'Be kind about the hard parts',
          body: [
            [
              'Rejections, gaps, salaries, colleges and skill levels are personal. Be supportive, never shaming.',
              'Disagree with ideas, not people. No personal attacks, slurs, or pile-ons.',
              'Hate based on religion, caste, gender, sexuality, region, language, disability or background is not allowed.',
            ],
          ],
        },
        {
          id: 'scams',
          title: 'No scams, no spam',
          body: [
            [
              'Never ask anyone to pay to apply, pay a "registration" or "training" fee, or send crypto. Report anyone who does.',
              'No selling courses, certificates, "guaranteed placement" programs or referral-for-money.',
              'No referral begging in DMs. Use the Referrals board, where it is opt-in.',
              'No repeated posts, link dumps or self-promotion without context.',
            ],
          ],
        },
        {
          id: 'honest',
          title: 'Be real',
          body: [
            [
              'Use your real identity. Don\'t impersonate people, companies or recruiters.',
              'Post genuine opportunities with real organisations, pay and apply links.',
              'Share wins honestly. Don\'t fake offers, ranks or projects.',
              'Don\'t cheat in games, the Skill Check or leaderboards, and don\'t farm Rep.',
            ],
          ],
        },
        {
          id: 'credit',
          title: 'Credit and respect work',
          body: [
            [
              'Credit your squadmates for what they built.',
              'Don\'t post pirated software, paid course content, or interview questions you agreed to keep confidential.',
              'Share code under a licence you are comfortable with.',
            ],
          ],
        },
        {
          id: 'safety',
          title: 'Safety and privacy',
          body: [
            [
              'Never post anyone\'s phone number, address, documents or private messages without consent.',
              'No sexual content, and nothing that involves minors. Shipyard is 18+.',
              'No threats, self-harm encouragement or violence. If someone is in danger, contact local emergency services and tell us.',
              'Don\'t record classes or calls without everyone\'s permission.',
            ],
          ],
        },
        {
          id: 'enforcement',
          title: 'What happens when rules are broken',
          body: [
            'Moderators (admins, Pool moderators, Thread moderators and Pod Captains) act on reports. We use a strike ladder: a warning, then a short mute, then a suspension, then a ban. Serious harm such as scams, sexual content involving minors or threats can lead to an immediate ban. You can appeal any decision once from the Appeals page.',
          ],
        },
        {
          id: 'report',
          title: 'How to report',
          body: ['Long-press a message or tap the menu on a post, profile, opportunity or group and choose Report. Reports are private. Moderators review every report, usually within 24 hours.'],
        },
      ]}
    />
  );
}
