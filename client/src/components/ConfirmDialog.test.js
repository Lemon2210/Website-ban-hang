import { fireEvent, render, screen } from '@testing-library/react';
import ConfirmDialogProvider, { useConfirm } from './ConfirmDialog';

test('runs the requested action only after explicit confirmation', async () => {
  const remove = jest.fn();
  function Example() {
    const confirm = useConfirm();
    return <button onClick={async () => {
      if (await confirm('Xóa mục này?')) remove();
    }}>Xóa</button>;
  }

  render(<ConfirmDialogProvider><Example /></ConfirmDialogProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));
  expect(screen.getByRole('dialog', { name: 'Xác nhận thao tác' })).toHaveTextContent('Xóa mục này?');
  expect(remove).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
  await Promise.resolve();
  expect(remove).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
  await Promise.resolve();
  expect(remove).toHaveBeenCalledTimes(1);
});
