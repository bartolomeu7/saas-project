import { toast } from "sonner";
import type { ActionResult } from "@/lib/auth/actions";

/**
 * Para formulários que a tela recria depois de gravar (a mensagem ao lado do botão sumiria junto): o aviso de sucesso
 * também aparece como notificação, que fica fora do formulário.
 */
export function toastOnSuccess(action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>) {
  return async (prev: ActionResult, formData: FormData): Promise<ActionResult> => {
    const result = await action(prev, formData);
    if (result.success) toast.success(result.success);
    return result;
  };
}
