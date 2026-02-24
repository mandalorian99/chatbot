'use client';

import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// ============================================================================
// TYPES
// ============================================================================

type Mode = 'chatbot' | 'agent';

interface Attachment {
  id: string;
  orig_filename: string;
  file_type: string;
  file_size: number;
  key: string;
  timestamped_key: string;
  progress: number;
  status: 'uploading' | 'completed' | 'error';
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: Mode;
  attachments?: Attachment[];
}

interface Chat {
  id: string;
  backendChatId: number | null;
  title: string;
  messages: Message[];
}

// ============================================================================
// CONSTANTS
// ============================================================================

const getApiEndpoint = (_mode: Mode): string => {
  // Backend exposes a single endpoint for creating/processing messages.
  return '/api/chatbot/messages';
};

const MAX_TITLE_LENGTH = 30;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

const generateId = () => Date.now().toString();

const truncateTitle = (text: string): string => {
  return text.length > MAX_TITLE_LENGTH
    ? text.slice(0, MAX_TITLE_LENGTH) + '...'
    : text;
};

const getResponseContent = (data: any): string | null => {
  // Backend may return the assistant content in different shapes.
  // Prefer explicit top-level fields, then fallback to messages array.
  if (!data) return null;
  if (typeof data.content === 'string' && data.content.trim().length > 0) return data.content;
  if (typeof data.message === 'string' && data.message.trim().length > 0) return data.message;
  if (typeof data.answer === 'string' && data.answer.trim().length > 0) return data.answer;

  // If backend returns an array of messages (standard), find the last assistant message with content.
  if (Array.isArray(data.messages) && data.messages.length > 0) {
    // prefer last assistant message
    for (let i = data.messages.length - 1; i >= 0; i--) {
      const m = data.messages[i];
      if (m && (m.role === 'assistant' || m.role === 'tool') && m.content && m.content.trim().length > 0) {
        return m.content;
      }
    }
    // fallback to last message content
    const last = data.messages[data.messages.length - 1];
    if (last && last.content) return last.content;
  }

  return null;
};

const getBackendMode = (mode: Mode): string => {
  // Backend expects "qa" or "admin_agent"
  return mode === 'agent' ? 'admin_agent' : 'qa';
};

// ============================================================================
// COMPONENTS
// ============================================================================

// Sidebar Component
function Sidebar({
  chats,
  activeChatId,
  onCreateChat,
  onSelectChat,
  isOpen
}: {
  chats: Chat[];
  activeChatId: string | null;
  onCreateChat: () => void;
  onSelectChat: (id: string) => void;
  isOpen: boolean;
}) {
  return (
    <div className={`${isOpen ? 'w-64' : 'w-0'} bg-gray-50 border-r border-gray-200 flex flex-col transition-all duration-300 overflow-hidden`}>
      <div className="p-3">
        <button
          onClick={onCreateChat}
          className="w-full flex items-center gap-2 px-3 py-3 rounded-lg border border-gray-300 hover:bg-gray-100 text-gray-700 text-sm transition"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          New Chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2">
        {chats.map(chat => (
          <button
            key={chat.id}
            onClick={() => onSelectChat(chat.id)}
            className={`w-full text-left px-3 py-2 rounded-lg text-sm truncate transition mb-1 ${chat.id === activeChatId
              ? 'bg-gray-200 text-gray-800'
              : 'text-gray-600 hover:bg-gray-100'
              }`}
          >
            {chat.title}
          </button>
        ))}
      </div>
    </div>
  );
}

