import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getActiveUser: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('@campuz360/auth/server', () => ({
  getActiveUser: mocks.getActiveUser,
  createClient: mocks.createClient,
}));

import { savePrefsAction } from './actions';

describe('savePrefsAction (CON-05)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => ({ upsert: mocks.upsert })),
    });
  });

  it('blocks signed-out or suspended users from saving preferences', async () => {
    mocks.getActiveUser.mockResolvedValue(null);

    const formData = new FormData();
    formData.set('inapp_announcements', 'on');
    const result = await savePrefsAction(formData);

    expect(result).toEqual({ ok: false, title: 'Sign in required', description: undefined });
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it('upserts preferences for the authenticated user id and ignores spoofed user_id', async () => {
    mocks.getActiveUser.mockResolvedValue({ id: 'user-123' });

    const formData = new FormData();
    formData.set('user_id', 'victim-999');
    formData.set('email_workflow', 'on');
    formData.set('email_announcements', 'on');
    formData.set('email_events', 'on');
    formData.set('inapp_workflow', 'on');
    formData.set('inapp_events', 'on');

    const result = await savePrefsAction(formData);

    expect(result.ok).toBe(true);
    expect(result.title).toBe('Preferences saved');
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-123',
        email_workflow: true,
        email_announcements: true,
        email_events: true,
        inapp_workflow: true,
        inapp_announcements: false,
        inapp_events: true,
        updated_at: expect.any(String),
      }),
      { onConflict: 'user_id' },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/connect/settings');
  });

  it('returns a safe failure result when the database upsert fails', async () => {
    mocks.getActiveUser.mockResolvedValue({ id: 'user-123' });
    mocks.upsert.mockResolvedValue({ error: { code: '42501', message: 'permission denied' } });

    const result = await savePrefsAction(new FormData());

    expect(result).toEqual({
      ok: false,
      title: 'Could not save preferences',
      description: 'Please try again in a moment.',
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
