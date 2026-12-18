import { basicSetup } from './helpers/basicSetup';
import { cancelInProgressRuns } from './helpers/cancelInProgressRuns';
import { npm } from './helpers/local-tasks';
import { androidUiTest, uiTest, unitTest } from './helpers/test';
import { Job, Workflow } from './helpers/Workflow';
import { defaultRunner } from './Runners';

const lint: Job = {
  name: 'Lint',
  'runs-on': defaultRunner,
  steps: [
    ...basicSetup(),
    {
      name: 'Run Lint',
      run: npm('lint'),
    },
  ],
};
export const continuousIntegration: Workflow = {
  name: 'Continuous Integration',
  on: {
    push: {
      branches: ['main'],
    },
    pull_request: {
      branches: ['main'],
    },
  },
  concurrency: cancelInProgressRuns,
  jobs: {
    uiTest: {
      ...uiTest,
    },
    androidUiTest: {
      ...androidUiTest,
    },
    unitTest: {
      ...unitTest,
    },
    lint,
  },
};
