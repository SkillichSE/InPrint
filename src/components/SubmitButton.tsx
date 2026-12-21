"use client";
import { useFormStatus } from "react-dom";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { ask?: string };

/** Кнопка формы: крутится, пока сервер отвечает, и не даёт нажать дважды. */
export default function SubmitButton({ children, className = "btn", ask, disabled, ...rest }: Props) {
  const { pending, data } = useFormStatus();
  const mine = pending && (!rest.name || data?.get(rest.name) === rest.value);
  return (
    <button {...rest} className={mine ? `${className} busy` : className} disabled={pending || disabled}
      onClick={(e) => { if (ask && !confirm(ask)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
