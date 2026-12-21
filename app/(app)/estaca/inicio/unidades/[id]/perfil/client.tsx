'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  CategoryChip,
  ContactActionButton,
  CopyFeedbackButton,
  MaterialSymbol,
  RouteLoadingView,
  StatusChip,
  UnitIcon,
} from '@/components/design-system';
import { WhatsAppIcon } from '@/components/design-system/icons/WhatsAppIcon';
import { BrandIcon } from '@/components/BrandIcon';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  getStakeUnitProfileOverview,
  type StakeUnitLeadershipOfficer,
} from '@/lib/services/stake-home';
import { detectPlatform } from '@/lib/utils/platform-detector';
import { getSumoRoleDisplayTitle } from '@/lib/utils/unit-labels';

function renderOfficerRow(officer: StakeUnitLeadershipOfficer, idx: number, displayTitle?: string) {
  return (
    <div
      key={`${officer.title}_${idx}`}
      className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 flex items-center justify-between gap-3"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <span className="text-xs font-semibold text-management uppercase tracking-wider block">
          {displayTitle || officer.title}
        </span>
        {officer.isOpen ? (
          <div className="pt-0.5">
            <StatusChip label="Chamado em Aberto" variant="neutral" />
          </div>
        ) : (
          <p className="font-semibold text-sm text-on-surface break-words">{officer.name}</p>
        )}
        {officer.designation && (
          <div className="pt-0.5">
            <CategoryChip label={officer.designation} icon="assignment_ind" />
          </div>
        )}
      </div>
      {!officer.isOpen && officer.phone && (
        <div className="shrink-0">
          <ContactActionButton phone={officer.phone} />
        </div>
      )}
    </div>
  );
}

