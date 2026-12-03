"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";
import { describirDescuento } from "@/lib/formato";

export type RecompensaFila = {
  id: number;
  type: "product" | "discount";
  name: string;
  description: string | null;
  photoUrl: string | null;
  pointsRequired: number;
  stock: number | null;
  minLevel: string;
  perClientLimit: number | null;
  isActive: boolean;
  discountType: string | null;
  discountValue: string | null;
  minPurchase: string | null;
  validityDays: number | null;
  canjes: number;
};

// "" → null; "12" → 12. Los campos numéricos vacíos significan "sin valor".
const numero = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));

/** Convierte el formulario en el JSON que valida el servidor (esquemaRecompensa). */
function leerFormulario(form: HTMLFormElement, tipo: "product" | "discount") {
  const f = new FormData(form);
  const comunes = {
    type: tipo,
    name: f.get("name"),
    description: f.get("description"),
    pointsRequired: numero(f.get("pointsRequired")),
    minLevel: f.get("minLevel"),
    perClientLimit: numero(f.get("perClientLimit")),
    isActive: f.get("isActive") === "on",
    stock: numero(f.get("stock")),
  };
  if (tipo === "product") return comunes;
  return {
    ...comunes,
    discountType: f.get("discountType"),
    discountValue: numero(f.get("discountValue")),
    minPurchase: numero(f.get("minPurchase")),
    validityDays: numero(f.get("validityDays")),
  };
}

