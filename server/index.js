import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import connectDb from './config/connectDb.js';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import authRouter from './routes/auth.routes.js';
import userRouter from './routes/user.route.js';
import interviewRouter from './routes/interview.route.js';
import walletRouter from './routes/wallet.routes.js';
import assessmentRouter from './routes/assessment.routes.js';
import candidateRouter from './routes/candidate.routes.js';
import aiInterviewRouter from './routes/aiInterview.routes.js';

const app = express();
const frontendUrl = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173';
app.use(cors({
  origin: frontendUrl,
  credentials: true, // Allow cookies to be sent
}));

// Capture rawBody for cryptographic webhook signature verification
app.use(express.json({
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(cookieParser());
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

// Application API routes
app.use('/api/auth', authRouter);
app.use('/api/user', userRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/payment', walletRouter); // Backwards-compatibility alias
app.use('/api/assessment', assessmentRouter);
app.use('/api/candidate', candidateRouter);
app.use('/api/interview', interviewRouter);
app.use('/api/ai-interview', aiInterviewRouter);

app.get('/healthz', (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready });
});

app.use('/api', (_req, res) => res.status(404).json({ message: 'API route not found' }));

if (process.env.NODE_ENV === 'production') {
  const clientDist = fileURLToPath(new URL('../client/dist/', import.meta.url));
  app.use(express.static(clientDist));
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  connectDb();
});

export default app;
