import React from 'react';
import { Col, Container, Row } from 'react-bootstrap';
import { Headphones, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { useCampaign } from '../context/CampaignContext';

function TrustBar() {
  const { settings } = useCampaign();
  const threshold = Number(settings?.freeShippingThreshold || 0);

  const items = [
    {
      icon: Truck,
      title: 'Miễn phí vận chuyển',
      description: threshold > 0
        ? `Đơn từ ${threshold.toLocaleString('vi-VN')}₫`
        : 'Giao nhanh toàn quốc',
    },
    {
      icon: RotateCcw,
      title: 'Đổi trả linh hoạt',
      description: 'Hỗ trợ hoàn trả đơn đã giao',
    },
    {
      icon: ShieldCheck,
      title: 'Thanh toán an toàn',
      description: 'COD hoặc Ví MoMo bảo mật',
    },
    {
      icon: Headphones,
      title: 'Hỗ trợ 7 ngày/tuần',
      description: 'Tư vấn size & đơn hàng nhanh',
    },
  ];

  return (
    <section className="trust-bar py-4" aria-label="Cam kết mua sắm">
      <Container>
        <Row className="g-3">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Col key={item.title} xs={6} lg={3}>
                <div className="trust-bar-item h-100">
                  <span className="trust-bar-icon">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="fw-bold small trust-bar-title">{item.title}</div>
                    <div className="text-muted small">{item.description}</div>
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>
      </Container>
    </section>
  );
}

export default TrustBar;
