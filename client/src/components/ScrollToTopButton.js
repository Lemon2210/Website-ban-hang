import React, { useState, useEffect } from 'react';
import { Button } from 'react-bootstrap';
import { ArrowUp } from 'react-bootstrap-icons';

const scrollTopStyle = {
  position: 'fixed',
  bottom: '20px',
  left: '20px',
  zIndex: 1050,
  opacity: 0.7,
};

function ScrollToTopButton() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const toggleVisibility = () => setIsVisible(window.pageYOffset > 300);
    window.addEventListener('scroll', toggleVisibility);
    return () => window.removeEventListener('scroll', toggleVisibility);
  }, []);

  if (!isVisible) return null;

  return (
    <Button
      variant="secondary"
      className="rounded-circle"
      style={scrollTopStyle}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Cuộn lên đầu trang"
    >
      <ArrowUp size={24} aria-hidden="true" />
    </Button>
  );
}

export default ScrollToTopButton;
