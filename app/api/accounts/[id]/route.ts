import { NextRequest } from 'next/server';
import { handleUpdateLeaderAccount } from '@/lib/server/leader-accounts';

export const runtime = 'nodejs';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleUpdateLeaderAccount(request, id);
}
