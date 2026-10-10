'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Card, PrimaryButton, Input } from '@/components/design-system';

const StakeConferenceSessionEditor = dynamic(
  () => import('@/components/stake/conferences/stake-conference-session-editor').then((mod) => mod.StakeConferenceSessionEditor),
  { ssr: false }
);
import { createStakeConferenceSession, getStakeConferenceDetail, createConferenceAssignment, createConferenceAttendance, getStakeConferenceContent, updateStakeConferenceContent, addStakeConferenceSessionSpeaker, getStakeConferenceSessionSpeakers, updateStakeConferenceSession } from '@/lib/services/stake-conferences';

export default function GerenciarConferenciaPage() {
  const params = useParams();
  const id = String(params.id);
  const data = getStakeConferenceDetail(id);
  const { conference, sessions, assignments, attendances } = data;
  const [title, setTitle] = useState('');
  const [assignmentType, setAssignmentType] = useState('Recepção');
  const [attendanceUnit, setAttendanceUnit] = useState('');
  const existingContent = getStakeConferenceContent(id);
  const [attendanceQuantity, setAttendanceQuantity] = useState('');
  const [devotionalSpeaker, setDevotionalSpeaker] = useState(existingContent?.devotionalSpeaker || '');
  const [devotionalSummary, setDevotionalSummary] = useState(existingContent?.devotionalSummary || '');
  const [openingPrayer, setOpeningPrayer] = useState(existingContent?.openingPrayer || '');
  const [closingPrayer, setClosingPrayer] = useState(existingContent?.closingPrayer || '');
  const [sessionSpeakerName, setSessionSpeakerName] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [generalNotes, setGeneralNotes] = useState(existingContent?.generalNotes || '');
  const [editingSessionId, setEditingSessionId] = useState('');
  const [sessionTheme, setSessionTheme] = useState('');
  const [sessionScripture, setSessionScripture] = useState('');
  const [sessionAuthority, setSessionAuthority] = useState('');
  const [sessionLocation, setSessionLocation] = useState('');
  const [sessionOnlineUrl, setSessionOnlineUrl] = useState('');
  const [selectedSession, setSelectedSession] = useState<any>(null);



  function loadSessionForEdit(session:any) {
    setEditingSessionId(session.id);
    setSessionTheme(session.theme || '');
    setSessionScripture(session.scripture || '');
    setSessionAuthority(session.presidingAuthority || '');
    setSessionLocation(session.location || '');
    setSessionOnlineUrl(session.onlineUrl || '');
  }

  function saveSelectedSession() { if(!selectedSession) return; updateStakeConferenceSession(selectedSession); window.location.reload(); }

  function saveSessionData() {
    const session = sessions.find((item:any) => item.id === editingSessionId);
    if (!session) return;
    updateStakeConferenceSession({
      ...session,
      theme: sessionTheme,
      scripture: sessionScripture,
      presidingAuthority: sessionAuthority,
      location: sessionLocation,
      onlineUrl: sessionOnlineUrl,
    });
    window.location.reload();
  }

  function addAssignment() {
    if (!assignmentType.trim()) return;
    createConferenceAssignment({
      conferenceId: id,
      type: assignmentType,
      notes: ''
    });
    setAssignmentType('');
    window.location.reload();
  }

  function addAttendance() {
    const quantity = Number(attendanceQuantity);
    if (!attendanceUnit.trim() || !Number.isFinite(quantity)) return;
    createConferenceAttendance({
      conferenceId: id,
      unitId: attendanceUnit,
      quantity
    });
    setAttendanceUnit('');
    setAttendanceQuantity('');
    window.location.reload();
  }

  function saveContent() {
    updateStakeConferenceContent(id, {
      devotionalSpeaker,
      devotionalSummary,
      openingPrayer,
      closingPrayer,
      generalNotes
    });
    window.location.reload();
  }

  function addSession() {
    if (!title.trim()) return;
    createStakeConferenceSession(id, {
      title,
      type: 'general_session',
      date: new Date().toISOString().slice(0, 10),
    });
    setTitle('');
    window.location.reload();
  }

  function addSpeaker() {
    if (!selectedSessionId || !sessionSpeakerName.trim()) return;
    addStakeConferenceSessionSpeaker(selectedSessionId, {
      name: sessionSpeakerName,
      order: getStakeConferenceSessionSpeakers(selectedSessionId).length,
    });
    setSessionSpeakerName('');
    window.location.reload();
  }

  return (
    <div className="space-y-5">
      <Link href={`/estaca/sumo/conferencias/${id}`} className="text-sm">
        Voltar para conferência
      </Link>

      <header>
        <h1 className="text-2xl font-bold">Gerenciar conferência</h1>
        <p className="text-sm text-on-surface-variant">
          Administração da programação, sessões e registros.
        </p>
      </header>

      <Card className="p-5 space-y-2">
        <h2 className="font-semibold">Informações gerais</h2>
        <p>{conference?.title}</p>
        {conference?.theme && <p>Tema: {conference.theme}</p>}
        <p>Status: {conference?.status}</p>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Conteúdo da ata</h2>
        <Input label="Pessoa que deixou a devocional" value={devotionalSpeaker} onChange={(e:any)=>setDevotionalSpeaker(e.target.value)} />
        <Input label="Resumo da devocional" value={devotionalSummary} onChange={(e:any)=>setDevotionalSummary(e.target.value)} />
        <Input label="Oração inicial" value={openingPrayer} onChange={(e:any)=>setOpeningPrayer(e.target.value)} />
        <Input label="Oração final" value={closingPrayer} onChange={(e:any)=>setClosingPrayer(e.target.value)} />
        <Input label="Observações gerais" value={generalNotes} onChange={(e:any)=>setGeneralNotes(e.target.value)} />
        <PrimaryButton onClick={saveContent}>Salvar informações</PrimaryButton>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Sessões da conferência</h2>
        {sessions.length === 0 && <p className="text-sm">Nenhuma sessão cadastrada.</p>}
        {sessions.map(session => (
          <div key={session.id} className="border rounded-xl p-3">
            <button type="button" className="font-medium text-left" onClick={()=>setSelectedSession(session)}>{session.title}</button>
            <p className="text-sm">{session.date} {session.startTime || ''}</p>
            {session.location && <p className="text-sm">{session.location}</p>}
          </div>
        ))}
        <StakeConferenceSessionEditor session={selectedSession} onChange={setSelectedSession} onSave={saveSelectedSession} />
        <Input
          label="Nova sessão"
          value={title}
          onChange={(e:any)=>setTitle(e.target.value)}
        />
        <PrimaryButton onClick={addSession}>Adicionar sessão</PrimaryButton>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold mb-3">Designações</h2>
        {assignments.map((item:any)=><div key={item.id} className="border rounded-xl p-3 text-sm">{item.type}</div>)}
        {assignments.length === 0 && <p className="text-sm">Nenhuma designação cadastrada.</p>}
        <Input label="Responsabilidade" value={assignmentType} onChange={(e:any)=>setAssignmentType(e.target.value)} />
        <PrimaryButton onClick={addAssignment}>Adicionar designação</PrimaryButton>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold mb-3">Frequência da conferência</h2>
        {attendances.map((item:any)=><div key={item.id} className="border rounded-xl p-3 text-sm">{item.unitId}: {item.quantity}</div>)}
        {attendances.length === 0 && <p className="text-sm">Nenhum registro numérico cadastrado.</p>}
        <Input label="Unidade" value={attendanceUnit} onChange={(e:any)=>setAttendanceUnit(e.target.value)} />
        <Input label="Quantidade" value={attendanceQuantity} onChange={(e:any)=>setAttendanceQuantity(e.target.value)} />
        <PrimaryButton onClick={addAttendance}>Registrar frequência</PrimaryButton>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Sessões da conferência</h2>
        <p className="text-sm text-on-surface-variant">
          Configure informações administrativas de cada sessão.
        </p>
        {sessions.map((session:any)=>(
          <div key={session.id} className="border rounded-xl p-3 space-y-2">
            <div className="font-medium">{session.title}</div>
            <div className="text-sm">{session.date} {session.startTime || ''}</div>
            <PrimaryButton onClick={()=>loadSessionForEdit(session)}>Editar sessão</PrimaryButton>
          </div>
        ))}
        {editingSessionId && (
          <div className="space-y-2 border-t pt-3">
            <Input label="Autoridade presidente" value={sessionAuthority} onChange={(e:any)=>setSessionAuthority(e.target.value)} />
            <Input label="Tema" value={sessionTheme} onChange={(e:any)=>setSessionTheme(e.target.value)} />
            <Input label="Escritura" value={sessionScripture} onChange={(e:any)=>setSessionScripture(e.target.value)} />
            <Input label="Local" value={sessionLocation} onChange={(e:any)=>setSessionLocation(e.target.value)} />
            <Input label="Link de transmissão" value={sessionOnlineUrl} onChange={(e:any)=>setSessionOnlineUrl(e.target.value)} />
            <PrimaryButton onClick={saveSessionData}>Salvar sessão</PrimaryButton>
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Oradores das sessões</h2>
        <p className="text-sm text-on-surface-variant">
          Adicione os participantes da programação da sessão.
        </p>
        <select className="w-full border rounded p-2" value={selectedSessionId} onChange={(e)=>setSelectedSessionId(e.target.value)}>
          <option value="">Selecionar sessão</option>
          {sessions.map((session)=>(
            <option key={session.id} value={session.id}>{session.title}</option>
          ))}
        </select>
        <Input value={sessionSpeakerName} onChange={(e:any)=>setSessionSpeakerName(e.target.value)} placeholder="Nome do orador" />
        <PrimaryButton onClick={addSpeaker}>Adicionar orador</PrimaryButton>
        {selectedSessionId && getStakeConferenceSessionSpeakers(selectedSessionId).map((speaker)=>(
          <div key={speaker.id} className="text-sm">{speaker.name}</div>
        ))}
      </Card>
    </div>
  );
}
