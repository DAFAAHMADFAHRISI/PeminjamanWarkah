import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, BadgeCheck, Building2, Lock, User } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

const loginSchema = z.object({
  fullName: z
    .string()
    .min(2, 'Nama lengkap wajib diisi')
    .refine((val) => !val.includes('@'), 'Login hanya dapat menggunakan Nama Lengkap, bukan email'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

const registerSchema = z.object({
  fullName: z.string().min(3, 'Nama lengkap minimal 3 karakter'),
  nip: z.string().optional(),
  unitKerja: z.string().min(2, 'Unit kerja wajib diisi'),
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

export function LoginPage() {
  const { user, loading, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
  });

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    loginForm.reset({ fullName: '', password: '' });
    registerForm.reset({ fullName: '', nip: '', unitKerja: '', email: '', password: '' });
  };

  const onLogin = async (values: LoginValues) => {
    setSubmitting(true);
    const { error } = await signIn(values.fullName, values.password);
    setSubmitting(false);
    if (error) {
      toast.error('Gagal Masuk', { description: error.message });
    } else {
      loginForm.reset({ fullName: '', password: '' });
      toast.success('Berhasil masuk ke sistem');
    }
  };

  const onRegister = async (values: RegisterValues) => {
    setSubmitting(true);
    const { error, needsEmailConfirm } = await signUp(values);
    setSubmitting(false);
    if (error) {
      toast.error('Gagal Mendaftar', { description: error.message });
    } else {
      registerForm.reset({ fullName: '', nip: '', unitKerja: '', email: '', password: '' });
      toast.success('Pendaftaran berhasil', {
        description: needsEmailConfirm
          ? 'Cek email Anda untuk konfirmasi akun sebelum masuk (atau matikan Confirm email di Supabase).'
          : 'Silakan masuk menggunakan Nama Lengkap dan kata sandi Anda.',
      });
      setMode('login');
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-br from-brand-navy via-[#003C77] to-brand-navy-dark px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <img
            src="/logo-bpn.png"
            alt="Logo Kantor Pertanahan Kabupaten Sampang"
            className="mx-auto mb-3 h-16 w-16 rounded-full border-2 border-brand-gold bg-white object-cover shadow-lg"
          />
          <h1 className="text-2xl font-bold tracking-tight text-white">
            SIWARKAH
          </h1>
          <p className="mt-1 text-sm font-medium text-sky-100">
            Sistem Informasi Peminjaman Warkah
          </p>
          <p className="mt-0.5 text-xs text-sky-200/80">
            Kantor Pertanahan Kabupaten Sampang
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-brand-gold/50 bg-brand-gold/15 p-3.5 text-xs text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" />
            <div>
              <p className="font-semibold text-brand-gold">Konfigurasi Supabase Diperlukan</p>
              <p className="mt-0.5 text-amber-100/90">
                Salin <code>.env.example</code> menjadi <code>.env</code> lalu isi{' '}
                <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>
        )}

        <Card className="border-0 shadow-2xl">
          <CardHeader className="pb-4">
            <div className="flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-all ${
                  mode === 'login' ? 'bg-white text-brand-navy shadow-sm' : 'text-slate-600'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-all ${
                  mode === 'register' ? 'bg-white text-brand-navy shadow-sm' : 'text-slate-600'
                }`}
              >
                Daftar Pegawai
              </button>
            </div>
            <CardTitle className="pt-3">
              {mode === 'login' ? 'Masuk ke Akun Anda' : 'Registrasi Akun Pegawai'}
            </CardTitle>
            <CardDescription>
              {mode === 'login'
                ? 'Masukkan Nama Lengkap dan kata sandi yang terdaftar.'
                : 'Akun baru akan terdaftar dengan role Pegawai.'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-fullname">Nama Lengkap</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="login-fullname"
                      type="text"
                      placeholder="Masukkan nama lengkap Anda"
                      className="pl-9"
                      {...loginForm.register('fullName')}
                    />
                  </div>
                  {loginForm.formState.errors.fullName && (
                    <p className="text-xs text-red-600">{loginForm.formState.errors.fullName.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Kata Sandi</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="••••••••"
                      className="pl-9"
                      {...loginForm.register('password')}
                    />
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-red-600">{loginForm.formState.errors.password.message}</p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Memproses...' : 'Masuk'}
                </Button>
              </form>
            ) : (
              <form onSubmit={registerForm.handleSubmit(onRegister)} className="space-y-3.5">
                <div className="space-y-1">
                  <Label htmlFor="reg-name">Nama Lengkap</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input id="reg-name" placeholder="Budi Santoso, S.H." className="pl-9" {...registerForm.register('fullName')} />
                  </div>
                  {registerForm.formState.errors.fullName && (
                    <p className="text-xs text-red-600">{registerForm.formState.errors.fullName.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="reg-nip">NIP (Opsional)</Label>
                    <div className="relative">
                      <BadgeCheck className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input id="reg-nip" placeholder="1990..." className="pl-9" {...registerForm.register('nip')} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="reg-unit">Unit Kerja</Label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input id="reg-unit" placeholder="Seksi Survei" className="pl-9" {...registerForm.register('unitKerja')} />
                    </div>
                    {registerForm.formState.errors.unitKerja && (
                      <p className="text-xs text-red-600">{registerForm.formState.errors.unitKerja.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="reg-email">Email</Label>
                  <Input id="reg-email" type="email" placeholder="nama@kantah.com" {...registerForm.register('email')} />
                  {registerForm.formState.errors.email && (
                    <p className="text-xs text-red-600">{registerForm.formState.errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="reg-password">Kata Sandi</Label>
                  <Input id="reg-password" type="password" placeholder="Minimal 6 karakter" {...registerForm.register('password')} />
                  {registerForm.formState.errors.password && (
                    <p className="text-xs text-red-600">{registerForm.formState.errors.password.message}</p>
                  )}
                </div>

                <Button type="submit" variant="gold" className="w-full" disabled={submitting}>
                  {submitting ? 'Mendaftar...' : 'Daftar Akun'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
