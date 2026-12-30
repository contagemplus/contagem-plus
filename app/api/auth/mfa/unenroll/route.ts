import { NextRequest } from 'next/server';
import { handleMfaUnenroll } from '@/lib/server/mfa-handlers';

export async function POST(request: NextRequest) {
  return handleMfaUnenroll(request);
}
