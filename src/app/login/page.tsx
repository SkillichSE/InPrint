import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { signIn } from "@/app/actions";

const messages: Record<string, string> = {
  email: "Введите адрес почты.",
  agree: "Нужно согласиться с правилами сервиса.",
  send: "Письмо не отправилось. Проверьте адрес и попробуйте ещё раз.",
};

export default function Login({ searchParams }: { searchParams: { sent?: string; error?: string } }) {
  return (
    <div className="narrow">
      <h1>Вход</h1>
      {searchParams.sent ? (
        <div className="panel"><p>Письмо отправлено. Откройте ссылку из него, чтобы войти.</p></div>
      ) : (
        <form action={signIn} className="panel form">
          <p className="muted">Пароль не нужен: пришлём ссылку для входа на почту. Новый аккаунт создаётся автоматически.</p>
          {searchParams.error && <p className="error">{messages[searchParams.error]}</p>}
          <label>Имя<input name="name" autoComplete="name" /></label>
          <label>Почта<input name="email" type="email" required autoComplete="email" /></label>
          <label>Кто вы
            <select name="role" defaultValue="customer">
              <option value="customer">Заказчик</option>
              <option value="printer">Печатник</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" name="agree" /> Согласен с <Link href="/rules" className="notice">правилами сервиса</Link></label>
          <SubmitButton className="btn">Получить ссылку</SubmitButton>
        </form>
      )}
    </div>
  );
}
