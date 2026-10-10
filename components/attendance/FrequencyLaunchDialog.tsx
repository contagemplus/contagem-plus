"use client";

import React from 'react';
import { AppDialog, PrimaryButton, SecondaryButton, MaterialSymbol, WardIcon } from '@/components/design-system';
import { AnimatePresence, motion } from 'motion/react';
import { NewFrequencyAction, MeetingFrequencyOption } from '@/lib/attendance-new-flow';

interface FrequencyLaunchDialogProps {
  actionFlow: NewFrequencyAction | null;
  onClose: () => void;
  onSelectMeeting: (meeting: MeetingFrequencyOption, date: string) => void;
  onEditExisting: (existingId: string, date: string) => void;
  onRegisterPrevious: (prevDate: string, prevAction: 'edit' | 'new', prevId?: string, groupId?: string) => void;
  formatBrDate: (dateStr: string) => string;
}

export function FrequencyLaunchDialog({
  actionFlow,
  onClose,
  onSelectMeeting,
  onEditExisting,
  onRegisterPrevious,
  formatBrDate
}: FrequencyLaunchDialogProps) {
  if (!actionFlow) return null;

  const getDialogTitle = () => {
    switch (actionFlow.type) {
      case 'select-meeting':
        return 'Lançar frequência';
      case 'all-already-exists':
      case 'popup-already-exists':
        return 'Frequência já registrada';
      case 'popup-not-sunday':
        return 'Fora do domingo';
      default:
        return '';
    }
  };

  return (
    <AppDialog
      isOpen={Boolean(actionFlow && actionFlow.type !== 'navigate')}
      onClose={onClose}
      title={getDialogTitle()}
    >
      <AnimatePresence mode="wait">
        {actionFlow.type === 'select-meeting' && (
          <motion.div
            key="select-meeting"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {actionFlow.isFirstSunday && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-primary/10 border border-primary/20 text-xs sm:text-sm text-on-surface">
                <MaterialSymbol name="info" size={18} className="text-primary shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold text-primary block">1º Domingo do Mês (Reunião Conjunta):</span>
                  <span className="text-on-surface-variant">
                    No primeiro domingo, os grupos vinculados participam da reunião sacramental junto com a unidade principal (Ala/Ramo). A frequência deste domingo deve ser registrada na reunião principal.
                  </span>
                </div>
              </div>
            )}

            <p className="typography-body text-on-surface-variant text-sm">
              {actionFlow.isNotSunday
                ? `Só é possível lançar frequência aos domingos. Selecione qual reunião do domingo passado (${formatBrDate(actionFlow.date)}) você deseja registrar:`
                : 'Selecione qual frequência você deseja lançar:'}
            </p>

            <div className="flex flex-col gap-2.5 pt-1">
              {actionFlow.pendingMeetings.map((meeting) => (
                <button
                  key={meeting.groupId || 'main'}
                  type="button"
                  onClick={() => onSelectMeeting(meeting, actionFlow.date)}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-surface-border bg-surface hover:bg-surface-container-low transition-colors text-left group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-primary-fixed text-on-primary-fixed shrink-0 group-hover:scale-105 transition-transform">
                      {meeting.isMain ? (
                        <WardIcon size={20} />
                      ) : (
                        <MaterialSymbol name="groups" size={20} />
                      )}
                    </div>
                    <div className="min-w-0 flex flex-col">
                      <span className="font-semibold text-on-surface text-base truncate">
                        {meeting.name}
                      </span>
                      <span className="text-xs text-on-surface-variant">
                        {meeting.firstSundayNotice || (meeting.isMain ? 'Reunião Principal da Unidade' : 'Grupo Vinculado')}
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
          </motion.div>
        )}

        {actionFlow.type === 'all-already-exists' && (
          <motion.div
            key="all-already-exists"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <p className="typography-body text-on-surface-variant text-sm">
              {actionFlow.isNotSunday
                ? `Todas as frequências do domingo passado (${formatBrDate(actionFlow.date)}) já foram registradas.`
                : 'Todas as frequências deste domingo já foram registradas.'}
            </p>

            <div className="flex flex-col gap-2 pt-1">
              {actionFlow.allMeetings.map((meeting) => (
                <SecondaryButton
                  key={meeting.groupId || 'main'}
                  className="w-full justify-center"
                  onClick={() => {
                    if (meeting.existingId) {
                      onEditExisting(meeting.existingId, actionFlow.date);
                    }
                  }}
                >
                  Editar frequência: {meeting.name}
                </SecondaryButton>
              ))}
            </div>
          </motion.div>
        )}

        {actionFlow.type === 'popup-already-exists' && (
          <motion.div
            key="already-exists"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <p className="typography-body text-on-surface-variant">
              Frequência de hoje já registrada.
            </p>
            <div className="flex flex-col gap-3">
              <PrimaryButton
                className="w-full justify-center"
                onClick={() => onEditExisting(actionFlow.existingId, actionFlow.date)}
              >
                Editar frequência de {formatBrDate(actionFlow.date)}
              </PrimaryButton>
            </div>
          </motion.div>
        )}

        {actionFlow.type === 'popup-not-sunday' && (
          <motion.div
            key="not-sunday"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <p className="typography-body text-on-surface-variant text-center">
              Só é possível lançar frequência aos domingos.
            </p>
            <div className="flex flex-col gap-3">
              <PrimaryButton
                className="w-full justify-center"
                onClick={() => onRegisterPrevious(actionFlow.prevDate, actionFlow.prevAction, actionFlow.prevId, actionFlow.groupId)}
              >
                {actionFlow.prevAction === 'edit'
                  ? `Alterar frequência de ${formatBrDate(actionFlow.prevDate)}`
                  : 'Deseja registrar o domingo passado?'}
              </PrimaryButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppDialog>
  );
}
