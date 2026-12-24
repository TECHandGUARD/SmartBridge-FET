import ReleaseGate from '@/components/operations/ReleaseGate';
import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import {useAuth} from '@/lib/AuthContext';
import {AI_QUESTION_LIMIT,questionIssue,unverifiedAISources} from '@/lib/external-ai-safety';
import { Bot, Send, User, Sparkles, Loader2, ExternalLink, BookOpen, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
const FALLBACK_SUGGESTIONS = ["What is the NBT and do I need it?", "What are the minimum requirements for UCT?", "How do I apply for NSFAS?", "What is the difference between APS and NBT score?", "When do university applications open?", "Which universities don't require the NBT?"];
const FALLBACK_WELCOME = "Hi! 👋 I'm your University & NBT AI Guide. I can help you with university applications, NBT preparation, bursaries, and career guidance.\n\nWhat would you like to know?";
const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';
function AIAssistantChatImplementation({
  userId,
  grade = null,
  subject = null
}) {
  const [suggestions, setSuggestions] = useState(FALLBACK_SUGGESTIONS);
  const [messages, setMessages] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null),busy=useRef(false),mounted=useRef(true),controller=useRef(null);
  const [noticeAcknowledged,setNoticeAcknowledged]=useState(false);
  useEffect(() => {
    mounted.current=true;loadChatbotConfig();return()=>{mounted.current=false;controller.current?.abort();};
  }, []);
  const loadChatbotConfig = async () => {
    try {
      const {
        data,
        error
      } = await supabase.functions.invoke('get-chatbot-configuration', {
        body: {}
      });
      if (error) throw error;
      const configData = data || {};
      if(!mounted.current)return;setSuggestions(Array.isArray(configData.suggestions)?configData.suggestions.filter(x=>typeof x==='string'&&x.length<=120&&!questionIssue(x)).slice(0,6):FALLBACK_SUGGESTIONS);
      const welcome=typeof configData.welcomeMessage==='string'?configData.welcomeMessage.slice(0,600):FALLBACK_WELCOME;
      setMessages([{
        role: 'assistant',
        content: welcome
      }]);
    } catch (err) {
      if(!mounted.current)return;setError(null);
      setMessages([{
        role: 'assistant',
        content: FALLBACK_WELCOME
      }]);
    }
  };
  useEffect(() => {
    if(messages?.length>1)bottomRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'});
  }, [messages]);
  const sendMessage = async text => {
    const userText=(text||input).trim();
    if(!messages||busy.current||!noticeAcknowledged||!userId)return;
    const issue=questionIssue(userText);if(issue){setError(issue);return;}
    busy.current=true;setInput(userText);setLoading(true);setError(null);
    const abort=new AbortController();controller.current=abort;const lag=setTimeout(()=>abort.abort(),45000);
    try{
      const {data:identity,error:identityError}=await supabase.auth.getUser();if(identityError||identity?.user?.id!==userId)throw Error('Account unavailable');
      const {data,error}=await supabase.functions.invoke('student-opportunities-assistant',{body:{message:userText,grade:grade||null,subject:subject||null},signal:abort.signal});
      if(error||typeof data?.reply!=='string'||!data.reply.trim()||data.reply.length>30000)throw Error('Response unverified');
      if(!mounted.current)return;
      setMessages(prev=>[...prev.slice(-11),{role:'user',content:userText},{role:'assistant',content:data.reply,sources:unverifiedAISources(data.source_references)}]);setInput('');
    }catch{if(mounted.current)setError('Response not confirmed. Your question is still here. Retry only if you wish; another request may use your allowance.');}
    finally{clearTimeout(lag);busy.current=false;if(mounted.current)setLoading(false);}
  };
  if (!messages) {
    return <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
      </div>;
  }
  return <div className="flex flex-col h-full">
      {}
      <div className="flex items-center gap-2 mb-3 pb-3 border-b">
        <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
          <Bot className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="font-semibold text-sm">University & NBT AI Guide</p>
          <div className="flex items-center gap-1">
            <p className="text-xs text-muted-foreground">External AI guidance · not confirmed by a university</p>
          </div>
        </div>
        <Badge className="ml-auto bg-gold-light text-yellow-800 text-xs gap-1">
          <Sparkles className="w-3 h-3" /> Premium
        </Badge>
      </div>

      <div className="rounded-lg border p-3 text-xs leading-relaxed mb-2"><p>Questions may be sent to an external AI service. Do not enter names, school details, identification numbers, passwords, financial details or private links. Check requirements and closing dates with the official institution.</p><label className="flex items-start gap-2 mt-2"><input type="checkbox" checked={noticeAcknowledged} onChange={e=>setNoticeAcknowledged(e.target.checked)} disabled={loading} className="mt-1"/>I understand and will ask general educational questions only.</label></div>
      <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[300px] max-h-[400px]">
        {error && <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-red-700">{error}</p>
          </div>}

        {messages.map((msg, i) => <div key={i} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-1">
                <Bot className="w-3.5 h-3.5 text-primary" />
              </div>}
            <div className={`max-w-[85%] min-w-0 break-words [overflow-wrap:anywhere] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap leading-relaxed ${msg.role === 'user' ? 'bg-primary text-white rounded-tr-sm' : 'bg-muted text-foreground rounded-tl-sm'}`}>
              {msg.content}
              {msg.sources && msg.sources.length > 0 && <div className="mt-3 pt-2 border-t border-border/50 space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                    <BookOpen className="w-3 h-3" /> AI-suggested links (unverified)
                  </p>
                  {msg.sources.map((src, si) => <a key={si} href={src.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-1.5 text-xs text-primary hover:underline">
                      <ExternalLink className="w-3 h-3 mt-0.5 flex-shrink-0" />
                      <span>{src.title} ({src.hostname})</span>
                    </a>)}
                </div>}
            </div>
            {msg.role === 'user' && <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0 mt-1">
                <User className="w-3.5 h-3.5 text-primary" />
              </div>}
          </div>)}
        {loading && <div className="flex gap-2 justify-start">
            <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Bot className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="bg-muted rounded-2xl rounded-tl-sm px-3 py-2 flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">Thinking...</span>
            </div>
          </div>}
        <div ref={bottomRef} />
      </div>

      {}
      {messages.length === 1 && suggestions.length > 0 && <div className="py-3">
          <p className="text-xs text-muted-foreground mb-2">Suggested questions:</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map(s => <button key={s} disabled={loading||!noticeAcknowledged} onClick={() => sendMessage(s)} className="text-xs bg-accent text-accent-foreground px-2 py-1 rounded-full hover:bg-primary hover:text-white transition-colors">
                {s}
              </button>)}
          </div>
        </div>}

      {}
      <div className="flex gap-2 pt-3 border-t mt-2">
        <Input aria-label="General education question" maxLength={AI_QUESTION_LIMIT} placeholder="Ask about universities, NBT, bursaries..." value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()} className="text-sm" disabled={loading||!noticeAcknowledged} />
        <Button onClick={() => sendMessage()} disabled={!input.trim()||loading||!noticeAcknowledged} aria-label="Send education question" size="icon">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </Button>
      </div>
    </div>;
}

export default function AIAssistantChat(props) {
 const {user}=useAuth();return <ReleaseGate feature="externalAi">{user?.id&&<AIAssistantChatImplementation key={user.id} {...props} userId={user.id} />}</ReleaseGate>;
}
