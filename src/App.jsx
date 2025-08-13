import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

export default function App() {
  const [sessions, setSessions] = useState([]);
  const [current, setCurrent] = useState(null);
  const [input, setInput] = useState('');
  const [provider, setProvider] = useState('ollama'); // 'ollama' | 'groq'
  const [typingText, setTypingText] = useState('');
  const [isAnswering, setIsAnswering] = useState(false);

  // Load sessions on mount
  useEffect(() => { fetchSessions(); }, []);

  async function fetchSessions(){
    const res = await fetch('https://myllm-k2v3.onrender.com/api/sessions');
    const json = await res.json();
    setSessions(json.sessions || []);
    if (!current && (json.sessions||[]).length) {
      setCurrent(json.sessions[0]);
    }
  }

  async function newChat(){
    const res = await fetch('https://myllm-k2v3.onrender.com/api/session', { 
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: `Chat ${sessions.length + 1}`, provider })
    });
    const sess = await res.json();
    setSessions([sess, ...sessions]);
    setCurrent(sess);
  }

  async function renameChat(id){
    const title = prompt('Rename chat to:');
    if (!title) return;
    const res = await fetch(`https://myllm-k2v3.onrender.com/api/session/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title })
    });
    const upd = await res.json();
    setSessions(sessions.map(s=>s.id===id?upd:s));
    if (current?.id===id) setCurrent(upd);
  }

  async function deleteChat(id){
    if (!confirm('Delete this chat?')) return;
    await fetch(`https://myllm-k2v3.onrender.com/api/session/${id}`, { method: 'DELETE' });
    const next = sessions.filter(s=>s.id!==id);
    setSessions(next);
    if (current?.id===id) setCurrent(next[0] || null);
  }

  const [messages, setMessages] = useState([]);
  useEffect(()=>{ (async()=>{
    if (!current) return setMessages([]);
    const res = await fetch(`https://myllm-k2v3.onrender.com/api/messages/${current.id}`);
    const json = await res.json();
    setMessages(json.messages || []);
  })(); }, [current]);

  async function sendMessage(){
    const text = input.trim();
    if (!text || !current) return;
    setInput('');
    const optimistic = [...messages, { role: 'user', content: text }];
    setMessages(optimistic);
    setIsAnswering(true);
    setTypingText('');

    // Request answer
    const res = await fetch('https://myllm-k2v3.onrender.com/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: current.id, message: text, provider })
    });
    const json = await res.json();

    const answer = json.answer || json.error || 'Error';

    // Simulated typing effect on the client
    await typeOut(answer, (partial)=>{
      const withAssistant = [...optimistic, { role: 'assistant', content: partial }];
      setMessages(withAssistant);
    });

    setIsAnswering(false);
  }

  function typeOut(fullText, onUpdate){
    return new Promise(resolve => {
      let i = 0;
      const speed = 10; // ms per character
      const timer = setInterval(()=>{
        i += 3; // reveal in chunks
        if (i >= fullText.length) { i = fullText.length; clearInterval(timer); resolve(); }
        onUpdate(fullText.slice(0, i));
      }, speed);
    });
  }

  function MessageBubble({ msg }){
    const isUser = msg.role === 'user';
    return (
      <div className={`w-full my-2 flex ${isUser ? 'justify-end' : 'justify-start'}`}>
        <div className={`max-w-[80%] rounded-2xl px-4 py-3 shadow ${isUser ? 'bg-blue-600 text-white' : 'bg-neutral-900 text-neutral-100'}`}>
          {!isUser && <div className="text-xs opacity-70 mb-1">🤖 AI</div>}
          {isUser && <div className="text-xs opacity-70 mb-1 text-right">🧑‍💻 You</div>}
          <div className="prose prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {msg.content}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-neutral-950 text-neutral-100 flex">
      {/* Sidebar */}
      <aside className="w-80 border-r border-neutral-800 p-4 hidden md:flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold">⚙️ Hybrid AI Chat</h1>
          <button onClick={newChat} className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700">+ New</button>
        </div>
        <div className="mt-2 space-y-2 overflow-auto pr-1">
          {sessions.map(s => (
            <div key={s.id} className={`p-3 rounded-xl cursor-pointer border ${current?.id===s.id ? 'border-blue-500 bg-neutral-900' : 'border-neutral-800 hover:bg-neutral-900'}`} onClick={()=>setCurrent(s)}>
              <div className="flex items-center justify-between gap-2">
                <div className="truncate">{s.title}</div>
                <div className="flex gap-1">
                  <button className="text-xs opacity-70 hover:opacity-100" onClick={(e)=>{e.stopPropagation(); renameChat(s.id);}}>✏️</button>
                  <button className="text-xs opacity-70 hover:opacity-100" onClick={(e)=>{e.stopPropagation(); deleteChat(s.id);}}>🗑️</button>
                </div>
              </div>
              <div className="text-[11px] opacity-60 mt-1">{new Date(s.updatedAt).toLocaleString()}</div>
            </div>
          ))}
        </div>
        <div className="mt-auto pt-3 border-t border-neutral-800">
          <div className="text-xs mb-2 opacity-70">Provider</div>
          <div className="flex gap-2">
            <button className={`flex-1 px-3 py-2 rounded-xl ${provider==='ollama'?'bg-blue-600':'bg-neutral-800 hover:bg-neutral-700'}`} onClick={()=>setProvider('ollama')}>💻 Ollama</button>
            <button className={`flex-1 px-3 py-2 rounded-xl ${provider==='groq'?'bg-blue-600':'bg-neutral-800 hover:bg-neutral-700'}`} onClick={()=>setProvider('groq')}>☁️ Groq</button>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <main className="flex-1 flex flex-col h-screen">
        {/* Header */}
        <header className="p-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-blue-600 flex items-center justify-center">🧠</div>
            <div>
              <div className="font-semibold">{current?.title || 'No chat selected'}</div>
              <div className="text-xs opacity-60">{provider==='ollama' ? 'Local · Private' : 'Cloud · Fast'}</div>
            </div>
          </div>
          <div className="text-xs opacity-60">Dark · Corporate · Classic</div>
        </header>

        {/* Chat log */}
        <section className="flex-1 overflow-auto p-6 space-y-1">
          {(!current || messages.length===0) && (
            <div className="opacity-60 text-sm">Start a new chat or select one from the left.</div>
          )}
          {messages.map((m, idx) => <MessageBubble key={idx} msg={m} />)}
          {isAnswering && (
            <div className="w-full my-2 flex justify-start">
              <div className="max-w-[80%] rounded-2xl px-4 py-3 shadow bg-neutral-900 text-neutral-100">
                <div className="text-xs opacity-70 mb-1">🤖 AI</div>
                <div className="animate-pulse">Typing…</div>
              </div>
            </div>
          )}
        </section>

        {/* Composer */}
        <footer className="p-4 border-t border-neutral-800">
          <div className="max-w-4xl mx-auto">
            <div className="flex gap-2">
              <input
                className="flex-1 px-4 py-3 rounded-2xl bg-neutral-900 border border-neutral-800 focus:outline-none focus:border-blue-600"
                placeholder="Send a message (supports Markdown, code blocks, emojis)"
                value={input}
                onChange={e=>setInput(e.target.value)}
                onKeyDown={e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); sendMessage(); } }}
              />
              <button onClick={sendMessage} className="px-4 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500">Send ➤</button>
            </div>
            <div className="text-[11px] opacity-60 mt-2">Tip: Use ```lang code``` blocks for colorful code formatting.</div>
          </div>
        </footer>
      </main>
    </div>
  );
}
