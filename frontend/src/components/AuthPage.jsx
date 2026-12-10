import { useState } from 'react';
import { BrainCircuit, Check, History, MessageSquare, Sparkles } from 'lucide-react';
import { api } from '../api';

export default function AuthPage({ onLogin, notice }) {
  const [isSignup, setIsSignup] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const body = isSignup ? { ...form, name: form.name.trim(), email: form.email.trim() }
        : { email: form.email.trim(), password: form.password };
      onLogin(await api(`/auth/${isSignup ? 'signup' : 'login'}`, { method: 'POST', body }));
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  function field(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  return (
    <main className="auth-page">
      <section className="brand-panel" aria-label="About RecallAI">
        <div className="brand"><span className="brand-icon"><BrainCircuit size={23} /></span>Recall<span>AI</span></div>
        <div className="brand-story">
          <span className="eyebrow"><Sparkles size={15} /> A LITTLE CONTEXT GOES A LONG WAY</span>
          <h1>Good conversations<br />deserve a memory.</h1>
          <p>A space to ask, explore, and think things through.<br className="desktop-break" /> Pick up right where you left off.</p>
          <div className="conversation-preview" aria-label="Example conversation">
            <div className="preview-label"><MessageSquare size={15} /> THE CONVERSATION CONTINUES</div>
            <div className="preview-question">I’m learning Python. Let’s start with the basics.</div>
            <div className="preview-answer"><BrainCircuit size={22} /><p>Absolutely. We’ll take it one step at a time.</p></div>
            <div className="preview-divider"><span>Later, in the same chat</span></div>
            <div className="preview-question">What should I learn next?</div>
            <div className="preview-answer"><BrainCircuit size={22} /><p>Let’s build on our Python basics with a small project.</p></div>
          </div>
          <div className="brand-benefits"><span><Check size={16} /> Saved conversations</span><span><Check size={16} /> Context that carries over</span></div>
        </div>
        <div className="brand-foot">Your conversation, continued.</div>
      </section>

      <section className="auth-section">
        <div className="auth-card">
          <div className="auth-symbol"><History size={25} /></div>
          <span className="section-label">YOUR SPACE TO THINK</span>
          <h2>{isSignup ? 'Start a conversation.' : 'Welcome back.'}</h2>
          <p className="muted">{isSignup ? 'Create an account and make room for your ideas.' : 'Your ideas and conversations are right where you left them.'}</p>
          <div className="auth-tabs" aria-label="Account options">
            <button type="button" className={!isSignup ? 'active' : ''} disabled={busy} onClick={() => { setIsSignup(false); setError(''); }}>Log in</button>
            <button type="button" className={isSignup ? 'active' : ''} disabled={busy} onClick={() => { setIsSignup(true); setError(''); }}>Sign up</button>
          </div>
          {(error || notice) && <div className="error-box" role="alert">{error || notice}</div>}
          <form onSubmit={submit}>
            {isSignup && <label>Full name<input name="name" autoComplete="name" placeholder="Your name" value={form.name} onChange={field} required maxLength={80} disabled={busy} /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={field} required maxLength={254} disabled={busy} /></label>
            <label>Password<input name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'} value={form.password} onChange={field} minLength={isSignup ? 8 : 1} maxLength={128} required disabled={busy} /></label>
            <button className="primary auth-submit" disabled={busy}>{busy ? 'Just a moment…' : isSignup ? 'Create account' : 'Log in'}</button>
          </form>
          <p className="auth-switch">{isSignup ? 'Already have an account?' : 'New to RecallAI?'} <button disabled={busy} onClick={() => { setIsSignup(!isSignup); setError(''); }}>{isSignup ? 'Log in' : 'Create an account'}</button></p>
          <div className="auth-note"><History size={16} /> Your chat history is saved to your account.</div>
        </div>
        <footer className="auth-footer">RecallAI <span>Made for the next question.</span></footer>
      </section>
    </main>
  );
}
