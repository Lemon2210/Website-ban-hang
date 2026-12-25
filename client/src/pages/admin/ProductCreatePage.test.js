import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ConfirmDialogProvider from '../../components/ConfirmDialog';
import api from '../../api';
import ProductCreatePage from './ProductCreatePage';

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    Link: ({ to, children, ...props }) => React.createElement('a', { href: to, ...props }, children),
    useNavigate: () => jest.fn(),
  };
}, { virtual: true });
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('../../api', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { token: 'admin-token' } }) }));

const rootId = 'ao';
const authConfig = { headers: { Authorization: 'Bearer admin-token' } };

const renderPage = () => render(<ConfirmDialogProvider><ProductCreatePage /></ConfirmDialogProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation((url) => {
    if (url === '/categories') return Promise.resolve({ data: [{ _id: rootId, name: 'Áo', parent: null }] });
    if (url === '/admin/stores') return Promise.resolve({ data: [] });
    return Promise.resolve({ data: [] });
  });
});

test('tạo nhanh danh mục phụ qua API thật và tự chọn trong form sản phẩm', async () => {
  api.post.mockResolvedValueOnce({ data: { _id: 'ao-thun', name: 'Áo thun', parent: rootId } });
  renderPage();
  await screen.findByRole('option', { name: 'Áo' });
  expect(api.get).toHaveBeenCalledWith('/categories', { params: { _t: expect.any(Number) } });

  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: rootId } });
  expect(screen.getByText('Chưa có danh mục phụ cho Áo.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Tạo nhanh danh mục phụ/ }));

  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText('Tạo nhanh danh mục phụ')).toBeInTheDocument();
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '  Áo thun  ' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm và chọn' }));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/categories', { name: 'Áo thun', parent: rootId }, authConfig));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('option', { name: 'Áo thun' })).toBeInTheDocument();
  expect(screen.getAllByRole('combobox')[1]).toHaveValue('ao-thun');
  expect(screen.getByText('Chưa có thương hiệu cho Áo thun.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Tạo nhanh thương hiệu trong “Áo thun”/ })).toBeInTheDocument();
});

test('giữ modal mở và hiện lỗi khi API không tạo được danh mục', async () => {
  api.post.mockRejectedValueOnce({ response: { data: { message: 'Chỉ hỗ trợ tối đa 3 cấp danh mục.' } } });
  renderPage();
  await screen.findByRole('option', { name: 'Áo' });

  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: rootId } });
  fireEvent.click(screen.getByRole('button', { name: /Tạo nhanh danh mục phụ/ }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Áo thun' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm và chọn' }));

  expect(await within(dialog).findByText('Chỉ hỗ trợ tối đa 3 cấp danh mục.')).toBeInTheDocument();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});
