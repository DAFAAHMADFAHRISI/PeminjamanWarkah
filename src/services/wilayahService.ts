import { supabase } from '@/lib/supabase';
import type { Desa, Kecamatan } from '@/types/database';

export const wilayahService = {
  async getKecamatanList(): Promise<Kecamatan[]> {
    const { data, error } = await supabase
      .from('kecamatan')
      .select('*, desa(count)')
      .order('nama_kecamatan', { ascending: true });
    if (error) throw error;
    return (data ?? []) as Kecamatan[];
  },

  async getDesaList(kecamatanId?: string): Promise<Desa[]> {
    let query = supabase
      .from('desa')
      .select('*, kecamatan:kecamatan(*)')
      .order('nama_desa', { ascending: true });

    if (kecamatanId) {
      query = query.eq('kecamatan_id', kecamatanId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as Desa[];
  },

  async searchDesa(keyword: string): Promise<Desa[]> {
    const q = keyword.trim();
    if (!q) return this.getDesaList();

    const { data, error } = await supabase
      .from('desa')
      .select('*, kecamatan:kecamatan(*)')
      .or(`nama_desa.ilike.%${q}%,kode_desa.ilike.%${q}%`)
      .order('nama_desa', { ascending: true })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as Desa[];
  },

  async createKecamatan(payload: {
    kode_kecamatan: string;
    nama_kecamatan: string;
    needs_verification?: boolean;
    verification_note?: string | null;
  }): Promise<Kecamatan> {
    const { data, error } = await supabase
      .from('kecamatan')
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    return data as Kecamatan;
  },

  async updateKecamatan(
    id: string,
    payload: Partial<Pick<Kecamatan, 'kode_kecamatan' | 'nama_kecamatan' | 'needs_verification' | 'verification_note'>>
  ): Promise<Kecamatan> {
    const { data, error } = await supabase
      .from('kecamatan')
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as Kecamatan;
  },

  async createDesa(payload: {
    kode_desa: string;
    nama_desa: string;
    kecamatan_id: string;
    needs_verification?: boolean;
    verification_note?: string | null;
  }): Promise<Desa> {
    const { data, error } = await supabase
      .from('desa')
      .insert(payload)
      .select('*, kecamatan:kecamatan(*)')
      .single();
    if (error) throw error;
    return data as Desa;
  },

  async updateDesa(
    id: string,
    payload: Partial<Pick<Desa, 'kode_desa' | 'nama_desa' | 'kecamatan_id' | 'needs_verification' | 'verification_note'>>
  ): Promise<Desa> {
    const { data, error } = await supabase
      .from('desa')
      .update(payload)
      .eq('id', id)
      .select('*, kecamatan:kecamatan(*)')
      .single();
    if (error) throw error;
    return data as Desa;
  },
};
