import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import ConfirmDialogProvider from '../../components/ConfirmDialog';
import api from '../../api';
import CategoryPage from './CategoryPage';

jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('../../api', () => ({ get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { token: 'admin-token' } }) }));

const authConfig = { headers: { Authorization: 'Bearer admin-token' } };
const rootId = 'ao';
const subId = 'aothun';
const brandId = 'coolmate';
const seed = [
  { _id: rootId, name: 'Áo', parent: null },
  { _id: subId, name: 'Áo thun', parent: { _id: rootId, name: 'Áo' } },
  { _id: brandId, name: 'Coolmate', parent: { _id: subId, name: 'Áo thun' } },
  { _id: 'quan', name: 'Quần', parent: null },
];

const wrap = () => render(<ConfirmDialogProvider><CategoryPage /></ConfirmDialogProvider>);
const rowOf = (name) => screen.getByText(name).closest('div.d-flex');

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockResolvedValue({ data: seed });
});

test('thêm danh mục phụ và đổi tên qua API admin', async () => {
  api.post.mockResolvedValueOnce({ data: { _id: 'ao-polo', name: 'Áo polo', parent: rootId } });
  api.put.mockResolvedValueOnce({ data: { _id: 'ao-polo', name: 'Áo Polo Nam', parent: rootId } });
  wrap();
  await screen.findByText('Coolmate');
  expect(api.get).toHaveBeenCalledWith('/categories', { params: { _t: expect.any(Number) } });

  fireEvent.click(within(rowOf('Áo')).getByRole('button', { name: /Danh mục phụ/ }));
  expect(screen.getByText('Thêm cấp 2')).toBeInTheDocument();
  expect(screen.getByText(/Thuộc:/)).toHaveTextContent('Áo');

  fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Áo polo  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm danh mục' }));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/categories', { name: 'Áo polo', parent: rootId }, authConfig));
  expect(await screen.findByText('Áo polo')).toBeInTheDocument();
  expect(toast.success).toHaveBeenCalledWith('Thêm danh mục thành công');

  fireEvent.click(within(rowOf('Áo polo')).getByRole('button', { name: 'Sửa' }));
  expect(screen.getByText('Đổi tên danh mục')).toBeInTheDocument();
  expect(screen.getByRole('textbox')).toHaveValue('Áo polo');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Áo Polo Nam' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu tên' }));

  await waitFor(() => expect(api.put).toHaveBeenCalledWith('/categories/ao-polo', { name: 'Áo Polo Nam' }, authConfig));
  expect(await screen.findByText('Áo Polo Nam')).toBeInTheDocument();
  expect(toast.success).toHaveBeenCalledWith('Đổi tên danh mục thành công');
});

test('xóa cấp cha hỏi xác nhận, gỡ cả cây và báo lỗi khi danh mục đang được dùng', async () => {
  api.delete.mockResolvedValueOnce({ data: { message: 'Đã xóa danh mục' } });
  wrap();
  await screen.findByText('Coolmate');

  fireEvent.click(within(rowOf('Áo')).getByRole('button', { name: 'Xóa' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('và 2 danh mục con');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy' }));
  expect(api.delete).not.toHaveBeenCalled();

  fireEvent.click(within(rowOf('Áo')).getByRole('button', { name: 'Xóa' }));
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Xác nhận' }));
  await waitFor(() => expect(api.delete).toHaveBeenCalledWith(`/categories/${rootId}`, authConfig));
  await waitFor(() => expect(screen.queryByText('Coolmate')).not.toBeInTheDocument());
  expect(screen.queryByText('Áo thun')).not.toBeInTheDocument();
  expect(screen.getByText('Quần')).toBeInTheDocument();

  api.delete.mockRejectedValueOnce({ response: { data: { message: 'Danh mục này đang được dùng bởi 3 sản phẩm.' } } });
  fireEvent.click(within(rowOf('Quần')).getByRole('button', { name: 'Xóa' }));
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Xác nhận' }));

  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Danh mục này đang được dùng bởi 3 sản phẩm.'));
  expect(screen.getByText('Quần')).toBeInTheDocument();
});
