import { promises as fs } from 'fs';
import path from 'path';
import rendererWebpackConfig from '@lyricistant/renderer/webpack.config';
import { cleanBuildDirectory, Mode, spawn } from '@tooling/common-tasks.gulp';
import defaultWebpackConfig, {
  Platform,
} from '@tooling/default.webpack.config';
import { deleteAsync as del } from 'del';
import { parallel, series } from 'gulp';
import webpack, { Configuration } from 'webpack';
import WebpackDevServer from 'webpack-dev-server';
import { merge } from 'webpack-merge';

type CapacitorCommand = 'add' | 'run' | 'sync' | 'open';
type CapacitorPlatform = 'android' | 'ios';

const outputDir = path.resolve(__dirname, 'dist');
// The browser-served test bundle used to emulate iOS in the UI tests.
const testOutputDir = path.resolve(outputDir, 'test');
// The bundle that gets packaged into the debug APK the Android UI tests drive.
const testAndroidOutputDir = path.resolve(outputDir, 'test-android');

const cleanMobile = () => del(outputDir);
const cleanTestMobile = () => del([testOutputDir, testAndroidOutputDir]);

const defaultEntry = './apps/mobile/main/index.ts';
/** The iOS UI tests' own entry, which keeps lyrics in memory. */
const testIOSEntry = './apps/mobile/test/ios/entry.ts';

const createWebpackConfig = async (
  mode: Mode,
  platform: Platform,
  output: string = outputDir,
  entry: string = defaultEntry,
) =>
  merge<Configuration>(
    {
      entry: {
        renderer: entry,
      },
      output: {
        path: output,
      },
      devtool: 'inline-source-map',
    },
    rendererWebpackConfig(),
    defaultWebpackConfig(mode, platform),
  );

const copyHtmlFileTo = (output: string) => async () => {
  await fs.mkdir(output, { recursive: true });
  await fs.copyFile(
    path.resolve('packages/renderer/main/index.html'),
    path.resolve(output, 'index.html'),
  );
};
const copyMobileHtmlFile = copyHtmlFileTo(outputDir);

const bundleMobile =
  (
    platform: Platform,
    mode: Mode = 'production',
    output: string = outputDir,
    entry: string = defaultEntry,
  ) =>
  async () => {
    const config = await createWebpackConfig(mode, platform, output, entry);

    return new Promise<undefined>((resolve, reject) => {
      webpack(config, (error, stats) => {
        if (error) {
          reject(error);
        }
        if (stats.hasErrors()) {
          reject(stats.toString());
        }
        resolve(undefined);
      });
    });
  };

const runWebServer = (platform: Platform) => async () => {
  const config = await createWebpackConfig('development', platform);

  const server = new WebpackDevServer(
    {
      port: 8080,
      hot: true,
      static: config.output.path,
      host: '0.0.0.0',
    },
    webpack(config),
  );
  return server.start();
};

const cap =
  (
    command: CapacitorCommand,
    platform: CapacitorPlatform,
    options?: { development?: boolean; targetEnvVar?: string },
  ) =>
  () => {
    // `cap run` prompts for a device when it isn't told which to use, which
    // needs an interactive terminal. The target env var skips that prompt.
    const target = options?.targetEnvVar && process.env[options.targetEnvVar];
    const targetArgs = target ? ['--target-name', target] : [];
    return spawn('node_modules/.bin/cap', [command, platform, ...targetArgs], {
      env: {
        ...process.env,
        NODE_ENV: options?.development ? 'development' : 'production',
      },
    });
  };

/** Set to the name of a simulator (e.g., "iPhone 18 Pro") to run on. */
const IOS_TARGET_ENV_VAR = 'IOS_TARGET';
/** Set to the name of an emulator (e.g., "Medium Phone") to run on. */
const ANDROID_TARGET_ENV_VAR = 'ANDROID_TARGET';

const runIOS = cap('run', 'ios', {
  development: true,
  targetEnvVar: IOS_TARGET_ENV_VAR,
});
const runAndroid = cap('run', 'android', {
  development: true,
  targetEnvVar: ANDROID_TARGET_ENV_VAR,
});

const buildAndroidApp = series(
  () =>
    spawn('./gradlew', [':clean'], {
      cwd: path.resolve('apps/mobile/android'),
    }),
  () =>
    spawn('./gradlew', [':app:assembleRelease'], {
      cwd: path.resolve('apps/mobile/android'),
    }),
  async () => {
    const androidDist = path.resolve('apps/mobile/android/dist');
    await del(androidDist);
    await fs.mkdir(androidDist);
    await fs.copyFile(
      path.resolve(
        'apps/mobile/android/app/build/outputs/apk/release/app-release.apk',
      ),
      path.resolve(androidDist, 'lyricistant.apk'),
    );
  },
);

const buildIOSApp = series(
  async () => {
    await del(path.resolve('apps/mobile/ios/build/'));
    await del(path.resolve('apps/mobile/ios/dist/'));
  },
  () =>
    spawn('xcodebuild', [
      '-workspace',
      path.resolve('apps/mobile/ios/App/App.xcworkspace'),
      '-scheme',
      'Lyricistant',
      '-configuration',
      'Release',
      '-archivePath',
      path.resolve('apps/mobile/ios/build/lyricistant.xcarchive'),
      'archive',
    ]),
  () =>
    spawn('xcodebuild', [
      '-exportArchive',
      '-archivePath',
      path.resolve('apps/mobile/ios/build/lyricistant.xcarchive'),
      '-exportPath',
      path.resolve('apps/mobile/ios/dist'),
      '-exportOptionsPlist',
      path.resolve('apps/mobile/ios/export.plist'),
    ]),
);

export const bundleAndroid = series(
  cleanBuildDirectory,
  cleanMobile,
  copyMobileHtmlFile,
  bundleMobile('Android'),
  cap('sync', 'android'),
);
export const bundleIOS = series(
  cleanBuildDirectory,
  cleanMobile,
  copyMobileHtmlFile,
  bundleMobile('iOS'),
  cap('sync', 'ios'),
);

export const startAndroid = series(
  cleanMobile,
  copyMobileHtmlFile,
  parallel(runWebServer('Android'), runAndroid),
);
export const startIOS = series(
  cleanMobile,
  copyMobileHtmlFile,
  parallel(runWebServer('iOS'), runIOS),
);

export const buildAndroid = series(bundleAndroid, buildAndroidApp);
export const buildIOS = series(bundleIOS, buildIOSApp);

/**
 * Builds the Mobile bundle in test mode, to be served from a plain browser. The
 * iOS UI tests use this to emulate an iPhone with Playwright's WebKit, since
 * Playwright can't drive a real iOS WebView.
 */
export const buildTestIOS = series(
  cleanBuildDirectory,
  cleanTestMobile,
  copyHtmlFileTo(testOutputDir),
  bundleMobile('Test', 'test', testOutputDir, testIOSEntry),
);

/**
 * Builds a debuggable APK that contains the test bundle, for the Android UI
 * tests to install on an emulator and drive through Playwright's `_android`.
 */
export const buildTestAndroid = series(
  cleanBuildDirectory,
  cleanTestMobile,
  copyHtmlFileTo(testAndroidOutputDir),
  bundleMobile('Test', 'test', testAndroidOutputDir),
  () =>
    spawn('node_modules/.bin/cap', ['sync', 'android'], {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        CAPACITOR_WEB_DIR: testAndroidOutputDir,
      },
    }),
  () =>
    spawn('./gradlew', [':app:assembleDebug'], {
      cwd: path.resolve('apps/mobile/android'),
    }),
);
