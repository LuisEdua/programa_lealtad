import { redirect } from "next/navigation";

// La raíz manda al panel; el panel manda al login si no hay sesión.
export default function Inicio() {
  redirect("/panel");
}
