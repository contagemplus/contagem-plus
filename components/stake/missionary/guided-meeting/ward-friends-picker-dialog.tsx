'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AppBottomSheet,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
} from '@/components/design-system';
import type { MemberWardFriend } from '@/lib/types';

export interface WardFriendCandidate {
  id: string;
  fullName: string;
  organization?: string;
}

export interface WardFriendsPickerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  personId: string;
  personName: string;
  selectedFriends: MemberWardFriend[];
  wardMembers: WardFriendCandidate[];
  onSave: (friends: MemberWardFriend[]) => void;
}

function normalizeSearchText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Popup multi-seleção para vincular membros da ala com amizade ativa junto à pessoa acompanhada.
 */
export function WardFriendsPickerDialog({
  isOpen,
  onClose,
  personId,
  personName,
  selectedFriends,
  wardMembers,
  onSave,
}: WardFriendsPickerDialogProps) {
  const [draftSelected, setDraftSelected] = useState<MemberWardFriend[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDraftSelected(
        selectedFriends
          .filter(f => f && f.name && f.name.trim())
          .map(f => ({ memberId: f.memberId, name: f.name.trim() }))
      );
      setSearchQuery('');
    }
  }, [isOpen, selectedFriends]);

  const normalizedQuery = normalizeSearchText(searchQuery);

  const availableMembers = useMemo(() => {
    return wardMembers
      .filter(m => m.id !== personId)
      .filter(m => {
        if (!normalizedQuery) return true;
        return (
          normalizeSearchText(m.fullName).includes(normalizedQuery) ||
          normalizeSearchText(m.organization || '').includes(normalizedQuery)
        );
      })
      .slice(0, 60);
  }, [wardMembers, personId, normalizedQuery]);

  const isSelected = (candidate: WardFriendCandidate) => {
    const normName = normalizeSearchText(candidate.fullName);
    return draftSelected.some(
      f =>
        (candidate.id && f.memberId === candidate.id) ||
        normalizeSearchText(f.name) === normName
    );
  };

  const toggleMember = (candidate: WardFriendCandidate) => {
    const normName = normalizeSearchText(candidate.fullName);
    setDraftSelected(prev => {
      const exists = prev.some(
        f =>
          (candidate.id && f.memberId === candidate.id) ||
          normalizeSearchText(f.name) === normName
      );
      if (exists) {
        return prev.filter(
          f =>
            !(
              (candidate.id && f.memberId === candidate.id) ||
              normalizeSearchText(f.name) === normName
            )
        );
      }
      return [...prev, { memberId: candidate.id, name: candidate.fullName }];
    });
  };

  const removeSelected = (friend: MemberWardFriend) => {
    const normName = normalizeSearchText(friend.name);
    setDraftSelected(prev =>
      prev.filter(
        f =>
          !(
            (friend.memberId && f.memberId === friend.memberId) ||
            normalizeSearchText(f.name) === normName
          )
      )
    );
  };

  const canAddCustom =
    searchQuery.trim().length >= 3 &&
    !draftSelected.some(f => normalizeSearchText(f.name) === normalizedQuery) &&
    !wardMembers.some(m => normalizeSearchText(m.fullName) === normalizedQuery);

  const handleAddCustom = () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setDraftSelected(prev => [...prev, { name: trimmed }]);
    setSearchQuery('');
  };

  const handleConfirm = () => {
    onSave(draftSelected);
    onClose();
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Amizades ativas na ala"
      subtitle={`Membros próximos de ${personName}`}
      actions={
        <div className="w-full flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <SecondaryButton
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] justify-center"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            onClick={handleConfirm}
            iconLeft="check"
            className="w-full sm:w-auto min-h-[44px] justify-center"
          >
            Salvar amizades ({draftSelected.length})
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        <p className="text-xs text-on-surface-variant leading-relaxed">
          Selecione os membros que mantêm amizade próxima com{' '}
          <strong className="text-on-surface">{personName}</strong> para facilitar o contato da liderança no futuro.
        </p>

        {/* Selecionados atuais */}
        {draftSelected.length > 0 && (
          <div className="p-3 rounded-xl bg-primary-container/50 border border-primary/25 space-y-2">
            <span className="text-xs font-bold text-on-primary-container block">
              Selecionados ({draftSelected.length}):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {draftSelected.map((friend, idx) => (
                <button
                  key={friend.memberId || `${friend.name}-${idx}`}
                  type="button"
                  onClick={() => removeSelected(friend)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-full bg-surface text-on-surface border border-primary/30 text-xs font-semibold hover:bg-error-container hover:text-on-error-container hover:border-error-border transition cursor-pointer"
                  title={`Remover ${friend.name}`}
                >
                  <span>{friend.name}</span>
                  <MaterialSymbol name="close" size={14} className="shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Pesquisa de membros da ala */}
        <div className="relative">
          <Input
            label="Pesquisar membros da ala"
            placeholder="Digite o nome de um membro..."
            iconLeft="search"
            iconRight={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar pesquisa"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors leading-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <MaterialSymbol name="close" size={18} className="leading-none" />
                </button>
              ) : undefined
            }
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Lista multi-seleção no fluxo único do sheet (sem barra de rolagem interna duplicada) */}
        <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest divide-y divide-outline-variant/20">
          {canAddCustom && (
            <button
              type="button"
              onClick={handleAddCustom}
              className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center gap-2.5 text-left bg-primary-container/40 hover:bg-primary-container text-on-primary-container text-xs font-bold cursor-pointer"
            >
              <MaterialSymbol name="person_add" size={18} className="shrink-0" />
              <span>Adicionar &ldquo;{searchQuery.trim()}&rdquo; como amizade</span>
            </button>
          )}

          {availableMembers.length > 0 ? (
            availableMembers.map(member => {
              const checked = isSelected(member);
              return (
                <button
                  key={member.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleMember(member)}
                  className={`w-full px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-2.5 text-left transition cursor-pointer ${
                    checked
                      ? 'bg-primary-container/45 text-on-primary-container'
                      : 'hover:bg-surface-container-low text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MaterialSymbol
                      name={checked ? 'check_box' : 'check_box_outline_blank'}
                      size={20}
                      className={checked ? 'text-primary shrink-0' : 'text-on-surface-variant shrink-0'}
                    />
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-semibold block truncate">
                        {member.fullName}
                      </span>
                      {member.organization && (
                        <span className="text-xs text-on-surface-variant block truncate">
                          {member.organization}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="p-4 text-center text-xs text-on-surface-variant">
              Nenhum membro encontrado com este filtro.
            </div>
          )}
        </div>
      </div>
    </AppBottomSheet>
  );
}
