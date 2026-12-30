import { NextRequest } from 'next/server';
import { handleMfaVerify } from '@/lib/server/mfa-handlers';

export async function POST(request: NextRequest) {
  return handleMfaVerify(request);
}
