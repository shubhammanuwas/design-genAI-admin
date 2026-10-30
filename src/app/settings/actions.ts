"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";

type ManagedTable =
  | "terms"
  | "ai_generation_examples"
  | "llm_providers"
  | "llm_models"
  | "allowed_signup_domains"
  | "whitelisted_emails";

function readObject(formData: FormData) {
  const raw = formData.get("record");
  if (typeof raw !== "string" || raw.length > 20_000) {
    throw new Error("Provide a valid record under 20 KB.");
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Record fields must be valid JSON.");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Record fields must be a JSON object.");
  }
  return value as Record<string, unknown>;
}

function requiredText(record: Record<string, unknown>, key: string, maxLength: number) {
  const value = record[key];
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new Error(`${key} must contain 1 to ${maxLength} characters.`);
  }
  return value.trim();
}

function optionalText(record: Record<string, unknown>, key: string, maxLength: number) {
  const value = record[key];
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new Error(`${key} must be no more than ${maxLength} characters.`);
  }
  return value.trim() || null;
}

function activeValue(record: Record<string, unknown>) {
  const value = record.is_active;
  if (typeof value !== "boolean") throw new Error("is_active must be true or false.");
  return value;
}

function validateManagedTable(value: FormDataEntryValue | null): ManagedTable {
  const tables: ManagedTable[] = [
    "terms",
    "ai_generation_examples",
    "llm_providers",
    "llm_models",
    "allowed_signup_domains",
    "whitelisted_emails",
  ];
  if (typeof value !== "string" || !tables.includes(value as ManagedTable)) {
    throw new Error("Choose a supported admin table.");
  }
  return value as ManagedTable;
}

export async function saveManagedRecord(formData: FormData) {
  const { supabase } = await requireAdmin();
  const table = validateManagedTable(formData.get("table"));
  const id = String(formData.get("id") ?? "");
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Choose a valid record.");
  const record = readObject(formData);

  switch (table) {
    case "terms": {
      const payload = {
        term: requiredText(record, "term", 200),
        category: optionalText(record, "category", 100),
      };
      const result = id
        ? await supabase.from("terms").update(payload).eq("id", id)
        : await supabase.from("terms").insert(payload);
      if (result.error) throw new Error(`Could not save term: ${result.error.message}`);
      break;
    }
    case "ai_generation_examples": {
      const imagePath = optionalText(record, "image_path", 1000);
      const payload = {
        title: requiredText(record, "title", 120),
        prompt: requiredText(record, "prompt", 5000),
        output_text: requiredText(record, "output_text", 10000),
        image_path: imagePath,
        is_active: activeValue(record),
      };
      const result = id
        ? await supabase.from("ai_generation_examples").update(payload).eq("id", id)
        : await supabase.from("ai_generation_examples").insert(payload);
      if (result.error) throw new Error(`Could not save generation example: ${result.error.message}`);
      break;
    }
    case "llm_providers": {
      const providerKey = requiredText(record, "provider_key", 100).toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(providerKey)) {
        throw new Error("Provider key may contain lowercase letters, numbers, underscores, and hyphens.");
      }
      const apiBaseUrl = optionalText(record, "api_base_url", 2000);
      if (apiBaseUrl) {
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(apiBaseUrl);
        } catch {
          throw new Error("API base URL must be a valid HTTP or HTTPS URL.");
        }
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
          throw new Error("API base URL must use HTTP or HTTPS.");
        }
      }
      const payload = {
        name: requiredText(record, "name", 100),
        provider_key: providerKey,
        api_base_url: apiBaseUrl,
        is_active: activeValue(record),
      };
      const result = id
        ? await supabase.from("llm_providers").update(payload).eq("id", id)
        : await supabase.from("llm_providers").insert(payload);
      if (result.error) throw new Error(`Could not save LLM provider: ${result.error.message}`);
      break;
    }
    case "llm_models": {
      const providerId = requiredText(record, "provider_id", 36);
      if (!/^[0-9a-f-]{36}$/i.test(providerId)) throw new Error("provider_id must be a valid provider UUID.");
      const maxTokens = record.max_tokens;
      if (typeof maxTokens !== "number" || !Number.isSafeInteger(maxTokens) || maxTokens < 1 || maxTokens > 2_000_000) {
        throw new Error("max_tokens must be a whole number from 1 to 2,000,000.");
      }
      const payload = {
        provider_id: providerId,
        name: requiredText(record, "name", 120),
        model_key: requiredText(record, "model_key", 200),
        max_tokens: maxTokens,
        is_active: activeValue(record),
      };
      const result = id
        ? await supabase.from("llm_models").update(payload).eq("id", id)
        : await supabase.from("llm_models").insert(payload);
      if (result.error) throw new Error(`Could not save LLM model: ${result.error.message}`);
      break;
    }
    case "allowed_signup_domains": {
      const domain = requiredText(record, "domain", 253).toLowerCase();
      if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
        throw new Error("Enter a domain such as example.com, without @ or a URL.");
      }
      const payload = { domain, is_active: activeValue(record) };
      const result = id
        ? await supabase.from("allowed_signup_domains").update(payload).eq("id", id)
        : await supabase.from("allowed_signup_domains").insert(payload);
      if (result.error) throw new Error(`Could not save allowed domain: ${result.error.message}`);
      break;
    }
    case "whitelisted_emails": {
      const email = requiredText(record, "email", 320).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email address.");
      const payload = { email, is_active: activeValue(record) };
      const result = id
        ? await supabase.from("whitelisted_emails").update(payload).eq("id", id)
        : await supabase.from("whitelisted_emails").insert(payload);
      if (result.error) throw new Error(`Could not save allowed email: ${result.error.message}`);
      break;
    }
  }

  revalidatePath("/settings");
  redirect(`/settings?notice=saved#${table}`);
}

