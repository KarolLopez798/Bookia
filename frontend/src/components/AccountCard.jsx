// Tarjeta estrecha y centrada de las páginas de cuenta, como las de acceso y registro
export function AccountCard({ title, children }) {
  return (
    <div className="mx-auto flex max-w-290 justify-center px-4 pt-14 pb-18 sm:px-6">
      <div className="flex w-full max-w-105 flex-col gap-4.5 rounded-md border border-line bg-white p-6 shadow-[0_2px_0_var(--color-line-strong)] sm:p-8">
        <h1 className="font-display text-[34px] leading-tight font-medium">{title}</h1>
        {children}
      </div>
    </div>
  );
}
