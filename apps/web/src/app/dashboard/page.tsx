"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

type Document = {
    id: string;
    filename: string;
    created_at: string;
};

export default function DashboardPage() {
    const [userEmail, setUserEmail] = useState<string | null>(null);
    const [document, setDocument] = useState<Document | null>(null);
    const [loading, setLoading] = useState(true);

    const [uploading, setUploading] = useState(false);
    const [status, setStatus] = useState("");
    const [actioningId, setActioningId] = useState<string | null>(null);

    // View Modal State
    const [viewingDoc, setViewingDoc] = useState<Document | null>(null);
    const [docContent, setDocContent] = useState<string | null>(null);
    const [loadingContent, setLoadingContent] = useState(false);

    // Hidden input ref for replacing files
    const replaceInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        loadData();
    }, []);

    async function loadData() {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        setUserEmail(user?.email || null);

        if (user) {
            // Only fetch the single document (limit 1)
            const { data } = await supabase
                .from("documents")
                .select("*")
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();

            setDocument(data);
        }
        setLoading(false);
    }

    async function getToken() {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        return session?.access_token;
    }

    async function handleUpload(e: React.ChangeEvent<HTMLInputElement>, isReplace = false) {
        const file = e.target.files?.[0];
        if (!file) return;

        const token = await getToken();
        if (!token) return;

        setUploading(true);
        setStatus(isReplace ? "Replacing document..." : "Uploading and parsing...");

        const formData = new FormData();
        formData.append("file", file);

        const url = isReplace
            ? `${process.env.NEXT_PUBLIC_API_URL}/api/documents/${document?.id}/replace`
            : `${process.env.NEXT_PUBLIC_API_URL}/api/documents/upload`;

        try {
            const res = await fetch(url, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Operation failed");

            setStatus(`Successfully processed ${file.name} into ${data.chunks} chunks.`);
            await loadData(); // Refresh the single document
        } catch (err: any) {
            setStatus(`Error: ${err.message}`);
        } finally {
            setUploading(false);
            e.target.value = ""; // reset input
        }
    }

    async function handleDelete() {
        if (!document) return;
        if (!confirm("Are you sure? This will permanently delete the document and its data.")) return;

        setActioningId(document.id);
        const token = await getToken();
        if (!token) return;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/documents/${document.id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error("Failed to delete");

            setDocument(null); // Clear the UI
            setStatus("Document deleted successfully.");
        } catch (err) {
            alert("Error deleting document");
        } finally {
            setActioningId(null);
        }
    }

    async function handleView(doc: Document) {
        setViewingDoc(doc);
        setLoadingContent(true);
        setDocContent(null);

        const supabase = createClient();
        // Fetch the chunks for this document
        const { data, error } = await supabase
            .from("document_chunks")
            .select("content, chunk_index")
            .eq("document_id", doc.id)
            .order("chunk_index", { ascending: true });

        if (error) {
            setDocContent("Failed to load content.");
        } else {
            // Combine chunks into readable text
            const fullText = data.map((c) => c.content).join("\n\n---\n\n");
            setDocContent(fullText);
        }
        setLoadingContent(false);
    }

    function triggerReplace() {
        replaceInputRef.current?.click();
    }

    async function handleLogout() {
        const supabase = createClient();
        await supabase.auth.signOut();
        window.location.href = "/login";
    }

    if (loading) return <div className="p-8 text-center text-slate-500">Loading dashboard...</div>;

    return (
        <main className="min-h-screen bg-slate-50 relative">
            <header className="border-b border-slate-200 bg-white">
                <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
                    <div>
                        <h1 className="text-lg font-semibold text-slate-900">Virallens</h1>
                        <p className="text-xs text-slate-500">{userEmail}</p>
                    </div>
                    <div className="flex items-center space-x-4">
                        <Link href="/dashboard/settings" className="text-sm font-medium text-slate-600 hover:text-slate-900">
                            Settings
                        </Link>
                        <button onClick={handleLogout} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
                            Log out
                        </button>
                    </div>
                </div>
            </header>

            <section className="mx-auto max-w-4xl px-4 py-8 space-y-8">

                {/* Hidden input for replace action */}
                <input
                    type="file"
                    accept=".pdf"
                    ref={replaceInputRef}
                    className="hidden"
                    onChange={(e) => handleUpload(e, true)}
                />

                {/* Conditional: Upload Area OR Document Card */}
                {!document ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center border-dashed">
                        <h2 className="text-xl font-semibold text-slate-900 mb-2">Upload your document</h2>
                        <p className="text-sm text-slate-500 mb-6">Upload a PDF to start asking questions. Only one document can be active at a time.</p>

                        <input
                            type="file"
                            accept=".pdf"
                            onChange={(e) => handleUpload(e, false)}
                            disabled={uploading}
                            className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer"
                        />
                        {status && <p className="mt-4 text-sm font-medium text-slate-700">{status}</p>}
                    </div>
                ) : (
                    <div className="space-y-6">
                        <h2 className="text-xl font-semibold text-slate-900">Active Document</h2>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                            <div className="flex items-center space-x-4 mb-4 sm:mb-0">
                                <div className="rounded-lg bg-slate-100 p-3 text-slate-500">
                                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                                    </svg>
                                </div>
                                <div>
                                    <h3 className="text-base font-medium text-slate-900">{document.filename}</h3>
                                    <p className="text-xs text-slate-500">Uploaded {new Date(document.created_at).toLocaleDateString()}</p>
                                </div>
                            </div>

                            <div className="flex space-x-2 w-full sm:w-auto">
                                <button
                                    onClick={() => handleView(document)}
                                    className="flex-1 sm:flex-none text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-md transition"
                                >
                                    View
                                </button>
                                <button
                                    onClick={triggerReplace}
                                    disabled={uploading}
                                    className="flex-1 sm:flex-none text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-md transition disabled:opacity-50"
                                >
                                    {uploading ? "Replacing..." : "Replace"}
                                </button>
                                <button
                                    onClick={handleDelete}
                                    disabled={actioningId === document.id}
                                    className="flex-1 sm:flex-none text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 px-4 py-2 rounded-md transition disabled:opacity-50"
                                >
                                    {actioningId === document.id ? "Deleting..." : "Delete"}
                                </button>
                            </div>
                        </div>
                        {status && <p className="text-sm font-medium text-slate-700">{status}</p>}
                    </div>
                )}
            </section>

            {/* View Modal */}
            {viewingDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl">
                        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                            <h3 className="text-lg font-semibold text-slate-900">{viewingDoc.filename}</h3>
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