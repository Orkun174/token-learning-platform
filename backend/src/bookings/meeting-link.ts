import { randomUUID } from 'node:crypto';

/** Creates the meeting link of one confirmed booking (US-15, ADR-06). */
export type MeetingLinkProvider = () => string;

/**
 * Adapters selected with `VIDEO_PROVIDER`. Room names are random, so a link
 * cannot be guessed from a booking ID and the video service learns nothing
 * about the booking.
 */
const PROVIDERS = new Map<string, MeetingLinkProvider>([
  // Works offline; the address does not open.
  ['stub', () => `https://meet.tokenlearning.local/${randomUUID()}`],
  // Jitsi creates the room when the first participant opens the link, so no
  // API call or key is needed. That participant signs in to Jitsi.
  ['jitsi', () => `https://meet.jit.si/token-learning-${randomUUID()}`],
]);

export function meetingLinkProviderFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): MeetingLinkProvider {
  const name = env.VIDEO_PROVIDER?.trim() || 'stub';
  const provider = PROVIDERS.get(name);
  if (!provider) {
    throw new Error(
      `VIDEO_PROVIDER must be one of ${[...PROVIDERS.keys()].join(', ')}, got "${name}"`,
    );
  }
  return provider;
}
