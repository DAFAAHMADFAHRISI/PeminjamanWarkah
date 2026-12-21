import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { Profile, UserRole } from '@/types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  role: UserRole | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    nip?: string;
    unitKerja?: string;
  }) => Promise<{ error: Error | null; needsEmailConfirm?: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const loadedUserIdRef = useRef<string | null>(null);

  const fetchProfile = async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Gagal mengambil profil pengguna:', error);
      toast.error('Gagal memuat profil akun', { description: error.message });
      setProfile(null);
      return;
    }

    if (data) {
      loadedUserIdRef.current = userId;
      setProfile(data as Profile);
    } else {
      console.warn('Profil belum ditemukan untuk user:', userId);
      setProfile(null);
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      if (!mounted) return;
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      if (currentSession?.user) {
        fetchProfile(currentSession.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        if (event === 'TOKEN_REFRESHED' || loadedUserIdRef.current === nextSession.user.id) {
          return;
        }
        setLoading(true);
        fetchProfile(nextSession.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        loadedUserIdRef.current = null;
        setProfile(null);
        if (mounted) setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (fullName: string, password: string) => {
    const trimmed = fullName.trim();

    const { data: resolvedEmail, error: lookupError } = await supabase.rpc(
      'get_email_by_fullname',
      { p_full_name: trimmed }
    );
    if (lookupError) {
      return { error: new Error(lookupError.message) };
    }
    if (!resolvedEmail) {
      return { error: new Error('Nama lengkap tidak ditemukan atau akun nonaktif') };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: resolvedEmail as string,
      password,
    });
    if (error?.message.toLowerCase().includes('email not confirmed')) {
      return {
        error: new Error(
          'Email akun belum dikonfirmasi. Silakan cek email Anda atau nonaktifkan "Confirm email" di Supabase Authentication.'
        ),
      };
    }
    return { error: error ? new Error(error.message) : null };
  };

  const signUp = async (params: {
    email: string;
    password: string;
    fullName: string;
    nip?: string;
    unitKerja?: string;
  }) => {
    const { data, error } = await supabase.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        data: {
          full_name: params.fullName,
          nip: params.nip ?? '',
          unit_kerja: params.unitKerja ?? '',
        },
      },
    });
    return {
      error: error ? new Error(error.message) : null,
      needsEmailConfirm: Boolean(data.user && !data.session),
    };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        role: profile?.role ?? null,
        loading,
        signIn,
        signUp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
