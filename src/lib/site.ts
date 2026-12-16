/** True only in the separate admin website build (EXPO_PUBLIC_ADMIN_SITE=1). The phone app and the public site never
 *  show admin tools; every admin action is also refused by the database for non-admins. */
export const ADMIN_SITE = process.env.EXPO_PUBLIC_ADMIN_SITE === '1';

/** Public website, for links people share outside the app (referral links work for people without the app). */
export const PUBLIC_SITE = process.env.EXPO_PUBLIC_SITE_URL || 'https://shipyard-orcin.vercel.app';

/** The app download page. Invite links point here: it shows the code to enter after installing. */
export const DOWNLOAD_SITE = 'https://shipyardapp.vercel.app';

/** Message for sharing an invite code: the code in plain text (links lose it when the app gets installed). */
export const inviteMessage = (code: string) =>
  `Join me on Shipyard, where students build, learn and get hired together.\n\n1. Get the app: ${DOWNLOAD_SITE}/?invite=${code}\n2. When you sign up, enter my invite code: ${code}`;
