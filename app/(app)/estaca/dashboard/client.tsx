"use client";
import { MaterialSymbol, UnitIcon, Card } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { DashboardService } from '@/lib/services/dashboard';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { useEffect, useState } from 'react';

import { Policies } from '@/lib/auth/permissions';

import Link from 'next/link';

export default function EstacaDashboardClient() {
  const { user } = useAuth();
  const { stake } = useStakeScope();
  const [data, setData] = useState<any>(null);

  const dbTick = useDbSubscribe();

  useEffect(() => {
    if (Policies.canViewStakeReports(user)) {
      const dashboardData = DashboardService.getStakeDashboardData(stake.id);
      setData(dashboardData);
    }
  }, [user, stake.id, dbTick]);

  if (!data) return null;

  return (
    <div className="space-y-6">
      
      <Card className="p-6 relative overflow-hidden bg-gradient-to-br from-surface to-surface-container-lowest border border-surface-border">
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-secondary/5 rounded-full blur-2xl pointer-events-none"></div>
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 className="text-xs font-bold text-outline uppercase tracking-wider mb-1">Média da Estaca</h2>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-bold text-secondary">{data.stakeAverage}</span>
              <span className="text-on-surface-variant text-sm">pessoas/unidade</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-secondary-fixed rounded-xl flex items-center justify-center text-on-secondary-fixed">
            <MaterialSymbol name="trending_up" size={20} />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 flex flex-col justify-between border border-surface-border">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="text-xs font-bold text-outline uppercase tracking-wider mb-1">
                {data.referenceDate ? `Total em ${data.referenceDate.split('-').reverse().join('/')}` : 'Total Último Domingo'}
              </h3>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold text-on-surface">{data.totalReferenceDate}</p>
                {data.isIncomplete && (
                  <span className="text-xs font-bold text-error bg-error-container text-on-error-container px-2 py-0.5 rounded-full">
                    Incompleto
                  </span>
                )}
              </div>
            </div>
            <div className="w-10 h-10 bg-primary-fixed rounded-full flex items-center justify-center text-on-primary-fixed shrink-0">
              <MaterialSymbol name="calendar_month" size={20} />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-surface-border flex justify-between items-center text-xs">
            <span className="text-on-surface-variant font-medium">
              {data.registeredUnitsCount} de {data.unitStats.length} unidades registradas
            </span>
            {data.pendingUnitsCount > 0 && (
              <span className="text-error font-bold">{data.pendingUnitsCount} pendente{data.pendingUnitsCount > 1 ? 's' : ''}</span>
            )}
          </div>
        </Card>
        
        <Card className="p-5 flex items-center justify-between border border-surface-border">
          <div>
            <h3 className="text-xs font-bold text-outline uppercase tracking-wider mb-1">Unidades Ativas</h3>
            <p className="text-2xl font-bold text-on-surface">{data.unitStats.length}</p>
          </div>
          <div className="w-10 h-10 bg-surface-container-highest rounded-full flex items-center justify-center text-on-surface">
            <UnitIcon size={20} />
          </div>
        </Card>
      </div>

      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-on-surface">Desempenho por Unidade</h3>
          <Link href="/estaca/unidades" className="text-sm font-semibold text-secondary hover:underline">Ver todas</Link>
        </div>
        
        <div className="space-y-3">
          {data.unitStats.slice(0, 5).map((stat: any) => (
            <Card key={stat.unitId} className="p-4 flex items-center justify-between border border-surface-border hover:bg-surface-container-low transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-surface-container-highest rounded-full flex items-center justify-center text-on-surface shrink-0">
                  <UnitIcon size={18} />
                </div>
                <div>
                  <h4 className="font-semibold text-on-surface">{stat.name}</h4>
                  <p className="text-xs text-on-surface-variant">Média Mensal: {stat.monthlyAverage}</p>
                </div>
              </div>
              <div className="text-right">
                {stat.isRegistered ? (
                  <>
                    <p className="text-sm font-bold text-primary">{stat.referenceTotal}</p>
                    <p className="text-[10px] text-outline uppercase">Frequência</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-error">Pendente</p>
                    <p className="text-[10px] text-outline uppercase">Sem registro</p>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      </div>

    </div>
  );
}
