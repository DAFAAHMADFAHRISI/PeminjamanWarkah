import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

const loginSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { user, loading, signIn } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const onLogin = async (values: LoginValues) => {
    setSubmitting(true);
    const { error } = await signIn(values.email, values.password);
    setSubmitting(false);
    if (error) {
      toast.error('Gagal Masuk', { description: error.message });
    } else {
      toast.success('Berhasil masuk ke sistem');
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
            Peminjaman Arsip
          </h1>
          <p className="mt-1 text-sm text-sky-200/80">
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
            <CardTitle>Masuk ke Akun Anda</CardTitle>
            <CardDescription>
              Gunakan email dan kata sandi yang terdaftar oleh Administrator.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="nama@kantah.com"
                    className="pl-9"
                    {...loginForm.register('email')}
                  />
                </div>
                {loginForm.formState.errors.email && (
                  <p className="text-xs text-red-600">{loginForm.formState.errors.email.message}</p>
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
