// Ключи подключения к Supabase.
//
// Где взять:
//   Supabase Dashboard -> ваш проект -> Project Settings -> API
//   "Project URL"     -> SUPABASE_URL
//   "anon public" key -> SUPABASE_ANON_KEY
//
// anon key публичный: его можно держать в статическом сайте.
// Никогда не вставляйте сюда service_role key.
//
// Таблицы Postgres не нужны. Игра использует только Realtime:
// Broadcast для сообщений и Presence для списка игроков.

export const SUPABASE_URL = "https://gmbmuijfvdnllwxhyjkn.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_tNBImSlfHzpzilFwHv0X-g_MtyiUNLi";
