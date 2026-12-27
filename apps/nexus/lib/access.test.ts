import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
  getUser: vi.fn(),
  getUserPermissions: vi.fn(),
  userHasPermission: vi.fn(),
  maybeSingle: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
}));

vi.mock('@campuz360/auth/server', () => ({
  createClient: mocks.createClient,
  getUser: mocks.getUser,
  getUserPermissions: mocks.getUserPermissions,
  userHasPermission: mocks.userHasPermission,
}));

import {
  getActiveAdminForAction,
  getActiveUserForAction,
  isUserActive,
  requireActivePermission,
  requireActiveUser,
} from './access';

const user = { id: 'user-1', email: 'student@campus.edu' };

describe('Nexus access guards (NEX-03)', () => {
  const supabase = {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: mocks.maybeSingle,
        })),
      })),
    })),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue(supabase);
    mocks.getUser.mockResolvedValue(user);
    mocks.maybeSingle.mockResolvedValue({ data: { is_active: true }, error: null });
    mocks.getUserPermissions.mockResolvedValue(['nexus.access']);
    mocks.userHasPermission.mockResolvedValue(false);
  });

  it('redirects signed-out users to /login and returns null in action guards', async () => {
    mocks.getUser.mockResolvedValue(null);

    await expect(requireActiveUser()).rejects.toThrow('NEXT_REDIRECT:/login');
    await expect(getActiveUserForAction()).resolves.toBeNull();
    await expect(getActiveAdminForAction()).resolves.toBeNull();
    expect(mocks.maybeSingle).not.toHaveBeenCalled();
  });

  it('allows active users through requireActiveUser and getActiveUserForAction', async () => {
    await expect(isUserActive(user.id)).resolves.toBe(true);
    await expect(requireActiveUser()).resolves.toEqual(user);
    await expect(getActiveUserForAction()).resolves.toEqual(user);
  });

  it('redirects suspended users to /suspended and blocks Server Actions', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { is_active: false }, error: null });

    await expect(isUserActive(user.id)).resolves.toBe(false);
    await expect(requireActiveUser()).rejects.toThrow('NEXT_REDIRECT:/suspended');
    await expect(requireActivePermission('nexus.admin')).rejects.toThrow('NEXT_REDIRECT:/suspended');
    await expect(getActiveUserForAction()).resolves.toBeNull();
    await expect(getActiveAdminForAction()).resolves.toBeNull();
    expect(mocks.getUserPermissions).not.toHaveBeenCalled();
    expect(mocks.userHasPermission).not.toHaveBeenCalled();
  });

  it('fails closed when profile is missing or query errors', async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(isUserActive(user.id)).resolves.toBe(false);

    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    await expect(requireActiveUser()).rejects.toThrow('NEXT_REDIRECT:/suspended');
  });

  it('redirects active non-admins from admin routes and allows active admins', async () => {
    await expect(requireActivePermission('nexus.admin')).rejects.toThrow('NEXT_REDIRECT:/');
    await expect(getActiveAdminForAction()).resolves.toBeNull();

    mocks.getUserPermissions.mockResolvedValue(['nexus.access', 'nexus.admin']);
    mocks.userHasPermission.mockResolvedValue(true);

    await expect(requireActivePermission('nexus.admin')).resolves.toEqual({
      user,
      permissions: ['nexus.access', 'nexus.admin'],
    });
    await expect(requireActivePermission(['nexus.audit', 'nexus.admin'])).resolves.toEqual({
      user,
      permissions: ['nexus.access', 'nexus.admin'],
    });
    await expect(getActiveAdminForAction()).resolves.toEqual({ user, supabase });
  });

  it('blocks suspended admins even when role checks would return true', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { is_active: false }, error: null });
    mocks.getUserPermissions.mockResolvedValue(['nexus.admin']);
    mocks.userHasPermission.mockResolvedValue(true);

    await expect(requireActivePermission('nexus.admin')).rejects.toThrow('NEXT_REDIRECT:/suspended');
    await expect(getActiveAdminForAction()).resolves.toBeNull();
  });

  it('restores access once is_active returns to true', async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: { is_active: false }, error: null });
    await expect(requireActiveUser()).rejects.toThrow('NEXT_REDIRECT:/suspended');

    mocks.maybeSingle.mockResolvedValueOnce({ data: { is_active: true }, error: null });
    mocks.getUserPermissions.mockResolvedValueOnce(['nexus.access', 'nexus.admin']);
    await expect(requireActivePermission('nexus.admin')).resolves.toEqual({
      user,
      permissions: ['nexus.access', 'nexus.admin'],
    });
  });
});
