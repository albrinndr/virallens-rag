import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import LogoutButton from "./logout-button";
import Link from "next/dist/client/link";

export default async function DashboardPage() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    return (
        <main className="min-h-screen bg-slate-50">
            <header className="border-b border-slate-200 bg-white">
                <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
                    <div>
                        <h1 className="text-lg font-semibold text-slate-900">Virallens</h1>
                        <p className="text-xs text-slate-500">{user.email}</p>
                    </div>
                    <LogoutButton />
                </div>
            </header>


            <section className="mx-auto max-w-4xl px-4 py-8">
                <Link href="/dashboard/settings" className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white">
                    Configure LLM
                </Link>
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                    <h2 className="text-xl font-semibold text-slate-900">Welcome</h2>
                    <p className="mt-2 text-sm text-slate-500">
                        Documents and chat will go here. Next step: configure your LLM provider.
                    </p>
                </div>
            </section>
        </main>
    );
}