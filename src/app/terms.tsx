import React from 'react';
import { CONTACT_EMAIL, GRIEVANCE_OFFICER, LegalPage } from '../components/LegalPage';

export default function Terms() {
  return (
    <LegalPage
      kicker="Terms of Service"
      title="Terms of Service"
      intro={`Welcome to Shipyard, a community where developers and students learn, help each other, build projects together and find work. These Terms are a binding agreement between you and Shipyard ("we", "us"). By creating an account or using Shipyard on the web or in our apps, you agree to these Terms, our Privacy Policy and our Community Guidelines. If you do not agree, do not use Shipyard.`}
      sections={[
        {
          id: 'eligibility',
          title: 'Who can use Shipyard',
          body: [
            [
              'You must be at least 18 years old and legally able to enter into this agreement.',
              'You may not use Shipyard if we have previously banned you, or if you are barred from receiving services under applicable law.',
              'One person, one account. Accounts are personal and may not be shared, sold or transferred.',
            ],
          ],
        },
        {
          id: 'account',
          title: 'Your account',
          body: [
            [
              'Give accurate information when you sign up and keep it up to date. Your username must not impersonate anyone or mislead others.',
              'Keep your password and sign-in methods secure. You are responsible for activity on your account. Tell us immediately at ' + CONTACT_EMAIL + ' if you think your account has been compromised.',
              'You can delete your account at any time from Settings. Some information may remain for the limited periods described in our Privacy Policy.',
            ],
          ],
        },
        {
          id: 'service',
          title: 'What Shipyard provides',
          body: [
            'Shipyard offers community spaces (Pods, The Pool, groups, Threads, direct messages), a feed, a Skill Check and Learning Pods, live classes and calls, daily games, leaderboards and rewards, squads and projects, opportunities (jobs, internships, gigs, hackathons and bounties) and career tools. Features may change, be added or be removed as we improve the service, and some may be offered in limited regions or to limited groups first.',
            'Shipyard is currently free. If we introduce paid features we will show the price and terms before you pay; nothing paid will be added to your account without your consent.',
          ],
        },
        {
          id: 'content',
          title: 'Your content and the licence you give us',
          body: [
            'You keep ownership of everything you post: messages, posts, comments, code, photos, videos, voice notes, files, resumes, project pages and other content ("Your Content").',
            'To run Shipyard you give us a worldwide, non-exclusive, royalty-free licence to host, store, copy, display, adapt (for example resize or transcode) and distribute Your Content inside the service, to the audiences you choose. This licence ends when you delete the content or your account, except for content others have already shared or replied to, backups kept for a limited time, and content we must keep to comply with law.',
            'Code you share is shared under the licence you state. If you state none, other members may use it for learning and personal projects, as is customary in developer communities.',
            'You are responsible for Your Content. Only post what you have the right to share, and do not post anyone else\'s personal information without consent.',
          ],
        },
        {
          id: 'conduct',
          title: 'Rules of conduct',
          body: [
            'You agree to follow the Community Guidelines. In particular, you must not:',
            [
              'Post content that is unlawful, defamatory, obscene, sexually explicit, harassing, hateful, threatening or that promotes violence or self-harm.',
              'Post anything that sexually exploits or endangers children, or that violates anyone\'s privacy.',
              'Impersonate any person or organisation, or misrepresent your identity, employer, skills or achievements.',
              'Spam, run scams, ask for money to apply for jobs, sell fake courses or certificates, run pyramid schemes, or post misleading opportunities.',
              'Infringe intellectual property rights, including posting pirated software, paid course material or leaked interview questions under a confidentiality agreement.',
              'Upload malware, attempt to break into accounts or systems, scrape the service at scale, bypass rate limits or security, or interfere with the service.',
              'Cheat in games, Skill Checks or leaderboards, farm Rep, or manipulate votes.',
              'Use Shipyard for anything that threatens the unity, integrity, defence, security or sovereignty of India, public order or friendly relations with foreign states, or that is otherwise prohibited under the Information Technology Act, 2000 and the rules under it.',
            ],
          ],
        },
        {
          id: 'opportunities',
          title: 'Jobs, gigs, hackathons and other opportunities',
          body: [
            'Anyone may post an opportunity. The poster is solely responsible for it being genuine, lawful and accurate. Shipyard is not an employer, recruiter or placement agency, does not guarantee any opportunity, and is not a party to any agreement between members.',
            'Never pay to apply for a job. A real employer will not ask for a registration fee, training fee, deposit or crypto payment. We automatically hold suspicious posts for review and remove scams, but we cannot catch everything: verify the organisation before you share documents or money, and report anything suspicious.',
          ],
        },
        {
          id: 'learning',
          title: 'Learning, mentors and classes',
          body: [
            'Mentors, sub-mentors and members share knowledge in good faith. Their guidance is not professional, legal or financial advice. Skill Check results are an indication of your current level, not a certification.',
            'Live classes and calls may be visible to other participants. Do not record others without their permission. Hosts may mute or remove participants who break these Terms.',
          ],
        },
        {
          id: 'rewards',
          title: 'Rep, ranks, badges and rewards',
          body: [
            'Rep, ranks, streaks, badges, points, cosmetics, titles, ambassador tiers and other rewards are features of the service. They have no cash value, cannot be sold or transferred, and may be adjusted or removed to correct errors, reverse abuse or rebalance the system. Benchmarks for ambassador and mentor tiers are published in the app and may be updated each season.',
          ],
        },
        {
          id: 'moderation',
          title: 'Moderation, suspension and termination',
          body: [
            'We may remove content, limit features, time out, suspend or terminate accounts that break these Terms, the Community Guidelines or the law, or that put others at risk. We usually warn first and use a strike system, but we may act immediately for serious harm.',
            'You can appeal a moderation decision once from the Appeals page in the app. We will review it and tell you the outcome.',
            'You may stop using Shipyard and delete your account at any time.',
          ],
        },
        {
          id: 'ip',
          title: 'Shipyard\'s intellectual property',
          body: [
            'The Shipyard name, logo, design, software and content we create are owned by us or our licensors. You may not copy, modify or use them except as allowed by these Terms or with our written permission. Feedback you give us may be used without obligation to you.',
          ],
        },
        {
          id: 'third-party',
          title: 'Third-party services and links',
          body: [
            'Shipyard relies on service providers such as Supabase (database, sign-in and storage), Vercel (web hosting), Google (optional sign-in) and LiveKit (live audio and video). Links and integrations to other sites are provided for convenience; we are not responsible for their content or practices.',
          ],
        },
        {
          id: 'disclaimers',
          title: 'Disclaimers',
          body: [
            'Shipyard is provided "as is" and "as available". To the extent permitted by law, we disclaim all warranties, express or implied, including fitness for a particular purpose and non-infringement. We do not guarantee that the service will be uninterrupted, secure or error-free, or that any member, mentor, opportunity or content is accurate, safe or genuine.',
          ],
        },
        {
          id: 'liability',
          title: 'Limitation of liability',
          body: [
            'To the extent permitted by law, Shipyard will not be liable for indirect, incidental, special, consequential or punitive damages, or for loss of profits, data, opportunities or goodwill, arising from your use of the service or from content or conduct of other members. Our total liability for any claim relating to the service is limited to INR 1,000. Nothing in these Terms limits liability that cannot be limited by law.',
          ],
        },
        {
          id: 'indemnity',
          title: 'Indemnity',
          body: [
            'You agree to indemnify Shipyard against claims, losses and costs (including reasonable legal fees) arising from Your Content, your use of the service or your breach of these Terms, to the extent permitted by law.',
          ],
        },
        {
          id: 'grievance',
          title: 'Grievance Officer',
          body: [
            `In accordance with the Information Technology Act, 2000 and the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, complaints about content or the service may be sent to our Grievance Officer: ${GRIEVANCE_OFFICER}, ${CONTACT_EMAIL}. We acknowledge complaints within 24 hours and resolve them within 15 days. Requests to remove content that exposes a person\'s private parts, shows them in sexual acts or impersonates them are acted on within 24 hours.`,
          ],
        },
        {
          id: 'law',
          title: 'Governing law and disputes',
          body: [
            'These Terms are governed by the laws of India. Subject to applicable consumer protection law, courts in Chennai, Tamil Nadu have exclusive jurisdiction. Before filing a claim, please contact us so we can try to resolve it informally.',
          ],
        },
        {
          id: 'changes',
          title: 'Changes to these Terms',
          body: [
            'We may update these Terms. If a change is material we will notify you in the app at least 7 days before it takes effect and ask you to accept it. If you keep using Shipyard after a change takes effect, you accept the updated Terms.',
          ],
        },
      ]}
    />
  );
}
