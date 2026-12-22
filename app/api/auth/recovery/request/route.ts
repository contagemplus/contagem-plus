import { NextRequest } from 'next/server';
import { handleRecoveryRequest } from '@/lib/server/auth-handlers';

export async function POST(request: NextRequest) {
  return handleRecoveryRequest(request);
}
