import { execSync } from 'child_process';
import path from 'path';
import { Mode } from '@tooling/common-tasks.gulp';
import TsconfigPathsPlugin from 'tsconfig-paths-webpack-plugin';
import webpack, { Configuration } from 'webpack';
import packageInfo from '../package.json';
import { di } from '@wessberg/di-compiler';
import * as TS from 'typescript';

/**
 * DI-Compiler's transformers hold on to the type checker of the program they
 * were created with, but ts-loader keeps replacing its program as a build goes
 * on. Once it does, the checker no longer recognizes the files being emitted,
 * DIContainer calls stop being found, and they're left untransformed. The
 * result is a bundle that throws at startup, and only for some builds.
 *
 * So, recreate DI-Compiler's transformers whenever ts-loader's program
 * changes. The `before` and `after` transformers share state for each file, so
 * both always come from the same instance.
 */
const diTransformers = (
  initialProgram: TS.Program,
  getProgram?: () => TS.Program,
): TS.CustomTransformers => {
  let current: {
    program: TS.Program;
    transformers: ReturnType<typeof di>;
  };
  const transformersForCurrentProgram = () => {
    const program = getProgram?.() ?? initialProgram;
    if (current?.program !== program) {
      current = { program, transformers: di({ program }) };
    }
    return current.transformers;
  };
  const applying =
    (
      select: (
        transformers: ReturnType<typeof di>,
      ) => TS.TransformerFactory<TS.SourceFile>[],
    ): TS.TransformerFactory<TS.SourceFile> =>
    (context) =>
    (sourceFile) =>
      select(transformersForCurrentProgram()).reduce(
        (file, factory) => factory(context)(file),
        sourceFile,
      );

  return {
    before: [applying((transformers) => transformers.before)],
    after: [applying((transformers) => transformers.after)],
  };
};

const commitHash = () =>
  execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).substr(0, 8);

const getAppVersion = () => {
  if (process.env.NIGHTLY?.toLowerCase() === 'true') {
    const appVersion = `${packageInfo.version}-nightly+${commitHash()}`;
    console.log(`Detected nightly build. Using app version: ${appVersion}`);
    return appVersion;
  } else {
    return packageInfo.version;
  }
};
export const webpackMode = (mode: Mode): Configuration['mode'] => {
  if (mode === 'test') {
    return 'production';
  }
  return mode;
};
const devtool = (mode: Mode): Configuration['devtool'] => {
  if (mode === 'development') {
    return 'eval-cheap-module-source-map';
  }
  return 'source-map';
};

const platforms = [
  'Android',
  'Electron',
  'iOS',
  'Web',
  'Screenshotter',
  'Test',
] as const;
export type Platform = (typeof platforms)[number];

export default (
  mode: Mode,
  platformName: Platform,
  tsLoaderOptions: Record<string, unknown> = {
    projectReferences: true,
    transpileOnly: false,
  },
): Configuration => {
  if (!platforms.includes(platformName)) {
    throw new Error(`Invalid platform: ${platformName}`);
  }

  return {
    mode: webpackMode(mode),
    cache: mode === 'development',
    devtool: devtool(mode),
    resolve: {
      plugins: [new TsconfigPathsPlugin()],
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.json', '.wasm'],
    },
    module: {
      rules: [
        {
          test: /\.(tsx?)$/,
          exclude: [/node_modules/],
          loader: 'ts-loader',
          options: {
            ...tsLoaderOptions,
            compiler: 'typescript',
            getCustomTransformers: diTransformers,
          },
        },
        {
          test: /\.css$/,
          include: [/@mui\/.+/, /@fontsource\/.+/],
          use: ['style-loader', 'css-loader'],
        },
        {
          test: /\.(jpe?g|png|gif|ico|eot|ttf|woff2?)(\?v=\d+\.\d+\.\d+)?$/i,
          type: 'asset/resource',
        },
        {
          test: /\.svg$/,
          include: [/packages\/renderer\/main/],
          use: ['@svgr/webpack', 'raw-loader'],
        },
        {
          test: /\.grammar$/,
          loader: require.resolve(path.resolve(__dirname, 'grammar-loader.js')),
        },
        {
          test: /.aff$|.dic$/,
          include: [/dictionary-en/],
          use: 'raw-loader',
        },
      ],
    },
    plugins: [
      new webpack.DefinePlugin({
        'process.env.IS_UNDER_TEST': JSON.stringify(
          mode === 'test' || platformName === 'Test',
        ),
        'process.env.APP_VERSION': JSON.stringify(getAppVersion()),
        'process.env.APP_HOMEPAGE': JSON.stringify(packageInfo.homepage),
        'process.env.APP_AUTHOR': JSON.stringify(packageInfo.author.name),
        'process.env.APP_PLATFORM': JSON.stringify(platformName),
        'process.env.IMPORT_META_URL': 'import.meta.url',
      }),
    ],
  };
};
