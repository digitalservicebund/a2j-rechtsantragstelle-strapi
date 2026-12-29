import { createSign } from 'node:crypto';
import type { Core } from '@strapi/strapi';
import { getPluginConfig, type PluginConfig } from './config';

const GITHUB_API = 'https://api.github.com';
const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;

// Module-level so the cache is shared even if the service factory is called more than once
let cachedInstallationId: number | undefined;
let cachedToken: { value: string; expiresAt: number } | undefined;

const base64url = (input: string) => Buffer.from(input).toString('base64url');

// Short-lived JWT identifying the GitHub App, used only to request installation tokens
// See https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app
const createAppJwt = (clientId: string, privateKey: string) => {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: clientId }));
  // Secret stores sometimes keep the PEM on a single line with escaped newlines
  const pem = privateKey.replace(/\\n/g, '\n');
  const signature = createSign('RSA-SHA256').update(`${header}.${payload}`).sign(pem, 'base64url');
  return `${header}.${payload}.${signature}`;
};

const requestAsApp = async <T>(jwt: string, url: string, init: RequestInit = {}) => {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${jwt}` },
  });
  if (!response.ok) {
    throw new Error(`GitHub App request ${init.method ?? 'GET'} ${url} failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
};

// Installation access token scoped to the target repo with actions:write, cached until shortly before it expires
const getAuthToken = async ({ owner, repo, appClientId, appPrivateKey }: PluginConfig) => {
  if (cachedToken && cachedToken.expiresAt - TOKEN_REFRESH_MARGIN_MS > Date.now()) {
    return cachedToken.value;
  }

  const jwt = createAppJwt(appClientId, appPrivateKey);

  if (cachedInstallationId === undefined) {
    const installation = await requestAsApp<{ id: number }>(
      jwt,
      `${GITHUB_API}/repos/${owner}/${repo}/installation`
    );
    cachedInstallationId = installation.id;
  }

  const { token, expires_at } = await requestAsApp<{ token: string; expires_at: string }>(
    jwt,
    `${GITHUB_API}/app/installations/${cachedInstallationId}/access_tokens`,
    {
      method: 'POST',
      body: JSON.stringify({ repositories: [repo], permissions: { actions: 'write' } }),
    }
  );
  cachedToken = { value: token, expiresAt: Date.parse(expires_at) };
  return token;
};

const githubHeaders = async (config: PluginConfig) => ({
  Accept: 'application/vnd.github.v3+json',
  Authorization: `Bearer ${await getAuthToken(config)}`,
});

// Retries once with a fresh token if GitHub rejects the cached one
const githubFetch = async (config: PluginConfig, url: string, init: RequestInit = {}) => {
  const send = async () => fetch(url, { ...init, headers: await githubHeaders(config) });
  const response = await send();
  if (response.status !== 401) return response;
  cachedToken = undefined;
  return send();
};

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async listWorkflows() {
    const config = getPluginConfig(strapi);
    const { owner, repo, workflow_id, branch } = config;

    let url = `${GITHUB_API}/repos/${owner}/${repo}/actions/workflows/${workflow_id}/runs?branch=${branch}`;

    return githubFetch(config, url)
      .then((response) => response.json() as Promise<Record<string, unknown>>)
      .catch((error) => {
        console.error('Error:', error);
      });
  },

  async trigger() {
    const config = getPluginConfig(strapi);
    const { owner, repo, workflow_id, branch: ref, inputs } = config;

    // Ideally, we would pass the strapi username to the workflow dispatch to display later
    // However, there currently is no way to retrieve the inputs of a workflows: https://github.com/orgs/community/discussions/73223
    const data = { ref, inputs };

    const url = `${GITHUB_API}/repos/${owner}/${repo}/actions/workflows/${workflow_id}/dispatches`;
    return githubFetch(config, url, {
      method: 'POST',
      body: JSON.stringify(data),
    })
      .then((response) => ({ success: response.status === 204 }))
      .catch((error) => ({ success: false, error }));
  },

  async cancel(cancelUrl?: string) {
    if (!cancelUrl) return { success: false, error: 'Missing cancel URL' };

    const config = getPluginConfig(strapi);
    // cancelUrl comes from the client: never send our token anywhere but this repo's runs
    if (!cancelUrl.startsWith(`${GITHUB_API}/repos/${config.owner}/${config.repo}/actions/runs/`)) {
      return { success: false, error: 'Invalid cancel URL' };
    }

    // GitHub answers 202 Accepted: the run is only cancelled some time later
    return githubFetch(config, cancelUrl, { method: 'POST' })
      .then((response) =>
        response.status === 202
          ? { success: true }
          : { success: false, error: `GitHub responded with status ${response.status}` }
      )
      .catch((error) => ({ success: false, error: String(error) }));
  },
});
