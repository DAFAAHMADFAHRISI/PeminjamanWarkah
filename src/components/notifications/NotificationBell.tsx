import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, ExternalLink } from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import type { NotificationItem } from '@/types/database';
import { formatDateTime, cn } from '@/utils/format';

function getNotificationTarget(n: NotificationItem): string {
  const refQuery = n.reference_id ? `?highlight=${n.reference_id}` : '';
  switch (n.reference_type) {
    case 'loan_request':
      return `/loans/requests${refQuery}`;
    case 'loan_transaction':
      return `/loans/transactions${refQuery}`;
    case 'document_return':
      return `/loans/returns${refQuery}`;
    case 'document':
      return `/documents/search${refQuery}`;
    default:
      return '/dashboard';
  }
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

  const handleNotificationClick = (n: NotificationItem) => {
    if (!n.is_read) {
      markAsRead(n.id);
    }
    setOpen(false);
    navigate(getNotificationTarget(n));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-brand-navy"
        aria-label="Notifikasi"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-gold px-1 text-[10px] font-bold text-brand-navy-dark shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">Notifikasi</h4>
                <p className="text-xs text-slate-500">{unreadCount} belum dibaca</p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllAsRead()}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-navy hover:bg-slate-100"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Tandai semua
                </button>
              )}
            </div>

            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-500">
                  Belum ada notifikasi.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => handleNotificationClick(n)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handleNotificationClick(n);
                    }}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors',
                      !n.is_read ? 'bg-sky-50/60 hover:bg-sky-100/60' : 'bg-white hover:bg-slate-50'
                    )}
                  >
                    <div
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        n.is_read ? 'bg-slate-300' : 'bg-brand-gold-dark'
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                      <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(n.created_at)}</p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          markAsRead(n.id);
                        }}
                        title="Tandai sudah dibaca"
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-brand-navy"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
