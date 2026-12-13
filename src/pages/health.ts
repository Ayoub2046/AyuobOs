import type { APIRoute } from 'astro';
import { handleExpressRequest } from '../server/bridge';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => handleExpressRequest(request);
export const HEAD: APIRoute = async ({ request }) => handleExpressRequest(request);
