import { meetingLinkProviderFromEnv } from './meeting-link';

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';

describe('meetingLinkProviderFromEnv (US-15 / T-25)', () => {
  it('creates a Jitsi Meet room when VIDEO_PROVIDER is jitsi', () => {
    const createLink = meetingLinkProviderFromEnv({ VIDEO_PROVIDER: 'jitsi' });

    expect(createLink()).toMatch(
      new RegExp(`^https://meet\\.jit\\.si/token-learning-${UUID}$`),
    );
  });

  it.each([undefined, '', ' stub '])(
    'uses the stub when VIDEO_PROVIDER is %p',
    (value) => {
      const createLink = meetingLinkProviderFromEnv({ VIDEO_PROVIDER: value });

      expect(createLink()).toMatch(
        new RegExp(`^https://meet\\.tokenlearning\\.local/${UUID}$`),
      );
    },
  );

  it('creates a different room every time', () => {
    const createLink = meetingLinkProviderFromEnv({ VIDEO_PROVIDER: 'jitsi' });

    expect(createLink()).not.toBe(createLink());
  });

  it.each(['zoom', 'toString'])('rejects the unknown provider %p', (value) => {
    expect(() => meetingLinkProviderFromEnv({ VIDEO_PROVIDER: value })).toThrow(
      `VIDEO_PROVIDER must be one of stub, jitsi, got "${value}"`,
    );
  });
});
