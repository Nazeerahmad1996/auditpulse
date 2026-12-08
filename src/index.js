import Resolver from '@forge/resolver';
import {
  exportAuditPacketCsv,
  getBootstrapContext,
  getGraphState,
  getIssueCompliance,
  resetDemoState,
  resolveDrift,
  seedDemoScenario,
  simulateDrift
} from './engine/complianceEngine';

const resolver = new Resolver();

resolver.define('getBootstrapContext', async ({ context }) => {
  return getBootstrapContext(context || {});
});

resolver.define('getGraphState', async ({ context }) => {
  return getGraphState(context || {});
});

resolver.define('getIssueCompliance', async ({ payload, context }) => {
  return getIssueCompliance(payload || {}, context || {});
});

resolver.define('seedDemoScenario', async ({ payload, context }) => {
  return seedDemoScenario(payload || {}, context || {});
});

resolver.define('resolveDrift', async ({ payload, context }) => {
  return resolveDrift(payload || {}, context || {});
});

resolver.define('simulateDrift', async ({ payload, context }) => {
  return simulateDrift(payload || {}, context || {});
});

resolver.define('resetDemoState', async () => {
  return resetDemoState();
});

resolver.define('exportAuditPacketCsv', async ({ context }) => {
  return exportAuditPacketCsv(context || {});
});

export const handler = resolver.getDefinitions();
