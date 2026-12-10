import { useEffect, useRef, useState } from 'react';
import { BookOpen, BrainCircuit, Code2, History, LogOut, Menu, MessageSquare, Plus, Search, Send, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api';
import ChatMessage from './ChatMessage';

const starters = [
  { icon: BookOpen, title: 'Learn something new', text: 'Explain a concept, one step at a time.', prompt: 'Help me understand how a large language model works in simple terms.' },
  { icon: Code2, title: 'Think through code', text: 'Make the complicated feel simple.', prompt: 'Explain the difference between a Python list and a tuple, with a small example.' },
  { icon: Sparkles, title: 'Make a plan', text: 'Turn an idea into a next step.', prompt: 'Help me make a beginner-friendly plan to learn Python. Ask me about my experience first.' },
];

export default function ChatWorkspace({ user, onLogout }) {
  const [chats, setChats] = useState([]);
  const [chatId, setChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const requestVersion = useRef(0);
  const busy = loading || sending || loggingOut;
  const selectedChat = chats.find((chat) => chat.id === chatId);

  // A page refresh or fresh login restores the most recently updated chat.
  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const saved = await api('/chats');
        if (!active) return;
        setChats(saved);
        if (saved.length) {
          const history = await api(`/chats/${saved[0].id}/messages`);
          if (!active) return;
          setChatId(saved[0].id); setMessages(history);
        }
      } catch (error) { if (active) setError(error.message); }
      finally { if (active) setLoading(false); }
    }
    restore();
    return () => { active = false; };
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, pending]);

  async function openChat(id) {
    const version = ++requestVersion.current;
    setLoading(true); setError(''); setSidebarOpen(false); setDraft('');
    try {
      const saved = await api(`/chats/${id}/messages`);
      if (version === requestVersion.current) { setChatId(id); setMessages(saved); }
    } catch (error) { if (version === requestVersion.current) setError(error.message); }
    finally { if (version === requestVersion.current) setLoading(false); }
  }

  function newChat() {
    setChatId(null); setMessages([]); setDraft(''); setError(''); setSidebarOpen(false);
    inputRef.current?.focus();
  }

  async function send(event) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    setSending(true); setPending(question); setDraft(''); setError('');
    try {
      let id = chatId;
      if (!id) {
        const created = await api('/chats', { method: 'POST' });
        id = created.id;
        setChatId(id); setChats((items) => [created, ...items]);
      }
      const answer = await api(`/chats/${id}/messages`, { method: 'POST', body: { content: question } });
      setMessages((items) => [...items, ...answer.messages]);
      setChats((items) => [answer.conversation, ...items.filter((chat) => chat.id !== id)]);
    } catch (error) { setDraft(question); setError(error.message); }
    finally { setSending(false); setPending(''); }
  }

  async function removeChat(chat) {
    if (!window.confirm(`Delete "${chat.title}" and its messages? This cannot be undone.`)) return;
    setLoading(true); setError('');
    try {
      await api(`/chats/${chat.id}`, { method: 'DELETE' });
      setChats((items) => items.filter((item) => item.id !== chat.id));
      if (chat.id === chatId) newChat();
    } catch (error) { setError(error.message); }
    finally { setLoading(false); }
  }

  async function logout() {
    setLoggingOut(true); setError('');
    try { await api('/auth/logout', { method: 'POST' }); onLogout(); }
    catch (error) { setError(error.message); setLoggingOut(false); }
  }

  return (
    <main className="chat-app">
      {sidebarOpen && <button className="sidebar-overlay" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand"><div className="brand"><span className="brand-icon"><BrainCircuit size={22} /></span>Recall<span>AI</span></div><button className="icon-button mobile-only" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}><X size={20} /></button></div>
        <button className="new-chat" disabled={busy} onClick={newChat}><Plus size={18} /> New conversation</button>
        <label className="search-box"><Search size={16} /><input aria-label="Search conversations" placeholder="Search conversations" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <div className="sidebar-label">YOUR CONVERSATIONS <span>{chats.length}</span></div>
        <nav className="chat-list" aria-label="Saved conversations">
          {chats.filter((chat) => chat.title.toLowerCase().includes(search.toLowerCase())).map((chat) => (
            <div key={chat.id} className={`chat-item ${chat.id === chatId ? 'selected' : ''}`}>
              <button className="chat-select" disabled={busy} onClick={() => openChat(chat.id)} aria-current={chat.id === chatId ? 'page' : undefined}><MessageSquare size={16} /><span>{chat.title}</span></button>
              <button className="delete-chat" title={`Delete ${chat.title}`} aria-label={`Delete ${chat.title}`} disabled={busy} onClick={() => removeChat(chat)}><Trash2 size={14} /></button>
            </div>
          ))}
          {!loading && !chats.length && <p className="sidebar-empty">Your conversations will appear here. Start with a question.</p>}
          {!!chats.length && !chats.some((chat) => chat.title.toLowerCase().includes(search.toLowerCase())) && <p className="sidebar-empty">No matching conversations.</p>}
        </nav>
        <div className="memory-note"><History size={18} /><div><strong>Pick up where you left off</strong><p>Your conversations are saved to your account.</p></div></div>
        <div className="profile"><span className="profile-avatar">{user.name.charAt(0).toUpperCase()}</span><div className="profile-text"><strong>{user.name}</strong><span title={user.email}>{user.email}</span></div><button className="icon-button" aria-label="Log out" title="Log out" disabled={busy} onClick={logout}><LogOut size={18} /></button></div>
      </aside>

      <section className="chat-main">
        <header className="chat-header"><div className="chat-header-title"><button className="icon-button mobile-only" aria-label="Open sidebar" onClick={() => setSidebarOpen(true)}><Menu size={22} /></button><div><h1>{selectedChat?.title || 'A fresh conversation'}</h1><p>A little curiosity. A lot of possibility.</p></div></div><span className="model-badge"><Sparkles size={14} /> Powered by Groq</span></header>
        <div className="conversation-area" aria-busy={loading || sending}>
          {loading ? <div className="loading-history" role="status">Loading your conversations…</div> : !messages.length && !pending ? (
            <div className="welcome">
              <div className="welcome-icon"><BrainCircuit size={34} /></div>
              <span className="section-label">LET’S THINK TOGETHER</span>
              <h2>What’s on your mind, {user.name.split(' ')[0]}?</h2>
              <p>Ask a question, explore an idea, or work through a problem.<br />We’ll take it from here, together.</p>
              <div className="starter-grid">{starters.map(({ icon: Icon, title, text, prompt }) => <button className="starter-card" key={title} disabled={busy} onClick={() => { setDraft(prompt); inputRef.current?.focus(); }}><Icon size={21} /><strong>{title}</strong><span>{text}</span></button>)}</div>
              <div className="welcome-note"><History size={15} /> Every conversation is a place you can come back to.</div>
            </div>
          ) : <div className="messages">{messages.map((message) => <ChatMessage key={message.id} message={message} />)}{pending && <><ChatMessage message={{ role: 'user', content: pending }} /><div className="thinking" role="status"><BrainCircuit size={19} /><span>RecallAI is thinking<span className="dots">…</span></span></div></>}<div ref={bottomRef} /></div>}
        </div>
        <div className="composer-area">
          {error && <div className="error-box chat-error" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={17} /></button></div>}
          <form className="composer" onSubmit={send}>
            <textarea ref={inputRef} aria-label="Message RecallAI" placeholder="Ask anything. We’ll remember the conversation." value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} rows={2} disabled={busy} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(event); } }} />
            <div className="composer-tools"><span>Enter to send <span className="composer-hint">· Shift + Enter for a new line</span></span><div><span className="character-count">{draft.length}/4000</span><button className="send-button" aria-label="Send message" disabled={!draft.trim() || busy}><Send size={18} /></button></div></div>
          </form>
          <p className="composer-footer">RecallAI can make mistakes. Check important information.</p>
        </div>
      </section>
    </main>
  );
}
