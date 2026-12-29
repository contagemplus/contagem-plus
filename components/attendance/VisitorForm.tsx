import React, { useState } from 'react';
import { Member } from '@/lib/types';
import { cn, formatBrazilianPersonName } from "@/lib/utils";
import { toast } from 'sonner';
import { 
  AppBottomSheet, 
  PrimaryButton, 
  SecondaryButton, 
  IconButton, 
  MaterialSymbol,
  AppDialog,
  StepTransition
} from '@/components/design-system';
import { Input, Select } from '@/components/design-system/forms';

interface VisitorFormProps {
  showVisitorPrompt: boolean;
  setShowVisitorPrompt: (val: boolean) => void;
  showVisitorForm: boolean;
  setShowVisitorForm: (val: boolean) => void;
  visitors: number;
  setVisitorFormData: (data: any) => void;
  visitorFormStep: number;
  setVisitorFormStep: (val: number | ((prev: number) => number)) => void;
  visitorForms: Record<number, any>;
  setVisitorForms: (val: Record<number, any>) => void;
  currentVisitorForm: any;
  updateCurrentVisitor: (updates: any) => void;
  visitorExitType: "cancelar" | "salvar_parcial" | null;
  setVisitorExitType: (val: "cancelar" | "salvar_parcial" | null) => void;
  nominalMembers: Member[];
  onFinish: () => void;
  onSaveAndFinish: (visitorForms: Record<number, any>) => void;
}

