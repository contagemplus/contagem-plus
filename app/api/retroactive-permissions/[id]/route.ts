import { NextRequest } from 'next/server';
import { handleRevokeRetroactivePermission } from '@/lib/server/retroactive-permissions';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleRevokeRetroactivePermission(request, id);
}
