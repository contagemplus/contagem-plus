import { NextRequest } from 'next/server';
import {
  handleCreateRetroactivePermission,
  handleListRetroactivePermissions,
} from '@/lib/server/retroactive-permissions';

export async function GET(request: NextRequest) {
  return handleListRetroactivePermissions(request);
}

export async function POST(request: NextRequest) {
  return handleCreateRetroactivePermission(request);
}
