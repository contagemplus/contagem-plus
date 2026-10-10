import { MaterialSymbol } from '@/components/design-system';

export function CouncilMeetingPermissionBadge({ canEdit = false }: { canEdit?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <MaterialSymbol icon={canEdit ? 'edit' : 'visibility'} />
      <span>{canEdit ? 'Pode editar informações da reunião' : 'Somente visualização'}</span>
    </div>
  );
}
