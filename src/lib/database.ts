export type Profile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  created_at: string;
  is_superadmin: boolean;
};

export type Generation = {
  id: string;
  user_id: string;
  photo_path: string;
  prompt: string;
  caption: string;
  created_at: string;
};

export type Vote = {
  generation_id: string;
  user_id: string;
  value: -1 | 1;
  created_at: string;
};

export type VoteCount = {
  generation_id: string;
  upvotes: number;
  downvotes: number;
};

export type UserRecord = {
  id: number;
  created_at: string;
};

export type PromptChain = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type PromptChainStep = {
  id: string;
  chain_id: string;
  step_order: number;
  name: string;
  system_prompt: string;
  user_prompt_template: string;
  created_at: string;
};

export type PromptChainMix = {
  chain_id: string;
  weight: number;
  is_enabled: boolean;
  updated_at: string;
};

export type Term = {
  id: string;
  term: string;
  category: string | null;
  created_at: string;
};

export type GenerationRequest = {
  id: string;
  user_id: string | null;
  prompt: string;
  status: string;
  created_at: string;
  completed_at: string | null;
};

export type AIGenerationExample = {
  id: string;
  title: string;
  prompt: string;
  output_text: string;
  image_path: string | null;
  is_active: boolean;
  created_at: string;
};

export type LLMProvider = {
  id: string;
  name: string;
  provider_key: string;
  api_base_url: string | null;
  is_active: boolean;
  created_at: string;
};

export type LLMModel = {
  id: string;
  provider_id: string;
  name: string;
  model_key: string;
  max_tokens: number;
  is_active: boolean;
  created_at: string;
};

export type LLMResponse = {
  id: string;
  generation_request_id: string | null;
  model_id: string | null;
  response_text: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  created_at: string;
};

export type AllowedSignupDomain = {
  id: string;
  domain: string;
  is_active: boolean;
  created_at: string;
};

export type WhitelistedEmail = {
  id: string;
  email: string;
  is_active: boolean;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: {
          id: string;
          first_name?: string | null;
          last_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          is_superadmin?: boolean;
        };
        Update: {
          first_name?: string | null;
          last_name?: string | null;
          avatar_url?: string | null;
          is_superadmin?: boolean;
        };
        Relationships: [];
      };
      generations: {
        Row: Generation;
        Insert: {
          id?: string;
          user_id: string;
          photo_path: string;
          prompt: string;
          caption: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          photo_path?: string;
          prompt?: string;
          caption?: string;
        };
        Relationships: [];
      };
      caption_votes: {
        Row: Vote;
        Insert: {
          generation_id: string;
          user_id: string;
          value: -1 | 1;
          created_at?: string;
        };
        Update: { value?: -1 | 1 };
        Relationships: [];
      };
      users: {
        Row: UserRecord;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      prompt_chains: {
        Row: PromptChain;
        Insert: { id?: string; name: string; description?: string | null; is_active?: boolean; created_at?: string; updated_at?: string };
        Update: { name?: string; description?: string | null; is_active?: boolean; updated_at?: string };
        Relationships: [];
      };
      prompt_chain_steps: {
        Row: PromptChainStep;
        Insert: { id?: string; chain_id: string; step_order: number; name: string; system_prompt: string; user_prompt_template: string; created_at?: string };
        Update: { chain_id?: string; step_order?: number; name?: string; system_prompt?: string; user_prompt_template?: string };
        Relationships: [];
      };
      prompt_chain_mix: {
        Row: PromptChainMix;
        Insert: { chain_id: string; weight?: number; is_enabled?: boolean; updated_at?: string };
        Update: { weight?: number; is_enabled?: boolean; updated_at?: string };
        Relationships: [];
      };
      terms: {
        Row: Term;
        Insert: { id?: string; term: string; category?: string | null; created_at?: string };
        Update: { term?: string; category?: string | null };
        Relationships: [];
      };
      generation_requests: {
        Row: GenerationRequest;
        Insert: { id?: string; user_id?: string | null; prompt: string; status?: string; created_at?: string; completed_at?: string | null };
        Update: { user_id?: string | null; prompt?: string; status?: string; completed_at?: string | null };
        Relationships: [];
      };
      ai_generation_examples: {
        Row: AIGenerationExample;
        Insert: { id?: string; title: string; prompt: string; output_text: string; image_path?: string | null; is_active?: boolean; created_at?: string };
        Update: { title?: string; prompt?: string; output_text?: string; image_path?: string | null; is_active?: boolean };
        Relationships: [];
      };
      llm_providers: {
        Row: LLMProvider;
        Insert: { id?: string; name: string; provider_key: string; api_base_url?: string | null; is_active?: boolean; created_at?: string };
        Update: { name?: string; provider_key?: string; api_base_url?: string | null; is_active?: boolean };
        Relationships: [];
      };
      llm_models: {
        Row: LLMModel;
        Insert: { id?: string; provider_id: string; name: string; model_key: string; max_tokens?: number; is_active?: boolean; created_at?: string };
        Update: { provider_id?: string; name?: string; model_key?: string; max_tokens?: number; is_active?: boolean };
        Relationships: [];
      };
      llm_responses: {
        Row: LLMResponse;
        Insert: { id?: string; generation_request_id?: string | null; model_id?: string | null; response_text: string; prompt_tokens?: number | null; completion_tokens?: number | null; created_at?: string };
        Update: { generation_request_id?: string | null; model_id?: string | null; response_text?: string; prompt_tokens?: number | null; completion_tokens?: number | null };
        Relationships: [];
      };
      allowed_signup_domains: {
        Row: AllowedSignupDomain;
        Insert: { id?: string; domain: string; is_active?: boolean; created_at?: string };
        Update: { domain?: string; is_active?: boolean };
        Relationships: [];
      };
      whitelisted_emails: {
        Row: WhitelistedEmail;
        Insert: { id?: string; email: string; is_active?: boolean; created_at?: string };
        Update: { email?: string; is_active?: boolean };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      get_caption_vote_counts: {
        Args: Record<never, never>;
        Returns: VoteCount[];
      };
      is_current_user_superadmin: {
        Args: Record<never, never>;
        Returns: boolean;
      };
      set_profile_superadmin: {
        Args: {
          target_profile_id: string;
          should_be_superadmin: boolean;
        };
        Returns: boolean;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
