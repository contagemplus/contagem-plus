import { NextRequest } from 'next/server';
import {
  handleDeleteLeaderInvite,
  handleRegenerateLeaderInvite,
} from '@/lib/server/leader-accounts';

export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleRegenerateLeaderInvite(request, id);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleDeleteLeaderInvite(request, id);
}
