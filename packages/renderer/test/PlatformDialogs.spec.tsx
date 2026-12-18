import { expect } from '@jest/globals';
import { PlatformDialogs } from '@lyricistant/renderer/platform/PlatformDialogs';
import { screen } from '@testing-library/dom';
import { act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MockLogger } from './MockLogger';
import { MockPlatformDelegate } from './MockPlatformDelegate';
import { render } from './Wrappers';

describe('PlatformDialogs', () => {
  let platformDelegate: MockPlatformDelegate;
  const sent = () => platformDelegate.send as unknown as jest.Mock;
  const label = 'I understand';

  const show = async (required: boolean) => {
    await act(() => render(<PlatformDialogs />));
    await showAgain(required);
  };
  const showAgain = (required: boolean) =>
    platformDelegate.invoke('show-dialog', {
      tag: 'tag',
      type: 'alert',
      title: 'Sure?',
      buttons: ['Cancel', 'Delete'],
      checkbox: { label, required },
    });
  const deleteButton = () =>
    screen.getByRole<HTMLButtonElement>('button', { name: 'Delete' });

  beforeEach(() => {
    platformDelegate = new MockPlatformDelegate();
    window.platformDelegate = platformDelegate;
    window.logger = new MockLogger();
  });

  afterEach(() => {
    platformDelegate.clear();
  });

  it('cannot confirm until a required checkbox is checked', async () => {
    await show(true);

    expect(deleteButton().disabled).toBe(true);

    await userEvent.click(screen.getByLabelText(label));
    await userEvent.click(deleteButton());

    expect(sent()).toHaveBeenCalledWith('dialog-interaction', 'tag', {
      selectedButton: 'Delete',
      textField: '',
      checkboxes: { [label]: true },
    });
  });

  it('can confirm without checking a checkbox that is not required', async () => {
    await show(false);

    await userEvent.click(deleteButton());

    expect(sent()).toHaveBeenCalledWith('dialog-interaction', 'tag', {
      selectedButton: 'Delete',
      textField: '',
      checkboxes: { [label]: false },
    });
  });

  it('starts unchecked every time it is shown', async () => {
    await show(true);
    await userEvent.click(screen.getByLabelText(label));
    await userEvent.click(deleteButton());

    await showAgain(true);

    expect(screen.getByLabelText<HTMLInputElement>(label).checked).toBe(false);
    expect(deleteButton().disabled).toBe(true);
  });

  it('can always cancel', async () => {
    await show(true);

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(sent()).toHaveBeenCalledWith(
      'dialog-interaction',
      'tag',
      expect.objectContaining({ selectedButton: 'Cancel' }),
    );
  });
});
