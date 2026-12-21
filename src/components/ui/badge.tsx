import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/format';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-brand-navy text-white',
        gold: 'border-brand-gold-dark/30 bg-brand-gold/20 text-brand-navy-dark',
        success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        warning: 'border-amber-200 bg-amber-50 text-amber-700',
        danger: 'border-red-200 bg-red-50 text-red-700',
        info: 'border-sky-200 bg-sky-50 text-sky-700',
        secondary: 'border-slate-200 bg-slate-100 text-slate-700',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function getStatusBadgeVariant(status: string): VariantProps<typeof badgeVariants>['variant'] {
  switch (status) {
    case 'Tersedia':
    case 'Selesai':
    case 'Disetujui':
    case 'Dikembalikan':
    case 'Baik':
      return 'success';
    case 'Dipinjam':
    case 'Menunggu Penyerahan':
      return 'info';
    case 'Diajukan':
    case 'Menunggu Persetujuan':
    case 'Dalam Pemeriksaan':
    case 'Rusak Ringan':
      return 'warning';
    case 'Ditolak':
    case 'Tidak Tersedia':
    case 'Rusak Berat':
    case 'Tidak Lengkap':
    case 'Bermasalah':
      return 'danger';
    case 'Dibatalkan':
    case 'Arsip Nonaktif':
    default:
      return 'secondary';
  }
}