function Formulario(props: { inicial?: RecompensaFila; alTerminar: () => void }) {
  const router = useRouter();
  const r = props.inicial;
  const [tipo, setTipo] = useState<"product" | "discount">(r?.type ?? "product");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = evento.currentTarget;
    setEnviando(true);
    setError(null);
    const cuerpo = leerFormulario(form, tipo);
    const res = r
      ? await llamarApi(`/api/panel/recompensas/${r.id}`, "PUT", cuerpo)
      : await llamarApi<{ id: number }>("/api/panel/recompensas", "POST", cuerpo);
    if (!res.ok) {
      setEnviando(false);
      return setError(res.error);
    }

    // La foto se sube aparte (multipart), ya con el id de la recompensa.
    const foto = (form.elements.namedItem("foto") as HTMLInputElement).files?.[0];
    const id = r ? r.id : (res.datos as { id: number }).id;
    if (foto) {
      const datos = new FormData();
      datos.append("foto", foto);
      const subida = await fetch(`/api/panel/recompensas/${id}/foto`, { method: "POST", body: datos });
      if (!subida.ok) {
        const cuerpoError = await subida.json().catch(() => ({}));
        setEnviando(false);
        router.refresh();
        return setError(`Se guardó la recompensa, pero no la foto: ${cuerpoError.error ?? subida.status}`);
      }
    }
    setEnviando(false);
    props.alTerminar();
    router.refresh();
  }

  return (
    <form onSubmit={guardar} className="tarjeta formulario">
      <h2>{r ? `Editar #${r.id}` : "Nueva recompensa"}</h2>
      <label>
        Tipo
        <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} disabled={Boolean(r)}>
          <option value="product">Producto</option>
          <option value="discount">Descuento</option>
        </select>
      </label>
      <label>
        Nombre
        <input name="name" defaultValue={r?.name} required maxLength={255} />
      </label>
      <label>
        Descripción
        <input name="description" defaultValue={r?.description ?? ""} maxLength={2000} />
      </label>
      <div className="fila-formulario">
        <label>
          Puntos requeridos
          <input name="pointsRequired" type="number" min={1} defaultValue={r?.pointsRequired} required />
        </label>
        <label>
          Stock {tipo === "discount" && "(vacío = ilimitado)"}
          <input name="stock" type="number" min={0} defaultValue={r?.stock ?? ""} required={tipo === "product"} />
        </label>
        <label>
          Nivel mínimo
          <select name="minLevel" defaultValue={r?.minLevel ?? "Bronce"}>
            <option>Bronce</option>
            <option>Plata</option>
            <option>Oro</option>
          </select>
        </label>
        <label>
          Límite por cliente (vacío = sin límite)
          <input name="perClientLimit" type="number" min={1} defaultValue={r?.perClientLimit ?? ""} />
        </label>
      </div>
      {tipo === "discount" && (
        <div className="fila-formulario">
          <label>
            Tipo de descuento
            <select name="discountType" defaultValue={r?.discountType ?? "percentage"}>
              <option value="percentage">Porcentaje</option>
              <option value="fixed">Monto fijo (MXN)</option>
            </select>
          </label>
          <label>
            Valor
            <input name="discountValue" type="number" min={0.01} step="0.01" defaultValue={r?.discountValue ?? ""} required />
          </label>
          <label>
            Compra mínima (opcional)
            <input name="minPurchase" type="number" min={0} step="0.01" defaultValue={r?.minPurchase ?? ""} />
          </label>
          <label>
            Vigencia (días)
            <input name="validityDays" type="number" min={1} defaultValue={r?.validityDays ?? 30} required />
          </label>
        </div>
      )}
      <label>
        Foto (JPEG, PNG o WebP, máximo 2 MB)
        <input name="foto" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      <label className="casilla">
        <input name="isActive" type="checkbox" defaultChecked={r?.isActive ?? true} /> Activa (visible en el portal)
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="acciones">
        <button type="submit" disabled={enviando}>
          {enviando ? "Guardando..." : "Guardar"}
        </button>
        <button type="button" className="secundario" onClick={props.alTerminar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

type ResultadoImportacion = { descargados: number; nuevos: number; yaExistian: number; descartados: number };

/** Botón "Importar productos de fakeapi.dev": agrega los que falten, inactivos. */
export function ImportarProductos() {
  const router = useRouter();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [importando, setImportando] = useState(false);

  async function importar() {
    if (!confirm("Se descargará el catálogo de productos de fakeapi.dev y se agregarán los que falten, inactivos. ¿Continuar?")) {
      return;
    }
    setMensaje(null);
    setImportando(true);
    const r = await llamarApi<ResultadoImportacion>("/api/panel/recompensas/importar", "POST");
    setImportando(false);
    if (!r.ok) return setMensaje({ ok: false, texto: r.error });
    const { nuevos, yaExistian, descartados } = r.datos;
    setMensaje({
      ok: true,
      texto:
        `${nuevos} producto(s) nuevos, inactivos: actívalos en "Editar" para mostrarlos en el portal. ` +
        `${yaExistian} ya estaban` +
        (descartados > 0 ? `; ${descartados} no se pudieron leer.` : "."),
    });
    router.refresh();
  }

  return (
    <div className="fila-formulario">
      <button type="button" className="secundario" onClick={importar} disabled={importando}>
        {importando ? "Importando…" : "Importar productos de fakeapi.dev"}
      </button>
      {mensaje && (
        <p className={mensaje.ok ? "exito" : "error"} role="status">
          {mensaje.texto}
        </p>
      )}
    </div>
  );
}

export function GestionRecompensas(props: { recompensas: RecompensaFila[] }) {
  // null = sin formulario; "nueva" = alta; un número = edición de ese id.
  const [editando, setEditando] = useState<"nueva" | number | null>(null);
  const actual = typeof editando === "number" ? props.recompensas.find((r) => r.id === editando) : undefined;

  return (
    <>
      {editando === null ? (
        <p>
          <button type="button" onClick={() => setEditando("nueva")}>
            Nueva recompensa
          </button>
        </p>
      ) : (
        <Formulario key={String(editando)} inicial={actual} alTerminar={() => setEditando(null)} />
      )}

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Foto</th>
            <th>Recompensa</th>
            <th className="numero">Puntos</th>
            <th>Stock</th>
            <th>Nivel</th>
            <th className="numero">Canjes</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {props.recompensas.map((r) => (
            <tr key={r.id} className={r.isActive ? "" : "inactivo"}>
              <td>{r.id}</td>
              <td>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Vercel Blob o del producto importado */}
                {r.photoUrl ? <img src={r.photoUrl} alt="" className="miniatura" /> : "—"}
              </td>
              <td>
                <strong>{r.name}</strong>
                <br />
                <small>{r.type === "product" ? "Producto" : describirDescuento(r)}</small>
              </td>
              <td className="numero">{r.pointsRequired}</td>
              <td>{r.stock ?? "Ilimitado"}</td>
              <td>{r.minLevel}</td>
              <td className="numero">{r.canjes}</td>
              <td>{r.isActive ? "Activa" : "Inactiva"}</td>
              <td>
                <button type="button" className="secundario" onClick={() => setEditando(r.id)}>
                  Editar
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
