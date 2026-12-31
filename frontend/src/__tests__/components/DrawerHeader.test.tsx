import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { DrawerHeader } from '@/components/shared/DrawerHeader';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import type { DrawerSteps } from '@/components/shared/DrawerHeader';
import { findWcagViolations } from '../a11y/wcag';

function open(steps?: DrawerSteps) {
  const onClose = vi.fn();
  render(
    <Sheet open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent hideCloseButton>
        <DrawerHeader title="Audit Log Detail" description="One event." steps={steps} />
      </SheetContent>
    </Sheet>,
  );
  return { onClose, user: userEvent.setup() };
}

describe('the header of a detail drawer', () => {
  it('names the drawer after its title and closes it', async () => {
    const { onClose, user } = open();

    expect(screen.getByRole('dialog', { name: 'Audit Log Detail' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Previous/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('steps through the list and says where it is', async () => {
    const onStep = vi.fn();
    const { user } = open({ noun: 'record', position: 1, total: 2, onStep });

    expect(screen.getByRole('status', { name: 'Position' })).toHaveTextContent('1 of 2');
    await user.click(screen.getByRole('button', { name: 'Previous record' }));
    expect(onStep).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Next record' }));
    expect(onStep).toHaveBeenCalledWith(1);
    expect(await findWcagViolations(screen.getByRole('dialog'))).toEqual([]);
  });

  it('has no arrows when the open item is not in the list', () => {
    open({ noun: 'record', position: 0, total: 2, onStep: vi.fn() });

    expect(screen.queryByRole('button', { name: /record/ })).not.toBeInTheDocument();
  });
});
