import type { APIRoute } from 'astro';
import { handleExpressRequest } from '../../server/bridge';

export const prerender = false;

export const ALL: APIRoute = async ({ request }) => handleExpressRequest(request);
