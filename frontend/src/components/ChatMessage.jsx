import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BrainCircuit, UserRound } from 'lucide-react';

export default function ChatMessage({ message }) {
  const isUser = message.role === 'user';
  return (
    <article className={`message ${isUser ? 'user-message' : ''}`}>
      <div className="message-avatar">{isUser ? <UserRound size={18} /> : <BrainCircuit size={19} />}</div>
      <div className="message-body">
        <span className="message-author">{isUser ? 'You' : 'RecallAI'}</span>
        {isUser ? <p className="user-text">{message.content}</p> : <div className="markdown">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
            a: ({ children, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer">{children}</a>,
          }}>{message.content}</ReactMarkdown>
        </div>}
      </div>
    </article>
  );
}
