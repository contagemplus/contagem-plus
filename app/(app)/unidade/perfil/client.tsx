"use client";

import { useAuth } from '@/components/auth-provider';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect } from 'react';
import {
  BackButton,
  Card,
  CategoryChip,
  ContactActionButton,
  CopyFeedbackButton,
  MaterialSymbol,
  RouteLoadingView,
  SectionCard,
  StatusChip,
  UnitIcon,
} from '@/components/design-system';
import { WhatsAppIcon } from '@/components/design-system/icons/WhatsAppIcon';
import { BrandIcon } from '@/components/BrandIcon';
import { db } from '@/lib/storage';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { detectPlatform, normalizeExternalUrl } from '@/lib/utils/platform-detector';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  getLeadershipGroupName,
  getLeadershipPositionTitle,
  getSumoRoleDisplayTitle,
  shouldDisplayLeadershipPosition,
} from '@/lib/utils/unit-labels';
import { ensureMembrosDoSumoGroup, getOrganizationIcon } from '@/lib/services/callings';
import { isMissionaryCoordinationOnlyUser } from '@/lib/services/account-permissions';
import { classifyBrazilPhone } from '@/lib/utils/phone';

function formatRelativeUpdate(updatedAt?: string): string | null {
  if (!updatedAt) return null;
  try {
    return formatDistanceToNow(parseISO(updatedAt), { addSuffix: true, locale: ptBR });
  } catch {
    return null;
  }
}

