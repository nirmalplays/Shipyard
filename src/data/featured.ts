// Helpers for the Featured page. No schema change: "college" hosts are recognised from the organisation name.
import type { Opportunity } from './opportunities';

const COLLEGE_RE = /\b(college|university|universit[ay]|institute|institution|iit|nit|iiit|iim|bits|campus|school of|vit|srm|polytechnic|fest)\b/i;

/** True when the organisation looks like a college, university or student body. */
export function isCollegeHost(o: Pick<Opportunity, 'orgName'>) {
  return COLLEGE_RE.test(o.orgName);
}

/** Company hackathon: a hiring hackathon, or a hackathon whose host is not a college. */
export function isCompanyHackathon(o: Pick<Opportunity, 'type' | 'orgName'>) {
  return o.type === 'hiring_hackathon' || (o.type === 'hackathon' && !isCollegeHost(o));
}

export function isCollegeHackathon(o: Pick<Opportunity, 'type' | 'orgName'>) {
  return o.type === 'hackathon' && isCollegeHost(o);
}
