import { redirect } from 'next/navigation';
import type { Permission } from '@campuz360/contracts';
import {
  createClient,
  getUser,
  getUserPermissions,
  userHasPermission,
} from '@campuz360/auth/server';

export async function isUserActive(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('is_active')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return false;
  return data.is_active === true;
}

export async function requireActiveUser() {
  const user = await getUser();
  if (!user) redirect('/login');
  const isActive = await isUserActive(user.id);
  if (!isActive) redirect('/suspended');
  return user;
}

export async function requireActivePermission(required: Permission | Permission[]) {
  const user = await requireActiveUser();
  const permissions = await getUserPermissions(user.id);
  const requiredList = Array.isArray(required) ? required : [required];
  const isAllowed = requiredList.some((permission) => permissions.includes(permission));
  if (!isAllowed) redirect('/');
  return { user, permissions };
}

export async function getActiveUserForAction() {
  const user = await getUser();
  if (!user) return null;
  const isActive = await isUserActive(user.id);
  if (!isActive) return null;
  return user;
}

export async function getActiveAdminForAction() {
  const user = await getActiveUserForAction();
  if (!user) return null;
  const isAdmin = await userHasPermission(user.id, 'nexus.admin');
  if (!isAdmin) return null;
  const supabase = await createClient();
  return { user, supabase };
}
