/** A quality-held question is not ready for a new-question announcement. */
export const shouldAnnounceNewPoll = (poll: { is_active?: boolean | null } | null | undefined) =>
  Boolean(poll && poll.is_active !== false);
