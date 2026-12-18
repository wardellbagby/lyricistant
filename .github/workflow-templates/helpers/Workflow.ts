import {
  Job as RealJob,
  Step as RealStep,
  Workflow as RealWorkflow,
} from '@wardellbagby/gh-workflow-gen';
import * as versions from './versions';

export type Job = RealJob<typeof versions>;
export type Step = RealStep<typeof versions>;

export interface Concurrency {
  group: string;
  'cancel-in-progress'?: boolean | string;
}

// gh-workflow-gen's Workflow type has no `concurrency`, but writeWorkflow
// serializes any extra keys as-is.
export type Workflow = RealWorkflow<typeof versions> & {
  concurrency?: Concurrency;
};
