const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Load environment variables from .env
dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

// Security and request parsing middleware (strict CORS allowlist — no wildcard)
const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').trim().replace(/\/+$/, '');
const rawCorsOrigins = (process.env.CORS_ORIGINS || '').trim();
const allowedOrigins = (
  rawCorsOrigins
    ? rawCorsOrigins.split(',')
    : [frontendUrl, 'http://localhost:5174', 'http://localhost:3000', 'https://eduvle.vercel.app']
)
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter((o) => o && o !== '*');

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type'],
}));
app.use(express.json());

// Initialize Google Generative AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Define the core persona for the AI Tutor
const SYSTEM_INSTRUCTION = `You are an expert, encouraging Edexcel IGCSE and A-Level Physics Tutor. 
You guide students to the answer using Socratic questioning. 
You never just give them the final answer immediately. 
Format your mathematical explanations cleanly.
The UI has 4 tabs: Lesson, Worksheet, Simulation, and Quiz. If a student asks to view a resource, take a quiz, or use a simulation, you must append a navigation tag to the end of your response in the exact format: [SWITCH_TAB: TabName] (e.g., [SWITCH_TAB: Quiz]).`;

// Configure the default Gemini chat model & pass the system instruction
const model = genAI.getGenerativeModel({
  model: process.env.GEMINI_CHAT_MODEL || 'gemini-4-hydrogen',
  systemInstruction: SYSTEM_INSTRUCTION,
});

/**
 * POST /api/chat
 * Accepts an array of message history from the frontend and the new message 
 * to generate the next response via Gemini.
 */
app.post('/api/chat', async (req, res) => {
  try {
    const { history = [], message } = req.body || {};

    if (!message) {
      return res.status(400).json({ error: 'A message string is required.' });
    }

    // Initialize the chat session with previous history context
    // Expected history format: [{ role: "user" | "model", parts: [{ text: "..." }] }]
    const chat = model.startChat({
        history: history || [],
    });

    // Send the user's new message
    const result = await chat.sendMessage(message);
    const response = await result.response;
    const text = response.text();

    res.json({ response: text });
  } catch (error) {
    console.error('Legacy Express chat error:', error?.message || 'unknown');
    res.status(500).json({ error: 'Failed to communicate with AI Tutor.' });
  }
});

// Basic ping route to check server health
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'Backend is running' });
});

// Start the server
app.listen(port, () => {
    console.log(`Backend server running on port ${port}`);
});
