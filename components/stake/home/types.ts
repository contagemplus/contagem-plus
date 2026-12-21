import type {
  StakeHomeAlertBucket,
  StakeUnitMetricCount,
} from '@/lib/services/stake-home';

export type ActiveDetailSheet =
  | {
      kind: 'alert';
      title: string;
      subtitle: string;
      emptyMessage: string;
      bucket: StakeHomeAlertBucket;
    }
  | {
      kind: 'radar';
      title: string;
      subtitle: string;
      emptyMessage: string;
      unitSuffix: string;
      items: StakeUnitMetricCount[];
      ctaHref: string;
      ctaLabel: string;
    }
  | {
      kind: 'missionary';
      title: string;
      subtitle: string;
      items: Array<{ unitId: string; unitName: string; statusLabel: string }>;
    }
  | null;
