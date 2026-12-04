// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SiteHeader } from '@/components/SiteHeader';

afterEach(cleanup);

describe('SiteHeader', () => {
  it('links the logo home under the name Cinderpass', () => {
    render(<SiteHeader width="narrow" />);
    const home = screen.getByRole('link', { name: 'Cinderpass' });
    expect(home.getAttribute('href')).toBe('/');
  });

  it('opens the phone menu and shows the extra links', () => {
    render(<SiteHeader width="narrow" />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: 'Password generator' })).toBeNull();
    fireEvent.click(menu);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Password generator' }).getAttribute('href')).toBe('/password-generator');
  });

  it('closes the phone menu with Escape', () => {
    render(<SiteHeader width="narrow" />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    fireEvent.click(menu);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: 'Password generator' })).toBeNull();
  });

  it('offers the theme switch', () => {
    render(<SiteHeader width="narrow" />);
    expect(screen.getByRole('button', { name: /Switch to (dark|light) mode/ })).toBeTruthy();
  });
});
