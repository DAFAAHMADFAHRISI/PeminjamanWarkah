import { supabase } from '@/lib/supabase';
import type { ActivityLog, AppSetting, Profile, UserRole } from '@/types/database';

export const adminService = {
  async getAllProfiles(): Promise<Profile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Profile[];
  },

  async updateProfileRoleAndStatus(
    userId: string,
    payload: { role?: UserRole; is_active?: boolean; unit_kerja?: string; nip?: string; phone?: string; full_name?: string }
  ): Promise<Profile> {
    const { data, error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;
    return data as Profile;
  },

  async getActivityLogs(limit = 50): Promise<ActivityLog[]> {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*, actor:profiles(id, full_name, role)')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as ActivityLog[];
  },

  async getAppSettings(): Promise<AppSetting[]> {
    const { data, error } = await supabase.from('app_settings').select('*').order('key');
    if (error) throw error;
    return (data ?? []) as AppSetting[];
  },

  async updateAppSetting(key: string, value: unknown, updatedBy: string): Promise<void> {
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key, value, updated_by: updatedBy });
    if (error) throw error;
  },
};
