'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Card, MaterialSymbol } from '@/components/design-system';
import { BrandIcon } from '@/components/BrandIcon';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  getStakeUnitProfileOverview,
} from '@/lib/services/stake-home';

export default function StakeUnitProfileDetailClient({ unitId }: { unitId: string }) {
  const { stake } = useStakeScope();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { overview, error } = useMemo(() => {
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
  }, [mounted, unitId, stake?.id]);

  if (!mounted) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 animate-pulse">
        <div className="h-6 w-48 bg-surface-container rounded-lg" />
        <div className="h-32 bg-surface-container rounded-2xl" />
        <div className="h-48 bg-surface-container rounded-2xl" />
      </div>
    );
  }

  // Tratamento de isolamento ou unidade inexistente
  if (error || !overview) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
        <Link
          href="/estaca/inicio"
          id="btn-back-error"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-management hover:underline"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar para o Início da Estaca</span>
        </Link>

        <Card className="p-6 sm:p-8 border-amber-200 bg-amber-50/40 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-management text-white text-sm font-medium hover:bg-management/90 transition-colors"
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

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 sm:space-y-8" id="unit-profile-view">
      {/* Navegação Superior */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Link
          href="/estaca/inicio"
          id="btn-back-to-home"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-management hover:text-management/80 transition-colors"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar para o Início da Estaca</span>
        </Link>

        {/* Abas Administrativas de Navegação da Unidade */}
        <div className="inline-flex p-1 bg-surface-container rounded-xl border border-outline-variant/30 text-xs sm:text-sm font-medium">
          <Link
            href={`/estaca/inicio/unidades/${unit.id}`}
            id="tab-unit-attendance"
            className="px-3.5 py-1.5 rounded-lg text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Frequência
          </Link>
          <span
            id="tab-unit-profile"
            className="px-3.5 py-1.5 rounded-lg bg-surface text-management font-bold shadow-xs border border-outline-variant/20"
          >
            Perfil da Unidade
          </span>
        </div>
      </div>

      {/* CABEÇALHO DA UNIDADE */}
      <header
        id="unit-profile-header"
        className="rounded-2xl bg-surface border border-outline-variant/30 p-5 sm:p-6 shadow-sm space-y-2"
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-management/10 text-management flex items-center justify-center shrink-0">
            <MaterialSymbol name="church" size={26} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-on-surface">
                {unit.name}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-management/10 text-management border border-management/20">
                {unit.typeLabel}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Visão administrativa de perfil &bull; {stake?.name || 'Estaca Contagem'}
            </p>
          </div>
        </div>
      </header>

      {/* INFORMAÇÕES PRINCIPAIS: Endereço completo e Horário sacramental */}
      <section id="section-main-info" className="space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
          <MaterialSymbol name="info" size={20} className="text-management" />
          <span>Informações principais</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card: Endereço completo com ação Abrir no mapa */}
          <Card className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-management">
                <MaterialSymbol name="location_on" size={22} />
                <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                  Endereço completo
                </h3>
              </div>
              <p className="text-sm text-on-surface leading-relaxed">
                {profile?.address || 'Endereço não informado'}
              </p>
            </div>

            {profile?.mapUrl && (
              <div className="pt-2">
                <a
                  href={profile.mapUrl}
                  id="btn-open-map"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-management text-white text-xs sm:text-sm font-medium hover:bg-management/90 transition-colors shadow-xs"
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
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-management">
                <MaterialSymbol name="schedule" size={22} />
                <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                  Reunião Sacramental
                </h3>
              </div>
              <div className="space-y-1">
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

            {profile?.sacramentMeeting.location && (
              <p className="text-xs text-on-surface-variant">
                Local: {profile.sacramentMeeting.location}
              </p>
            )}
          </Card>
        </div>
      </section>

      {/* CONTATOS E LINKS: WhatsApp, Instagram, YouTube, Zoom, Calendário */}
      <section id="section-contact-links" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
            <MaterialSymbol name="link" size={20} className="text-management" />
            <span>Contatos e links</span>
          </h2>
          <span className="text-xs text-on-surface-variant">
            Apenas canais cadastrados
          </span>
        </div>

        {profile?.contactLinks && profile.contactLinks.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {profile.contactLinks.map((link) => (
              <a
                key={link.type + link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3.5 rounded-xl border border-outline-variant/30 bg-surface hover:bg-surface-container-low/70 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-surface-container flex items-center justify-center shrink-0 text-management">
                    {link.brandName ? (
                      <BrandIcon
                        name={link.brandName}
                        size={20}
                        color={
                          link.brandName === 'whatsapp'
                            ? '#25D366'
                            : link.brandName === 'instagram'
                            ? '#E1306C'
                            : link.brandName === 'youtube'
                            ? '#FF0000'
                            : link.brandName === 'zoom'
                            ? '#2D8CFF'
                            : '#0c2d48'
                        }
                      />
                    ) : (
                      <MaterialSymbol name={(link.iconName || 'link') as any} size={20} />
                    )}
                  </div>
                  <div>
                    <span className="text-sm font-bold text-on-surface block group-hover:text-management transition-colors">
                      {link.label}
                    </span>
                    <span className="text-[11px] text-on-surface-variant line-clamp-1">
                      {link.url}
                    </span>
                  </div>
                </div>
                <MaterialSymbol
                  name="open_in_new"
                  size={16}
                  className="text-on-surface-variant opacity-60 group-hover:opacity-100 group-hover:text-management transition-all shrink-0 ml-2"
                />
              </a>
            ))}
          </div>
        ) : (
          <Card className="p-5 text-center text-xs sm:text-sm text-on-surface-variant bg-surface-container-low border-outline-variant/20">
            Nenhum contato ou link cadastrado para esta congregação.
          </Card>
        )}
      </section>

      {/* LIDERANÇA DA UNIDADE: Bispo/Presidente, 1º Conselheiro, 2º Conselheiro e secretarias */}
      <section id="section-leadership" className="space-y-3">
        <h2 className="text-base sm:text-lg font-bold text-on-surface flex items-center gap-2">
          <MaterialSymbol name="groups" size={20} className="text-management" />
          <span>Liderança da Unidade</span>
        </h2>

        {leadership.leader || leadership.firstCounselor || leadership.secondCounselor ? (
          <div className="space-y-4">
            {/* Presidência / Bispado */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Bispo / Presidente do Ramo */}
              <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface space-y-1.5">
                <span className="text-xs font-semibold text-management block">
                  {leadership.leader?.title || (unit.type === 'ramo' ? 'Presidente do Ramo' : 'Bispo')}
                </span>
                <p className="font-bold text-sm sm:text-base text-on-surface">
                  {leadership.leader?.name || 'Não informado'}
                </p>
                {leadership.leader?.phone && (
                  <p className="text-xs text-on-surface-variant flex items-center gap-1.5 pt-1">
                    <MaterialSymbol name="call" size={14} className="text-management" />
                    <span>{leadership.leader.phone}</span>
                  </p>
                )}
              </div>

              {/* 1º Conselheiro */}
              <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface space-y-1.5">
                <span className="text-xs font-semibold text-management block">
                  {leadership.firstCounselor?.title || '1º Conselheiro'}
                </span>
                <p className="font-bold text-sm sm:text-base text-on-surface">
                  {leadership.firstCounselor?.name || 'Não informado'}
                </p>
                {leadership.firstCounselor?.phone && (
                  <p className="text-xs text-on-surface-variant flex items-center gap-1.5 pt-1">
                    <MaterialSymbol name="call" size={14} className="text-management" />
                    <span>{leadership.firstCounselor.phone}</span>
                  </p>
                )}
              </div>

              {/* 2º Conselheiro */}
              <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface space-y-1.5">
                <span className="text-xs font-semibold text-management block">
                  {leadership.secondCounselor?.title || '2º Conselheiro'}
                </span>
                <p className="font-bold text-sm sm:text-base text-on-surface">
                  {leadership.secondCounselor?.name || 'Não informado'}
                </p>
                {leadership.secondCounselor?.phone && (
                  <p className="text-xs text-on-surface-variant flex items-center gap-1.5 pt-1">
                    <MaterialSymbol name="call" size={14} className="text-management" />
                    <span>{leadership.secondCounselor.phone}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Chamados administrativos adicionais (Secretarias) se houver */}
            {leadership.administrativeCallings.length > 0 && (
              <div className="pt-2">
                <span className="text-xs font-semibold text-on-surface-variant block mb-2">
                  Secretarias e Apoio Administrativo
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {leadership.administrativeCallings.map((calling, idx) => (
                    <div
                      key={calling.title + idx}
                      className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/20 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-medium text-on-surface-variant block">
                          {calling.title}
                        </span>
                        <span className="font-semibold text-on-surface">
                          {calling.name}
                        </span>
                      </div>
                      {calling.phone && (
                        <span className="text-on-surface-variant">
                          {calling.phone}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <Card className="p-5 text-center text-xs sm:text-sm text-on-surface-variant bg-surface-container-low border-outline-variant/20">
            Nenhum chamado de liderança registrado no perfil desta unidade.
          </Card>
        )}
      </section>

      {/* GRUPOS VINCULADOS: Extensão da unidade */}
      <section id="section-linked-groups">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-management/10 text-management flex items-center justify-center shrink-0">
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
              {groups.map((grp) => (
                <div
                  key={grp.id}
                  className="p-4 rounded-xl border border-outline-variant/30 bg-surface space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm sm:text-base text-on-surface">
                      {grp.name}
                    </h3>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-management/10 text-management">
                      Extensão da {unit.typeLabel}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-on-surface-variant">
                    <div className="flex items-center gap-2">
                      <MaterialSymbol name="schedule" size={15} className="text-management" />
                      <span>{grp.dayOfWeek}s às {grp.time}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MaterialSymbol name="location_on" size={15} className="text-management" />
                      <span className="line-clamp-1">{grp.location}</span>
                    </div>
                  </div>
                </div>
              ))}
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
