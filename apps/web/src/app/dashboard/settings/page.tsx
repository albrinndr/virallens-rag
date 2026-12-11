"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

type Config = {
    provider: string;
    isActive: boolean;
    isCustomKey: boolean;
};

const AVAILABLE_PROVIDERS = [
    { id: "openrouter", name: "OpenRouter", hasFreeTier: true },
    { id: "gemini", name: "Google Gemini", hasFreeTier: true },
    { id: "openai", name: "OpenAI", hasFreeTier: false },
    { id: "anthropic", name: "Anthropic Claude", hasFreeTier: false },
];

export default function SettingsPage() {
    const [configs, setConfigs] = useState<Config[]>([]);
    const [loading, setLoading] = useState(true);

    const [selectedProvider, setSelectedProvider] = useState("openrouter");
    const [apiKey, setApiKey] = useState("");
    const [useDefaultFree, setUseDefaultFree] = useState(false);
    const [status, setStatus] = useState<"idle" | "testing" | "saving" | "success" | "error">("idle");
    const [message, setMessage] = useState("");
    const [activating, setActivating] = useState<string | null>(null);

    async function loadConfigs() {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/keys`, {
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const data = await res.json();
            if (res.ok) setConfigs(data.configs);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadConfigs();
    }, []);

    function handleSelectProvider(providerId: string) {
        setSelectedProvider(providerId);
        setApiKey("");
        setStatus("idle");
        setMessage("");

        const providerInfo = AVAILABLE_PROVIDERS.find(p => p.id === providerId);
        const existingConfig = configs.find(c => c.provider === providerId);

        if (providerInfo?.hasFreeTier && !existingConfig) {
            setUseDefaultFree(true);
        } else if (existingConfig) {
            setUseDefaultFree(!existingConfig.isCustomKey);
        } else {
            setUseDefaultFree(false);
        }
    }

    async function activateProvider(provider: string) {
        setActivating(provider);
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/keys/${provider}/activate`, {
                method: "POST",
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            if (res.ok) {
                setConfigs((prev) => prev.map((c) => ({ ...c, isActive: c.provider === provider })));
            } else {
                alert("Failed to activate provider");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setActivating(null);
        }
    }

    async function handleSave(e: React.FormEvent) {
        e.preventDefault();

        if (!useDefaultFree && !apiKey) {
            setStatus("error");
            setMessage("API key is required if you don't use the free tier.");
            return;
        }

        setStatus("testing");
        setMessage("Testing connection...");

        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();

        try {
            if (!useDefaultFree) {
                const testRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/keys/test`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${session?.access_token}`,
                    },
                    body: JSON.stringify({ provider: selectedProvider, apiKey }),
                });
                const testData = await testRes.json();
                if (!testRes.ok) throw new Error(testData.error || "Test failed");
            }

            setStatus("saving");
            setMessage("Saving...");
            const saveRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/keys`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${session?.access_token}`,
                },
                body: JSON.stringify({
                    provider: selectedProvider,
                    apiKey: useDefaultFree ? "" : apiKey
                }),
            });
            if (!saveRes.ok) throw new Error("Save failed");

            setStatus("success");
            setMessage("Configuration saved and activated.");
            setApiKey("");
            loadConfigs();
        } catch (err: any) {
            setStatus("error");
            setMessage(err.message);
        }
    }

    const currentProvider = AVAILABLE_PROVIDERS.find(p => p.id === selectedProvider);
    const existingConfig = configs.find(c => c.provider === selectedProvider);

    if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>;

    return (
        <div className="flex min-h-screen flex-col bg-zinc-50 font-sans">
            {/* Header */}
            <header className="flex h-16 items-center border-b border-zinc-200 bg-white px-8">
                <Link href="/dashboard" className="flex items-center space-x-2 text-sm font-medium text-zinc-500 hover:text-zinc-900 transition-colors">
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back to Chat</span>
                </Link>
                <div className="ml-6 h-4 w-px bg-zinc-300"></div>
                <h1 className="ml-6 text-sm font-semibold text-zinc-900">Settings</h1>
            </header>

            <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-8 py-10">
                <div className="mb-8">
                    <h2 className="text-2xl font-semibold tracking-tight text-zinc-900">Model Configuration</h2>
                    <p className="mt-1 text-sm text-zinc-500">
                        Select which AI provider Virallens should use to process your documents and answer questions.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-8 md:grid-cols-2">

                    {/* Left Column: Provider List */}
                    <div className="space-y-4">
                        <h3 className="text-sm font-medium text-zinc-900">Available Providers</h3>

                        <div className="space-y-3">
                            {AVAILABLE_PROVIDERS.map((p) => {
                                const config = configs.find(c => c.provider === p.id);
                                const isActive = config?.isActive;
                                const isSelected = selectedProvider === p.id;

                                return (
                                    <div
                                        key={p.id}
                                        className={`relative flex items-center justify-between rounded-xl border p-4 transition-all ${isActive ? 'border-zinc-900 bg-white shadow-sm ring-1 ring-zinc-900' :
                                                isSelected ? 'border-zinc-400 bg-white' : 'border-zinc-200 bg-white hover:border-zinc-300'
                                            }`}
                                    >
                                        <div>
                                            <div className="flex items-center space-x-2">
                                                <p className="font-medium text-zinc-900">{p.name}</p>
                                                {isActive && <CheckCircle2 className="h-4 w-4 text-green-600" />}
                                            </div>
                                            <p className="mt-0.5 text-xs text-zinc-500">
                                                {config
                                                    ? (config.isCustomKey ? "Using your custom API key" : "Using free default key")
                                                    : (p.hasFreeTier ? "Free tier available" : "Requires your own API key")}
                                            </p>
                                        </div>

                                        <div className="flex items-center space-x-2">
                                            {!isActive && config && (
                                                <button
                                                    onClick={() => activateProvider(p.id)}
                                                    disabled={activating === p.id}
                                                    className="flex items-center space-x-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 transition-colors disabled:opacity-50"
                                                >
                                                    {activating === p.id ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                                                    <span>Activate</span>
                                                </button>
                                            )}

                                            {!isActive && (
                                                <button
                                                    onClick={() => handleSelectProvider(p.id)}
                                                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${isSelected ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
                                                        }`}
                                                >
                                                    {isSelected ? "Editing" : config ? "Edit" : "Configure"}
                                                </button>
                                            )}

                                            {isActive && (
                                                <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                                                    Active
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 flex items-start space-x-3">
                            <ShieldCheck className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                            <p className="text-xs text-blue-800 leading-relaxed">
                                API keys are encrypted at rest using AES-256-GCM. Keys are only decrypted in memory during the exact moment a request is made to the provider.
                            </p>
                        </div>
                    </div>

                    {/* Right Column: Configuration Form */}
                    <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm h-fit">
                        <div className="mb-6 flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-semibold tracking-tight text-zinc-900">
                                    Configure {currentProvider?.name}
                                </h3>
                                <p className="mt-1 text-sm text-zinc-500">
                                    {existingConfig
                                        ? "Update your API key or switch to the free tier."
                                        : "Enter your API key to start using this provider."}
                                </p>
                            </div>
                            {existingConfig && (
                                <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600">
                                    Saved
                                </span>
                            )}
                        </div>

                        <form onSubmit={handleSave} className="space-y-5">

                            {currentProvider?.hasFreeTier && (
                                <div className="flex items-start space-x-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
                                    <input
                                        type="checkbox"
                                        id="useFree"
                                        checked={useDefaultFree}
                                        onChange={(e) => setUseDefaultFree(e.target.checked)}
                                        className="mt-1 h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                                    />
                                    <div className="flex flex-col">
                                        <label htmlFor="useFree" className="text-sm font-medium text-zinc-900 cursor-pointer select-none">
                                            Use {currentProvider.name}'s free default key
                                        </label>
                                        <span className="text-xs text-zinc-500">Skip entering your own key and use the server's shared free tier.</span>
                                    </div>
                                </div>
                            )}

                            {!useDefaultFree && (
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-zinc-700">Custom API Key</label>
                                    <input
                                        type="password"
                                        value={apiKey}
                                        onChange={(e) => setApiKey(e.target.value)}
                                        placeholder={existingConfig?.isCustomKey ? "Enter new key to overwrite existing" : "sk-..."}
                                        className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 transition-all"
                                    />
                                </div>
                            )}

                            {selectedProvider === "anthropic" && (
                                <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 border border-amber-200">
                                    <strong>Note:</strong> Anthropic does not provide embeddings. The server will use its default OpenRouter key to process documents for the vector database.
                                </div>
                            )}

                            {message && (
                                <div className={`flex items-start space-x-2 rounded-lg p-3 text-sm border ${status === "error" ? "bg-red-50 text-red-700 border-red-100" :
                                        status === "success" ? "bg-green-50 text-green-700 border-green-100" :
                                            "bg-blue-50 text-blue-700 border-blue-100"
                                    }`}>
                                    {status === "success" && <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />}
                                    <span>{message}</span>
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={status === "testing" || status === "saving"}
                                className="flex w-full items-center justify-center rounded-lg bg-zinc-900 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
                            >
                                {status === "testing" ? (
                                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Testing...</>
                                ) : status === "saving" ? (
                                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</>
                                ) : useDefaultFree ? (
                                    "Switch to Free Tier"
                                ) : (
                                    "Save & Activate"
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            </main>
        </div>
    );
}