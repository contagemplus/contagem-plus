import { NextRequest } from 'next/server';
import { handleMfaEnroll } from '@/lib/server/mfa-handlers';

export async function POST(request: NextRequest) {
  return handleMfaEnroll(request);
}