export function PerfilUnidadeClient() {
  const { user } = useAuth();
  const router = useRouter();
  useDbSubscribe();

  useEffect(() => {
    if (user && user.role !== 'unidade') {
      router.replace('/');
    }
  }, [user, router]);

  if (!user || user.role !== 'unidade' || !user.unitId) {
    return <RouteLoadingView title="Carregando perfil da unidade..." variant="detail" />;
  }

  const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user.stakeId);

  const profile = db.getUnitProfile(user.unitId);
  const unit = db.getUnit(user.unitId);
  const activeGroups = db.getActiveGroupsForUnit(user.unitId);

  if (!profile || !unit) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-on-surface-variant">Perfil da unidade não configurado.</p>
      </div>
    );
  }

  const sacramentPlatform = detectPlatform(profile.sacramentMeeting.onlineUrl);
  const isAla = profile.unitType === 'ala';
  const isGrupo = profile.unitType === 'grupo';
  const unitTypeName = isAla ? 'Ala' : isGrupo ? 'Grupo' : 'Ramo';

  const hasStructuredStreet = Boolean(profile.location.street?.trim());
  const hasLegacyAddress = Boolean(profile.location.addressLine1?.trim() || profile.location.addressLine2?.trim());
  const hasAnyAddress = hasStructuredStreet || hasLegacyAddress || Boolean(profile.location.city?.trim());

  const mapQueryParts = hasStructuredStreet
    ? [
        [profile.location.street, profile.location.number].filter(Boolean).join(', '),
        profile.location.neighborhood,
        profile.location.city,
        profile.location.state,
        profile.location.zipCode,
      ].filter(Boolean)
    : [profile.location.addressLine1, profile.location.addressLine2, profile.location.zipCode].filter(Boolean);

  const explicitMapUrl = normalizeExternalUrl(profile.location.mapUrl);
  const effectiveMapUrl =
    explicitMapUrl ||
    (mapQueryParts.length > 0
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQueryParts.join(', '))}`
      : null);

  const whatsappGroupUrl = normalizeExternalUrl(profile.socialLinks?.whatsappGroup);
  const rawIg = profile.socialLinks?.instagram?.trim();
  const instagramUrl = rawIg
    ? normalizeExternalUrl(
        /^https?:\/\//i.test(rawIg) || rawIg.includes('.')
          ? rawIg
          : `https://instagram.com/${rawIg.replace(/^@/, '')}`
      )
    : null;
  const calendarUrl = normalizeExternalUrl(profile.socialLinks?.calendar);

  const updatedLabel = formatRelativeUpdate(profile.updatedAt);

  // Regras de exibição de liderança:
  // - Membros do Sumo: primeiro card acima do Bispado (UNIDADE e QUÓRUM DE ÉLDERES)
  // - Bispado / Presidência: 3 cargos principais aparecem mesmo se vagos ("Chamado em Aberto")
  // - Quórum de Élderes: Presidente, 1º e 2º Conselheiros aparecem mesmo se vagos; Secretário NÃO aparece se vago.
  // - Secretarias / Conselho da Ala / demais: NÃO aparecem se vagos (apenas se preenchidos).
  // - Grupos vazios são omitidos da visualização.
  const leadershipWithSumo = ensureMembrosDoSumoGroup(profile.leadership || [], user.unitId);

  const getGroupSortOrder = (groupName: string) => {
    const norm = groupName.trim().toLowerCase();
    if (norm === 'membros do sumo' || norm === 'membros do sumo conselho' || norm === 'sumo conselho') return 0;
    if (norm === 'bispado' || norm === 'presidência do ramo' || norm === 'presidencia do ramo') return 1;
    if (norm === 'secretários' || norm === 'secretarios' || norm === 'secretarias' || norm === 'secretaria') return 2;
    if (norm === 'quórum de élderes' || norm === 'quorum de elderes') return 3;
    if (norm === 'conselho da ala' || norm === 'conselho do ramo' || norm === 'conselho do grupo') return 4;
    return 10;
  };

  const visibleLeadershipGroups = leadershipWithSumo
    .map(group => {
      const groupName = group.groupName === 'Obra Missionária' ? 'Conselho da Ala' : group.groupName;
      return {
        ...group,
        groupName,
        positions: (group.positions || []).filter(pos => shouldDisplayLeadershipPosition(group.groupName, pos))
      };
    })
    .filter(group => group.positions.length > 0)
    .sort((a, b) => getGroupSortOrder(a.groupName) - getGroupSortOrder(b.groupName));

  const userAccounts = db.getUserAccounts();
  const unitMembers = db.getMembers(user.unitId);

  return (
    <div className="flex flex-col pb-8 gap-4 w-full max-w-4xl mx-auto">
      {isMissionaryOnly && (
        <div className="pt-1">
          <BackButton
            href="/unidade/membros/missao"
            label="Voltar para a coordenação missionária"
          />
        </div>
      )}
      <div className="flex flex-row items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">Perfil da Unidade</h1>
        {!isMissionaryOnly && (
          <Link
            href="/unidade/perfil/editar"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-medium transition-colors text-primary bg-primary-container/70 rounded-full hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 shrink-0"
          >
            <MaterialSymbol name="edit" size={18} />
            <span>Editar</span>
          </Link>
        )}
      </div>

      {/* Cabeçalho de Identidade da Unidade */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
            <UnitIcon size={24} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold text-on-surface break-words">{unit.name}</h2>
              <StatusChip label={unitTypeName} variant="info" />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-on-surface-variant mt-0.5">
              <span>{profile.parentUnitName || 'Estaca Contagem'}</span>
              {updatedLabel && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span>Atualizado {updatedLabel}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Localização e Reunião Principal */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col gap-5">
          {/* Localização */}
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary shrink-0 mt-0.5">
                <MaterialSymbol name="location_on" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-medium text-on-surface mb-1">Localização</h3>
                {hasAnyAddress ? (
                  <p className="text-sm text-on-surface-variant leading-relaxed break-words">
                    {hasStructuredStreet ? (
                      <>
                        {profile.location.street}{profile.location.number ? `, ${profile.location.number}` : ''}
                        {profile.location.neighborhood ? ` - ${profile.location.neighborhood}` : ''}
                        {(profile.location.city || profile.location.state) && (
                          <>
                            <br />
                            {profile.location.city || ''}{profile.location.state ? ` - ${profile.location.state}` : ''}
                          </>
                        )}
                        {profile.location.complement && <><br />{profile.location.complement}</>}
                      </>
                    ) : (
                      <>
                        {profile.location.addressLine1}
                        {profile.location.addressLine2 && <><br />{profile.location.addressLine2}</>}
                      </>
                    )}
                    {profile.location.zipCode && <><br />CEP: {profile.location.zipCode}</>}
                  </p>
                ) : (
                  <p className="text-sm text-on-surface-variant italic">Endereço não informado</p>
                )}
              </div>
            </div>
            {effectiveMapUrl && (
              <div className="pl-0 sm:pl-[52px]">
                <a
                  href={effectiveMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                >
                  <MaterialSymbol name="map" size={18} className="text-primary" />
                  <span>Abrir no mapa</span>
                </a>
              </div>
            )}
          </div>

          <div className="h-px bg-outline-variant/30 w-full" />

          {/* Reunião Sacramental */}
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary shrink-0 mt-0.5">
                <MaterialSymbol name="event" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-medium text-on-surface mb-1">Reunião Sacramental</h3>
                <p className="text-sm text-on-surface-variant break-words">
                  {profile.sacramentMeeting.dayOfWeek || 'Domingo'} · {profile.sacramentMeeting.time || 'Horário não informado'}
                  {profile.sacramentMeeting.location && ` · ${profile.sacramentMeeting.location}`}
                </p>
              </div>
            </div>
            {sacramentPlatform.isValidUrl && sacramentPlatform.normalizedUrl && (
              <div className="pl-0 sm:pl-[52px] flex items-center gap-2 flex-wrap">
                <a
                  href={sacramentPlatform.normalizedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                >
                  {sacramentPlatform.iconType === 'brand' && sacramentPlatform.brandName ? (
                    <BrandIcon name={sacramentPlatform.brandName} size={18} color={sacramentPlatform.brandColor} />
                  ) : (
                    <MaterialSymbol name={sacramentPlatform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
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
        </div>
      </Card>

      {activeGroups.length > 0 && (
        <SectionCard title="Grupos vinculados">
          <div className="flex flex-col">
            {activeGroups.map((group) => {
              const groupPlatform = detectPlatform(group.onlineUrl);
              return (
                <div
                  key={group.id}
                  className="py-4 border-t border-outline-variant/30 first:border-0 first:pt-0 last:pb-0 flex flex-col gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary shrink-0">
                      <MaterialSymbol name="groups" size={20} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-medium text-on-surface break-words">{group.name}</h4>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-0 sm:pl-[52px]">
                    <div className="flex items-start gap-2">
                      <MaterialSymbol name="location_on" size={18} className="text-on-surface-variant shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Localização</p>
                        <p className="text-sm text-on-surface mt-0.5">
                          {group.location?.trim() || 'Não informada'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MaterialSymbol name="event" size={18} className="text-on-surface-variant shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Reunião</p>
                        <p className="text-sm text-on-surface mt-0.5">
                          {group.dayOfWeek} · {group.time}
                        </p>
                      </div>
                    </div>
                  </div>

                  {groupPlatform.isValidUrl && groupPlatform.normalizedUrl && (
                    <div className="pl-0 sm:pl-[52px] flex items-center gap-2 flex-wrap pt-1">
                      <a
                        href={groupPlatform.normalizedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                      >
                        {groupPlatform.iconType === 'brand' && groupPlatform.brandName ? (
                          <BrandIcon name={groupPlatform.brandName} size={18} color={groupPlatform.brandColor} />
                        ) : (
                          <MaterialSymbol name={groupPlatform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
                        )}
                        <span>{groupPlatform.actionLabel}</span>
                      </a>
                      <CopyFeedbackButton
                        value={groupPlatform.normalizedUrl}
                        ariaLabel={`Copiar link da reunião ${group.name}`}
                        className="rounded-full min-h-[44px] min-w-[44px] bg-surface-container-high hover:bg-surface-container-highest"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* Coordenação Missionária */}
      {profile.missionaryCoordination &&
        (profile.missionaryCoordination.dayOfWeek ||
          profile.missionaryCoordination.time ||
          profile.missionaryCoordination.location ||
          profile.missionaryCoordination.onlineUrl) && (() => {
          const missionPlatform = detectPlatform(profile.missionaryCoordination.onlineUrl);
          return (
            <SectionCard title="Coordenação Missionária">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary shrink-0">
                    <MaterialSymbol name="handshake" size={20} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-medium text-on-surface break-words">Reunião de Coordenação Missionária</h4>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-0 sm:pl-[52px]">
                  {profile.missionaryCoordination.location && (
                    <div className="flex items-start gap-2">
                      <MaterialSymbol name="location_on" size={18} className="text-on-surface-variant shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Localização</p>
                        <p className="text-sm text-on-surface mt-0.5">
                          {profile.missionaryCoordination.location}
                        </p>
                      </div>
                    </div>
                  )}
                  {(profile.missionaryCoordination.dayOfWeek || profile.missionaryCoordination.time) && (
                    <div className="flex items-start gap-2">
                      <MaterialSymbol name="event" size={18} className="text-on-surface-variant shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Reunião</p>
                        <p className="text-sm text-on-surface mt-0.5">
                          {[profile.missionaryCoordination.dayOfWeek, profile.missionaryCoordination.time]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {missionPlatform.isValidUrl && missionPlatform.normalizedUrl && (
                  <div className="pl-0 sm:pl-[52px] flex items-center gap-2 flex-wrap pt-1">
                    <a
                      href={missionPlatform.normalizedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                    >
                      {missionPlatform.iconType === 'brand' && missionPlatform.brandName ? (
                        <BrandIcon name={missionPlatform.brandName} size={18} color={missionPlatform.brandColor} />
                      ) : (
                        <MaterialSymbol name={missionPlatform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
                      )}
                      <span>{missionPlatform.actionLabel}</span>
                    </a>
                    <CopyFeedbackButton
                      value={missionPlatform.normalizedUrl}
                      ariaLabel="Copiar link da coordenação missionária"
                      className="rounded-full min-h-[44px] min-w-[44px] bg-surface-container-high hover:bg-surface-container-highest"
                    />
                  </div>
                )}
              </div>
            </SectionCard>
          );
        })()}

      {/* Links Úteis */}
      {(whatsappGroupUrl || instagramUrl || calendarUrl) && (
        <div className="flex flex-wrap gap-3">
          {whatsappGroupUrl && (
            <a
              href={whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] bg-success-container hover:bg-success-border/45 text-on-success-container font-semibold text-sm px-4 py-2.5 rounded-full transition-colors flex-1 min-w-[160px] justify-center text-center leading-tight"
            >
              <WhatsAppIcon size={18} className="shrink-0" />
              <span className="whitespace-nowrap">Grupo de WhatsApp</span>
            </a>
          )}
          {instagramUrl && (
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] bg-surface-container hover:bg-surface-container-high text-on-surface font-medium text-sm px-4 py-2.5 rounded-full transition-colors flex-1 min-w-[140px] justify-center text-center leading-tight"
            >
              <BrandIcon name="instagram" size={18} color="#E1306C" className="shrink-0" />
              <span className="whitespace-nowrap">Instagram</span>
            </a>
          )}
          {calendarUrl && (
            <a
              href={calendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] bg-surface-container hover:bg-surface-container-high text-on-surface font-medium text-sm px-4 py-2.5 rounded-full transition-colors flex-1 min-w-[160px] justify-center text-center leading-tight"
            >
              <MaterialSymbol name="calendar_month" size={18} className="text-on-surface-variant shrink-0" />
              <span className="whitespace-nowrap">
                Calendário {isGrupo ? 'do Grupo' : isAla ? 'da Ala' : 'do Ramo'}
              </span>
            </a>
          )}
        </div>
      )}

      {/* Outras Reuniões */}
      {profile.otherMeetings && profile.otherMeetings.length > 0 && (
        <SectionCard title="Reuniões da unidade">
          <div className="flex flex-col">
            {profile.otherMeetings.map((meeting) => {
              const platform = detectPlatform(meeting.onlineUrl);
              return (
                <div
                  key={meeting.id}
                  className="py-4 border-t border-outline-variant/30 first:border-0 first:pt-0 last:pb-0 flex flex-col gap-3"
                >
                  <div>
                    <h4 className="font-medium text-on-surface text-base mb-0.5">{meeting.name}</h4>
                    {meeting.notes && (
                      <p className="text-sm text-on-surface-variant mt-0.5 italic">{meeting.notes}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {meeting.location && (
                      <div className="flex items-start gap-2">
                        <MaterialSymbol name="location_on" size={18} className="text-on-surface-variant shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Localização</p>
                          <p className="text-sm text-on-surface mt-0.5">{meeting.location}</p>
                        </div>
                      </div>
                    )}
                    {(meeting.dayOfWeek || meeting.time) && (
                      <div className="flex items-start gap-2">
                        <MaterialSymbol name="event" size={18} className="text-on-surface-variant shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Reunião</p>
                          <p className="text-sm text-on-surface mt-0.5">
                            {[meeting.dayOfWeek, meeting.time].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {platform.isValidUrl && platform.normalizedUrl && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href={platform.normalizedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                      >
                        {platform.iconType === 'brand' && platform.brandName ? (
                          <BrandIcon name={platform.brandName} size={18} color={platform.brandColor} />
                        ) : (
                          <MaterialSymbol name={platform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
                        )}
                        <span>{platform.actionLabel}</span>
                      </a>
                      <CopyFeedbackButton
                        value={platform.normalizedUrl}
                        ariaLabel={`Copiar link da reunião ${meeting.name}`}
                        className="rounded-full min-h-[44px] min-w-[44px] bg-surface-container-high hover:bg-surface-container-highest"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* Liderança */}
      {visibleLeadershipGroups.length > 0 && (
        <div className="flex flex-col gap-4 mt-2">
          <h2 className="text-lg font-semibold text-on-surface px-1">Liderança</h2>

          <div className="flex flex-col gap-4">
            {visibleLeadershipGroups.map(group => {
              const isSumoGroup = group.groupName === 'Membros do Sumo';
              const orgIconName = getOrganizationIcon(group.groupName);

              return (
                <Card key={group.id} className="p-0 overflow-hidden">
                  <div className="bg-surface-container-low px-4 py-3 border-b border-outline-variant/30 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
                        <MaterialSymbol name={orgIconName} size={18} />
                      </span>
                      <h3 className="font-medium text-on-surface text-base">
                        {getLeadershipGroupName(group.groupName, profile.unitType)}
                      </h3>
                    </div>
                    {isSumoGroup && (
                      <StatusChip label="Sincronizado com a Estaca" variant="info" />
                    )}
                  </div>
                  <div className="flex flex-col">
                    {group.positions.map((pos) => {
                      const isVacant = pos.isOpen || !pos.name?.trim() || pos.name?.trim() === 'Chamado em Aberto';
                      const member = pos.memberId
                        ? db.getMember(pos.memberId)
                        : (pos.name?.trim()
                            ? unitMembers.find(m => m.fullName.toLowerCase().trim() === pos.name!.toLowerCase().trim())
                            : undefined);
                      const fallbackAccount =
                        !isVacant && (!member?.phone && !pos.phone)
                          ? userAccounts.find(
                              a =>
                                a.status !== 'inactive' &&
                                ((pos.memberId && a.memberId === pos.memberId) ||
                                  (pos.name && a.memberName.toLowerCase().trim() === pos.name.toLowerCase().trim()))
                            )
                          : undefined;
                      const effectivePhone = member?.phone || pos.phone || fallbackAccount?.phone || '';
                      const hasValidPhone =
                        !isVacant &&
                        Boolean(effectivePhone?.trim()) &&
                        classifyBrazilPhone(effectivePhone) !== 'empty' &&
                        classifyBrazilPhone(effectivePhone) !== 'invalid';

                      const displayTitle = isSumoGroup
                        ? getSumoRoleDisplayTitle(pos.title)
                        : getLeadershipPositionTitle(pos.title, profile.unitType);

                      return (
                        <div
                          key={pos.id}
                          className="p-4 border-t border-outline-variant/30 first:border-0 flex justify-between items-center gap-4"
                        >
                          <div className="flex flex-col min-w-0 flex-1 gap-1">
                            <span className="text-xs font-medium text-primary uppercase tracking-wider">
                              {displayTitle}
                            </span>
                            {isVacant ? (
                              <div className="pt-0.5">
                                <StatusChip label="Chamado em Aberto" variant="neutral" />
                              </div>
                            ) : (
                              <>
                                <span className="text-on-surface font-medium break-words">
                                  {pos.name}
                                </span>
                                {pos.designation && pos.designation.trim() !== '' && pos.designation !== 'Nenhuma' && (
                                  <div className="pt-0.5">
                                    <CategoryChip label={pos.designation} icon="assignment_ind" />
                                  </div>
                                )}
                              </>
                            )}
                          </div>

                          {hasValidPhone && (
                            <div className="shrink-0">
                              <ContactActionButton phone={effectivePhone} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
