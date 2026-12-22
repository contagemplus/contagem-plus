import { NextRequest } from 'next/server';
import { handleAcceptInvite } from '@/lib/server/auth-handlers';

export async function POST(request: NextRequest) {
  return handleAcceptInvite(request);
}
