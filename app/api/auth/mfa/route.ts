import { NextRequest } from 'next/server';
import { handleMfaStatus } from '@/lib/server/mfa-handlers';

export async function GET(request: NextRequest) {
  return handleMfaStatus(request);
}
