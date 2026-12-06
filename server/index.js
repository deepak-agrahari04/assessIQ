import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import connectDb from './config/connectDb.js';
import cookieParser from 'cookie-parser';
dotenv.config();
import cors from 'cors';
import authRouter from './routes/auth.routes.js';
import userRouter from './routes/user.route.js';
import interviewRouter from './routes/interview.route.js';
import walletRouter from './routes/wallet.routes.js';
import assessmentRouter from './routes/assessment.routes.js';
import candidateRouter from './routes/candidate.routes.js';
import aiInterviewRouter from './routes/aiInterview.routes.js';

const app = express();
app.use(cors({
  origin: 'http://localhost:5173', // Vite client origin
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

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  connectDb();
});

export default app;
