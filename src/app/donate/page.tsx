export default function Donate() {
  const url = process.env.NEXT_PUBLIC_KASPI_URL;
  return (
    <div className="narrow">
      <h1>Поддержать проект</h1>
      <div className="panel">
        <p>Сервис бесплатный, комиссии с заказов нет. Донаты идут на сервер и хранение файлов. Спасибо, что помогаете проекту расти.</p>
        {url ? (
          <p><a className="btn" href={url} target="_blank" rel="noopener noreferrer">Поддержать через Kaspi</a></p>
        ) : (
          <div className="qr">Kaspi QR или ссылка появятся здесь</div>
        )}
        <p className="muted">Адрес для доната задаётся переменной NEXT_PUBLIC_KASPI_URL.</p>
      </div>
    </div>
  );
}
