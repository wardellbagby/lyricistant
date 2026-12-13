import { ChildProcess, spawn as nodeSpawn, SpawnOptions } from 'child_process';
import path from 'path';
import { Config } from '@jest/types';
import { deleteAsync as del } from 'del';
import { pathsToModuleNameMapper } from 'ts-jest';
import { compilerOptions } from '../tsconfig.json';

export const rootDirectory = path.resolve(__dirname, '..');
export type Mode = 'development' | 'production' | 'test';

export const getOutputDirectory = (mode: Mode, appDirectory: string) =>
  path.resolve(appDirectory, 'dist', mode);

export const cleanBuildDirectory = () =>
  del(path.resolve(__dirname, '..', 'build'));

type TestType = 'node' | 'jsdom';
const getJestEnv = (type: TestType): string => {
  if (type === 'jsdom') {
    return require.resolve('./jsdom-jest-env');
  } else {
    return 'node';
  }
};

const modulesToTransform = [
  'retext',
  'retext-spell',
  'unified',
  'bail',
  'is-plain-obj',
  'trough',
  'vfile',
  'unist-util-stringify-position',
  'unherit',
  'parse-latin',
  'nlcst-to-string',
  'unist-util-modify-children',
  'array-iterate',
  'unist-util-visit-children',
  'unist-util-visit',
  'unist-util-is',
  'unist-util-position',
  'nlcst-is-literal',
  'quotation',
  '@octokit/.+',
  'universal-user-agent',
  'before-after-hook',
  'devlop',
  'react-error-boundary',
];

const getLabel = (type: TestType): string => {
  switch (type) {
    case 'node':
    case 'jsdom':
      return 'Unit';
    default:
      throw new Error(`Unknown type: ${type}`);
  }
};

const getTimeout = (): number => {
  if (process.env.CI) {
    return 30_000;
  }

  return 10_000;
};

export const getBaseJestConfig = (options: {
  name: string;
  type: TestType;
}): Config.InitialOptions => {
  const baseConfig: Config.InitialOptions = {
    displayName: `${getLabel(options.type)} - ${options.name}`,
    verbose: true,
    moduleNameMapper: {
      ...pathsToModuleNameMapper(compilerOptions.paths, {
        prefix: `${rootDirectory}/`,
      }),
      '^lodash-es$': 'lodash',
    },
    moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
    moduleDirectories: [rootDirectory, 'node_modules'],
    testTimeout: getTimeout(),
    setupFilesAfterEnv: [
      'jest-extended/all',
      path.resolve(__dirname, 'jest-test-setup.ts'),
    ],
  };

  return {
    ...baseConfig,
    moduleNameMapper: {
      // The order here matters. First match is always picked.
      '^.+\\.(png|css|scss)$': 'identity-obj-proxy',
      '^.+\\.svg$': path.resolve(__dirname, 'jest-svg-mock.js'),
      '^.+\\.grammar$': path.resolve(__dirname, 'grammar-mock.js'),
      ...baseConfig.moduleNameMapper,
    },
    testEnvironment: getJestEnv(options.type),
    fakeTimers: {
      advanceTimers: true,
      enableGlobally: true,
    },
    transformIgnorePatterns: [
      `.*/?node_modules/(?!${modulesToTransform.join('|')})`,
    ],
    transform: {
      '\\.[jt]sx?$': 'ts-jest',
    },
  };
};

export const jest = (project: string, env?: NodeJS.ProcessEnv) =>
  spawn('npx', ['jest', '--projects', project], {
    env: {
      ...env,
      NODE_OPTIONS: '--no-deprecation',
    },
  });

/**
 * Runs the UI tests of a single platform with Playwright. Any extra args (e.g.,
 * `--repeat-each=10` or `--project=Chromium*`) are forwarded after a `--`.
 */
export const playwright = (config: string, env?: NodeJS.ProcessEnv) =>
  spawn(
    'npx',
    ['playwright', 'test', '--config', config, ...getForwardedArgs()],
    { env: { ...env, NODE_OPTIONS: '--no-deprecation' } },
  );

const getForwardedArgs = (): string[] => {
  const separator = process.argv.indexOf('--');
  return separator === -1 ? [] : process.argv.slice(separator + 1);
};

export const spawn = (
  command: string,
  args?: string[],
  options?: SpawnOptions,
): ChildProcess => {
  const optionsWithCwd: SpawnOptions = {
    cwd: rootDirectory,
    stdio: 'inherit',
    ...options,
    env: {
      ...process.env,
      ...options?.env,
    },
  };
  const childProcess = nodeSpawn(command, args, optionsWithCwd);

  console.log(`Running command: ${childProcess.spawnargs.join(' ')}`);

  childProcess.on('exit', (code) => {
    console.log('Process exited with code ' + code?.toString());
  });

  return childProcess;
};