export async function deleteManagedRecord(formData: FormData) {
  const { supabase } = await requireAdmin();
  const table = validateManagedTable(formData.get("table"));
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Choose a valid record.");

  let error: { message: string } | null = null;
  switch (table) {
    case "terms":
      ({ error } = await supabase.from("terms").delete().eq("id", id));
      break;
    case "ai_generation_examples":
      ({ error } = await supabase.from("ai_generation_examples").delete().eq("id", id));
      break;
    case "llm_providers":
      ({ error } = await supabase.from("llm_providers").delete().eq("id", id));
      break;
    case "llm_models":
      ({ error } = await supabase.from("llm_models").delete().eq("id", id));
      break;
    case "allowed_signup_domains":
      ({ error } = await supabase.from("allowed_signup_domains").delete().eq("id", id));
      break;
    case "whitelisted_emails":
      ({ error } = await supabase.from("whitelisted_emails").delete().eq("id", id));
      break;
  }
  if (error) throw new Error(`Could not delete the record: ${error.message}`);

  revalidatePath("/settings");
  redirect(`/settings?notice=deleted#${table}`);
}

export async function updatePromptChainMix(formData: FormData) {
  const { supabase } = await requireAdmin();
  const chainId = String(formData.get("chain_id") ?? "");
  const rawWeight = String(formData.get("weight") ?? "");
  const isEnabled = formData.get("is_enabled");
  const weight = Number(rawWeight);

  if (!/^[0-9a-f-]{36}$/i.test(chainId)) throw new Error("Choose a valid prompt chain.");
  if (!Number.isFinite(weight) || weight < 0 || weight > 1_000_000) {
    throw new Error("Mix weight must be between 0 and 1,000,000.");
  }
  if (isEnabled !== "true" && isEnabled !== "false") throw new Error("Choose whether the chain is enabled.");

  const { error } = await supabase
    .from("prompt_chain_mix")
    .update({ weight, is_enabled: isEnabled === "true" })
    .eq("chain_id", chainId);
  if (error) throw new Error(`Could not update prompt chain mix: ${error.message}`);

  revalidatePath("/settings");
  redirect("/settings?notice=mix-updated#prompt-chain-mix");
}
