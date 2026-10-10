'use client';
import React from 'react';

import { Card, MaterialSymbol } from '@/components/design-system';
import { useStakeScope } from './stake-scope-provider';

interface StakeSectionProps {
  title: 'SUMO' | 'GESTÃO' | 'DADOS';
  icon: string;
  introduction: string;
  nextContent: string;
}

export function StakeSection({ title, icon, introduction, nextContent }: StakeSectionProps) {
  const { stake } = useStakeScope();
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm font-medium text-primary">{stake.name}</p>
        <h1 className="text-2xl font-bold text-on-surface">{title}</h1>
        <p className="text-sm text-on-surface-variant">{introduction}</p>
      </header>
      <Card className="flex flex-col items-center gap-3 p-8 text-center border border-outline-variant/30">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-primary">
          <MaterialSymbol name={icon} size={28} />
        </div>
        <p className="max-w-md text-sm text-on-surface-variant">{nextContent}</p>
      </Card>
    </div>
  );
}
