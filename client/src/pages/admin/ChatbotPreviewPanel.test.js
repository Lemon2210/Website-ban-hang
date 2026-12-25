import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import api from '../../api';
import ChatbotPreviewPanel from './ChatbotPreviewPanel';

jest.mock('react-router-dom', () => {
  const ReactLib = require('react');
  return {
    Link: ({ to, children, ...props }) => ReactLib.createElement('a', { href: to, ...props }, children),
  };
}, { virtual: true });
jest.mock('../../api', () => ({ post: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

test('gửi câu hỏi nhanh tới bản thử trợ lý và hiển thị câu trả lời', async () => {
  api.post.mockResolvedValueOnce({
    data: { reply: 'Mã **SALE50** giảm 20%', products: [], sessionId: 'sess-1' },
  });
  render(<ChatbotPreviewPanel token="admin-token" />);

  fireEvent.click(screen.getByRole('button', { name: 'Mã giảm giá' }));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith(
    '/webhook/chat-preview',
    { message: 'Mã giảm giá', sessionId: expect.any(String) },
    { headers: { Authorization: 'Bearer admin-token' } }
  ));
  expect(await screen.findByText('SALE50')).toBeInTheDocument();
});

test('hiển thị thẻ sản phẩm gợi ý với giá đã giảm và liên kết chi tiết', async () => {
  api.post.mockResolvedValueOnce({
    data: {
      reply: 'Dạ, shop gợi ý 1 sản phẩm:',
      products: [{ _id: 'p1', name: 'Áo Polo', price: 250000, discount: 20, stock: 5, image: '' }],
      sessionId: 'sess-2',
    },
  });
  render(<ChatbotPreviewPanel token="admin-token" />);

  fireEvent.change(screen.getByRole('textbox', { name: 'Nhập câu hỏi thử cho trợ lý ảo' }), {
    target: { value: 'Tìm áo polo' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));

  const link = await screen.findByRole('link', { name: /Áo Polo/ });
  expect(link).toHaveAttribute('href', '/product/p1');
  expect(link).toHaveTextContent(/200[.,]000₫/);
  expect(link).toHaveTextContent('Còn 5 sản phẩm');
});
