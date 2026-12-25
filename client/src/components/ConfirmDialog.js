import React, { createContext, useContext, useRef, useState } from 'react';
import { Button, Modal } from 'react-bootstrap';

const ConfirmContext = createContext(null);

export const useConfirm = () => useContext(ConfirmContext);

export default function ConfirmDialogProvider({ children }) {
  const [message, setMessage] = useState('');
  const pending = useRef(null);

  const confirm = (text) => {
    if (pending.current) return Promise.resolve(false);
    return new Promise((resolve) => {
      pending.current = resolve;
      setMessage(text);
    });
  };

  const close = (accepted) => {
    const resolve = pending.current;
    pending.current = null;
    setMessage('');
    resolve?.(accepted);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal show={Boolean(message)} onHide={() => close(false)} centered
        aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message">
        <Modal.Header>
          <Modal.Title id="confirm-dialog-title">Xác nhận thao tác</Modal.Title>
        </Modal.Header>
        <Modal.Body id="confirm-dialog-message">{message}</Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" autoFocus onClick={() => close(false)}>Hủy</Button>
          <Button variant="dark" onClick={() => close(true)}>Xác nhận</Button>
        </Modal.Footer>
      </Modal>
    </ConfirmContext.Provider>
  );
}
