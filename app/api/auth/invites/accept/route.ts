import { NextRequest } from 'next/server';
import { handleAcceptInvite, handleInspectInvite } from '@/lib/server/auth-handlers';

export async function GET(request: NextRequest) {
  return handleInspectInvite(request);
}

export async function POST(request: NextRequest) {
  return handleAcceptInvite(request);
}
