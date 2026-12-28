import { Core } from '@strapi/strapi';
import { PLUGIN_ID } from '../../admin/src/pluginId';

export type PluginConfig = {
  owner: string;
  repo: string;
  workflow_id: string;
  appClientId: string;
  appPrivateKey: string;
  branch: string;
  inputs: Record<string, string>;
};

export const getPluginConfig = (strapi: Core.Strapi) =>
  strapi.config.get<PluginConfig>(`plugin::${PLUGIN_ID}`);

export const config = {
  default: () =>
    ({
      owner: '',
      repo: '',
      workflow_id: '',
      appClientId: '',
      appPrivateKey: '',
      branch: 'main',
      inputs: {},
    }) satisfies PluginConfig,
  validator(config: PluginConfig) {
    if (!config.owner) {
      throw new Error('owner is required');
    }
    if (!config.repo) {
      throw new Error('repo is required');
    }
    if (!config.workflow_id) {
      throw new Error('workflow_id is required');
    }
    if (!config.appClientId) {
      throw new Error('GitHub App client ID is required');
    }
    if (!config.appPrivateKey) {
      throw new Error('GitHub App private key is required');
    }
    if (!config.branch) {
      throw new Error('branch is required');
    }
  },
};
