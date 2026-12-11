import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Import models to register them with Mongoose
import './models/User.js';
import './models/Complaint.js';
import './models/Notification.js';
import './models/MunicipalOffice.js';
import './models/Chat.js';
import './models/Quotation.js';
import './models/RewardAnnouncement.js';

// Import routes - Municipal Portal Only
import authRoutes from './routes/municipal/authRoutes.js';
import municipalRoutes from './routes/municipal/municipalRoutes.js';
import chatRoutes from './routes/contractor/chatRoutes.js';
import quotationRoutes from './routes/municipal/quotationRoutes.js';

// Load environment variables from backend/.env
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envResult = dotenv.config({ path: path.join(__dirname, '.env') });

if (envResult.error) {
  console.warn('⚠️  Warning: Could not load .env file:', envResult.error.message);
} else {
  console.log('✅ Environment variables loaded from .env file');
}

const app = express();

// Middleware
app.use(cors({
  origin: process.env.MUNICIPAL_FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/assets/civicfix-team-logo.png', (_req, res) => {
  res.sendFile(path.join(__dirname, 'assets/civifixteamlogo.png'), { maxAge: '7d' });
});

// Serve uploaded images (shared with user portal)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes - Municipal Portal Only
app.use('/api/auth', authRoutes);
app.use('/api/municipal', municipalRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/quotation', quotationRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'CivicFix Municipal Portal API is running' });
});

// Connect to MongoDB
const PORT = process.env.PORT || process.env.MUNICIPAL_PORT || 8000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/civicfix';

mongoose
  .connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
    family: 4,
  })
  .then(() => {
    console.log('✅ Connected to MongoDB');
    
    // Create server with error handling
    const server = app.listen(PORT, () => {
      console.log(`🚀 Municipal Portal Backend running on port ${PORT}`);
      console.log(`📡 API available at http://localhost:${PORT}/api`);
    });

    // Handle port already in use error
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`\n❌ Port ${PORT} is already in use.`);
        console.error('Please stop the process using this port or change the PORT in .env file.');
        console.error('\nTo find and kill the process:');
        console.error(`  Windows: netstat -ano | findstr :${PORT}`);
        console.error(`  Then: taskkill /PID <PID> /F`);
        console.error(`\nOr run: npm run kill:${PORT}`);
        process.exit(1);
      } else {
        console.error('\n❌ Server error:', error.message);
        process.exit(1);
      }
    });
  })
  .catch((error) => {
    console.error('\n❌ MongoDB connection error:', error.message);
    console.error('Current MONGODB_URI:', MONGODB_URI);
    process.exit(1);
  });

export default app;
