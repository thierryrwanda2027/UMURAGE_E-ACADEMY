/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Award, 
  BookOpen, 
  CheckCircle2, 
  ChevronRight, 
  MessageSquare, 
  ShieldCheck, 
  Users, 
  Send, 
  Download,
  AlertCircle,
  RefreshCcw,
  ArrowRight,
  Lock,
  Heart,
  Brain,
  Stethoscope,
  Info
} from 'lucide-react';
import { GoogleGenAI } from "@google/genai";
import { auth, db } from './firebase';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  serverTimestamp 
} from 'firebase/firestore';

// --- Types ---
type View = 
  | 'landing' | 'quiz' | 'name-capture' | 'simulator' | 'certificate' 
  | 'login' | 'signup' | 'profile-setup'
  | 'knowledge-hub' | 'moh-guidelines' | 'support'
  | 'module-hiv' | 'module-srh' | 'module-mental-health' 
  | 'module-listening' | 'module-confidentiality' | 'module-referrals';

interface UserProfile {
  firstName: string;
  lastName: string;
  email: string;
  role: 'trainee' | 'admin';
  createdAt: any;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

// --- Constants ---
const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    question: "What is the primary purpose of Pre-Exposure Prophylaxis (PrEP)?",
    options: ["To treat existing HIV infection", "To prevent HIV infection before exposure", "To cure AIDS", "To test for HIV"],
    correctIndex: 1
  },
  {
    question: "How soon after a potential HIV exposure should Post-Exposure Prophylaxis (PEP) be started?",
    options: ["Within 24 hours", "Within 72 hours", "Within 1 week", "Within 1 month"],
    correctIndex: 1
  },
  {
    question: "What does the 'window period' refer to in HIV testing?",
    options: ["The time it takes to get results", "The time between exposure and when a test can detect infection", "The duration of the infection", "The time a clinic is open"],
    correctIndex: 1
  },
  {
    question: "Which of these is NOT a core principle of 'Active Listening'?",
    options: ["Maintaining eye contact", "Interrupting to provide solutions", "Paraphrasing what was said", "Validating the speaker's feelings"],
    correctIndex: 1
  },
  {
    question: "In the context of peer education, what does 'Confidentiality' mean?",
    options: ["Sharing information only with friends", "Keeping all shared information private unless there is a risk of harm", "Telling parents everything", "Posting stories anonymously on social media"],
    correctIndex: 1
  },
  {
    question: "What is the most effective way to reduce stigma surrounding mental health?",
    options: ["Ignoring the issue", "Openly discussing and normalizing mental health challenges", "Labeling people by their diagnosis", "Keeping mental health facilities hidden"],
    correctIndex: 1
  },
  {
    question: "Which of the following is a sign that a peer might need professional mental health support?",
    options: ["Occasional sadness", "Persistent withdrawal from social activities and hobbies", "Feeling tired after a long day", "Disliking a specific school subject"],
    correctIndex: 1
  },
  {
    question: "What is the first step in Mental Health First Aid when supporting a peer in distress?",
    options: ["Giving a diagnosis", "Assessing for risk of suicide or harm", "Telling them to 'cheer up'", "Calling their parents immediately"],
    correctIndex: 1
  },
  {
    question: "Which of these is a myth about HIV transmission?",
    options: ["Sharing needles can transmit HIV", "Unprotected sex can transmit HIV", "Sharing a meal or hugging can transmit HIV", "Mother-to-child transmission is possible"],
    correctIndex: 2
  },
  {
    question: "What is the recommended frequency for sexually active youth to get tested for STIs?",
    options: ["Once every 5 years", "Only when symptoms appear", "At least once a year, or more often if having new partners", "Never, if using condoms"],
    correctIndex: 2
  },
  {
    question: "What does 'U=U' stand for in HIV advocacy?",
    options: ["Universal = Unique", "Undetectable = Untransmittable", "User = Understanding", "Unity = Universal"],
    correctIndex: 1
  },
  {
    question: "Which component of SRH focuses on the right to choose if and when to have children?",
    options: ["Maternal health", "Family Planning", "Nutrition", "Immunization"],
    correctIndex: 1
  },
  {
    question: "How can a peer educator best support a friend who is afraid of clinic stigma?",
    options: ["Telling them they are overreacting", "Offering to accompany them and explaining privacy protocols", "Forcing them to go", "Telling everyone so they have to go"],
    correctIndex: 1
  },
  {
    question: "What is 'Dual Protection' in the context of SRH?",
    options: ["Using two condoms", "Using a condom plus another form of contraception", "Having two partners", "Getting two tests"],
    correctIndex: 1
  },
  {
    question: "Which of these is a non-judgmental way to ask about a peer's sexual health?",
    options: ["'Why were you so careless?'", "'How have you been protecting your health lately?'", "'You shouldn't be doing that, right?'", "'Who did you sleep with?'"],
    correctIndex: 1
  },
  {
    question: "What is the primary goal of SRH education for youth?",
    options: ["To encourage early marriage", "To empower youth with accurate information to make healthy choices", "To restrict social activities", "To replace parental guidance"],
    correctIndex: 1
  },
  {
    question: "If a peer shares they are thinking about self-harm, what should you do?",
    options: ["Keep it a secret as promised", "Stay with them and help them connect with a trusted adult or professional immediately", "Tell them they are just seeking attention", "Leave them alone to calm down"],
    correctIndex: 1
  },
  {
    question: "Which of these is an example of 'Empathy'?",
    options: ["'I feel sorry for you.'", "'I can see this is really difficult for you, and I'm here to listen.'", "'At least you don't have it as bad as others.'", "'You'll get over it eventually.'"],
    correctIndex: 1
  },
  {
    question: "What is the role of a peer mentor regarding medical advice?",
    options: ["Prescribing medication", "Providing emotional support and accurate referrals to clinics", "Diagnosing illnesses", "Performing medical tests"],
    correctIndex: 1
  },
  {
    question: "Why is 'Youth-Friendly' health services important?",
    options: ["To provide free snacks", "To ensure youth feel safe, respected, and heard without judgment", "To separate youth from adults", "To make clinics look more colorful"],
    correctIndex: 1
  }
];

