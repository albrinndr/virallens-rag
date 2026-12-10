"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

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

    // Form state
    const [selectedProvider, setSelectedProvider] = useState("openrouter");
    const [apiKey, setApiKey] = useState("");
    const [useDefaultFree, setUseDefaultFree] = useState(false);
    const [status, setStatus] = useState<"idle" | "testing" | "saving" | "success" | "error">("idle");
    const [message, setMessage] = useState("");

    // Activation loading state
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

    // When a provider is selected via "Configure/Edit" button, reset the form
    function handleSelectProvider(providerId: string) {
        setSelectedProvider(providerId);
        setApiKey("");
        setStatus("idle");
        setMessage("");

        // Auto-check free tier if the provider supports it and they don't have a config yet
        const providerInfo = AVAILABLE_PROVIDERS.find(p => p.id === providerId);
        const existingConfig = configs.find(c => c.provider === providerId);

        if (providerInfo?.hasFreeTier && !existingConfig) {
            setUseDefaultFree(true);
        } else if (existingConfig) {
            // If they have a config, default to whatever they used last time (custom or free)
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
            // 1. Test (only if not using default free)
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

            // 2. Save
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
            loadConfigs(); // Refresh the left list to show it's now Active
        } catch (err: any) {
            setStatus("error");
            setMessage(err.message);
        }
    }

    const currentProvider = AVAILABLE_PROVIDERS.find(p => p.id === selectedProvider);
    const existingConfig = configs.find(c => c.provider === selectedProvider);

    return (
        <main className="min-h-screen bg-slate-50">
            <header className="border-b border-slate-200 bg-white">
                <div className="mx-auto flex max-w-5xl items-center px-4 py-4">
                    <Link href="/dashboard" className="text-sm font-medium text-slate-500 hover:text-slate-900">
                        &larr; Back to Dashboard
                    </Link>
                </div>
            </header>

            <section className="mx-auto max-w-5xl px-4 py-12 grid grid-cols-1 md:grid-cols-2 gap-8">

                {/* Left Column: Current Configurations */}
                <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-slate-900">Model Providers</h2>
                    <p className="text-sm text-slate-500 mb-4">Select a provider to configure, or activate one you already have saved.</p>

                    {loading ? (
                        <p className="text-sm text-slate-500">Loading...</p>
                    ) : (
                        <div className="space-y-3">
                            {AVAILABLE_PROVIDERS.map((p) => {
                                const config = configs.find(c => c.provider === p.id);
                                const isActive = config?.isActive;
                                const isSelected = selectedProvider === p.id;

                                return (
                                    <div
                                        key={p.id}
                                        className={`rounded-xl border p-4 flex items-center justify-between transition-all ${isActive ? 'border-slate-900 bg-white shadow-sm ring-1 ring-slate-900' :
                                                isSelected ? 'border-blue-400 bg-blue-50/30' : 'border-slate-200 bg-white hover:border-slate-300'
                                            }`}
                                    >
                                        <div>
                                            <p className="font-medium text-slate-900">{p.name}</p>
                                            <p className="text-xs text-slate-500">
                                                {config
                                                    ? (config.isCustomKey ? "Using your custom key" : "Using default free key")
                                                    : (p.hasFreeTier ? "Free tier available" : "Requires your own key")}
                                            </p>
                                        </div>

                                        <div className="flex items-center space-x-2">
                                            {isActive ? (
                                                <span className="text-xs font-medium text-slate-900 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">Active</span>
                                            ) : config ? (
                                                <button
                                                    onClick={() => activateProvider(p.id)}
                                                    disabled={activating === p.id}
                                                    className="text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-md transition disabled:opacity-50"
                                                >
                                                    {activating === p.id ? "Switching..." : "Activate"}
                                                </button>
                                            ) : null}

                                            {!isActive && (
                                                <button
                                                    onClick={() => handleSelectProvider(p.id)}
                                                    className={`text-xs font-medium px-3 py-1.5 rounded-md transition ${isSelected ? 'text-blue-700 bg-blue-100' : 'text-slate-600 hover:bg-slate-100'}`}
                                                >
                                                    {isSelected ? "Editing" : config ? "Edit" : "Configure"}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Right Column: Add/Edit Configuration */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
                    <div className="flex justify-between items-center mb-1">
                        <h2 className="text-lg font-semibold text-slate-900">
                            Configure {currentProvider?.name}
                        </h2>
                        {existingConfig && (
                            <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded">
                                Previously Saved
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-slate-500 mb-4">
                        {existingConfig
                            ? "Update your API key or switch back to the free tier."
                            : "Enter your API key to start using this provider."}
                    </p>

                    <form onSubmit={handleSave} className="space-y-4">

                        {currentProvider?.hasFreeTier && (
                            <div className="flex items-center space-x-2 bg-slate-50 p-3 rounded-md border border-slate-200">
                                <input
                                    type="checkbox"
                                    id="useFree"
                                    checked={useDefaultFree}
                                    onChange={(e) => setUseDefaultFree(e.target.checked)}
                                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900 h-4 w-4"
                                />
                                <label htmlFor="useFree" className="text-sm font-medium text-slate-700 cursor-pointer select-none">
                                    Use {currentProvider.name}'s free default key
                                </label>
                            </div>
                        )}

                        {!useDefaultFree && (
                            <div>
                                <label className="block text-sm font-medium text-slate-700">Custom API Key</label>
                                <input
                                    type="password"
                                    value={apiKey}
                                    onChange={(e) => setApiKey(e.target.value)}
                                    placeholder={existingConfig?.isCustomKey ? "Enter new key to overwrite existing" : "sk-..."}
                                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                                />
                            </div>
                        )}

                        {message && (
                            <div className={`rounded-md p-3 text-sm ${status === "error" ? "bg-red-50 text-red-700" : status === "success" ? "bg-green-50 text-green-700" : "bg-blue-50 text-blue-700"}`}>
                                {message}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={status === "testing" || status === "saving"}
                            className="w-full rounded-md bg-slate-900 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
                        >
                            {status === "testing" ? "Testing..." :
                                status === "saving" ? "Saving..." :
                                    useDefaultFree ? "Switch to Free Tier" : "Save & Activate"}
                        </button>
                    </form>
                </div>
            </section>
        </main>
    );
}