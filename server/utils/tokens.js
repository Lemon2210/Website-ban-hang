const crypto = require('crypto');

const createToken = () => crypto.randomBytes(32).toString('hex');

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

module.exports = { createToken, hashToken };
