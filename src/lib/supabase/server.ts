import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Supabase-клиент для серверных компонентов и серверных действий. */
export function createClient() {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          // В серверных компонентах куки менять нельзя; сессию обновит middleware.
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {}
        },
      },
    },
  );
}
