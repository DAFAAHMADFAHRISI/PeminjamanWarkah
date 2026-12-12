import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  Archive,
  BarChart3,
  ClipboardCheck,
  FilePlus2,
  FileSearch,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  RotateCcw,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { cn } from '@/utils/format';
import type { UserRole } from '@/types/database';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['admin', 'petugas', 'pegawai'] },
  { label: 'Cari Dokumen', to: '/documents/search', icon: FileSearch, roles: ['admin', 'petugas', 'pegawai'] },
  { label: 'Manajemen Dokumen', to: '/documents', icon: FolderKanban, roles: ['admin', 'petugas'] },
  { label: 'Ajukan Peminjaman', to: '/loans/request', icon: FilePlus2, roles: ['pegawai', 'petugas', 'admin'] },
  { label: 'Daftar Pengajuan', to: '/loans/requests', icon: ClipboardCheck, roles: ['admin', 'petugas', 'pegawai'] },
  { label: 'Penyerahan & Peminjaman', to: '/loans/transactions', icon: Archive, roles: ['admin', 'petugas', 'pegawai'] },
  { label: 'Pengembalian Arsip', to: '/loans/returns', icon: RotateCcw, roles: ['admin', 'petugas'] },
  { label: 'Laporan & Riwayat', to: '/reports', icon: BarChart3, roles: ['admin', 'petugas'] },
  { label: 'Manajemen Pengguna', to: '/admin/users', icon: Users, roles: ['admin'] },
  { label: 'Master Wilayah', to: '/admin/wilayah', icon: MapPin, roles: ['admin'] },
  { label: 'Log Aktivitas', to: '/admin/logs', icon: Activity, roles: ['admin'] },
  { label: 'Pengaturan', to: '/admin/settings', icon: Settings, roles: ['admin'] },
];

export function AppLayout() {
  const { profile, role, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const navigate = useNavigate();

  const effectiveRole: UserRole = role ?? 'pegawai';
  const filteredNav = NAV_ITEMS.filter((item) => item.roles.includes(effectiveRole));

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickSearch.trim()) {
      navigate(`/documents/search?q=${encodeURIComponent(quickSearch.trim())}`);
    } else {
      navigate('/documents/search');
    }
  };

  const roleLabel =
    role === 'admin' ? 'Administrator' : role === 'petugas' ? 'Petugas Arsip' : 'Pegawai';

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-brand-navy text-white">
      {/* Brand Header */}
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <img
          src="/logo-bpn.jpg"
          alt="Logo Kantor Pertanahan Kabupaten Sampang"
          className="h-10 w-10 shrink-0 rounded-full border border-brand-gold/60 bg-white object-cover shadow-sm"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-wide text-white">Peminjaman</p>
          <p className="truncate text-[11px] text-sky-200/80">Kantah Kab. Sampang</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {filteredNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/documents'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                  isActive
                    ? 'bg-brand-gold text-brand-navy-dark font-semibold shadow-sm'
                    : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Footer User Card */}
      <div className="border-t border-white/10 p-4">
        <div className="rounded-lg bg-brand-navy-dark/70 p-3">
          <p className="truncate text-xs font-semibold text-white">{profile?.full_name ?? 'Pengguna'}</p>
          <p className="truncate text-[11px] text-brand-gold">{roleLabel}</p>
          <button
            type="button"
            onClick={() => signOut()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-white/80 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b-2 border-brand-gold bg-white/95 px-4 backdrop-blur-sm sm:px-6 shadow-xs">
          <div className="flex items-center gap-3 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleQuickSearch} className="relative w-full max-w-md hidden sm:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Cari No. SU, BT, GU, PBT, No. Hak, atau Desa..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-1 focus:ring-brand-navy"
              />
            </form>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <Link
              to="/profile"
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 transition-colors hover:bg-slate-50"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-brand-gold">
                {(profile?.full_name ?? 'U').charAt(0).toUpperCase()}
              </div>
              <div className="hidden text-left md:block">
                <p className="text-xs font-semibold text-slate-800 leading-tight">
                  {profile?.full_name ?? 'Pengguna'}
                </p>
                <p className="text-[11px] text-slate-500 leading-tight">{roleLabel}</p>
              </div>
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="mx-auto max-w-7xl"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
