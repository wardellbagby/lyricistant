import { expect } from '@jest/globals';
import { LyricsTitle } from '@lyricistant/renderer/notebook/LyricsTitle';
import { screen } from '@testing-library/dom';
import { act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MockLogger } from './MockLogger';
import { MockPlatformDelegate } from './MockPlatformDelegate';
import { render } from './Wrappers';

describe('Lyrics title', () => {
  const onRename = jest.fn();

  const renderTitle = async (
    props: Partial<React.ComponentProps<typeof LyricsTitle>> = {},
  ) =>
    act(() =>
      render(<LyricsTitle title={'My Song'} onRename={onRename} {...props} />),
    );

  beforeEach(() => {
    onRename.mockClear();
    window.platformDelegate = new MockPlatformDelegate();
    window.logger = new MockLogger();
  });

  it('shows the title', async () => {
    await renderTitle();

    expect(screen.getByText('My Song')).toBeTruthy();
  });

  it('renames when the user edits the title and presses enter', async () => {
    await renderTitle();

    await userEvent.click(screen.getByLabelText('Rename My Song'));
    const field = screen.getByLabelText('Lyrics title');
    await userEvent.clear(field);
    await userEvent.type(field, 'New Name{Enter}');

    expect(onRename).toHaveBeenCalledWith('New Name');
  });

  it('renames when the field loses focus', async () => {
    await renderTitle();

    await userEvent.click(screen.getByLabelText('Rename My Song'));
    await userEvent.type(screen.getByLabelText('Lyrics title'), ' 2');
    await userEvent.tab();

    expect(onRename).toHaveBeenCalledWith('My Song 2');
  });

  it('asks for an empty name when the user clears the title', async () => {
    await renderTitle();

    await userEvent.click(screen.getByLabelText('Rename My Song'));
    await userEvent.clear(screen.getByLabelText('Lyrics title'));
    await userEvent.keyboard('{Enter}');

    expect(onRename).toHaveBeenCalledWith('');
  });

  it('does not rename when nothing changed or when cancelled', async () => {
    await renderTitle();

    await userEvent.click(screen.getByLabelText('Rename My Song'));
    await userEvent.keyboard('{Enter}');
    expect(onRename).not.toHaveBeenCalled();

    await userEvent.click(screen.getByLabelText('Rename My Song'));
    await userEvent.type(screen.getByLabelText('Lyrics title'), 'x{Escape}');
    expect(onRename).not.toHaveBeenCalled();
  });

  it('cannot be renamed when read only', async () => {
    await renderTitle({ isReadOnly: true });

    expect(
      (screen.getByLabelText('Rename My Song') as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