export default function StakeUnitProfileDetailClient({ unitId }: { unitId: string }) {
  const { stake } = useStakeScope();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { overview, error } = useMemo(() => {
    void dbTick;
    if (!mounted || !unitId) {
      return { overview: null, error: null };
    }
    try {
      const data = getStakeUnitProfileOverview(unitId, {
        stakeId: stake?.id,
      });
      return { overview: data, error: null };
    } catch (err) {
      return {
        overview: null,
        error: err instanceof Error ? err.message : 'Não foi possível carregar o perfil da unidade.',
      };
    }
  }, [mounted, unitId, stake?.id, dbTick]);

  if (!mounted) {
    return (
      <div className="w-full max-w-5xl mx-auto pb-8">
        <RouteLoadingView variant="detail" title="Carregando perfil da unidade..." />
      </div>
    );
  }

  // Tratamento de isolamento ou unidade inexistente
  if (error || !overview) {
    return (
      <div className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto">
        <BackButton href="/estaca/inicio" id="btn-back-error" label="Voltar para o Início da Estaca" />

        <Card className="p-6 sm:p-8 border-warning-border bg-warning-container/40 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center mx-auto">
            <MaterialSymbol name="info" size={28} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-on-surface">
              Visão não disponível
            </h2>
            <p className="text-sm text-on-surface-variant max-w-md mx-auto mt-1">
              {error || 'A unidade solicitada não foi encontrada ou não pertence à sua Estaca.'}
            </p>
          </div>
          <div>
            <Link
              href="/estaca/inicio"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-management text-on-primary text-sm font-medium hover:bg-management/90 transition-colors"
            >
              <MaterialSymbol name="home" size={18} />
              <span>Retornar ao Início</span>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const { unit, profile, leadership, groups } = overview;
  const sacramentPlatform = detectPlatform(profile?.sacramentMeeting?.onlineUrl);
  const hasMissionaryCoord = Boolean(
    profile?.missionaryCoordination &&
      (profile.missionaryCoordination.dayOfWeek ||
        profile.missionaryCoordination.time ||
        profile.missionaryCoordination.location ||
        profile.missionaryCoordination.onlineUrl)
  );
  const otherMeetings = profile?.otherMeetings || [];
  const hasMainPresidency = Boolean(
    leadership.leader || leadership.firstCounselor || leadership.secondCounselor
  );

  return (
    <div className="flex flex-col pb-8 gap-5 sm:gap-6 w-full max-w-5xl mx-auto" id="unit-profile-view">
      {/* Navegação Superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackButton href="/estaca/inicio" id="btn-back-to-home" label="Voltar para o Início da Estaca" />

        {/* Abas Administrativas de Navegação da Unidade */}
        <div className="inline-flex p-1 bg-surface-container rounded-full border border-outline-variant/40 text-xs sm:text-sm font-medium">
          <Link
            href={`/estaca/inicio/unidades/${unit.id}`}
            id="tab-unit-attendance"
            className="inline-flex items-center min-h-[44px] px-4 rounded-full text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Frequência
          </Link>
          <span
            id="tab-unit-profile"
            className="inline-flex items-center min-h-[44px] px-4 rounded-full bg-surface text-management font-bold shadow-xs border border-outline-variant/20"
          >
            Perfil da Unidade
          </span>
        </div>
      </div>

      {/* CABEÇALHO DA UNIDADE */}
      <header
        id="unit-profile-header"
        className="rounded-2xl bg-surface border border-outline-variant/40 p-5 sm:p-6 shadow-sm"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
            <UnitIcon size={24} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-on-surface break-words">
                {unit.name}
              </h1>
              <StatusChip label={unit.typeLabel} variant="info" />
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Visão administrativa de perfil &bull; {stake?.name || 'Estaca Contagem'}
            </p>
          </div>
        </div>
      </header>

      {/* INFORMAÇÕES PRINCIPAIS: Endereço completo e Horário sacramental */}
      <section id="section-main-info" className="space-y-3.5">
        <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="info" size={18} />
          </span>
          <span>Informações principais</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card: Endereço completo com ação Abrir no mapa */}
          <Card className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="location_on" size={20} />
                </span>
                <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                  Endereço completo
                </h3>
              </div>
              <p className="text-sm text-on-surface leading-relaxed">
                {profile?.address || 'Endereço não informado'}
              </p>
            </div>

            {profile?.mapUrl && (
              <div className="pt-1">
                <a
                  href={profile.mapUrl}
                  id="btn-open-map"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-management text-on-primary text-xs sm:text-sm font-medium hover:bg-management/90 transition-colors shadow-xs"
                >
                  <MaterialSymbol name="map" size={18} />
                  <span>Abrir no mapa</span>
                  <MaterialSymbol name="open_in_new" size={14} className="opacity-80" />
                </a>
              </div>
            )}
          </Card>

          {/* Card: Horário da reunião sacramental */}
          <Card className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="schedule" size={20} />
                </span>
                <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                  Reunião Sacramental
                </h3>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs text-on-surface-variant font-medium">Dia e Horário:</p>
                <div className="inline-flex items-center gap-2 p-3 rounded-xl bg-surface-container-low border border-outline-variant/30">
                  <span className="font-bold text-base sm:text-lg text-on-surface">
                    {profile?.sacramentMeeting.dayOfWeek || 'Domingo'}
                  </span>
                  <span className="text-on-surface-variant">&bull;</span>
                  <span className="font-extrabold text-base sm:text-lg text-management">
                    {profile?.sacramentMeeting.time || 'Horário não informado'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {profile?.sacramentMeeting.location && (
                <p className="text-xs text-on-surface-variant">
                  Local: {profile.sacramentMeeting.location}
                </p>
              )}
              {sacramentPlatform.isValidUrl && sacramentPlatform.normalizedUrl && (
                <div className="flex items-center gap-2 flex-wrap">
                  <a
                    href={sacramentPlatform.normalizedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs sm:text-sm font-medium transition-colors"
                  >
                    {sacramentPlatform.iconType === 'brand' && sacramentPlatform.brandName ? (
                      <BrandIcon
                        name={sacramentPlatform.brandName}
                        size={18}
                        color={sacramentPlatform.brandColor}
                      />
                    ) : (
                      <MaterialSymbol
                        name={sacramentPlatform.iconName || 'videocam'}
                        size={18}
                        className="text-on-surface-variant"
                      />
                    )}
                    <span>{sacramentPlatform.actionLabel}</span>
                  </a>
                  <CopyFeedbackButton
                    value={sacramentPlatform.normalizedUrl}
                    ariaLabel="Copiar link da reunião sacramental"
                    className="rounded-full min-h-[44px] min-w-[44px] bg-surface-container-high hover:bg-surface-container-highest"
                  />
                </div>
              )}
            </div>
          </Card>
        </div>
      </section>

      {/* CONTATOS E LINKS: WhatsApp, Instagram, YouTube, Zoom, Meet, Teams, Calendário */}
      <section id="section-contact-links" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="link" size={18} />
            </span>
            <span>Contatos e links</span>
          </h2>
          <span className="text-xs text-on-surface-variant">
            Apenas canais cadastrados
          </span>
        </div>

        {profile?.contactLinks && profile.contactLinks.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {profile.contactLinks.map((link) => {
              const isWhatsApp = link.type === 'whatsapp' || link.brandName === 'whatsapp';
              return (
                <a
                  key={link.type + link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between min-h-[56px] p-3.5 rounded-2xl border border-outline-variant/40 bg-surface hover:bg-surface-container-low/70 transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={
                        isWhatsApp
                          ? 'w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0'
                          : 'w-10 h-10 rounded-full bg-surface-container flex items-center justify-center shrink-0 text-management'
                      }
                    >
                      {isWhatsApp ? (
                        <WhatsAppIcon size={20} />
                      ) : link.brandName ? (
                        <BrandIcon
                          name={link.brandName}
                          size={20}
                          color={link.brandColor || 'currentColor'}
                        />
                      ) : (
                        <MaterialSymbol name={(link.iconName || 'link') as any} size={20} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-on-surface block group-hover:text-management transition-colors">
                        {link.label}
                      </span>
                      <span className="text-xs text-on-surface-variant line-clamp-1 break-all">
                        {link.url}
                      </span>
                    </div>
                  </div>
                  <MaterialSymbol
                    name="open_in_new"
                    size={16}
                    className="text-on-surface-variant opacity-70 group-hover:opacity-100 group-hover:text-management transition-all shrink-0 ml-2"
                  />
                </a>
              );
            })}
          </div>
        ) : (
          <Card className="p-5 text-center text-xs sm:text-sm text-on-surface-variant bg-surface-container-low border-outline-variant/20">
            Nenhum contato ou link cadastrado para esta congregação.
          </Card>
        )}
      </section>

      {/* LIDERANÇA DA UNIDADE */}
      <section id="section-leadership" className="space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="groups" size={18} />
          </span>
          <span>Liderança da Unidade</span>
        </h2>

        {/* Membros do Sumo designados pela Estaca */}
        {leadership.sumoCounselors.length > 0 && (
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="supervisor_account" size={20} />
                </span>
                <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                  Membros do Sumo
                </h3>
              </div>
              <StatusChip label="Sincronizado com a Estaca" variant="info" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {leadership.sumoCounselors.map((officer, idx) =>
                renderOfficerRow(officer, idx, getSumoRoleDisplayTitle(officer.title))
              )}
            </div>
          </Card>
        )}

        {hasMainPresidency ? (
          <div className="space-y-4">
            {/* Presidência / Bispado */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  officer: leadership.leader,
                  fallbackTitle: unit.type === 'ramo' ? 'Presidente do Ramo' : 'Bispo',
                },
                {
                  officer: leadership.firstCounselor,
                  fallbackTitle: 'Primeiro Conselheiro',
                },
                {
                  officer: leadership.secondCounselor,
                  fallbackTitle: 'Segundo Conselheiro',
                },
              ].map(({ officer, fallbackTitle }, idx) => (
                <div
                  key={`${fallbackTitle}_${idx}`}
                  className="p-4 rounded-2xl border border-outline-variant/40 bg-surface flex items-start justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <span className="text-xs font-semibold text-management uppercase tracking-wider block">
                      {officer?.title || fallbackTitle}
                    </span>
                    {officer && !officer.isOpen ? (
                      <p className="font-bold text-sm sm:text-base text-on-surface break-words">
                        {officer.name}
                      </p>
                    ) : (
                      <StatusChip label={officer ? 'Chamado em Aberto' : 'Não informado'} variant="neutral" />
                    )}
                    {officer?.designation && (
                      <div className="pt-0.5">
                        <CategoryChip label={officer.designation} icon="assignment_ind" />
                      </div>
                    )}
                  </div>
                  {officer && !officer.isOpen && officer.phone && (
                    <div className="shrink-0">
                      <ContactActionButton phone={officer.phone} />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Chamados administrativos adicionais (Secretarias) se houver */}
            {leadership.administrativeCallings.length > 0 && (
              <Card className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="badge" size={20} />
                  </span>
                  <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                    Secretarias e Apoio Administrativo
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {leadership.administrativeCallings.map((calling, idx) =>
                    renderOfficerRow(calling, idx)
                  )}
                </div>
              </Card>
            )}

            {/* Quórum de Élderes */}
            {leadership.eldersQuorum.length > 0 && (
              <Card className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="groups" size={20} />
                  </span>
                  <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                    Quórum de Élderes
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {leadership.eldersQuorum.map((officer, idx) =>
                    renderOfficerRow(officer, idx)
                  )}
                </div>
              </Card>
            )}

            {/* Conselho da Ala / Ramo */}
            {leadership.wardCouncil.length > 0 && (
              <Card className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="forum" size={20} />
                  </span>
                  <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                    {unit.type === 'ramo' ? 'Conselho do Ramo' : 'Conselho da Ala'}
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {leadership.wardCouncil.map((officer, idx) =>
                    renderOfficerRow(officer, idx)
                  )}
                </div>
              </Card>
            )}
          </div>
        ) : (
          <Card className="p-5 text-center text-xs sm:text-sm text-on-surface-variant bg-surface-container-low border-outline-variant/20">
            Nenhum chamado de liderança registrado no perfil desta unidade.
          </Card>
        )}
      </section>

      {/* COORDENAÇÃO MISSIONÁRIA E OUTRAS REUNIÕES */}
      {(hasMissionaryCoord || otherMeetings.length > 0) && (
        <section id="section-unit-meetings" className="space-y-3.5">
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="event" size={18} />
            </span>
            <span>Reuniões da unidade</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {hasMissionaryCoord && profile?.missionaryCoordination && (() => {
              const mc = profile.missionaryCoordination;
              const mcPlatform = detectPlatform(mc.onlineUrl);
              return (
                <Card className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name="handshake" size={20} />
                    </span>
                    <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                      Coordenação Missionária
                    </h3>
                  </div>
                  <div className="space-y-1.5 text-xs sm:text-sm text-on-surface-variant">
                    {(mc.dayOfWeek || mc.time) && (
                      <p className="text-on-surface font-medium">
                        {[mc.dayOfWeek, mc.time].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {mc.location && <p>Local: {mc.location}</p>}
                  </div>
                  {mcPlatform.isValidUrl && mcPlatform.normalizedUrl && (
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <a
                        href={mcPlatform.normalizedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs sm:text-sm font-medium transition-colors"
                      >
                        {mcPlatform.iconType === 'brand' && mcPlatform.brandName ? (
                          <BrandIcon
                            name={mcPlatform.brandName}
                            size={18}
                            color={mcPlatform.brandColor}
                          />
                        ) : (
                          <MaterialSymbol
                            name={mcPlatform.iconName || 'videocam'}
                            size={18}
                            className="text-on-surface-variant"
                          />
                        )}
                        <span>{mcPlatform.actionLabel}</span>
                      </a>
                      <CopyFeedbackButton
                        value={mcPlatform.normalizedUrl}
                        ariaLabel="Copiar link da coordenação missionária"
                        className="rounded-full min-h-[44px] min-w-[44px] bg-surface-container-high hover:bg-surface-container-highest"
                      />
                    </div>
                  )}
                </Card>
              );
            })()}

            {otherMeetings.map((meeting) => {
              const meetingPlatform = detectPlatform(meeting.onlineUrl);
              return (
                <Card key={meeting.id} className="p-4 sm:p-5 space-y-3">
                  <div>
                    <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                      {meeting.name}
                    </h3>
                    {meeting.notes && (
                      <p className="text-xs text-on-surface-variant mt-0.5 italic">
                        {meeting.notes}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5 text-xs sm:text-sm text-on-surface-variant">
                    {(meeting.dayOfWeek || meeting.time) && (
                      <p className="text-on-surface font-medium">
                        {[meeting.dayOfWeek, meeting.time].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {meeting.location && <p>Local: {meeting.location}</p>}
                  </div>
                  {meetingPlatform.isValidUrl && meetingPlatform.normalizedUrl && (
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <a
                        href={meetingPlatform.normalizedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs sm:text-sm font-medium transition-colors"
                      >
                        {meetingPlatform.iconType === 'brand' && meetingPlatform.brandName ? (
                          <BrandIcon
                            name={meetingPlatform.brandName}
                            size={18}
                            color={meetingPlatform.brandColor}
                          />
                        ) : (
                          <MaterialSymbol
                            name={meetingPlatform.iconName || 'videocam'}
                            size={18}
                            className="text-on-surface-variant"
                          />
                        )}
                        <span>{meetingPlatform.actionLabel}</span>
                      </a>
                      <CopyFeedbackButton
                        value={meetingPlatform.normalizedUrl}
                        ariaLabel={`Copiar link da reunião ${meeting.name}`}
                        className="rounded-full min-h-[44px] min-w-[44px] bg-surface-container-high hover:bg-surface-container-highest"
                      />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* GRUPOS VINCULADOS: Extensão da unidade */}
      <section id="section-linked-groups">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="groups" size={20} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Grupos vinculados
              </h2>
              <p className="text-xs text-on-surface-variant">
                Reuniões locais que funcionam como extensão desta unidade
              </p>
            </div>
          </div>

          {groups.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {groups.map((grp) => {
                const grpPlatform = detectPlatform(grp.onlineUrl);
                return (
                  <div
                    key={grp.id}
                    className="p-4 rounded-2xl border border-outline-variant/40 bg-surface space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold text-sm sm:text-base text-on-surface break-words">
                        {grp.name}
                      </h3>
                      <StatusChip label={`Extensão da ${unit.typeLabel}`} variant="info" />
                    </div>

                    <div className="space-y-1.5 text-xs text-on-surface-variant">
                      <div className="flex items-center gap-2">
                        <MaterialSymbol name="schedule" size={16} className="text-management shrink-0" />
                        <span>{grp.dayOfWeek}s às {grp.time}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MaterialSymbol name="location_on" size={16} className="text-management shrink-0" />
                        <span className="line-clamp-2">{grp.location}</span>
                      </div>
                    </div>

                    {grpPlatform.isValidUrl && grpPlatform.normalizedUrl && (
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        <a
                          href={grpPlatform.normalizedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-medium transition-colors"
                        >
                          {grpPlatform.iconType === 'brand' && grpPlatform.brandName ? (
                            <BrandIcon
                              name={grpPlatform.brandName}
                              size={16}
                              color={grpPlatform.brandColor}
                            />
                          ) : (
                            <MaterialSymbol
                              name={grpPlatform.iconName || 'videocam'}
                              size={16}
                              className="text-on-surface-variant"
                            />
                          )}
                          <span>{grpPlatform.actionLabel}</span>
                        </a>
                        <CopyFeedbackButton
                          value={grpPlatform.normalizedUrl}
                          ariaLabel={`Copiar link da reunião ${grp.name}`}
                          className="rounded-full min-h-[44px] min-w-[44px] bg-surface-container-high hover:bg-surface-container-highest"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 text-xs sm:text-sm text-on-surface-variant flex items-center gap-2.5">
              <MaterialSymbol name="info" size={18} className="text-management shrink-0" />
              <span>
                Esta unidade não possui grupos vinculados. Todas as reuniões sacramentais são realizadas na congregação principal.
              </span>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
