import { Concurrency } from './Workflow';

export const cancelInProgressRuns: Concurrency = {
  group: '${{ github.workflow }}-${{ github.ref }}',
  'cancel-in-progress': true,
};
