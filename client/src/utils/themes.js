export const CAMPAIGN_THEMES = [
  { value: 'default', label: 'Mặc định (LEMON)' },
  { value: 'noel', label: 'Giáng Sinh (Noel)' },
  { value: 'tet', label: 'Tết Nguyên Đán' },
];

export const THEME_LABELS = CAMPAIGN_THEMES.reduce((labels, theme) => {
  labels[theme.value] = theme.label;
  return labels;
}, {});

export const CAMPAIGN_PRESETS = {
  noel: {
    name: 'Noel 2026',
    theme: 'noel',
    title: 'Giáng Sinh Ấm Áp Cùng LEMON FASHION',
    subtitle: 'Bộ sưu tập mùa lễ hội với ưu đãi giới hạn – chọn món quà thật ý nghĩa cho người thương.',
    announcement: '🎄 Chào Giáng Sinh! Giảm giá đặc biệt đến hết 31/12/2026.',
    ctaText: 'Khám phá ưu đãi Noel',
    ctaLink: '/search?sale=true',
    bannerImageUrl: '',
    startAt: '2026-12-01T00:00',
    endAt: '2026-12-31T23:59',
    isActive: true,
    showCountdown: true,
  },
  tet: {
    name: 'Tết 2027',
    theme: 'tet',
    title: 'Tết Đinh Mùi 2027 – Khởi Đầu Rạng Rỡ',
    subtitle: 'Diện trang phục mới đón xuân sang, sẵn sàng cho những lời chúc và khoảnh khắc đoàn viên.',
    announcement: '🧧 Chào Xuân Đinh Mùi 2027! Ưu đãi Tết dành cho bạn đến hết 21/02/2027.',
    ctaText: 'Sắm đồ đón Tết',
    ctaLink: '/search',
    bannerImageUrl: '',
    startAt: '2027-01-15T00:00',
    endAt: '2027-02-21T23:59',
    isActive: true,
    showCountdown: true,
  },
};

export const PRESET_FEATURED_COUNT = 4;
