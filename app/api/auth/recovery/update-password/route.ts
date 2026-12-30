import { NextRequest } from 'next/server';
import { handleRecoveryUpdatePassword } from '@/lib/server/auth-handlers';

export async function POST(request: NextRequest) {
  return handleRecoveryUpdatePassword(request);
}
