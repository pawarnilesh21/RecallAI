import { useEffect, useState } from 'react';
import { BrainCircuit } from 'lucide-react';
import { api } from './api';
import AuthPage from './components/AuthPage';
import ChatWorkspace from './components/ChatWorkspace';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api('/auth/me').then((data) => { if (active) setUser(data); })
      .catch((error) => { if (active && error.status !== 401) setNotice(error.message); })
      .finally(() => { if (active) setLoading(false); });
    function expired() {
      setUser(null);
      setNotice('Your session has expired. Log in to continue your conversations.');
    }
    window.addEventListener('session-expired', expired);
    return () => { active = false; window.removeEventListener('session-expired', expired); };
  }, []);

  if (loading) return <div className="app-loading"><BrainCircuit size={36} /><p>Opening RecallAI…</p></div>;
  if (!user) return <AuthPage notice={notice} onLogin={(data) => { setNotice(''); setUser(data); }} />;
  return <ChatWorkspace user={user} onLogout={() => setUser(null)} />;
}
