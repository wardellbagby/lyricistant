import { defaultRunner } from '../Runners';
import { basicSetup } from './basicSetup';
import { gulp } from './local-tasks';
import {
  ANDROID_EMULATOR_RUNNER,
  SETUP_JAVA,
  UPLOAD_ARTIFACT,
} from './versions';
import { Job } from './Workflow';

export const uiTest: Job = {
  name: 'UI Tests',
  'runs-on': defaultRunner,
  steps: [
    ...basicSetup({ forTests: true }),
    {
      name: 'Run UI tests',
      run: gulp('uiTests'),
      env: {
        DISPLAY: ':99',
      },
    },
    {
      name: 'Upload build artifacts if failed',
      if: 'failure()',
      uses: UPLOAD_ARTIFACT,
      with: {
        name: 'ui-test-build',
        path: ['apps/**/dist/', 'dist/'].join('\n'),
      },
    },
  ],
};

/**
 * Runs the shared UI tests against the real Android app in an emulator. This is
 * separate from {@link uiTest} since it needs hardware acceleration and an
 * emulator.
 */
export const androidUiTest: Job = {
  name: 'Android UI Tests',
  'runs-on': defaultRunner,
  steps: [
    ...basicSetup({ forTests: true }),
    {
      name: 'Setup Java 21',
      uses: SETUP_JAVA,
      with: {
        'java-version': 21,
        distribution: 'temurin',
      },
    },
    {
      name: 'Enable KVM',
      run: [
        'echo \'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"\' | sudo tee /etc/udev/rules.d/99-kvm4all.rules',
        'sudo udevadm control --reload-rules',
        'sudo udevadm trigger --name-match=kvm',
      ].join('\n'),
    },
    {
      name: 'Run Android UI tests',
      uses: ANDROID_EMULATOR_RUNNER,
      with: {
        'api-level': 34,
        target: 'google_apis',
        arch: 'x86_64',
        'force-avd-creation': false,
        'emulator-options':
          '-no-window -gpu swiftshader_indirect -no-snapshot -noaudio -no-boot-anim',
        'disable-animations': true,
        script: gulp('uiTestAndroid'),
      },
    },
    {
      name: 'Upload build artifacts if failed',
      if: 'failure()',
      uses: UPLOAD_ARTIFACT,
      with: {
        name: 'android-ui-test-build',
        path: ['apps/**/dist/', 'dist/'].join('\n'),
      },
    },
  ],
};

export const unitTest: Job = {
  name: 'Unit Tests',
  'runs-on': defaultRunner,
  steps: [
    ...basicSetup({ forTests: true }),
    {
      name: 'Run unit tests',
      run: gulp('unitTests'),
    },
  ],
};
