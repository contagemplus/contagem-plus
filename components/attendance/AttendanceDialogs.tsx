import React, { useState } from 'react';
import { AppDialog, PrimaryButton, SecondaryButton, TextButton, MaterialSymbol, WardIcon } from '@/components/design-system';
import { AnimatePresence, motion } from "motion/react";
import { format, isFuture } from "date-fns";
import { parseLocalDate } from "@/lib/attendance-utils";

interface AttendanceDialogsProps {
  initBlockAction: any;
  setInitBlockAction: (val: any) => void;
  handleAlreadyExistsEdit: (id: string, date: string) => void;
  formatBrDate: (dateStr: string) => string;
  setDate: (date: string) => void;
  router: any;
  groupId?: string;
  duplicateDateRedirect: any;
  setDuplicateDateRedirect: (val: any) => void;
  invalidDayModal: boolean;
  setInvalidDayModal: (val: boolean) => void;
  futureDateModal: boolean;
  setFutureDateModal: (val: boolean) => void;
  pendingPreviousModal: { isOpen: boolean; prevDate: string };
  setPendingPreviousModal: (val: { isOpen: boolean; prevDate: string }) => void;
  attemptSaveWithDate: (date: string, bypass: boolean, bypassPrev: boolean) => void;
  date: string;
  saveValidation: any;
  setSaveValidation: (val: any) => void;
  handleNotSundayUsePrevious: () => void;
  handleNotSundayUseNextAvailable: () => void;
  handleDuplicateEdit: (id: string, date: string) => void;
  handleDuplicateContinue: (date: string) => void;
  handleDistantOption: (opt: any) => void;
  handleDistantKeep: () => void;
  summaryData: any;
  setSummaryData: (val: any) => void;
  showLeaveConfirm: boolean;
  setShowLeaveConfirm: (val: boolean) => void;
  pendingNavigationTarget: string | null;
  setPendingNavigationTarget: (val: string | null) => void;
  isEditing: boolean;
  setIsDirty: (val: boolean) => void;
  onDiscardDraft?: () => void;
}

