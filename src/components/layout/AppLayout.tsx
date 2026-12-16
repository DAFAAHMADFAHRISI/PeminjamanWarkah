import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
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
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useLoanCart } from '@/hooks/useLoanCart';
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
  const { items } = useLoanCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const effectiveRole: UserRole = role ?? 'pegawai';
  const filteredNav = NAV_ITEMS.filter((item) => item.roles.includes(effectiveRole));

  const roleLabel =
    role === 'admin' ? 'Administrator' : role === 'petugas' ? 'Petugas Arsip' : 'Pegawai';

  const SidebarContent = ({ isCollapsed = false }: { isCollapsed?: boolean }) => (
    <div className="flex h-full flex-col bg-brand-navy text-white">
      {/* Brand Header */}
      <div
        className={cn(
          'flex items-center border-b border-white/10 py-4',
          isCollapsed ? 'flex-col justify-center gap-3 px-2' : 'justify-between px-4'
        )}
      >
        <div className={cn('flex items-center gap-3 min-w-0', isCollapsed && 'justify-center')}>
          <img
            src="/logo-bpn.png"
            alt="Logo Kantor Pertanahan Kabupaten Sampang"
            className="h-10 w-10 shrink-0 rounded-full border border-brand-gold/60 bg-white object-cover shadow-sm"
          />
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-wide text-white">Peminjaman</p>
              <p className="truncate text-[11px] text-sky-200/80">Kantah Kab. Sampang</p>
            </div>
          )}
        </div>

        {/* Desktop Collapse Toggle */}
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          title={isCollapsed ? 'Perluas Sidebar' : 'Kecilkan Sidebar'}
          className="hidden lg:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sky-200/85 transition-colors hover:bg-white/10 hover:text-white"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-5 w-5" />
          ) : (
            <PanelLeftClose className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className={cn('flex-1 space-y-1.5 overflow-y-auto py-4', isCollapsed ? 'px-2' : 'px-3')}>
        {filteredNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/documents'}
              title={isCollapsed ? item.label : undefined}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex items-center rounded-xl text-sm font-medium transition-all',
                  isCollapsed ? 'justify-center px-2 py-3' : 'gap-3 px-3 py-2.5',
                  isActive
                    ? 'bg-brand-gold text-brand-navy-dark font-semibold shadow-sm'
                    : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              {!isCollapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer User Card */}
      <div className={cn('border-t border-white/10', isCollapsed ? 'p-2' : 'p-4')}>
        {isCollapsed ? (
          <button
            type="button"
            onClick={() => signOut()}
            title="Keluar"
            className="flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 p-2.5 text-white transition-colors hover:bg-white/15"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : (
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
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 transition-all duration-200 lg:block',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent isCollapsed={collapsed} />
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
            <SidebarContent isCollapsed={false} />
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

            {/* <form onSubmit={handleQuickSearch} className="relative w-full max-w-md hidden sm:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Cari No. SU, BT, GU, PBT, No. Hak, atau Desa..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-1 focus:ring-brand-navy"
              />
            </form> */}
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <NavLink
              to="/loans/cart"
              title="Keranjang Peminjaman"
              aria-label={`Keranjang Peminjaman, ${items.length} surat`}
              className={({ isActive }) => cn(
                'relative grid h-10 w-10 place-items-center rounded-lg border text-brand-navy transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy',
                isActive ? 'border-sky-200 bg-sky-50' : 'border-slate-200 bg-white'
              )}
            >
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              {items.length > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full border border-white bg-brand-gold px-1 text-[10px] font-bold">{items.length > 99 ? '99+' : items.length}</span>}
            </NavLink>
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
