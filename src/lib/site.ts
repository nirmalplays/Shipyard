/** True only in the separate admin website build (EXPO_PUBLIC_ADMIN_SITE=1). The phone app and the public site never
 *  show admin tools; every admin action is also refused by the database for non-admins. */
export const ADMIN_SITE = process.env.EXPO_PUBLIC_ADMIN_SITE === '1';
