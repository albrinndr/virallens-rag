"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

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

    // Document upload states
    const [uploading, setUploading] = useState(false);
    const [status, setStatus] = useState("");
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Chat states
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

    // Auto-scroll to bottom of chat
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
                .order("created_at", { ascending: false }); // Fetch ALL documents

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
        setStatus("Uploading and parsing (this may take a moment)...");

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

            setStatus(`Successfully processed ${file.name}`);
            await loadData(); // Refresh the document list
        } catch (err: any) {
            setStatus(`Error: ${err.message}`);
        } finally {
            setUploading(false);
            e.target.value = "";
        }
    }

    async function handleDelete(id: string) {
        if (!confirm("Are you sure? This will permanently delete the document and its data.")) return;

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
            setStatus("Document deleted successfully.");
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
            const fullText = data.map((c) => c.content).join("\n\n---\n\n");
            setDocContent(fullText);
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
            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: `Error: ${err.message}` },
            ]);
        } finally {
            setIsChatLoading(false);
        }
    }

    if (loading) return <div className="p-8 text-center text-slate-500">Loading dashboard...</div>;

    return (
        <main className="flex h-screen flex-col bg-slate-50">
            <header className="border-b border-slate-200 bg-white flex-shrink-0">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
                    <div>
                        <h1 className="text-lg font-semibold text-slate-900">Virallens</h1>
                        <p className="text-xs text-slate-500">{userEmail}</p>
                    </div>
                    <div className="flex items-center space-x-4">
                        <Link href="/dashboard/settings" className="text-sm font-medium text-slate-600 hover:text-slate-900">
                            Settings
                        </Link>
                        <button onClick={async () => {
                            const supabase = createClient();
                            await supabase.auth.signOut();
                            window.location.href = "/login";
                        }} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
                            Log out
                        </button>
                    </div>
                </div>
            </header>

            <section className="mx-auto flex w-full max-w-6xl flex-1 overflow-hidden px-4 py-6 gap-6">

                {/* Left Column: Document Management */}
                <div className="w-1/3 flex flex-col space-y-4 overflow-y-auto">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 text-center border-dashed">
                        <h2 className="text-lg font-semibold text-slate-900 mb-2">Upload Document</h2>
                        <p className="text-sm text-slate-500 mb-4">Upload PDFs to build your library.</p>
                        <input
                            type="file"
                            accept=".pdf"
                            onChange={handleUpload}
                            disabled={uploading}
                            className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer"
                        />
                        {status && <p className="mt-4 text-sm font-medium text-slate-700">{status}</p>}
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 mt-2">Your Library ({documents.length})</h3>

                    {documents.map((doc) => (
                        <div key={doc.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                            <div className="flex items-start justify-between">
                                <div className="flex items-center space-x-3 overflow-hidden">
                                    <div className="rounded-lg bg-slate-100 p-2 text-slate-500 shrink-0">
                                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                                        </svg>
                                    </div>
                                    <div className="truncate">
                                        <h4 className="text-sm font-medium text-slate-900 truncate">{doc.filename}</h4>
                                        <p className="text-xs text-slate-500">{new Date(doc.created_at).toLocaleDateString()}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                                <button onClick={() => handleView(doc)} className="text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 py-1.5 rounded transition">
                                    View
                                </button>
                                <button onClick={() => handleDelete(doc.id)} disabled={deletingId === doc.id} className="text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 py-1.5 rounded transition disabled:opacity-50">
                                    {deletingId === doc.id ? "..." : "Delete"}
                                </button>
                            </div>
                        </div>
                    ))}

                    {documents.length === 0 && (
                        <p className="text-sm text-slate-500 text-center py-4">No documents uploaded yet.</p>
                    )}
                </div>

                {/* Right Column: Chat Interface */}
                <div className="w-2/3 flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
                        <h2 className="text-sm font-semibold text-slate-900">Chat with your library</h2>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        {messages.length === 0 && (
                            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 space-y-2">
                                <svg className="h-10 w-10 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                                </svg>
                                <p className="text-sm">
                                    {documents.length > 0 ? "Ask a question about your documents to get started." : "Upload a document to start chatting."}
                                </p>
                            </div>
                        )}

                        {messages.map((msg, i) => (
                            <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                <div className={`max-w-[80%] rounded-lg px-4 py-3 text-sm ${msg.role === "user" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-900"}`}>
                                    <p className="whitespace-pre-wrap">{msg.content}</p>

                                    {/* Render Sources */}
                                    {msg.sources && msg.sources.length > 0 && (
                                        <div className="mt-3 pt-3 border-t border-slate-200/50">
                                            <p className="text-xs font-semibold mb-2 text-slate-500 uppercase tracking-wider">Sources</p>
                                            <div className="space-y-2">
                                                {msg.sources.map((src, idx) => (
                                                    <div key={idx} className="bg-white/50 rounded p-2 text-xs text-slate-600 border border-slate-200/50">
                                                        <span className="font-semibold block mb-1">Source {idx + 1} (Chunk {src.chunk_index})</span>
                                                        <span className="line-clamp-2 italic">"{src.content}"</span>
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
                                <div className="bg-slate-100 text-slate-500 rounded-lg px-4 py-3 text-sm animate-pulse">
                                    Thinking...
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    <div className="border-t border-slate-200 p-4 bg-slate-50">
                        <form onSubmit={handleSendMessage} className="flex gap-2">
                            <input
                                type="text"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder={documents.length > 0 ? "Ask a question about your documents..." : "Upload a document first..."}
                                disabled={documents.length === 0 || isChatLoading}
                                className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none disabled:bg-slate-100 disabled:cursor-not-allowed"
                            />
                            <button
                                type="submit"
                                disabled={documents.length === 0 || !input.trim() || isChatLoading}
                                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Send
                            </button>
                        </form>
                    </div>
                </div>
            </section>

            {/* View Modal */}
            {viewingDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl">
                        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                            <h3 className="text-lg font-semibold text-slate-900 truncate pr-4">{viewingDoc.filename}</h3>
                            <button onClick={() => setViewingDoc(null)} className="text-slate-400 hover:text-slate-600">
                                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <div className="overflow-y-auto p-6">
                            {loadingContent ? (
                                <p className="text-sm text-slate-500 animate-pulse">Loading content...</p>
                            ) : (
                                <div className="whitespace-pre-wrap text-sm text-slate-700 font-mono leading-relaxed">
                                    {docContent}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}