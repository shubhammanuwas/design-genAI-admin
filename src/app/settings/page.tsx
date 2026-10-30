import Link from "next/link";
import { requireAdminPage } from "@/lib/admin";
import { captionRatingsUrl } from "@/lib/links";
import type {
  AIGenerationExample,
  AllowedSignupDomain,
  GenerationRequest,
  LLMModel,
  LLMProvider,
  LLMResponse,
  PromptChain,
  PromptChainMix,
  PromptChainStep,
  Term,
  WhitelistedEmail,
} from "@/lib/database";
import { signOut } from "../admin/actions";
import { deleteManagedRecord, saveManagedRecord, updatePromptChainMix } from "./actions";

export const dynamic = "force-dynamic";

type ManagedTable =
  | "terms"
  | "ai_generation_examples"
  | "llm_providers"
  | "llm_models"
  | "allowed_signup_domains"
  | "whitelisted_emails";

type ManagedRecord =
  | Term
  | AIGenerationExample
  | LLMProvider
  | LLMModel
  | AllowedSignupDomain
  | WhitelistedEmail;

function editableJson(record: object, fields: string[]) {
  const values = Object.fromEntries(
    Object.entries(record).filter(([key]) => fields.includes(key)),
  );
  return JSON.stringify(values, null, 2);
}

