import React, { useEffect, useState } from 'react';
import { Button, Container } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays } from 'lucide-react';
import cleanStudioBg from '../assets/images/HomePage/Frame-88072td.png';

const THEME_CONTENT = {
  noel: {
    badge: 'Bộ sưu tập Giáng Sinh',
    background: cleanStudioBg,
  },
  tet: {
    badge: 'Đón Tết Rực Rỡ',
    background: cleanStudioBg,
  },
  default: {
    badge: 'Bộ sưu tập mới',
    background: cleanStudioBg,
  },
};

const getTimeLeft = (endAt) => {
  const diff = new Date(endAt).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return null;
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
  };
};

function CountdownBox({ value, label }) {
  return (
    <div className="campaign-countdown-box">
      <strong>{String(value).padStart(2, '0')}</strong>
      <span>{label}</span>
    </div>
  );
}

function CampaignHero({ campaign }) {
  const [timeLeft, setTimeLeft] = useState(() => getTimeLeft(campaign.endAt));

  useEffect(() => {
    setTimeLeft(getTimeLeft(campaign.endAt));
    const timer = setInterval(() => setTimeLeft(getTimeLeft(campaign.endAt)), 1000);
    return () => clearInterval(timer);
  }, [campaign.endAt]);

  if (!campaign) return null;
  const content = THEME_CONTENT[campaign.theme] || THEME_CONTENT.default;
  const background = campaign.bannerImageUrl || content.background;

  return (
    <section
      className="campaign-hero"
      style={{ '--campaign-hero-image': `url("${background}")` }}
    >
      <Container className="campaign-hero-content py-5">
        <div className="campaign-hero-card">
          <span className="campaign-badge">
            <CalendarDays size={13} aria-hidden="true" />
            <span>{content.badge}</span>
          </span>
          <h1 className="campaign-hero-title fw-bold mb-3">
            {campaign.title || campaign.name}
          </h1>
          {campaign.subtitle && (
            <p className="campaign-hero-subtitle mb-4">{campaign.subtitle}</p>
          )}

          {campaign.showCountdown !== false && timeLeft && (
            <div className="campaign-countdown mb-4" aria-label="Đếm ngược kết thúc chương trình">
              <CountdownBox value={timeLeft.days} label="Ngày" />
              <CountdownBox value={timeLeft.hours} label="Giờ" />
              <CountdownBox value={timeLeft.minutes} label="Phút" />
              <CountdownBox value={timeLeft.seconds} label="Giây" />
            </div>
          )}

          <div className="d-flex flex-wrap gap-2">
            <Button
              as={Link}
              to={campaign.ctaLink || '/search'}
              variant="light"
              size="lg"
              className="fw-bold rounded-pill px-4 d-inline-flex align-items-center gap-2"
            >
              <span>{campaign.ctaText || 'Khám phá ngay'}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </Button>
            <Button
              as={Link}
              to="/search?sale=true"
              variant="outline-light"
              size="lg"
              className="fw-semibold rounded-pill px-4"
            >
              Xem ưu đãi
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}

export default CampaignHero;