export function AttendanceDialogs({
  initBlockAction,
  setInitBlockAction,
  handleAlreadyExistsEdit,
  formatBrDate,
  setDate,
  router,
  groupId,
  duplicateDateRedirect,
  setDuplicateDateRedirect,
  invalidDayModal,
  setInvalidDayModal,
  futureDateModal,
  setFutureDateModal,
  pendingPreviousModal,
  setPendingPreviousModal,
  attemptSaveWithDate,
  date,
  saveValidation,
  setSaveValidation,
  handleNotSundayUsePrevious,
  handleNotSundayUseNextAvailable,
  handleDuplicateEdit,
  handleDuplicateContinue,
  handleDistantOption,
  handleDistantKeep,
  summaryData,
  setSummaryData,
  showLeaveConfirm,
  setShowLeaveConfirm,
  pendingNavigationTarget,
  setPendingNavigationTarget,
  isEditing,
  setIsDirty,
  onDiscardDraft
}: AttendanceDialogsProps) {
  const [showOverlapDetails, setShowOverlapDetails] = useState(false);

  return (
    <>
      <AppDialog
        isOpen={!!initBlockAction}
        onClose={() => router.replace("/unidade/frequencia")}
        title={
          initBlockAction?.type === "popup-already-exists" || initBlockAction?.type === "all-already-exists" ? (
            "Frequência já registrada"
          ) : initBlockAction?.type === "popup-not-sunday" ? (
            "Fora do domingo"
          ) : initBlockAction?.type === "select-meeting" ? (
            "Lançar frequência"
          ) : undefined
        }
      >
        <AnimatePresence mode="wait">
          {initBlockAction?.type === "select-meeting" && (
            <motion.div
              key="select-meeting"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <p className="typography-body text-on-surface-variant text-sm">
                {initBlockAction.isNotSunday
                  ? `Só é possível lançar frequência aos domingos. Selecione qual frequência do domingo passado (${formatBrDate(initBlockAction.date)}) deseja registrar:`
                  : "Selecione qual frequência você deseja lançar:"}
              </p>
              <div className="flex flex-col gap-2.5">
                {initBlockAction.pendingMeetings?.map((m: any) => (
                  <button
                    key={m.groupId || "main"}
                    type="button"
                    onClick={() => {
                      setInitBlockAction(null);
                      if (m.isMain || !m.groupId) {
                        setDate(initBlockAction.date);
                        router.replace(`/unidade/frequencia/nova?isMain=true&date=${initBlockAction.date}`);
                      } else {
                        router.replace(`/unidade/frequencia/nova?groupId=${m.groupId}&date=${initBlockAction.date}`);
                      }
                    }}
                    className="w-full flex items-center justify-between p-3.5 rounded-xl border border-surface-border bg-surface hover:bg-surface-container-low transition-colors text-left group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center bg-primary-container text-on-primary-container shrink-0">
                        {m.isMain ? (
                          <WardIcon size={20} />
                        ) : (
                          <MaterialSymbol name="groups" size={20} />
                        )}
                      </div>
                      <div className="min-w-0 flex flex-col">
                        <span className="font-semibold text-on-surface text-base truncate">
                          {m.name}
                        </span>
                        <span className="text-xs text-on-surface-variant">
                          {m.isMain ? "Reunião Principal da Unidade" : "Grupo Vinculado"}
                        </span>
                      </div>
                    </div>
                    <MaterialSymbol
                      name="chevron_right"
                      size={20}
                      className="text-on-surface-variant group-hover:text-primary transition-colors shrink-0 ml-2"
                    />
                  </button>
                ))}
              </div>
            </motion.div>
          )}
          {initBlockAction?.type === "all-already-exists" && (
            <motion.div
              key="all-already-exists"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <p className="typography-body text-on-surface-variant text-sm">
                Todas as frequências deste domingo já foram registradas.
              </p>
              <div className="flex flex-col gap-2">
                {initBlockAction.allMeetings?.map((m: any) => (
                  <SecondaryButton
                    key={m.groupId || "main"}
                    className="w-full justify-center"
                    onClick={() => {
                      if (m.existingId) {
                        router.replace(`/unidade/frequencia/${m.existingId}`);
                      }
                    }}
                  >
                    Editar frequência: {m.name}
                  </SecondaryButton>
                ))}
              </div>
            </motion.div>
          )}
          {initBlockAction?.type === "popup-already-exists" && (
            <motion.div
              key="already-exists"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <p className="typography-body text-on-surface-variant">
                Frequência de hoje já registrada.
              </p>
              <div className="flex flex-col gap-3">
                <PrimaryButton
                  onClick={() =>
                    handleAlreadyExistsEdit(
                      initBlockAction.existingId,
                      initBlockAction.date,
                    )
                  }
                >
                  Editar frequência de {formatBrDate(initBlockAction.date)}
                </PrimaryButton>
              </div>
            </motion.div>
          )}
          {initBlockAction?.type === "popup-not-sunday" && (
            <motion.div
              key="not-sunday"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <p className="typography-body text-on-surface-variant">
                Só é possível lançar frequência aos domingos.
              </p>
              <div className="flex flex-col gap-3">
                <PrimaryButton
                  onClick={() => {
                    setInitBlockAction(null);
                    if (
                      initBlockAction.prevAction === "edit" &&
                      initBlockAction.prevId
                    ) {
                      router.replace(
                        `/unidade/frequencia/${initBlockAction.prevId}`,
                      );
                    } else {
                      setDate(initBlockAction.prevDate);
                      const isMain = !groupId;
                      const targetUrl = isMain
                        ? `/unidade/frequencia/nova?isMain=true&date=${initBlockAction.prevDate}`
                        : `/unidade/frequencia/nova?groupId=${groupId}&date=${initBlockAction.prevDate}`;
                      router.replace(targetUrl);
                    }
                  }}
                >
                  {initBlockAction.prevAction === "edit"
                    ? `Alterar frequência de ${formatBrDate(initBlockAction.prevDate)}`
                    : `Deseja registrar o domingo passado?`}
                </PrimaryButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </AppDialog>

      <AppDialog
        isOpen={!!duplicateDateRedirect}
        onClose={() => setDuplicateDateRedirect(null)}
        title="Aviso"
      >
        <div className="space-y-6">
          <p className="typography-body text-on-surface-variant">
            Já existe uma frequência registrada para o dia{" "}
            <span className="font-semibold text-on-surface">
              {duplicateDateRedirect ? formatBrDate(duplicateDateRedirect.date) : ""}
            </span>.
          </p>
          <div className="flex flex-col gap-3">
            <PrimaryButton
              onClick={() => {
                if (duplicateDateRedirect) {
                  handleAlreadyExistsEdit(
                    duplicateDateRedirect.id,
                    duplicateDateRedirect.date,
                  );
                  setDuplicateDateRedirect(null);
                }
              }}
            >
              Editar frequência do dia{" "}
              {duplicateDateRedirect ? formatBrDate(duplicateDateRedirect.date) : ""}
            </PrimaryButton>
            <SecondaryButton
              onClick={() => setDuplicateDateRedirect(null)}
            >
              Cancelar
            </SecondaryButton>
          </div>
        </div>
      </AppDialog>

      <AppDialog
        isOpen={invalidDayModal}
        onClose={() => setInvalidDayModal(false)}
        title="Dia Inválido"
      >
        <div className="space-y-6">
          <p className="typography-body text-on-surface-variant">
            A data selecionada não é um domingo. Só é possível registrar a
            frequência oficial aos domingos.
          </p>
          <div className="flex flex-col gap-3">
            <PrimaryButton
              onClick={() => setInvalidDayModal(false)}
            >
              Corrigir Data
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

      <AppDialog
        isOpen={futureDateModal}
        onClose={() => setFutureDateModal(false)}
        title="Reunião no Futuro"
      >
        <div className="space-y-6">
          <p className="typography-body text-on-surface-variant">
            Você selecionou uma data que ainda não aconteceu. Não é possível
            registrar frequências antecipadamente.
          </p>
          <div className="flex flex-col gap-3">
            <PrimaryButton
              onClick={() => setFutureDateModal(false)}
            >
              Corrigir Data
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

      <AppDialog
        isOpen={pendingPreviousModal.isOpen}
        onClose={() => setPendingPreviousModal({ isOpen: false, prevDate: "" })}
        title="Frequência pendente"
      >
        <div className="space-y-6">
          <p className="typography-body text-on-surface-variant">
            A frequência de{" "}
            <span className="font-semibold text-on-surface">
              {pendingPreviousModal.prevDate ? formatBrDate(pendingPreviousModal.prevDate) : ""}
            </span>{" "}
            ainda não foi registrada. Você pode registrá-la agora ou continuar com a frequência atual. Se continuar, aquela data permanecerá identificada como frequência não registrada.
          </p>
          <div className="flex flex-col gap-3">
            <PrimaryButton
              onClick={() => {
                setPendingPreviousModal({ isOpen: false, prevDate: "" });
                const url = groupId
                  ? `/unidade/frequencia/nova?date=${pendingPreviousModal.prevDate}&groupId=${groupId}`
                  : `/unidade/frequencia/nova?date=${pendingPreviousModal.prevDate}`;
                router.push(url);
              }}
            >
              Registrar domingo anterior
            </PrimaryButton>
            <SecondaryButton
              onClick={() => {
                setPendingPreviousModal({ isOpen: false, prevDate: "" });
                attemptSaveWithDate(date, false, true);
              }}
            >
              Continuar com esta frequência
            </SecondaryButton>
            <TextButton
              onClick={() => setPendingPreviousModal({ isOpen: false, prevDate: "" })}
            >
              Cancelar
            </TextButton>
          </div>
        </div>
      </AppDialog>

      <AppDialog
        isOpen={!!saveValidation}
        onClose={() => setSaveValidation(null)}
        title={
          saveValidation?.type === "not-sunday"
            ? "Data Inválida"
            : saveValidation?.type === "duplicate"
              ? "Frequência já registrada"
              : saveValidation?.type === "distant"
                ? "Conferência de Data"
                : undefined
        }
      >
        <AnimatePresence mode="wait">
          {saveValidation?.type === "not-sunday" && (
            <motion.div
              key="not-sunday"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <p
                className="typography-body text-on-surface-variant"
                id="msg-not-sunday-error"
              >
                A data selecionada não corresponde a um domingo de Reunião
                Sacramental.
              </p>
              <div className="flex flex-col gap-3">
                <PrimaryButton
                  id="btn-not-sunday-prev"
                  onClick={handleNotSundayUsePrevious}
                >
                  {saveValidation.prevAction === "edit"
                    ? `Editar domingo anterior (${formatBrDate(saveValidation.prevDate)})`
                    : `Usar o domingo anterior (${formatBrDate(saveValidation.prevDate)})`}
                </PrimaryButton>
                {saveValidation.nextAvailableDate && !isFuture(parseLocalDate(saveValidation.nextAvailableDate)) && (
                  <SecondaryButton
                    id="btn-not-sunday-next"
                    onClick={handleNotSundayUseNextAvailable}
                  >
                    Usar o próximo domingo disponível (
                    {formatBrDate(saveValidation.nextAvailableDate)})
                  </SecondaryButton>
                )}
              </div>
            </motion.div>
          )}
          {saveValidation?.type === "duplicate" && (
            <motion.div
              key="duplicate"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <p
                className="typography-body text-on-surface-variant"
                id="msg-duplicate-error"
              >
                Já existe uma frequência registrada para{" "}
                <span className="font-semibold text-on-surface">
                  {formatBrDate(saveValidation.date)}
                </span>.
              </p>
              <div className="flex flex-col gap-3">
                <PrimaryButton
                  id="btn-duplicate-edit"
                  onClick={() =>
                    handleDuplicateEdit(
                      saveValidation.existingId,
                      saveValidation.date,
                    )
                  }
                >
                  Alterar frequência de {formatBrDate(saveValidation.date)}
                </PrimaryButton>
                {saveValidation.nextAvailableDate && !isFuture(parseLocalDate(saveValidation.nextAvailableDate)) && (
                  <SecondaryButton
                    id="btn-duplicate-continue"
                    onClick={() =>
                      handleDuplicateContinue(saveValidation.nextAvailableDate)
                    }
                  >
                    Continuar com o registro atual
                  </SecondaryButton>
                )}
              </div>
            </motion.div>
          )}
          {saveValidation?.type === "distant" && (
            <motion.div
              key="distant"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <p
                className="typography-body text-on-surface-variant"
                id="msg-distant-info"
              >
                A data selecionada é domingo,{" "}
                <span className="font-semibold text-on-surface">
                  {formatBrDate(saveValidation.selectedDate)}
                </span>. Existem domingos
                mais próximos da data atual que podem precisar de registro. Em
                qual data deseja continuar?
              </p>
              <div className="flex flex-col gap-3">
                {saveValidation.options.map((opt: any, i: number) => {
                  const Btn = i === 0 ? PrimaryButton : SecondaryButton;
                  return (
                    <Btn
                      key={i}
                      id={`btn-distant-option-${i}`}
                      onClick={() => handleDistantOption(opt)}
                    >
                      {opt.label} — {formatBrDate(opt.date)}
                    </Btn>
                  );
                })}
                <TextButton
                  id="btn-distant-keep"
                  onClick={handleDistantKeep}
                >
                  Manter domingo selecionado —{" "}
                  {formatBrDate(saveValidation.selectedDate)}
                </TextButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </AppDialog>

      <AppDialog
        isOpen={!!summaryData}
        onClose={() => {
          setSummaryData(null);
          setShowOverlapDetails(false);
          router.push("/unidade/frequencia");
        }}
        title={summaryData?.overlapNotice?.hasOverlap ? "Frequência salva" : "Frequência registrada"}
      >
        <div className="space-y-6">
          <p className="typography-body text-on-surface-variant flex items-center gap-2">
            <MaterialSymbol name="check_circle" size={20} className="text-primary shrink-0" />
            <span>Frequência armazenada com sucesso.</span>
          </p>

          {summaryData?.overlapNotice?.hasOverlap && (
            <div className="bg-surface-container-low border border-surface-border p-4 rounded-xl space-y-2.5">
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                  <MaterialSymbol name="info" size={18} />
                </div>
                <div className="space-y-1 flex-1">
                  <p className="text-sm font-semibold text-on-surface leading-snug">
                    {summaryData.overlapNotice.count === 1
                      ? `1 pessoa desta chamada já tinha participado da ${summaryData.overlapNotice.previousMeetingName || 'outra reunião'} hoje.`
                      : `${summaryData.overlapNotice.count} pessoas desta chamada já tinham participado de outra reunião hoje.`}
                  </p>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    A presença será contabilizada uma única vez nos indicadores.
                  </p>
                </div>
              </div>

              {summaryData.overlapNotice.overlappingMembers.length > 0 && (
                <div className="pt-1 border-t border-surface-border/50">
                  <button
                    type="button"
                    onClick={() => setShowOverlapDetails((prev) => !prev)}
                    className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 focus:outline-none"
                  >
                    <span>{showOverlapDetails ? "Ocultar detalhes" : "Ver detalhes"}</span>
                    <MaterialSymbol name={showOverlapDetails ? "expand_less" : "expand_more"} size={16} />
                  </button>

                  {showOverlapDetails && (
                    <div className="mt-2 space-y-1.5 text-xs text-on-surface-variant max-h-36 overflow-y-auto pr-1">
                      {summaryData.overlapNotice.overlappingMembers.map((m: any) => (
                        <div
                          key={m.memberId}
                          className="flex items-center justify-between py-1 border-b border-surface-border/30 last:border-0"
                        >
                          <span className="font-medium text-on-surface">{m.memberName}</span>
                          <span className="text-xs text-on-neutral-container px-2 py-0.5 rounded-full bg-neutral-container">
                            {m.attributedMeetingName}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="bg-surface-container border border-surface-border p-4 rounded-xl space-y-2">
            <p className="text-xl font-bold text-primary">
              Participação total: {summaryData?.presentes}
            </p>
            <p className="text-sm text-on-surface-variant font-medium mt-3 mb-1">
              Composição:
            </p>
            <ul className="text-sm text-on-surface-variant space-y-1 list-disc list-inside">
              <li>{summaryData?.membros} membros</li>
              <li>{summaryData?.visitantes} visitantes</li>
              {!!summaryData?.online && <li>{summaryData?.online} transmissão</li>}
            </ul>
          </div>
          {(summaryData?.percentual ?? 0) > 8 && (
            <div className="bg-primary-container text-on-primary-container p-4 rounded-xl text-sm leading-relaxed font-medium">
              A diferença entre a contagem nominal e a contagem manual foi de{" "}
              {summaryData?.diferenca} pessoas (
              {summaryData?.percentual.toFixed(1).replace(".", ",")}%).
            </div>
          )}
          <div className="flex flex-col gap-3 pt-2">
            <SecondaryButton
              className="w-full justify-center"
              iconLeft="open_in_new"
              onClick={() => {
                const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
                const isAndroid = /Android/.test(navigator.userAgent);
                
                window.location.href = "membertools://";
                
                setTimeout(() => {
                  if (document.hidden) return;
                  if (isIOS) {
                    window.location.href = "https://apps.apple.com/br/app/member-tools/id391093033";
                  } else {
                    window.location.href = "https://play.google.com/store/apps/details?id=org.lds.ldstools";
                  }
                }, 1500);
              }}
            >
              Registrar no aplicativo<br />Ferramentas do Membro
            </SecondaryButton>
            <PrimaryButton
              className="w-full justify-center"
              onClick={() => {
                setSummaryData(null);
                setShowOverlapDetails(false);
                router.push("/unidade/frequencia");
              }}
            >
              {summaryData?.overlapNotice?.hasOverlap ? "Entendi" : "Concluir"}
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

      <AppDialog
        isOpen={showLeaveConfirm}
        onClose={() => {
          setShowLeaveConfirm(false);
          setPendingNavigationTarget(null);
        }}
        title="Confirmar"
      >
        <div className="space-y-6">
          <p className="typography-body text-on-surface-variant text-center">
            {isEditing
              ? "Se você voltar agora, todas as edições e alterações feitas não serão salvas. Deseja mesmo sair?"
              : "Se você voltar agora, os dados deste novo registro serão totalmente perdidos. Deseja mesmo sair?"}
          </p>
          <div className="flex flex-col items-center justify-center gap-3 w-full">
            <PrimaryButton
              className="w-full sm:w-auto min-w-[200px]"
              onClick={() => {
                setShowLeaveConfirm(false);
                setPendingNavigationTarget(null);
              }}
            >
              Continuar Editando
            </PrimaryButton>
            <SecondaryButton
              className="w-full sm:w-auto min-w-[200px] !bg-error !text-on-error hover:!opacity-90 border-error"
              onClick={() => {
                setShowLeaveConfirm(false);
                onDiscardDraft?.();
                setIsDirty(false); // To prevent intercepting again
                const target = pendingNavigationTarget;
                setPendingNavigationTarget(null);
                if (target) {
                  router.push(target);
                } else if (typeof window !== 'undefined' && window.history.state?.page === 'attendance_edit') {
                  window.history.go(-2);
                } else {
                  router.back();
                }
              }}
            >
              Sair mesmo assim
            </SecondaryButton>
          </div>
        </div>
      </AppDialog>
    </>
  );
}
