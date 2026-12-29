import { NextRequest } from 'next/server';
import { handleCreateLeaderAccount } from '@/lib/server/leader-accounts';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  return handleCreateLeaderAccount(request);
}
