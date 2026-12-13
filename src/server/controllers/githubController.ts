import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError, ok } from '../utils/response.js';

/** Optional integration. Tokens stay server-side; app works without it. */
function token(): string {
  if (!env.GITHUB_TOKEN) throw new AppError('GitHub integration is not configured', 503, 'GITHUB_NOT_CONFIGURED');
  return env.GITHUB_TOKEN;
}

async function github(path: string): Promise<any> {
  let response: globalThis.Response;
  try {
    response = await fetch(`https://api.github.com${path}`, {
      headers: {
        Authorization: `Bearer ${token()}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'AYUOB-OS',
      },
    });
  } catch {
    throw new AppError('Could not reach GitHub', 502, 'GITHUB_UNAVAILABLE');
  }
  if (!response.ok) throw new AppError(`GitHub request failed (${response.status})`, response.status, 'GITHUB_ERROR');
  return response.json();
}

export const githubController = {
  async repos(_req: Request, res: Response) {
    const data = await github('/user/repos?sort=updated&per_page=30');
    ok(res, data.map((r: any) => ({
      id: r.id, name: r.name, full_name: r.full_name, description: r.description,
      html_url: r.html_url, language: r.language, updated_at: r.updated_at,
      private: r.private, default_branch: r.default_branch, stars: r.stargazers_count,
    })));
  },
  async repo(req: Request, res: Response) {
    const { owner, repo } = req.params;
    const r = await github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
    ok(res, {
      id: r.id, name: r.name, full_name: r.full_name, description: r.description,
      html_url: r.html_url, language: r.language, updated_at: r.updated_at,
      private: r.private, default_branch: r.default_branch, stars: r.stargazers_count,
      open_issues: r.open_issues_count,
    });
  },
  async commits(req: Request, res: Response) {
    const { owner, repo } = req.params;
    const data = await github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?per_page=10`);
    ok(res, data.map((c: any) => ({
      sha: c.sha,
      message: c.commit?.message ?? '',
      date: c.commit?.author?.date ?? null,
      author: c.author?.login ?? c.commit?.author?.name ?? 'unknown',
      html_url: c.html_url,
    })));
  },
};
