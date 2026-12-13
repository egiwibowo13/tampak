-- The `ai` function records a call before sending it, so that the limits hold, and writes the token
-- counts after the answer. Only these two columns: `created_at` and `user_id` decide the limits.
grant update (input_tokens, output_tokens) on public.ai_usage to service_role;