function recordSummary(record: object) {
  const values = Object.entries(record);
  const label = values.find(([key]) => ["name", "term", "title", "email", "domain", "model_key"].includes(key))?.[1];
  const id = values.find(([key]) => key === "id")?.[1];
  return `${String(label ?? "Record")} · ${String(id ?? "").slice(0, 8)}`;
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { supabase, user, isAdmin } = await requireAdminPage();
  if (!isAdmin) {
    return (
      <main className="login-screen">
        <section className="login-card">
          <div className="brand-mark">S<span>+</span></div>
          <p className="eyebrow">ADMIN ACCESS REQUIRED</p>
          <h1>Almost in.</h1>
          <p className="login-copy">Your Google account is signed in, but it does not have the superadmin role.</p>
          <a className="caption-site-link" href={captionRatingsUrl}>
            Just here to rate captions? Go to the caption site <span aria-hidden="true">↗</span>
          </a>
          <form action={signOut}><button className="quiet-button">Sign out</button></form>
        </section>
      </main>
    );
  }

  const [
    chainsResult,
    stepsResult,
    mixResult,
    termsResult,
    requestsResult,
    examplesResult,
    providersResult,
    modelsResult,
    responsesResult,
    domainsResult,
    emailsResult,
  ] = await Promise.all([
    supabase.from("prompt_chains").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("prompt_chain_steps").select("*").order("chain_id").order("step_order").limit(200),
    supabase.from("prompt_chain_mix").select("*").order("updated_at", { ascending: false }).limit(100),
    supabase.from("terms").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("generation_requests").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("ai_generation_examples").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("llm_providers").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("llm_models").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("llm_responses").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("allowed_signup_domains").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("whitelisted_emails").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  const queryErrors = [
    ["prompt chains", chainsResult.error],
    ["prompt chain steps", stepsResult.error],
    ["prompt chain mix", mixResult.error],
    ["terms", termsResult.error],
    ["generation requests", requestsResult.error],
    ["generation examples", examplesResult.error],
    ["LLM providers", providersResult.error],
    ["LLM models", modelsResult.error],
    ["LLM responses", responsesResult.error],
    ["allowed signup domains", domainsResult.error],
    ["whitelisted emails", emailsResult.error],
  ] as const;
  const failedQuery = queryErrors.find(([, error]) => error);
  if (failedQuery) throw new Error(`Could not load ${failedQuery[0]}: ${failedQuery[1]?.message}`);

  const chains = (chainsResult.data ?? []) as PromptChain[];
  const steps = (stepsResult.data ?? []) as PromptChainStep[];
  const mixes = (mixResult.data ?? []) as PromptChainMix[];
  const chainById = new Map(chains.map((chain) => [chain.id, chain]));
  const notice = (await searchParams).notice;
  const noticeText = notice === "saved" ? "Record saved."
    : notice === "deleted" ? "Record deleted."
      : notice === "mix-updated" ? "Prompt chain mix updated."
        : null;

  const sections: {
    id: ManagedTable;
    title: string;
    description: string;
    records: ManagedRecord[];
    fields: string[];
    example: string;
  }[] = [
    {
      id: "terms",
      title: "Terms",
      description: "Manage terms used by the caption experience.",
      records: (termsResult.data ?? []) as Term[],
      fields: ["term", "category"],
      example: JSON.stringify({ term: "example term", category: null }, null, 2),
    },
    {
      id: "ai_generation_examples",
      title: "AI generation examples",
      description: "Curated prompt/output examples that can guide generation.",
      records: (examplesResult.data ?? []) as AIGenerationExample[],
      fields: ["title", "prompt", "output_text", "image_path", "is_active"],
      example: JSON.stringify({ title: "Example", prompt: "Describe the scene", output_text: "A sample caption", image_path: null, is_active: true }, null, 2),
    },
    {
      id: "llm_providers",
      title: "LLM providers",
      description: "Provider identifiers and API base URLs only; do not put API keys here.",
      records: (providersResult.data ?? []) as LLMProvider[],
      fields: ["name", "provider_key", "api_base_url", "is_active"],
      example: JSON.stringify({ name: "Example provider", provider_key: "example-provider", api_base_url: "https://api.example.com", is_active: true }, null, 2),
    },
    {
      id: "llm_models",
      title: "LLM models",
      description: "Associate each model with an existing provider UUID.",
      records: (modelsResult.data ?? []) as LLMModel[],
      fields: ["provider_id", "name", "model_key", "max_tokens", "is_active"],
      example: JSON.stringify({ provider_id: "00000000-0000-0000-0000-000000000000", name: "Example model", model_key: "model-name", max_tokens: 4096, is_active: true }, null, 2),
    },
    {
      id: "allowed_signup_domains",
      title: "Allowed signup domains",
      description: "Allowlist domains without an @ sign or URL.",
      records: (domainsResult.data ?? []) as AllowedSignupDomain[],
      fields: ["domain", "is_active"],
      example: JSON.stringify({ domain: "example.com", is_active: true }, null, 2),
    },
    {
      id: "whitelisted_emails",
      title: "Whitelisted email addresses",
      description: "Allowlist individual email addresses.",
      records: (emailsResult.data ?? []) as WhitelistedEmail[],
      fields: ["email", "is_active"],
      example: JSON.stringify({ email: "person@example.com", is_active: true }, null, 2),
    },
  ];

  const readOnlySections: { id: string; title: string; records: object[] }[] = [
    { id: "prompt-chains", title: "Prompt chains", records: chains },
    { id: "prompt-chain-steps", title: "Prompt chain steps", records: steps },
    { id: "generation-requests", title: "Generation requests", records: (requestsResult.data ?? []) as GenerationRequest[] },
    { id: "llm-responses", title: "LLM responses", records: (responsesResult.data ?? []) as LLMResponse[] },
  ];

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="Studio Control home">
          <span className="brand-mark">S<span>+</span></span>
          <span className="brand-name">studio<span>control</span></span>
        </Link>
        <p className="side-label">WORKSPACE</p>
        <nav className="side-nav" aria-label="Admin pages">
          <Link href="/"><span>◫</span>Overview</Link>
          <a className="active" href="#prompt-chains"><span>⌘</span>AI configuration</a>
          <a href="#terms"><span>≡</span>Terms</a>
          <a href="#ai_generation_examples"><span>✳</span>Examples</a>
          <a href="#llm_providers"><span>◉</span>LLM setup</a>
          <a href="#allowed_signup_domains"><span>✉</span>Signup access</a>
        </nav>
        <div className="sidebar-note">
          <span className="live-dot" />
          <div><strong>Database connected</strong><small>Supabase · live data</small></div>
        </div>
        <div className="sidebar-user">
          <div className="user-avatar">A</div>
          <div className="sidebar-user-copy"><strong>{user?.email ?? "Admin"}</strong><small>Superadmin</small></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div><Link className="breadcrumb" href="/">Workspace</Link><span className="crumb-slash">/</span><strong>AI configuration</strong></div>
          <div className="topbar-right">
            <span className="today">LIVE DATABASE</span><span className="live-dot" />
            <form action={signOut}><button className="topbar-sign-out" type="submit">Sign out</button></form>
          </div>
        </header>
        <div className="content settings-content">
          {noticeText ? <div className="success-banner" role="status">{noticeText}</div> : null}
          <section className="intro">
            <div><p className="eyebrow">STUDIO SYSTEMS · SUPERADMIN</p><h1>AI configuration.</h1><p>Prompt flows, model settings, and signup controls in one place.</p></div>
          </section>

          <section id="prompt-chains" className="panel settings-panel">
            <div className="section-heading panel-heading">
              <div><p className="eyebrow">READ ONLY</p><h2>Prompt chains <span className="count-pill">{chains.length}</span></h2></div>
              <span className="panel-meta">CHAINS AND STEPS</span>
            </div>
            {chains.length ? chains.map((chain) => {
              const chainSteps = steps.filter((step) => step.chain_id === chain.id);
              return (
                <article className="settings-record" key={chain.id}>
                  <div className="settings-record-heading">
                    <strong>{chain.name}</strong><span className={chain.is_active ? "admin-chip" : "member-chip"}>{chain.is_active ? "ACTIVE" : "INACTIVE"}</span>
                    <span className="settings-id">{chain.id}</span>
                  </div>
                  {chain.description ? <p className="settings-description">{chain.description}</p> : null}
                  <p className="settings-description">{chainSteps.length} step{chainSteps.length === 1 ? "" : "s"}</p>
                </article>
              );
            }) : <p className="empty-copy">No prompt chains found. Apply the admin SQL script and add chains through your app or Supabase.</p>}
          </section>

          <section id="prompt-chain-mix" className="panel settings-panel">
            <div className="section-heading panel-heading">
              <div><p className="eyebrow">WEIGHTED SELECTION</p><h2>Prompt chain mix <span className="count-pill">{mixes.length}</span></h2></div>
              <span className="panel-meta">READ · UPDATE</span>
            </div>
            {mixes.length ? mixes.map((mix) => (
              <form className="mix-row" action={updatePromptChainMix} key={mix.chain_id}>
                <input type="hidden" name="chain_id" value={mix.chain_id} />
                <div className="mix-label"><strong>{chainById.get(mix.chain_id)?.name ?? "Prompt chain"}</strong><span>{mix.chain_id}</span></div>
                <label>Weight<input name="weight" type="number" min="0" max="1000000" step="0.001" defaultValue={mix.weight} required /></label>
                <label>Enabled<select name="is_enabled" defaultValue={String(mix.is_enabled)}><option value="true">Yes</option><option value="false">No</option></select></label>
                <button className="role-button" type="submit">Save mix</button>
              </form>
            )) : <p className="empty-copy">Mix rows are created when prompt chains exist.</p>}
          </section>

          {readOnlySections.slice(2).map((section) => (
            <section id={section.id} className="panel settings-panel" key={section.id}>
              <div className="section-heading panel-heading">
                <div><p className="eyebrow">READ ONLY</p><h2>{section.title} <span className="count-pill">{section.records.length}</span></h2></div>
                <span className="panel-meta">LATEST 100</span>
              </div>
              {section.records.length ? section.records.map((record, index) => (
                <details className="record-details" key={String(Object.entries(record).find(([key]) => key === "id")?.[1] ?? index)}>
                  <summary>{recordSummary(record)}</summary>
                  <pre>{JSON.stringify(record, null, 2)}</pre>
                </details>
              )) : <p className="empty-copy">No records found.</p>}
            </section>
          ))}

          {sections.map((section) => (
            <section id={section.id} className="panel settings-panel" key={section.id}>
              <div className="section-heading panel-heading">
                <div><p className="eyebrow">CREATE · READ · UPDATE · DELETE</p><h2>{section.title} <span className="count-pill">{section.records.length}</span></h2><p className="settings-description">{section.description}</p></div>
                <span className="panel-meta">LATEST 100</span>
              </div>
              <form className="json-create-form" action={saveManagedRecord}>
                <input type="hidden" name="table" value={section.id} />
                <label>New record fields <span>JSON</span><textarea name="record" defaultValue={section.example} rows={5} required spellCheck={false} /></label>
                <button className="primary-button" type="submit">Create record <span>↗</span></button>
              </form>
              {section.records.length ? section.records.map((record) => (
                <article className="settings-record" key={record.id}>
                  <div className="settings-record-heading">
                    <strong>{recordSummary(record)}</strong>
                    <span className="settings-id">{record.id}</span>
                  </div>
                  <form className="json-edit-form" action={saveManagedRecord}>
                    <input type="hidden" name="table" value={section.id} />
                    <input type="hidden" name="id" value={record.id} />
                    <label>Edit fields <span>JSON</span><textarea name="record" defaultValue={editableJson(record, section.fields)} rows={Math.min(8, section.fields.length + 2)} required spellCheck={false} /></label>
                    <div className="settings-actions">
                      <button className="text-button" type="submit">Save changes <span>↗</span></button>
                    </div>
                  </form>
                  <form className="settings-delete-form" action={deleteManagedRecord}>
                    <input type="hidden" name="table" value={section.id} />
                    <input type="hidden" name="id" value={record.id} />
                    <button className="delete-button" type="submit">Delete record</button>
                  </form>
                </article>
              )) : <p className="empty-copy">No records yet.</p>}
            </section>
          ))}

          <section id="prompt-chain-steps" className="panel settings-panel">
            <div className="section-heading panel-heading">
              <div><p className="eyebrow">READ ONLY</p><h2>Prompt chain steps <span className="count-pill">{steps.length}</span></h2></div>
              <span className="panel-meta">LATEST 200</span>
            </div>
            {steps.length ? steps.map((step) => (
              <details className="record-details" key={step.id}>
                <summary>{chainById.get(step.chain_id)?.name ?? "Prompt chain"} · Step {step.step_order}: {step.name}</summary>
                <pre>{JSON.stringify(step, null, 2)}</pre>
              </details>
            )) : <p className="empty-copy">No prompt chain steps found.</p>}
          </section>

          <footer className="footer"><span>STUDIO CONTROL <b>✳</b> BUILT FOR THE PEOPLE MAKING THINGS</span><span>SUPABASE · LIVE</span></footer>
        </div>
      </section>
    </main>
  );
}