// --- Gemini Setup ---
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export default function App() {
  const [currentView, setCurrentView] = useState<View>('landing');
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [quizAnswers, setQuizAnswers] = useState<number[]>(new Array(QUIZ_QUESTIONS.length).fill(-1));
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [traineeName, setTraineeName] = useState('');
  
  // Simulator State
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [exchangeCount, setExchangeCount] = useState(0);
  const [simulatorResult, setSimulatorResult] = useState<{ empathyScore: number; passed: boolean } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Certificate State
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setIsAuthLoading(true);
      if (firebaseUser) {
        setUser(firebaseUser);
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userDoc.exists()) {
          setProfile(userDoc.data() as UserProfile);
        } else {
          setCurrentView('profile-setup');
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // --- Logic Handlers ---

  const handleQuizSubmit = () => {
    setQuizSubmitted(true);
    const allCorrect = quizAnswers.every((ans, idx) => ans === QUIZ_QUESTIONS[idx].correctIndex);
    if (allCorrect) {
      setCurrentView('name-capture');
    }
  };

  const handleStartSimulator = () => {
    setCurrentView('simulator');
    setMessages([{ role: 'assistant', content: "Hello... I'm Eric. I don't really know who to talk to. I'm just really worried about something that happened a few weeks ago at a party. I'm scared." }]);
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() || isTyping) return;

    const userMsg = inputText.trim();
    setInputText('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsTyping(true);
    // Don't increment exchangeCount here, wait for successful reply

    try {
      const systemInstruction = `You are Eric, a 19-year-old student in Kigali. You are anxious and think you might have been exposed to HIV, but you are terrified of clinic stigma. The user is a peer mentor. Do not be easy to talk to. If the user uses judgmental language, withdraw. If the user is highly empathetic, active listens, and explains that clinics are private, agree to seek help. 
      
      Current exchange count: ${exchangeCount + 1}.
      
      ${exchangeCount + 1 >= 4 ? 'This is the final exchange. You MUST output a RAW JSON object: {"empathyScore": [0-100], "passed": [true/false], "reply": "[your in-character response]"}. Do not output markdown or any text outside the JSON.' : 'Respond in character as Eric. Keep it brief and emotional.'}`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [...messages, { role: 'user', content: userMsg }].map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }]
        })),
        config: {
          systemInstruction,
          responseMimeType: exchangeCount + 1 >= 4 ? "application/json" : "text/plain"
        }
      });

      const text = response.text || '';
      
      if (exchangeCount + 1 >= 4) {
        try {
          // Clean up potential markdown code blocks if the model included them
          const cleanedText = text.replace(/```json\n?|\n?```/g, '').trim();
          const result = JSON.parse(cleanedText);
          setMessages(prev => [...prev, { role: 'assistant', content: result.reply }]);
          setSimulatorResult({ empathyScore: result.empathyScore, passed: result.passed });
          setExchangeCount(prev => prev + 1);
        } catch (e) {
          console.error("Failed to parse JSON", text);
          setMessages(prev => [...prev, { role: 'assistant', content: "I... I need some time to think. (Error parsing simulation result)" }]);
        }
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: text }]);
        setExchangeCount(prev => prev + 1);
      }
    } catch (error) {
      console.error("Gemini Error:", error);
      setMessages(prev => [...prev, { role: 'assistant', content: "Sorry, I'm having trouble connecting right now. Can we try again?" }]);
    } finally {
      setIsTyping(false);
    }
  };

  const drawCertificate = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 1920;
    canvas.height = 1080;

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Ornate Border
    ctx.strokeStyle = '#004C97';
    ctx.lineWidth = 40;
    ctx.strokeRect(30, 30, canvas.width - 60, canvas.height - 60);
    
    ctx.strokeStyle = '#28A745';
    ctx.lineWidth = 15;
    ctx.strokeRect(90, 90, canvas.width - 180, canvas.height - 180);

    // Corner Accents
    ctx.fillStyle = '#FAD201';
    ctx.fillRect(0, 0, 150, 150);
    ctx.fillRect(canvas.width - 150, 0, 150, 150);
    ctx.fillRect(0, canvas.height - 150, 150, 150);
    ctx.fillRect(canvas.width - 150, canvas.height - 150, 150, 150);

    // Text Content
    ctx.textAlign = 'center';
    ctx.fillStyle = '#004C97';
    
    ctx.font = 'bold 80px Inter';
    ctx.fillText('UMURAGE E-ACADEMY', canvas.width / 2, 250);
    
    ctx.font = '40px Inter';
    ctx.fillStyle = '#333';
    ctx.fillText('NATIONAL CERTIFICATION INFRASTRUCTURE', canvas.width / 2, 320);

    ctx.font = 'italic 45px Inter';
    ctx.fillText('This is to certify that', canvas.width / 2, 450);

    ctx.font = 'bold 110px "Playfair Display", serif';
    ctx.fillStyle = '#004C97';
    ctx.fillText(traineeName.toUpperCase(), canvas.width / 2, 580);

    ctx.font = 'bold 60px Inter';
    ctx.fillStyle = '#28A745';
    ctx.fillText('CERTIFIED PEER HEALTH EDUCATOR', canvas.width / 2, 700);

    ctx.font = '35px Inter';
    ctx.fillStyle = '#666';
    ctx.fillText('Having demonstrated 100% medical accuracy and superior empathy', canvas.width / 2, 780);
    ctx.fillText('in the National Behavioral Simulation Assessment.', canvas.width / 2, 830);

    ctx.font = '30px Inter';
    ctx.fillText(`Issued on: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, canvas.width / 2, 920);

    // Signatures
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#333';
    
    ctx.beginPath();
    ctx.moveTo(400, 1000);
    ctx.lineTo(750, 1000);
    ctx.stroke();
    ctx.font = 'bold 25px Inter';
    ctx.fillText('Principal Niyonkuru Thierry', 575, 1040);

    ctx.beginPath();
    ctx.moveTo(1170, 1000);
    ctx.lineTo(1520, 1000);
    ctx.stroke();
    ctx.fillText('Lead Architect Jules Niyigena', 1345, 1040);
  };

  useEffect(() => {
    if (currentView === 'certificate') {
      drawCertificate();
    }
  }, [currentView]);

  const downloadCertificate = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `UMURAGE_Certificate_${traineeName.replace(/\s+/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png', 1.0);
    link.click();
  };

  // --- Auth Handlers ---

  const handleLogout = async () => {
    await signOut(auth);
    setCurrentView('landing');
  };

  // --- Views ---

  const LoginView = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        await signInWithEmailAndPassword(auth, email, password);
        setCurrentView('landing');
      } catch (err: any) {
        setError(err.message || 'Failed to login');
      } finally {
        setLoading(false);
      }
    };

    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-md mx-auto px-6 py-24">
        <div className="bg-white p-10 rounded-3xl shadow-xl border border-gray-100">
          <h2 className="text-3xl font-bold mb-2 text-national-blue">Welcome Back</h2>
          <p className="text-gray-500 mb-8">Continue your journey to certification.</p>
          
          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Email Address</label>
              <input 
                type="email" 
                required 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Password</label>
              <input 
                type="password" 
                required 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                placeholder="••••••••"
              />
            </div>
            {error && <p className="text-red-500 text-sm font-medium">{error}</p>}
            <button 
              type="submit" 
              disabled={loading}
              className="w-full btn-primary py-4 text-lg disabled:opacity-50"
            >
              {loading ? 'Logging in...' : 'Login'}
            </button>
          </form>
          <p className="mt-8 text-center text-gray-500 text-sm">
            Don't have an account? <button onClick={() => setCurrentView('signup')} className="text-national-blue font-bold hover:underline">Sign Up</button>
          </p>
        </div>
      </motion.div>
    );
  };

  const SignUpView = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSignUp = async (e: React.FormEvent) => {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const newUser = userCredential.user;
        
        // Create profile immediately
        const newProfile: UserProfile = {
          firstName,
          lastName,
          email: newUser.email!,
          role: 'trainee',
          createdAt: serverTimestamp()
        };
        await setDoc(doc(db, 'users', newUser.uid), newProfile);
        setProfile(newProfile);
        setCurrentView('landing');
      } catch (err: any) {
        setError(err.message || 'Failed to create account');
      } finally {
        setLoading(false);
      }
    };

    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-md mx-auto px-6 py-24">
        <div className="bg-white p-10 rounded-3xl shadow-xl border border-gray-100">
          <h2 className="text-3xl font-bold mb-2 text-national-blue">Join the Academy</h2>
          <p className="text-gray-500 mb-8">Start your national certification today.</p>
          
          <form onSubmit={handleSignUp} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">First Name</label>
                <input 
                  type="text" 
                  required 
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                  placeholder="Jean"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Last Name</label>
                <input 
                  type="text" 
                  required 
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                  placeholder="Paul"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Email Address</label>
              <input 
                type="email" 
                required 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Password</label>
              <input 
                type="password" 
                required 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                placeholder="Min. 6 characters"
              />
            </div>
            {error && <p className="text-red-500 text-sm font-medium">{error}</p>}
            <button 
              type="submit" 
              disabled={loading}
              className="w-full btn-primary py-4 text-lg disabled:opacity-50"
            >
              {loading ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
          <p className="mt-8 text-center text-gray-500 text-sm">
            Already have an account? <button onClick={() => setCurrentView('login')} className="text-national-blue font-bold hover:underline">Login</button>
          </p>
        </div>
      </motion.div>
    );
  };

  const ProfileSetupView = () => {
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSaveProfile = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!user) return;
      setLoading(true);
      try {
        const newProfile: UserProfile = {
          firstName,
          lastName,
          email: user.email!,
          role: 'trainee',
          createdAt: serverTimestamp()
        };
        await setDoc(doc(db, 'users', user.uid), newProfile);
        setProfile(newProfile);
        setCurrentView('landing');
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    return (
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-md mx-auto px-6 py-24">
        <div className="bg-white p-10 rounded-3xl shadow-xl border border-gray-100">
          <h2 className="text-3xl font-bold mb-2 text-national-blue">Complete Profile</h2>
          <p className="text-gray-500 mb-8">We need a few more details for your certificate.</p>
          
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">First Name</label>
                <input 
                  type="text" 
                  required 
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                  placeholder="Jean"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Last Name</label>
                <input 
                  type="text" 
                  required 
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-5 py-3 rounded-xl border-2 border-gray-100 focus:border-national-blue outline-none transition-all"
                  placeholder="Paul"
                />
              </div>
            </div>
            <button 
              type="submit" 
              disabled={loading}
              className="w-full btn-primary py-4 text-lg disabled:opacity-50"
            >
              {loading ? 'Saving...' : 'Complete Setup'}
            </button>
          </form>
        </div>
      </motion.div>
    );
  };

  // --- Views ---

  const ContentPage = ({ title, children }: { title: string, children: React.ReactNode, key?: string }) => (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto px-6 py-12">
      <button 
        onClick={() => setCurrentView('landing')}
        className="text-national-blue font-bold flex items-center gap-2 mb-8 hover:underline"
      >
        <ArrowRight size={20} className="rotate-180" /> Back to Home
      </button>
      <div className="bg-white p-10 md:p-16 rounded-3xl shadow-xl border border-gray-100">
        <h2 className="text-4xl font-bold text-national-blue mb-8">{title}</h2>
        <div className="prose prose-lg max-w-none text-gray-600 leading-relaxed space-y-6">
          {children}
        </div>
        <button 
          onClick={() => setCurrentView('landing')}
          className="mt-12 btn-outline"
        >
          Back to Home
        </button>
      </div>
    </motion.div>
  );

  const LandingPage = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {/* Hero Section */}
      <section 
        className="relative bg-gradient-to-br from-[#004C97] to-[#002B55] text-white py-24 px-6 overflow-hidden"
        aria-labelledby="hero-heading"
      >
        <div className="max-w-7xl mx-auto relative z-10">
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}>
            <h1 id="hero-heading" className="text-6xl md:text-7xl font-bold mb-6 leading-tight">
              Professionalizing Peer <br /> Health Education
            </h1>
            <p className="text-xl md:text-2xl opacity-90 mb-10 max-w-3xl leading-relaxed">
              Master SRH & Mental Health protocols. Pass the AI behavioral simulation. <br />
              Earn your national certification and lead with accuracy and empathy.
            </p>
            <button 
              onClick={() => setCurrentView('quiz')}
              className="bg-growth-green hover:bg-opacity-90 text-white px-10 py-5 rounded-xl font-bold text-xl transition-all flex items-center gap-3 shadow-lg hover:shadow-xl active:scale-95"
              aria-label="Start Certification Assessment"
            >
              Start Certification <ChevronRight size={24} aria-hidden="true" />
            </button>
          </motion.div>
        </div>
        {/* Abstract Shapes */}
        <div className="absolute top-0 right-0 w-1/2 h-full bg-white/5 skew-x-12 -mr-24" aria-hidden="true" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-rwanda-yellow/10 rounded-full blur-3xl -ml-32 -mb-32" aria-hidden="true" />
      </section>

      {/* Modules Grid */}
      <section className="py-20 px-6 bg-[#F8F9FA]" aria-labelledby="modules-heading">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 id="modules-heading" className="text-4xl font-bold text-national-blue mb-4">Core Certification Modules</h2>
            <p className="text-gray-600 text-lg">Comprehensive curriculum designed for institutional excellence.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { icon: <ShieldCheck className="text-national-blue" aria-hidden="true" />, title: "HIV Prevention", desc: "Latest protocols on PrEP, PEP, and window periods.", view: 'module-hiv' as View },
              { icon: <Heart className="text-red-500" aria-hidden="true" />, title: "Youth SRH", desc: "Navigating sexual and reproductive health with accuracy.", view: 'module-srh' as View },
              { icon: <Brain className="text-purple-500" aria-hidden="true" />, title: "Mental Health", desc: "First Aid techniques and reducing community stigma.", view: 'module-mental-health' as View },
              { icon: <MessageSquare className="text-growth-green" aria-hidden="true" />, title: "Active Listening", desc: "Mastering the art of empathetic peer counseling.", view: 'module-listening' as View },
              { icon: <Lock className="text-yellow-600" aria-hidden="true" />, title: "Confidentiality", desc: "Strict adherence to privacy and ethical standards.", view: 'module-confidentiality' as View },
              { icon: <Stethoscope className="text-blue-400" aria-hidden="true" />, title: "Clinical Referrals", desc: "Bridging the gap between peers and professional care.", view: 'module-referrals' as View }
            ].map((item, i) => (
              <article 
                key={i}
                onClick={() => setCurrentView(item.view)}
                className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="w-14 h-14 bg-gray-50 rounded-xl flex items-center justify-center mb-6 group-hover:bg-national-blue/5 transition-colors" aria-hidden="true">
                  {item.icon}
                </div>
                <h3 className="text-xl font-bold mb-3 group-hover:text-national-blue transition-colors">{item.title}</h3>
                <p className="text-gray-600 leading-relaxed">{item.desc}</p>
                <div className="mt-6 flex items-center gap-2 text-national-blue font-bold text-sm opacity-0 group-hover:opacity-100 transition-all">
                  Explore Module <ArrowRight size={16} />
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </motion.div>
  );

  const QuizView = () => {
    const currentQuestion = QUIZ_QUESTIONS[currentQuestionIndex];
    const progress = ((currentQuestionIndex + 1) / QUIZ_QUESTIONS.length) * 100;
    const score = quizAnswers.reduce((acc, ans, idx) => acc + (ans === QUIZ_QUESTIONS[idx].correctIndex ? 1 : 0), 0);
    const isPerfect = score === QUIZ_QUESTIONS.length;

    return (
      <motion.div 
        initial={{ opacity: 0, y: 20 }} 
        animate={{ opacity: 1, y: 0 }} 
        className="max-w-4xl mx-auto px-6 py-12"
        role="main"
        aria-labelledby="quiz-heading"
      >
        <div className="bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
          <div className="bg-national-blue p-8 text-white">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-4">
                <BookOpen size={32} aria-hidden="true" />
                <h2 id="quiz-heading" className="text-3xl font-bold">Knowledge Audit</h2>
              </div>
              <span className="text-lg font-bold opacity-80">Question {currentQuestionIndex + 1} of {QUIZ_QUESTIONS.length}</span>
            </div>
            
            {/* Progress Bar */}
            <div className="w-full h-3 bg-white/20 rounded-full overflow-hidden" aria-label="Quiz Progress">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                className="h-full bg-rwanda-yellow"
              />
            </div>
          </div>
          
          <div className="p-12">
            <fieldset className="space-y-8 border-none p-0 m-0">
              <legend className="text-2xl font-bold text-gray-800 leading-tight mb-8">
                {currentQuestion.question}
              </legend>
              
              <div className="grid gap-4" role="radiogroup" aria-label={`Question ${currentQuestionIndex + 1}`}>
                {currentQuestion.options.map((opt, oIdx) => {
                  const isSelected = quizAnswers[currentQuestionIndex] === oIdx;
                  const isCorrect = currentQuestion.correctIndex === oIdx;
                  const showResult = quizSubmitted;
                  
                  let buttonClass = "text-left p-6 rounded-2xl border-2 transition-all text-lg font-medium ";
                  if (showResult) {
                    if (isCorrect) buttonClass += "border-green-500 bg-green-50 text-green-700";
                    else if (isSelected) buttonClass += "border-red-500 bg-red-50 text-red-700";
                    else buttonClass += "border-gray-100 opacity-50";
                  } else {
                    buttonClass += isSelected ? "border-national-blue bg-blue-50 text-national-blue shadow-md" : "border-gray-100 hover:border-national-blue/30 hover:bg-gray-50";
                  }

                  return (
                    <button
                      key={oIdx}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={quizSubmitted}
                      onClick={() => {
                        const newAns = [...quizAnswers];
                        newAns[currentQuestionIndex] = oIdx;
                        setQuizAnswers(newAns);
                      }}
                      className={buttonClass}
                    >
                      <div className="flex items-center justify-between">
                        <span>{opt}</span>
                        {showResult && isCorrect && <CheckCircle2 size={24} className="text-green-600" aria-label="Correct answer" />}
                        {showResult && isSelected && !isCorrect && <AlertCircle size={24} className="text-red-600" aria-label="Incorrect answer" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <div className="p-8 bg-gray-50 border-t border-gray-100 flex flex-col items-center gap-6">
            {quizSubmitted && !isPerfect && (
              <div 
                className="w-full p-6 bg-red-100 text-red-700 rounded-2xl flex items-center gap-4 animate-shake"
                role="alert"
                aria-live="assertive"
              >
                <AlertCircle size={32} aria-hidden="true" />
                <div>
                  <p className="font-bold text-lg">Accuracy not met ({score}/{QUIZ_QUESTIONS.length}).</p>
                  <p>Peer educators must be 100% accurate on medical facts. Please review and try again.</p>
                </div>
              </div>
            )}
            
            <div className="flex gap-4 w-full justify-between">
              <button 
                onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                disabled={currentQuestionIndex === 0 || quizSubmitted}
                className="btn-outline flex items-center gap-2 disabled:opacity-30"
              >
                Previous
              </button>

              {currentQuestionIndex < QUIZ_QUESTIONS.length - 1 ? (
                <button 
                  onClick={() => setCurrentQuestionIndex(prev => prev + 1)}
                  disabled={quizAnswers[currentQuestionIndex] === -1}
                  className="btn-primary flex items-center gap-2 disabled:opacity-50"
                >
                  Next Question <ArrowRight size={20} />
                </button>
              ) : (
                <div className="flex gap-4">
                  {quizSubmitted && !isPerfect && (
                    <button 
                      onClick={() => {
                        setQuizSubmitted(false);
                        setQuizAnswers(new Array(QUIZ_QUESTIONS.length).fill(-1));
                        setCurrentQuestionIndex(0);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="btn-outline flex items-center gap-2"
                      aria-label="Reset Quiz and try again"
                    >
                      <RefreshCcw size={20} aria-hidden="true" /> Reset Quiz
                    </button>
                  )}
                  {!quizSubmitted && (
                    <button 
                      onClick={handleQuizSubmit}
                      disabled={quizAnswers.includes(-1)}
                      className="btn-primary flex items-center gap-2 disabled:opacity-50"
                      aria-label="Submit Knowledge Audit"
                    >
                      Submit Audit <ArrowRight size={20} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    );
  };

  const NameCaptureView = () => (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }} 
      animate={{ opacity: 1, scale: 1 }} 
      className="max-w-2xl mx-auto px-6 py-24 text-center"
      role="main"
      aria-labelledby="name-capture-heading"
    >
      <div className="bg-white p-12 rounded-3xl shadow-xl border border-gray-100">
        <div className="w-20 h-20 bg-green-100 text-growth-green rounded-full flex items-center justify-center mx-auto mb-8" aria-hidden="true">
          <CheckCircle2 size={48} />
        </div>
        <h2 id="name-capture-heading" className="text-4xl font-bold mb-4">Medical Audit Passed!</h2>
        <p className="text-gray-600 text-lg mb-10">You have demonstrated perfect accuracy. Now, let's prepare your official credential.</p>
        
        <div className="space-y-6 text-left">
          <label htmlFor="trainee-name" className="block text-sm font-bold text-gray-700 uppercase tracking-wider">Full Name for Certificate</label>
          <input 
            id="trainee-name"
            type="text"
            value={traineeName}
            onChange={(e) => setTraineeName(e.target.value)}
            placeholder="e.g. Jean-Paul Niyomugabo"
            className="w-full px-6 py-4 rounded-xl border-2 border-gray-100 focus:border-national-blue focus:outline-none text-xl font-medium"
            aria-required="true"
          />
          <button 
            onClick={handleStartSimulator}
            disabled={!traineeName.trim()}
            className="w-full btn-primary py-5 text-xl disabled:opacity-50"
            aria-label="Proceed to Empathy Simulator"
          >
            Enter the Empathy Simulator
          </button>
        </div>
      </div>
    </motion.div>
  );

  const SimulatorView = () => (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      className="max-w-5xl mx-auto px-6 py-8 h-[calc(100vh-140px)] flex flex-col"
      role="main"
      aria-label="Empathy Simulation Chat"
    >
      <div className="bg-white rounded-t-3xl border-x border-t border-gray-200 p-6 flex items-center justify-between shadow-sm" role="banner">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 relative" aria-hidden="true">
            <Users size={32} />
            <div className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 border-2 border-white rounded-full" />
          </div>
          <div>
            <h3 className="text-xl font-bold">Eric (19, Kigali)</h3>
            <div className="flex items-center gap-2 text-red-500 text-sm font-bold" aria-label="Status: High Risk, High Stigma">
              <AlertCircle size={14} aria-hidden="true" /> High Risk, High Stigma
            </div>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-400 uppercase tracking-widest font-black mb-1">Behavioral Assessment</p>
          <div className="flex items-center gap-2 justify-end" aria-label={`Progress: ${exchangeCount} of 4 exchanges`}>
            <div className="h-2 w-32 bg-gray-100 rounded-full overflow-hidden" aria-hidden="true">
              <div className="h-full bg-national-blue transition-all" style={{ width: `${(exchangeCount / 4) * 100}%` }} />
            </div>
            <span className="text-sm font-bold text-national-blue" aria-hidden="true">{exchangeCount}/4</span>
          </div>
        </div>
      </div>

      <div 
        className="flex-1 bg-gray-50 border-x border-gray-200 overflow-y-auto p-8 chat-scrollbar"
        aria-live="polite"
        aria-relevant="additions"
      >
        <div className="space-y-8">
          {messages.map((m, idx) => (
            <motion.div 
              initial={{ opacity: 0, y: 10 }} 
              animate={{ opacity: 1, y: 0 }}
              key={idx} 
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div 
                className={`max-w-[75%] p-5 rounded-2xl shadow-sm ${
                  m.role === 'user' 
                    ? 'bg-national-blue text-white rounded-tr-none' 
                    : 'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
                }`}
                aria-label={m.role === 'user' ? "Your message" : "Eric's message"}
              >
                <p className="leading-relaxed">{m.content}</p>
              </div>
            </motion.div>
          ))}
          {isTyping && (
            <div className="flex justify-start" aria-label="Eric is typing">
              <div className="bg-white p-5 rounded-2xl rounded-tl-none shadow-sm border border-gray-100 flex gap-2">
                <span className="w-2 h-2 bg-gray-300 rounded-full animate-bounce" />
                <span className="w-2 h-2 bg-gray-300 rounded-full animate-bounce [animation-delay:0.2s]" />
                <span className="w-2 h-2 bg-gray-300 rounded-full animate-bounce [animation-delay:0.4s]" />
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
      </div>

      <div className="bg-white rounded-b-3xl border border-gray-200 p-6">
        {simulatorResult ? (
          <div className="text-center py-6" role="status" aria-live="polite">
            <div className={`inline-flex items-center gap-3 px-8 py-4 rounded-2xl mb-6 ${
              simulatorResult.passed && simulatorResult.empathyScore >= 80 
                ? 'bg-green-100 text-green-700' 
                : 'bg-red-100 text-red-700'
            }`}>
              {simulatorResult.passed && simulatorResult.empathyScore >= 80 ? (
                <><CheckCircle2 size={32} aria-hidden="true" /> <div className="text-left"><p className="font-bold text-xl">Simulation Passed!</p><p>Empathy Score: {simulatorResult.empathyScore}%</p></div></>
              ) : (
                <><AlertCircle size={32} aria-hidden="true" /> <div className="text-left"><p className="font-bold text-xl">Simulation Failed.</p><p>Empathy Score: {simulatorResult.empathyScore}%</p></div></>
              )}
            </div>
            <div className="flex justify-center gap-4">
              {simulatorResult.passed && simulatorResult.empathyScore >= 80 ? (
                <button 
                  onClick={() => setCurrentView('certificate')} 
                  className="btn-primary px-12 py-4 text-lg"
                  aria-label="View and Download National Certificate"
                >
                  Generate National Certificate
                </button>
              ) : (
                <button 
                  onClick={() => window.location.reload()} 
                  className="btn-outline flex items-center gap-2"
                  aria-label="Restart Certification Process"
                >
                  <RefreshCcw size={20} aria-hidden="true" /> Restart Certification
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex gap-4">
            <label htmlFor="chat-input" className="sr-only">Type your empathetic response</label>
            <input
              id="chat-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder="Type your empathetic response..."
              className="flex-1 border-2 border-gray-100 rounded-2xl px-6 py-4 focus:outline-none focus:border-national-blue text-lg"
              aria-label="Message input"
            />
            <button 
              onClick={handleSendMessage}
              disabled={!inputText.trim() || isTyping}
              className="bg-national-blue text-white px-8 rounded-2xl hover:bg-opacity-90 disabled:opacity-50 transition-all flex items-center justify-center"
              aria-label="Send message"
            >
              <Send size={28} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );

  const CertificateView = () => (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      className="max-w-5xl mx-auto px-6 py-12 text-center"
      role="main"
      aria-labelledby="cert-heading"
    >
      <div className="mb-12">
        <h2 id="cert-heading" className="text-5xl font-bold text-national-blue mb-4">Certification Complete</h2>
        <p className="text-gray-600 text-xl">Congratulations, {traineeName}. You are now a certified Peer Health Educator.</p>
      </div>

      <div className="bg-white p-6 rounded-3xl shadow-2xl inline-block mb-12 border border-gray-100">
        <canvas 
          ref={canvasRef} 
          className="max-w-full h-auto rounded-lg shadow-inner border border-gray-200"
          aria-label={`Official UMURAGE E-ACADEMY Certificate for ${traineeName}`}
          role="img"
        />
      </div>

      <div className="flex justify-center gap-6">
        <button 
          onClick={downloadCertificate} 
          className="btn-primary flex items-center gap-3 px-10 py-5 text-xl"
          aria-label="Download your certificate as a PNG image"
        >
          <Download size={24} aria-hidden="true" /> Download Official Certificate
        </button>
        <button 
          onClick={() => window.location.reload()} 
          className="btn-outline px-10 py-5 text-xl"
          aria-label="Return to the landing page"
        >
          Back to Home
        </button>
      </div>
    </motion.div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA]">
      {/* Navigation */}
      <header className="bg-white border-b border-gray-100 py-4 px-8 sticky top-0 z-50 shadow-sm" role="banner">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div 
            className="flex items-center gap-3 cursor-pointer" 
            onClick={() => setCurrentView('landing')}
            role="link"
            tabIndex={0}
            aria-label="UMURAGE E-ACADEMY Home"
            onKeyDown={(e) => e.key === 'Enter' && setCurrentView('landing')}
          >
            <div className="w-12 h-12 bg-national-blue rounded-xl flex items-center justify-center text-white font-black text-2xl shadow-inner" aria-hidden="true">U</div>
            <span className="font-black text-2xl tracking-tighter text-national-blue">UMURAGE E-ACADEMY</span>
          </div>
          <nav className="hidden lg:flex items-center gap-10 text-sm font-bold text-gray-500 uppercase tracking-widest" aria-label="Main navigation">
            <button onClick={() => setCurrentView('knowledge-hub')} className="hover:text-national-blue transition-colors cursor-pointer">Knowledge Hub</button>
            <button onClick={() => setCurrentView('moh-guidelines')} className="hover:text-national-blue transition-colors cursor-pointer">MoH Guidelines</button>
            <button onClick={() => setCurrentView('support')} className="hover:text-national-blue transition-colors cursor-pointer">Support</button>
          </nav>
          <div className="flex items-center gap-4">
            {isAuthLoading ? (
              <div className="w-24 h-8 bg-gray-100 animate-pulse rounded-lg" />
            ) : user ? (
              <div className="flex items-center gap-4">
                <span className="text-sm font-bold text-national-blue">
                  {profile ? `Hello, ${profile.firstName}` : user.email}
                </span>
                <button onClick={handleLogout} className="btn-outline px-6 py-2 text-sm" aria-label="Logout">Logout</button>
              </div>
            ) : (
              <>
                <button onClick={() => setCurrentView('login')} className="btn-outline px-6 py-2 text-sm" aria-label="Login to your account">Login</button>
                <button onClick={() => setCurrentView('signup')} className="btn-primary px-6 py-2 text-sm" aria-label="Sign up for a new account">Sign Up</button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1" id="main-content">
        <AnimatePresence mode="wait">
          {currentView === 'landing' && <LandingPage key="landing" />}
          {currentView === 'quiz' && <QuizView key="quiz" />}
          {currentView === 'name-capture' && <NameCaptureView key="name" />}
          {currentView === 'simulator' && <SimulatorView key="simulator" />}
          {currentView === 'certificate' && <CertificateView key="certificate" />}
          {currentView === 'login' && <LoginView key="login" />}
          {currentView === 'signup' && <SignUpView key="signup" />}
          {currentView === 'profile-setup' && <ProfileSetupView key="profile" />}

          {/* New Content Views */}
          {currentView === 'knowledge-hub' && (
            <ContentPage key="hub" title="Knowledge Hub">
              <p>Welcome to the central repository for peer education excellence. This hub provides the latest evidence-based resources for health educators across Rwanda.</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Comprehensive SRH Toolkits</li>
                <li>Mental Health Assessment Frameworks</li>
                <li>Community Engagement Strategies</li>
                <li>Peer-to-Peer Mentorship Guides</li>
              </ul>
            </ContentPage>
          )}

          {currentView === 'moh-guidelines' && (
            <ContentPage key="moh" title="MoH Guidelines">
              <p>The UMURAGE E-ACADEMY strictly adheres to the Rwanda Ministry of Health (MoH) national protocols for peer education and community health outreach.</p>
              <p>Our curriculum is validated by national health experts to ensure that every certified peer educator provides accurate, safe, and professional guidance to their community.</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>National SRH Policy Alignment</li>
                <li>HIV Prevention Standards (2024 Update)</li>
                <li>Clinical Referral Pathways</li>
                <li>Ethical Conduct & Confidentiality Protocols</li>
              </ul>
            </ContentPage>
          )}

          {currentView === 'support' && (
            <ContentPage key="support" title="Technical Support">
              <p>Need assistance with the platform or your certification process? Our support team is here to help you succeed.</p>
              <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100">
                <h4 className="font-bold text-national-blue mb-2">Contact Information</h4>
                <p>Email: support@umurage.rw</p>
                <p>WhatsApp: +250 787 018 450</p>
                <p>Hours: Mon-Fri, 8:30 AM - 5:00 PM (CAT)</p>
              </div>
            </ContentPage>
          )}

          {currentView === 'module-hiv' && (
            <ContentPage key="hiv" title="HIV Prevention Protocol">
              <p>Mastering HIV prevention is critical for peer educators. This module covers the biological and social aspects of prevention.</p>
              <h4 className="font-bold text-national-blue mt-4">Key Concepts:</h4>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>PrEP (Pre-Exposure Prophylaxis):</strong> Daily medication for HIV-negative people at high risk.</li>
                <li><strong>PEP (Post-Exposure Prophylaxis):</strong> Emergency medication started within 72 hours of potential exposure.</li>
                <li><strong>Window Period:</strong> Understanding the time between exposure and detection for accurate testing.</li>
                <li><strong>U=U (Undetectable = Untransmittable):</strong> The science of viral suppression.</li>
              </ul>
            </ContentPage>
          )}

          {currentView === 'module-srh' && (
            <ContentPage key="srh" title="Youth SRH Excellence">
              <p>Sexual and Reproductive Health (SRH) is a fundamental right. We empower youth to make informed decisions about their bodies and futures.</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Contraceptive options and efficacy</li>
                <li>STI prevention and screening protocols</li>
                <li>Consent and healthy relationship dynamics</li>
                <li>Menstrual health management</li>
              </ul>
            </ContentPage>
          )}

          {currentView === 'module-mental-health' && (
            <ContentPage key="mental" title="Mental Health First Aid">
              <p>Peer educators are often the first point of contact for youth in distress. Learn to recognize signs and provide initial support.</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Identifying signs of anxiety and depression</li>
                <li>Crisis intervention and suicide prevention</li>
                <li>Reducing community stigma through education</li>
                <li>Self-care for the peer educator</li>
              </ul>
            </ContentPage>
          )}

          {currentView === 'module-listening' && (
            <ContentPage key="listening" title="Active Listening Mastery">
              <p>Communication is 10% what you say and 90% how you listen. Master the techniques that build trust and empathy.</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Non-verbal communication cues</li>
                <li>Reflective listening and paraphrasing</li>
                <li>Validating emotions without judgment</li>
                <li>Asking open-ended, empowering questions</li>
              </ul>
            </ContentPage>
          )}

          {currentView === 'module-confidentiality' && (
            <ContentPage key="confidential" title="Ethics & Confidentiality">
              <p>Trust is the foundation of peer education. Without strict confidentiality, the system fails.</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>The limits of confidentiality (harm to self/others)</li>
                <li>Data privacy and record-keeping standards</li>
                <li>Ethical boundaries in peer relationships</li>
                <li>Professionalism in community settings</li>
              </ul>
            </ContentPage>
          )}

          {currentView === 'module-referrals' && (
            <ContentPage key="referrals" title="Clinical Referral Pathways">
              <p>Peer educators bridge the gap between the community and the clinic. Learn how to navigate the healthcare system.</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Mapping youth-friendly health services</li>
                <li>The "Warm Hand-off" technique</li>
                <li>Following up without being intrusive</li>
                <li>Overcoming barriers to clinical access</li>
              </ul>
            </ContentPage>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-100 py-12 px-8" role="contentinfo">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8 mb-8">
            <div className="flex items-center gap-3 opacity-50 cursor-pointer" onClick={() => setCurrentView('landing')}>
              <div className="w-8 h-8 bg-gray-400 rounded-lg" aria-hidden="true" />
              <span className="font-bold text-gray-500">UMURAGE E-ACADEMY</span>
            </div>
            <div className="flex items-center gap-12 grayscale opacity-40">
              <div className="flex flex-col items-center">
                <div className="w-16 h-8 bg-gray-300 rounded mb-1" aria-hidden="true" />
                <span className="text-[10px] font-bold uppercase">MoH Rwanda</span>
              </div>
              <div className="flex flex-col items-center">
                <div className="w-16 h-8 bg-gray-300 rounded mb-1" aria-hidden="true" />
                <span className="text-[10px] font-bold uppercase">Partner Org</span>
              </div>
            </div>
          </div>
          <div className="pt-8 border-t border-gray-50 text-center md:text-left">
            <p className="text-gray-400 text-sm font-medium">© 2026 UMURAGE E-ACADEMY. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
