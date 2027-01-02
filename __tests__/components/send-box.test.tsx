// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SendBox } from '@/components/SendBox';
import { SecretCreateForm, SecretRequestForm } from '@/components/forms';

afterEach(cleanup);

describe('SendBox', () => {
  it('starts on "Send a secret"', () => {
    render(<SendBox />);
    expect(screen.getByRole('tab', { name: 'Send a secret' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText('Your secret')).toBeTruthy();
  });

  it('switches to "Ask for one"', () => {
    render(<SendBox />);
    fireEvent.click(screen.getByRole('tab', { name: 'Ask for one' }));
    expect(screen.getByRole('tab', { name: 'Ask for one' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Send a secret' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('textbox', { name: 'What are you asking for?' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Your secret' })).toBeNull();
  });

  it('keeps typed text when switching tabs and back', () => {
    render(<SendBox />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'gate 4512' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Ask for one' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Send a secret' }));
    expect((screen.getByLabelText('Your secret') as HTMLTextAreaElement).value).toBe('gate 4512');
  });

  it('folds the optional fields under "More options"', () => {
    render(<SendBox />);
    expect(screen.queryByLabelText('Extra password (optional)')).toBeNull();
    const more = screen.getAllByRole('button', { name: 'More options' })[0];
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText('Extra password (optional)')).toBeTruthy();
  });

  it('shows how long a secret lasts without opening "More options"', () => {
    render(<SendBox />);
    const expiry = screen.getByLabelText('Delete if not opened within') as HTMLSelectElement;
    expect(expiry.value).toBe('24');
    expect(screen.getAllByRole('button', { name: 'More options' })[0].getAttribute('aria-expanded')).toBe('false');
  });

  it('folds "More options" back up and keeps what was typed', () => {
    render(<SendBox />);
    const more = screen.getAllByRole('button', { name: 'More options' })[0];
    fireEvent.click(more);
    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: 'Gate' } });
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Title (optional)')).toBeNull();
    fireEvent.click(more);
    expect((screen.getByLabelText('Title (optional)') as HTMLInputElement).value).toBe('Gate');
  });

  it('has no idea chips', () => {
    render(<SendBox />);
    expect(screen.queryByRole('group', { name: 'Ideas' })).toBeNull();
  });
});

describe('SecretCreateForm', () => {
  it('opens More options when a title is pre-filled', () => {
    render(<SecretCreateForm initial={{ text: 'x', title: 'Door code' }} />);
    expect((screen.getByLabelText('Title (optional)') as HTMLInputElement).value).toBe('Door code');
    expect(screen.getByRole('button', { name: 'More options' }).getAttribute('aria-expanded')).toBe('true');
  });
});
