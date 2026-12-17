// Who an offer is addressed to, for lists and headings: the applicant, else
// the name typed for someone who is not an applicant, else (offers written
// before that field existed) the name in a hand-typed greeting such as
// "Dear Lamiaa Tarek," or "عزيزي أحمد،".
type Named = {
  applicantId?: { fullName?: string } | string | null;
  candidateName?: string | null;
  greeting?: { en?: string | null; ar?: string | null } | null;
};

const GREETING = [
  /^\s*(?:dear|hi|hello)\s+(?:mr\.?|mrs\.?|ms\.?|miss|dr\.?)?\s*(.+?)\s*[,،:!.]?\s*$/i,
  /^\s*(?:عزيزي|عزيزتي|السيد|السيدة|الأستاذ|الأستاذة|أ\.)\s*[/]?\s*(.+?)\s*[,،:!.]?\s*$/,
];

export const nameFromGreeting = (greeting?: { en?: string | null; ar?: string | null } | null): string => {
  for (const text of [greeting?.en, greeting?.ar]) {
    const line = (text || '').split('\n')[0];
    // A template with {name} names nobody by itself.
    if (!line || line.includes('{')) continue;
    for (const re of GREETING) {
      const m = line.match(re);
      const name = m?.[1]?.trim();
      if (name && name.length <= 80) return name;
    }
  }
  return '';
};

export const offerRecipientName = (offer: Named): string => {
  const applicant = typeof offer.applicantId === 'object' && offer.applicantId ? offer.applicantId : null;
  return applicant?.fullName?.trim() || offer.candidateName?.trim() || nameFromGreeting(offer.greeting);
};
