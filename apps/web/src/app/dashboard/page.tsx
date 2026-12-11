"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import {
    FileText,
    Trash2,
    Eye,
    Upload,
    Settings,
    LogOut,
    Send,
    Loader2,
    X,
    Plus
} from "lucide-react";

type Document = {
    id: string;
    filename: string;
    created_at: string;
};

type Source = {
    content: string;
    chunk_index: number;
};

type Message = {
    role: "user" | "assistant";
    content: string;
    sources?: Source[];
};

export default function DashboardPage() {
    const [userEmail, setUserEmail] = useState<string | null>(null);
    const [documents, setDocuments] = useState<Document[]>([]);
    const [loading, setLoading] = useState(true);

    const [uploading, setUploading] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [isChatLoading, setIsChatLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // View Modal State
    const [viewingDoc, setViewingDoc] = useState<Document | null>(null);
    const [docContent, setDocContent] = useState<string | null>(null);
    const [loadingContent, setLoadingContent] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    async function loadData() {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        setUserEmail(user?.email || null);

        if (user) {
            const { data } = await supabase
                .from("documents")
                .select("*")
                .order("created_at", { ascending: false });
            if (data) setDocuments(data);
        }
        setLoading(false);
    }

    async function getToken() {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        return session?.access_token;
    }

    async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;

        const token = await getToken();
        if (!token) return;

        setUploading(true);
        const formData = new FormData();
        formData.append("file", file);

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/documents/upload`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Upload failed");
            await loadData();
        } catch (err: any) {
            alert(`Error: ${err.message}`);
        } finally {
            setUploading(false);
            e.target.value = "";
        }
    }

    async function handleDelete(id: string) {
        if (!confirm("Are you sure you want to delete this document?")) return;
        setDeletingId(id);
        const token = await getToken();
        if (!token) return;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/documents/${id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error("Failed to delete");
            setDocuments((prev) => prev.filter((d) => d.id !== id));
        } catch (err) {
            alert("Error deleting document");
        } finally {
            setDeletingId(null);
        }
    }

    async function handleView(doc: Document) {
        setViewingDoc(doc);
        setLoadingContent(true);
        setDocContent(null);

        const supabase = createClient();
        const { data, error } = await supabase
            .from("document_chunks")
            .select("content, chunk_index")
            .eq("document_id", doc.id)
            .order("chunk_index", { ascending: true });

        if (error) {
            setDocContent("Failed to load content.");
        } else {
            setDocContent(data.map((c) => c.content).join("\n\n---\n\n"));
        }
        setLoadingContent(false);
    }

    async function handleSendMessage(e: React.FormEvent) {
        e.preventDefault();
        if (!input.trim() || documents.length === 0 || isChatLoading) return;

        const userMessage = input.trim();
        setInput("");
        setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
        setIsChatLoading(true);

        const token = await getToken();
        if (!token) return;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`,
                },
                body: JSON.stringify({ question: userMessage }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to get answer");

            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: data.answer, sources: data.sources },
            ]);
        } catch (err: any) {
            setMessages((prev) => [...prev, { role: "assistant", content: `Error: ${err.message}` }]);
        } finally {
            setIsChatLoading(false);
        }
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage(e);
        }
    }

    if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>;

    return (
        <div className="flex h-screen w-full bg-white text-zinc-900 font-sans">

            {/* SIDEBAR */}
            <aside className="flex w-[320px] flex-col border-r border-zinc-200 bg-zinc-50/50 flex-shrink-0">
                <div className="flex h-full flex-col p-4">

                    <div className="mb-6 flex items-center space-x-2 px-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                            </svg>
                        </div>
                        <span className="text-base font-semibold tracking-tight">Virallens</span>
                    </div>

                    {/* Documents List */}
                    <div className="flex-1 overflow-y-auto">
                        <div className="flex items-center justify-between px-2 mb-2">
                            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Library</h2>
                            <span className="text-xs text-zinc-400">{documents.length}</span>
                        </div>

                        <div className="space-y-1">
                            {documents.map((doc) => (
                                <div key={doc.id} className="group relative flex items-center justify-between rounded-md px-2 py-2 hover:bg-zinc-100 transition-colors">
                                    <div className="flex items-center space-x-3 overflow-hidden cursor-pointer flex-1" onClick={() => handleView(doc)}>
                                        <FileText className="h-4 w-4 text-zinc-400 shrink-0" />
                                        <span className="truncate text-sm font-medium text-zinc-700">{doc.filename}</span>
                                    </div>
                                    <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => handleView(doc)} className="p-1.5 text-zinc-400 hover:text-zinc-900 rounded-md hover:bg-zinc-200" title="View">
                                            <Eye className="h-3.5 w-3.5" />
                                        </button>
                                        <button onClick={() => handleDelete(doc.id)} disabled={deletingId === doc.id} className="p-1.5 text-zinc-400 hover:text-red-600 rounded-md hover:bg-red-50" title="Delete">
                                            {deletingId === doc.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                        </button>
                                    </div>
                                </div>
                            ))}

                            {documents.length === 0 && (
                                <p className="px-2 py-4 text-xs text-zinc-500 text-center">No documents uploaded yet.</p>
                            )}
                        </div>
                    </div>

                    {/* Upload Button */}
                    <div className="mt-4 pt-4 border-t border-zinc-200">
                        <label className={`flex cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 shadow-sm hover:bg-zinc-50 transition ${uploading ? 'opacity-50' : ''}`}>
                            {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                            {uploading ? "Processing..." : "Add Document"}
                            <input type="file" accept=".pdf" onChange={handleUpload} disabled={uploading} className="hidden" />
                        </label>
                    </div>

                    {/* Bottom Nav */}
                    <div className="mt-4 space-y-1">
                        <Link href="/dashboard/settings" className="flex items-center space-x-3 rounded-md px-2 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors">
                            <Settings className="h-4 w-4" />
                            <span>Settings</span>
                        </Link>
                        <button onClick={async () => {
                            const supabase = createClient();
                            await supabase.auth.signOut();
                            window.location.href = "/login";
                        }} className="flex w-full items-center space-x-3 rounded-md px-2 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors">
                            <LogOut className="h-4 w-4" />
                            <span>Log out</span>
                        </button>
                        <div className="px-2 pt-2 text-xs text-zinc-400 truncate">
                            {userEmail}
                        </div>
                    </div>
                </div>
            </aside>

            {/* MAIN CHAT AREA */}
            <main className="flex flex-1 flex-col bg-white">
                <div className="flex-1 overflow-y-auto px-8 py-8">
                    <div className="mx-auto max-w-3xl space-y-6">

                        {messages.length === 0 && (
                            <div className="flex h-[60vh] flex-col items-center justify-center text-center">
                                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100">
                                    <FileText className="h-6 w-6 text-zinc-400" />
                                </div>
                                <h2 className="text-2xl font-semibold tracking-tight text-zinc-900">How can I help you today?</h2>
                                <p className="mt-2 text-sm text-zinc-500 max-w-sm">
                                    {documents.length > 0
                                        ? "Ask a question about your uploaded documents."
                                        : "Upload a PDF to start asking questions."}
                                </p>
                            </div>
                        )}

                        {messages.map((msg, i) => (
                            <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                {msg.role === "assistant" && (
                                    <div className="mr-4 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-white">
                                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                        </svg>
                                    </div>
                                )}
                                <div className={`max-w-[85%] rounded-2xl px-5 py-3.5 text-[15px] leading-relaxed ${msg.role === "user"
                                        ? "bg-zinc-900 text-white rounded-br-sm"
                                        : "bg-zinc-50 text-zinc-800 border border-zinc-100 rounded-bl-sm shadow-sm"
                                    }`}>
                                    <p className="whitespace-pre-wrap">{msg.content}</p>

                                    {msg.sources && msg.sources.length > 0 && (
                                        <div className="mt-4 pt-3 border-t border-zinc-200/80">
                                            <p className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">Sources</p>
                                            <div className="flex flex-wrap gap-2">
                                                {msg.sources.map((src, idx) => (
                                                    <div key={idx} className="group relative">
                                                        <div className="flex items-center space-x-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 border border-zinc-200 shadow-sm cursor-help hover:bg-zinc-50 transition-colors">
                                                            <FileText className="h-3 w-3 text-zinc-400" />
                                                            <span>Source {idx + 1}</span>
                                                        </div>
                                                        <div className="absolute bottom-full left-1/2 mb-2 hidden w-64 -translate-x-1/2 rounded-lg bg-zinc-800 p-3 text-xs text-zinc-200 shadow-xl group-hover:block z-10">
                                                            <p className="line-clamp-5 italic text-zinc-400">"{src.content}"</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}

                        {isChatLoading && (
                            <div className="flex justify-start">
                                <div className="mr-4 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-white">
                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                    </svg>
                                </div>
                                <div className="flex items-center space-x-1.5 rounded-2xl bg-zinc-50 px-5 py-4 border border-zinc-100 rounded-bl-sm">
                                    <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400"></div>
                                    <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 animation-delay-150"></div>
                                    <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 animation-delay-300"></div>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>
                </div>

                {/* Input Area */}
                <div className="border-t border-zinc-200 bg-white p-4">
                    <div className="mx-auto max-w-3xl">
                        <form onSubmit={handleSendMessage} className="relative flex items-end rounded-xl border border-zinc-300 bg-white shadow-sm focus-within:border-zinc-900 focus-within:ring-1 focus-within:ring-zinc-900 transition-all">
                            <textarea
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder={documents.length > 0 ? "Ask a question about your documents..." : "Upload a document to start chatting..."}
                                disabled={documents.length === 0 || isChatLoading}
                                rows={1}
                                className="max-h-32 w-full resize-none bg-transparent px-4 py-3.5 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none disabled:opacity-50"
                                style={{ minHeight: "48px" }}
                            />
                            <button
                                type="submit"
                                disabled={documents.length === 0 || !input.trim() || isChatLoading}
                                className="m-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white transition hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Send className="h-4 w-4 ml-0.5" />
                            </button>
                        </form>
                        <p className="mt-2 text-center text-xs text-zinc-400">
                            Virallens can make mistakes. Verify important information.
                        </p>
                    </div>
                </div>
            </main>

            {/* VIEW MODAL */}
            {viewingDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4 backdrop-blur-sm transition-opacity">
                    <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-2xl border border-zinc-200">
                        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
                            <div className="flex items-center space-x-2">
                                <FileText className="h-5 w-5 text-zinc-400" />
                                <h3 className="text-lg font-semibold text-zinc-900 truncate pr-4">{viewingDoc.filename}</h3>
                            </div>
                            <button onClick={() => setViewingDoc(null)} className="rounded-md p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="overflow-y-auto p-6 bg-zinc-50/50 rounded-b-xl">
                            {loadingContent ? (
                                <div className="flex items-center justify-center py-10">
                                    <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
                                </div>
                            ) : (
                                <div className="whitespace-pre-wrap text-sm text-zinc-700 font-mono leading-relaxed bg-white p-6 rounded-lg border border-zinc-200 shadow-sm">
                                    {docContent}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}