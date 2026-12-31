import { NextRequest } from 'next/server';
import { handleValidateRetroactivePermission } from '@/lib/server/retroactive-permissions';

export async function GET(request: NextRequest) {
  return handleValidateRetroactivePermission(request);
}