// Message Avatar Component
function MessageAvatar({ mode }: { mode: Mode }) {
  const isAgent = mode === 'agent';
  const bgColor = isAgent ? 'bg-orange-500' : 'bg-[#10a37f]';

  return (
    <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${bgColor}`}>
      {isAgent ? (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 text-white">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
        </svg>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-white">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
        </svg>
      )}
    </div>
  );
}

// Markdown Components Config
const markdownComponents = {
  table: ({ ...props }: any) => (
    <div className="overflow-x-auto my-4">
      <table className="min-w-full border-collapse border border-gray-300" {...props} />
    </div>
  ),
  thead: ({ ...props }: any) => <thead className="bg-gray-100" {...props} />,
  th: ({ ...props }: any) => (
    <th className="border border-gray-300 px-4 py-2 text-left font-semibold" {...props} />
  ),
  td: ({ ...props }: any) => (
    <td className="border border-gray-300 px-4 py-2" {...props} />
  ),
  tbody: ({ ...props }: any) => <tbody {...props} />,
};

// File Preview Component
function FilePreview({ 
  attachment, 
  onRemove 
}: { 
  attachment: Attachment; 
  onRemove: (id: string) => void;
}) {
  return (
    <div className="relative flex items-center gap-2 p-2 bg-white border border-gray-200 rounded-lg shadow-sm group">
      <div className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded flex-shrink-0">
        {attachment.file_type.includes('image') ? (
           <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-500">
             <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
           </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-500">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
          </svg>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-medium text-gray-700 truncate">{attachment.orig_filename}</p>
        <p className="text-[8px] text-gray-400">{(attachment.file_size / 1024).toFixed(1)} KB</p>
      </div>
      <button 
        type="button"
        onClick={() => onRemove(attachment.id)}
        className="p-1 hover:bg-gray-100 rounded-full text-gray-400 hover:text-red-500 transition-colors"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
      </button>
      {attachment.status === 'uploading' && (
        <div 
          className="absolute bottom-0 left-0 h-0.5 bg-[#10a37f] transition-all duration-300 rounded-full" 
          style={{ width: `${attachment.progress}%` }} 
        />
      )}
    </div>
  );
}

// Message Item Component
function MessageItem({ message }: { message: Message }) {
  const messageMode = (message.mode || 'chatbot') as Mode;
  const isUser = message.role === 'user';

  return (
    <div className={`flex gap-4 ${isUser ? 'justify-end' : ''}`}>
      {!isUser && <MessageAvatar mode={messageMode} />}

      <div className={isUser ? 'bg-gray-100 rounded-2xl px-4 py-2 max-w-[70%]' : 'flex-1'}>
        {/* Render Attachments if any */}
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {message.attachments.map(att => (
              <div key={att.id} className="flex items-center gap-2 p-1.5 bg-white/50 border border-gray-200 rounded-lg text-[10px] text-gray-600">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3 h-3">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18.375 12.739-7.693 7.693a4.5 4.5 0 0 1-6.364-6.364l10.94-10.94A3 3 0 1 1 19.5 7.372L8.552 18.32a1.5 1.5 0 0 1-2.121-2.121l10.94-10.94" />
                </svg>
                {att.orig_filename}
              </div>
            ))}
          </div>
        )}

        {isUser ? (
          <p className="text-gray-800 whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="text-gray-800 prose prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {message.content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}

// Loading Indicator Component
function LoadingIndicator({ mode }: { mode: Mode }) {
  return (
    <div className="flex gap-4">
      <MessageAvatar mode={mode} />
      <div className="flex space-x-1 pt-3">
        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:0.2s]" />
        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:0.4s]" />
      </div>
    </div>
  );
}

// Mode Toggle Component
function ModeToggle({ mode, onModeChange }: { mode: Mode; onModeChange: (mode: Mode) => void }) {
  return (
    <div className="flex items-center gap-1.5 flex-shrink-0 pb-0.5">
      {/* Chatbot Icon */}
      <button
        type="button"
        onClick={() => onModeChange('chatbot')}
        className={`p-1.5 rounded-lg transition-all ${mode === 'chatbot'
          ? 'bg-[#10a37f] text-white shadow-sm'
          : 'text-gray-400 hover:text-gray-600 hover:bg-gray-200'
          }`}
        title="Chatbot Mode"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
        </svg>
      </button>

      {/* Toggle Switch */}
      <button
        type="button"
        onClick={() => onModeChange(mode === 'chatbot' ? 'agent' : 'chatbot')}
        className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-1 ${mode === 'agent' ? 'bg-orange-500' : 'bg-gray-300'
          }`}
        aria-label="Toggle between Chatbot and Agent mode"
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-200 ${mode === 'agent' ? 'translate-x-5' : 'translate-x-1'
            }`}
        />
      </button>

      {/* Agent Icon */}
      <button
        type="button"
        onClick={() => onModeChange('agent')}
        className={`p-1.5 rounded-lg transition-all ${mode === 'agent'
          ? 'bg-orange-500 text-white shadow-sm'
          : 'text-gray-400 hover:text-gray-600 hover:bg-gray-200'
          }`}
        title="Agent Mode"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
        </svg>
      </button>
    </div>
  );
}

// Model Selector Component
function ModelSelector({
  models,
  selectedId,
  onModelChange
}: {
  models: any[];
  selectedId: number | null;
  onModelChange: (id: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Model</span>
      <select
        value={selectedId || ''}
        onChange={(e) => onModelChange(Number(e.target.value))}
        className="text-xs bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#10a37f]/20 focus:border-[#10a37f] text-gray-700 transition-all cursor-pointer hover:bg-gray-100 min-w-[100px]"
      >
        <option value="" disabled>Select Model</option>
        {models.map(model => (
          <option key={model.id} value={model.id}>
            {model.name}
          </option>
        ))}
      </select>
    </div>
  );
}

// Input Bar Component
function InputBar({
  input,
  mode,
  isLoading,
  attachments,
  onInputChange,
  onKeyDown,
  onSubmit,
  onModeChange,
  onFileSelect,
  onRemoveAttachment,
}: {
  input: string;
  mode: Mode;
  isLoading: boolean;
  attachments: Attachment[];
  onInputChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onModeChange: (mode: Mode) => void;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: (id: string) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [input]);

  return (
    <div className="p-4">
      <form onSubmit={onSubmit} className="max-w-3xl mx-auto">

        {/* Attachments List */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2 px-3">
            {attachments.map(att => (
              <FilePreview key={att.id} attachment={att} onRemove={onRemoveAttachment} />
            ))}
          </div>
        )}

        <div className="relative bg-gray-100 rounded-2xl border border-gray-200 flex items-end gap-2 px-3 py-2.5">
          <div className="flex flex-col gap-2 pb-1">
            <ModeToggle mode={mode} onModeChange={onModeChange} />
          </div>

          <div className="h-full w-px bg-gray-300 flex-shrink-0 self-stretch my-1" />

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={onFileSelect}
            className="hidden"
            multiple
            accept=".pdf,.csv,.xlsx,.xls,image/*"
          />

          {/* Upload Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-200 rounded-lg transition-all flex-shrink-0 mb-0.5"
            title="Upload File"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="m18.375 12.739-7.693 7.693a4.5 4.5 0 0 1-6.364-6.364l10.94-10.94A3 3 0 1 1 19.5 7.372L8.552 18.32a1.5 1.5 0 0 1-2.121-2.121l10.94-10.94" />
            </svg>
          </button>

          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={mode === 'chatbot' ? 'Message Chatbot AI...' : 'Message Agent...'}
            rows={1}
            className="flex-1 bg-transparent py-2.5 text-gray-800 placeholder-gray-400 focus:outline-none resize-none overflow-hidden min-h-[44px] max-h-[200px] leading-6"
            style={{ height: 'auto' }}
          />

          <button
            type="submit"
            disabled={isLoading || (!input.trim() && attachments.length === 0)}
            className="p-2 bg-gray-800 hover:bg-gray-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-lg transition flex-shrink-0 mb-0.5"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-white">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5 12 3m0 0 7.5 7.5M12 3v18" />
            </svg>
          </button>
        </div>
      </form>
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export default function ChatApp() {
  // State
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mode, setMode] = useState<Mode>('chatbot');

  // Auth state
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [apiToken, setApiToken] = useState<string | null>(null);
  const [availableModels, setAvailableModels] = useState<any[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<number | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const updateAttachment = (id: string, updates: Partial<Attachment>) => {
    setAttachments(prev => prev.map(a => (a.id === id ? { ...a, ...updates } : a)));
  };

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !apiToken) return;

    Array.from(files).forEach((file) => {
      const attachmentId = generateId() + Math.random().toString(36).substr(2, 9);
      const newAttachment: Attachment = {
        id: attachmentId,
        orig_filename: file.name,
        file_type: file.type,
        file_size: file.size,
        key: 'chatbot_file',
        timestamped_key: '',
        progress: 0,
        status: 'uploading'
      };

      setAttachments(prev => [...prev, newAttachment]);
      uploadFile(file, attachmentId);
    });

    e.target.value = '';
  };

  const uploadFile = async (file: File, attachmentId: string) => {
    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '';
      const key = 'chatbot_file';
      const response = await fetch(`${apiBaseUrl}/api/assets/presigned_url?key=${key}&assetable_id=1`, {
        headers: {
          'Authorization': `Bearer ${apiToken}`
        }
      });

      if (!response.ok) throw new Error('Failed to get presigned URL');
      const { url } = await response.json();

      const urlPath = new URL(url).pathname;
      const pathParts = urlPath.split('/');
      const timestampedKey = pathParts[pathParts.length - 1];

      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url, true);
      xhr.setRequestHeader('Content-Type', file.type);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const progress = Math.round((e.loaded / e.total) * 100);
          updateAttachment(attachmentId, { progress });
        }
      };

      xhr.onload = () => {
        if (xhr.status === 200 || xhr.status === 204) {
          updateAttachment(attachmentId, { 
            status: 'completed', 
            progress: 100,
            key: key,
            timestamped_key: timestampedKey
          });
        } else {
          updateAttachment(attachmentId, { status: 'error' });
        }
      };

      xhr.onerror = () => updateAttachment(attachmentId, { status: 'error' });
      xhr.send(file);

    } catch (error) {
      console.error('Upload error:', error);
      updateAttachment(attachmentId, { status: 'error' });
    }
  };

  // Load session from localStorage on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('mgrap_api_token');
    if (savedToken) {
      setApiToken(savedToken);
      setIsLoggedIn(true);
      fetchModels(savedToken);
      
      // Check if user was on a new empty chat before refresh
      const wasOnNewChat = localStorage.getItem('on_new_chat') === 'true';
      if (wasOnNewChat) {
        // User was on new chat, recreate it first
        const newChatId = generateId();
        const newChat: Chat = {
          id: newChatId,
          backendChatId: null,
          title: 'New Chat',
          messages: [],
        };
        setChats([newChat]);
        setActiveChatId(newChatId);
        // DON'T clear the flag yet - keep it so multiple refreshes work
        // It will be cleared when user sends a message or switches chats
        
        // Then fetch existing chats from backend and merge them
        fetchAndMergeChats(savedToken, newChatId);
      } else {
        fetchInitialChats(savedToken);
      }
    }
  }, []);

  const fetchInitialChats = async (token: string) => {
    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '';
      const response = await fetch(`${apiBaseUrl}/api/chatbot/chats`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (response.ok && data.chats) {
        const formattedChats: Chat[] = data.chats.map((c: any) => ({
          id: c.id.toString(),
          backendChatId: c.id,
          title: c.last_message_preview || 'New Chat',
          messages: [] // Messages will be loaded on selection
        }));
        setChats(formattedChats);
        if (formattedChats.length > 0) {
          setActiveChatId(formattedChats[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch chats:', err);
    }
  };

  // Fetch chats and merge with existing new chat
  const fetchAndMergeChats = async (token: string, newChatId: string) => {
    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '';
      const response = await fetch(`${apiBaseUrl}/api/chatbot/chats`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (response.ok && data.chats) {
        const formattedChats: Chat[] = data.chats.map((c: any) => ({
          id: c.id.toString(),
          backendChatId: c.id,
          title: c.last_message_preview || 'New Chat',
          messages: [] // Messages will be loaded on selection
        }));
        
        // Merge: Keep the new empty chat at the top, then add backend chats
        setChats(prev => {
          const newChat = prev.find(c => c.id === newChatId);
          return newChat ? [newChat, ...formattedChats] : formattedChats;
        });
      }
    } catch (err) {
      console.error('Failed to fetch chats:', err);
    }
  };

  const fetchModels = async (token: string) => {
    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '';
      const response = await fetch(`${apiBaseUrl}/api/chatbot/models`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      // Backend may not expose this endpoint yet; handle 404 gracefully.
      if (response.status === 404) {
        setAvailableModels([]);
        setSelectedModelId(null);
        return;
      }

      const data = await response.json();
      if (response.ok && data.models) {
        setAvailableModels(data.models);
        // Find default model if exists (note: backend expects numeric DB id)
        const defaultModel = data.models.find((m: any) => m.model_id === 'gpt-4o-mini');
        if (defaultModel) setSelectedModelId(defaultModel.id);
      } else {
        setAvailableModels([]);
        setSelectedModelId(null);
      }
    } catch (err) {
      console.error('Failed to fetch models:', err);
      setAvailableModels([]);
      setSelectedModelId(null);
    }
  };

  // Handle Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '';
      const loginUrl = `${apiBaseUrl}/api/business_staffs/session`;

      const response = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok && data.session?.id) {
        const token = data.session.id;
        setApiToken(token);
        localStorage.setItem('mgrap_api_token', token);
        setIsLoggedIn(true);
        // Clear sensitive info
        setPassword('');
        fetchInitialChats(token);
      } else {
        setLoginError(data.message || 'Invalid email or password');
      }
    } catch (err) {
      setLoginError('An error occurred during login. Please try again.');
      console.error('Login error:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Handle Logout
  const handleLogout = () => {
    localStorage.removeItem('mgrap_api_token');
    localStorage.removeItem('on_new_chat');
    setApiToken(null);
    setIsLoggedIn(false);
    setChats([]);
    setActiveChatId(null);
  };

  // Derived state
  const activeChat = chats.find(c => c.id === activeChatId);
  const messages = (activeChat?.messages || []).filter(m => m.role === 'user' || m.role === 'assistant');

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Load chat history when activeChatId changes
  useEffect(() => {
    if (activeChatId && apiToken) {
      const chat = chats.find(c => c.id === activeChatId);
      if (chat && chat.backendChatId && chat.messages.length === 0) {
        fetchChatHistory(activeChatId, chat.backendChatId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChatId, apiToken]); // Only trigger on chat switch, not on every message

  const fetchChatHistory = async (localId: string, backendId: number) => {
    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '';
      const response = await fetch(`${apiBaseUrl}/api/chatbot/chats/${backendId}`, {
        headers: {
          'Authorization': `Bearer ${apiToken}`
        }
      });
      const data = await response.json();
      if (response.ok && data.messages) {
        const formattedMessages: Message[] = data.messages
          .filter((m: any) => {
            // Filter: Only user/assistant messages with non-empty content
            const isValidRole = m.role === 'user' || m.role === 'assistant';
            const hasContent = m.content && m.content.trim().length > 0;
            return isValidRole && hasContent;
          })
          .map((m: any) => ({
            id: m.id.toString(),
            role: m.role,
            content: m.content,
            mode: 'chatbot' // History is currently stored for chatbot mode
          }));

        // Deduplicate messages by ID (in case backend returns duplicates)
        const uniqueMessages = formattedMessages.filter((msg, index, self) =>
          index === self.findIndex((m) => m.id === msg.id)
        );

        setChats(prev => prev.map(c => {
          if (c.id === localId) {
            return { ...c, messages: uniqueMessages };
          }
          return c;
        }));
      }
    } catch (err) {
      console.error('Failed to fetch chat history:', err);
    }
  };

  // Create new chat
  const createNewChat = () => {
    const newChat: Chat = {
      id: generateId(),
      backendChatId: null,
      title: 'New Chat',
      messages: [],
    };
    setChats(prev => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    // Mark that user is on a new empty chat
    localStorage.setItem('on_new_chat', 'true');
  };

  // Handle keyboard shortcuts
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as any);
    }
  };

  // Send message to API
  const sendMessage = async (messages: Message[], chatId: string | null, currentAttachments: Attachment[]): Promise<any> => {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    const apiUrl = `${apiBaseUrl}${getApiEndpoint(mode)}`;

    const requestBody: any = {
      messages,
      mode: getBackendMode(mode),
    };

    if (selectedModelId) {
      requestBody.chatbot_models_id = selectedModelId;
    }

    // Include chat ID to maintain conversation history across all modes
    if (currentAttachments.length > 0) {
      requestBody.attachments = currentAttachments.map(a => ({
        orig_filename: a.orig_filename,
        file_type: a.file_type,
        file_size: a.file_size,
        key: a.key,
        timestamped_key: a.timestamped_key
      }));
    }
    const currentChat = chats.find(c => c.id === chatId);
    if (currentChat?.backendChatId) {
      requestBody.chatbot_chats_id = currentChat.backendChatId;
    }

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiToken || ''}`
      },
      body: JSON.stringify(requestBody),
    });

    return response.json();
  };

  // Update chat with new message
  const updateChatWithMessage = (
    chatId: string,
    message: Message,
    updateTitle = false
  ) => {
    setChats(prev => prev.map(chat => {
      if (chat.id !== chatId) return chat;

      const newTitle = updateTitle && chat.messages.length === 0
        ? truncateTitle(message.content)
        : chat.title;

      return {
        ...chat,
        messages: [...chat.messages, message],
        title: newTitle,
      };
    }));
  };

  // Update chat with backend response
  const updateChatWithResponse = (chatId: string, assistantMessage: Message, backendChatId: number | null) => {
    setChats(prev => prev.map(chat => {
      if (chat.id !== chatId) return chat;

      return {
        ...chat,
        messages: [...chat.messages, assistantMessage],
        // Store chat ID to maintain conversation continuity
        backendChatId: backendChatId || chat.backendChatId,
      };
    }));
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    // User is sending a message, so they're no longer on an empty new chat
    localStorage.removeItem('on_new_chat');

    // Get or create chat
    let chatId = activeChatId;
    if (!chatId) {
      const newChat: Chat = {
        id: generateId(),
        backendChatId: null,
        title: truncateTitle(input),
        messages: [],
      };
      setChats(prev => [newChat, ...prev]);
      chatId = newChat.id;
      setActiveChatId(chatId);
    }

    // Create user message
    const userMessage: Message = {
      id: generateId(),
      role: 'user',
      content: input,
      mode,
      attachments: [...attachments],
    };

    // Get current messages BEFORE updating UI to avoid stale state
    const currentChat = chats.find(c => c.id === chatId);
    const currentMessages = [...(currentChat?.messages || []), userMessage];
    
    // Store current attachments for the API call
    const attachmentsToSubmit = [...attachments];

    // Update UI immediately
    updateChatWithMessage(chatId, userMessage, true);
    setInput('');
    setAttachments([]); // Clear attachments after sending
    setIsLoading(true);

    try {

      // Send to API
      const data = await sendMessage(currentMessages, chatId, attachmentsToSubmit);
      const content = getResponseContent(data);

      if (content) {
        const assistantMessage: Message = {
          id: generateId(),
          role: 'assistant',
          content,
          mode,
        };

        updateChatWithResponse(chatId, assistantMessage, data.chatbot_chats_id || null);
      }
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          <div className="text-center mb-8">
            <div className="w-12 h-12 bg-[#10a37f] rounded-xl flex items-center justify-center mx-auto mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-white">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900">Welcome back</h2>
            <p className="text-gray-500 mt-2">Log in to your business staff account</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#10a37f] focus:border-transparent transition text-black"
                placeholder="you@company.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#10a37f] focus:border-transparent transition text-black"
                placeholder="••••••••"
              />
            </div>

            {loginError && (
              <div className="text-red-500 text-sm mt-2">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3 bg-gray-900 hover:bg-gray-800 text-white rounded-lg font-medium transition disabled:bg-gray-400 mt-6"
            >
              {isLoggingIn ? 'Logging in...' : 'Log in'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-white">
      <Sidebar
        chats={chats}
        activeChatId={activeChatId}
        onCreateChat={createNewChat}
        onSelectChat={(id) => {
          setActiveChatId(id);
          // User selected an existing chat, clear the new chat flag
          localStorage.removeItem('on_new_chat');
        }}
        isOpen={sidebarOpen}
      />

      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-gray-100">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2.5 hover:bg-gray-50 rounded-xl transition-all text-gray-400 hover:text-gray-600"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>
            <div className="flex flex-col">
              <h1 className="text-gray-900 font-semibold tracking-tight">
                {activeChat?.title || (mode === 'chatbot' ? 'Chatbot AI' : 'Agent AI')}
              </h1>
              <span className="text-[11px] text-gray-400 font-medium uppercase tracking-widest">{mode} mode</span>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <ModelSelector 
              models={availableModels} 
              selectedId={selectedModelId} 
              onModelChange={setSelectedModelId} 
            />
            <div className="h-4 w-px bg-gray-200" />
            <button
              onClick={handleLogout}
              className="text-sm font-medium text-gray-400 hover:text-red-500 transition-colors uppercase tracking-wider"
            >
              Logout
            </button>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <h2 className="text-2xl font-semibold text-gray-800 mb-2">How can I help you today?</h2>
                <p className="text-gray-500">Start a conversation below</p>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-6 px-4 space-y-6">
              {messages.map((message, index) => (
                <MessageItem key={`${message.id}-${index}`} message={message} />
              ))}
              {isLoading && <LoadingIndicator mode={mode} />}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input */}
        <InputBar
          input={input}
          mode={mode}
          isLoading={isLoading}
          attachments={attachments}
          onInputChange={setInput}
          onKeyDown={handleKeyDown}
          onSubmit={handleSubmit}
          onModeChange={setMode}
          onFileSelect={handleFileSelect}
          onRemoveAttachment={removeAttachment}
        />
      </div>
    </div>
  );
}
