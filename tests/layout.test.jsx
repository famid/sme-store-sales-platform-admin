import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Layout from '../src/Layout.jsx';

describe('Layout (ui-reference shell)', () => {
  it('shows the brand, the Shops menu, the admin email and a working log out link', () => {
    const onLogout = vi.fn();
    render(<Layout title="দোকান" titleEn="Shops" admin={{ email: 'admin@dokankhata.com' }} onLogout={onLogout}><p>page</p></Layout>);
    expect(screen.getByText('প্ল্যাটফর্ম')).toBeTruthy();
    expect(screen.getByText(/admin@dokankhata.com/)).toBeTruthy();
    expect(screen.getByText('page')).toBeTruthy();
    fireEvent.click(screen.getByText('বের হন (Log out)'));
    expect(onLogout).toHaveBeenCalled();
  });

  it('top bar has the title and sub line; the back arrow only when a back action is given', () => {
    const { container, rerender } = render(<Layout title="রাফিয়া টেলিকম" sub="রফিক · ০১৭১১-০০০০০০" admin={{ email: 'a@b.c' }}><i /></Layout>);
    expect(container.querySelector('.topbar .t').textContent).toContain('রাফিয়া টেলিকম');
    expect(container.querySelector('.topbar small').textContent).toBe('রফিক · ০১৭১১-০০০০০০');
    expect(container.querySelector('.topbar .ic').textContent).toBe('☰');
    const back = vi.fn();
    rerender(<Layout title="x" onBack={back} admin={{ email: 'a@b.c' }}><i /></Layout>);
    fireEvent.click(container.querySelector('.topbar .ic'));
    expect(container.querySelector('.topbar .ic').textContent).toBe('‹');
    expect(back).toHaveBeenCalled();
  });
});
