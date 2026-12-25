// Giới hạn tần suất đơn giản trong bộ nhớ; đủ cho một tiến trình server, nâng cấp sang store dùng chung khi scale ngang.
const buckets = new Map();

const cleanupExpired = () => {
  const now = Date.now();
  for (const [bucketKey, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(bucketKey);
  }
};

const cleanupTimer = setInterval(cleanupExpired, 5 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

const rateLimit = ({ windowMs = 15 * 60 * 1000, max = 30, message = 'Bạn thao tác quá nhanh, vui lòng thử lại sau.' } = {}) => (req, res, next) => {
  const now = Date.now();
  const key = `${req.ip}:${req.baseUrl}${req.path}`;
  let entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;
  if (buckets.size > 5000) cleanupExpired();
  if (entry.count > max) {
    res.set('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
    return res.status(429).json({ message });
  }
  return next();
};

module.exports = rateLimit;
