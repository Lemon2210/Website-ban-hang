import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ChatbotWidget from './ChatbotWidget';

jest.mock('../api', () => ({ post: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock(
  'react-router-dom',
  () => ({ useNavigate: () => jest.fn() }),
  { virtual: true }
);

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

test('ChatbotWidget dùng biểu tượng mới và mở panel trợ lý LEMON', () => {
  render(<ChatbotWidget />);

  const launcher = screen.getByRole('button', { name: 'Mở trợ lý ảo' });
  expect(launcher.querySelector('svg')).toBeInTheDocument();

  fireEvent.click(launcher);
  expect(screen.getByText('Trợ lý LEMON')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sốp còn bán vớ không?' })).toBeInTheDocument();
});
