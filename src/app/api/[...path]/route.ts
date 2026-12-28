import { dispatch } from '@/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

type P = { params: Promise<{ path: string[] }> };
const h = async (req: Request, { params }: P) => dispatch(req, (await params).path);
export const GET = h, POST = h, PUT = h, DELETE = h;
