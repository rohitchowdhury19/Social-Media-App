import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const DEFAULT_JWT_EXPIRES_IN = '7d';

export const getJwtSecret = () => {
  const secret = process.env.JWT_KEY;
  if (!secret) {
    throw new Error('JWT_KEY environment variable is not configured.');
  }
  return secret;
};

export const signAuthToken = ({ email, id }) => {
  const secret = getJwtSecret();
  return jwt.sign({ email, id: String(id) }, secret, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_JWT_EXPIRES_IN,
  });
};

export const verifyAuthToken = (token) => {
  const secret = getJwtSecret();
  return jwt.verify(String(token), secret, {
    algorithms: ['HS256'],
  });
};

export const signOAuthStateToken = (nonce) => {
  const secret = getJwtSecret();
  return jwt.sign({ nonce, purpose: 'google_oauth_state' }, secret, {
    algorithm: 'HS256',
    expiresIn: '10m',
  });
};

export const verifyOAuthStateToken = (state) => {
  const secret = getJwtSecret();
  return jwt.verify(String(state), secret, {
    algorithms: ['HS256'],
  });
};
