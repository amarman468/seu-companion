"use client";

import { useState, useRef, useEffect } from "react";
import { motion,  } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  Send,
  Paperclip,
  Sparkles,
  User,
  Copy,
  Check,
  RotateCcw,
  FileText,
  BookOpen,
  HelpCircle,
  Zap,
  X,
  Image as ImageIcon
} from "lucide-react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  attachment?: { base64: string; type: string; name: string };
}

const SUGGESTIONS = [
  {
    icon: FileText,
    label: "Summarize Notes",
    prompt: "Summarize the key concepts from my uploaded notes",
  },
  {
    icon: BookOpen,
    label: "Generate Flashcards",
    prompt: "Create flashcards for the topic of Data Structures — Binary Trees",
  },
  {
    icon: HelpCircle,
    label: "Explain a Topic",
    prompt: "Explain the concept of polymorphism in OOP with examples",
  },
  {
    icon: Zap,
    label: "Quiz Me",
    prompt: "Generate 5 MCQ questions on Database Normalization (1NF, 2NF, 3NF)",
  },
];

const DEMO_RESPONSE = `## Binary Trees — Key Concepts

A **Binary Tree** is a hierarchical data structure where each node has at most **two children**: left and right.

### Types of Binary Trees:

1. **Full Binary Tree** — Every node has 0 or 2 children
2. **Complete Binary Tree** — All levels filled except possibly the last
3. **Perfect Binary Tree** — All internal nodes have 2 children, all leaves at same level
4. **Balanced Binary Tree** — Height difference between subtrees is ≤ 1

### Common Operations:
| Operation | Time Complexity |
|-----------|----------------|
| Search | O(n) / O(log n) |
| Insert | O(n) / O(log n) |
| Delete | O(n) / O(log n) |

### Traversal Methods:
- **Inorder** (Left → Root → Right)
- **Preorder** (Root → Left → Right)
- **Postorder** (Left → Right → Root)
- **Level Order** (BFS)

Would you like me to generate flashcards or quiz questions on this topic? 📚`;

