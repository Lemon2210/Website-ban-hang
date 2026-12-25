// Gửi email qua Resend nếu có RESEND_API_KEY; nếu chưa cấu hình thì ghi log để dev kiểm thử.
const sendMail = async ({ to, subject, text }) => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.log(`[MAIL:DEV] To: ${to}\nSubject: ${subject}\n${text}`);
    return false;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || 'LEMON FASHION <onboarding@resend.dev>',
      to: [to],
      subject,
      text,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Gửi email thất bại (${response.status}): ${await response.text()}`);
  }
  return true;
};

const buildClientUrl = (path) => {
  const baseUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');
  return `${baseUrl}${path}`;
};

// Hàng đợi email trong bộ nhớ, gửi tuần tự và thử lại tối đa 3 lần để không chặn request.
// shortcut: hàng đợi mất khi restart / không chia sẻ giữa nhiều instance; nâng cấp sang Redis/BullMQ khi scale ngang.
const mailQueue = [];
let isProcessing = false;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const processQueue = async () => {
  if (isProcessing) return;
  isProcessing = true;
  try {
    while (mailQueue.length > 0) {
      const job = mailQueue.shift();
      let lastError = null;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          await sendMail(job);
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
          if (attempt < 3) await wait(attempt * 500);
        }
      }
      if (lastError) {
        console.error('Không gửi được email sau khi thử lại:', lastError.message);
      }
    }
  } finally {
    isProcessing = false;
    if (mailQueue.length > 0) setImmediate(processQueue);
  }
};

const enqueueMail = (mail) => {
  if (!mail?.to || !mail?.subject) return false;
  mailQueue.push({ to: mail.to, subject: mail.subject, text: mail.text || '' });
  setImmediate(processQueue);
  return true;
};

module.exports = { sendMail, enqueueMail, buildClientUrl };
