// Aviso de librería suspendida (FR-037): puede consultar, pero no modificar su inventario
import { ProhibitIcon } from '@phosphor-icons/react';

export function StoreSuspendedNotice({ reason }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-[20px] border-2 border-danger bg-danger-bg px-5 py-4 text-danger-fg"
    >
      <ProhibitIcon weight="duotone" size={26} className="mt-0.5 flex-none" aria-hidden="true" />
      <div>
        <p className="font-bold">Tu librería está suspendida</p>
        <p className="text-[15px]">
          Puedes consultar tus datos e inventario, pero no modificarlos ni añadir libros.
          {reason ? ` Motivo: ${reason}` : ''}
        </p>
      </div>
    </div>
  );
}
