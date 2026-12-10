import { cookies } from "next/headers";

/**
 * Aviso de sucesso para ações que trocam de tela (redirect) ou tiram da tela o botão que as chamou:
 * nesses casos o `state` do formulário se perde e nada aparecia. Quem mostra é o `FlashToast`.
 */
export async function flash(message: string) {
  (await cookies()).set("pg_flash", message, { path: "/", maxAge: 60, sameSite: "lax" });
}