export default function AIAssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  const [provider, setProvider] = useState<"groq" | "gemini">("groq");
  const [attachment, setAttachment] = useState<{ base64: string, type: string, name: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageIdRef = useRef(0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (provider === "groq" && !file.type.startsWith("image/")) {
      alert("Groq currently only supports image attachments. Please switch to Gemini for documents/videos.");
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setAttachment({
        base64: event.target?.result as string,
        type: file.type,
        name: file.name
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSend = async (text?: string) => {
    const messageText = text || input.trim();
    if (!messageText && !attachment) return;

    const userMessage: Message = {
      id: `msg-${messageIdRef.current++}`,
      role: "user",
      content: messageText,
      timestamp: new Date(),
      attachment: attachment || undefined,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setAttachment(null);
    setIsLoading(true);

    try {
      const allMessages = [...messages, userMessage];
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          fileBase64: userMessage.attachment?.base64,
          fileType: userMessage.attachment?.type,
          messages: allMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const aiMessage: Message = {
          id: `msg-${messageIdRef.current++}`,
          role: "assistant",
          content: data.reply || DEMO_RESPONSE,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, aiMessage]);
      } else {
        throw new Error("Failed to get response");
      }
    } catch (err) {
      console.error("AI error:", err);
      const aiMessage: Message = {
        id: `msg-${messageIdRef.current++}`,
        role: "assistant",
        content: DEMO_RESPONSE,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, aiMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const copyToClipboard = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const clearChat = () => {
    setMessages([]);
  };

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-7rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bot className="w-6 h-6 text-accent" />
            AI Study Assistant
          </h1>
          <p className="text-text-secondary text-sm mt-0.5">
            Powered by AI • 20 messages/hour free
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Chat
            </button>
          )}
          <div className="flex bg-bg-dark rounded-lg p-1 border border-border">
            <button
              onClick={() => setProvider("groq")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                provider === "groq" ? "bg-accent text-bg-dark shadow-sm" : "text-text-muted hover:text-text-primary"
              }`}
            >
              ⚡ Groq
            </button>
            <button
              onClick={() => setProvider("gemini")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                provider === "gemini" ? "bg-accent text-bg-dark shadow-sm" : "text-text-muted hover:text-text-primary"
              }`}
            >
              🧠 Gemini
            </button>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto rounded-2xl glass-card p-4 space-y-4">
        {messages.length === 0 ? (
          /* Empty State */
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-accent/15 flex items-center justify-center mb-4">
              <Sparkles className="w-8 h-8 text-accent" />
            </div>
            <h2 className="text-lg font-semibold mb-1">
              How can I help you study?
            </h2>
            <p className="text-sm text-text-secondary max-w-md mb-6">
              Ask any academic question, summarize notes, generate flashcards,
              or create practice quizzes.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.label}
                  onClick={() => handleSend(suggestion.prompt)}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border hover:border-border-hover hover:bg-bg-card-hover/50 text-left transition-all group"
                >
                  <suggestion.icon className="w-5 h-5 text-text-muted group-hover:text-accent transition-colors flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {suggestion.label}
                    </p>
                    <p className="text-xs text-text-muted line-clamp-1">
                      {suggestion.prompt}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Messages */
          <>
            {messages.map((message) => (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"
                  }`}
              >
                {message.role === "assistant" && (
                  <div className="w-8 h-8 rounded-xl bg-accent/15 flex items-center justify-center flex-shrink-0 mt-1">
                    <Bot className="w-4 h-4 text-accent" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-2xl p-4 flex flex-col gap-2 ${message.role === "user"
                      ? "bg-primary/20 border border-primary/20"
                      : "bg-bg-card border border-border"
                    }`}
                >
                  {message.attachment && (
                    <div className="max-w-xs rounded-xl overflow-hidden border border-white/10 relative">
                      {message.attachment.type.startsWith('image/') ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={message.attachment.base64} alt="Attachment" className="w-full h-auto object-cover" />
                      ) : (
                        <div className="p-4 bg-bg-dark flex items-center gap-3">
                          <FileText className="w-6 h-6 text-accent" />
                          <span className="text-sm truncate">{message.attachment.name}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {message.content && (
                    <div className="text-sm text-text-primary whitespace-pre-wrap leading-relaxed prose prose-invert prose-sm max-w-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {message.content}
                      </ReactMarkdown>
                    </div>
                  )}
                  {message.role === "assistant" && (
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        onClick={() =>
                          copyToClipboard(message.content, message.id)
                        }
                        className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all"
                      >
                        {copiedId === message.id ? (
                          <>
                            <Check className="w-3 h-3 text-success" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
                {message.role === "user" && (
                  <div className="w-8 h-8 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0 mt-1">
                    <User className="w-4 h-4 text-primary-light" />
                  </div>
                )}
              </motion.div>
            ))}

            {/* Loading indicator */}
            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-3"
              >
                <div className="w-8 h-8 rounded-xl bg-accent/15 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-accent" />
                </div>
                <div className="bg-bg-card border border-border rounded-2xl p-4">
                  <div className="flex gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-text-muted animate-bounce" style={{ animationDelay: "0ms" }} />
                    <div className="w-2 h-2 rounded-full bg-text-muted animate-bounce" style={{ animationDelay: "150ms" }} />
                    <div className="w-2 h-2 rounded-full bg-text-muted animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              </motion.div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input Area */}
      <div className="mt-4 glass-card p-3 flex flex-col gap-2">
        {attachment && (
          <div className="relative self-start inline-flex items-center gap-2 bg-bg-dark border border-border rounded-lg px-3 py-2 max-w-xs">
            {attachment.type.startsWith('image/') ? (
              <ImageIcon className="w-4 h-4 text-accent" />
            ) : (
              <FileText className="w-4 h-4 text-accent" />
            )}
            <span className="text-xs truncate text-text-primary">{attachment.name}</span>
            <button 
              onClick={() => setAttachment(null)}
              className="p-1 hover:bg-white/10 rounded-full transition-colors ml-2 text-text-muted hover:text-error"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
        
        <div className="flex items-end gap-3">
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            className="hidden" 
            accept={provider === "groq" ? "image/*" : "image/*,video/*,application/pdf"} 
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 rounded-xl text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all flex-shrink-0"
            title="Attach file"
          >
            <Paperclip className="w-5 h-5" />
          </button>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about your studies..."
            rows={1}
            className="flex-1 resize-none bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none py-2.5 max-h-32"
            style={{
              height: "auto",
              minHeight: "2.5rem",
            }}
          />
          <button
            onClick={() => handleSend()}
            disabled={(!input.trim() && !attachment) || isLoading}
            className="p-2.5 rounded-xl bg-gradient-to-r from-accent to-accent-glow text-bg-dark hover:shadow-lg hover:shadow-accent/25 transition-all disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
