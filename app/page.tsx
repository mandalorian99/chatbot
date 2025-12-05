'use client';

import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// ============================================================================
// TYPES
// ============================================================================

type Mode = 'chatbot' | 'agent';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: Mode;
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

const API_ENDPOINT = '/api/mcp/chat';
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
  return data.content || data.message || data.answer || null;
};

const getBackendMode = (mode: Mode): string => {
  return mode === 'agent' ? 'admin' : mode;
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
            className={`w-full text-left px-3 py-2 rounded-lg text-sm truncate transition mb-1 ${
              chat.id === activeChatId 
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

// Message Item Component
function MessageItem({ message }: { message: Message }) {
  const messageMode = (message.mode || 'chatbot') as Mode;
  const isUser = message.role === 'user';

  return (
    <div className={`flex gap-4 ${isUser ? 'justify-end' : ''}`}>
      {!isUser && <MessageAvatar mode={messageMode} />}
      
      <div className={isUser ? 'bg-gray-100 rounded-2xl px-4 py-2 max-w-[70%]' : 'flex-1'}>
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
        className={`p-1.5 rounded-lg transition-all ${
          mode === 'chatbot'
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
        className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-1 ${
          mode === 'agent' ? 'bg-orange-500' : 'bg-gray-300'
        }`}
        aria-label="Toggle between Chatbot and Agent mode"
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
            mode === 'agent' ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </button>
      
      {/* Agent Icon */}
      <button
        type="button"
        onClick={() => onModeChange('agent')}
        className={`p-1.5 rounded-lg transition-all ${
          mode === 'agent'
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

// Input Bar Component
function InputBar({
  input,
  mode,
  isLoading,
  onInputChange,
  onKeyDown,
  onSubmit,
  onModeChange,
}: {
  input: string;
  mode: Mode;
  isLoading: boolean;
  onInputChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onModeChange: (mode: Mode) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [input]);

  return (
    <div className="p-4">
      <form onSubmit={onSubmit} className="max-w-3xl mx-auto">
        <div className="relative bg-gray-100 rounded-2xl border border-gray-200 flex items-end gap-2 px-3 py-2.5">
          <ModeToggle mode={mode} onModeChange={onModeChange} />
          
          <div className="h-8 w-px bg-gray-300 flex-shrink-0" />
          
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
            disabled={isLoading || !input.trim()}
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
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Derived state
  const activeChat = chats.find(c => c.id === activeChatId);
  const messages = activeChat?.messages || [];

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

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
  };

  // Handle keyboard shortcuts
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as any);
    }
  };

  // Send message to API
  const sendMessage = async (messages: Message[], chatId: string | null): Promise<any> => {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    const apiUrl = `${apiBaseUrl}${API_ENDPOINT}`;
    
    const requestBody: any = {
      messages,
      mode: getBackendMode(mode),
    };

    // Only include chat ID in chatbot mode (agents don't use history)
    const currentChat = chats.find(c => c.id === chatId);
    if (currentChat?.backendChatId && mode === 'chatbot') {
      requestBody.chatbot_chats_id = currentChat.backendChatId;
    }

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
        // Only store chat ID in chatbot mode (agents are stateless)
        backendChatId: mode === 'chatbot' ? (backendChatId || chat.backendChatId) : null,
      };
    }));
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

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
    };

    // Update UI immediately
    updateChatWithMessage(chatId, userMessage, true);
    setInput('');
    setIsLoading(true);

    try {
      // Get current messages including the new user message
      const currentChat = chats.find(c => c.id === chatId);
      const currentMessages = [...(currentChat?.messages || []), userMessage];

      // Send to API
      const data = await sendMessage(currentMessages, chatId);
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

  return (
    <div className="h-screen flex bg-white">
      <Sidebar
        chats={chats}
        activeChatId={activeChatId}
        onCreateChat={createNewChat}
        onSelectChat={setActiveChatId}
        isOpen={sidebarOpen}
      />

      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-gray-200">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-600">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>
          <h1 className="text-gray-800 font-medium">
            {activeChat?.title || (mode === 'chatbot' ? 'Chatbot AI' : 'Agent AI')}
          </h1>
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
              {messages.map(message => (
                <MessageItem key={message.id} message={message} />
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
          onInputChange={setInput}
          onKeyDown={handleKeyDown}
          onSubmit={handleSubmit}
          onModeChange={setMode}
        />
      </div>
    </div>
  );
}