export function VisitorForm({
  showVisitorPrompt,
  setShowVisitorPrompt,
  showVisitorForm,
  setShowVisitorForm,
  visitors,
  setVisitorFormData,
  visitorFormStep,
  setVisitorFormStep,
  visitorForms,
  setVisitorForms,
  currentVisitorForm,
  updateCurrentVisitor,
  visitorExitType,
  setVisitorExitType,
  nominalMembers,
  onFinish,
  onSaveAndFinish
}: VisitorFormProps) {
  const [stepDir, setStepDir] = useState<'forward' | 'backward'>('forward');
  
  const responsibleOrgOptions = [
    { value: "Não definido", label: "Não definido" },
    { value: "Primária", label: "Primária" },
    { value: "Moças", label: "Moças" },
    { value: "Quóruns do Sacerdócio Aarônico", label: "Quóruns do Sacerdócio Aarônico" },
    { value: "Sociedade de Socorro", label: "Sociedade de Socorro" },
    { value: "Quórum de élderes", label: "Quórum de élderes" }
  ];

  const howMetOptions = [
    { value: "", label: "Selecione" },
    { value: "Membro", label: "Membro" },
    { value: "Missionários", label: "Missionários" },
    { value: "Internet", label: "Internet" },
    { value: "Outros", label: "Outros" }
  ];

  const handleCancelOrClose = () => {
    const activeData = {
      ...visitorForms,
      ...(currentVisitorForm?.fullName?.trim() ? { [visitorFormStep]: currentVisitorForm } : {})
    };
    const hasFilledData = Object.values(activeData).some((v: any) => v?.fullName?.trim());
    if (hasFilledData) {
      setVisitorExitType("cancelar");
    } else {
      setShowVisitorForm(false);
      onFinish();
    }
  };

  const formatVisitorFormsMap = (rawForms: Record<number, any>): Record<number, any> => {
    const formatted: Record<number, any> = {};
    for (const [stepKey, formItem] of Object.entries(rawForms)) {
      if (formItem && typeof formItem === 'object') {
        formatted[Number(stepKey)] = {
          ...formItem,
          fullName: formItem.fullName ? formatBrazilianPersonName(formItem.fullName) : '',
          howMetDetail:
            formItem.howMet === 'Membro' && formItem.howMetDetail
              ? formatBrazilianPersonName(formItem.howMetDetail)
              : formItem.howMetDetail,
        };
      }
    }
    return formatted;
  };

  const handleSave = () => {
    const rawActiveData = {
      ...visitorForms,
      ...(currentVisitorForm?.fullName?.trim() ? { [visitorFormStep]: currentVisitorForm } : {})
    };
    const activeData = formatVisitorFormsMap(rawActiveData);
    const hasFilledData = Object.values(activeData).some((v: any) => v?.fullName?.trim());
    if (hasFilledData) {
      onSaveAndFinish(activeData);
    } else {
      toast.error("Preencha ao menos o nome de um visitante ou clique em Cancelar para sair.");
    }
  };

  return (
    <>
      <AppBottomSheet
        isOpen={showVisitorPrompt}
        onClose={() => {
          setShowVisitorPrompt(false);
          onFinish();
        }}
        title="Visitantes"
        actions={
          <div className="flex flex-col gap-3 w-full">
            <PrimaryButton
              className="w-full"
              onClick={() => {
                setShowVisitorPrompt(false);
                setVisitorFormStep(1);
                setShowVisitorForm(true);
              }}
            >
              Sim, Identificar Agora
            </PrimaryButton>
            <SecondaryButton
              className="w-full"
              onClick={() => {
                setShowVisitorPrompt(false);
                onFinish();
              }}
            >
              Deixar para Depois
            </SecondaryButton>
          </div>
        }
      >
        <div className="flex flex-col items-center text-center space-y-4 pb-2">
          <div className="w-16 h-16 bg-primary-container rounded-full flex items-center justify-center">
            <MaterialSymbol name="person_add" size={32} className="text-on-primary-container" />
          </div>
          <p className="typography-body text-on-surface-variant">
            {visitors === 1
              ? "1 visitante foi registrado. Deseja identificá-lo agora?"
              : `${visitors} visitantes foram registrados. Deseja identificá-los agora?`}
          </p>
        </div>
      </AppBottomSheet>

      <AppBottomSheet
        isOpen={showVisitorForm}
        onClose={handleCancelOrClose}
        title="Novo Visitante"
        actions={
          <>
            <SecondaryButton
              className="flex-1"
              onClick={handleCancelOrClose}
            >
              Cancelar
            </SecondaryButton>
            <PrimaryButton
              className="flex-1"
              onClick={handleSave}
            >
              Salvar
            </PrimaryButton>
          </>
        }
      >
        <div className="flex flex-col h-full space-y-6">
          <p className="typography-body text-on-surface-variant -mt-2">
            Preencha as informações para acompanhamento.
          </p>

          <StepTransition stepKey={visitorFormStep} direction={stepDir}>
          <div className="space-y-4">
            <Input
              label="Nome Completo"
              placeholder="Ex: João Silva"
              autoCapitalize="words"
              value={currentVisitorForm.fullName || ""}
              onChange={(e) => updateCurrentVisitor({ fullName: e.target.value })}
              onBlur={() => {
                if (currentVisitorForm.fullName?.trim()) {
                  updateCurrentVisitor({
                    fullName: formatBrazilianPersonName(currentVisitorForm.fullName),
                  });
                }
              }}
            />

            <Select
              label="Sexo"
              options={[
                { value: "M", label: "Masculino" },
                { value: "F", label: "Feminino" },
              ]}
              value={currentVisitorForm.gender || "M"}
              onChange={(e) => updateCurrentVisitor({ gender: e.target.value })}
            />

            <Input
              label="Data de Nascimento (Opcional)"
              type="text"
              inputMode="numeric"
              placeholder="DD/MM/AA"
              value={currentVisitorForm.birthDateStr || ""}
              onChange={(e) => {
                let val = e.target.value.replace(/\D/g, "");
                if (val.length > 2 && val.length <= 4) {
                  val = `${val.slice(0, 2)}/${val.slice(2)}`;
                } else if (val.length > 4) {
                  val = `${val.slice(0, 2)}/${val.slice(2, 4)}/${val.slice(4, 8)}`;
                }
                updateCurrentVisitor({ birthDateStr: val });
              }}
            />

            <Input
              label="Telefone / WhatsApp (Opcional)"
              type="tel"
              placeholder="(XX) XXXXX-XXXX"
              value={currentVisitorForm.phone || ""}
              onChange={(e) => {
                let digits = e.target.value.replace(/\D/g, "");
                if (digits.length > 11) digits = digits.slice(0, 11);
                let formatted = digits;
                if (digits.length > 0) {
                  if (digits.length <= 2) {
                    formatted = `(${digits}`;
                  } else if (digits.length <= 6) {
                    formatted = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
                  } else if (digits.length <= 10) {
                    formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
                  } else {
                    formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
                  }
                }
                updateCurrentVisitor({ phone: formatted });
              }}
            />

            <Select
              label="Como conheceu a igreja?"
              options={howMetOptions}
              value={currentVisitorForm.howMet}
              onChange={(e) => updateCurrentVisitor({ howMet: e.target.value, howMetDetail: "" })}
            />

            {currentVisitorForm.howMet === "Membro" && (
              <>
                <Input
                  label="Nome do membro"
                  placeholder="Buscar membro..."
                  autoCapitalize="words"
                  value={currentVisitorForm.howMetDetail}
                  onChange={(e) => updateCurrentVisitor({ howMetDetail: e.target.value })}
                  onBlur={() => {
                    if (currentVisitorForm.howMetDetail?.trim()) {
                      updateCurrentVisitor({
                        howMetDetail: formatBrazilianPersonName(currentVisitorForm.howMetDetail),
                      });
                    }
                  }}
                  list="active-members-list"
                />
                <datalist id="active-members-list">
                  {nominalMembers.map((m) => (
                    <option key={m.id} value={m.fullName} />
                  ))}
                </datalist>
              </>
            )}

            {currentVisitorForm.howMet === "Outros" && (
              <Input
                label="Detalhes"
                placeholder="Especifique..."
                value={currentVisitorForm.howMetDetail}
                onChange={(e) => updateCurrentVisitor({ howMetDetail: e.target.value })}
              />
            )}

            <Select
              label="Grupo de referência"
              options={responsibleOrgOptions}
              value={currentVisitorForm.responsibleOrg || "Não definido"}
              onChange={(e) => updateCurrentVisitor({ responsibleOrg: e.target.value })}
            />

            <div className="pt-4 border-t border-surface-border space-y-4">
              <h4 className="text-sm font-semibold text-on-surface">Endereço <span className="font-normal text-on-surface-variant">(Opcional)</span></h4>
              
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <Input
                    placeholder="Rua"
                    value={currentVisitorForm.addressStreet || ""}
                    onChange={(e) => updateCurrentVisitor({ addressStreet: e.target.value })}
                  />
                </div>
                <div>
                  <Input
                    placeholder="Número"
                    value={currentVisitorForm.addressNumber || ""}
                    onChange={(e) => updateCurrentVisitor({ addressNumber: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Input
                    placeholder="Bairro"
                    value={currentVisitorForm.addressNeighborhood || ""}
                    onChange={(e) => updateCurrentVisitor({ addressNeighborhood: e.target.value })}
                  />
                </div>
                <div>
                  <Input
                    placeholder="Cidade"
                    value={currentVisitorForm.addressCity || ""}
                    onChange={(e) => updateCurrentVisitor({ addressCity: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>
          </StepTransition>

          <div className="flex flex-col items-center justify-center w-full py-4">
            <div className="flex items-center gap-4 text-on-surface font-semibold bg-surface-container-low px-4 py-2 rounded-full mb-2">
              <IconButton
                icon="chevron_left"
                aria-label="Visitante anterior"
                disabled={visitorFormStep === 1}
                onClick={() => {
                  setStepDir('backward');
                  setVisitorFormStep((prev: number) => Math.max(1, prev - 1));
                }}
              />
              <span className="min-w-[48px] text-center tabular-nums">
                {visitorFormStep.toString().padStart(2, "0")} /{" "}
                {Math.max(1, visitors).toString().padStart(2, "0")}
              </span>
              <IconButton
                icon="chevron_right"
                aria-label="Próximo visitante"
                disabled={visitorFormStep >= Math.max(1, visitors)}
                onClick={() => {
                  setStepDir('forward');
                  setVisitorFormStep((prev: number) => Math.min(Math.max(1, visitors), prev + 1));
                }}
              />
            </div>
            <p className="typography-caption text-on-surface-variant text-center">
              clique na seta da direita para adicionar mais visitantes
            </p>
          </div>
        </div>
      </AppBottomSheet>

      <AppDialog
        isOpen={visitorExitType !== null}
        onClose={() => setVisitorExitType(null)}
        title="Aviso"
      >
        {visitorExitType === "cancelar" ? (
          <div className="space-y-6">
            <p className="typography-body text-on-surface-variant">
              Você tem certeza que deseja cancelar e não adicionar os
              visitantes desta reunião no cadastro?
            </p>
            <div className="flex flex-col gap-3">
              <PrimaryButton
                onClick={() => {
                  setVisitorExitType(null);
                  setVisitorForms({});
                  setShowVisitorForm(false);
                  onFinish();
                }}
              >
                Sim, cancelar
              </PrimaryButton>
              <SecondaryButton
                onClick={() => setVisitorExitType(null)}
              >
                Voltar a preencher
              </SecondaryButton>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <p className="typography-body text-on-surface-variant">
              Você preencheu{" "}
              {Object.values(visitorForms).filter((v: any) => v.fullName?.trim()).length}{" "}
              de {visitors} visitantes desta reunião. Deseja continuar
              apenas com esses?
            </p>
            <div className="flex flex-col gap-3">
              <PrimaryButton
                onClick={() => onSaveAndFinish(formatVisitorFormsMap(visitorForms))}
              >
                Sim, continuar
              </PrimaryButton>
              <SecondaryButton
                onClick={() => setVisitorExitType(null)}
              >
                Voltar a preencher
              </SecondaryButton>
            </div>
          </div>
        )}
      </AppDialog>
    </>
  );
}
