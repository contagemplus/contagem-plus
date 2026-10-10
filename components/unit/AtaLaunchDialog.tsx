"use client";

import React from 'react';
import { AppDialog, MaterialSymbol, WardIcon } from '@/components/design-system';
import { UnitGroup } from '@/lib/types';

interface AtaLaunchDialogProps {
  isOpen: boolean;
  onClose: () => void;
  unitName: string;
  groups: UnitGroup[];
  onSelect: (groupId?: string) => void;
}

export function AtaLaunchDialog({
  isOpen,
  onClose,
  unitName,
  groups,
  onSelect,
}: AtaLaunchDialogProps) {
  return (
    <AppDialog
      isOpen={isOpen}
      onClose={onClose}
      title="Registrar Ata Sacramental"
    >
      <div className="space-y-4">
        <p className="typography-body text-on-surface-variant text-sm">
          Selecione qual reunião você deseja criar ou planejar a ata sacramental:
        </p>

        <div className="flex flex-col gap-2.5 pt-1">
          {/* Reunião Principal */}
          <button
            type="button"
            onClick={() => {
              onSelect(undefined);
              onClose();
            }}
            className="w-full flex items-center justify-between p-3.5 rounded-xl border border-surface-border bg-surface hover:bg-surface-container-low transition-colors text-left group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-primary-fixed text-on-primary-fixed shrink-0 group-hover:scale-105 transition-transform">
                <WardIcon size={20} />
              </div>
              <div className="min-w-0 flex flex-col">
                <span className="font-semibold text-on-surface text-base truncate">
                  {unitName}
                </span>
                <span className="text-xs text-on-surface-variant">
                  Reunião Principal da Unidade
                </span>
              </div>
            </div>
            <MaterialSymbol
              name="chevron_right"
              size={20}
              className="text-on-surface-variant group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 ml-2"
            />
          </button>

          {/* Grupos Vinculados */}
          {groups.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => {
                onSelect(group.id);
                onClose();
              }}
              className="w-full flex items-center justify-between p-3.5 rounded-xl border border-surface-border bg-surface hover:bg-surface-container-low transition-colors text-left group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-primary-fixed text-on-primary-fixed shrink-0 group-hover:scale-105 transition-transform">
                  <MaterialSymbol name="groups" size={20} />
                </div>
                <div className="min-w-0 flex flex-col">
                  <span className="font-semibold text-on-surface text-base truncate">
                    {group.name}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    Grupo Vinculado
                  </span>
                </div>
              </div>
              <MaterialSymbol
                name="chevron_right"
                size={20}
                className="text-on-surface-variant group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 ml-2"
              />
            </button>
          ))}
        </div>
      </div>
    </AppDialog>
  );
}
