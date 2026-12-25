import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, getPrismaClient, claimNextRenderJobPg } from '@simplyytr/core';

export async function GET(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const shouldClaim = searchParams.get('claim') === '1';
  const prisma = await getPrismaClient();

  if (!prisma) {
    return NextResponse.json({ persistence: 'IN_MEMORY', job: null, jobs: [] });
  }

  if (shouldClaim && auth.flow === 'worker') {
    const job = await claimNextRenderJobPg(prisma, 'api-worker');
    return NextResponse.json({ job });
  }

  const jobs = await prisma.renderJob.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return NextResponse.json({ persistence: 'POSTGRES_PRISMA', jobs });
}
