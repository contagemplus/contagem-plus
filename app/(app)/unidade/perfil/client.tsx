"use client";

import { useAuth } from '@/components/auth-provider';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { PageHeader, Card, SectionCard, MaterialSymbol, ContactActionButton } from '@/components/design-system';
import { BrandIcon } from '@/components/BrandIcon';
import { db } from '@/lib/storage';
import { detectPlatform } from '@/lib/utils/platform-detector';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { getLeadershipGroupName, getLeadershipPositionTitle, shouldDisplayLeadershipPosition } from '@/lib/utils/unit-labels';
import { ensureMembrosDoSumoGroup } from '@/lib/services/callings';
import { classifyBrazilPhone } from '@/lib/utils/phone';
import { copyToClipboard } from '@/lib/utils';

export function PerfilUnidadeClient() {
  const { user } = useAuth();
  const router = useRouter();
  
  useEffect(() => {
    if (user && user.role !== 'unidade') {
      router.replace('/');
    }
  }, [user, router]);

  if (!user || user.role !== 'unidade' || !user.unitId) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-on-surface-variant">Carregando...</p>
      </div>
    );
  }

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

  const hasMapUrl = Boolean(profile.location.mapUrl?.trim());
  const hasSacramentOnlineUrl = Boolean(profile.sacramentMeeting.onlineUrl?.trim());
  const hasInstagram = Boolean(profile.socialLinks?.instagram?.trim());
  const hasCalendar = Boolean(profile.socialLinks?.calendar?.trim());

  const handleCopyLink = async (url: string) => {
    try {
      await copyToClipboard(url);
    } catch {
      // Quiet fallback without visual message
    }
  };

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

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col min-h-full gap-4">
      <div className="flex flex-row items-center justify-between pb-1">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">Perfil da Unidade</h1>
        <button
          onClick={() => router.push('/unidade/perfil/editar')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors text-primary bg-primary/10 rounded-full hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 shrink-0"
        >
          <MaterialSymbol name="edit" size={18} />
          Editar
        </button>
      </div>

      <div className="flex flex-col gap-1 items-center justify-center pb-2 text-center">
        <h2 className="text-2xl font-semibold text-on-surface">{unit.name}</h2>
        {(profile.parentUnitName || 'Estaca Contagem') && (
          <p className="text-on-surface-variant text-sm">
            {profile.parentUnitName || 'Estaca Contagem'}
          </p>
        )}
      </div>

      {/* Localização e Reunião Principal */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col gap-5">
          
          {/* Localização */}
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary shrink-0 mt-0.5">
                <MaterialSymbol name="location_on" size={20} />
              </div>
              <div>
                <h3 className="font-medium text-on-surface mb-1">Localização</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {profile.location.street ? (
                    <>
                      {profile.location.street}{profile.location.number ? `, ${profile.location.number}` : ''}
                      {profile.location.neighborhood ? ` - ${profile.location.neighborhood}` : ''}
                      <br />
                      {profile.location.city ? profile.location.city : ''}{profile.location.state ? ` - ${profile.location.state}` : ''}
                      {profile.location.complement ? <><br />{profile.location.complement}</> : ''}
                    </>
                  ) : (
                    <>
                      {profile.location.addressLine1}<br />
                      {profile.location.addressLine2}
                    </>
                  )}
                  {profile.location.zipCode && <><br />CEP: {profile.location.zipCode}</>}
                </p>
              </div>
            </div>
            {hasMapUrl && (
              <div className="pl-11">
                <a 
                  href={profile.location.mapUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                >
                  Abrir no mapa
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
              <div>
                <h3 className="font-medium text-on-surface mb-1">Reunião Sacramental</h3>
                <p className="text-sm text-on-surface-variant">
                  {profile.sacramentMeeting.dayOfWeek} · {profile.sacramentMeeting.time}
                  {profile.sacramentMeeting.location && ` · ${profile.sacramentMeeting.location}`}
                </p>
              </div>
            </div>
            {hasSacramentOnlineUrl && (
              <div className="pl-11 flex items-center gap-2 flex-wrap">
                <a 
                  href={profile.sacramentMeeting.onlineUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                >
                  {sacramentPlatform.iconType === 'brand' && sacramentPlatform.brandName ? (
                    <BrandIcon name={sacramentPlatform.brandName} size={18} color={sacramentPlatform.brandColor} />
                  ) : (
                    <MaterialSymbol name={sacramentPlatform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
                  )}
                  <span>{sacramentPlatform.iconType === 'brand' ? `Participar pelo ${sacramentPlatform.name}` : sacramentPlatform.name}</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyLink(profile.sacramentMeeting.onlineUrl!)}
                  title="Copiar link da reunião"
                  aria-label="Copiar link da reunião sacramental"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
                >
                  <MaterialSymbol name="content_copy" size={18} />
                </button>
              </div>
            )}
          </div>
        </div>
      </Card>

      {activeGroups.length > 0 && (
        <SectionCard title="Grupos vinculados">
          <div className="flex flex-col">
            {activeGroups.map((group) => (
              <div
                key={group.id}
                className="p-4 border-t border-outline-variant/30 first:border-0 flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary shrink-0">
                    <MaterialSymbol name="groups" size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-medium text-on-surface break-words">{group.name}</h3>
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

                {group.onlineUrl && (
                  <div className="pl-0 sm:pl-[52px] flex items-center gap-2 flex-wrap pt-1">
                    {(() => {
                      const groupPlatform = detectPlatform(group.onlineUrl);
                      return (
                        <>
                          <a 
                            href={group.onlineUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                          >
                            {groupPlatform.iconType === 'brand' && groupPlatform.brandName ? (
                              <BrandIcon name={groupPlatform.brandName} size={18} color={groupPlatform.brandColor} />
                            ) : (
                              <MaterialSymbol name={groupPlatform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
                            )}
                            <span>{groupPlatform.iconType === 'brand' ? `Participar pelo ${groupPlatform.name}` : groupPlatform.name}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(group.onlineUrl!)}
                            title="Copiar link da reunião"
                            aria-label={`Copiar link da reunião ${group.name}`}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
                          >
                            <MaterialSymbol name="content_copy" size={18} />
                          </button>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Coordenação Missionária */}
      {profile.missionaryCoordination && (profile.missionaryCoordination.dayOfWeek || profile.missionaryCoordination.time || profile.missionaryCoordination.location || profile.missionaryCoordination.onlineUrl) && (
        <SectionCard title="Coordenação Missionária">
          <div className="p-4 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary shrink-0">
                <MaterialSymbol name="handshake" size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="font-medium text-on-surface break-words">Reunião de Coordenação Missionária</h3>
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
                      {[profile.missionaryCoordination.dayOfWeek, profile.missionaryCoordination.time].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {profile.missionaryCoordination.onlineUrl && (
              <div className="pl-0 sm:pl-[52px] flex items-center gap-2 flex-wrap pt-1">
                {(() => {
                  const missionPlatform = detectPlatform(profile.missionaryCoordination.onlineUrl);
                  return (
                    <>
                      <a 
                        href={profile.missionaryCoordination.onlineUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                      >
                        {missionPlatform.iconType === 'brand' && missionPlatform.brandName ? (
                          <BrandIcon name={missionPlatform.brandName} size={18} color={missionPlatform.brandColor} />
                        ) : (
                          <MaterialSymbol name={missionPlatform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
                        )}
                        <span>{missionPlatform.iconType === 'brand' ? `Participar pelo ${missionPlatform.name}` : missionPlatform.name}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyLink(profile.missionaryCoordination!.onlineUrl!)}
                        title="Copiar link da reunião"
                        aria-label="Copiar link da coordenação missionária"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
                      >
                        <MaterialSymbol name="content_copy" size={18} />
                      </button>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* Links Úteis */}
      {(hasInstagram || hasCalendar) && (
        <div className="flex flex-wrap gap-3">
          {hasInstagram && (
            <a 
              href={profile.socialLinks!.instagram} 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-surface-container hover:bg-surface-container-high text-on-surface font-medium text-sm px-4 py-2.5 rounded-xl transition-colors flex-1 min-w-[140px] justify-center text-center leading-tight"
            >
              <BrandIcon name="instagram" size={20} color="#E1306C" className="shrink-0" />
              <span className="whitespace-nowrap">Instagram</span>
            </a>
          )}
          {hasCalendar && (
            <a 
              href={profile.socialLinks!.calendar} 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-surface-container hover:bg-surface-container-high text-on-surface font-medium text-sm px-4 py-2.5 rounded-xl transition-colors flex-1 min-w-[140px] justify-center text-center leading-tight"
            >
              <MaterialSymbol name="calendar_month" size={20} className="text-on-surface-variant shrink-0" />
              <span className="whitespace-nowrap">Calendário {isGrupo ? 'do Grupo' : isAla ? 'da Ala' : 'do Ramo'}</span>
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
                <div key={meeting.id} className="p-4 border-t border-outline-variant/30 first:border-0 flex flex-col gap-3">
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <h4 className="font-medium text-on-surface text-base mb-0.5">{meeting.name}</h4>
                      {meeting.notes && (
                        <p className="text-sm text-on-surface-variant mt-0.5 italic">{meeting.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {meeting.location && (
                      <div className="flex items-start gap-2">
                        <MaterialSymbol name="location_on" size={18} className="text-on-surface-variant shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Localização</p>
                          <p className="text-sm text-on-surface mt-0.5">
                            {meeting.location}
                          </p>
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
                  
                  {meeting.onlineUrl && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <a 
                        href={meeting.onlineUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-medium text-sm px-4 py-2 rounded-full transition-colors"
                      >
                        {platform.iconType === 'brand' && platform.brandName ? (
                          <BrandIcon name={platform.brandName} size={18} color={platform.brandColor} />
                        ) : (
                          <MaterialSymbol name={platform.iconName || 'videocam'} size={18} className="text-on-surface-variant" />
                        )}
                        <span>{platform.iconType === 'brand' ? `Participar pelo ${platform.name}` : platform.name}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyLink(meeting.onlineUrl!)}
                        title="Copiar link da reunião"
                        aria-label={`Copiar link da reunião ${meeting.name}`}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
                      >
                        <MaterialSymbol name="content_copy" size={18} />
                      </button>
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
          <h2 className="text-lg font-medium text-on-surface px-1">Liderança</h2>
          
          <div className="flex flex-col gap-4">
            {visibleLeadershipGroups.map(group => (
              <Card key={group.id} className="p-0 overflow-hidden">
                <div className="bg-surface-container-low px-4 py-3 border-b border-outline-variant/30">
                  <h3 className="font-medium text-on-surface text-base">{getLeadershipGroupName(group.groupName, profile.unitType)}</h3>
                </div>
                <div className="flex flex-col">
                  {group.positions.map((pos) => {
                    const isVacant = pos.isOpen || !pos.name?.trim();
                    const member = pos.memberId 
                      ? db.getMember(pos.memberId) 
                      : (pos.name?.trim() ? db.getMembers(user.unitId).find(m => m.fullName.toLowerCase().trim() === pos.name!.toLowerCase().trim()) : undefined);
                    const effectivePhone = member?.phone || pos.phone || '';
                    const hasValidPhone = !isVacant && Boolean(effectivePhone?.trim()) && classifyBrazilPhone(effectivePhone) !== 'empty' && classifyBrazilPhone(effectivePhone) !== 'invalid';
                    return (
                      <div key={pos.id} className="p-4 border-t border-outline-variant/30 first:border-0 flex justify-between items-center gap-4">
                        <div className="flex flex-col min-w-0 flex-1">
                          <span className="text-xs font-medium text-primary uppercase tracking-wider mb-0.5">{getLeadershipPositionTitle(pos.title, profile.unitType)}</span>
                          {isVacant ? (
                            <span className="text-sm italic text-on-surface-variant break-words">
                              Chamado em Aberto
                            </span>
                          ) : (
                            <>
                              <span className="text-on-surface font-medium break-words">
                                {pos.name}
                              </span>
                              {pos.designation && pos.designation.trim() !== '' && pos.designation !== 'Nenhuma' && (
                                <span className="text-xs text-on-surface-variant font-normal mt-0.5 break-words">
                                  {pos.designation}
                                </span>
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
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
